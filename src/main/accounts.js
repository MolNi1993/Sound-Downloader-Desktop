import { EventEmitter } from 'node:events';
import { ACCOUNT_IDS, SITES, SiteError } from './models.js';

/**
 * Knows whether the user is signed in to the sites that need it. Signing in itself happens on the site's own page.
 * States: unknown, checking, signedOut, signedIn (with a name if the site shows one), failed (with a problem).
 */
export class Accounts extends EventEmitter {
  /** @param sources what to ask for each site: an object with "account()" */
  constructor(sources, log) {
    super();
    this.sources = sources;
    this.log = log;
    this.value = Object.fromEntries(ACCOUNT_IDS.map((id) => [id, { state: 'unknown' }]));
  }

  refresh() {
    return Promise.all(ACCOUNT_IDS.map((id) => this.check(id)));
  }

  async check(id) {
    this.#set(id, { state: 'checking' });
    let result;
    try {
      result = await this.sources[id].account();
      this.log.add('log_account', SITES[id].label, { account: result.state });
    } catch (e) {
      if (!(e instanceof SiteError)) throw e;
      this.log.add('log_item_failed', SITES[id].label, e, e.detail);
      result = { state: 'failed', problem: e.problem };
    }
    this.#set(id, result);
    return result;
  }

  #set(id, account) {
    this.value = { ...this.value, [id]: account };
    this.emit('change');
  }
}
