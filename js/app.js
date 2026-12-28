'use strict';
/* The shell: tabs, the three modes, choosing a text, pause and finished cards, settings, look, start. */
const MODES = { read: ReadMode, type: TypeMode, write: WriteMode };
const App = {
  mode: 'read', tab: 'practice', text: null, ready: false, paused: false, busy: false, turn: 0,
  get eink() { return document.documentElement.dataset.look === 'eink'; },
  get practising() { return this.ready && this.tab === 'practice' && !document.querySelector('dialog[open]') && !document.hidden && !this.paused && !this.busy; },
  get run() { return this.ready && !this.busy ? MODES[this.mode].run : null; },
  get skill() { return this.mode === 'type' ? 'type' : this.mode === 'write' ? 'cursive' : data.ui.skill; },

  /* ---------- tabs and modes ---------- */
  showTab(tab) {
    if (tab !== this.tab) { this.pauseClock(); WordPop.hide(); Speech.stopAll(); Model.stop(); Help.stop(); }
    this.tab = tab; this.classes();
    for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== 'tab-' + tab;
    if (tab === 'practice') { if (this.ready) { Vocab.mark(); this.showPosition(); this.paintClock(); } }
    else if (tab === 'vocab') Vocab.render();
    else if (tab === 'stats') Progress.renderStats();
    else Progress.render();
  },
  /* What is hidden: by choice, or to give the writing pad more room */
  classes() {
    const c = document.body.classList;
    c.toggle('no-timer', !settings.showTimer); c.toggle('no-stats', !settings.showStats); c.toggle('no-progress', !settings.showProgress);
    c.toggle('zoomed', settings.zoom && this.mode === 'write' && this.tab === 'practice');
    if (this.mode !== 'read' || this.tab !== 'practice') c.remove('slim');
    if ((this.tab === 'stats' && !settings.showStats) || (this.tab === 'progress' && !settings.showProgress)) this.showTab('practice');
  },
  setMode(mode, from, sec) {
    WordPop.hide(); closeCards();
    MODES[this.mode].leave();                       // before App.mode changes: reading saves its place only while it is the mode
    this.mode = mode; data.ui.mode = mode; Store.save('ui');
    if (mode === 'type') data.ui.skill = 'type'; else if (mode === 'write') data.ui.skill = 'cursive';
    showModeView();
    if (this.tab !== 'practice') this.showTab('practice');
    return this.enter(from, sec);
  },
  openText(entry, from, sec) {
    MODES[this.mode].leave(); closeCards();
    this.text = entry; data.ui.textId = entry.id; Store.save('ui');
    Texts.touch(entry);
    if (this.tab !== 'practice') this.showTab('practice');
    showModeView();
    return this.enter(from, sec);
  },
  /* Opens the text in the mode. Type and Write need the text of a book's section first; d: the direction for sections without Hebrew */
  async enter(from, sec, d = 1) {
    const my = ++this.turn, x = this.text, mode = this.mode;
    this.busy = false; this.classes();
    if (x.away && !Texts.isBook(x)) {                 // on another synced device
      this.busy = true; Loading.show('Getting it from your other device…'); this.showPosition();
      let err = null; try { await Sync.fetchDoc(x); } catch (e) { err = e; }
      if (my !== this.turn) return;
      this.busy = false; Loading.hide();
      if (x.away) { this.failed(err ? messageOf(err, 'This text could not be fetched') : 'This text is only on your other device. Open the app there once, so that it is sent.', () => this.openText(x)); return; }
    }
    if (mode === 'read' || !Texts.isBook(x)) { const p = MODES[mode].open(x, from, sec); this.showPosition(); this.paintClock(); return p; }
    this.busy = true; this.showPosition();
    const own = x.sec && x.sec[mode], want = sec != null ? sec : own != null ? own : (x.sec && x.sec.read) || 0;
    try {
      let i = await Docs.loadBody(x, want, d);
      if (my !== this.turn) return;
      if (i < 0) { hint(d < 0 ? 'There is no Hebrew text before this section.' : 'There is no Hebrew text after this section.'); i = await Docs.loadBody(x, want - d, -d); if (my !== this.turn) return; }
      if (i < 0) throw new Error('No Hebrew text was found in this book.');
      if (from == null && own !== i) from = 0;
      this.busy = false;
      MODES[mode].open(x, from);
    } catch (e) { if (my !== this.turn) return; console.warn(e); this.failed(messageOf(e, 'This text could not be opened'), () => this.openText(x), e.noFile); } finally { if (my === this.turn) Loading.hide(); }
    this.showPosition(); this.paintClock();
  },
  /* A text could not be opened: say why on the page. noFile: the file is not in this browser */
  failed(msg, again, noFile) {
    Loading.hide();
    card([mk('h2', null, 'This did not work'), mk('p', null, msg), h('div', { className: 'row center wrap' }, noFile ? button('Open the file…', () => $('docIn').click(), 'primary') : again && button('Try again', () => { closeCards(); again(); }, 'primary'), button('Choose a text', openTexts))]);
  },
  size(d) { settings.fontSize = clamp(settings.fontSize + d, ...RANGES.fontSize); Settings.changed(); MODES[this.mode].refresh(); },
  /* A text that makes sense, written by Gemini with words from the vocabulary; ids: with these words */
  suggest(ids) { Gemini.suggest(ids); },
  singleWords() {
    const s = suggestText(this.skill);
    this.openText(Texts.add(s.text, 'suggest'), 0);
    hint(s.vocab ? `A list with ${plural(s.vocab, 'word')} from your vocabulary.` : 'A list of words. Words from your vocabulary are used here as soon as you add some.');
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
    run.pause(); this.paused = true; Speech.stopAll(); Model.stop(); Help.stop(); WordPop.hide();
    card([mk('h2', null, 'Paused'), h('div', { className: 'row center' }, button('Continue', () => this.resume(), 'primary'), button('Start again', () => this.restart()))]);
    this.paintClock();
  },
  resume() { this.paused = false; closeCards(); if (this.run) this.run.start(); this.paintClock(); },
  restart() { closeCards(); MODES[this.mode].restart(); this.showPosition(); this.paintClock(); },
  move(d) {
    if (this.busy) return;
    closeCards();
    const p = MODES[this.mode].position(), s = this.mode === 'read' ? null : Docs.bodySec(this.text);
    if (s != null && !(d > 0 ? p.next : p.prev)) {                       // on to the next section of the book
      const to = s + d; if (to < 0 || to >= this.text.n) return;
      MODES[this.mode].leave(); this.enter(d > 0 ? 0 : 1e9, to, d); return;
    }
    MODES[this.mode].move(d); this.showPosition(); this.paintClock();
  },

  showPosition() {
    if (!this.text) return;
    const s = this.mode === 'read' || this.busy ? null : Docs.bodySec(this.text), p = this.busy ? { text: '' } : { ...MODES[this.mode].position() };
    if (s != null) { p.prev = p.prev || s > 0; p.next = p.next || s < this.text.n - 1; p.text = `${s + 1} / ${this.text.n} · ${p.text}`; p.title = `${this.text.kind === 'pdf' ? 'Page' : 'Section'} ${s + 1} of ${this.text.n}`; }
    $('docTitle').textContent = Texts.titleOf(this.text);
    $('posText').textContent = p.text; $('posText').title = p.title || ''; $('posText').disabled = !p.toc; $('prevBtn').disabled = !p.prev; $('nextBtn').disabled = !p.next;
    $('readLine').style.width = 100 * (p.frac || 0) + '%';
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
    const s = Docs.bodySec(this.text), p = run.p, known = Vocab.practised(run.skill, clean), part = parts[k];
    const inPart = k < parts.length - 1, more = inPart || (s != null && s < this.text.n - 1);
    const msgs = [...Progress.feedback(run.skill, p), ...this.progressed()];
    if (known) msgs.push(`${plural(known, 'word')} from your vocabulary without a mistake.`);
    card([
      mk('h2', null, inPart ? `Part ${k + 1} of ${parts.length} finished` : more ? `${this.text.kind === 'pdf' ? 'Page' : 'Section'} finished` : parts.length > 1 ? 'Text finished' : 'Finished'),
      h('div', { className: 'row center stats' }, [...this.letterStats(run), [fmtTime(run.ms), 'time']].map(([v, l]) => h('span', { className: 'stat' }, mk('b', null, v), ' ', mk('span', 'muted', l)))),
      h('ul', { className: 'msgs' }, msgs.map(t => mk('li', null, t))),
      h('div', { className: 'row center wrap' },
        more ? button('Next part', () => this.move(1), 'primary') : button('New suggested text', () => this.suggest(), 'primary'),
        ...[['read', 'Read this part'], ['type', 'Type this part'], ['write', 'Write this part']].filter(([m]) => m !== mode).map(([m, t]) => button(t, () => this.setMode(m, part.from, s))),
        button('Again', () => this.restart()),
        !more && button('Choose a text', openTexts))
    ], true);
  }
};

/* ---------- cards over the practice area ---------- */
/* light: a message that a click outside it (or Escape) closes. Not at once, because the tap that finished the part may still be going on */
let cardLight = 0;
function card(kids, light) { $('cardIn').replaceChildren(...kids.filter(Boolean)); $('cardWrap').hidden = false; cardLight = light ? performance.now() : 0; }
const cardCanClose = () => !$('cardWrap').hidden && cardLight > 0 && performance.now() - cardLight > 400;
document.addEventListener('click', e => { if (cardCanClose() && !(e.target.closest && e.target.closest('#cardIn, button, select, input, a, dialog'))) closeCards(); });
function closeCards() { App.paused = false; $('cardWrap').hidden = true; }
function showModeView() {
  for (const m of Object.keys(MODES)) $(m + 'View').hidden = m !== App.mode;
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === App.mode);
  for (const e of document.querySelectorAll('[data-for]')) e.hidden = !e.dataset.for.split(' ').includes(App.mode);
}
function showChip(F = Progress.facts()) {
  const G = F.goal;
  $('chip').replaceChildren(icon('flame'), String(F.st.cur), mk('span', 'sep', '·'), `${G.have}/${G.target} ${G.unit}`);
  $('chip').title = `Streak: ${plural(F.st.cur, 'day')}. Today: ${G.have} of ${G.target} ${G.long}.`;
  $('chip').ariaLabel = $('chip').title;
}

/* ---------- choosing a text ---------- */
function openDialog(d) { App.pauseClock(); WordPop.hide(); Speech.stopAll(); d.showModal(); }
function openTexts() {
  $('pasteIn').value = $('urlIn').value = ''; rich = null; hint2('pasteMsg', ''); hint2('urlMsg', '');
  openDialog($('textDlg')); drawTexts();
}
const kindOf = x => ({ epub: 'EPUB book', pdf: 'PDF' }[x.kind] || Texts.SOURCES[x.src] || 'Own text');
function placeOf(x) {
  if (Texts.isBook(x)) return `${x.kind === 'pdf' ? 'page' : 'section'} ${((x.sec && x.sec.read) || 0) + 1} of ${x.n}`;
  return x.front ? 'headlines' : !x.text ? '' : plural(countWords(x.text), 'word');
}
/* The English below the titles comes one after the other, and stops when the list is closed or drawn again, or when nothing answers */
let titleRun = 0;
async function translateTitles(rows) {
  const my = ++titleRun; let failed = 0;
  for (const [x, el] of rows) {
    const e = failed < 2 ? await Translate.title(x) : null;
    if (my !== titleRun || !$('textDlg').open) return;
    if (e) { el.textContent = el.title = e; failed = 0; } else { el.hidden = true; failed++; }
  }
}
function drawTexts() {
  const rows = [];
  $('textList').replaceChildren(...data.texts.map(x => {
    const did = Object.entries({ read: 'read', type: 'typed', write: 'written' }).filter(([m]) => x.did && x.did[m]).map(e => e[1]), t = Texts.titleOf(x).replace(/^Words: /, ''), en = HEB_RE.test(t) && mk('span', 'text-en', '');
    if (en) rows.push([x, en]);
    return h('li', {}, h('button', { type: 'button', className: 'text-open' + (x === App.text ? ' cur' : ''), onclick: () => { $('textDlg').close(); App.openText(x); } },
      h('span', { className: 'text-line', dir: 'auto' }, t), en, mk('span', 'muted', [kindOf(x), placeOf(x), relDay(x.t), did.join(', '), x.away && 'on your other device'].filter(Boolean).join(' · '))),
      x !== App.text && h('button', { type: 'button', className: 'icon-btn', title: 'Remove from the list', ariaLabel: 'Remove from the list', onclick: () => { Texts.remove(x.id); drawTexts(); } }, icon('x')));
  }));
  translateTitles(rows);
}
function openPasted() {
  const raw = $('pasteIn').value;
  if (!HEB_RE.test(raw)) { hint2('pasteMsg', 'Paste or type a text with Hebrew letters first.'); $('pasteIn').focus(); return; }
  const x = (rich && rich.value === raw && Docs.openHtml(rich.html)) || Texts.add(raw, 'own');
  $('textDlg').close(); App.openText(x, 0);
}
/* Pasted text keeps its headings, lists and bold words, as long as it is not changed in the field */
let rich = null;
const hasFormat = html => /<(h[1-6]|li|b|strong|i|em|u|table|blockquote|img)[\s>]/i.test(html);
$('pasteIn').addEventListener('paste', e => {
  const html = e.clipboardData && e.clipboardData.getData('text/html'), t = $('pasteIn'), alone = !t.value.trim() || (t.selectionStart === 0 && t.selectionEnd === t.value.length);
  rich = null;
  if (html && alone && hasFormat(html)) setTimeout(() => { rich = { html, value: t.value }; }, 0);
});
/* Ctrl+V on the page opens the text at once */
document.addEventListener('paste', e => {
  if (!App.ready || App.tab !== 'practice' || document.querySelector('dialog[open]') || (e.target.closest && e.target.closest('input, textarea'))) return;
  const c = e.clipboardData, f = c && c.files && c.files[0], html = c ? c.getData('text/html') : '', text = c ? c.getData('text/plain') : '';
  if (f && /\.(epub|pdf)$/i.test(f.name)) { e.preventDefault(); Docs.openFile(f); return; }
  if (/^https?:\/\/\S+$/.test(text.trim())) { e.preventDefault(); Docs.openUrl(text.trim()); return; }
  if (!HEB_RE.test(text)) { hint('The clipboard has no Hebrew text.', true); return; }
  e.preventDefault();
  App.openText((html && hasFormat(html) && Docs.openHtml(html)) || Texts.add(text, 'own'), 0);
});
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
  const changed = () => { saveSettings(); document.documentElement.style.setProperty('--fs', settings.fontSize + 'px'); App.classes(); };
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
  /* How many sounds are stored, and a button to delete them */
  function soundsRow() {
    const n = mk('span', 'muted', '…'), del = button('Delete', async () => { await Sounds.clear(); count(); }, 'small'), count = () => Sounds.count().then(c => { n.textContent = String(c); del.disabled = !c; });
    count(); return row('Stored Gemini sounds', h('span', { className: 'row' }, n, del));
  }
  function render() {
    const open = new Set([...$('setBody').querySelectorAll('details[open]>summary')].map(s => s.textContent)), voices = Voices.hebrew();
    $('setBody').replaceChildren(
      h('div', { className: 'row' }, button('Setup guide', () => Guide.open('start'))),
      group('Look', row('Look', sel(Look.now.look || 'paper', [['paper', 'Paper (colour)'], ['eink', 'E-ink (black and white)']], v => Look.set('look', v))),
        row('Light or dark', sel(Look.now.theme || '', [['', 'As the device'], ['light', 'Light'], ['dark', 'Dark']], v => Look.set('theme', v))), range('fontSize', 'Text size', ' px'),
        so && so.lock && row('Screen direction', sel(Look.get('turn'), [['', 'As the device'], ['portrait', 'Upright'], ['landscape', 'Sideways']], v => { Look.set('turn', v); turnScreen(); }), 'Works while the app is installed or in full screen.'),
        check('showTimer', 'Show the clock'), check('showStats', 'Show accuracy, speed and the page Statistics'), check('showProgress', 'Show streak, goal and the page Progress')),
      group('Words and speech', check('showMeaning', 'Show the meaning of a finished word', 'Type and Write'), check('onlineTranslate', 'Translate online', 'For words, the sentences they stand in, and the titles in the list of last texts. They are sent to Google or MyMemory.'),
        row('Voice', voices.length ? sel(settings.voiceURI, [['', 'Automatic'], ...voices.map(v => [v.voiceURI, v.name])], v => { settings.voiceURI = v; changed(); Speech.say('שלום'); }) : mk('span', 'muted', 'No Hebrew voice on this device'), voices.length ? '' : 'Install Hebrew in the text-to-speech settings of the device.'),
        check('voiceVowels', 'Find the vowels for the voice', 'The sentences of your texts and the words of your vocabulary are sent to Dicta, a free Israeli service. The text on the screen stays the same.'),
        check('geminiVoice', 'Read with a Gemini voice', 'Needs your free key. Words of your vocabulary come first, then other words and sentences you play. They are sent to Google. A few new sounds are made each day and stored on this device; the voice of the device reads the rest.'),
        soundsRow(),
        range('rate', 'Speech speed', '×', 0.1), row('Test', button('Listen', () => Speech.say('שלום, מה שלומך היום?'), 'small')), check('sayWord', 'Say each finished word', 'Type and Write'), check('sayFirst', 'Say each word before you type or write it')),
      group('Reading', check('hover', 'Show the meaning while pointing at a word', 'With a mouse')),
      group('Texts by Gemini', mk('p', 'muted', 'Suggested texts use words from your vocabulary, the ones to review first.'), range('genWords', 'Length', ' words', 10), choice('genLevel', 'Difficulty', [['child', 'Child'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]), check('genNikud', 'Vowel marks'),
        row('Your free key', button(Gemini.ready ? 'Saved. Change or remove it…' : 'Not set up. Enter it…', () => Gemini.open(), 'small')), row('How to get a key', button('Guide', () => Guide.open('gemini'), 'small'))),
      group('Practice', choice('goalType', 'Daily goal in', [['minutes', 'Minutes'], ['texts', 'Finished parts and texts']]), settings.goalType === 'texts' ? range('goalTexts', 'Daily goal', '') : range('goalMinutes', 'Daily goal', ' min', 5), range('suggestWords', 'Length of a list of single words', ' words'), check('highlightNext', 'Mark the next letter'), check('beepWrong', 'Sound for a wrong letter')),
      group('Typing', range('typePart', 'Longest part', ' words', 5), choice('inputMode', 'Keyboard', [['map', 'Hebrew places, works with any keyboard'], ['phonetic', 'By sound: a = א, b = ב, Shift for final letters'], ['os', 'My keyboard is set to Hebrew']]), choice('keyLabels', 'Your keyboard', [['hebrew', 'Hebrew letters only'], ['de', 'German (QWERTZ), show both'], ['us', 'English (QWERTY), show both']]), check('showKeyboard', 'Show the keyboard'), check('highlightKey', 'Mark the next key'),
        check('showHands', 'Show the hands on the keyboard'), check('animateHands', 'Move the hands', 'Never in the E-ink look'), check('spellLetters', 'Say each letter'),
        check('autoSelect', 'Type over a wrong letter', 'Off: remove it with Backspace first.'), check('showErrors', 'Mark wrong letters'), choice('meaningPlace', 'Show the meaning', [['line', 'Below the text'], ['word', 'Above the word, for 3 seconds']])),
      group('Writing', choice('writeUnit', 'Write', [['letter', 'Letter by letter'], ['word', 'Word by word'], ['text', 'The whole text, on pages']]), range('writePart', 'Longest part', ' words', 1, 'Letter by letter and word by word'), check('sayLetter', 'Say each letter'), check('showModel', 'Show how to write it, letter by letter'), check('showModelMulti', 'Show how to write it, word or text'),
        range('writeText', 'Size of the text to copy', ' px', 4), range('writeSize', 'Size of the writing', '%', 10), choice('writeMeaning', 'Show the meaning', [['reach', 'When a word begins'], ['done', 'When a word is finished']]), check('showOutline', 'Show the outline on the pad'),
        choice('animMode', 'Stroke order', [['steps', 'In steps'], ['smooth', 'Smooth'], ['off', 'Still picture']]), choice('animSpeed', 'Its speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]), check('autoPlay', 'Play it by itself'),
        choice('autoCheck', 'Check after', [['off', 'Only with the button'], ...['0.5', '1', '1.5', '2', '3'].map(v => [v, v + ' s'])]), choice('strictness', 'Check', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['strict', 'Strict']]),
        choice('inkWidth', 'Pen width', [['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']]), choice('padSide', 'Writing pad', [['right', 'On the right'], ['left', 'On the left']]), check('penOnly', 'Ignore fingers when a pen is used'), check('usePressure', 'Use pen pressure')),
      group('Vocabulary', range('newPerDay', 'New words a day', '', 5), choice('roundSize', 'Words in one round', [['10', '10'], ['20', '20'], ['30', '30'], ['50', '50'], ['all', 'No limit']]), range('cardGoal', 'Daily goal, in answers', '', 10), choice('cardSide', 'Flashcards and multiple choice ask', [['mix', 'Both ways'], ['he', 'Hebrew first'], ['en', 'Meaning first']]),
        choice('learned', 'When a word is learned', [['ask', 'Ask whether to archive it'], ['auto', 'Archive it'], ['keep', 'Keep reviewing it']]), check('cardSay', 'Read words aloud by themselves'), check('showVowels', 'Show vowel marks when a word has them'),
        ...EXERCISES.map(m => row(Vocab.EXERCISE[m][0], h('input', { type: 'checkbox', checked: settings.mix.split(',').includes(m), onchange: e => { const on = new Set(settings.mix.split(',').filter(Boolean)); if (e.target.checked) on.add(m); else on.delete(m); settings.mix = EXERCISES.filter(k => on.has(k)).join(','); changed(); } }), 'In the smart mix'))),
      group('Sync between devices (optional)', Sync.panel()),
      group('Data', h('div', { className: 'row wrap' }, button('Copy from the older apps…', () => copyIn(true)), button('Save a backup', () => Backup.save()), button('Restore a backup…', () => $('fileIn').click()), button('Delete everything…', wipe)),
        mk('p', 'muted', Sync.on ? 'Your data is stored in this browser and in your own Google Sheet.' : 'Your data is stored in this browser only. A backup moves it to another device.'),
        check('remember', 'Remember the settings', 'Off: every start uses the standard settings.'),
        h('div', { className: 'row wrap' }, button('Standard settings', () => reset('settings')), button('Delete the letter statistics…', () => reset('letters')), button('Delete ratings and records…', () => reset('progress')))),
      group('About', mk('p', null, `Hebrew Trainer ${APP_VERSION}, a prototype that joins the Hebrew Reader, Typing Trainer and Writing Trainer.`),
        mk('p', 'whats-new', `New in this version: ${CHANGES[0].short}`),
        group('Change Log', ...CHANGES.slice(0, 10).map(c => h('section', { className: 'change' }, mk('h3', null, c.v), h('ul', {}, c.all.map(t => mk('li', null, t)))))),
        mk('p', 'muted', 'Cursive letter shapes: based on the font Ktav Yad CLM by Maxim Iorsh, Culmus project (GNU GPL 2); stroke order after the chart of Behrman House. Letter check: based on the $P point-cloud recognizer by Vatavu, Anthony and Wobbrock. Vowel marks for the voice: Nakdan by Dicta.')));
    for (const d of $('setBody').querySelectorAll('details')) d.open = open.has(d.firstChild.textContent);
    if (!open.size) $('setBody').querySelector('details').open = true;
  }
  $('setBody').addEventListener('change', e => { if (/^(minutes|texts)$/.test(e.target.value)) render(); });
  $('setDlg').addEventListener('close', () => { if (!App.busy) MODES[App.mode].refresh(); App.showPosition(); showChip(); if (App.tab !== 'practice') App.showTab(App.tab); });
  return { open() { render(); openDialog($('setDlg')); }, render, changed };
})();

/* Standard settings, or the statistics of one skill from the start */
async function reset(what) {
  if (what === 'settings') { if (await ask('Use the standard settings?', ['Your texts, words and statistics stay.'], 'Use them')) { Object.assign(settings, DEFAULTS); Settings.changed(); Settings.render(); if (App.mode === 'write') MODES.write.refresh(); hint('The standard settings are back.'); } return; }
  const skill = data.ui.skill, pick = h('select', { ariaLabel: 'Skill' }, shownSkills().map(s => h('option', { value: s, selected: s === skill }, SKILLS[s].name)));
  const text = what === 'letters' ? 'The wrong letters of all sessions are deleted, so the weak letters start again.' : 'All sessions, records and badges of this skill are deleted, and their time in the daily goal.';
  if (!await ask(what === 'letters' ? 'Delete the letter statistics?' : 'Delete ratings and records?', [h('label', { className: 'set' }, h('span', {}, 'For'), pick), text + ' This cannot be undone.'], 'Delete')) return;
  resetSkill(pick.value, what);
  if (App.run && App.run.skill === pick.value) App.restart();
  showChip(); if (App.tab !== 'practice') App.showTab(App.tab);
  hint('Deleted.');
}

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
  const f = await OldApps.read(), rows = OldApps.preview(f), fresh = rows.some(r => r[2]), n = Object.keys(f.settings).length, set = h('input', { type: 'checkbox' });
  const ok = await ask('Copy from the older apps', [
    rows.length ? h('table', { className: 'tbl' }, h('tr', {}, ['Found', 'In total', 'New here'].map(x => mk('th', null, x))), rows.map(r => h('tr', {}, r.map(v => mk('td', null, String(v)))))) : 'The older apps have no data to copy.',
    f.away && `${plural(f.away, 'text')} of the Hebrew Reader cannot be copied, because the content is on another device.`,
    n && h('label', { className: 'tick' }, set, `Take over my settings as well (${n} differ)`),
    fresh ? 'The older apps keep their data and work as before.' : rows.length ? 'Everything is here already. Copying again only refreshes it.' : ''].filter(Boolean), rows.length || n ? 'Copy' : '', rows.length ? 'Not now' : 'Close');
  if (!ok) return;
  await OldApps.apply(f, set.checked); await Store.flush();
  if (set.checked) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); Settings.changed(); MODES[App.mode].refresh(); }
  Vocab.mark(); Vocab.badge(); Progress.check(); showChip();
  if (App.tab !== 'practice') App.showTab(App.tab);
  hint('Copied. The older apps were not changed.');
}
async function wipe() {
  if (!await ask('Delete everything?', ['All texts, words, statistics and settings of this app in this browser are deleted. This cannot be undone. The older apps are not affected.' + (Sync.on ? ' This device is disconnected from sync first. The sheet and your other devices keep everything.' : '')], 'Delete everything')) return;
  await Promise.all(['vowels', 'sounds'].map(VoiceStore.clear));
  Store.replace(blank());
}
$('fileIn').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const d = Backup.read(await file.text());
  if (!d) { ask('Not a backup', ['This file is not a backup of Hebrew Trainer. Nothing was changed.'], '', 'Close'); return; }
  const n = Object.keys(SKILLS).reduce((a, s) => a + d['skill:' + s].progress.length, 0);
  if (await ask('Restore this backup?', [`It has ${plural(d.texts.length, 'text')}, ${plural(d.vocab.length, 'word')} and ${plural(n, 'letter session')}. It replaces everything that is in this app now.` + (Sync.on ? ' This device is disconnected from sync. When you connect it again, later changes in the sheet count.' : '')], 'Restore')) Store.replace(d);
});

/* ---------- landscape and full screen ---------- */
const so = screen.orientation;
/* The chosen direction holds in full screen and in the installed app; elsewhere browsers do not allow it */
function turnScreen() { if (!so || !so.lock) return; const t = Look.get('turn'); try { if (t) so.lock(t).catch(() => {}); else so.unlock(); } catch (_) { /* not possible here */ } }
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) turnScreen(); });
(() => {
  const btn = $('rotateBtn'), full = $('fullBtn'), root = document.documentElement;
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
$('clearBtn').addEventListener('click', () => { $('pasteIn').value = ''; rich = null; hint2('pasteMsg', ''); $('pasteIn').focus(); });
$('openBtn').addEventListener('click', () => $('docIn').click());
$('docIn').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) { $('textDlg').close(); closeCards(); Docs.openFile(f); } });
$('genBtn').addEventListener('click', () => { $('textDlg').close(); Gemini.open(); });
$('urlForm').addEventListener('submit', e => { e.preventDefault(); const u = Docs.address($('urlIn').value); if (!u) { hint2('urlMsg', 'This is not a web address.'); return; } $('textDlg').close(); closeCards(); Docs.openUrl(u); });
$('posText').addEventListener('click', () => { if (App.mode === 'read') ReadMode.openToc(); });
for (const id of ['dragenter', 'dragover']) addEventListener(id, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('dropHere').hidden = false; } });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('dropHere').hidden = true; });
addEventListener('drop', e => {
  const f = e.dataTransfer && e.dataTransfer.files[0]; $('dropHere').hidden = true; if (!f) return;
  e.preventDefault();
  if (!/\.(epub|pdf)$/i.test(f.name)) { hint('Only EPUB and PDF files can be opened.', true); return; }
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  Docs.openFile(f);
});
$('clipBtn').addEventListener('click', async () => { try { $('pasteIn').value = await navigator.clipboard.readText(); rich = null; hint2('pasteMsg', ''); } catch (_) { hint2('pasteMsg', 'The browser did not allow it. Paste into the field instead.'); } });
$('suggestBtn').addEventListener('click', () => { $('textDlg').close(); App.suggest(); });
$('singleBtn').addEventListener('click', () => { $('textDlg').close(); App.singleWords(); });
$('alphaBtn').addEventListener('click', () => { $('textDlg').close(); App.openText(Texts.add(ALPHABET_TEXT, 'alpha'), 0); });
$('themeBtn').addEventListener('click', () => Look.set('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
$('setBtn').addEventListener('click', () => Settings.open());
$('status').addEventListener('click', () => { $('status').hidden = true; });
$('chip').addEventListener('click', () => App.showTab('progress'));
$('prevBtn').addEventListener('click', () => App.move(-1));
$('nextBtn').addEventListener('click', () => App.move(1));
$('restartBtn').addEventListener('click', () => App.restart());
$('pauseBtn').addEventListener('click', () => App.pause());
for (const b of document.querySelectorAll('[data-size]')) b.addEventListener('click', () => App.size(+b.dataset.size));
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
    if (WordPop.visible) WordPop.hide(); else if (App.tab === 'practice' && cardLight && !$('cardWrap').hidden) closeCards(); else if (App.tab === 'practice') App.pause(); else if (App.tab === 'vocab') Vocab.back();
    return;
  }
  const t = e.target;
  if (t.closest && t.closest('input, select, textarea, #wordPop')) return;
  const onButton = t.closest && t.closest('button, summary') && (e.key === 'Enter' || e.key === ' ');
  if (App.tab === 'vocab') { if (!onButton && Vocab.key(e)) e.preventDefault(); return; }
  if (App.tab !== 'practice' || onButton || App.busy) return;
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

window.addEventListener('pagehide', () => { Trainer.commit(); Store.flush(); });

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
  buildLetters('cursive');
  Settings.changed();
  if (!data.texts.length) Texts.add(EXAMPLE_TEXT, 'example');
  App.mode = MODES[data.ui.mode] ? data.ui.mode : 'read';
  if (!shownSkills().includes(data.ui.skill)) data.ui.skill = 'type';
  App.text = Texts.find(data.ui.textId) || data.texts[0];
  data.ui.textId = App.text.id;
  App.ready = true;
  Progress.check(); showChip();
  showModeView(); App.showTab('practice');
  App.enter();
  turnScreen(); Vocab.badge(); Sync.start();
  if (hasSpeech) { Voices.hebrew(); try { speechSynthesis.addEventListener('voiceschanged', () => { Voices.hebrew(); if ($('setDlg').open) Settings.render(); }); } catch (_) { /* ignore */ } }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!Look.get('look')) { await chooseLook(); await copyIn(false); }
  Guide.fromLink(); Sounds.kick();
  if ('serviceWorker' in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('No offline copy', e));
})();
