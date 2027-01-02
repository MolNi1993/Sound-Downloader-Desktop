import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
export const sleep = (ms) => new Promise((go) => setTimeout(go, ms));

export async function until(what, test, ms = 20_000) {
  const end = Date.now() + ms;
  for (;;) {
    const result = await test();
    if (result) return result;
    if (Date.now() > end) throw new Error(`not in time: ${what}`);
    await sleep(50);
  }
}

const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

/** One page of the app, driven through the debugging interface of the browser. */
class Page {
  #id = 0;
  #open = new Map();
  #closed = false;

  constructor(socket) {
    this.socket = socket;
    socket.addEventListener('message', ({ data }) => {
      const { id, result, error } = JSON.parse(data);
      this.#open.get(id)?.(error ? { error } : result);
      this.#open.delete(id);
    });
    socket.addEventListener('close', () => {
      this.#closed = true;
      for (const answer of this.#open.values()) answer({ error: { message: 'page closed' } });
    });
  }

  send(method, params = {}) {
    if (this.#closed) return Promise.reject(new Error('page closed'));
    const id = ++this.#id;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.#open.set(id, (r) => (r.error ? reject(new Error(r.error.message)) : resolve(r)));
    });
  }

  async eval(code) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  /** Empty while a page is loading. */
  text() {
    return this.eval('document.body?.innerText ?? ""').catch((e) => {
      if (/context/i.test(e.message)) return '';
      throw e;
    });
  }

  waitText(text, ms) {
    return until(`text "${text}"`, async () => (await this.text()).includes(text), ms).catch(async (e) => {
      throw new Error(`${e.message}\n${await this.text()}`);
    });
  }

  /** Clicks where the control is, like a mouse would. */
  async click(text, kind = 'button, label, input[type=submit]') {
    const spot = await until(`control "${text}"`, () => this.eval(`(() => {
      if (document.visibilityState !== 'visible' || innerWidth < 100) return null;
      const found = [...document.querySelectorAll(${JSON.stringify(kind)})].find((e) => !e.disabled && e.getClientRects().length && (e.innerText || e.value || e.ariaLabel || '').trim().startsWith(${JSON.stringify(text)}));
      if (!found) return null;
      found.scrollIntoView({ block: 'center' });
      const b = found.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    })()`));
    const mouse = (type) => this.send('Input.dispatchMouseEvent', { type, ...spot, button: 'left', clickCount: 1 });
    await mouse('mousePressed');
    // The click may have closed the page before it is reported as done.
    await mouse('mouseReleased').catch(() => {});
  }

  /** Drops a file into the window. */
  async drop(file) {
    const data = { items: [], files: [file], dragOperationsMask: 1 };
    // The window takes files as soon as it has drawn its buttons.
    await until('visible window', () => this.eval('document.visibilityState === "visible" && innerWidth > 100 && document.querySelector("button") !== null'));
    // One drawn frame, so that the browser knows what is under the mouse.
    await this.eval('new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))');
    for (const type of ['dragEnter', 'dragOver', 'drop']) await this.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data });
  }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }
}

/** Starts the app, or a finished build named by the environment variable APP, with a folder of its own. */
export async function launch({ sites, settings = {}, files = [], folder = fs.mkdtempSync(path.join(os.tmpdir(), 'app-')), more = [] }) {
  const data = path.join(folder, 'data');
  fs.mkdirSync(data, { recursive: true });
  const settingsFile = path.join(data, 'settings.json');
  if (!fs.existsSync(settingsFile)) fs.writeFileSync(settingsFile, JSON.stringify({ folder: path.join(folder, 'out'), pauseSeconds: 2, languageChosen: true, ...settings }));
  const port = await freePort();
  const [program, ...before] = process.env.APP ? process.env.APP.split(' ') : [createRequire(import.meta.url)('electron'), root];
  const native = process.env.APP_PATHS === 'wine' ? (p) => `Z:${p.replaceAll('/', '\\')}` : (p) => p;
  const args = [...before, `--user-data-dir=${native(data)}`, `--test-sites=${sites.base}`, `--remote-debugging-port=${port}`, '--no-sandbox', ...more, ...files.map(native)];
  const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => { output += d; });
  const ended = new Promise((go) => child.once('exit', (code) => {
    // Helpers that outlive the app must not keep the tests waiting.
    child.stdout.destroy();
    child.stderr.destroy();
    go(code);
  }));

  const page = async (test, ms = 30_000) => {
    const target = await until('page', async () => {
      if (child.exitCode !== null) throw new Error(`the app has ended:\n${output}`);
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
      return list.find((t) => t.type === 'page' && test(t.url));
    }, ms);
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve);
      socket.addEventListener('error', reject);
    });
    return new Page(socket);
  };
  const window = await page((url) => url.startsWith('file:'), 60_000);
  await until('window', () => window.eval('Boolean(document.querySelector("#screen > *"))'));
  return {
    folder, ended, child, page, native, window,
    out: (name) => path.join(folder, 'out', name),
    site: () => page((url) => url.startsWith(sites.base)),
    output: () => output,
    kill: () => child.kill('SIGKILL'),
  };
}
