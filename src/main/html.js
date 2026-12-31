import { parse } from 'parse5';

/** A few helpers on top of parse5: enough to find links, buttons and headings on a page. */
export class Html {
  constructor(text, url = '') {
    this.url = url;
    this.elements = [];
    const root = parse(text);
    // Without recursion, so that a deeply nested page cannot exhaust the stack.
    const open = [root];
    while (open.length) {
      const node = open.pop();
      if (node.tagName) this.elements.push(node);
      const inside = node.childNodes ?? [];
      for (let i = inside.length - 1; i >= 0; i--) open.push(inside[i]);
    }
  }

  first(test) {
    return this.elements.find(test) ?? null;
  }

  all(test) {
    return this.elements.filter(test);
  }

  get title() {
    return textOf(this.first((e) => e.tagName === 'title'));
  }

  absolute(address) {
    return absoluteUrl(address, this.url);
  }
}

export const attr = (element, name) => element?.attrs.find((a) => a.name === name)?.value ?? '';
export const hasClass = (element, name) => attr(element, 'class').split(/\s+/).includes(name);

function collect(root, take) {
  const open = [root];
  while (open.length) {
    const node = open.pop();
    if (take(node) === false) continue;
    const inside = node.childNodes ?? [];
    for (let i = inside.length - 1; i >= 0; i--) open.push(inside[i]);
  }
}

const BLOCKS = new Set(['p', 'div', 'li', 'ul', 'ol', 'tr', 'td', 'th', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article']);

/** Visible text of an element with single spaces. */
export function textOf(element) {
  if (!element) return '';
  const parts = [];
  collect(element, (node) => {
    if (node.tagName === 'script' || node.tagName === 'style') return false;
    if (node.nodeName === '#text') parts.push(node.value);
    else if (BLOCKS.has(node.tagName)) parts.push(' ');
    return true;
  });
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Text that stands directly in an element, not in one of its children. */
export const ownText = (element) =>
  (element.childNodes ?? []).filter((n) => n.nodeName === '#text').map((n) => n.value).join('').replace(/\s+/g, ' ').trim();

export function descendants(element, test) {
  const found = [];
  collect(element, (node) => {
    if (node !== element && node.tagName && test(node)) found.push(node);
    return true;
  });
  return found;
}

export function ancestor(element, tags) {
  for (let node = element?.parentNode; node; node = node.parentNode) if (tags.includes(node.tagName)) return node;
  return null;
}

export function absoluteUrl(address, base) {
  try {
    return new URL(address, base).href;
  } catch {
    return '';
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return '';
  }
}

/** Undoes the %-notation of an address; leaves a text alone that is not valid. */
export function plainName(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Decodes a text file: byte order mark first, then the encoding an HTML page names, then UTF-8. */
export function decodeText(bytes) {
  const buffer = Buffer.from(bytes);
  let encoding = 'utf-8';
  if (buffer[0] === 0xff && buffer[1] === 0xfe) encoding = 'utf-16le';
  else if (buffer[0] === 0xfe && buffer[1] === 0xff) encoding = 'utf-16be';
  else if (!(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf)) {
    const named = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(buffer.subarray(0, 4096).toString('latin1'))?.[1];
    // A page that can be read this far is not UTF-16, whatever it says.
    if (named && !/^utf-?16/i.test(named)) encoding = named;
  }
  try {
    return new TextDecoder(encoding).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}
