import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { pipeline } from 'node:stream/promises';
import { matchFiles } from './bigSoundBank.js';
import { Problem, SITES, SITE_IDS, SiteError, Status, Stopped, keyOf, throwIfStopped, waitsForPage } from './models.js';
import { cleanFolder, cleanName } from './names.js';
import { ProgressMeter } from './progressMeter.js';
import { freeSpace } from './storage.js';
import { text } from './texts.js';
import { isZip, readZip, writeZip } from './zip.js';

const CREDITS = 'Credits.txt';
const SPARE_BYTES = 50_000_000;
const MAX_WAIT_SECONDS = 600;
const WEEK_MS = 7 * 24 * 3600_000;
/** Problems of a single file of a page; anything else concerns the whole site or the computer. */
const ONLY_THIS_FILE = new Set([Problem.GONE, Problem.REFUSED, Problem.LAYOUT, Problem.SERVER]);

/** Phases of a run; each has a text ("phase_" and the name in lower case). */
export const Phase = {
  IDLE: 'IDLE', PREPARE: 'PREPARE', OPEN: 'OPEN', DOWNLOAD: 'DOWNLOAD', HEARTS: 'HEARTS', UNPACK: 'UNPACK', TIDY: 'TIDY', PAUSE: 'PAUSE',
  RETRY: 'RETRY', ZIP: 'ZIP',
};

export const Outcome = { NONE: 'NONE', FINISHED: 'FINISHED', STOPPED: 'STOPPED', NETWORK: 'NETWORK', STORAGE: 'STORAGE' };

const IDLE_RUN = {
  running: false, phase: Phase.IDLE, percent: 0, elapsedMs: 0, remainingMs: null, title: '', done: 0, failed: 0, total: 0, waitSeconds: 0,
  outcome: Outcome.NONE,
  /** A site allows no more downloads today. */
  limited: false,
  /** Path of a ZIP file that has just been made. */
  zip: null,
};

/** The whole site is out for this run, for example because the session has ended. */
class SiteDown extends Error {
  constructor(problem) {
    super(problem);
    this.problem = problem;
  }
}

/** The run cannot go on at all. */
class RunOver extends Error {
  constructor(outcome) {
    super(outcome);
    this.outcome = outcome;
  }
}

/** Works through the list. */
export class Engine extends EventEmitter {
  run = IDLE_RUN;
  #job = Promise.resolve();
  #abort = new AbortController();
  #meter = null;

  /**
   * @param options "direct" holds the sites that hand out their sounds one after another, each with
   * open(item) and download(file, …); "timeFactor" lets tests run without real waiting
   */
  constructor({ settings, store, log, direct, bank, storage, temp, clock = Date.now, timeFactor = 1 }) {
    super();
    Object.assign(this, { settings, store, log, direct, bank, storage, temp, clock, timeFactor });
  }

  start() {
    return this.#launch(() => this.#downloadAll());
  }

  startZip() {
    return this.#launch(() => this.#makeZip());
  }

  startImport(file) {
    return this.#launch(() => this.#importZip(file));
  }

  /**
   * Takes over the file that the user has started on the page of BigSoundBank. It has
   * receive(target, onProgress), stop() and close().
   */
  startBankFile(file) {
    return this.#launch((signal) => {
      signal.addEventListener('abort', () => file.stop());
      return this.#receiveBankFile(file);
    });
  }

  #launch(work) {
    if (this.run.running) return this.#job;
    const previous = this.#job;
    this.#abort = new AbortController();
    this.#set({ ...IDLE_RUN, running: true, phase: Phase.PREPARE });
    this.#job = previous.then(() => this.#guarded(work));
    return this.#job;
  }

  stop() {
    this.#abort.abort();
  }

  clearResult() {
    if (!this.run.running) this.#set(IDLE_RUN);
  }

  get #signal() {
    return this.#abort.signal;
  }

  #set(change) {
    this.run = { ...this.run, ...change };
    this.emit('change');
  }

  async #guarded(work) {
    const ticker = setInterval(() => this.#tick(), 1000);
    let outcome = Outcome.FINISHED;
    this.log.working = true;
    try {
      await work(this.#signal);
    } catch (e) {
      if (e instanceof Stopped || e.name === 'AbortError') outcome = Outcome.STOPPED;
      else if (e instanceof RunOver) outcome = e.outcome;
      else {
        this.log.error(e);
        outcome = e instanceof SiteError && e.problem !== Problem.STORAGE ? Outcome.NETWORK : Outcome.STORAGE;
      }
    } finally {
      clearInterval(ticker);
    }
    this.store.updateAll((i) => i.status === Status.RUNNING && { status: Status.WAITING });
    this.#tick();
    this.#meter = null;
    this.log.add('log_run_end', { outcome }, this.run.done, this.run.failed);
    this.log.working = false;
    this.#set({ running: false, phase: Phase.IDLE, outcome, waitSeconds: 0, title: '' });
    this.emit('end');
  }

  #tick() {
    const m = this.#meter;
    if (m) this.#set({ percent: m.percent(), elapsedMs: m.elapsed(), remainingMs: m.remaining() });
  }

  #phase(phase, title = this.run.title) {
    this.#set({ phase, title, waitSeconds: 0 });
  }

  // ---- Downloading ---------------------------------------------------------------------------

  async #downloadAll() {
    const todo = this.store.items.filter((i) => i.selected && i.status !== Status.DONE);
    this.store.updateAll((i) => i.selected && i.status === Status.FAILED && { status: Status.WAITING, problem: Problem.NONE });
    const bySite = Object.fromEntries(SITE_IDS.map((id) => [id, todo.filter((i) => i.site === id)]));
    await this.#prepareTemp();

    this.#meter = new ProgressMeter(todo.map((i) => ({ key: keyOf(i), weight: i.sizeBytes })), this.clock);
    this.#set({ total: todo.length });
    this.log.add('log_run_start', ...SITE_IDS.map((id) => bySite[id].length), this.storage.root);
    await this.#checkSpace(todo);

    try {
      for (const [id, access] of Object.entries(this.direct)) await this.#siteRun(bySite[id], () => this.#runDirect(SITES[id], access, bySite[id]));
      await this.#siteRun(bySite.BIGSOUNDBANK, () => this.#markForBank(bySite.BIGSOUNDBANK));
    } finally {
      // Also after a stop: whatever has been saved gets its credits.
      await this.#writeCredits();
    }
  }

  async #prepareTemp() {
    try {
      await fs.promises.mkdir(this.temp, { recursive: true });
      for (const name of await fs.promises.readdir(this.temp)) {
        const file = path.join(this.temp, name);
        if ((await fs.promises.stat(file)).mtimeMs < this.clock() - WEEK_MS) await fs.promises.rm(file, { force: true });
      }
    } catch (e) {
      throw new SiteError(Problem.STORAGE, String(e));
    }
  }

  async #checkSpace(items) {
    const needed = items.reduce((sum, i) => sum + i.sizeBytes, 0);
    const largest = items.reduce((max, i) => Math.max(max, i.sizeBytes), 0);
    for (const [free, wanted] of [[await this.storage.free(), needed], [await freeSpace(this.temp), largest]]) {
      if (free === null || free >= wanted + SPARE_BYTES) continue;
      this.log.add('log_space', Math.round(wanted / 1e6), Math.round(free / 1e6));
      throw new RunOver(Outcome.STORAGE);
    }
  }

  /** Runs [work]; if the site drops out, its remaining sounds get the reason. */
  async #siteRun(items, work) {
    if (!items.length) return;
    try {
      await work();
    } catch (e) {
      if (!(e instanceof SiteDown)) throw e;
      this.log.add('log_site_down', SITES[items[0].site].label, e);
      if (e.problem === Problem.LIMIT) this.#set({ limited: true });
      const keys = new Set(items.map(keyOf));
      const open = this.store.items.filter((i) => keys.has(keyOf(i)) && (i.status === Status.WAITING || i.status === Status.RUNNING));
      for (const item of open) this.#fail(item, e.problem);
    }
  }

  async #runDirect(site, access, items) {
    let refusedInARow = 0;
    for (const [index, item] of items.entries()) {
      const key = keyOf(item);
      if (index > 0) await this.#pauseFor(site);
      this.#phase(Phase.OPEN, item.title);
      this.store.update(key, { status: Status.RUNNING, problem: Problem.NONE });
      this.log.add('log_item', index + 1, items.length, item.title, item.url);
      try {
        const page = await this.#retrying(site, () => access.open(item, this.#signal));
        this.store.update(key, {
          // A list may say more about the author than the page, for example who made the recording.
          author: item.author.includes(page.author) ? item.author : page.author,
          license: page.license || item.license, licenseUrl: page.licenseUrl || item.licenseUrl, attribution: page.attribution,
        });
        await this.#loadFiles(site, access, item, page.files);
        this.store.update(key, { status: Status.DONE });
        this.#set({ done: this.run.done + 1 });
        refusedInARow = 0;
      } catch (e) {
        if (!(e instanceof SiteError)) throw e;
        // A sound that no longer exists says nothing about the site.
        if (e.problem !== Problem.GONE) refusedInARow++;
        this.#handle(item, e, refusedInARow);
      }
      this.#meter.finish(key);
      this.#tick();
    }
  }

  /** Loads the files of a sound page, without those that an earlier run has already saved. */
  async #loadFiles(site, access, item, files) {
    const key = keyOf(item);
    const there = new Map();
    for (const f of item.files) if (f.source && (await fs.promises.stat(f.path).catch(() => null))?.isFile()) there.set(f.source, f);
    this.store.update(key, { files: [...there.values()] });
    let before = 0;
    let first = true;
    let missing = null;
    for (const [n, file] of files.entries()) {
      const old = there.get(file.url);
      if (old) {
        before += old.bytes;
        continue;
      }
      if (!first || site.minPauseSeconds) await this.#pauseFor(site);
      first = false;
      this.#phase(Phase.DOWNLOAD, files.length > 1 ? `${item.title} (${n + 1}/${files.length})` : item.title);
      const part = path.join(this.temp, cleanName(`${site.id.toLowerCase()}-${item.id}`, { length: 80 }) + (n ? `-${n}` : ''));
      const rest = files.slice(n + 1).reduce((sum, f) => sum + f.sizeBytes, 0);
      try {
        const result = await this.#retrying(site, () => access.download(file, item, part, {
          signal: this.#signal,
          onProgress: (done, total) => {
            const size = total || file.sizeBytes;
            this.#meter.transfer(key, before + done, size ? before + size + rest : 0);
          },
        }));
        const saved = await this.storage.save(this.#foldersOf(item), this.#freeName(item, result.fileName || file.name), part);
        this.log.add('log_saved', saved.name, saved.bytes);
        this.store.update(key, { files: [...this.store.get(key).files, { ...saved, source: file.url }] });
        before += saved.bytes;
      } catch (e) {
        // One dead link must not cost the other files of the page.
        if (!(e instanceof SiteError) || files.length === 1 || !ONLY_THIS_FILE.has(e.problem)) throw e;
        this.log.add('log_item_failed', file.name, e, e.detail);
        missing ??= e;
      }
    }
    if (missing) throw missing;
  }

  async #pauseFor(site) {
    this.#phase(Phase.PAUSE);
    await this.#pause(Math.max(this.settings.value.pauseSeconds, site.minPauseSeconds) * 1000);
  }

  /** Decides what a failure means for the run: only this sound, the whole site, or everything. */
  #handle(item, e, inARow) {
    this.log.add('log_item_failed', item.title, e, e.detail);
    switch (e.problem) {
      case Problem.LOGIN:
      case Problem.CHECK:
      case Problem.BUSY:
      case Problem.LIMIT:
        throw new SiteDown(e.problem);
      case Problem.NETWORK:
        throw new RunOver(Outcome.NETWORK);
      case Problem.STORAGE:
        throw new RunOver(Outcome.STORAGE);
      case Problem.GONE:
        this.#fail(item, e.problem);
        break;
      default:
        this.#fail(item, e.problem);
        if (inARow >= 3) throw new SiteDown(e.problem);
    }
  }

  #fail(item, problem) {
    this.store.update(keyOf(item), { status: Status.FAILED, problem });
    this.#set({ failed: this.run.failed + 1 });
  }

  /** Sets the hearts. The rest is up to the user, on the page of the site. */
  async #markForBank(items) {
    this.#phase(Phase.HEARTS, SITES.BIGSOUNDBANK.label);
    this.log.add('log_bank_start', items.length);
    let marked = 0;
    try {
      for (const [index, item] of items.entries()) {
        if (index > 0) await this.#pause(1500);
        this.#phase(Phase.HEARTS, item.title);
        this.store.update(keyOf(item), { status: Status.RUNNING, problem: Problem.NONE });
        try {
          const heart = await this.#retrying(SITES.BIGSOUNDBANK, () => this.bank.heart(item, this.#signal));
          if (!heart.active) {
            // Known before the request, so that a stop in the middle of it does not leave a forgotten heart.
            this.store.update(keyOf(item), { heartByApp: true });
            if (!await this.bank.press(heart, this.#signal)) throw new SiteError(Problem.LAYOUT, 'heart stays empty');
            this.log.add('log_heart_added', item.title);
          }
          this.store.update(keyOf(item), { status: Status.WAITING, heart: heart.sent });
          marked++;
        } catch (e) {
          if (!(e instanceof SiteError) || (e.problem !== Problem.GONE && e.problem !== Problem.LAYOUT)) throw e;
          this.log.add('log_item_failed', item.title, e, e.detail);
          this.#fail(item, e.problem);
        }
      }
      this.log.add('log_bank_ready', marked);
    } catch (e) {
      throw this.#bankFailure(e);
    }
  }

  #bankFailure(e) {
    if (!(e instanceof SiteError)) return e;
    this.log.add('log_item_failed', SITES.BIGSOUNDBANK.label, e, e.detail);
    if (e.problem === Problem.NETWORK) return new RunOver(Outcome.NETWORK);
    if (e.problem === Problem.STORAGE) return new RunOver(Outcome.STORAGE);
    return new SiteDown(e.problem);
  }

  async #receiveBankFile(file) {
    const items = this.store.items.filter(waitsForPage);
    const expected = items.reduce((sum, i) => sum + i.sizeBytes, 0);
    this.#meter = new ProgressMeter([{ key: 'bank', weight: expected }], this.clock);
    this.#set({ total: items.length });
    this.#phase(Phase.DOWNLOAD, SITES.BIGSOUNDBANK.label);
    this.log.add('log_bank_caught', items.length);
    const zip = path.join(this.temp, 'bigsoundbank.zip');
    try {
      await this.#prepareTemp();
      await this.#siteRun(items, async () => {
        try {
          const result = await file.receive(zip, (done, total) => this.#meter.transfer('bank', done, total || Math.max(expected, done)));
          this.#phase(Phase.UNPACK);
          await this.#unpack(zip, result.fileName, items);
        } catch (e) {
          throw this.#bankFailure(e);
        }
      });
      this.#meter.finish('bank');
      this.#tick();
    } finally {
      file.close();
      await fs.promises.rm(zip, { force: true }).catch(() => {});
      await this.#writeCredits();
    }
    await this.#tidyHearts();
  }

  /** Removes the hearts the app has set, but only of sounds that have arrived. */
  async #tidyHearts() {
    const items = this.store.items.filter((i) => i.status === Status.DONE && i.heartByApp);
    if (!this.settings.value.removeHearts || !items.length) return;
    this.#phase(Phase.TIDY, SITES.BIGSOUNDBANK.label);
    let removed = 0;
    for (const item of items) {
      await this.#pause(800);
      try {
        const heart = await this.bank.heart(item, this.#signal);
        if (heart.active) await this.bank.press(heart, this.#signal);
        this.store.update(keyOf(item), { heart: '', heartByApp: false });
        removed++;
      } catch (e) {
        if (!(e instanceof SiteError)) throw e;
        this.log.add('log_heart_stays', item.title, e);
        if (e.problem !== Problem.GONE) break;
      }
    }
    this.log.add('log_hearts_removed', removed);
  }

  /** Sorts the files of a BigSoundBank ZIP into the folders of the list. */
  async #unpack(file, fileName, items) {
    if (!await isZip(file)) {
      // A single favorite may arrive as it is, without a ZIP around it.
      const item = matchFiles([fileName], items).get(fileName);
      if (!item) throw new SiteError(Problem.LAYOUT, `not a ZIP: ${fileName}`);
      this.#complete(item, await this.storage.save(this.#foldersOf(item), this.#freeName(item, fileName), file));
      return;
    }
    await readZip(file, async (names, open) => {
      const matches = matchFiles(names, items);
      for (const [name, item] of matches) {
        throwIfStopped(this.#signal);
        const target = this.#freeName(item, name.split('/').pop());
        this.#complete(item, await this.storage.write(this.#foldersOf(item), target, async (part) => {
          await pipeline(await open(name), fs.createWriteStream(part), { signal: this.#signal });
        }));
      }
      const found = new Set([...matches.values()].map(keyOf));
      const missing = items.filter((i) => !found.has(keyOf(i)));
      for (const item of missing) this.#fail(item, Problem.NOT_IN_ZIP);
      this.log.add('log_unpacked', names.length, found.size, missing.length);
    });
  }

  #complete(item, saved) {
    this.log.add('log_saved', saved.name, saved.bytes);
    this.store.update(keyOf(item), {
      status: Status.DONE, problem: Problem.NONE, files: [{ ...saved, source: '' }],
    });
    this.#set({ done: this.run.done + 1 });
  }

  /** A ZIP the user got from BigSoundBank in the browser. */
  async #importZip(file) {
    const open = this.store.items.filter((i) => i.site === SITES.BIGSOUNDBANK.id && i.status !== Status.DONE);
    this.#meter = new ProgressMeter([{ key: 'import', weight: 1 }], this.clock);
    this.#set({ total: open.length });
    this.#phase(Phase.UNPACK, SITES.BIGSOUNDBANK.label);
    this.log.add('log_import', open.length);
    try {
      if (!await isZip(file)) throw new Error(`not a ZIP: ${path.basename(file)}`);
      await this.#unpack(file, '', open);
    } catch (e) {
      if (e instanceof SiteError || e instanceof Stopped || e.name === 'AbortError') throw e;
      throw new SiteError(Problem.STORAGE, String(e));
    }
    this.#meter.finish('import');
    await this.#writeCredits();
    await this.#tidyHearts();
  }

  // ---- Results -------------------------------------------------------------------------------

  #foldersOf(item) {
    return [item.list || 'Sounds', this.settings.value.categoryFolders ? item.category : ''].filter((f) => f.trim());
  }

  /** Two different sounds must never overwrite each other. */
  #freeName(item, wanted) {
    const name = cleanName(wanted, { fallback: `${SITES[item.site].label}-${item.id}` });
    const taken = new Set(this.store.items.flatMap((i) => i.files.map((f) => f.path.toLowerCase())));
    return freeAmong(name, item, (wanted) => !taken.has(this.storage.pathOf(this.#foldersOf(item), wanted).toLowerCase()));
  }

  #creditsText(items) {
    const code = this.settings.value.language;
    const blocks = items.map((item) => {
      const author = item.author && ` – ${item.author}`;
      const license = [item.license, item.licenseUrl].filter(Boolean).join(' – ');
      return [
        ...item.files.map((f) => f.name), `  “${item.title}”${author} (${SITES[item.site].label})`,
        ...(license ? [`  ${text(code, 'credits_license')} ${license}`] : []),
        ...(item.attribution ? [`  ${item.attribution}`] : []), `  ${item.url}`,
      ].join('\r\n');
    });
    return `\uFEFF${[text(code, 'credits_title', items[0].list), ...blocks].join('\r\n\r\n')}\r\n`;
  }

  /** Author, license and source of every sound: CC BY requires naming them. */
  async #writeCredits() {
    for (const [folder, items] of byFolder(this.store.items.filter((i) => i.files.length))) {
      try {
        await this.storage.write([folder], CREDITS, (part) => fs.promises.writeFile(part, this.#creditsText(items)));
      } catch (e) {
        if (!(e instanceof SiteError)) throw e;
        this.log.add('log_item_failed', CREDITS, e, e.detail);
      }
    }
  }

  async #makeZip() {
    const items = this.store.items.filter((i) => i.files.length);
    if (!items.length) return;
    this.#meter = new ProgressMeter(items.flatMap((i) => i.files.map((f) => ({ key: f.path, weight: f.bytes }))), this.clock);
    this.#set({ total: items.length });
    this.#phase(Phase.ZIP);
    this.log.add('log_zip_start', items.length);
    const lists = byFolder(items);
    const entries = [];
    const names = new Set();
    for (const [folder, sounds] of lists) {
      const top = lists.size > 1 ? `${folder}/` : '';
      for (const item of sounds) {
        const found = [];
        for (const file of item.files) {
          const stat = await fs.promises.stat(file.path).catch(() => null);
          if (stat?.isFile()) {
            found.push({ file, stat });
            continue;
          }
          // Moved or deleted by the user since the download.
          this.log.add('log_zip_missing', file.name);
          this.#meter.finish(file.path);
        }
        const complete = found.length === item.files.length;
        if (!complete) this.#set({ failed: this.run.failed + 1 });
        const folders = this.#foldersOf(item).slice(1).map((f) => `${cleanFolder(f)}/`).join('');
        for (const [n, { file, stat }] of found.entries()) {
          // The folder setting may have changed since the download, so two sounds can end up in one folder here.
          const name = top + folders + freeAmong(file.name, item, (wanted) => !names.has((top + folders + wanted).toLowerCase()));
          names.add(name.toLowerCase());
          entries.push({ name, path: file.path, key: file.path, title: file.name, size: stat.size, mtime: stat.mtime, last: complete && n === found.length - 1 });
        }
      }
      entries.push({ name: top + CREDITS, text: this.#creditsText(sounds) });
    }
    const first = lists.keys().next().value;
    const saved = await this.storage.write([first], `${first}.zip`, (part) =>
      writeZip(fs.createWriteStream(part), entries, {
        signal: this.#signal,
        onStart: (entry) => this.#phase(Phase.ZIP, entry.title),
        onData: (entry, done) => this.#meter.transfer(entry.key, done, entry.size),
        onFile: (entry) => {
          this.#meter.finish(entry.key);
          if (entry.last) this.#set({ done: this.run.done + 1 });
        },
      }));
    this.log.add('log_saved', saved.name, saved.bytes);
    this.#set({ zip: saved.path });
  }

  // ---- Waiting -------------------------------------------------------------------------------

  #pause(ms) {
    const signal = this.#signal;
    return new Promise((resolve, reject) => {
      if (signal.aborted) return void reject(new Stopped('stopped'));
      const stop = () => {
        clearTimeout(timer);
        reject(new Stopped('stopped'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', stop);
        resolve();
      }, ms * this.timeFactor);
      signal.addEventListener('abort', stop, { once: true });
    });
  }

  /** Repeats a step after a disturbance: short waits for the network, longer ones if the site asks for it. */
  async #retrying(site, work) {
    const before = this.run.phase;
    for (let attempt = 1; ; attempt++) {
      try {
        return await work();
      } catch (e) {
        if (!(e instanceof SiteError)) throw e;
        const wanted = waitFor(e, attempt);
        if (wanted === null || wanted > MAX_WAIT_SECONDS) throw e;
        const seconds = Math.max(wanted, site.minPauseSeconds);
        this.log.add('log_retry', e, e.detail, seconds, attempt);
        for (let left = seconds; left > 0; left--) {
          this.#set({ phase: Phase.RETRY, waitSeconds: left });
          await this.#pause(1000);
        }
        this.#phase(before);
      }
    }
  }
}

/** Sounds by the folder of their list. */
const byFolder = (items) => Map.groupBy(items, (i) => cleanFolder(i.list || 'Sounds'));

/** A name that is not in use yet: as it is, with the number of the sound, or with a counter as well. */
function freeAmong(name, item, isFree) {
  const id = cleanName(item.id, { length: 40 });
  for (let n = 1; ; n++) {
    const wanted = n === 1 ? name : n === 2 ? `${id}_${name}` : `${id}_${n - 1}_${name}`;
    if (isFree(wanted)) return wanted;
  }
}

/** Seconds until the next attempt, or null if another one makes no sense. */
function waitFor(e, attempt) {
  switch (e.problem) {
    case Problem.NETWORK:
      return [3, 10, 30, 60][attempt - 1] ?? null;
    case Problem.SERVER:
    case Problem.BROWSER:
      return [5, 20][attempt - 1] ?? null;
    case Problem.BUSY:
      return attempt <= 3 ? e.retryAfterSeconds ?? 30 * 2 ** (attempt - 1) : null;
    default:
      return null;
  }
}
