import { Problem, SITES, SiteError, keyOf } from './models.js';
import { Html, attr, hasClass } from './html.js';

const AUDIO = new Set(['wav', 'mp3', 'flac', 'ogg', 'm4a', 'aac', 'aif', 'aiff', 'bwf', 'opus']);

/**
 * BigSoundBank asks scripts not to fetch its audio files one by one (robots.txt, ai.txt) and offers
 * another way for many sounds: mark them with the heart, then "Download favorites" in the account,
 * which builds one ZIP file. This class sets and removes the hearts in the user's own account. The
 * download itself is started by the user on the page of the site, see bankPage.js.
 */
export class BigSoundBank {
  constructor(web, base = SITES.BIGSOUNDBANK.home) {
    this.web = web;
    this.base = base;
  }

  async account() {
    const page = await this.web.page(`${this.base}/account/`);
    return { state: isSignedOut(new Html(page.body, page.url)) ? 'signedOut' : 'signedIn', name: '' };
  }

  /** The heart of a sound page. "sent" is the number as the site writes it. */
  async heart(item, signal) {
    const page = await this.web.page(this.base + item.url.slice(SITES.BIGSOUNDBANK.home.length), { signal });
    const doc = new Html(page.body, page.url);
    const hearts = doc.all((e) => hasClass(e, 'favori-btn'));
    if (hearts.some((e) => hasClass(e, 'favori-btn-login'))) throw new SiteError(Problem.LOGIN, 'heart asks for sign-in');
    const heart = hearts.find((e) => sameNumber(attr(e, 'data-id'), item.id));
    if (!heart) throw new SiteError(Problem.LAYOUT, `no heart for ${item.id}`);
    return {
      sent: attr(heart, 'data-id'),
      type: attr(heart, 'data-type'),
      active: attr(heart, 'data-fav') === '1' || hasClass(heart, 'active'),
      token: attr(doc.first((e) => e.tagName === 'meta' && attr(e, 'name') === 'csrf-token'), 'content'),
      pageUrl: page.url,
    };
  }

  /** Presses the heart; returns whether the sound is a favorite afterwards. */
  async press(heart, signal) {
    const form = { action: 'toggle', content_type: heart.type, content_id: heart.sent, csrf_token: heart.token };
    const answer = await this.web.page(`${this.base}/modules/favoris_api.php`, { referer: heart.pageUrl, form, signal });
    let json = null;
    try {
      json = JSON.parse(answer.body);
    } catch {
      // Reported below.
    }
    if (json?.ok !== true) throw new SiteError(Problem.LAYOUT, `heart: ${answer.body.slice(0, 120)}`);
    return json.favorited === true;
  }
}

/** Only the sign-in form counts: other password fields may belong to the settings of an account. */
const isSignedOut = (doc) =>
  doc.first((e) =>
    attr(e, 'id') === 'form-connexion' ||
    (e.tagName === 'form' && attr(e, 'action').includes('mode=connexion')) ||
    hasClass(e, 'favori-btn-login')) !== null;

const withoutZeros = (text) => text.replace(/^0+/, '');
export const sameNumber = (a, b) => a !== '' && withoutZeros(a) === withoutZeros(b);

const letters = (text) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const stem = (name) => name.split('/').pop().replace(/\.[^.]*$/, '');
const extension = (name) => /\.([^./]*)$/.exec(name)?.[1].toLowerCase() ?? '';

/** Assigns the files of a ZIP to sounds: by number, then by title, then by exclusion. */
export function matchFiles(names, items) {
  const audio = names.filter((n) => AUDIO.has(extension(n)));
  const result = new Map();
  const taken = new Set();
  const assign = (name, item) => {
    result.set(name, item);
    taken.add(keyOf(item));
  };
  const free = () => items.filter((i) => !taken.has(keyOf(i)));
  for (const name of audio) {
    const numbers = stem(name).match(/\d+/g) ?? [];
    const item = free().find((i) => numbers.some((n) => sameNumber(n, i.id)));
    if (item) assign(name, item);
  }
  for (const name of audio.filter((n) => !result.has(n))) {
    const plain = letters(stem(name));
    const fitting = free().filter((i) => letters(i.title).length > 3 && plain.includes(letters(i.title)));
    if (fitting.length) assign(name, fitting.reduce((best, i) => (i.title.length > best.title.length ? i : best)));
  }
  const rest = audio.filter((n) => !result.has(n));
  const open = free();
  if (rest.length === 1 && open.length === 1) assign(rest[0], open[0]);
  return result;
}
