import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileNameOf, isPage, pageSummary } from '../src/main/answers.js';
import { DebugLog } from '../src/main/debugLog.js';
import { parseList, parseSize } from '../src/main/listParser.js';
import { soundItemsFromJson } from '../src/main/models.js';
import { cleanFolder, cleanName } from '../src/main/names.js';
import { ProgressMeter } from '../src/main/progressMeter.js';
import { Settings } from '../src/main/settings.js';
import { LANGUAGES, text, textsOf, newDay } from '../src/main/texts.js';

const html = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Seitentitel</title><h1>Klänge für den Test</h1>
  <h2>1. Freesound</h2><h3>Glocke</h3><ul>
  <li><label><input type="checkbox"><span><a href="https://freesound.org/people/tester_a/sounds/1001/">Bell.wav</a><small>große Glocke, zwei Schläge · tester_a · 8,6 MB · CC0</small></span></label></li>
  <li><label><input type="checkbox"><span><a href="https://freesound.org/people/tester_b/sounds/1002/">Small bell</a><small>kleine Glocke · tester_b · 82,3 KB · CC BY 4.0</small></span></label></li></ul>
  <h3>Regen</h3><p><a href="https://freesound.org/s/1003/">Rain</a></p>
  <h2>2. BigSoundBank</h2><h3>Glocke</h3><ul>
  <li><a href="https://bigsoundbank.com/s0042.html">Church</a> <small>Kirche · Tester C · 609 KB · CC0</small></li>
  <li><a href="https://bigsoundbank.com/church-bell-2-s0043.html">Church 2</a></li>
  <li><a href="https://freesound.org/people/tester_a/sounds/1001/">Bell.wav again</a></li>
  <li><a href="https://example.org/other">Other</a></li></ul>
  <h2>3. OpenGameArt</h2><ul><li><label><input type="checkbox"><span><a href="https://opengameart.org/content/frog-calls">Frog calls (frog.zip)</a><small>Frösche am Teich · Tester D · 115 KB · CC0</small></span></label></li></ul></html>`;

function checkList(list) {
  assert.equal(list.title, 'Klänge für den Test');
  assert.deepEqual(list.items.map((i) => i.id), ['1001', '1002', '1003', '42', '43', 'frog-calls']);
  assert.equal(list.ignored, 1);
  const [bell, small, rain, church, , frogs] = list.items;
  assert.deepEqual([frogs.site, frogs.url, frogs.title], ['OPENGAMEART', 'https://opengameart.org/content/frog-calls', 'Frog calls (frog.zip)']);
  assert.deepEqual([frogs.note, frogs.author, frogs.sizeBytes, frogs.license], ['Frösche am Teich', 'Tester D', 115_000, 'CC0']);
  assert.equal(bell.title, 'Bell.wav');
  assert.equal(bell.category, 'Glocke');
  assert.equal(bell.note, 'große Glocke, zwei Schläge');
  assert.equal(bell.author, 'tester_a');
  assert.equal(bell.license, 'CC0');
  assert.equal(bell.sizeBytes, 8_600_000);
  assert.equal(small.license, 'CC BY 4.0');
  assert.equal(rain.category, 'Regen');
  assert.equal(church.site, 'BIGSOUNDBANK');
  assert.equal(church.url, 'https://bigsoundbank.com/s0042.html');
  assert.equal(church.sizeBytes, 609_000);
  assert.equal(church.category, 'Glocke');
}

test('reads an HTML list', () => checkList(parseList(Buffer.from(html), 'liste.html')));

test('reads other encodings', () => {
  checkList(parseList(Buffer.from(html.replace('utf-8', 'windows-1252'), 'latin1'), 'liste.html'));
  checkList(parseList(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(html, 'utf16le')]), 'liste.html'));
  checkList(parseList(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(html)]), 'liste.html'));
});

test('details without a <small> element come from the list entry', () => {
  const [item] = parseList(Buffer.from('<ul><li><a href="https://freesound.org/s/5/">Rain $& more</a> – soft · someone · 2 MB · CC0</li></ul>'), 'a.html').items;
  assert.equal(item.title, 'Rain $& more');
  assert.deepEqual([item.note, item.author, item.sizeBytes, item.license], ['soft', 'someone', 2_000_000, 'CC0']);
});

test('reads plain text', () => {
  const list = parseList(Buffer.from('# My sounds\r\n## Water\r\nhttps://freesound.org/people/tester_a/sounds/77/\r\n- [Lake](https://bigsoundbank.com/lake-s0500.html)\r\nhttps://example.org/x'), 'list.txt');
  assert.equal(list.title, 'My sounds');
  assert.deepEqual(list.items.map((i) => i.id), ['77', '500']);
  assert.ok(list.items.every((i) => i.category === 'Water'));
  assert.equal(list.ignored, 1);
});

test('reads addresses of OpenGameArt', () => {
  const list = parseList(Buffer.from('See http://www.opengameart.org/content/Frog-Calls_2?page=1#comments and https://opengameart.org/node/1234.\nhttps://opengameart.org/content/frog-calls_2\nhttps://opengameart.org/forum/general\nhttps://opengameart.org/sites/default/files/frog.zip'), 'list.txt');
  assert.deepEqual(list.items.map((i) => i.url), ['https://opengameart.org/content/Frog-Calls_2', 'https://opengameart.org/node/1234']);
  assert.deepEqual(list.items.map((i) => i.id), ['frog-calls_2', 'node-1234']);
  assert.equal(list.ignored, 2);
});

test('lists of version 1.0 can still be read', () => {
  const [bell, wood] = soundItemsFromJson(`[{"site":"FREESOUND","id":"11","url":"u","title":"Bell","status":"DONE","savedPath":"/x/bell.wav","savedName":"bell.wav","savedBytes":1234},
    {"site":"BIGSOUNDBANK","id":"42","url":"u","savedPath":"","savedName":"","savedBytes":0}]`);
  assert.deepEqual(bell.files, [{ path: '/x/bell.wav', name: 'bell.wav', bytes: 1234, source: '' }]);
  assert.equal(bell.status, 'DONE');
  assert.deepEqual(wood.files, []);
  assert.deepEqual(soundItemsFromJson(JSON.stringify([bell, wood])), [bell, wood]);
});

test('reads sizes', () => {
  assert.equal(parseSize('1,8 MB'), 1_800_000);
  assert.equal(parseSize('1.8 MB'), 1_800_000);
  assert.equal(parseSize('1.234,5 KB'), 1_234_500);
  assert.equal(parseSize('867 KB'), 867_000);
  assert.equal(parseSize('CC0'), 0);
});

test('empty, deep and strange files do no harm', () => {
  assert.equal(parseList(Buffer.alloc(0), 'x.html').items.length, 0);
  assert.equal(parseList(Buffer.from(`${'<div>'.repeat(50_000)}<a href="https://freesound.org/s/5/">x</a>`), 'x.html').items.length, 1);
  assert.deepEqual(soundItemsFromJson('[null, 5, {"site":"OTHER"}, {"site":"FREESOUND","id":"1","url":"u","status":"RUNNING","selected":"yes"}]').map((i) => [i.id, i.status, i.selected]), [['1', 'WAITING', true]]);
});

test('names fit every system', () => {
  assert.equal(cleanName('a/b\\c:d*e?f"g<h>i|j.wav'), 'a b c d e f g h i j.wav');
  assert.equal(cleanName('  ..  '), 'Sounds');
  assert.equal(cleanName('../../x.wav'), 'x.wav');
  assert.equal(cleanName('CON.wav'), '_CON.wav');
  assert.equal(cleanFolder('aux'), '_aux');
  assert.equal(cleanFolder('Console'), 'Console');
  const long = cleanName(`${'long name '.repeat(30)}.wav`);
  assert.ok(long.length <= 90 && long.endsWith('.wav'), long);
  const hindi = cleanName(`${'घंटी'.repeat(60)}.wav`);
  assert.ok(Buffer.byteLength(hindi) <= 250 && hindi.endsWith('.wav') && !hindi.includes('\ufffd'));
});

test('file names of answers', () => {
  assert.equal(fileNameOf('attachment; filename="a b.wav"'), 'a b.wav');
  assert.equal(fileNameOf('attachment; filename=plain.wav'), 'plain.wav');
  assert.equal(fileNameOf("attachment; filename=\"x.wav\"; filename*=UTF-8''gr%C3%BCn.wav"), 'grün.wav');
  assert.equal(fileNameOf(`attachment; filename="${Buffer.from('grün.wav').toString('latin1')}"`), 'grün.wav');
  assert.equal(fileNameOf('attachment'), '');
  assert.ok(isPage('text/html; charset=utf-8', ''));
  assert.ok(!isPage('text/html', 'attachment; filename=a.html'));
});

test('the summary of a page names fields but not their values', () => {
  const summary = pageSummary('https://example.org/a?key=1', '<title>T</title><h1>Head</h1><form id="f" action="/go?token=abc"><input name="secret" value="hidden"></form>');
  assert.equal(summary, '/a; T; form f /go [secret]; Head');
});

test('progress never runs backwards and estimates the rest', () => {
  let now = 0;
  const meter = new ProgressMeter([{ key: 'a', weight: 1000 }, { key: 'b', weight: 0 }], () => now);
  assert.equal(meter.percent(), 0);
  assert.equal(meter.remaining(), null);
  meter.transfer('a', 0, 1000);
  now = 2000;
  meter.transfer('a', 500, 1000);
  assert.equal(meter.percent(), 25);
  assert.equal(meter.remaining(), 6000);
  meter.transfer('b', 0, 100_000);
  assert.equal(meter.percent(), 25);
  meter.finish('a');
  meter.finish('b');
  assert.equal(meter.percent(), 100);
  assert.equal(meter.remaining(), 0);
});

test('every language has every text with the same placeholders', () => {
  const english = textsOf('en');
  const marks = (s) => (s.match(/%\d\$[sd]/g) ?? []).sort();
  for (const { code } of LANGUAGES) {
    const texts = textsOf(code);
    assert.deepEqual(Object.keys(texts), Object.keys(english), code);
    for (const key of Object.keys(english)) {
      assert.ok(texts[key].trim(), `${code} ${key}`);
      assert.deepEqual(marks(texts[key]), marks(english[key]), `${code} ${key}`);
    }
  }
  assert.equal(text('en', 'files_of', 2, 5), '2 of 5');
});

test('the new day of Freesound begins at midnight UTC', () => {
  const before = process.env.TZ;
  const now = Date.UTC(2027, 0, 2, 12, 44);
  process.env.TZ = 'Europe/Berlin';
  assert.equal(newDay('de', now), '01:00');
  process.env.TZ = 'America/New_York';
  assert.equal(newDay('de', now), '19:00');
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
});

test('settings ignore nonsense; the log follows its times', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'parts-'));
  let now = 1_000_000;
  const settings = new Settings(path.join(folder, 's.json'), () => now);
  settings.update({ pauseSeconds: 1, language: 'xx', bankFormat: 'mp3', other: 1 });
  assert.deepEqual([settings.value.pauseSeconds, settings.value.language, settings.value.bankFormat, settings.value.other], [3, 'en', 'mp3', undefined]);
  const log = new DebugLog(path.join(folder, 'logs'), settings, { name: 'T', version: '1', system: 'S' }, () => now);
  assert.ok(log.active);
  now += 24 * 3600_000 + 1;
  assert.ok(!log.active);
  log.setManual(true);
  assert.ok(log.active);
  log.setManual(false);
  assert.ok(!log.active);
  assert.equal(log.files().length, 1);
  assert.equal(log.pathOf('../s.json'), null);
  settings.flush();
  assert.equal(new Settings(path.join(folder, 's.json')).value.bankFormat, 'mp3');
  fs.rmSync(folder, { recursive: true });
});
