/** The window: draws what the main process reports and passes on what the user does. */

const $ = (id) => document.getElementById(id);
const { call } = window.app;

let state = null;
/** "home", "settings", "logs" or { log: name } */
let screen = 'home';
let logsFrom = 'home';
let languagesOpen = false;

// ---- Building blocks ---------------------------------------------------------------------------

/** Creates an element. Properties starting with "on" are listeners, "class" and others are attributes. */
function h(tag, props, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return element;
}

const ICONS = {
  back: 'M20,11H7.83l5.59,-5.59L12,4l-8,8l8,8l1.41,-1.41L7.83,13H20z',
  check: 'M9,16.17L4.83,12l-1.42,1.41L9,19L21,7l-1.41,-1.41z',
  error: 'M12,2a10,10 0,1 0,0 20a10,10 0,0 0,0 -20zM13,17h-2v-2h2zM13,13h-2V7h2z',
};

function icon(name, label = '', kind = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon ${kind}`);
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const button = (label, action, kind = '', more = {}) => h('button', { type: 'button', class: `button ${kind}`, onclick: action, ...more }, label);
const flat = (label, action, more = {}) => h('button', { type: 'button', class: 'flat', onclick: action, ...more }, label);

/** Replaces the content only if it would look different, and keeps the keyboard focus on the same control. */
function fill(container, content) {
  const next = h('div', null, content);
  if (container.innerHTML === next.innerHTML && container.dataset.filled) return;
  const controls = () => [...container.querySelectorAll('button, input, select')];
  const at = controls().indexOf(document.activeElement);
  const caret = document.activeElement?.selectionStart;
  container.replaceChildren(...next.childNodes);
  container.dataset.filled = '1';
  if (at < 0) return;
  const control = controls()[at];
  control?.focus({ preventScroll: true });
  if (typeof caret === 'number' && control?.type === 'text') control.setSelectionRange(caret, caret);
}

// ---- Texts and numbers -------------------------------------------------------------------------

const locale = () => (state.settings.language === 'zh' ? 'zh-CN' : state.settings.language);
const number = (value, options = {}) => new Intl.NumberFormat(locale(), { useGrouping: false, ...options }).format(value);

/** A text with its placeholders filled in; numbers in the digits of the language. */
function t(key, ...args) {
  return (state.texts[key] ?? key).replace(/%(\d)\$[sd]/g, (_, n) => {
    const value = args[n - 1] ?? '';
    return typeof value === 'number' ? number(value) : value;
  });
}

const percentText = (percent) => number(Math.floor(percent) / 100, { style: 'percent' });

function durationText(ms) {
  const seconds = Math.round(ms / 1000);
  const two = (n) => number(n, { minimumIntegerDigits: 2 });
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  return hours ? `${number(hours)}:${two(minutes)}:${two(seconds % 60)}` : `${number(minutes)}:${two(seconds % 60)}`;
}

function sizeText(bytes) {
  const [value, unit] = bytes >= 1e9 ? [bytes / 1e9, 'GB'] : bytes >= 1e6 ? [bytes / 1e6, 'MB'] : [bytes / 1e3, 'KB'];
  return `${number(value, { maximumFractionDigits: value < 100 && unit !== 'KB' ? 1 : 0 })}\u00a0${unit}`;
}

/** Joins details with dots. In right-to-left languages each part keeps its own direction. */
const details = (...parts) => parts.filter(Boolean).map((p) => (state.rtl ? `\u2068${p}\u2069` : p)).join(' · ');
const siteLabel = (id) => state.sites.find((s) => s.id === id).label;
/** When Freesound starts to count anew: at midnight UTC, here in the time of the computer. */
const newDay = () => new Intl.DateTimeFormat(locale(), { timeStyle: 'short' }).format((Math.floor(Date.now() / 86_400_000) + 1) * 86_400_000);
const problemText = (problem) => t(`problem_${problem.toLowerCase()}`, newDay());
const sum = (items, value) => items.reduce((total, i) => total + value(i), 0);

// ---- The waveform ------------------------------------------------------------------------------

/** Progress drawn as a recorded sound: the bars light up from the start to the current position. */
function wave(percent, colors = ['--panel-lit', '--panel-idle']) {
  const canvas = h('canvas', { class: 'wave', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.floor(percent)) });
  canvas.percent = percent;
  canvas.colors = colors;
  sizes.observe(canvas);
  return canvas;
}

function drawWave(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  const style = getComputedStyle(canvas);
  const [lit, idle] = canvas.colors.map((name) => style.getPropertyValue(name));
  const [bar, gap] = [4, 3];
  const count = Math.max(1, Math.floor((width + gap) / (bar + gap)));
  const left = (width - count * (bar + gap) + gap) / 2;
  for (let i = 0; i < count; i++) {
    const x = i / count;
    // Three overlapping waves look like speech and stay the same on every redraw.
    const level = Math.abs(Math.sin(x * Math.PI * 7.3) * 0.55 + Math.sin(x * Math.PI * 17 + 1) * 0.3 + Math.sin(x * Math.PI * 41) * 0.15);
    const tall = height * (0.14 + 0.86 * level);
    const position = state.rtl ? count - 1 - i : i;
    c.fillStyle = x * 100 < canvas.percent ? lit : idle;
    c.beginPath();
    c.roundRect(left + position * (bar + gap), (height - tall) / 2, bar, tall, bar / 2);
    c.fill();
  }
}

const sizes = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (!target.isConnected) sizes.unobserve(target);
    else if (target.tagName === 'CANVAS') drawWave(target);
    else placeSite();
  }
});

// ---- Home --------------------------------------------------------------------------------------

function buildHome() {
  const parts = { bar: h('header', { class: 'bar' }), info: h('aside', { class: 'info' }), list: h('main', { class: 'list' }), foot: h('footer', { class: 'foot' }) };
  const home = h('div', { class: 'home' }, parts.bar, parts.info, parts.list, parts.foot);
  home.update = () => {
    fill(parts.bar, toolbar());
    parts.info.replaceChildren(...info(parts.info));
    fill(parts.foot, mainButtons());
    updateList(parts.list);
  };
  return home;
}

function toolbar() {
  const { items, run } = state;
  const busy = { disabled: run.running };
  return [
    items.length > 0 && flat(t('add_list'), () => call('openLists'), busy),
    items.some((i) => i.site === 'BIGSOUNDBANK') && flat(t('import_zip'), () => call('importZip'), busy),
    items.some((i) => i.status === 'DONE') && flat(t('make_zip'), () => call('zip'), busy),
    flat(t('open_folder'), () => call('openFolder')),
  ];
}

function mainButtons() {
  const { items, run } = state;
  const open = items.filter((i) => i.selected && i.status !== 'DONE').length;
  const marked = items.filter((i) => i.waitsForPage).length;
  let main;
  if (run.running) main = button(t('stop'), () => call('stop'), 'big second');
  else if (!items.length) main = button(t('open_list'), () => call('openLists'), 'big');
  else if (marked && marked === open) main = button(t('open_bank', marked), () => call('openBank'), 'big');
  else main = button(t('start_download', open), () => call('start'), 'big', { disabled: open === 0 });
  return [
    main,
    h('div', { class: 'pair' },
      button(t('reset'), () => ask('reset_question', 'reset_text', 'reset', () => call('reset')), 'outline', { disabled: !items.length }),
      button(t('exit'), () => call('exit'), 'outline'),
      flat(t('settings'), () => show('settings')),
      flat(t('debug_log'), () => {
        logsFrom = 'home';
        show('logs');
      })),
  ];
}

/** The panel is redrawn with every step; the cards below it only when they change. */
function info(container) {
  let cards = container.querySelector('.cards');
  if (!cards) cards = h('div', { class: 'cards' });
  fill(cards, infoCards());
  return [progressPanel(), cards];
}

function progressPanel() {
  const { items, run, target } = state;
  if (!items.length) {
    return h('section', { class: 'panel' }, wave(38), h('h1', null, t('welcome_title')), h('p', { class: 'quiet' }, t('welcome_text')));
  }
  if (!run.running && run.outcome === 'NONE') {
    const selected = items.filter((i) => i.selected && i.status !== 'DONE');
    const size = sum(selected, (i) => i.sizeBytes);
    return h('section', { class: 'panel' },
      h('h1', null, [...new Set(items.map((i) => i.list))].join(' + ')), wave(0),
      h('p', null, size ? t('selection_size', selected.length, sizeText(size)) : t('selection', selected.length)),
      h('p', { class: 'quiet path' }, t('target_folder', target)));
  }
  const phase = run.phase === 'RETRY' ? t('phase_retry_in', run.waitSeconds) : t(`phase_${run.phase.toLowerCase()}`);
  let remaining = '–';
  if (run.running) remaining = run.remainingMs === null ? t('calculating') : durationText(run.remainingMs);
  return h('section', { class: 'panel' },
    h('div', { class: 'percent' }, h('strong', null, percentText(run.percent)), h('span', { class: 'quiet' }, t('files_of', run.done + run.failed, run.total))),
    wave(run.percent),
    h('div', { class: 'stats' },
      h('div', null, h('span', { class: 'quiet fine' }, t('elapsed')), h('b', null, durationText(run.elapsedMs))),
      h('div', null, h('span', { class: 'quiet fine' }, t('remaining')), h('b', null, remaining))),
    run.running
      ? h('p', { class: 'quiet now' }, [phase, run.title].filter(Boolean).join(': '))
      : h('p', { class: 'quiet path' }, t('target_folder', target)));
}

function infoCards() {
  const { items, run, accounts } = state;
  const marked = items.filter((i) => i.waitsForPage).length;
  const cards = [];
  if (!run.running && marked) {
    // The one step the site leaves to the user. Usually the main button does the same.
    const other = items.some((i) => i.selected && i.status !== 'DONE' && !i.waitsForPage);
    cards.push(h('section', { class: 'callout' }, h('h2', null, t('bank_step_title')), h('p', null, t('bank_step_text')),
      other && button(t('open_bank', marked), () => call('openBank'))));
  }
  if (!run.running && run.outcome !== 'NONE' && (!marked || run.outcome !== 'FINISHED' || run.failed)) {
    const good = run.outcome === 'FINISHED' && !run.failed;
    cards.push(h('section', { class: `callout ${good ? 'good' : ''}` }, h('p', null, run.zip ? t('zip_ready') : run.text),
      items.some((i) => i.status === 'DONE') && h('div', { class: 'row' },
        button(t('open_folder'), () => call('openFolder'), 'small'), !run.zip && button(t('make_zip'), () => call('zip'), 'small outline'))));
  }
  cards.push(h('section', { class: 'card' }, state.sites.filter((s) => s.needsAccount).map(({ id, label }) =>
    h('div', { class: 'account' },
      h('div', null, h('h2', null, label), h('p', { class: accounts[id].state === 'signedIn' ? 'in fine' : 'quiet fine' }, accountText(accounts[id]))),
      accounts[id].state !== 'signedIn' && button(t('sign_in'), () => call('signIn', id), 'small', { disabled: run.running })))));
  return cards;
}

function accountText(account) {
  switch (account.state) {
    case 'checking':
      return t('account_checking');
    case 'signedOut':
      return t('account_signed_out');
    case 'signedIn':
      return account.name ? t('account_signed_in_as', account.name) : t('account_signed_in');
    case 'failed':
      return problemText(account.problem);
    default:
      return t('account_unknown');
  }
}

/** Builds the groups once per list and afterwards touches only the sounds that have changed. */
function updateList(container) {
  const { items, run } = state;
  const shape = JSON.stringify([state.settings.language, items.map((i) => [i.key, i.list, i.category])]);
  if (container.shape !== shape) {
    container.shape = shape;
    container.rows = new Map();
    container.groups = [];
    if (!items.length) {
      container.replaceChildren(h('div', { class: 'drop' }, h('img', { src: 'icon.png', alt: '' }), h('p', { class: 'quiet' }, t('drop_hint'))));
      return;
    }
    const several = new Set(items.map((i) => i.list)).size > 1;
    const groups = Map.groupBy(items, (i) => JSON.stringify([i.list, i.category]));
    container.replaceChildren(...[...groups.values()].map((sounds) => {
      const { list, category } = sounds[0];
      const keys = sounds.map((i) => i.key);
      const box = h('input', { type: 'checkbox', onchange: () => call('select', keys, box.checked) });
      const count = h('span', { class: 'quiet' });
      const rows = sounds.map((i) => {
        const row = h('div', { class: 'sound' });
        container.rows.set(i.key, row);
        return row;
      });
      container.groups.push({ keys: new Set(keys), box, count });
      const title = several ? [list, category].filter(Boolean).join(' · ') : category || list;
      return h('section', { class: 'group' }, h('div', { class: 'head' }, h('label', null, box, h('h2', null, title)), count), h('div', { class: 'card' }, rows));
    }));
  }
  for (const item of items) {
    const row = container.rows.get(item.key);
    const look = JSON.stringify([item, run.running]);
    if (row.look === look) continue;
    row.look = look;
    row.classList.toggle('off', !item.selected && item.status !== 'DONE');
    const focused = row.contains(document.activeElement);
    row.replaceChildren(...soundRow(item, run.running));
    if (focused) row.querySelector('input').focus({ preventScroll: true });
  }
  for (const { keys, box, count } of container.groups) {
    const sounds = items.filter((i) => keys.has(i.key));
    const on = sounds.filter((i) => i.selected).length;
    box.checked = on === sounds.length;
    box.indeterminate = on > 0 && on < sounds.length;
    box.disabled = run.running;
    count.textContent = t('files_of', sounds.filter((i) => i.status === 'DONE').length, sounds.length);
  }
}

function soundRow(sound, running) {
  const box = h('input', { type: 'checkbox', checked: sound.selected, disabled: running, onchange: () => call('select', [sound.key], box.checked) });
  const failed = sound.status === 'FAILED';
  const signs = { DONE: () => icon('check', t('status_done'), 'done'), FAILED: () => icon('error', t('status_failed'), 'failed'), RUNNING: () => h('span', { class: 'spinner' }) };
  return [
    h('label', null, box, h('div', { class: 'about' },
      h('div', null, sound.title),
      sound.note && h('div', { class: 'quiet fine' }, sound.note),
      h('div', { class: 'quiet fine' }, details(sound.author, sound.sizeBytes > 0 && sizeText(sound.sizeBytes), sound.license) || siteLabel(sound.site)),
      failed && h('div', { class: 'why' }, problemText(sound.problem)))),
    failed && !running && ['LOGIN', 'CHECK'].includes(sound.problem) &&
      button(t(sound.problem === 'LOGIN' ? 'sign_in' : 'open_site'), () => call('signIn', sound.site), 'small outline'),
    signs[sound.status]?.(),
  ].filter(Boolean);
}

// ---- Settings ----------------------------------------------------------------------------------

const topBar = (title, back, ...more) =>
  h('header', { class: 'top' }, h('button', { type: 'button', class: 'round', 'aria-label': t('back'), title: t('back'), onclick: back }, icon('back', '', 'turns')), h('h1', null, title), more);

const section = (title, ...content) => h('section', { class: 'section' }, h('h2', null, title), h('div', { class: 'card' }, content));
const note = (text) => h('p', { class: 'item quiet' }, text);

function switchRow(title, text, checked, change) {
  const box = h('input', { type: 'checkbox', role: 'switch', class: 'switch', checked, onchange: () => change(box.checked) });
  return h('label', { class: 'item' }, h('div', { class: 'line' }, h('div', null, title, text && h('div', { class: 'quiet fine' }, text)), box));
}

const setting = (name) => (value) => call('setting', { [name]: value });

function buildSettings() {
  const column = h('div', { class: 'column' });
  const sub = h('div', { class: 'sub' }, topBar(t('settings'), () => show('home')), h('div', { class: 'scroll' }, column));
  sub.update = () => {
    // Not while the slider is being moved.
    if (!column.querySelector('input[type=range]:active')) fill(column, settingsSections());
  };
  return sub;
}

function settingsSections() {
  const { settings, accounts, run, log } = state;
  const seconds = h('span', null, t('pause_seconds', settings.pauseSeconds));
  const slider = h('input', {
    type: 'range', min: String(state.pauseRange[0]), max: String(state.pauseRange[1]), value: String(settings.pauseSeconds), 'aria-label': t('pause_seconds', settings.pauseSeconds),
    oninput: () => {
      seconds.textContent = t('pause_seconds', slider.valueAsNumber);
    },
    onchange: () => call('setting', { pauseSeconds: slider.valueAsNumber }),
  });
  const format = h('select', { 'aria-label': t('bank_format'), onchange: () => call('setting', { bankFormat: format.value }) },
    state.formats.map((f) => h('option', { value: f, selected: f === settings.bankFormat }, f.split('-')[0].toUpperCase())));
  const [low, high] = state.logMinutes;
  const minutes = h('input', {
    type: 'text', inputmode: 'numeric', size: '6', value: String(settings.logMinutes), disabled: settings.logPermanent, 'aria-label': t('log_minutes'),
    oninput: () => {
      const value = Number(minutes.value);
      const good = /^\d+$/.test(minutes.value) && value >= low && value <= high;
      minutes.setCustomValidity(good ? '' : t('log_minutes_text', high));
      if (good) call('setting', { logMinutes: value });
    },
  });
  let logText = t('log_state_on');
  if (!log.active) logText = t('log_state_off');
  else if (log.until) logText = t('log_state_until', new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(log.until));

  return [
    section(t('accounts'),
      state.sites.filter((s) => s.needsAccount).map(({ id, label }) => {
        const signedIn = accounts[id].state === 'signedIn';
        return h('div', { class: 'item' }, h('div', { class: 'line' },
          h('div', null, h('h2', null, label), h('p', { class: `fine ${signedIn ? 'in' : 'quiet'}` }, accountText(accounts[id]))),
          signedIn
            ? button(t('sign_out'), () => call('signOut', id), 'small outline', { disabled: run.running })
            : button(t('sign_in'), () => call('signIn', id), 'small', { disabled: run.running })));
      }),
      note(t('accounts_note'))),
    section(t('saving'),
      h('button', { type: 'button', class: 'link', disabled: run.running, onclick: () => call('pickFolder') }, t('folder'), h('div', { class: 'quiet fine path' }, state.target)),
      settings.folder !== null && h('div', { class: 'item' }, button(t('folder_default'), () => call('setting', { folder: null }), 'small outline', { disabled: run.running })),
      switchRow(t('category_folders'), t('category_folders_text'), settings.categoryFolders, setting('categoryFolders'))),
    section(t('downloads'),
      h('div', { class: 'item' }, seconds, h('div', { class: 'quiet fine' }, t('pause_text')), slider),
      h('div', { class: 'item' }, h('div', { class: 'line' }, h('span', null, t('bank_format')), format)),
      switchRow(t('remove_hearts'), t('remove_hearts_text'), settings.removeHearts, setting('removeHearts')),
      note(t('bank_note'))),
    section(t('language'),
      h('button', {
        type: 'button', class: 'link', 'aria-expanded': String(languagesOpen),
        onclick: () => {
          languagesOpen = !languagesOpen;
          update();
        },
      }, state.languages.find((l) => l.code === settings.language).name, h('div', { class: 'quiet fine' }, t(languagesOpen ? 'language_close' : 'language_open'))),
      languagesOpen && languageRows()),
    section(t('debug_log'),
      note(logText),
      switchRow(t('log_now'), t('log_now_text'), log.manual, (on) => call('logManual', on)),
      switchRow(t('log_permanent'), null, settings.logPermanent, setting('logPermanent')),
      h('div', { class: 'item' }, h('div', { class: 'line' }, h('div', null, t('log_minutes'), h('div', { class: 'quiet fine' }, t('log_minutes_text', high))), minutes)),
      h('button', {
        type: 'button', class: 'link',
        onclick: () => {
          logsFrom = 'settings';
          show('logs');
        },
      }, t('log_open'), h('div', { class: 'quiet fine' }, t('log_open_text')))),
    section(t('about'), note(t('about_version', state.name, state.version)), note(t('about_text'))),
  ];
}

const languageRows = () =>
  h('div', { class: 'languages', role: 'radiogroup', 'aria-label': t('language') }, state.languages.map(({ code, name }) =>
    h('label', { lang: code }, h('input', { type: 'radio', name: 'language', checked: code === state.settings.language, onchange: () => call('setting', { language: code }) }), name)));

/** First start: choose the language of the interface. */
function buildFirst() {
  const intro = h('div', { class: 'intro' });
  const card = h('div', { class: 'card' });
  const footer = h('footer');
  const first = h('div', { class: 'first' }, h('div', { class: 'scroll' }, h('div', { class: 'column' }, intro, card)), footer);
  first.update = () => {
    intro.replaceChildren(wave(100, ['--primary', '--line']), h('h1', null, t('choose_language')), h('p', { class: 'quiet' }, t('choose_language_text')));
    fill(card, languageRows());
    fill(footer, button(t('continue_button'), () => call('setting', { languageChosen: true }), 'big'));
  };
  return first;
}

// ---- Debug log ---------------------------------------------------------------------------------

function buildLogs() {
  const card = h('div', { class: 'column' });
  const more = h('span');
  const sub = h('div', { class: 'sub' }, topBar(t('debug_log'), () => show(logsFrom), more), h('div', { class: 'scroll' }, card));
  const load = async () => {
    const files = await call('logFiles');
    fill(more, files.length > 0 && flat(t('delete_all'), async () => {
      await call('logDeleteAll');
      load();
    }));
    fill(card, files.length === 0
      ? h('p', { class: 'quiet' }, t('log_empty'))
      : h('div', { class: 'card' }, files.map((f) => h('button', { type: 'button', class: 'link', onclick: () => show({ log: f.name }) }, h('bdi', null, f.name), h('div', { class: 'quiet fine' }, sizeText(f.size))))));
  };
  load();
  sub.update = () => {};
  return sub;
}

function buildLogFile({ log: name }) {
  const text = h('pre', { class: 'log', tabindex: '0' });
  const sub = h('div', { class: 'sub' }, topBar(name, () => show('logs'),
    button(t('show_in_folder'), () => call('logShow', name), 'small outline'), button(t('save_as'), () => call('logSave', name), 'small')), text);
  call('logRead', name).then((content) => {
    text.textContent = content;
  });
  sub.update = () => {};
  return sub;
}

// ---- A page of one of the sites ----------------------------------------------------------------

function buildSite() {
  const { site, purpose } = state.page;
  const title = h('h1');
  const hint = h('p', { class: 'hint', role: 'status' });
  const busy = h('div');
  const slot = h('div', { class: 'slot' });
  const login = purpose === 'login';
  const bar = topBar('', () => call('pageBack'), button(t(login ? 'done' : 'cancel'), () => call('closePage'), 'small outline'));
  bar.querySelector('h1').replaceWith(title);
  const view = h('div', { class: 'site' }, bar, hint, busy, slot);
  sizes.observe(slot);
  view.update = () => {
    title.textContent = state.page.host;
    busy.className = state.page.loading || state.page.packing ? 'busy' : '';
    const text = login ? t({ FREESOUND: 'login_hint_freesound', BIGSOUNDBANK: 'login_hint_bank' }[site] ?? 'check_hint') : t(state.page.packing ? 'phase_wait_zip' : 'bank_hint');
    // The page covers everything below, so notices appear here.
    hint.textContent = view.notice ?? text;
    placeSite();
  };
  return view;
}

/** Tells the main process where the page goes. A question is shown by the window itself, so the page makes way. */
function placeSite() {
  const slot = document.querySelector('.slot');
  if (!slot) return;
  const { x, y, width, height } = slot.getBoundingClientRect();
  call('placePage', $('question').open ? null : { x, y, width, height });
}

// ---- Questions and notices ---------------------------------------------------------------------

function openQuestion(title, text, ...buttons) {
  const dialog = $('question');
  if (dialog.open) return;
  const close = (action) => () => {
    dialog.close();
    action?.();
  };
  dialog.replaceChildren(h('form', { method: 'dialog' }, h('h1', null, title), h('p', { class: 'quiet' }, text),
    h('div', { class: 'row' }, buttons.map(([label, action, kind]) => button(label, close(action), kind)))));
  dialog.showModal();
  placeSite();
}

const ask = (title, text, label, action) => openQuestion(t(title), t(text), [t('cancel'), null, 'outline'], [t(label), action, '']);

function question({ kind, site, count, others }) {
  if (kind === 'exit') return ask('exit_question', 'exit_text', 'exit', () => call('exitNow'));
  const label = siteLabel(site);
  return openQuestion(t('sign_in_needed', label), t('sign_in_needed_text', count, label),
    others ? [t('start_anyway'), () => call('startAnyway'), 'outline'] : [t('cancel'), null, 'outline'], [t('sign_in'), () => call('signIn', site), '']);
}

let noticeTimer = 0;
function notice(text) {
  const page = document.querySelector('.site');
  if (page) {
    page.notice = text;
    page.update();
  } else {
    $('notice').textContent = text;
    $('notice').classList.add('shown');
  }
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    $('notice').classList.remove('shown');
    if (page) {
      page.notice = undefined;
      if (page.isConnected && state.page) page.update();
    }
  }, 6000);
}

// ---- Putting it together -----------------------------------------------------------------------

function show(next) {
  screen = next;
  update();
}

let shown = '';

function update() {
  const kind = state.page ? `site ${state.page.site} ${state.page.purpose}` : !state.settings.languageChosen ? 'first' : JSON.stringify(screen);
  const now = `${kind} ${state.settings.languageChosen && state.settings.language}`;
  const container = $('screen');
  if (now !== shown) {
    const scroll = kind === JSON.stringify('settings') && shown.startsWith(kind) ? container.querySelector('.scroll')?.scrollTop : 0;
    shown = now;
    document.documentElement.lang = locale();
    document.documentElement.dir = state.rtl ? 'rtl' : 'ltr';
    const builders = { '"home"': buildHome, '"settings"': buildSettings, '"logs"': buildLogs, first: buildFirst };
    const built = state.page ? buildSite() : builders[kind]?.() ?? buildLogFile(screen);
    container.replaceChildren(built);
    built.update();
    if (scroll) container.querySelector('.scroll').scrollTop = scroll;
  } else {
    container.firstChild.update();
  }
}

window.app.onMessage((message) => {
  if (!state) return;
  if (message.state) {
    Object.assign(state, message.state);
    update();
  }
  if (message.question) question(message.question);
  if (message.notice) notice(message.notice);
});

// The end of the logging period passes without any event, so look at the clock now and then.
setInterval(async () => {
  if (screen !== 'settings' || !state) return;
  state.log = await call('logState');
  update();
}, 5000);

$('question').addEventListener('close', placeSite);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => document.querySelectorAll('canvas.wave').forEach(drawWave));

addEventListener('keydown', (event) => {
  if (!state?.settings.languageChosen || state.page || $('question').open) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o' && screen === 'home' && !state.run.running) call('openLists');
  else if (event.key === 'Escape' && screen !== 'home') document.querySelector('.top .round')?.click();
});

// Lists can be dropped anywhere in the window. Entering counts, too: what is under the mouse may be redrawn at any time.
for (const type of ['dragenter', 'dragover']) addEventListener(type, (event) => {
  event.preventDefault();
  const files = event.dataTransfer.types.includes('Files') && state?.settings.languageChosen && !state.run.running;
  event.dataTransfer.dropEffect = files ? 'copy' : 'none';
  document.body.classList.toggle('dropping', files);
});
addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dropping');
});
addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dropping');
  const files = [...event.dataTransfer.files].map(window.app.pathOf).filter(Boolean);
  if (files.length && state?.settings.languageChosen) {
    show('home');
    call('loadLists', files);
  }
});

state = await call('init');
update();
