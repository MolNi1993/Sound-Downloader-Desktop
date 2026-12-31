/** The two sites, the sounds of a list and everything that can go wrong with them. */

export const SITES = {
  FREESOUND: { id: 'FREESOUND', label: 'Freesound', home: 'https://freesound.org', loginPath: '/home/login/' },
  BIGSOUNDBANK: { id: 'BIGSOUNDBANK', label: 'BigSoundBank', home: 'https://bigsoundbank.com', loginPath: '/account/' },
};
export const SITE_IDS = Object.keys(SITES);

export const Status = { WAITING: 'WAITING', RUNNING: 'RUNNING', DONE: 'DONE', FAILED: 'FAILED' };

/** Why something did not work. Every value has its own text for the user ("problem_" and the name in lower case). */
export const Problem = {
  NONE: 'NONE',
  /** Not signed in, or the session has ended. */
  LOGIN: 'LOGIN',
  /** The sound no longer exists. */
  GONE: 'GONE',
  /** The site refuses access. */
  REFUSED: 'REFUSED',
  /** The site wants a person to confirm something in the browser. */
  CHECK: 'CHECK',
  /** Too many requests. */
  BUSY: 'BUSY',
  NETWORK: 'NETWORK',
  SERVER: 'SERVER',
  /** The built-in browser does not work. */
  BROWSER: 'BROWSER',
  /** The page does not look as expected. */
  LAYOUT: 'LAYOUT',
  /** The ZIP file does not contain the sound. */
  NOT_IN_ZIP: 'NOT_IN_ZIP',
  STORAGE: 'STORAGE',
};

const SOUND = {
  site: '',
  /** Number of the sound without leading zeros. */
  id: '',
  url: '',
  title: '',
  list: '',
  category: '',
  note: '',
  author: '',
  license: '',
  licenseUrl: '',
  sizeBytes: 0,
  selected: true,
  status: Status.WAITING,
  problem: Problem.NONE,
  savedPath: '',
  savedName: '',
  savedBytes: 0,
  /** BigSoundBank only: number of the sound if it is a favorite now, as the site writes it. */
  heart: '',
  /** Whether the app has set that heart and may remove it again. */
  heartByApp: false,
};

export const soundItem = (values) => ({ ...SOUND, ...values });
export const keyOf = (item) => `${item.site}:${item.id}`;

/** Marked and waiting for the user to start the download on the site. */
export const waitsForPage = (item) =>
  item.site === SITES.BIGSOUNDBANK.id && item.heart !== '' && item.selected && item.status !== Status.DONE;

/** Reads a stored list. Entries that make no sense are left out. */
export function soundItemsFromJson(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list)) return [];
  return list.filter((o) => o && SITES[o.site] && typeof o.id === 'string' && typeof o.url === 'string').map((o) => {
    const item = { ...SOUND };
    for (const name of Object.keys(SOUND)) if (typeof o[name] === typeof SOUND[name]) item[name] = o[name];
    // A run that was cut off leaves "running" behind; those sounds are simply still to do.
    if (!Status[item.status] || item.status === Status.RUNNING) item.status = Status.WAITING;
    if (!Problem[item.problem]) item.problem = Problem.NONE;
    return item;
  });
}

/** A failure with a reason the user can act on. The detail is technical and goes to the log only. */
export class SiteError extends Error {
  constructor(problem, detail = '', retryAfterSeconds = null) {
    super(`${problem} ${detail}`);
    this.problem = problem;
    this.detail = detail;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The user has stopped the run. */
export class Stopped extends Error {}

export function throwIfStopped(signal) {
  if (signal?.aborted) throw new Stopped('stopped');
}
