import { EventEmitter } from 'node:events';
import { JsonFile } from './jsonFile.js';
import { keyOf, soundItemsFromJson } from './models.js';

/** The loaded sounds with their progress. Survives a restart of the app. */
export class ListStore extends EventEmitter {
  constructor(file) {
    super();
    this.file = new JsonFile(file);
    try {
      this.items = soundItemsFromJson(this.file.read() ?? '[]');
    } catch {
      this.items = [];
    }
  }

  /** Adds the sounds that are not in the list yet; returns how many were added. */
  add(items) {
    const known = new Set(this.items.map(keyOf));
    const fresh = items.filter((i) => !known.has(keyOf(i)) && known.add(keyOf(i)));
    if (fresh.length) this.#set([...this.items, ...fresh]);
    return fresh.length;
  }

  get(key) {
    return this.items.find((i) => keyOf(i) === key);
  }

  update(key, change) {
    this.#set(this.items.map((i) => (keyOf(i) === key ? { ...i, ...change } : i)));
  }

  /** [change] returns the values that are to be different, or nothing. */
  updateAll(change) {
    this.#set(this.items.map((i) => {
      const values = change(i);
      return values ? { ...i, ...values } : i;
    }));
  }

  clear() {
    this.#set([]);
  }

  #set(items) {
    this.items = items;
    this.file.write(JSON.stringify(items));
    this.emit('change');
  }

  flush() {
    this.file.flush();
  }
}
