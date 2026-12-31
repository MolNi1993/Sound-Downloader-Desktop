import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { WebContentsView, shell } from 'electron';
import { pageSummary } from './answers.js';
import { takeDownloads } from './browser.js';
import { hostOf, pathOf } from './html.js';
import { Problem, SiteError, Stopped } from './models.js';

const QUIET_MS = 180_000;

const isWeb = (url) => /^https?:/i.test(url);

/**
 * A page of one of the sites inside the window. The page is on its own: it has no access to the app.
 * Events: "change" (host or loading), "page" (a page has loaded), "failed" (no connection), "gone".
 */
export class SitePage extends EventEmitter {
  loading = true;
  closed = false;

  constructor(window, ses, home, start) {
    super();
    this.window = window;
    this.home = home;
    this.host = hostOf(home);
    this.view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    this.view.setVisible(false);
    window.contentView.addChildView(this.view);
    const contents = this.contents = this.view.webContents;
    contents.on('did-navigate', (_, url) => this.#set({ host: hostOf(url) || this.host }));
    contents.on('did-start-loading', () => this.#set({ loading: true }));
    contents.on('did-stop-loading', () => this.#set({ loading: false }));
    contents.on('did-finish-load', () => this.emit('page', contents.getURL()));
    contents.on('did-fail-load', (_, code, name, url, isMain) => {
      if (isMain && code !== -3) this.emit('failed', `${name} ${hostOf(url)}`);
    });
    contents.on('render-process-gone', () => this.emit('gone'));
    contents.on('will-navigate', (event) => this.#guard(event));
    contents.on('will-redirect', (event) => {
      if (event.isMainFrame) this.#guard(event);
    });
    contents.setWindowOpenHandler((details) => {
      // Pages that want a new window get the one there is.
      if (this.allows(details.url)) {
        const { postBody } = details;
        contents.loadURL(details.url, postBody ? { postData: postBody.data, extraHeaders: `Content-Type: ${postBody.contentType}` } : undefined).catch(() => {});
      } else {
        this.leave(details.url);
      }
      return { action: 'deny' };
    });
    contents.loadURL(home + start).catch(() => {});
  }

  #set(change) {
    if (this.closed) return;
    Object.assign(this, change);
    this.emit('change');
  }

  #guard(event) {
    if (this.allows(event.url)) return;
    event.preventDefault();
    this.leave(event.url);
  }

  /** Signing in may lead over other sites, but never to an unencrypted one. */
  allows(url) {
    return url.startsWith('https://') || url.startsWith(`${this.home}/`);
  }

  leave() {}

  /** Place inside the window, or null to hide the page. */
  place(bounds) {
    if (this.closed) return;
    this.view.setVisible(bounds !== null);
    if (bounds) this.view.setBounds(bounds);
  }

  /** Returns whether there was a page to go back to. */
  back() {
    const history = this.contents.navigationHistory;
    if (!history.canGoBack()) return false;
    history.goBack();
    return true;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.removeAllListeners();
    if (!this.window.isDestroyed()) this.window.contentView.removeChildView(this.view);
    if (!this.contents.isDestroyed()) this.contents.close();
  }
}

/**
 * The account page of BigSoundBank, visible to the user. The site wants a person to start the download
 * (and shows its request for donations at that point), so the user clicks its buttons. The app only
 * preselects the sounds of the list and the format, and takes the file that the site then sends.
 * Additional events: "started" with the file, and "change" for "packing".
 */
export class BankPage extends SitePage {
  /** The site has received the order and is making the ZIP file. */
  packing = false;
  #file = null;

  constructor(window, ses, home, { numbers, format, temp }) {
    super(window, ses, home, '/account/');
    this.on('page', (url) => {
      if (pathOf(url).startsWith('/account')) this.contents.executeJavaScript(preselect(numbers, format)).catch(() => {});
    });
    takeDownloads(this.contents, (item) => {
      if (this.#file) return false;
      this.#file = new StartedFile(item, path.join(temp, 'bigsoundbank.zip'), () => this.close());
      // The download goes on without the page, but only once this event is over.
      setImmediate(() => this.emit('started', this.#file));
      return true;
    });
    this.ses = ses;
    const packs = { urls: [`${home}/modules/telecharger*`] };
    const over = () => setTimeout(() => this.#pack(false), 1000);
    ses.webRequest.onSendHeaders(packs, () => this.#pack(true));
    ses.webRequest.onCompleted(packs, over);
    ses.webRequest.onErrorOccurred(packs, over);
  }

  #pack(packing) {
    if (this.closed || this.packing === packing) return;
    this.packing = packing;
    this.emit('change');
  }

  /** Leaving the page would interrupt the download, so donations and other sites open in the normal browser. */
  allows(url) {
    return url.startsWith(`${this.home}/`) && !pathOf(url).startsWith('/donation');
  }

  leave(url) {
    if (isWeb(url)) shell.openExternal(url);
  }

  close() {
    if (this.closed) return;
    takeDownloads(this.contents, null);
    for (const name of ['onSendHeaders', 'onCompleted', 'onErrorOccurred']) this.ses.webRequest[name](null);
    super.close();
  }
}

/** The same form field that the site itself fills with the favorites, reduced to the sounds of the list. */
const preselect = (numbers, format) => `(() => {
  const form = document.getElementById('favoris-download-form');
  if (!form) return false;
  const files = form.querySelector('input[name=files]');
  const wanted = ${JSON.stringify(numbers)}.map(Number);
  if (files) {
    const chosen = files.value.split(',').filter((n) => wanted.includes(Number(n)));
    if (chosen.length) files.value = chosen.join(',');
  }
  const format = form.querySelector('select[name=format]');
  if (format && [...format.options].some((o) => o.value === ${JSON.stringify(format)})) format.value = ${JSON.stringify(format)};
  form.scrollIntoView({ block: 'center' });
  return true;
})()`;

/** A file the site is handing over. */
class StartedFile {
  #state;

  constructor(item, target, onClose) {
    this.item = item;
    this.target = target;
    this.onClose = onClose;
    this.stopped = false;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    item.setSavePath(target);
    this.#state = new Promise((resolve) => item.once('done', (_, state) => resolve(state)));
  }

  async receive(target, onProgress) {
    const { item } = this;
    let last = -1;
    let quietSince = Date.now();
    const watch = setInterval(() => {
      const done = item.getReceivedBytes();
      if (done !== last) quietSince = Date.now();
      last = done;
      onProgress(done, item.getTotalBytes());
      if (Date.now() - quietSince > QUIET_MS || item.getState() === 'interrupted') item.cancel();
    }, 250);
    const state = await this.#state;
    clearInterval(watch);
    if (this.stopped) throw new Stopped('stopped');
    if (state !== 'completed') throw new SiteError(Problem.NETWORK, `download ${state}`);
    const bytes = item.getReceivedBytes();
    onProgress(bytes, bytes);
    if (!bytes) throw new SiteError(Problem.SERVER, 'empty file');
    if (item.getMimeType() === 'text/html') {
      const body = await fs.promises.readFile(this.target, 'utf8');
      throw new SiteError(Problem.LAYOUT, `page instead of file: ${pageSummary(item.getURL(), body)}`);
    }
    if (target !== this.target) await fs.promises.rename(this.target, target);
    return { fileName: item.getFilename(), bytes };
  }

  stop() {
    this.stopped = true;
    this.item.cancel();
  }

  close() {
    this.onClose();
  }
}
