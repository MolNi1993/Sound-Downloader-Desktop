import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { FakeSites } from '../fakeSites.js';
import { launch, sleep, until } from './launch.js';

/** The whole program with its built-in browser, against copies of the sites on this computer. */
let sites, app;
const list = `<!DOCTYPE html><meta charset="utf-8"><h1>Night garden</h1>
  <h2>Bells</h2><ul>
  <li><a href="https://freesound.org/people/tester_a/sounds/11/">Small bell</a> <small>two strokes · tester_a · 200 KB · CC BY 4.0</small></li>
  <li><a href="https://freesound.org/people/tester_b/sounds/12/">Large bell</a> <small>tester_b · 200 KB · CC0</small></li></ul>
  <h2>Water</h2><ul>
  <li><a href="https://bigsoundbank.com/s0042.html">Fountain</a> <small>Tester C · 200 KB · CC0</small></li>
  <li><a href="https://bigsoundbank.com/s1300.html">Stream</a> <small>Tester C · 200 KB · CC0</small></li></ul>`;

beforeEach(async () => {
  sites = new FakeSites();
  await sites.start();
});

afterEach(async () => {
  app?.kill();
  await app?.ended;
  await sites.stop();
  assert.deepEqual(sites.problems, []);
});

async function start(options = {}) {
  app = await launch({ sites, ...options });
  const file = path.join(app.folder, 'list.html');
  fs.writeFileSync(file, list);
  await app.window.drop(app.native(file));
  await app.window.waitText('Night garden');
  return app.window;
}

const read = (name) => fs.readFileSync(app.out(name));

test('first start, language and settings', async () => {
  app = await launch({ sites, settings: { languageChosen: false } });
  await app.window.waitText('Choose your language');
  await app.window.click('Deutsch');
  await app.window.waitText('Sprache wählen');
  await app.window.click('Weiter');
  await app.window.waitText('Liste öffnen, alle Klänge laden');
  await app.window.click('Einstellungen');
  await app.window.waitText('Pause zwischen zwei Klängen');
  await app.window.click('Ein Ordner je Rubrik');
  await app.window.click('Deutsch');
  await app.window.click('العربية الفصحى');
  await until('right to left', () => app.window.eval('document.documentElement.dir === "rtl"'));
  await app.window.click('Français');
  await app.window.waitText('Paramètres');
  await app.window.click('Retour');
  await app.window.click('Quitter');
  assert.equal(await Promise.race([app.ended, sleep(10_000)]), 0);
  const saved = JSON.parse(fs.readFileSync(path.join(app.folder, 'data', 'settings.json'), 'utf8'));
  assert.equal(saved.language, 'fr');
  assert.equal(saved.languageChosen, true);
  assert.equal(saved.categoryFolders, false);
});

test('signing in, downloading from both sites and packing', async () => {
  sites.realSignIn = true;
  const window = await start();
  await window.waitText('Not signed in');
  await window.click('Download (4)');
  await window.waitText('Sign in to Freesound');
  await window.click('Sign in', 'dialog button:last-of-type');
  await (await app.site()).click('Log in');
  await window.waitText('Signed in as tester');
  await window.click('Download (4)');
  await window.waitText('Sign in to BigSoundBank');
  await window.click('Sign in', 'dialog button:last-of-type');
  await (await app.site()).click('Log in');
  await window.waitText('Signed in to BigSoundBank');
  await window.click('Download (4)');
  await window.waitText('One step left for BigSoundBank', 60_000);
  assert.deepEqual(read('Night garden/Bells/11__tester_a__sound.wav'), sites.audio('11'));
  assert.ok(!sites.requests.some((r) => /download\.php|telecharger/.test(r)), 'the app never starts the download itself');

  // The user clicks the two buttons of the site.
  sites.packingMs = 2000;
  await window.click('Open BigSoundBank (2)');
  let site = await app.site();
  await site.waitText('Download favorites');
  await until('preselection', () => site.eval('document.querySelector("[name=files]").value === "42,1300"'));
  await site.click('Download', '#fav');
  await site.waitText('donations');
  site = await app.site();
  await site.click('Download', '#lien-manuel');
  await window.waitText('The site is packing the ZIP file');
  await window.waitText('Everything downloaded', 30_000);
  assert.deepEqual(read('Night garden/Water/42-sound.wav'), sites.audio('42'));
  assert.deepEqual(read('Night garden/Water/1300-sound.wav'), sites.audio('1300'));
  assert.deepEqual(sites.hearts, new Set(['7']), "only the user's own favorite is left");
  assert.equal(sites.zipRequests, 1);

  await window.click('Pack as ZIP');
  await window.waitText('The ZIP file is ready');
  assert.equal(read('Night garden/Night garden.zip').subarray(0, 2).toString(), 'PK');
});

test('OpenGameArt without an account, and a question for a person', async () => {
  sites.realSignIn = true;
  app = await launch({ sites });
  const { window } = app;
  const file = path.join(app.folder, 'works.html');
  fs.writeFileSync(file, '<!DOCTYPE html><h1>Pond</h1><h2>Animals</h2><a href="https://opengameart.org/content/frog-calls">Frogs (frog.zip)</a>');
  await window.drop(app.native(file));
  await window.waitText('Pond');
  sites.askForPerson = true;
  await window.click('Download (1)');
  await window.waitText('The site wants a confirmation in the browser');
  await window.click('Open website');
  await window.waitText('Confirm what the website asks for');
  await window.click('Done');
  sites.askForPerson = false;
  await window.click('Download (1)');
  await window.waitText('Everything downloaded', 60_000);
  assert.deepEqual(read('Pond/Animals/frog.zip'), sites.audio('frog.zip'));
  await window.click('Settings');
  await window.waitText('OpenGameArt needs no account.');
  assert.equal((await window.text()).match(/Sign in$/gm).length, 2, 'only two sites have accounts');
});

test('the daily limit of Freesound', async () => {
  app = await launch({ sites });
  const { window } = app;
  const file = path.join(app.folder, 'limit.html');
  fs.writeFileSync(file, `<!DOCTYPE html><h1>Bells</h1>${['11', '12', '13'].map((id) => `<a href="https://freesound.org/people/user${id}/sounds/${id}/">Bell ${id}</a>`).join('')}`);
  sites.freesoundLeft = 1;
  await window.drop(app.native(file));
  await window.waitText('Bell 13');
  await window.waitText('Signed in as tester');
  await window.click('Download (3)');
  await window.waitText('still open: 2. Freesound allows no more downloads today. Start again after', 40_000);
  assert.match(await window.text(), /Its daily limit starts anew every day at \d/);
  sites.freesoundLeft = null;
  await window.click('Download (2)');
  await window.waitText('Everything downloaded', 40_000);
});

test('a page that starts the download by itself, and a broken connection', async () => {
  sites.startsAfter = 1;
  sites.dropAfter = 70_000;
  const window = await start();
  await window.click('Download (4)');
  await window.waitText('One step left for BigSoundBank', 60_000);
  assert.equal(sites.rangeRequests.length, 1);
  assert.deepEqual(read('Night garden/Bells/11__tester_a__sound.wav'), sites.audio('11'));
  await window.click('Open BigSoundBank (2)');
  await (await app.site()).click('Download', '#fav');
  await window.waitText('Everything downloaded', 30_000);
});

test('stopping, closing during a run, and going on after a restart', async () => {
  sites.speed = 60_000;
  const window = await start();
  await window.click('Download (4)');
  await window.waitText('Downloading: Small bell');
  await sleep(1000);
  await window.click('Exit');
  await window.waitText('Close the app?');
  await window.click('Exit', 'dialog button:last-of-type');
  assert.equal(await Promise.race([app.ended, sleep(10_000)]), 0);
  sites.speed = 0;
  app = await launch({ sites, folder: app.folder });
  await app.window.waitText('Night garden');
  await app.window.click('Download (4)');
  await app.window.waitText('One step left for BigSoundBank', 60_000);
  assert.equal(sites.rangeRequests.length, 1, 'the rest of the first file was enough');
  assert.deepEqual(read('Night garden/Bells/11__tester_a__sound.wav'), sites.audio('11'));
});

test('signing out forgets the session', async () => {
  sites.realSignIn = true;
  const window = await start();
  await window.waitText('Not signed in');
  await window.click('Sign in', '.account button');
  await (await app.site()).click('Log in');
  await window.waitText('Signed in as tester');
  await window.click('Settings');
  await window.click('Sign out');
  await until('signed out', async () => !(await window.text()).includes('Signed in as tester'));
  assert.equal(sites.freesoundIn, false);
});
