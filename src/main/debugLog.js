import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES, outcomeText, problemText, text } from './texts.js';

const FIRST_PERIOD_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 8 * 1024 * 1024;
const KEEP = 20;

const two = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const time = (d, mark) => [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(mark);
const stamp = (ms) => {
  const d = new Date(ms);
  return `${day(d)} ${time(d, ':')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
};
const fileStamp = (ms) => {
  const d = new Date(ms);
  return `${day(d)}_${time(d, '-')}`;
};

/**
 * Debug log: one text file per use of the app. It never receives passwords, cookies or tokens.
 *
 * Active for 24 hours after the first start, later for the set number of minutes after each start,
 * permanently if the user wants that, or at once when switched on by hand. A download that is running is
 * always logged to its end, because the reasons for a failure would be missing otherwise.
 */
export class DebugLog {
  #sessionStart;
  #file = null;
  /** Switched on by hand, until the app is closed or the switch is turned off. */
  manual = false;
  /** Set while the app works through a list. */
  working = false;

  /** @param {{name: string, version: string, system: string}} about what the head of a file says */
  constructor(folder, settings, about, clock = Date.now) {
    this.folder = folder;
    this.settings = settings;
    this.about = about;
    this.clock = clock;
    this.#sessionStart = clock();
  }

  setManual(on) {
    if (on) this.manual = true;
    this.add(on ? 'log_manual_on' : 'log_manual_off');
    this.manual = on;
  }

  get active() {
    const now = this.clock();
    const s = this.settings;
    return this.manual || this.working || s.value.logPermanent || now - s.firstStart < FIRST_PERIOD_MS || now - this.#sessionStart < s.value.logMinutes * 60_000;
  }

  /** End of the current automatic period, or null if the log is on without a limit or already off. */
  get activeUntil() {
    if (this.manual || this.settings.value.logPermanent) return null;
    const end = Math.max(this.settings.firstStart + FIRST_PERIOD_MS, this.#sessionStart + this.settings.value.logMinutes * 60_000);
    return end > this.clock() ? end : null;
  }

  get #language() {
    return this.settings.value.language;
  }

  /** Reasons and results ({problem}, {outcome}, {account}) appear in the language of the log, too. */
  #line(key, args) {
    const code = this.#language;
    const words = args.map((arg) => {
      if (arg?.problem) return `${problemText(code, arg.problem)} [${arg.problem}]`;
      if (arg?.outcome) return arg.outcome === 'FINISHED' ? `${text(code, 'done')}.` : outcomeText(code, arg);
      if (arg?.account) return text(code, arg.account === 'signedIn' ? 'account_signed_in' : 'account_signed_out');
      if (arg?.language) return LANGUAGES.find((l) => l.code === arg.language)?.name ?? arg.language;
      return arg;
    });
    return text(code, key, ...words);
  }

  add(key, ...args) {
    if (this.active) this.#write(this.#line(key, args));
  }

  error(error) {
    if (this.active) this.#write(`${this.#line('log_error', [])}\n${String(error?.stack ?? error).split('\n').slice(0, 25).join('\n')}`);
  }

  #write(line) {
    const now = this.clock();
    try {
      this.#file ??= this.#create(now);
      if (fs.statSync(this.#file).size < MAX_BYTES) fs.appendFileSync(this.#file, `${stamp(now)}  ${line}\n`);
    } catch {
      // The log must never be the reason for a failure.
      this.#file = null;
    }
  }

  #create(now) {
    fs.mkdirSync(this.folder, { recursive: true });
    for (const old of this.files().slice(KEEP - 1)) fs.rmSync(path.join(this.folder, old.name), { force: true });
    const code = this.#language;
    const file = path.join(this.folder, `debug_${fileStamp(now)}.txt`);
    const head = [
      text(code, 'log_header', this.about.name), text(code, 'log_header_version', this.about.version),
      text(code, 'log_header_system', this.about.system), text(code, 'log_header_note'),
    ];
    fs.writeFileSync(file, `${head.join('\n')}\n\n`);
    return file;
  }

  /** Newest first. */
  files() {
    try {
      return fs.readdirSync(this.folder).filter((n) => /^(debug|crash)_[\w-]+\.txt$/.test(n)).map((name) => {
        const { size, mtimeMs } = fs.statSync(path.join(this.folder, name));
        return { name, size, mtimeMs };
      }).sort((a, b) => b.mtimeMs - a.mtimeMs);
    } catch {
      return [];
    }
  }

  /** Full path of one of the files, or null for any other name. */
  pathOf(name) {
    return this.files().some((f) => f.name === name) ? path.join(this.folder, name) : null;
  }

  deleteAll() {
    for (const { name } of this.files()) fs.rmSync(path.join(this.folder, name), { force: true });
    this.#file = null;
  }

  /** Writes a crash report even if the log is switched off. Returns its path. */
  crash(error) {
    try {
      fs.mkdirSync(this.folder, { recursive: true });
      const now = this.clock();
      const file = path.join(this.folder, `crash_${fileStamp(now)}.txt`);
      fs.writeFileSync(file, `${this.about.name} ${this.about.version}, ${this.about.system}\n${stamp(now)}\n\n${error?.stack ?? error}\n`);
      return file;
    } catch {
      return null;
    }
  }
}
