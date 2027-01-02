import { Problem, SITES, SiteError } from './models.js';
import { pageSummary } from './answers.js';
import { Html, attr, descendants, hasClass, hostOf, pathOf, plainName, textOf } from './html.js';

/**
 * OpenGameArt: a page per work with one or more files, free to download without an account. The files
 * are kept as the site offers them; a ZIP file stays a ZIP file.
 */
export class OpenGameArt {
  constructor(web, base = SITES.OPENGAMEART.home) {
    this.web = web;
    this.base = base;
  }

  #address(item) {
    return this.base + item.url.slice(SITES.OPENGAMEART.home.length);
  }

  async open(item, signal) {
    const answer = await this.web.page(this.#address(item), { signal });
    const page = OpenGameArt.parse(answer.body, answer.url, this.base);
    // A list may name the file it means, as in "Frogs (frogs.zip)".
    const named = page.files.filter((f) => mentions(`${item.title} ${item.note}`, f.name));
    return { ...page, files: named.length ? named : page.files };
  }

  /** What the page of a work says about it. */
  static parse(body, pageUrl, base = SITES.OPENGAMEART.home) {
    const page = new Html(body, pageUrl);
    const inside = (name, test) => page.all((e) => hasClass(e, name)).flatMap((e) => descendants(e, test));
    const files = new Map();
    for (const link of inside('field-name-field-art-files', (e) => e.tagName === 'a' && attr(e, 'href'))) {
      const url = ownAddress(page.absolute(attr(link, 'href')), base);
      if (!url || files.has(url)) continue;
      files.set(url, {
        url,
        name: attr(link, 'download') || plainName(pathOf(url).split('/').pop()) || textOf(link),
        sizeBytes: Number(/length=(\d+)/.exec(attr(link, 'type'))?.[1]) || 0,
      });
    }
    if (!files.size) throw new SiteError(asksForPerson(page) ? Problem.CHECK : Problem.LAYOUT, `no files: ${pageSummary(pageUrl, body)}`);
    // Works often come with a choice of licenses.
    const licenses = new Map(inside('field-name-field-art-licenses', (e) => e.tagName === 'a').map((e) => [textOf(e), attr(e, 'href')]).filter(([name]) => name));
    const value = (name) => inside(name, (e) => hasClass(e, 'field-items')).map(textOf).join(' ').trim();
    return {
      files: [...files.values()],
      author: value('field-name-author-submitter'),
      license: [...licenses.keys()].join(', '),
      licenseUrl: [...licenses.values()].join(', '),
      attribution: value('field-name-field-art-attribution'),
    };
  }

  download(file, item, target, { signal, onProgress }) {
    return this.web.download(file.url, target, {
      referer: this.#address(item),
      signal,
      onProgress,
      onPage: (answer) => {
        throw new SiteError(asksForPerson(new Html(answer.body)) ? Problem.CHECK : Problem.LAYOUT, `page instead of a file: ${pageSummary(answer.url, answer.body)}`);
      },
    });
  }
}

/** Old pages link to their files with http:// or www.; the site answers under one address. */
function ownAddress(url, base) {
  if (hostOf(url).replace(/^www\./, '') !== hostOf(SITES.OPENGAMEART.home)) return url;
  const { pathname, search } = new URL(url);
  return base + pathname + search;
}

/** Whether a text contains a file name as a whole, not as a part of a longer one. */
function mentions(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\w.-])${escaped}(?![\\w-])`, 'i').test(text);
}

/** A page that wants the visitor to prove to be a person before the real one appears. */
const asksForPerson = (page) => /not a bot|just a moment/i.test(page.title) ||
  page.first((e) => attr(e, 'id').startsWith('anubis') || ['cf-turnstile', 'h-captcha', 'g-recaptcha'].some((c) => hasClass(e, c))) !== null;
