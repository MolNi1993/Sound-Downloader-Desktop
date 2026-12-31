import { net, session } from 'electron';

const configured = new Map();
/** What to do with a download, by the id of the page it was started on. */
const takers = new Map();

/** The built-in browser names the app openly. */
export function userAgent(standard, version) {
  return `${standard.replace(/(like Gecko\)) .*?(Chrome\/)/, '$1 $2').replace(/ Electron\/\S+/, '')} SoundDownloader/${version}`;
}

/**
 * The part of the built-in browser that belongs to one site. Each site has its own cookies and storage,
 * which stay in the browser: the app never reads them, the browser attaches them to requests by itself.
 */
export function siteSession(id, agent) {
  if (!configured.has(id)) {
    const ses = session.fromPartition(`persist:${id.toLowerCase()}`);
    ses.setUserAgent(agent);
    ses.setPermissionRequestHandler((_, __, answer) => answer(false));
    ses.setPermissionCheckHandler(() => false);
    ses.on('will-download', (event, item, contents) => {
      if (!takers.get(contents?.id)?.(item)) event.preventDefault();
    });
    configured.set(id, ses);
  }
  return configured.get(id);
}

/** [take] gets the downloads that start on a page and returns whether it wants them; null ends that. */
export function takeDownloads(contents, take) {
  if (take) takers.set(contents.id, take);
  else takers.delete(contents.id);
}

/** Deletes everything the browser keeps for a site, without looking at it. */
export async function forget(ses) {
  await ses.clearStorageData();
  await ses.clearCache();
  await ses.clearAuthCache();
}

/** Sends requests through the browser with its session; see SiteWeb for the interface. */
export const browserSend = (ses) => (url, { method, headers, body, signal }) =>
  new Promise((resolve, reject) => {
    const request = net.request({
      url, method, session: ses, useSessionCookies: true, cache: 'no-store', redirect: 'follow',
      ...(method === 'POST' ? { origin: new URL(url).origin } : {}),
    });
    for (const [name, value] of Object.entries(headers)) request.setHeader(name, value);
    let address = url;
    request.on('redirect', (_, __, target) => {
      address = new URL(target, address).href;
    });
    request.on('response', (answer) => {
      // Until somebody reads the answer, an error must not count as unhandled.
      answer.on('error', () => {});
      resolve({
        code: answer.statusCode, url: address, body: answer,
        header: (name) => [answer.headers[name] ?? ''].flat().join(', '),
      });
    });
    request.on('error', reject);
    signal.addEventListener('abort', () => {
      request.abort();
      reject(new Error('aborted'));
    }, { once: true });
    request.end(body ?? undefined);
  });
