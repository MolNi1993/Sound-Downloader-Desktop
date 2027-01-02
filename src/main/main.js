import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, Menu, Notification, app, dialog, ipcMain, nativeTheme, powerSaveBlocker, screen, shell } from 'electron';
import { Accounts } from './accounts.js';
import { BigSoundBank } from './bigSoundBank.js';
import { browserSend, forget, siteSession, userAgent } from './browser.js';
import { DebugLog } from './debugLog.js';
import { Engine, Outcome } from './engine.js';
import { Freesound } from './freesound.js';
import { parseList } from './listParser.js';
import { ListStore } from './listStore.js';
import { ACCOUNT_IDS, SITES, SITE_IDS, Status, keyOf, waitsForPage } from './models.js';
import { OpenGameArt } from './openGameArt.js';
import { BANK_FORMATS, LOG_MINUTES, PAUSE_RANGE, Settings } from './settings.js';
import { BankPage, SitePage } from './sitePage.js';
import { SiteWeb } from './siteWeb.js';
import { Storage } from './storage.js';
import { LANGUAGES, isRtl, outcomeText, text, textsOf } from './texts.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = 'Sound Downloader Desktop';
const VERSION = app.getVersion().replace(/\.0$/, '');
const MAX_LIST_BYTES = 10 * 1024 * 1024;
const LIST_ENDINGS = ['html', 'htm', 'xhtml', 'txt', 'md'];

const ownFolder = app.commandLine.getSwitchValue('user-data-dir');
if (ownFolder) app.setPath('userData', path.resolve(ownFolder));

/** Tests replace the sites by copies on this computer; other addresses are not accepted. */
const testSites = /^http:\/\/127\.0\.0\.1:\d+$/.exec(app.commandLine.getSwitchValue('test-sites'))?.[0];
const homeOf = (id) => testSites ?? SITES[id].home;

const systemName = () => `${{ win32: 'Windows', darwin: 'macOS' }[process.platform] ?? 'Linux'} ${process.getSystemVersion()} (${process.arch})`;

class App {
  #changed = new Set();
  #timer = null;
  #leaving = false;
  #waiting = [];
  window = null;
  /** The page of a site that is open in the window, with its purpose: "login" or "bank". */
  page = null;
  ready = false;

  constructor() {
    const data = app.getPath('userData');
    this.temp = path.join(data, 'parts');
    this.settings = new Settings(path.join(data, 'settings.json'));
    this.store = new ListStore(path.join(data, 'list.json'));
    this.log = new DebugLog(path.join(data, 'logs'), this.settings, { name: NAME, version: VERSION, system: systemName() });
    this.storage = new Storage(app.getPath('downloads'), this.settings);
    const agent = userAgent(app.userAgentFallback, VERSION);
    this.sessions = Object.fromEntries(SITE_IDS.map((id) => [id, siteSession(id, agent)]));
    const web = (id) => new SiteWeb(browserSend(this.sessions[id]));
    const freesound = new Freesound(web('FREESOUND'), homeOf('FREESOUND'));
    const bank = new BigSoundBank(web('BIGSOUNDBANK'), homeOf('BIGSOUNDBANK'));
    this.accounts = new Accounts({ FREESOUND: freesound, BIGSOUNDBANK: bank }, this.log);
    const direct = { FREESOUND: freesound, OPENGAMEART: new OpenGameArt(web('OPENGAMEART'), homeOf('OPENGAMEART')) };
    this.engine = new Engine({ settings: this.settings, store: this.store, log: this.log, direct, bank, storage: this.storage, temp: this.temp });

    this.settings.on('change', () => this.#push('settings'));
    this.store.on('change', () => this.#push('items'));
    this.accounts.on('change', () => this.#push('accounts'));
    this.engine.on('change', () => {
      this.#push('run');
      this.#showProgress();
    });
    this.engine.on('end', () => this.#ended());
    ipcMain.handle('call', (_, name, ...args) => {
      if (!Object.hasOwn(this.calls, name)) throw new Error(`unknown call: ${name}`);
      return this.calls[name](...args);
    });
  }

  t(key, ...args) {
    return text(this.settings.value.language, key, ...args);
  }

  // ---- The window ----------------------------------------------------------------------------

  open() {
    const kept = this.settings.window;
    const visible = kept && screen.getAllDisplays().some(({ workArea: a }) =>
      kept.x < a.x + a.width - 80 && kept.x + kept.width > a.x + 80 && kept.y >= a.y - 10 && kept.y < a.y + a.height - 80);
    const window = this.window = new BrowserWindow({
      width: 1120, height: 780, ...(visible ? { x: kept.x, y: kept.y, width: kept.width, height: kept.height } : {}),
      minWidth: 420, minHeight: 520, show: false, title: NAME, autoHideMenuBar: true,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b1719' : '#f3f6f5',
      ...(process.platform === 'linux' ? { icon: path.join(HERE, '../ui/icon.png') } : {}),
      webPreferences: { preload: path.join(HERE, '../preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    });
    if (visible && kept.maximized) window.maximize();
    window.once('ready-to-show', () => window.show());
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('render-process-gone', (_, { reason }) => {
      this.log.error(new Error(`window: ${reason}`));
      if (!this.#leaving) window.reload();
    });
    window.on('close', (event) => {
      if (this.#leaving) return;
      event.preventDefault();
      this.calls.exit();
    });
    window.loadFile(path.join(HERE, '../ui/index.html'));
    this.log.add('log_start');
  }

  #send(message) {
    if (this.window && !this.window.isDestroyed()) this.window.webContents.send('message', message);
  }

  /** A short message. The window first hears about the changes that belong to it. */
  #notice(message) {
    this.#report();
    this.#send({ notice: message });
  }

  /** Changes come in bursts; the window hears about them at most twenty times a second. */
  #push(part) {
    this.#changed.add(part);
    this.#timer ??= setTimeout(() => this.#report(), 50);
  }

  #report() {
    clearTimeout(this.#timer);
    this.#timer = null;
    if (!this.#changed.size) return;
    const parts = [...this.#changed];
    this.#changed.clear();
    this.#send({ state: Object.assign({}, ...parts.map((p) => this.#part(p))) });
  }

  #part(name) {
    switch (name) {
      case 'settings': {
        const { language } = this.settings.value;
        return { settings: this.settings.value, texts: textsOf(language), rtl: isRtl(language), target: this.storage.root, ...this.#part('log') };
      }
      case 'items':
        return { items: this.store.items.map((i) => ({ ...i, key: keyOf(i), waitsForPage: waitsForPage(i) })) };
      case 'run':
        return { run: { ...this.engine.run, text: outcomeText(this.settings.value.language, this.engine.run) } };
      case 'accounts':
        return { accounts: this.accounts.value };
      case 'log':
        return { log: { manual: this.log.manual, active: this.log.active, until: this.log.activeUntil } };
      case 'page':
        return { page: this.page && { site: this.page.site, purpose: this.page.purpose, host: this.page.view.host, loading: this.page.view.loading, packing: this.page.view.packing === true } };
      default:
        throw new Error(name);
    }
  }

  // ---- A run ---------------------------------------------------------------------------------

  #showProgress() {
    const { run } = this.engine;
    if (run.running) this.blocker ??= powerSaveBlocker.start('prevent-app-suspension');
    if (this.window && !this.window.isDestroyed()) this.window.setProgressBar(run.running ? Math.max(0.01, run.percent / 100) : -1);
  }

  #ended() {
    if (this.blocker !== undefined) powerSaveBlocker.stop(this.blocker);
    this.blocker = undefined;
    this.#showProgress();
    const { run } = this.engine;
    if (this.#leaving) return;
    if (run.zip) {
      shell.showItemInFolder(run.zip);
      this.#notice(this.t('zip_ready'));
    }
    if (this.window.isFocused() || run.outcome === Outcome.STOPPED || !Notification.isSupported()) return;
    let body = outcomeText(this.settings.value.language, run);
    if (run.zip) body = this.t('zip_ready');
    else if (run.outcome === Outcome.FINISHED && this.store.items.some(waitsForPage)) body = this.t('bank_step_short');
    const note = new Notification({ title: NAME, body });
    note.on('click', () => this.show());
    note.show();
  }

  /** Ends a run and waits until it is over. */
  async #stopped() {
    if (!this.engine.run.running) return;
    const end = new Promise((go) => this.engine.once('end', go));
    this.engine.stop();
    await end;
  }

  show() {
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  /** Asks for a missing sign-in first instead of letting dozens of sounds fail. */
  async #prepareStart() {
    const todo = this.store.items.filter((i) => i.selected && i.status !== Status.DONE);
    for (const site of ACCOUNT_IDS) {
      const count = todo.filter((i) => i.site === site).length;
      if (!count) continue;
      const known = this.accounts.value[site];
      const account = known.state === 'signedIn' ? known : await this.accounts.check(site);
      if (account.state === 'signedOut') {
        this.#send({ question: { kind: 'signIn', site, count, others: todo.length > count } });
        return;
      }
    }
    this.engine.start();
  }

  // ---- Lists ---------------------------------------------------------------------------------

  /** Files opened with the app may arrive before the window is ready. */
  receive(files) {
    if (this.ready) this.#load(files);
    else this.#waiting.push(...files);
  }

  async #load(files) {
    if (!files.length || this.engine.run.running) return;
    let added = 0;
    let found = 0;
    let ignored = 0;
    for (const file of files) {
      try {
        // A list is a small text file; anything beyond the limit is not one.
        const { size } = await fs.promises.stat(file);
        if (size > MAX_LIST_BYTES) throw new Error(`too large for a list: ${size} bytes`);
        const list = parseList(await fs.promises.readFile(file), path.basename(file));
        found += list.items.length;
        ignored += list.ignored;
        added += this.store.add(list.items);
        this.log.add('log_list', list.title, list.items.length, list.ignored);
      } catch (e) {
        this.log.error(e);
      }
    }
    if (added) this.engine.clearResult();
    if (!found) this.#notice(this.t('list_nothing'));
    else if (added < found || ignored) this.#notice(this.t('list_loaded_partly', added, found - added, ignored));
    else this.#notice(this.t('list_loaded', added));
  }

  async #pick(options) {
    const { canceled, filePaths } = await dialog.showOpenDialog(this.window, options);
    return canceled ? [] : filePaths;
  }

  // ---- Pages of the sites --------------------------------------------------------------------

  #show(page, site, purpose) {
    this.#closePage();
    this.page = { view: page, site, purpose };
    page.on('change', () => this.#push('page'));
    page.on('gone', () => this.#closePage());
    page.on('failed', (detail) => {
      this.log.add('log_item_failed', SITES[site].label, { problem: 'NETWORK' }, detail);
      this.#notice(this.t('problem_network'));
    });
    this.#push('page');
  }

  #closePage() {
    this.page?.view.close();
    this.page = null;
    this.#push('page');
  }

  #signIn(site) {
    if (!SITES[site]) return;
    this.log.add('log_login_open', SITES[site].label);
    const page = new SitePage(this.window, this.sessions[site], homeOf(site), SITES[site].loginPath);
    this.#show(page, site, 'login');
    page.on('page', async (url) => {
      if (!SITES[site].needsAccount || !url.startsWith(`${homeOf(site)}/`)) return;
      // BigSoundBank shows its form far down on the page.
      page.contents.executeJavaScript('document.getElementById("form-connexion")?.scrollIntoView({ block: "center" })').catch(() => {});
      const account = await this.accounts.check(site);
      if (account.state !== 'signedIn' || this.page?.view !== page) return;
      this.#closePage();
      this.#notice(this.t('login_done', SITES[site].label));
    });
  }

  #openBank() {
    const items = this.store.items.filter(waitsForPage);
    if (!items.length || this.engine.run.running) return;
    const page = new BankPage(this.window, this.sessions.BIGSOUNDBANK, homeOf('BIGSOUNDBANK'), {
      numbers: items.map((i) => i.heart), format: this.settings.value.bankFormat, temp: this.temp,
    });
    this.log.add('log_bank_open', items.length);
    this.#show(page, 'BIGSOUNDBANK', 'bank');
    page.on('started', (file) => {
      this.#closePage();
      this.engine.startBankFile(file);
    });
  }

  // ---- What the window may ask for -----------------------------------------------------------

  calls = {
    init: () => {
      this.ready = true;
      this.accounts.refresh();
      setTimeout(() => this.#load(this.#waiting.splice(0)), 0);
      return {
        name: NAME, version: VERSION, languages: LANGUAGES, formats: BANK_FORMATS, pauseRange: PAUSE_RANGE, logMinutes: LOG_MINUTES,
        sites: SITE_IDS.map((id) => ({ id, label: SITES[id].label, needsAccount: SITES[id].needsAccount })),
        ...Object.assign({}, ...['settings', 'items', 'run', 'accounts', 'page'].map((p) => this.#part(p))),
      };
    },
    openLists: async () => this.#load(await this.#pick({
      properties: ['openFile', 'multiSelections'], filters: [{ name: 'HTML, TXT, MD', extensions: LIST_ENDINGS }, { name: '*', extensions: ['*'] }],
    })),
    loadLists: (files) => this.#load(files.filter((f) => typeof f === 'string' && path.isAbsolute(f))),
    start: () => this.#prepareStart(),
    startAnyway: () => void this.engine.start(),
    stop: () => this.engine.stop(),
    select: (keys, selected) => {
      const wanted = new Set(keys);
      if (!this.engine.run.running) this.store.updateAll((i) => wanted.has(keyOf(i)) && { selected: selected === true });
    },
    reset: async () => {
      await this.#stopped();
      this.store.clear();
      this.engine.clearResult();
      this.log.add('log_reset');
    },
    zip: () => void this.engine.startZip(),
    importZip: async () => {
      const [file] = await this.#pick({ properties: ['openFile'], filters: [{ name: 'ZIP', extensions: ['zip'] }] });
      if (file) this.engine.startImport(file);
    },
    openFolder: async () => {
      // The folder of the first list if there is one yet, otherwise the nearest one that exists.
      const saved = this.store.items.find((i) => i.files.length);
      let folder = saved ? path.join(this.storage.root, path.relative(this.storage.root, saved.files[0].path).split(path.sep)[0]) : this.storage.root;
      while (!fs.existsSync(folder) && path.dirname(folder) !== folder) folder = path.dirname(folder);
      await shell.openPath(folder);
    },

    signIn: (site) => this.#signIn(site),
    signOut: async (site) => {
      if (!ACCOUNT_IDS.includes(site)) return;
      await forget(this.sessions[site]);
      this.log.add('log_signed_out', SITES[site].label);
      await this.accounts.check(site);
    },
    openBank: () => this.#openBank(),
    placePage: (bounds) => this.page?.view.place(bounds && { x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) }),
    pageBack: () => {
      if (!this.page?.view.back()) this.calls.closePage();
    },
    closePage: () => {
      const page = this.page;
      this.#closePage();
      if (page?.purpose === 'login' && SITES[page.site].needsAccount) this.accounts.check(page.site);
    },

    setting: (change) => {
      const { language } = this.settings.value;
      this.settings.update(change);
      if (this.settings.value.language !== language) {
        this.log.add('log_language', { language: this.settings.value.language });
        this.#push('run');
      }
    },
    pickFolder: async () => {
      const [folder] = await this.#pick({ properties: ['openDirectory', 'createDirectory'], defaultPath: this.storage.root });
      if (folder) this.settings.update({ folder });
    },

    logState: () => this.#part('log').log,
    logManual: (on) => {
      this.log.setManual(on === true);
      this.#push('settings');
    },
    logFiles: () => this.log.files(),
    logRead: async (name) => {
      const file = this.log.pathOf(name);
      return file ? fs.promises.readFile(file, 'utf8') : '';
    },
    logShow: (name) => {
      const file = this.log.pathOf(name);
      if (file) shell.showItemInFolder(file);
    },
    logSave: async (name) => {
      const file = this.log.pathOf(name);
      if (!file) return;
      const { canceled, filePath } = await dialog.showSaveDialog(this.window, { defaultPath: path.join(app.getPath('downloads'), name) });
      if (!canceled) await fs.promises.copyFile(file, filePath).catch((e) => this.log.error(e));
    },
    logDeleteAll: () => this.log.deleteAll(),

    exit: () => {
      if (this.engine.run.running) {
        this.show();
        this.#send({ question: { kind: 'exit' } });
      } else {
        this.calls.exitNow();
      }
    },
    exitNow: async () => {
      if (this.#leaving) return;
      this.#leaving = true;
      this.log.add('log_exit');
      this.settings.keepWindow({ ...this.window.getNormalBounds(), maximized: this.window.isMaximized() });
      await Promise.race([this.#stopped(), new Promise((go) => setTimeout(go, 3000))]);
      this.save();
      this.page?.view.close();
      app.quit();
    },
  };

  save() {
    this.store.flush();
    this.settings.flush();
  }
}

/** Lists among the arguments of the program: "Open with", or a file dropped on its icon. */
const listsIn = (args, folder) =>
  args.filter((a) => !a.startsWith('-') && LIST_ENDINGS.includes(path.extname(a).slice(1).toLowerCase())).map((a) => path.resolve(folder, a)).filter((f) => fs.existsSync(f));

let main = null;
const early = listsIn(process.argv.slice(app.isPackaged ? 1 : 2), process.cwd());

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.setAppUserModelId('app.sounddownloader.desktop');
  app.on('second-instance', (_, args, folder) => {
    main?.show();
    main?.receive(listsIn(args.slice(1), folder));
  });
  app.on('open-file', (event, file) => {
    event.preventDefault();
    if (main) main.receive([file]);
    else early.push(file);
  });
  app.on('window-all-closed', () => app.quit());
  process.on('unhandledRejection', (error) => main?.log.error(error));
  process.on('uncaughtException', (error) => {
    const report = main?.log.crash(error);
    main?.save();
    dialog.showErrorBox(NAME, [main ? main.t('log_error') : 'An error occurred', report ?? String(error?.stack ?? error)].join('\n\n'));
    app.exit(1);
  });
  // Not awaited: the program becomes ready only once this file has been run to its end.
  app.whenReady().then(() => {
    // Copying, pasting and quitting need a menu on macOS; elsewhere they work without one.
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    main = new App();
    main.open();
    main.receive(early);
  });
}

