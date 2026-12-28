'use strict';
/* Everything the app remembers. It lives in memory in `data` and is written to the app's own IndexedDB database.
   Not localStorage: that is shared by all apps on ingoor.github.io (about 5 MB together), and the older apps do not
   notice when a save fails because it is full. Only the look and the theme are there, for the script in <head>. */
const DEFAULTS = Object.freeze({
  // everywhere
  fontSize: 28, showMeaning: true, onlineTranslate: true, beepWrong: true, highlightNext: true,
  voiceURI: '', voiceVowels: true, geminiVoice: true, rate: 0.9, sayWord: true, sayFirst: false, sayLetter: true, spellLetters: true,
  goalType: 'minutes', goalMinutes: 10, goalTexts: 3, historySessions: '5', suggestWords: 20,
  showTimer: true, showStats: true, showProgress: true, remember: true,
  // reading
  hover: true, genWords: 200, genLevel: 'beginner', genVocab: true, genNikud: true, genModel: 'gemini-helium',
  // typing
  typePart: 25, inputMode: 'map', keyLabels: 'hebrew', showKeyboard: true, highlightKey: true, showHands: true, animateHands: true,
  autoSelect: true, showErrors: true, meaningPlace: 'line',
  // writing
  writeUnit: 'letter', writePart: 6, showModel: true, showModelMulti: false, showOutline: true, autoCheck: '1.5', strictness: 'normal', penOnly: true, usePressure: true,
  inkWidth: 'medium', padSide: 'right', writeSize: 100, writeText: 36, zoom: false, autoPlay: true, animMode: 'steps', animSpeed: 'normal', writeMeaning: 'reach',
  // vocabulary
  newPerDay: 10, cardSide: 'mix', roundSize: '20', cardGoal: 30, cardSay: true, showVowels: true, learned: 'ask', mix: 'flash,choice,listen,type,write,gap'
});
/* These belong to the device (its screen, keyboard and voices) and are not synced */
const LOCAL_SETTINGS = new Set(['fontSize', 'voiceURI', 'inputMode', 'keyLabels', 'showKeyboard', 'showModel', 'showModelMulti', 'padSide', 'writeSize', 'writeText', 'zoom', 'remember']);
const CHOICES = {
  goalType: ['minutes', 'texts'], genLevel: ['child', 'beginner', 'intermediate', 'advanced'], meaningPlace: ['line', 'word'], writeUnit: ['letter', 'word', 'text'], writeMeaning: ['reach', 'done'],
  roundSize: ['10', '20', '30', '50', 'all'], learned: ['ask', 'auto', 'keep'],
  inputMode: ['map', 'os', 'phonetic'], keyLabels: ['hebrew', 'de', 'us'], historySessions: ['3', '5', '10', '20', 'all'],
  autoCheck: ['off', '0.5', '1', '1.5', '2', '3'], strictness: ['relaxed', 'normal', 'strict'], inkWidth: ['thin', 'medium', 'thick'], padSide: ['right', 'left'],
  animMode: ['steps', 'smooth', 'off'], animSpeed: ['slow', 'normal', 'fast'], cardSide: ['mix', 'he', 'en']
};
const RANGES = { fontSize: [16, 48], rate: [0.5, 1.5], goalMinutes: [5, 60], goalTexts: [1, 20], suggestWords: [3, 50], typePart: [5, 60], writePart: [1, 20], writeSize: [40, 100], writeText: [16, 72], newPerDay: [0, 50], cardGoal: [10, 200], genWords: [20, 1500] };
const EXERCISES = ['flash', 'choice', 'listen', 'type', 'write', 'gap'];
function cleanSettings(o) {
  const s = { ...DEFAULTS };
  if (o && typeof o === 'object') for (const k of Object.keys(DEFAULTS)) {
    if (typeof o[k] !== typeof DEFAULTS[k] || (CHOICES[k] && !CHOICES[k].includes(o[k]))) continue;
    s[k] = RANGES[k] ? clamp(o[k], ...RANGES[k]) || DEFAULTS[k] : o[k];
  }
  s.mix = EXERCISES.filter(m => s.mix.split(',').includes(m)).join(',');
  return s;
}

/* The three rated skills. min: letters a session needs to count; full: letters/min that give full speed points. */
const SKILLS = {
  type: { name: 'Typing', min: 20, full: 120, verb: 'typed' },
  cursive: { name: 'Writing cursive', min: 10, full: 20, verb: 'written' },
  print: { name: 'Writing print', min: 10, full: 20, verb: 'written' }
};
/* Writing is always cursive. What was recorded for print earlier is kept, and shown only where there is some */
const shownSkills = () => Object.keys(SKILLS).filter(s => s !== 'print' || skillData(s).progress.length);
const emptyAgg = () => ({ att: {}, miss: {}, count: 0 });
const emptySkill = () => ({ sessions: [], archive: emptyAgg(), progress: [], old: null, foldT: 0 });      // foldT: sessions up to then are added up in archive
const blank = () => ({
  settings: { ...DEFAULTS },
  ui: { mode: 'read', textId: '', skill: 'type' },
  texts: [],         // the last 20 and at least the last 5 books, newest first: { id, t: last used, text, src: own|suggest|alpha|example|web|gemini|book, title?, place: { read, type, write } (word numbers),
                     //   pt: { read, type, write } (when), did }. Books and pages: see js/docs.js
  vocab: [],         // as in the Hebrew Reader: { id, word, k, tr, added, archived, s?, ctx?, src?, note? } plus pr: { type, cursive, print, last }
  answers: {},       // flashcard answers per day: { 'yyyy-mm-dd': { n, ok, nw } }
  oldAnswers: {},    // the same, copied from the Hebrew Reader
  others: {},        // the same on the other synced devices: { 'yyyy-mm-dd': { device: { n, ok, nw } } }
  time: [],          // reading and flashcards: { id, t, last, ms, kind: read|cards, w: words read, n: answers, done,
                     //   g: understood 1-4 and ti: title, from the self-check after reading }
  badges: {},        // { id: when earned }
  tr: {},            // online translations: { word: { e, p, pos, alt, terms, base }, 'word@sentence number': { e } }
  gone: {},          // deleted words: { k: ms }
  goneTexts: {},     // texts that were removed from the list: { id: ms }
  wiped: {},         // when statistics were deleted: { 'type.letters': ms, 'type.progress': ms, ... }
  genTitles: [],     // titles of the last texts from Gemini, so that new ones differ
  sync: null,        // see js/sync.js; null without sync
  'skill:type': emptySkill(), 'skill:cursive': emptySkill(), 'skill:print': emptySkill()
});
let data = blank();
const skillData = skill => data['skill:' + skill];

const Store = (() => {
  const NAME = 'hebrew-trainer', dirty = new Set();
  let db = null, timer = 0, stale = false, locked = false;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(NAME) : null;
  if (channel) channel.onmessage = () => { stale = true; if (document.hasFocus()) refresh(); };
  /* Another window has saved: take over its state before going on here. */
  function refresh() { if (stale && !locked) { locked = true; location.reload(); } }
  window.addEventListener('focus', refresh);

  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 2);
    r.onupgradeneeded = () => { for (const s of ['kv', 'docs']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onblocked = () => hint('Close the other windows with this app, please. It was updated.', true);
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); stale = true; }; ok(r.result); };
    r.onerror = () => no(r.error);
  });
  async function load() {
    try {
      db = await open();
      const s = db.transaction('kv').objectStore('kv'), keys = s.getAllKeys(), vals = s.getAll();
      await new Promise((ok, no) => { s.transaction.oncomplete = ok; s.transaction.onerror = () => no(s.transaction.error); });
      keys.result.forEach((k, i) => { if (k in data) data[k] = vals.result[i]; });
    } catch (e) {
      console.warn('No storage', e); db = null;
      setTimeout(() => hint('This browser does not let the app save anything. Your results are lost when you close it.', true), 500);
    }
    data.settings = cleanSettings(data.settings);
    for (const k of Object.keys(SKILLS)) skillData(k).foldT = skillData(k).foldT || 0;
  }
  /* The content of books and pages, one entry each, read only when it is opened: { blob } a file, { title, html, front } a page */
  const docs = (mode, f) => (db ? new Promise((ok, no) => {
    const t = db.transaction('docs', mode), r = f(t.objectStore('docs'));
    t.oncomplete = () => ok(r && r.result); t.onabort = t.onerror = () => no(t.error);
  }) : Promise.reject(new Error('This browser does not let the app save anything')));
  const doc = {
    get: id => docs('readonly', s => s.get(id)).catch(() => undefined),
    put: (id, v) => docs('readwrite', s => s.put(v, id)),
    del: id => docs('readwrite', s => s.delete(id)).catch(() => {}),
    keys: () => docs('readonly', s => s.getAllKeys()).catch(() => [])
  };
  function flush() {
    clearTimeout(timer); timer = 0;
    if (!db || locked || !dirty.size) return Promise.resolve();
    const keys = [...dirty]; dirty.clear();
    return new Promise(ok => {
      const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      for (const k of keys) s.put(k === 'settings' && !settings.remember ? { remember: false } : data[k], k);
      t.oncomplete = () => { if (channel) channel.postMessage('saved'); ok(true); };
      t.onabort = t.onerror = () => { console.warn('Not saved', t.error); hint('Saving failed: the browser storage may be full.', true); ok(false); };
      if (t.commit) t.commit();
    });
  }
  function save(...keys) { for (const k of keys) dirty.add(k); if (!timer) timer = setTimeout(flush, 400); if (App.ready) Sync.note(keys); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { App.pauseClock(); flush(); } });
  window.addEventListener('pagehide', () => { App.pauseClock(); flush(); });

  /* Replaces everything (restore, delete all) and starts again. */
  async function replace(next) {
    const extra = next.docs || []; delete next.docs;
    data = next; settings = data.settings;
    const keep = new Set(data.texts.map(x => x.id));
    for (const id of await doc.keys()) if (!keep.has(id)) await doc.del(id);
    for (const [id, v] of extra) await doc.put(id, v).catch(() => {});
    Object.keys(data).forEach(k => dirty.add(k));
    await flush();
    locked = true;
    location.reload();
  }
  return { load, save, flush, replace, doc, get stale() { return stale || locked; } };
})();
let settings = data.settings;
const saveSettings = () => Store.save('settings');

/* ---------- backup ---------- */
function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const Backup = {
  /* Pages and formatted texts are in the file; EPUB and PDF files are not, they would make it far too big. The sync link never is. */
  async save() {
    const { sync, ...rest } = data, docs = {};
    for (const x of data.texts) { const d = x.kind && await Store.doc.get(x.id); if (d && typeof d.html === 'string') docs[x.id] = d; }
    download(`hebrew-trainer-backup-${dayKey()}.json`, JSON.stringify({ app: 'hebrew-trainer', version: 2, dev: Sync.dev(), exported: new Date().toISOString(), data: rest, docs }, (k, v) => (k === 'z' ? undefined : v)));
  },
  /* Returns the data of a backup file, or null when the file is something else. Everything is checked, because a file can hold anything. */
  read(text) {
    let o; try { o = JSON.parse(text); } catch (_) { return null; }
    if (!o || o.app !== 'hebrew-trainer' || !o.data || typeof o.data !== 'object') return null;
    const d = blank(), x = o.data, obj = v => !!v && typeof v === 'object' && !Array.isArray(v), list = (v, ok) => (Array.isArray(v) ? v.filter(e => obj(e) && ok(e)) : []);
    d.settings = cleanSettings(x.settings);
    d.texts = list(x.texts, Texts.valid);
    d.vocab = list(x.vocab, Vocab.valid);
    d.time = list(x.time, e => e.t > 0 && e.ms >= 0);
    for (const k of ['answers', 'oldAnswers', 'others', 'badges', 'tr', 'wiped', 'gone', 'goneTexts']) if (obj(x[k])) d[k] = x[k];
    if (Array.isArray(x.genTitles)) d.genTitles = x.genTitles.filter(t => typeof t === 'string').slice(0, 20);
    d.docs = obj(o.docs) ? Object.entries(o.docs).filter(([id, v]) => obj(v) && typeof v.html === 'string' && d.texts.some(t => t.id === id)) : [];
    for (const k of Object.keys(SKILLS)) d['skill:' + k] = cleanSkill(x['skill:' + k]);
    /* From another device: its answers per day stay its own, so that sync does not count them twice */
    const me = Sync.dev(), from = o.dev;
    if (typeof from === 'string' && /^[\w-]{1,40}$/.test(from) && from !== me) {
      const own = d.answers; d.answers = {};
      for (const [day, who] of Object.entries(d.others)) if (obj(who) && obj(who[me])) { d.answers[day] = who[me]; delete who[me]; }
      for (const [day, a] of Object.entries(own)) (d.others[day] = obj(d.others[day]) ? d.others[day] : {})[from] = a;
    }
    return d;
  }
};
const validSession = s => !!s && typeof s === 'object' && !!s.att && typeof s.att === 'object' && !!s.miss && typeof s.miss === 'object';
const validProg = p => !!p && typeof p === 'object' && typeof p.t === 'number' && typeof p.k === 'number' && typeof p.e === 'number';
function cleanSkill(o) {
  const s = emptySkill();
  if (!o || typeof o !== 'object') return s;
  if (Array.isArray(o.sessions)) s.sessions = o.sessions.filter(validSession);
  if (Array.isArray(o.progress)) s.progress = o.progress.filter(validProg);
  if (validSession(o.archive)) s.archive = o.archive;
  if (validSession(o.old)) s.old = o.old;
  if (o.foldT > 0) s.foldT = o.foldT;
  return s;
}
