const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i;
const MAX_BYTES = 220; // file systems allow 255; the rest is for the ending of unfinished files

/** Shortens a text without cutting a character in half. */
function shorten(text, length) {
  let result = '';
  let bytes = 0;
  let count = 0;
  for (const char of text) {
    bytes += Buffer.byteLength(char);
    if (++count > length || bytes > MAX_BYTES) break;
    result += char;
  }
  return result;
}

const tidy = (text) => text.replace(/^[ .]+|[ .]+$/g, '');

/**
 * A name that Windows, Linux and macOS all accept, so that a folder can move between them. Kept short
 * enough for the 260 characters many Windows programs allow for a whole path.
 */
export function cleanName(text, { fallback = 'Sounds', length = 90 } = {}) {
  // eslint-disable-next-line no-control-regex
  const clean = tidy(text.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' '));
  if (!clean) return fallback;
  const extension = /\.[^. ]{1,5}$/.exec(clean)?.[0] ?? '';
  const stem = clean.slice(0, clean.length - extension.length);
  const short = [...clean].length <= length && Buffer.byteLength(clean) <= MAX_BYTES
    ? clean
    : tidy(shorten(stem, length - extension.length)) + extension;
  return RESERVED.test(short) ? `_${short}` : short;
}

export const cleanFolder = (text) => cleanName(text, { length: 60 });
