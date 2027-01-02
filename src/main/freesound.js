import { Problem, SITES, SiteError } from './models.js';
import { pageSummary } from './answers.js';
import { Html, attr, ownText, pathOf, plainName, textOf } from './html.js';
import { parseSize } from './listParser.js';

/** Freesound: one sound page, then the download button of that page, with the user's own session. */
export class Freesound {
  constructor(web, base = SITES.FREESOUND.home) {
    this.web = web;
    this.base = base;
  }

  #address(item) {
    return this.base + item.url.slice(SITES.FREESOUND.home.length);
  }

  /** /home/ leads to the user's own page when signed in, otherwise to the sign-in page. */
  async account() {
    const target = pathOf((await this.web.page(`${this.base}/home/`)).url);
    const name = /\/people\/([^/?#]+)/.exec(target)?.[1];
    if (name) return { state: 'signedIn', name: plainName(name) };
    if (target.includes('/login')) return { state: 'signedOut' };
    throw new SiteError(Problem.LAYOUT, `home leads to '${target}'`);
  }

  async open(item, signal) {
    const page = await this.web.page(this.#address(item), { signal });
    return Freesound.parse(page.body, page.url, item.id);
  }

  /** What a sound page says about its sound. */
  static parse(body, pageUrl, id) {
    const page = new Html(body, pageUrl);
    const button = page.first((e) => e.tagName === 'a' && attr(e, 'href').includes(`/sounds/${id}/download/`));
    if (!button) {
      // Once the daily limit is reached, the button only opens a window that says so.
      const limit = page.first((e) => attr(e, 'data-modal-content-url').includes('download-limit'));
      throw new SiteError(limit ? Problem.LIMIT : Problem.LAYOUT, `no download link: ${pageSummary(pageUrl, body)}`);
    }
    const downloadUrl = page.absolute(attr(button, 'href'));
    const license = page.first((e) => e.tagName === 'a' && attr(e, 'href').includes('creativecommons.org'));
    const size = page.first((e) => /^[\d.,]+\s*[KMG]?B$/.test(ownText(e)));
    const name = plainName(pathOf(downloadUrl).split('/').pop()) || `freesound-${id}`;
    return {
      files: [{ url: downloadUrl, name, sizeBytes: size ? parseSize(ownText(size)) : 0 }],
      author: /\/people\/([^/]+)\//.exec(downloadUrl)?.[1] ?? '',
      license: textOf(license),
      licenseUrl: attr(license, 'href'),
      attribution: '',
    };
  }

  async download(file, item, target, { signal, onProgress }) {
    try {
      return await this.web.download(file.url, target, {
        referer: this.#address(item),
        signal,
        onProgress,
        onPage: (answer) => {
          // Without a session Freesound answers with its sign-in page.
          const path = pathOf(answer.url);
          throw new SiteError(path.includes('/login') ? Problem.LOGIN : Problem.LAYOUT, path);
        },
      });
    } catch (e) {
      // The daily limit has the same status code as a short overload. Only the sound page tells them apart.
      if (e.problem === Problem.BUSY && e.retryAfterSeconds === null) await this.open(item, signal);
      throw e;
    }
  }
}
