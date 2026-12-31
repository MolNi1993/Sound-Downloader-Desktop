import { EventEmitter } from 'node:events';
import { JsonFile } from './jsonFile.js';
import { LANGUAGES } from './texts.js';

/** At least two seconds: Freesound allows 30 downloads a minute. */
export const PAUSE_RANGE = [2, 30];
export const LOG_MINUTES = [1, 1440];
export const BANK_FORMATS = ['wav', 'mp3', 'flac', 'ogg', 'm4a', 'aac', 'aiff', 'bwf-en'];

const whole = (value, [low, high]) => Number.isInteger(value) && value >= low && value <= high;
const isBoolean = (value) => typeof value === 'boolean';

/** Every setting with its default and the values it may have. */
const FIELDS = {
  language: ['en', (v) => LANGUAGES.some((l) => l.code === v)],
  languageChosen: [false, isBoolean],
  /** Minutes of logging after every start of the app once the first 24 hours are over. */
  logMinutes: [1, (v) => whole(v, LOG_MINUTES)],
  logPermanent: [false, isBoolean],
  /** Folder picked by the user, or null for the Downloads folder. */
  folder: [null, (v) => v === null || (typeof v === 'string' && v !== '')],
  categoryFolders: [true, isBoolean],
  bankFormat: ['wav', (v) => BANK_FORMATS.includes(v)],
  removeHearts: [true, isBoolean],
  /** Seconds between two sounds. */
  pauseSeconds: [3, (v) => whole(v, PAUSE_RANGE)],
};

export class Settings extends EventEmitter {
  constructor(file, clock = Date.now) {
    super();
    this.file = new JsonFile(file);
    let stored = {};
    try {
      stored = JSON.parse(this.file.read()) ?? {};
    } catch {
      // A damaged file means defaults.
    }
    this.value = Object.fromEntries(Object.entries(FIELDS).map(([name, [standard, valid]]) => [name, valid(stored[name]) ? stored[name] : standard]));
    /** Size and place of the window. */
    this.window = stored.window ?? null;
    /** Time of the very first start; the log is on for 24 hours from here. */
    this.firstStart = stored.firstStart > 0 ? stored.firstStart : clock();
    this.#save();
  }

  /** Values that make no sense are ignored. */
  update(change) {
    const next = { ...this.value };
    for (const [name, value] of Object.entries(change)) if (FIELDS[name]?.[1](value)) next[name] = value;
    this.value = next;
    this.#save();
    this.emit('change');
  }

  keepWindow(bounds) {
    this.window = bounds;
    this.#save();
  }

  #save() {
    this.file.write(JSON.stringify({ ...this.value, firstStart: this.firstStart, window: this.window }, null, 2));
  }

  flush() {
    this.file.flush();
  }
}
