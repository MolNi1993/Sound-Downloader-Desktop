import { SITES, keyOf, soundItem } from './models.js';
import { Html, ancestor, attr, decodeText, descendants, textOf } from './html.js';

/**
 * Reads a download list: an HTML page with links to sound pages. Headings become categories, and the
 * small print next to a link ("note · author · size · license") becomes the details of the sound.
 * Text and Markdown files with addresses in them work as well.
 */
const FREESOUND = /https?:\/\/(?:www\.)?freesound\.org\/(?:people\/([^/\s"'<>]+)\/sounds|s)\/(\d+)/i;
const BANK = /https?:\/\/(?:www\.)?bigsoundbank\.com\/(?:[^/\s"'<>]*-)?s(\d+)\.html/i;
const OPEN_GAME_ART = /https?:\/\/(?:www\.)?opengameart\.org\/(content|node)\/([\w%.~-]+)/i;
const SIZE = /^([\d.,]+)\s*([KMG]?)B$/i;
const ANY_URL = /https?:\/\/[^\s"'<>)\]]+/g;

/** @returns {{title: string, items: object[], ignored: number}} "ignored" counts links to other sites. */
export function parseList(bytes, fileName) {
  const dot = fileName.lastIndexOf('.');
  const fallbackTitle = (dot > 0 ? fileName.slice(0, dot) : fileName).trim() || 'Sounds';
  const text = decodeText(bytes);
  const head = text.slice(0, 4096).toLowerCase();
  const isHtml = /\.x?html?$/i.test(fileName) || head.includes('<html') || head.includes('<!doctype html') || head.includes('<a ');
  return isHtml ? fromHtml(new Html(text), fallbackTitle) : fromText(text, fallbackTitle);
}

function fromHtml(page, fallbackTitle) {
  const title = textOf(page.first((e) => e.tagName === 'h1')) || page.title || fallbackTitle;
  const items = new Map();
  const headings = new Array(7).fill('');
  let ignored = 0;
  for (const element of page.elements) {
    const level = /^h([1-6])$/.exec(element.tagName)?.[1];
    if (level) {
      headings[level] = textOf(element);
      headings.fill('', Number(level) + 1);
      continue;
    }
    if (element.tagName !== 'a') continue;
    const href = attr(element, 'href');
    const category = headings.slice(2).findLast((h) => h) ?? '';
    const item = itemFor(href, textOf(element), title, category);
    if (!item) {
      if (/^http/i.test(href)) ignored++;
    } else if (!items.has(keyOf(item))) {
      items.set(keyOf(item), withDetails(item, detailsOf(element)));
    }
  }
  return { title, items: [...items.values()], ignored };
}

/** The small print of a link: a <small> next to it, or else the rest of its list entry. */
function detailsOf(link) {
  const small = link.parentNode && descendants(link.parentNode, (e) => e.tagName === 'small')[0];
  if (small) return textOf(small);
  const entry = ancestor(link, ['li', 'tr', 'p']);
  if (!entry || descendants(entry, (e) => e.tagName === 'a').length > 1) return '';
  return textOf(entry).replace(textOf(link), () => '').replace(/^[ ·\-–:|]+|[ ·\-–:|]+$/g, '');
}

function withDetails(item, details) {
  if (!details.trim()) return item;
  const parts = details.split(/ · | \| /).map((p) => p.trim()).filter(Boolean);
  const sizeAt = parts.findIndex((p) => SIZE.test(p));
  if (sizeAt < 0) return { ...item, note: details };
  return {
    ...item,
    note: parts.slice(0, Math.max(0, sizeAt - 1)).join(' · '),
    author: parts[sizeAt - 1] ?? item.author,
    sizeBytes: parseSize(parts[sizeAt]),
    license: parts[sizeAt + 1] ?? '',
  };
}

function fromText(text, fallbackTitle) {
  let title = fallbackTitle;
  let category = '';
  let ignored = 0;
  const items = new Map();
  for (const line of text.split(/\r\n|\r|\n/).map((l) => l.trim())) {
    if (line.startsWith('# ')) title = line.slice(2).trim();
    if (line.startsWith('##')) category = line.replace(/^#+/, '').trim();
    for (const [address] of line.matchAll(ANY_URL)) {
      const item = itemFor(address, '', title, category);
      if (!item) ignored++;
      else if (!items.has(keyOf(item))) items.set(keyOf(item), item);
    }
  }
  return { title, items: [...items.values()], ignored };
}

function itemFor(address, text, list, category) {
  const free = FREESOUND.exec(address);
  if (free) {
    const [, user = '', number] = free;
    const id = number.replace(/^0+/, '');
    if (!id) return null;
    const url = user ? `${SITES.FREESOUND.home}/people/${user}/sounds/${id}/` : `${SITES.FREESOUND.home}/s/${id}/`;
    return soundItem({ site: 'FREESOUND', id, url, title: text || `Freesound ${id}`, list, category, author: user });
  }
  const bank = BANK.exec(address);
  if (bank) {
    const id = bank[1].replace(/^0+/, '');
    if (!id) return null;
    return soundItem({
      site: 'BIGSOUNDBANK', id, url: `${SITES.BIGSOUNDBANK.home}/s${bank[1]}.html`, title: text || `BigSoundBank ${bank[1]}`, list, category,
    });
  }
  const work = OPEN_GAME_ART.exec(address);
  // In running text, a full stop after the address does not belong to it.
  const name = work?.[2].replace(/\.+$/, '');
  if (name) {
    const kind = work[1].toLowerCase();
    return soundItem({
      site: 'OPENGAMEART', id: kind === 'node' ? `node-${name}` : name.toLowerCase(), url: `${SITES.OPENGAMEART.home}/${kind}/${name}`,
      title: text || name.replaceAll('-', ' '), list, category,
    });
  }
  return null;
}

export function parseSize(text) {
  const match = SIZE.exec(text.trim());
  if (!match) return 0;
  let number = match[1];
  // "1.234,5" and "1,234.5": the last separator is the decimal one, the other groups thousands.
  const decimal = Math.max(number.lastIndexOf(','), number.lastIndexOf('.'));
  if (decimal >= 0) number = `${number.slice(0, decimal).replace(/\D/g, '')}.${number.slice(decimal + 1)}`;
  const factor = { K: 1e3, M: 1e6, G: 1e9 }[match[2].toUpperCase()] ?? 1;
  return Math.round((Number(number) || 0) * factor);
}
