import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { Accounts } from '../src/main/accounts.js';
import { BigSoundBank } from '../src/main/bigSoundBank.js';
import { DebugLog } from '../src/main/debugLog.js';
import { Engine, Outcome } from '../src/main/engine.js';
import { Freesound } from '../src/main/freesound.js';
import { ListStore } from '../src/main/listStore.js';
import { Problem, Status, keyOf, soundItem, waitsForPage } from '../src/main/models.js';
import { Settings } from '../src/main/settings.js';
import { SiteWeb } from '../src/main/siteWeb.js';
import { Storage } from '../src/main/storage.js';
import { readZip } from '../src/main/zip.js';
import { FakeSites, nodeSend } from './fakeSites.js';

let folder, sites, settings, store, log, freesound, bank, engine;

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sounds-'));
  sites = new FakeSites();
  await sites.start();
  settings = new Settings(path.join(folder, 'data', 'settings.json'));
  store = new ListStore(path.join(folder, 'data', 'list.json'));
  log = new DebugLog(path.join(folder, 'data', 'logs'), settings, { name: 'Test', version: '1', system: 'Test' });
  const web = new SiteWeb(nodeSend);
  freesound = new Freesound(web, sites.base);
  bank = new BigSoundBank(web, sites.base);
  settings.update({ folder: path.join(folder, 'out') });
  engine = new Engine({
    settings, store, log, freesound, bank, storage: new Storage(folder, settings), temp: path.join(folder, 'data', 'parts'), timeFactor: 0.001,
  });
});

afterEach(async () => {
  store.flush();
  settings.flush();
  await sites.stop();
  fs.rmSync(folder, { recursive: true, force: true });
  assert.deepEqual(sites.problems, []);
});

const fsItem = (id, category = 'Bells') => soundItem({
  site: 'FREESOUND', id, url: `https://freesound.org/people/user${id}/sounds/${id}/`, title: `Sound ${id}`, list: 'My list', category, author: `user${id}`, sizeBytes: 200_000,
});
const bankItem = (number, category = 'Wood') => soundItem({
  site: 'BIGSOUNDBANK', id: number.replace(/^0+/, ''), url: `https://bigsoundbank.com/s${number}.html`, title: `Bank ${number}`, list: 'My list', category, sizeBytes: 200_000,
});
const file = (name) => path.join(folder, 'out', name);
const run = async () => {
  await engine.start();
  return engine.run;
};

/** Stands for the page on which the user starts the download. */
async function takeFile(content, name = 'favorites.zip') {
  let closed = false;
  await engine.startBankFile({
    async receive(target, onProgress) {
      fs.writeFileSync(target, content);
      onProgress(content.length, content.length);
      return { fileName: name, bytes: content.length };
    },
    stop() {},
    close() {
      closed = true;
    },
  });
  assert.ok(closed);
  return engine.run;
}

test('downloads from both sites', async () => {
  store.add([fsItem('11'), fsItem('12', 'Rain'), bankItem('0042'), bankItem('1300', 'Bells')]);
  const first = await run();
  assert.equal(first.outcome, Outcome.FINISHED);
  assert.equal(first.done, 2);
  assert.equal(first.failed, 0);
  assert.ok(Math.abs(first.percent - 50) < 1, 'half of it is still to come');
  assert.deepEqual(fs.readFileSync(file('My list/Bells/11__user11__sound.wav')), sites.audio('11'));
  assert.ok(fs.existsSync(file('My list/Rain/12__user12__sound.wav')));
  assert.deepEqual(store.items.filter(waitsForPage).map((i) => i.heart), ['42', '1300']);
  assert.ok(!sites.requests.some((r) => /download\.php|telecharger/.test(r)), 'the app never starts the download itself');

  const second = await takeFile(await sites.zip('42,1300,7'));
  assert.equal(second.done, 2);
  assert.equal(second.percent, 100);
  assert.deepEqual(fs.readFileSync(file('My list/Wood/42-sound.wav')), sites.audio('42'));
  assert.ok(fs.existsSync(file('My list/Bells/1300-sound.wav')));
  const credits = fs.readFileSync(file('My list/Credits.txt'), 'utf8');
  assert.match(credits, /user11/);
  assert.match(credits, /Attribution 4\.0 – http:\/\/creativecommons\.org\/licenses\/by\/4\.0\//);
  assert.match(credits, /https:\/\/bigsoundbank\.com\/s0042\.html/);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'data', 'parts')), [], 'nothing is left behind');
});

test('the account is left as it was', async () => {
  store.add([bankItem('0042'), bankItem('7'), bankItem('1300')]);
  await run();
  assert.deepEqual(sites.hearts, new Set(['7', '42', '1300']));
  await takeFile(await sites.zip('42,7,1300'));
  assert.deepEqual(sites.hearts, new Set(['7']), "only the user's own favorite is left");
});

test('hearts stay if the user wants that', async () => {
  settings.update({ removeHearts: false });
  store.add([bankItem('0042')]);
  await run();
  await takeFile(await sites.zip('42'));
  assert.ok(sites.hearts.has('42'));
});

test('hearts of missing sounds stay for another try', async () => {
  store.add([bankItem('0042'), bankItem('0043')]);
  await run();
  assert.equal((await takeFile(await sites.zip('42'))).failed, 1);
  assert.equal(store.get('BIGSOUNDBANK:43').problem, Problem.NOT_IN_ZIP);
  assert.deepEqual(sites.hearts, new Set(['7', '43']));
  await run();
  await takeFile(await sites.zip('43'));
  assert.ok(store.items.every((i) => i.status === Status.DONE));
  assert.deepEqual(sites.hearts, new Set(['7']), 'the app still knows that this heart was its own');
});

test('a single file instead of a ZIP', async () => {
  store.add([bankItem('0042'), bankItem('0043')]);
  await run();
  assert.equal((await takeFile(sites.audio('42'), '0042-bank.wav')).done, 1);
  assert.deepEqual(fs.readFileSync(file('My list/Wood/0042-bank.wav')), sites.audio('42'));
});

test('files of a ZIP are matched by title and by exclusion, too', async () => {
  sites.zipNames = (id) => (id === '42' ? 'Bank_0042.wav' : 'folder/track.wav');
  store.add([bankItem('0042'), bankItem('0043')]);
  await run();
  assert.equal((await takeFile(await sites.zip('42,43'))).done, 2);
  assert.ok(fs.existsSync(file('My list/Wood/track.wav')));
});

test('a name in a ZIP cannot lead out of the folder', async () => {
  sites.zipNames = () => '../../../42-evil.wav';
  store.add([bankItem('0042')]);
  await run();
  // The library that makes the test file refuses such names, so patch the finished file.
  sites.zipNames = () => 'aa/bb/cc/42-evil.wav';
  const zip = Buffer.from((await sites.zip('42')).toString('latin1').replaceAll('aa/bb/cc/', '../../../'), 'latin1');
  assert.equal((await takeFile(zip)).done, 1);
  assert.equal(store.get('BIGSOUNDBANK:42').savedPath, file('My list/Wood/42-evil.wav'));
});

test('a missing sound does not stop the rest', async () => {
  store.add([fsItem('404'), fsItem('13')]);
  const result = await run();
  assert.equal(result.done, 1);
  assert.equal(result.failed, 1);
  assert.equal(store.get('FREESOUND:404').problem, Problem.GONE);
  assert.equal(store.get('FREESOUND:13').status, Status.DONE);
});

test('an ended session is reported once for all', async () => {
  sites.freesoundIn = false;
  store.add([fsItem('11'), fsItem('12'), fsItem('13'), bankItem('0042')]);
  assert.equal((await run()).failed, 3);
  assert.ok(waitsForPage(store.get('BIGSOUNDBANK:42')), 'the other site goes on');
  assert.ok(store.items.filter((i) => i.site === 'FREESOUND').every((i) => i.problem === Problem.LOGIN));
  assert.ok(!sites.requests.some((r) => r.includes('/sounds/12/')), 'no request after the first refusal');
  sites.freesoundIn = true;
  assert.equal((await run()).done, 3, 'the next start repeats the failed ones');
});

test('a broken download is resumed', async () => {
  sites.dropAfter = 70_000;
  store.add([fsItem('11')]);
  assert.equal((await run()).done, 1);
  assert.deepEqual(fs.readFileSync(file('My list/Bells/11__user11__sound.wav')), sites.audio('11'));
  assert.equal(sites.rangeRequests.length, 1);
});

test('files may come from a separate server, without the session', async () => {
  sites.redirectToFileServer = true;
  store.add([fsItem('11')]);
  assert.equal((await run()).done, 1);
});

test('waits when the site asks for it', async () => {
  sites.busyOnce = true;
  store.add([fsItem('11')]);
  assert.equal((await run()).done, 1);
});

test('only selected sounds are loaded', async () => {
  store.add([fsItem('11'), { ...fsItem('12'), selected: false }]);
  assert.equal((await run()).total, 1);
  assert.equal(store.get('FREESOUND:12').status, Status.WAITING);
});

test('two sounds with the same file name do not overwrite each other', async () => {
  sites.zipNames = (id) => (id === '42' ? 'a/Bank 0042.wav' : 'b/Bank 0042.wav');
  store.add([bankItem('0042'), { ...bankItem('0043'), title: 'Something else' }]);
  await run();
  assert.equal((await takeFile(await sites.zip('42,43'))).done, 2);
  assert.equal(new Set(store.items.map((i) => i.savedPath)).size, 2);
  assert.deepEqual(fs.readFileSync(store.get('BIGSOUNDBANK:43').savedPath), sites.audio('43'));
});

test('a ZIP of everything, and reading a ZIP the user got elsewhere', async () => {
  store.add([fsItem('11'), bankItem('0042')]);
  sites.bankIn = false;
  assert.equal((await run()).done, 1);
  assert.equal(store.get('BIGSOUNDBANK:42').problem, Problem.LOGIN);
  const zip = path.join(folder, 'favorites.zip');
  fs.writeFileSync(zip, await sites.zip('42'));
  await engine.startImport(zip);
  assert.equal(store.get('BIGSOUNDBANK:42').status, Status.DONE);
  assert.ok(fs.existsSync(zip), "the user's own file stays");
  await engine.startZip();
  assert.equal(engine.run.done, 2);
  assert.equal(engine.run.percent, 100);
  await readZip(engine.run.zip, async (names) => {
    assert.deepEqual(new Set(names), new Set(['Bells/11__user11__sound.wav', 'Wood/42-sound.wav', 'Credits.txt']));
  });
});

test('a file that is no ZIP is refused and stays where it is', async () => {
  store.add([bankItem('0042')]);
  const text = path.join(folder, '0042-notes.wav');
  fs.writeFileSync(text, 'hello');
  await engine.startImport(text);
  assert.equal(engine.run.outcome, Outcome.STORAGE);
  assert.ok(fs.existsSync(text));
});

test('a stop keeps what is done', async () => {
  store.add(Array.from({ length: 40 }, (_, i) => fsItem(String(20 + i))));
  const job = engine.start();
  while (engine.run.done < 2) await new Promise((go) => setTimeout(go, 5));
  engine.stop();
  await job;
  assert.equal(engine.run.outcome, Outcome.STOPPED);
  assert.ok(!store.items.some((i) => i.status === Status.RUNNING));
  assert.ok(store.items.some((i) => i.status === Status.DONE) && store.items.some((i) => i.status === Status.WAITING));
  assert.ok(fs.existsSync(file('My list/Credits.txt')));
});

test('a stop in the middle of a file continues later', async () => {
  sites.speed = 400_000;
  store.add([fsItem('11')]);
  const job = engine.start();
  while (!sites.requests.some((r) => r.includes('download'))) await new Promise((go) => setTimeout(go, 5));
  await new Promise((go) => setTimeout(go, 250));
  engine.stop();
  await job;
  assert.equal(engine.run.outcome, Outcome.STOPPED);
  assert.equal((await run()).done, 1);
  assert.equal(sites.rangeRequests.length, 1);
  assert.deepEqual(fs.readFileSync(file('My list/Bells/11__user11__sound.wav')), sites.audio('11'));
});

test('no connection ends the run', async () => {
  await sites.stop();
  store.add([fsItem('11'), bankItem('0042')]);
  assert.equal((await run()).outcome, Outcome.NETWORK);
  assert.equal(store.get('FREESOUND:11').status, Status.WAITING);
  await sites.start();
});

test('a folder that cannot be written to ends the run', async () => {
  fs.writeFileSync(path.join(folder, 'blocked'), '');
  settings.update({ folder: path.join(folder, 'blocked', 'sub') });
  store.add([fsItem('11')]);
  assert.equal((await run()).outcome, Outcome.STORAGE);
});

test('accounts are recognised', async () => {
  const accounts = new Accounts({ FREESOUND: freesound, BIGSOUNDBANK: bank }, log);
  await accounts.refresh();
  assert.deepEqual(accounts.value.FREESOUND, { state: 'signedIn', name: 'tester' });
  assert.equal(accounts.value.BIGSOUNDBANK.state, 'signedIn');
  sites.freesoundIn = false;
  sites.bankIn = false;
  await accounts.refresh();
  assert.equal(accounts.value.FREESOUND.state, 'signedOut');
  assert.equal(accounts.value.BIGSOUNDBANK.state, 'signedOut');
});

test('the log has reasons but no secrets', async () => {
  store.add([fsItem('404'), bankItem('0042')]);
  await run();
  const text = fs.readFileSync(log.pathOf(log.files()[0].name), 'utf8');
  assert.match(text, /\[GONE\]/);
  assert.ok(!text.includes('token-1'));
  assert.ok(!/undefined|\[object|%\d/.test(text), text);
});

test('the list survives a restart', async () => {
  store.add([fsItem('11'), bankItem('0042')]);
  await run();
  store.flush();
  assert.deepEqual(new ListStore(store.file.file).items, store.items);
  assert.equal(keyOf(store.items[0]), 'FREESOUND:11');
});
