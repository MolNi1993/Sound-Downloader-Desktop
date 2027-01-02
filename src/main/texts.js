import fs from 'node:fs';

/** The languages of the interface with their own names. */
export const LANGUAGES = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文（普通话）' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'ar', name: 'العربية الفصحى' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'pt', name: 'Português' },
  { code: 'ru', name: 'Русский' },
  { code: 'ur', name: 'اردو' },
];

const RTL = new Set(['ar', 'ur']);
const loaded = new Map();

export const isRtl = (code) => RTL.has(code);

export function textsOf(code) {
  if (!loaded.has(code)) loaded.set(code, JSON.parse(fs.readFileSync(new URL(`../locales/${code}.json`, import.meta.url), 'utf8')));
  return loaded.get(code);
}

/** A text with its placeholders ("%1$s", "%2$d") filled in. */
export function text(code, key, ...args) {
  const template = textsOf(code)[key];
  if (template === undefined) return key;
  return template.replace(/%(\d)\$[sd]/g, (_, n) => String(args[n - 1] ?? ''));
}

export const problemKey = (problem) => `problem_${problem.toLowerCase()}`;

export const problemText = (code, problem) => text(code, problemKey(problem), newDay(code));

/** When Freesound starts to count anew: at midnight UTC, here in the time of the computer. */
export function newDay(code, now = Date.now()) {
  const day = 24 * 3600_000;
  return new Intl.DateTimeFormat(code, { timeStyle: 'short' }).format((Math.floor(now / day) + 1) * day);
}

/** What to say about the end of a run. */
export function outcomeText(code, run) {
  switch (run.outcome) {
    case 'FINISHED':
      if (run.failed === 0) return text(code, 'outcome_finished', run.done);
      return run.limited ? text(code, 'outcome_limit', run.done, run.failed, newDay(code)) : text(code, 'outcome_partly', run.done, run.failed);
    case 'STOPPED':
      return text(code, 'outcome_stopped');
    case 'NETWORK':
      return text(code, 'outcome_network');
    case 'STORAGE':
      return text(code, 'outcome_storage');
    default:
      return '';
  }
}
