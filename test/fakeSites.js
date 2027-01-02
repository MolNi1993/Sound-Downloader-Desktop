import http from 'node:http';
import { buffer as readAll } from 'node:stream/consumers';
import { PassThrough } from 'node:stream';
import yazl from 'yazl';

/** Copies of the three sites, reduced to the parts the app relies on. All names are invented. */
export class FakeSites {
  requests = [];
  rangeRequests = [];
  /** Works on OpenGameArt and their files. */
  works = { 'frog-calls': ['frog.zip'], 'door-set': ['door_open.wav', 'door close.wav', 'door_lock.wav'], empty: [] };
  /** Files that OpenGameArt lists but no longer has. */
  lostFiles = new Set();
  /** With this on, OpenGameArt wants to see a person first. */
  askForPerson = false;
  hearts = new Set(['7']); // a favorite the user already had
  freesoundIn = true;
  bankIn = true;
  /** With this on, signing in works through the forms and cookies of the pages, as on the real sites. */
  realSignIn = false;
  /** Seconds until the download page sends its form by itself; null: only by a click. */
  startsAfter = null;
  dropAfter = null;
  audioSize = 200_000;
  /** Bytes per second, or 0 for no limit. */
  speed = 0;
  packingMs = 0;
  redirectToFileServer = false;
  busyOnce = false;
  /** Downloads that Freesound still allows today; null: no limit. */
  freesoundLeft = null;
  zipNames = (id) => `${id}-sound.wav`;
  lastFiles = '';
  lastFormat = '';
  zipRequests = 0;
  problems = [];

  async start() {
    this.server = http.createServer((q, r) => this.#answer(q, r).catch((e) => {
      this.problems.push(e);
      r.writeHead(500).end();
    }));
    await new Promise((go) => this.server.listen(0, '127.0.0.1', go));
    const { port } = this.server.address();
    this.base = `http://127.0.0.1:${port}`;
    // The same server under another host name stands for a separate file server.
    this.fileServer = `http://localhost:${port}`;
  }

  stop() {
    this.server.closeAllConnections();
    return new Promise((go) => this.server.close(go));
  }

  audio(id) {
    const seed = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) | 0, 0);
    return Buffer.from({ length: this.audioSize }, (_, i) => i * 31 + Math.floor(i / 251) + seed);
  }

  async #answer(q, r) {
    const url = new URL(q.url, this.base);
    const path = url.pathname;
    const fields = q.method === 'POST' ? Object.fromEntries(new URLSearchParams((await readAll(q)).toString())) : {};
    this.requests.push(`${q.method} ${path}`);
    const html = (body) => r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(body);
    const redirect = (to, headers = {}) => r.writeHead(302, { Location: to, ...headers }).end();

    if (path.startsWith('/files/')) {
      if (q.headers.cookie) this.problems.push(new Error('the session must not leave the site'));
      return this.#audioAnswer(path.split('/').pop(), q, r, redirect);
    }
    if (this.realSignIn) {
      const cookies = q.headers.cookie ?? '';
      this.freesoundIn = cookies.includes('sessionid=abc');
      this.bankIn = cookies.includes('bank=xyz');
      if (q.method === 'POST' && path === '/home/login/') return redirect('/people/tester/', { 'Set-Cookie': 'sessionid=abc; Path=/; HttpOnly; SameSite=Lax; Max-Age=9999' });
      if (q.method === 'POST' && path === '/account/') return redirect('/account/', { 'Set-Cookie': 'bank=xyz; Path=/; HttpOnly' });
    }
    const sound = /^\/people\/([^/]+)\/sounds\/(\d+)\/(download\/.*)?$/.exec(path);
    if (path === '/home/') return redirect(this.freesoundIn ? '/people/tester/' : '/home/login/?next=/home/');
    if (path === '/people/tester/') return html('<h1>tester</h1>');
    if (path === '/home/login/') return html('<h1>Log in</h1><form id="loginForm" method="post" action="/home/login/"><input name="username"><input type="submit" id="go" value="Log in"></form>');
    if (sound?.[2] === '404') return r.writeHead(404).end();
    if (sound && !sound[3] && this.freesoundLeft === 0) {
      // As in templates/sounds/sound.html of github.com/MTG/freesound.
      return html(`<title>Freesound - Sound</title><h1>Sound</h1><p>12.5 KB</p><a title="license" href="http://creativecommons.org/licenses/by/4.0/">Attribution 4.0</a>
        <a class="btn-primary opacity-050" href="javascript:void(0);" data-toggle="modal-default" data-modal-content-url="/download-limit-modal/?ajax=1">Download sound</a>`);
    }
    if (sound && !sound[3]) {
      return html(`<p>12.5 KB</p><a title="license" href="http://creativecommons.org/licenses/by/4.0/">Attribution 4.0</a>
        <a class="btn" href="${path}download/${sound[2]}__${sound[1]}__sound.wav">Download</a>`);
    }
    if (sound) return this.#audioAnswer(sound[2], q, r, redirect);
    const work = /^\/(?:content|node)\/([^/]+)$/.exec(path)?.[1];
    if (work) {
      if (this.askForPerson) return html("<title>Making sure you're not a bot!</title><h1>One moment</h1>");
      return this.works[work] ? html(this.#workPage(this.works[work])) : r.writeHead(404).end();
    }
    if (path.startsWith('/sites/default/files/')) {
      const name = decodeURIComponent(path.split('/').pop());
      return this.lostFiles.has(name) ? r.writeHead(404).end() : this.#audioAnswer(name, q, r, redirect, false);
    }
    if (path === '/account/') {
      return html(this.bankIn ? this.#accountPage() : '<h1>Account</h1><form id="form-connexion" method="post" action="/account/"><input type="password"><input type="submit" id="go" value="Log in"></form>');
    }
    if (path === '/modules/favoris_api.php') return this.#toggle(fields, r);
    if (path === '/download.php') return html(this.#downloadPage(fields));
    if (path === '/modules/telecharger_multiple.php') return this.#zipDownload(fields, r, html);
    if (path.startsWith('/s') && path.endsWith('.html')) return html(this.#heartPage(path.slice(2, -5)));
    return r.writeHead(500).end();
  }

  /** The same structure as on the real site, with the preview that must not be taken for the file. */
  #workPage(files) {
    return `<div class="field field-name-title"><h2>A work</h2></div>
      <div class="field field-name-author-submitter"><div class="field-label">Author:&nbsp;</div><div class="field-items"><div class="field-item even">
      <span class='username'><a href="/users/tester-d">TesterD</a></span></div></div></div>
      <div class="field field-name-field-art-preview"><a href="/sites/default/files/audio_preview/preview.mp3">preview</a></div>
      <div class="field field-name-field-art-licenses"><div class='license-icon'><a href='http://creativecommons.org/publicdomain/zero/1.0/' target='_blank'>
      <img src='/cc0.png' alt=''><div class='license-name'>CC0</div></a></div><div class='license-icon'><a href='http://creativecommons.org/licenses/by/3.0/'>
      <div class='license-name'>CC-BY 3.0</div></a></div></div>
      <div class="field field-name-field-art-attribution"><div class="field-label">Attribution</div><div class="field-items"><div class="field-item even">Please name "TesterD"</div></div></div>
      <div class="field field-name-field-art-files"><div class="field-items">${files.map((name, i) => `<span class="file">
        <a href="${i === 1 ? 'http://www.opengameart.org' : ''}/sites/default/files/${encodeURIComponent(name)}" type="audio/x-wav; length=${this.audioSize}" download="${name}">${name}</a> 200 Kb</span>`).join('')}</div></div>
      <div class="comment"><a data-fid="9" href="/sites/default/files/from_a_comment.wav">from_a_comment.wav</a></div>`;
  }

  async #audioAnswer(id, q, r, redirect, account = true) {
    if (account && !this.freesoundIn && !q.url.startsWith('/files/')) return redirect('/home/login/?next=/');
    if (this.freesoundLeft !== null && q.url.startsWith('/people/')) {
      if (this.freesoundLeft === 0) return r.writeHead(429, { 'Content-Type': 'text/html' }).end('<title>Download limit reached</title><p>Come back tomorrow.</p>');
      this.freesoundLeft--;
    }
    if (this.redirectToFileServer && !q.url.startsWith('/files/')) return redirect(`${this.fileServer}/files/${id}`);
    if (this.busyOnce) {
      this.busyOnce = false;
      return r.writeHead(429, { 'Retry-After': '2' }).end();
    }
    const data = this.audio(id);
    const headers = { 'Content-Type': 'audio/x-wav', ETag: `"tag${id}"` };
    if (q.headers.range) {
      this.rangeRequests.push(q.headers.range);
      const from = Number(/bytes=(\d+)-/.exec(q.headers.range)[1]);
      return r.writeHead(206, { ...headers, 'Content-Length': data.length - from }).end(data.subarray(from));
    }
    r.writeHead(200, { ...headers, 'Content-Length': data.length, 'Content-Disposition': 'attachment' });
    if (this.dropAfter) {
      // Announces everything but delivers only a part, like a broken connection.
      const part = data.subarray(0, this.dropAfter);
      this.dropAfter = null;
      return r.write(part, () => setTimeout(() => r.destroy(), 100));
    }
    return this.#send(r, data);
  }

  async #send(r, data) {
    if (!this.speed) return r.end(data);
    const step = Math.ceil(this.speed / 10);
    for (let at = 0; at < data.length && !r.destroyed; at += step) {
      r.write(data.subarray(at, at + step));
      await new Promise((go) => setTimeout(go, 100));
    }
    return r.end();
  }

  #heartPage(number) {
    const id = number.replace(/^0+/, '');
    if (!this.bankIn) return '<h1>Sound <a class="favori-btn favori-btn-login" href="/account/"></a></h1>';
    const on = this.hearts.has(id);
    return `<meta name="csrf-token" content="token-1"><h1>Sound ${id}<button class="favori-btn${on ? ' active' : ''}"
      data-type="son" data-id="${id}" data-fav="${on ? 1 : 0}"></button></h1>
      <a class="favori-btn" data-type="son" data-id="999" data-fav="0"></a>
      <form action="/download.php" method="post"><input name="id" type="hidden" value="${number}"></form>`;
  }

  #toggle(fields, r) {
    if (fields.csrf_token !== 'token-1' || fields.content_type !== 'son' || fields.action !== 'toggle') throw new Error(`heart form: ${JSON.stringify(fields)}`);
    const id = fields.content_id;
    const on = !this.hearts.delete(id);
    if (on) this.hearts.add(id);
    r.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, favorited: on }));
  }

  #accountPage() {
    const hearts = [...this.hearts];
    return `<h1>Your account</h1><a href="?mode=deconnexion">Log out</a><p><a id="give" href="/donation.html">Donate</a></p><form action="?mode=password"><input type="password"></form>
      ${hearts.map((id) => `<div class="favori-item" data-type="son" data-id="${id}">Sound ${id} <button class="favori-btn active">♥</button></div>`).join('')}
      <h2>Download favorites</h2><form id="favoris-download-form" action="/download.php" method="post"><select name="format"><option value="wav" selected>WAV</option>
      <option value="mp3">MP3</option></select><input name="files" type="hidden" value="${hearts.join(',')}"><button name="button" value="Download" id="fav">Download</button></form>`;
  }

  /** The page between the account and the ZIP file. */
  #downloadPage(fields) {
    this.lastFiles = fields.files;
    this.lastFormat = fields.format;
    const start = this.startsAfter === null ? '' : `setTimeout(() => document.getElementById('dl-form-multi').submit(), ${this.startsAfter * 1000});`;
    return `<h1>This site runs on donations</h1><iframe name="dl-iframe-multi"></iframe>
      <form id="dl-form-multi" action="/modules/telecharger_multiple.php" method="POST" target="dl-iframe-multi">
      <input type="hidden" name="files" value="${fields.files}"><input type="hidden" name="format" value="${fields.format}">
      <input type="text" name="antibot_hp" value=""><input type="hidden" name="antibot_n" value="n-1">
      <button type="submit" id="lien-manuel">Download</button></form><script>${start}</script>`;
  }

  async #zipDownload(fields, r, html) {
    if (fields.antibot_hp !== '' || fields.antibot_n !== 'n-1' || fields.files !== this.lastFiles) throw new Error(`form changed: ${JSON.stringify(fields)}`);
    this.zipRequests++;
    if (!this.bankIn) return html('<h1>Login</h1>');
    await new Promise((go) => setTimeout(go, this.packingMs));
    const data = await this.zip(fields.files);
    r.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="favorites.zip"', 'Content-Length': data.length });
    return this.#send(r, data);
  }

  zip(files) {
    const zip = new yazl.ZipFile();
    for (const id of files.split(',').filter(Boolean)) zip.addBuffer(this.audio(id), this.zipNames(id));
    zip.addBuffer(Buffer.from('CC0'), 'license.txt');
    zip.end();
    return readAll(zip.outputStream.pipe(new PassThrough()));
  }
}

/** Requests by way of Node, with the same interface as the built-in browser of the app. */
export function nodeSend(url, { method, headers, body, signal }) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, { method, headers, signal }, (answer) => {
      if (answer.statusCode >= 300 && answer.statusCode < 400 && answer.headers.location) {
        answer.resume();
        nodeSend(new URL(answer.headers.location, url).href, { method: 'GET', headers, body: null, signal }).then(resolve, reject);
        return;
      }
      resolve({ code: answer.statusCode, url, header: (name) => String(answer.headers[name] ?? ''), body: answer });
    });
    request.on('error', reject);
    request.end(body ?? undefined);
  });
}
