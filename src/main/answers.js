import { Problem, SiteError } from './models.js';
import { Html, attr, descendants, pathOf, textOf } from './html.js';

/** Turns a status code into a reason; does nothing if the answer is fine. */
export function checkAnswer(code, challenge = '', retryAfter = '') {
  if (challenge === 'challenge') throw new SiteError(Problem.CHECK, `HTTP ${code}`);
  if (code >= 200 && code <= 299) return;
  const seconds = /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : null;
  throw new SiteError(problemOf(code), `HTTP ${code}`, seconds);
}

function problemOf(code) {
  if (code === 401) return Problem.LOGIN;
  if (code === 403) return Problem.REFUSED;
  if (code === 404 || code === 410) return Problem.GONE;
  if (code === 429 || code === 503) return Problem.BUSY;
  if (code >= 500) return Problem.SERVER;
  return Problem.LAYOUT;
}

export const isPage = (contentType, disposition) =>
  contentType.split(';')[0].trim().toLowerCase() === 'text/html' && !/attachment/i.test(disposition);

/** Structure of an unexpected page for the log: title, forms and headings, but no field values. */
export function pageSummary(url, body) {
  const page = new Html(body, url);
  const forms = page.all((e) => e.tagName === 'form').map((form) => {
    const fields = descendants(form, (e) => attr(e, 'name') !== '').map((e) => attr(e, 'name')).join(',');
    return `form ${attr(form, 'id')} ${attr(form, 'action').split('?')[0]} [${fields}]`;
  });
  const headings = page.all((e) => e.tagName === 'h1' || e.tagName === 'h2').map((e) => textOf(e).slice(0, 60));
  return [pathOf(url), page.title, ...forms, ...headings].filter((s) => s.trim()).join('; ').slice(0, 600);
}

/** File name of a Content-Disposition header, or an empty text. */
export function fileNameOf(disposition) {
  const extended = /filename\*\s*=\s*([\w-]+)'[^']*'([^;]+)/i.exec(disposition);
  if (extended) {
    try {
      const bytes = Buffer.from(extended[2].trim().replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1');
      return new TextDecoder(extended[1], { fatal: true }).decode(bytes);
    } catch {
      // Fall through to the plain name.
    }
  }
  const plain = /filename\s*=\s*"([^"]+)"/i.exec(disposition) ?? /filename\s*=\s*([^;"]+)/i.exec(disposition);
  if (!plain) return '';
  // Header bytes arrive as single characters; most servers mean UTF-8.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(plain[1], 'latin1')).trim();
  } catch {
    return plain[1].trim();
  }
}
