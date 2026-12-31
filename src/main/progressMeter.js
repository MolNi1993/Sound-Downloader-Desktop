const DEFAULT_WEIGHT = 3_000_000;

/**
 * Overall progress of a run and the time it still needs. Each unit is one sound, or one ZIP file with
 * several sounds. The remaining time is made of two parts that behave differently: the data still to be
 * loaded at the measured speed, and the time each unit costs anyway (opening pages, pauses).
 */
export class ProgressMeter {
  #weights = new Map();
  #loaded = new Map();
  #finished = new Set();
  #transferMs = 0;
  #transferBytes = 0;
  #last = { key: '', time: 0, done: 0 };
  #best = 0;

  /** @param {{key: string, weight: number}[]} units */
  constructor(units, clock = Date.now) {
    this.clock = clock;
    this.start = clock();
    const known = units.filter((u) => u.weight > 0);
    const average = known.length ? known.reduce((sum, u) => sum + u.weight, 0) / known.length : DEFAULT_WEIGHT;
    for (const u of units) this.#weights.set(u.key, u.weight > 0 ? u.weight : average);
  }

  transfer(key, done, total) {
    const now = this.clock();
    if (this.#last.key === key && done >= this.#last.done) {
      this.#transferMs += now - this.#last.time;
      this.#transferBytes += done - this.#last.done;
    }
    this.#last = { key, time: now, done };
    if (total > 0) this.#weights.set(key, total);
    this.#loaded.set(key, Math.min(done, this.#weights.get(key) ?? done));
  }

  /** The unit is over, whether it worked or not. */
  finish(key) {
    this.#finished.add(key);
    this.#last.key = '';
  }

  percent() {
    let all = 0;
    let done = 0;
    for (const [key, weight] of this.#weights) {
      all += weight;
      done += this.#finished.has(key) ? weight : this.#loaded.get(key) ?? 0;
    }
    if (all <= 0) return 0;
    // Sizes in the list are rounded; the display must never run backwards because of that.
    this.#best = Math.max(this.#best, Math.min(100, (done * 100) / all));
    return this.#best;
  }

  elapsed() {
    return this.clock() - this.start;
  }

  /** Milliseconds, or null while nothing can be said yet. */
  remaining() {
    const open = [...this.#weights.keys()].filter((k) => !this.#finished.has(k));
    if (!open.length) return 0;
    if (this.#transferMs < 1500 || this.#transferBytes <= 0) return null;
    const bytes = open.reduce((sum, k) => sum + Math.max(0, this.#weights.get(k) - (this.#loaded.get(k) ?? 0)), 0);
    const started = open.filter((k) => (this.#loaded.get(k) ?? 0) > 0).length;
    const overhead = Math.max(0, this.elapsed() - this.#transferMs) / Math.max(1, this.#finished.size + started);
    return (bytes / this.#transferBytes) * this.#transferMs + overhead * (open.length - started);
  }
}
