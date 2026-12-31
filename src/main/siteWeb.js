import fs from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { checkAnswer, fileNameOf, isPage } from './answers.js';
import { Problem, SiteError, Stopped, throwIfStopped } from './models.js';

const QUIET_MS = 90_000;
const MAX_PAGE_BYTES = 30 * 1024 * 1024;

/**
 * Access to one site with the session of the user. How a request reaches the site is up to [send]: the
 * app uses the built-in browser (see browser.js), the tests use Node.
 *
 * send(url, { method, headers, body, signal }) answers with { code, url, header(name), body }, where
 * "url" is the address after all redirects and "body" a stream.
 */
export class SiteWeb {
  constructor(send) {
    this.send = send;
  }

  /** Runs one request. Gives up if nothing arrives for a while, and tells a stop by the user from a failure. */
  async #request(url, { referer, form, headers = {}, signal }, work) {
    throwIfStopped(signal);
    const quiet = new AbortController();
    let timer = setTimeout(() => quiet.abort(), QUIET_MS);
    const alive = () => timer.refresh();
    try {
      const all = { ...headers };
      if (referer) all.Referer = referer;
      if (form) all['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      const answer = await this.send(url, {
        method: form ? 'POST' : 'GET',
        headers: all,
        body: form ? new URLSearchParams(form).toString() : null,
        signal: signal ? AbortSignal.any([signal, quiet.signal]) : quiet.signal,
      });
      alive();
      return await work(answer, alive);
    } catch (e) {
      if (signal?.aborted) throw new Stopped('stopped');
      if (e instanceof SiteError) throw e;
      if (quiet.signal.aborted) throw new SiteError(Problem.NETWORK, 'no data for too long');
      throw new SiteError(e.code === 'ENOSPC' || e.syscall === 'open' || e.syscall === 'write' ? Problem.STORAGE : Problem.NETWORK, e.message);
    } finally {
      clearTimeout(timer);
      // Ends a request whose answer was not read to the end; does nothing to a finished one.
      quiet.abort();
    }
  }

  page(url, { referer, form, signal } = {}) {
    return this.#request(url, { referer, form, signal }, async (answer, alive) => {
      check(answer);
      return { url: answer.url, body: await textOf(answer, alive) };
    });
  }

  /**
   * Saves an answer to [target]. If an earlier attempt left a part behind, only the missing rest is
   * loaded. A page instead of a file is handed to [onPage].
   */
  async download(url, target, { referer, signal, onProgress, onPage }) {
    // The expected size is kept next to a part so that a later attempt can check whether it still fits.
    const sizeFile = `${target}.size`;
    const expected = Number(await fs.promises.readFile(sizeFile, 'utf8').catch(() => 0)) || 0;
    const there = (await fs.promises.stat(target).catch(() => null))?.size ?? 0;
    const offset = there > 0 && there < expected ? there : 0;
    const startOver = () => Promise.all([sizeFile, target].map((f) => fs.promises.rm(f, { force: true })));
    const headers = offset ? { Range: `bytes=${offset}-` } : {};

    return this.#request(url, { referer, headers, signal }, async (answer, alive) => {
      if (answer.code === 416 && offset) {
        await startOver();
        throw new SiteError(Problem.NETWORK, 'the rest is no longer available');
      }
      check(answer);
      const disposition = answer.header('content-disposition');
      if (isPage(answer.header('content-type'), disposition)) return onPage({ url: answer.url, body: await textOf(answer, alive) });

      const length = answer.header('content-encoding') ? 0 : Number(answer.header('content-length')) || 0;
      const append = answer.code === 206 && offset > 0;
      if (append && length && offset + length !== expected) {
        await startOver();
        throw new SiteError(Problem.NETWORK, 'file has changed');
      }
      let done = append ? offset : 0;
      const total = length ? done + length : append ? expected : 0;
      if (total) await fs.promises.writeFile(sizeFile, String(total));
      else await fs.promises.rm(sizeFile, { force: true });
      onProgress(done, total);
      const counter = new Transform({
        transform(chunk, _, next) {
          done += chunk.length;
          alive();
          onProgress(done, total);
          next(null, chunk);
        },
      });
      await pipeline(answer.body, counter, fs.createWriteStream(target, { flags: append ? 'a' : 'w' }));
      if (total && done !== total) throw new SiteError(Problem.NETWORK, `${done} of ${total} bytes`);
      if (!done) throw new SiteError(Problem.SERVER, 'empty file');
      await fs.promises.rm(sizeFile, { force: true });
      return { fileName: fileNameOf(disposition), bytes: done };
    });
  }
}

/** A refused answer is not read any further. */
function check(answer) {
  try {
    checkAnswer(answer.code, answer.header('cf-mitigated'), answer.header('retry-after'));
  } catch (e) {
    answer.body.on('error', () => {});
    answer.body.destroy();
    throw e;
  }
}

async function textOf(answer, alive) {
  const parts = [];
  let size = 0;
  for await (const chunk of answer.body) {
    alive();
    size += chunk.length;
    if (size > MAX_PAGE_BYTES) throw new SiteError(Problem.LAYOUT, 'page too large');
    parts.push(chunk);
  }
  return Buffer.concat(parts).toString('utf8');
}
