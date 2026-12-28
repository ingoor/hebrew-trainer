'use strict';
/* What the voice needs to pronounce words well. The text on the screen never changes.
   Vowels: the vowel marks of a word, found by Dicta from its sentence. Sounds: words spoken by a Gemini voice, stored on this device.
   Both live in a database of their own, because they can be made again: they are not in backups and are not synced. */
const VoiceStore = (() => {
  let opened = null;
  const open = () => opened || (opened = new Promise((ok, no) => {
    const r = indexedDB.open('hebrew-trainer-voice', 1);
    r.onupgradeneeded = () => { for (const s of ['vowels', 'sounds']) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
    r.onerror = () => no(r.error);
  }));
  const run = async (store, mode, f) => {
    const t = (await open()).transaction(store, mode), r = f(t.objectStore(store));
    return new Promise((ok, no) => { t.oncomplete = () => ok(r && r.result); t.onabort = t.onerror = () => no(t.error); });
  };
  return {
    get: (s, k) => run(s, 'readonly', o => o.get(k)).catch(() => undefined),
    keys: s => run(s, 'readonly', o => o.getAllKeys()).catch(() => []),
    all: s => run(s, 'readonly', o => o.getAll()).catch(() => []),
    put: (s, k, v) => run(s, 'readwrite', o => o.put(v, k)).then(() => true, () => false),
    del: (s, k) => run(s, 'readwrite', o => o.delete(k)).catch(() => {}),
    clear: s => run(s, 'readwrite', o => o.clear()).catch(() => {})
  };
})();

/* ---------- vowel marks from Dicta ---------- */
const Vowels = (() => {
  const URL = 'https://nakdan-2-0.loadbalancer.dicta.org.il/api', MAX = 3000, known = new Map(), pending = new Map();
  const VOWEL = /[\u05B0-\u05BB\u05C7]/, letters = s => [...plain(s)].filter(c => HEB_RE.test(c)).length;
  let pauseTill = 0, count = -1;
  /* Dicta marks prefixes with |. Voices know the common vowel signs best, so the rare qamats and the stress sign are replaced */
  const tidy = s => s.replace(/[|\u05BD]/g, '').replace(/\u05C7/g, '\u05B8');
  /* Dicta cuts a text in its own way, and may write a word with fewer letters. Its parts still hold the words as they were sent, so they
     are counted off by their letters. Returns one pointed word for every word sent, or null when they do not fit together. */
  function align(words, parts) {
    let i = 0;
    const out = words.map(w => {
      const need = letters(w); let n = 0, s = '';
      while (n < need && i < parts.length) {
        const p = parts[i++], l = letters(p.word);
        if (l) s += (p.options && typeof p.options[0] === 'string' && p.options[0]) || p.word; else if (n) s += p.word;
        n += l;
      }
      return n === need ? tidy(s.trim()) : null;
    });
    return out.includes(null) ? null : out;
  }
  /* The pointed words of a sentence, or null. The answer is kept: in memory, and on the device for use without a connection. */
  function ask(words) {
    const text = words.map(plain).join(' ');
    if (known.has(text)) return Promise.resolve(known.get(text));
    if (pending.has(text)) return pending.get(text);
    const p = (async () => {
      const had = await VoiceStore.get('vowels', text);
      if (had) { known.set(text, had.w); return had.w; }
      if (Date.now() < pauseTill || navigator.onLine === false) return null;
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        /* text/plain: with a JSON type the browser asks Dicta for permission first, and Dicta does not answer that */
        const r = await fetch(URL, { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ task: 'nakdan', genre: 'modern', data: text, addmorph: false, keepqq: false }), signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(), out = align(words, Array.isArray(j) ? j.filter(x => x && typeof x.word === 'string') : []);
        known.set(text, out);
        if (out) { await VoiceStore.put('vowels', text, { w: out, t: Date.now() }); trim(); }
        return out;
      } catch (_) { pauseTill = Date.now() + 60000; return null; }      // not reachable: no word has to wait for it in the next minute
      finally { clearTimeout(timer); }
    })().finally(() => pending.delete(text));
    pending.set(text, p);
    return p;
  }
  async function trim() {
    if (count < 0) count = (await VoiceStore.keys('vowels')).length; else count++;
    if (count > MAX) { count = 0; known.clear(); await VoiceStore.clear('vowels'); }
  }
  const put = (word, pointed) => { const w = trimWord(word), at = word.indexOf(w); return word.slice(0, at) + (pointed || w) + word.slice(at + w.length); };
  /* A word or a sentence as the voice should get it. near: { words, i }, the sentence of a single word. Words that have vowel marks keep them.
     sure: false when the marks are missing because Dicta could not be asked */
  async function find(text, near) {
    const words = text.match(/\S+/g) || [], bare = w => HEB_RE.test(w) && !VOWEL.test(w);
    if (!settings.voiceVowels || !words.some(bare)) return { text, sure: true };
    if (words.length === 1 && near && near.words && near.words[near.i].includes(words[0])) {
      const all = await ask(near.words);
      if (all) return { text: put(words[0], trimWord(all[near.i])), sure: true };
    }
    const all = await ask(words);
    return all ? { text: words.map((w, i) => (bare(w) ? put(w, trimWord(all[i])) : w)).join(' '), sure: true } : { text, sure: false };
  }
  return { find, ahead(near) { if (settings.voiceVowels && near && near.words.some(w => HEB_RE.test(w) && !VOWEL.test(w))) ask(near.words); } };
})();

/* ---------- the Gemini voice ---------- */
const Sounds = (() => {
  const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], VOICE = 'Kore', WAIT = 'hebrew-trainer.voicewait';
  const GAP = 21000, PER_DAY = 50, MAX = 1000;     // free use allows 3 requests a minute; at most 50 a day, in case the key is a paid one; 1000 sounds are about 80 MB
  const asked = [], skip = new Set(), index = new Map();     // asked: tapped words that are not in the vocabulary; index: key -> bad or not
  let busy = false, timer = 0, soon = 0, nextAt = 0, off = '', loaded = null;
  const keyOf = t => `${VOICE}|${/\s/.test(t) ? t : trimWord(t)}`;
  const on = () => settings.geminiVoice && Gemini.ready;
  const load = () => loaded || (loaded = Promise.all([VoiceStore.keys('sounds'), VoiceStore.all('sounds')]).then(([k, v]) => k.forEach((x, i) => index.set(x, !!(v[i] && v[i].bad)))));
  /* When each model may be asked again, and how many sounds were made today */
  const state = () => { let s; try { s = JSON.parse(localStorage.getItem(WAIT)); } catch (_) { /* none */ } s = s && typeof s === 'object' ? s : {}; if (s.day !== dayKey()) { s.day = dayKey(); s.n = 0; } s.till = s.till || {}; return s; };
  const keep = s => { try { localStorage.setItem(WAIT, JSON.stringify(s)); } catch (_) { /* full: only this window knows */ } };

  /* The stored sound of a text, as { url }, or null */
  async function stored(text) {
    if (!on()) return null;
    await load();
    const k = keyOf(text); if (index.get(k) !== false) return null;
    const v = await VoiceStore.get('sounds', k); if (!v || !v.wav) return null;
    return { url: URL.createObjectURL(new Blob([v.wav], { type: 'audio/wav' })) };
  }
  /* Gemini sends a WAV file; sound without a header gets one */
  function wav(b64, mime) {
    const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    if (String.fromCharCode(...raw.slice(0, 4)) === 'RIFF') return raw.buffer;
    const rate = +(/rate=(\d+)/.exec(mime || '') || [0, 24000])[1], out = new Uint8Array(44 + raw.length), d = new DataView(out.buffer), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); d.setUint32(4, 36 + raw.length, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, raw.length, true);
    out.set(raw, 44); return out.buffer;
  }
  /* “retry in 12h24m46s” -> ms */
  const retry = msg => { const m = /retry in\s+(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i.exec(msg); return m && (m[1] || m[2] || m[3]) ? ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) * 1000 + 1000 : 0; };
  /* Makes and stores one sound. Returns true when it is there. */
  async function make(text, model) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 40000), later = ms => { const s = state(); s.till[model] = Date.now() + ms; keep(s); };
    try {
      const s = state(); s.n++; keep(s);
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': Gemini.key }, signal: ctrl.signal,
        body: JSON.stringify({ model, input: [{ type: 'user_input', content: [{ type: 'text', text }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: VOICE }] } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = (j.error && j.error.message) || '';
        const c = state(); c.n = Math.max(0, c.n - 1); keep(c);
        if (r.status === 429) later(retry(msg) || (/per day/i.test(msg) ? 6 * 3600000 : 60000));
        else if (r.status === 401 || r.status === 403 || /API.?key/i.test(msg)) off = Gemini.key;
        else if (r.status === 404) later(24 * 3600000); else if (r.status >= 500) later(5 * 60000); else skip.add(keyOf(text));
        return false;
      }
      const a = (j.steps || []).filter(x => x.type === 'model_output').flatMap(x => x.content || []).filter(c => c.type === 'audio').pop();
      const w = a && a.data && wav(a.data, a.mime_type), secs = w ? (w.byteLength - 44) / 48000 : 0;
      /* Now and then a voice model adds words of its own: such a sound is far too long */
      if (!w || secs > 3 + plain(text).length * 0.25) { skip.add(keyOf(text)); return false; }
      if (!await VoiceStore.put('sounds', keyOf(text), { wav: w, t: Date.now() })) { off = Gemini.key; return false; }
      index.set(keyOf(text), false);
      return true;
    } catch (_) { later(5 * 60000); return false; }
    finally { clearTimeout(t); }
  }
  const open = t => !index.has(keyOf(t)) && !skip.has(keyOf(t));
  /* What to make next: the vocabulary first, words to review before the others; then what was tapped last */
  async function next() {
    const words = [...new Set([...Vocab.toPractise(), ...Vocab.active()])];
    for (const v of words) { const f = await Vowels.find(v.word, Vocab.near(v)); if (f.sure && open(f.text)) return f.text; }
    while (asked.length) { const t = asked.pop(); if (open(t)) return t; }
    return null;
  }
  async function fill() {
    clearTimeout(timer);
    if (busy || !App.ready || !on() || off === Gemini.key || document.hidden || navigator.onLine === false) return;
    if (Date.now() < nextAt) { timer = setTimeout(fill, nextAt - Date.now() + 100); return; }
    busy = true;
    let again = 0;
    try {
      await load();
      const s = state(), model = MODELS.find(m => !(s.till[m] > Date.now()));
      if (s.n >= PER_DAY || index.size >= MAX) return;
      if (!model) { again = Math.min(3600000, Math.min(...MODELS.map(m => s.till[m])) - Date.now() + 500); return; }
      const text = await next(); if (!text) return;
      nextAt = Date.now() + GAP; await make(text, model); again = GAP;
    } finally { busy = false; if (again) timer = setTimeout(fill, again); }
  }
  /* Called often; starts the work soon unless it is going on or waiting for its turn */
  function kick() { if (on() && !busy && !soon) soon = setTimeout(() => { soon = 0; fill(); }, 1500); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && App.ready) kick(); });
  return {
    stored, kick, get on() { return on(); },
    want(text) { if (on() && text.length <= 200 && HEB_RE.test(text)) { const i = asked.indexOf(text); if (i >= 0) asked.splice(i, 1); asked.push(text); if (asked.length > 20) asked.shift(); kick(); } },
    /* The user hears a mistake: the sound goes, and the voice of the device reads this text from now on */
    async wrong(text) { await load(); index.set(keyOf(text), true); await VoiceStore.put('sounds', keyOf(text), { bad: true, t: Date.now() }); },
    async clear() { await VoiceStore.clear('sounds'); index.clear(); skip.clear(); },
    async count() { await load(); return [...index.values()].filter(bad => !bad).length; }
  };
})();
