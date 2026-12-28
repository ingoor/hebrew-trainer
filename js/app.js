'use strict';
/* The shell: tabs, the three modes, choosing a text, pause and finished cards, settings, look, start. */
const MODES = { read: ReadMode, type: TypeMode, write: WriteMode };
const App = {
  mode: 'read', tab: 'practice', text: null, ready: false, paused: false,
  get eink() { return document.documentElement.dataset.look === 'eink'; },
  get practising() { return this.ready && this.tab === 'practice' && !document.querySelector('dialog[open]') && !document.hidden && !this.paused; },
  get run() { return this.ready ? MODES[this.mode].run : null; },
  get skill() { return this.mode === 'type' ? 'type' : this.mode === 'write' ? settings.script : data.ui.skill; },

  /* ---------- tabs and modes ---------- */
  showTab(tab) {
    if (tab !== this.tab) { this.pauseClock(); WordPop.hide(); Speech.stopAll(); Model.stop(); }
    this.tab = tab;
    for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-' + tab;
    if (tab === 'practice') { if (this.ready) { ReadMode.mark(); this.showPosition(); this.paintClock(); } }
    else if (tab === 'vocab') Vocab.render();
    else if (tab === 'stats') Progress.renderStats();
    else Progress.render();
  },
  setMode(mode, from) {
    WordPop.hide(); closeCards();
    MODES[this.mode].leave();                       // before App.mode changes: reading saves its place only while it is the mode
    this.mode = mode; data.ui.mode = mode; Store.save('ui');
    if (mode === 'type') data.ui.skill = 'type'; else if (mode === 'write') data.ui.skill = settings.script;
    showModeView();
    if (this.tab !== 'practice') this.showTab('practice');
    MODES[mode].open(this.text, from);
    this.showPosition(); this.paintClock();
  },
  openText(entry, from) {
    MODES[this.mode].leave(); closeCards();
    this.text = entry; data.ui.textId = entry.id; Store.save('ui');
    Texts.touch(entry);
    if (this.tab !== 'practice') this.showTab('practice');
    showModeView();
    MODES[this.mode].open(entry, from);
    this.showPosition(); this.paintClock();
  },
  suggest() {
    const s = suggestText(this.skill);
    this.openText(Texts.add(s.text, 'suggest'), 0);
    hint(s.vocab ? `New text with ${plural(s.vocab, 'word')} from your vocabulary.` : 'New text. Words from your vocabulary are used here as soon as you add some.');
  },

  /* ---------- clock ---------- */
  pauseClock() { if (this.run) this.run.stop(); Vocab.pause(); if (this.ready) this.paintClock(); },
  paintClock() {
    const run = this.run;
    if (!run) return;
    const ms = run.ms;
    $('clock').textContent = this.eink && !run.complete ? `${Math.floor(ms / 60000)} min` : fmtTime(ms);      // a second hand would make e-ink flicker
    $('clock').classList.toggle('off', !run.c.running || run.idle);
    $('live').replaceChildren(...MODES[this.mode].live().map(([v, l]) => h('span', { className: 'stat' }, mk('b', null, v), ' ', mk('span', 'muted', l))));
    $('pauseBtn').disabled = !run.c.started || run.complete;
    $('pauseBtn').setAttribute('aria-pressed', this.paused);
  },
  letterStats(run) {
    const p = run && run.p, l = p && p.k && run.ms >= 5000 ? (p.k - p.e) / (run.ms / 60000) : null;
    return p ? [[p.k ? Math.round(100 * (p.k - p.e) / p.k) + '%' : '–', 'accuracy'], [l == null ? '–' : String(Math.round(l)), 'letters/min']] : [];
  },
  pause() {
    const run = this.run;
    if (this.paused) { this.resume(); return; }
    if (!run || !run.c.started || run.complete) return;
    run.pause(); this.paused = true; Speech.stopAll(); Model.stop(); WordPop.hide();
    card([mk('h2', null, 'Paused'), h('div', { className: 'row center' }, button('Continue', () => this.resume(), 'primary'), button('Start again', () => this.restart()))]);
    this.paintClock();
  },
  resume() { this.paused = false; closeCards(); if (this.run) this.run.start(); this.paintClock(); },
  restart() { closeCards(); MODES[this.mode].restart(); this.showPosition(); this.paintClock(); },
  move(d) { closeCards(); MODES[this.mode].move(d); this.showPosition(); this.paintClock(); },

  showPosition() {
    if (!this.text) return;
    const p = MODES[this.mode].position();
    $('docTitle').textContent = Texts.titleOf(this.text);
    $('posText').textContent = p.text; $('prevBtn').disabled = !p.prev; $('nextBtn').disabled = !p.next;
  },

  /* ---------- progress ---------- */
  progressed() {
    const run = this.run;
    if (this.tab === 'practice' && this.mode === 'read' && run && run.p.done) this.did('read');
    const { msgs, F } = Progress.check();
    if (msgs.length) hint(msgs.join(' '));
    showChip(F);
    return msgs;
  },
  did(mode) { const x = this.text; if (x && !(x.did && x.did[mode])) { x.did = { ...x.did, [mode]: 1 }; Store.save('texts'); } },
  partDone(mode, { run, k, parts, clean }) {
    run.finish(); this.did(mode);
    const p = run.p, known = Vocab.practised(run.skill, clean), more = k < parts.length - 1, part = parts[k], other = mode === 'type' ? 'write' : 'type';
    const msgs = [...Progress.feedback(run.skill, p), ...this.progressed()];
    if (known) msgs.push(`${plural(known, 'word')} from your vocabulary without a mistake.`);
    card([
      mk('h2', null, more ? `Part ${k + 1} of ${parts.length} finished` : parts.length > 1 ? 'Text finished' : 'Finished'),
      h('div', { className: 'row center stats' }, [...this.letterStats(run), [fmtTime(run.ms), 'time']].map(([v, l]) => h('span', { className: 'stat' }, mk('b', null, v), ' ', mk('span', 'muted', l)))),
      h('ul', { className: 'msgs' }, msgs.map(t => mk('li', null, t))),
      h('div', { className: 'row center wrap' },
        more ? button('Next part', () => this.move(1), 'primary') : button('New suggested text', () => this.suggest(), 'primary'),
        button(mode === 'type' ? 'Write this part' : 'Type this part', () => this.setMode(other, part.from)),
        button('Again', () => this.restart()),
        !more && button('Choose a text', openTexts))
    ]);
  }
};

/* ---------- cards over the practice area ---------- */
function card(kids) { $('cardIn').replaceChildren(...kids.filter(Boolean)); $('cardWrap').hidden = false; }
function closeCards() { App.paused = false; $('cardWrap').hidden = true; }
function showModeView() {
  for (const m of Object.keys(MODES)) $(m + 'View').hidden = m !== App.mode;
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === App.mode);
  for (const e of document.querySelectorAll('[data-for]')) e.hidden = e.dataset.for !== App.mode;
}
function showChip(F = Progress.facts()) {
  const min = Math.floor(F.goal.ms / 60000);
  $('chip').replaceChildren(icon('flame'), String(F.st.cur), mk('span', 'sep', '·'), `${min}/${F.goal.target} min`);
  $('chip').title = `Streak: ${plural(F.st.cur, 'day')}. Today: ${min} of ${F.goal.target} minutes.`;
  $('chip').ariaLabel = $('chip').title;
}

/* ---------- choosing a text ---------- */
function openDialog(d) { App.pauseClock(); WordPop.hide(); Speech.stopAll(); d.showModal(); }
function openTexts() {
  drawTexts();
  $('pasteIn').value = '';
  openDialog($('textDlg'));
}
function drawTexts() {
  $('textList').replaceChildren(...data.texts.map(x => {
    const did = Object.entries({ read: 'read', type: 'typed', write: 'written' }).filter(([m]) => x.did && x.did[m]).map(e => e[1]);
    return h('li', {}, h('button', { type: 'button', className: 'text-open' + (x === App.text ? ' cur' : ''), onclick: () => { $('textDlg').close(); App.openText(x); } },
      h('span', { className: 'text-line', dir: 'auto' }, Texts.titleOf(x)), mk('span', 'muted', [Texts.SOURCES[x.src] || 'Own text', plural(countWords(x.text), 'word'), relDay(x.t), did.join(', ')].filter(Boolean).join(' · '))),
      x !== App.text && h('button', { type: 'button', className: 'icon-btn', title: 'Remove from the list', ariaLabel: 'Remove from the list', onclick: () => { Texts.remove(x.id); drawTexts(); } }, icon('x')));
  }));
}
function openPasted() {
  const raw = $('pasteIn').value;
  if (!HEB_RE.test(raw)) { hint2('pasteMsg', 'Paste or type a text with Hebrew letters first.'); $('pasteIn').focus(); return; }
  const x = Texts.add(raw, 'own');
  $('textDlg').close(); App.openText(x, 0);
}
const hint2 = (id, msg) => { $(id).textContent = msg; };

/* ---------- look ---------- */
const Look = {
  get: k => { try { return localStorage.getItem('hebrew-trainer.' + k) || ''; } catch (_) { return ''; } },
  set(k, v) { try { if (v) localStorage.setItem('hebrew-trainer.' + k, v); else localStorage.removeItem('hebrew-trainer.' + k); } catch (_) { /* blocked: for this visit only */ } this.apply({ [k]: v }); },
  now: {},
  dark: window.matchMedia('(prefers-color-scheme: dark)'),
  apply(o = {}) {
    Object.assign(this.now, o);
    const root = document.documentElement, theme = this.now.theme || (this.dark.matches ? 'dark' : 'light');
    root.dataset.look = this.now.look || 'paper'; root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bar').trim();
    $('themeBtn').replaceChildren(icon(theme === 'dark' ? 'sun' : 'moon')); $('themeBtn').title = $('themeBtn').ariaLabel = theme === 'dark' ? 'Light' : 'Dark';
    if (App.ready) { Pad.redraw(); App.paintClock(); }
  },
  init() { this.now = { look: this.get('look'), theme: this.get('theme') }; this.apply(); this.dark.addEventListener('change', () => this.apply()); }
};

/* ---------- settings ---------- */
const Settings = (() => {
  const changed = () => { saveSettings(); document.documentElement.style.setProperty('--fs', settings.fontSize + 'px'); };
  const row = (label, field, note) => h('label', { className: 'set' }, h('span', {}, label, note && mk('small', 'muted', note)), field);
  const sel = (value, opts, on) => h('select', { onchange: e => on(e.target.value) }, opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  const choice = (k, label, opts, note) => row(label, sel(settings[k], opts, v => { settings[k] = v; changed(); }), note);
  const check = (k, label, note) => row(label, h('input', { type: 'checkbox', checked: settings[k], onchange: e => { settings[k] = e.target.checked; changed(); } }), note);
  function range(k, label, unit = '', step = 1, note) {
    const out = mk('output', null, settings[k] + unit), [lo, hi] = RANGES[k], i = h('input', { type: 'range' });
    i.min = lo; i.max = hi; i.step = step; i.value = settings[k];
    i.oninput = () => { settings[k] = +i.value; out.textContent = settings[k] + unit; changed(); };
    return row(label, h('span', { className: 'range' }, i, out), note);
  }
  const group = (title, ...kids) => h('details', { className: 'group' }, mk('summary', null, title), ...kids);
  function render() {
    const open = new Set([...$('setBody').querySelectorAll('details[open]>summary')].map(s => s.textContent)), voices = Voices.hebrew();
    $('setBody').replaceChildren(
      group('Look', row('Look', sel(Look.now.look || 'paper', [['paper', 'Paper (colour)'], ['eink', 'E-ink (black and white)']], v => Look.set('look', v))),
        row('Light or dark', sel(Look.now.theme || '', [['', 'As the device'], ['light', 'Light'], ['dark', 'Dark']], v => Look.set('theme', v))), range('fontSize', 'Text size', ' px')),
      group('Words and speech', check('showMeaning', 'Show the meaning of a finished word', 'Type and Write'), check('onlineTranslate', 'Translate online', 'For words that are not in the built-in dictionary. They are sent to Google or MyMemory.'),
        row('Voice', voices.length ? sel(settings.voiceURI, [['', 'Automatic'], ...voices.map(v => [v.voiceURI, v.name])], v => { settings.voiceURI = v; changed(); Speech.say('שלום'); }) : mk('span', 'muted', 'No Hebrew voice on this device'), voices.length ? '' : 'Install Hebrew in the text-to-speech settings of the device.'),
        range('rate', 'Speech speed', '×', 0.1), check('sayWord', 'Say each finished word'), check('sayLetter', 'Say the letters')),
      group('Practice', range('goalMinutes', 'Daily goal', ' min', 5), range('suggestWords', 'Length of suggested texts', ' words', 5), check('highlightNext', 'Mark the next letter'), check('beepWrong', 'Sound for a wrong letter')),
      group('Typing', range('typePart', 'Longest part', ' words', 5), choice('inputMode', 'Keyboard', [['map', 'Works with any keyboard'], ['os', 'My keyboard is set to Hebrew']]), choice('keyLabels', 'Keys show', [['hebrew', 'Hebrew'], ['de', 'Hebrew and German'], ['us', 'Hebrew and English']]), check('showKeyboard', 'Show the keyboard'), check('highlightKey', 'Mark the next key')),
      group('Writing', range('writePart', 'Longest part', ' words'), choice('script', 'Script', [['cursive', 'Cursive'], ['print', 'Print']]), check('showModel', 'Show how to write the letter'), check('showOutline', 'Show the outline on the pad'),
        choice('animMode', 'Stroke order', [['steps', 'In steps'], ['smooth', 'Smooth'], ['off', 'Still picture']]), choice('animSpeed', 'Its speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]), check('autoPlay', 'Play it by itself'),
        choice('autoCheck', 'Check after', [['off', 'Only with the button'], ...['0.5', '1', '1.5', '2', '3'].map(v => [v, v + ' s'])]), choice('strictness', 'Check', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['strict', 'Strict']]),
        choice('inkWidth', 'Pen width', [['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']]), choice('padSide', 'Writing pad', [['right', 'On the right'], ['left', 'On the left']]), check('penOnly', 'Ignore fingers when a pen is used'), check('usePressure', 'Use pen pressure')),
      group('Vocabulary', range('newPerDay', 'New words a day'), choice('cardSide', 'Flashcards ask', [['mix', 'Both ways'], ['he', 'Hebrew first'], ['en', 'Meaning first']])),
      group('Data', h('div', { className: 'row wrap' }, button('Copy from the older apps…', () => copyIn(true)), button('Save a backup', () => Backup.save()), button('Restore a backup…', () => $('fileIn').click()), button('Delete everything…', wipe)),
        mk('p', 'muted', 'Your data is stored in this browser only. There is no sync between devices yet: use a backup to move it.')),
      group('About', mk('p', null, `Hebrew Trainer ${APP_VERSION}, a prototype that joins the Hebrew Reader, Typing Trainer and Writing Trainer.`),
        mk('p', 'muted', 'Cursive letter shapes: based on the font Ktav Yad CLM by Maxim Iorsh, Culmus project (GNU GPL 2); stroke order after the chart of Behrman House. Letter check: based on the $P point-cloud recognizer by Vatavu, Anthony and Wobbrock.')));
    for (const d of $('setBody').querySelectorAll('details')) d.open = open.has(d.firstChild.textContent);
    if (!open.size) $('setBody').querySelector('details').open = true;
  }
  $('setDlg').addEventListener('close', () => { MODES[App.mode].refresh(); App.showPosition(); showChip(); if (App.tab === 'vocab') Vocab.render(); });
  return { open() { render(); openDialog($('setDlg')); }, render, changed };
})();

/* ---------- questions, copy-in, restore, delete ---------- */
function ask(title, kids, yes, no = 'Cancel') {
  return new Promise(done => {
    const d = $('askDlg'); let ok = false;
    $('askBody').replaceChildren(mk('h2', null, title), ...kids.map(k => (typeof k === 'string' ? mk('p', null, k) : k)), h('div', { className: 'row end' }, button(no, () => d.close()), yes && button(yes, () => { ok = true; d.close(); }, 'primary')));
    d.addEventListener('close', () => done(ok), { once: true });
    openDialog(d);
  });
}
async function copyIn(asked) {
  if (!OldApps.any()) { if (asked) await ask('Nothing to copy', ['No data of the older apps was found in this browser. Open this page in the browser where you use them, on the same device.'], '', 'Close'); return; }
  const f = await OldApps.read(), rows = OldApps.preview(f), fresh = rows.some(r => r[2]);
  const ok = await ask('Copy from the older apps', [
    rows.length ? h('table', { className: 'tbl' }, h('tr', {}, ['Found', 'In total', 'New here'].map(x => mk('th', null, x))), rows.map(r => h('tr', {}, r.map(v => mk('td', null, String(v)))))) : 'The older apps have no data to copy.',
    fresh ? 'The older apps keep their data and work as before.' : rows.length ? 'Everything is here already. Copying again only refreshes it.' : ''], rows.length ? 'Copy' : '', rows.length ? 'Not now' : 'Close');
  if (!ok) return;
  OldApps.apply(f); await Store.flush();
  ReadMode.mark(); Progress.check(); showChip();
  if (App.tab !== 'practice') App.showTab(App.tab);
  hint('Copied. The older apps were not changed.');
}
async function wipe() {
  if (!await ask('Delete everything?', ['All texts, words, statistics and settings of this app in this browser are deleted. This cannot be undone. The older apps are not affected.'], 'Delete everything')) return;
  Store.replace(blank());
}
$('fileIn').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const d = Backup.read(await file.text());
  if (!d) { ask('Not a backup', ['This file is not a backup of Hebrew Trainer. Nothing was changed.'], '', 'Close'); return; }
  const n = Object.keys(SKILLS).reduce((a, s) => a + d['skill:' + s].progress.length, 0);
  if (await ask('Restore this backup?', [`It has ${plural(d.texts.length, 'text')}, ${plural(d.vocab.length, 'word')} and ${plural(n, 'letter session')}. It replaces everything that is in this app now.`], 'Restore')) Store.replace(d);
});

/* ---------- landscape and full screen ---------- */
(() => {
  const btn = $('rotateBtn'), full = $('fullBtn'), so = screen.orientation, root = document.documentElement;
  let on = false, own = false;                      // own: full screen was opened only to rotate
  const show = v => { on = v; btn.setAttribute('aria-pressed', v); };
  const leave = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  btn.hidden = !(so && so.lock && matchMedia('(pointer: coarse)').matches);
  full.hidden = !root.requestFullscreen;
  btn.addEventListener('click', async () => {
    if (on) { show(false); try { so.unlock(); } catch (_) { /* ignore */ } if (own) leave(); own = false; return; }
    try { await so.lock('landscape'); show(true); return; } catch (_) { /* only possible in full screen */ }
    try { if (!document.fullscreenElement) { await root.requestFullscreen({ navigationUI: 'hide' }); own = true; } await so.lock('landscape'); show(true); }
    catch (_) { if (own) leave(); own = false; hint('This device or browser does not let the app rotate the screen.', true); }
  });
  full.addEventListener('click', () => { if (document.fullscreenElement) leave(); else root.requestFullscreen({ navigationUI: 'hide' }).catch(() => hint('Full screen is not possible here.', true)); });
  document.addEventListener('fullscreenchange', () => { full.setAttribute('aria-pressed', !!document.fullscreenElement); if (!document.fullscreenElement) { own = false; show(false); } });
})();

/* ---------- buttons and keys ---------- */
$('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b && (b.dataset.mode !== App.mode || App.tab !== 'practice')) App.setMode(b.dataset.mode); });
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) App.showTab(b.dataset.tab); });
$('textBtn').addEventListener('click', openTexts);
$('docTitle').addEventListener('click', openTexts);
$('pasteForm').addEventListener('submit', e => { e.preventDefault(); openPasted(); });
$('pasteIn').addEventListener('input', () => hint2('pasteMsg', ''));
$('clipBtn').addEventListener('click', async () => { try { $('pasteIn').value = await navigator.clipboard.readText(); hint2('pasteMsg', ''); } catch (_) { hint2('pasteMsg', 'The browser did not allow it. Paste into the field instead.'); } });
$('suggestBtn').addEventListener('click', () => { $('textDlg').close(); App.suggest(); });
$('alphaBtn').addEventListener('click', () => { $('textDlg').close(); App.openText(Texts.add(ALPHABET_TEXT, 'alpha'), 0); });
$('themeBtn').addEventListener('click', () => Look.set('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
$('setBtn').addEventListener('click', () => Settings.open());
$('status').addEventListener('click', () => { $('status').hidden = true; });
$('chip').addEventListener('click', () => App.showTab('progress'));
$('prevBtn').addEventListener('click', () => App.move(-1));
$('nextBtn').addEventListener('click', () => App.move(1));
$('restartBtn').addEventListener('click', () => App.restart());
$('pauseBtn').addEventListener('click', () => App.pause());
for (const b of document.querySelectorAll('[data-size]')) b.addEventListener('click', () => { settings.fontSize = clamp(settings.fontSize + +b.dataset.size, ...RANGES.fontSize); Settings.changed(); MODES[App.mode].refresh(); });
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d && d.id !== 'lookDlg') d.close(); });
  const x = d.querySelector('.close'); if (x) x.addEventListener('click', () => d.close());
}
$('lookDlg').addEventListener('cancel', e => e.preventDefault());
/* After a tap the keys belong to the text again, not to the button that was tapped */
let byPointer = true;
document.addEventListener('pointerdown', () => { byPointer = true; }, true);
document.addEventListener('keydown', e => { if (e.key === 'Tab') byPointer = false; }, true);
document.addEventListener('click', e => { const b = e.detail > 0 && e.target.closest && e.target.closest('button'); if (b && !b.closest('dialog, form')) b.blur(); });
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => { if (byPointer && document.activeElement && document.activeElement.closest('header, .docbar, .controls')) document.activeElement.blur(); });

document.addEventListener('keydown', e => {
  if (!App.ready || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    if (WordPop.visible) WordPop.hide(); else if (App.tab === 'practice') App.pause();
    return;
  }
  const t = e.target;
  if (t.closest && t.closest('input, select, textarea, #wordPop')) return;
  const onButton = t.closest && t.closest('button, summary') && (e.key === 'Enter' || e.key === ' ');
  if (App.tab === 'vocab') { if (!onButton && Vocab.key(e)) e.preventDefault(); return; }
  if (App.tab !== 'practice' || onButton) return;
  if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); App.restart(); return; }
  if (!$('cardWrap').hidden) {
    if (e.key === 'Enter') { e.preventDefault(); const b = $('cardIn').querySelector('.primary'); if (b) b.click(); }
    return;
  }
  if (MODES[App.mode].key(e)) e.preventDefault();
});
setInterval(() => {
  const run = App.run;
  if (!run || App.tab !== 'practice') return;
  if (run.idle) run.stop();
  if (run.c.running || $('clock').classList.contains('off') === false) App.paintClock();
}, 1000);

/* ---------- start ---------- */
function chooseLook() {
  return new Promise(done => {
    for (const b of $('lookDlg').querySelectorAll('[data-look]')) b.addEventListener('click', () => { Look.set('look', b.dataset.look); $('lookDlg').close(); }, { once: true });
    $('lookDlg').addEventListener('close', done, { once: true });
    $('lookDlg').showModal();
  });
}
(async () => {
  Look.init();
  await Store.load();
  settings = data.settings;
  buildLetters(settings.script);
  Settings.changed();
  if (!data.texts.length) Texts.add(EXAMPLE_TEXT, 'example');
  App.mode = MODES[data.ui.mode] ? data.ui.mode : 'read';
  if (!SKILLS[data.ui.skill]) data.ui.skill = 'type';
  App.text = Texts.find(data.ui.textId) || data.texts[0];
  data.ui.textId = App.text.id;
  App.ready = true;
  Progress.check(); showChip();
  showModeView(); App.showTab('practice');
  MODES[App.mode].open(App.text);
  App.showPosition(); App.paintClock();
  if (hasSpeech) { Voices.hebrew(); try { speechSynthesis.addEventListener('voiceschanged', () => { Voices.hebrew(); if ($('setDlg').open) Settings.render(); }); } catch (_) { /* ignore */ } }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!Look.get('look')) { await chooseLook(); await copyIn(false); }
  if ('serviceWorker' in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('No offline copy', e));
})();
