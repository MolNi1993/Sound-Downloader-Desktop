import { Problem, SITES, SiteError } from './models.js';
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
    if (!button) throw new SiteError(Problem.LAYOUT, 'no download link');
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

  download(file, item, target, { signal, onProgress }) {
    return this.web.download(file.url, target, {
      referer: this.#address(item),
      signal,
      onProgress,
      onPage: (answer) => {
        // Without a session Freesound answers with its sign-in page.
        const path = pathOf(answer.url);
        throw new SiteError(path.includes('/login') ? Problem.LOGIN : Problem.LAYOUT, path);
      },
    });
  }
}
