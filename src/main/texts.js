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

/** What to say about the end of a run. */
export function outcomeText(code, run) {
  switch (run.outcome) {
    case 'FINISHED':
      return run.failed === 0 ? text(code, 'outcome_finished', run.done) : text(code, 'outcome_partly', run.done, run.failed);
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
