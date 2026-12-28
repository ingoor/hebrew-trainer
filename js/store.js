'use strict';
/* Everything the app remembers. It lives in memory in `data` and is written to the app's own IndexedDB database.
   Not localStorage: that is shared by all apps on ingoor.github.io (about 5 MB together), and the older apps do not
   notice when a save fails because it is full. Only the look and the theme are there, for the script in <head>. */
const DEFAULTS = Object.freeze({
  // everywhere
  fontSize: 28, showMeaning: true, onlineTranslate: true, beepWrong: true, highlightNext: true,
  voiceURI: '', rate: 0.9, sayWord: true, sayLetter: true,
  goalMinutes: 10, historySessions: '5', suggestWords: 20,
  // typing
  typePart: 25, inputMode: 'map', keyLabels: 'hebrew', showKeyboard: true, highlightKey: true,
  // writing
  script: 'cursive', writePart: 6, showModel: true, showOutline: true, autoCheck: '1.5', strictness: 'normal', penOnly: true, usePressure: true,
  inkWidth: 'medium', padSide: 'right', autoPlay: true, animMode: 'steps', animSpeed: 'normal',
  // vocabulary
  newPerDay: 10, cardSide: 'mix'
});
const CHOICES = {
  inputMode: ['map', 'os'], keyLabels: ['hebrew', 'de', 'us'], historySessions: ['3', '5', '10', '20', 'all'], script: ['cursive', 'print'],
  autoCheck: ['off', '0.5', '1', '1.5', '2', '3'], strictness: ['relaxed', 'normal', 'strict'], inkWidth: ['thin', 'medium', 'thick'], padSide: ['right', 'left'],
  animMode: ['steps', 'smooth', 'off'], animSpeed: ['slow', 'normal', 'fast'], cardSide: ['mix', 'he', 'en']
};
const RANGES = { fontSize: [16, 48], rate: [0.5, 1.5], goalMinutes: [5, 60], suggestWords: [5, 50], typePart: [5, 60], writePart: [1, 20], newPerDay: [0, 50] };
function cleanSettings(o) {
  const s = { ...DEFAULTS };
  if (o && typeof o === 'object') for (const k of Object.keys(DEFAULTS)) {
    if (typeof o[k] !== typeof DEFAULTS[k] || (CHOICES[k] && !CHOICES[k].includes(o[k]))) continue;
    s[k] = RANGES[k] ? clamp(o[k], ...RANGES[k]) : o[k];
  }
  return s;
}

/* The three rated skills. min: letters a session needs to count; full: letters/min that give full speed points. */
const SKILLS = {
  type: { name: 'Typing', min: 20, full: 120, verb: 'typed' },
  cursive: { name: 'Writing cursive', min: 10, full: 20, verb: 'written' },
  print: { name: 'Writing print', min: 10, full: 20, verb: 'written' }
};
const emptyAgg = () => ({ att: {}, miss: {}, count: 0 });
const emptySkill = () => ({ sessions: [], archive: emptyAgg(), progress: [], old: null });
const blank = () => ({
  settings: { ...DEFAULTS },
  ui: { mode: 'read', textId: '', skill: 'type' },
  texts: [],         // the last 20, newest first: { id, t: last used, text, src: own|suggest|alpha|example, title?, place: { read, type, write } (word numbers) }
  vocab: [],         // as in the Hebrew Reader: { id, word, k, tr, added, archived, s?, ctx?, src?, note? } plus pr: { type, cursive, print, last }
  answers: {},       // flashcard answers per day: { 'yyyy-mm-dd': { n, ok, nw } }
  oldAnswers: {},    // the same, copied from the Hebrew Reader
  time: [],          // reading and flashcards: { id, t, last, ms, kind: read|cards, w: words read, n: answers, done }
  badges: {},        // { id: when earned }
  tr: {},            // online translations: { word: { e, p, pos, alt, terms, base } }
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
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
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
  }
  function flush() {
    clearTimeout(timer); timer = 0;
    if (!db || locked || !dirty.size) return Promise.resolve();
    const keys = [...dirty]; dirty.clear();
    return new Promise(ok => {
      const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      for (const k of keys) s.put(data[k], k);
      t.oncomplete = () => { if (channel) channel.postMessage('saved'); ok(true); };
      t.onabort = t.onerror = () => { console.warn('Not saved', t.error); hint('Saving failed: the browser storage may be full.', true); ok(false); };
      if (t.commit) t.commit();
    });
  }
  function save(...keys) { for (const k of keys) dirty.add(k); if (!timer) timer = setTimeout(flush, 400); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { App.pauseClock(); flush(); } });
  window.addEventListener('pagehide', () => { App.pauseClock(); flush(); });

  /* Replaces everything (restore, delete all) and starts again. */
  async function replace(next) {
    data = next;
    Object.keys(data).forEach(k => dirty.add(k));
    await flush();
    locked = true;
    location.reload();
  }
  return { load, save, flush, replace };
})();
let settings = data.settings;
const saveSettings = () => Store.save('settings');

/* ---------- backup ---------- */
const Backup = {
  save() {
    const blob = new Blob([JSON.stringify({ app: 'hebrew-trainer', version: 1, exported: new Date().toISOString(), data })], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `hebrew-trainer-backup-${dayKey()}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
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
    for (const k of ['answers', 'oldAnswers', 'badges', 'tr']) if (obj(x[k])) d[k] = x[k];
    for (const k of Object.keys(SKILLS)) d['skill:' + k] = cleanSkill(x['skill:' + k]);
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
  return s;
}
