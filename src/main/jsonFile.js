import fs from 'node:fs';
import path from 'node:path';

/** A small text file that is always complete on disk: written next to it first, then put in its place. */
export class JsonFile {
  #timer = null;
  #text = null;

  constructor(file) {
    this.file = file;
  }

  read() {
    try {
      return fs.readFileSync(this.file, 'utf8');
    } catch {
      return null;
    }
  }

  /** Changes come in bursts, so only the last one of a short while is written. */
  write(text) {
    this.#text = text;
    this.#timer ??= setTimeout(() => this.flush(), 200);
  }

  flush() {
    clearTimeout(this.#timer);
    this.#timer = null;
    if (this.#text === null) return;
    const text = this.#text;
    this.#text = null;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(`${this.file}.new`, text);
      fs.renameSync(`${this.file}.new`, this.file);
    } catch {
      // A full or locked disk must not stop the app; the next change tries again.
    }
  }
}
