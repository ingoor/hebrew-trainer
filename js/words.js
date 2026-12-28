'use strict';
/* What every word can do in every mode: be translated, be spoken, and be added to the vocabulary. */

/* ---------- translation ---------- */
const Translate = (() => {
  const MAX = 6000, WAIT = 2500, pending = new Map(), unmarked = new Set();
  let failHinted = false;
  const letters = w => [...plain(w)].filter(c => HEB_RE.test(c)).join('');
  function remember(k, v) {
    data.tr[k] = v;
    const keys = Object.keys(data.tr);
    for (let i = 0; i < keys.length - MAX; i++) delete data.tr[keys[i]];
    Store.save('tr');
  }
  async function get(url) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 6000);
    try { const r = await fetch(url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
    finally { clearTimeout(timer); }
  }
  /* Google first, MyMemory when Google does not answer. Resolves to { e, p?, ... } or null. */
  function online(text, quiet) {
    const k = text.trim();
    if (!settings.onlineTranslate || !k) return Promise.resolve(null);
    if (data.tr[k]) return Promise.resolve(data.tr[k]);
    if (pending.has(k)) return pending.get(k);
    const p = (async () => {
      let res = null, reached = false;
      try { res = parseGoogle(await get('https://translate.googleapis.com/translate_a/single?client=gtx&sl=iw&tl=en&dt=t&dt=bd&dt=rm&q=' + encodeURIComponent(k))); reached = true; } catch (_) { /* next service */ }
      if (!res) try {
        const j = await get('https://api.mymemory.translated.net/get?langpair=he|en&q=' + encodeURIComponent(k)); reached = true;
        const e = j && j.responseStatus == 200 && j.responseData && j.responseData.translatedText;
        if (e && !HEB_RE.test(e)) res = { e, src: 'MyMemory' };
      } catch (_) { /* offline */ }
      if (res) remember(k, res);
      else if (!reached && !quiet && !failHinted) { failHinted = true; hint('Online translation is not available right now. The built-in words are still translated.'); }
      pending.delete(k);
      return res;
    })();
    pending.set(k, p);
    return p;
  }
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const unescape = s => new DOMParser().parseFromString(s, 'text/html').body.textContent;
  /* What a word means in its sentence. Google gets the sentence with the word marked and returns it with the translation marked.
     near: { words, i } from placeAround. Resolves to English, or null when there is no sentence, no connection or no mark in the answer. */
  function inSentence(w, near) {
    if (!settings.onlineTranslate || !near || !near.words) return Promise.resolve(null);
    const { words, i } = near, at = words[i].indexOf(w);
    if (at < 0) return Promise.resolve(null);
    let n = i; for (const c of words.join(' ')) n = (Math.imul(n, 31) + c.codePointAt(0)) | 0;
    const k = `${w}@${(n >>> 0).toString(36)}`;                    // a short key: the sentences themselves are not kept
    if (data.tr[k] || unmarked.has(k)) return Promise.resolve(data.tr[k] ? data.tr[k].e : null);
    if (pending.has(k)) return pending.get(k);
    const q = words.map((x, j) => (j === i ? `${esc(x.slice(0, at))}<span>${esc(w)}</span>${esc(x.slice(at + w.length))}` : esc(x))).join(' ');
    const p = (async () => {
      let e = null;
      try {
        let d = await get('https://translate.googleapis.com/translate_a/t?client=gtx&sl=iw&tl=en&format=html&q=' + encodeURIComponent(q));
        while (Array.isArray(d)) d = d[0];
        const hit = /<span>(.*?)<\/span>/is.exec(d || '');
        if (hit) e = unescape(hit[1]).trim().replace(/^[\s.,;:!?"“”]+|[\s.,;:!?"“”]+$/g, '');
        if (e && !HEB_RE.test(e) && countWords(e) <= 6) remember(k, { e }); else { e = null; unmarked.add(k); }
      } catch (_) { /* the word alone is translated */ }
      pending.delete(k);
      return e;
    })();
    pending.set(k, p);
    return p;
  }
  /* One word, with its sentence when there is one. The meaning in the sentence comes first, what is known about the word alone stays as a note.
     A slow answer is not waited for; it is kept for the next time. */
  async function word(w, near) {
    const late = new Promise(done => setTimeout(done, WAIT, null));
    const [r, e] = await Promise.all([alone(w), Promise.race([inSentence(trimWord(w), near), late])]);
    if (!e) return r;
    const same = r && r.e.toLowerCase() === e.toLowerCase(), known = r && /^(My vocabulary|Built-in dictionary)$/.test(r.src);
    return { e, p: r ? r.p : '', note: !r ? '' : known && !same ? `${r.src}: ${r.e}` : r.note, save: withMore(e, r), src: 'Google Translate, in this sentence' };
  }
  /* For the vocabulary: the meaning in the sentence, then up to three others that say something new, as in "the protection (defense, security)" */
  function withMore(e, r) {
    const norm = t => t.toLowerCase().replace(/^(the|a|an|to) /, '').replace(/our/g, 'or').replace(/ce\b/g, 'se'), seen = [norm(e)], more = [];
    for (const t of (r && r.more) || []) {
      const n = norm(t);
      if (!n || more.length === 3 || seen.includes(n) || ` ${seen[0]} `.includes(` ${n} `)) continue;
      seen.push(n); more.push(t);
    }
    return more.length ? `${e} (${more.join(', ')})` : e;
  }
  /* Without a sentence: own vocabulary, built-in dictionary, online, built-in dictionary without prefixes. Resolves to { e, p, note, src, more: single meanings } or null. */
  async function alone(w) {
    const l = letters(w), own = Vocab.find(w), dict = DICT.get(l);
    if (own && own.tr) return { e: own.tr, p: dict ? dict.p : '', src: 'My vocabulary' };
    if (dict) return { e: dict.e, p: dict.p, src: 'Built-in dictionary', more: dict.e.replace(/\([^)]*\)/g, '').split(/[;,]/).map(t => t.trim()) };
    const res = await online(trimWord(w));
    if (res) {
      const fits = res.terms && dictMatches(res), note = fits && res.alt && res.alt.length ? (res.pos ? `(${res.pos}) ` : '') + res.alt.join(', ') : '';
      return { e: res.e, p: res.p ? '≈ ' + res.p : '', note, src: res.src || 'Google Translate', more: note ? res.alt : [] };
    }
    const hit = lookupWord(l);
    return hit ? { e: hit.e, p: hit.p, note: hit.pre ? [...hit.pre].map(c => `${c} ${PREFIX_MEANING[c]}`).join(' + ') + ` · word ${hit.base}` : '', src: 'Built-in dictionary' } : null;
  }
  async function sentence(text) {
    const out = [];
    for (const c of chunks(text).slice(0, 12)) { const r = await online(c); if (!r) return out.length ? out.join(' ') + ' …' : null; out.push(r.e); }
    return out.join(' ');
  }
  /* The title of a text in the list, in English, or null: single words one by one, own vocabulary and dictionary first; else as a sentence */
  async function title(x) {
    const he = Texts.titleOf(x).replace(/^Words: /, '').replace(/…$/, '').trim(), words = he.split(/\s+/);
    if (!HEB_RE.test(he) || x.src === 'alpha') return null;
    if (x.src !== 'suggest' && words.length > 1) { const r = await online(he, true); return r && r.e; }
    const out = [];
    for (const w of words) { const v = Vocab.find(w), d = DICT.get(letters(w)), r = v && v.tr ? { e: v.tr } : d || await online(trimWord(w), true) || lookupWord(letters(w)); out.push(r ? r.e.replace(/ \(.{2,}\)$/, '').split(/[;,]/)[0].trim() : '?'); }
    return out.some(e => e !== '?') ? out.join(', ') : null;
  }
  return { word, sentence, title };
})();
/* Long texts in pieces a voice and a translation service can take */
function chunks(t) {
  const out = [];
  for (const c of t.trim().split(/(?<=[.!?…:;׃])\s+|\n+/)) { const l = out[out.length - 1]; if (l && l.length + c.length < 200) out[out.length - 1] = l + ' ' + c; else out.push(c); }
  return out.flatMap(c => (c.length > 260 ? c.match(/.{1,240}(\s|$)/g) || [c] : [c])).map(c => c.trim()).filter(Boolean);
}

/* ---------- speech ---------- */
const hasSpeech = 'speechSynthesis' in window;
const Voices = {
  known: [],               // some browsers briefly report an empty list, so the last Hebrew voices are kept
  hebrew() {
    if (!hasSpeech) return [];
    let live = [];
    try { live = speechSynthesis.getVoices().filter(v => /^(he|iw)([-_]|$)/i.test(v.lang || '')); } catch (_) { /* ignore */ }
    if (live.length) this.known = live;
    return this.known;
  },
  pick() {
    const list = this.hebrew();
    return list.find(v => v.voiceURI === settings.voiceURI) || list.find(v => /natural|online|neural/i.test(v.name)) || list.find(v => v.localService) || list[0] || null;
  }
};
/* Words always play to the end; letter names cut each other off. */
const Speech = {
  q: [], cur: null, last: null, wd: 0, told: false,
  letter(ch) {
    if (!hasSpeech || !LETTER_NAMES[ch]) return;
    this.q = this.q.filter(x => x.type !== 'letter');
    if (this.cur && this.cur.type === 'letter') this.stopCurrent();
    this.q.push({ type: 'letter', text: LETTER_NAMES[ch] });
    this.pump();
  },
  /* near: { words, i }, the sentence of a word: it decides the vowels (see voice.js) */
  word(text, near) { if (!text) return; this.q.push({ type: 'word', text, near }); this.pump(); },
  /* Asked for by the user: starts at once, and says why when it cannot speak. onSound: called when a stored Gemini sound is played */
  say(text, near, onSound) {
    this.stopAll(); this.last = [text, near];
    if (!Voices.pick() && !Sounds.on) { this.noVoice(); return; }
    for (const c of chunks(text)) { this.q.push({ type: 'word', text: c, near, onSound, asked: true }); this.pump(); }
  },
  noVoice() { if (!this.told) { this.told = true; hint('No Hebrew voice was found on this device. See Settings › Speech.', true); } },
  repeat() { if (this.last) this.say(...this.last); },
  stopAll() { this.q = []; this.stopCurrent(); },
  stopCurrent() {
    const c = this.cur; if (!c) return;
    this.cur = null; clearTimeout(this.wd);
    if (c.audio) c.audio.pause(); else if (hasSpeech) try { speechSynthesis.cancel(); } catch (_) { /* ignore */ }
  },
  done(item) { if (this.cur !== item) return; this.cur = null; clearTimeout(this.wd); this.pump(); },
  /* The words with their vowel marks, and their stored sound if there is one. Nobody waits long for it: then the plain text is spoken */
  async ready(item) {
    const find = async () => { const f = await Vowels.find(item.text, item.near); return { ...f, clip: await Sounds.stored(f.text) }; };
    return Promise.race([find().catch(() => ({ text: item.text })), new Promise(ok => setTimeout(ok, 1500, { text: item.text }))]);
  },
  async pump() {
    if (this.cur || !this.q.length) return;
    const item = this.cur = this.q.shift();
    if (item.type === 'letter' || (!settings.voiceVowels && !Sounds.on)) { this.device(item, item.text); return; }
    const r = await this.ready(item);
    if (this.cur !== item) return;
    if (r.clip) { this.clip(item, r); return; }
    if (r.sure) Sounds.want(r.text);
    this.device(item, r.text);
  },
  clip(item, r) {
    const a = item.audio = new Audio(r.clip.url), free = () => URL.revokeObjectURL(r.clip.url);
    const fail = () => { free(); if (this.cur !== item || !item.audio) return; item.audio = null; clearTimeout(this.wd); this.device(item, r.text); };
    a.playbackRate = settings.rate; a.onended = () => { free(); this.done(item); }; a.onerror = fail;
    this.wd = setTimeout(() => this.done(item), 60000);
    a.play().then(() => { if (item.onSound) item.onSound(r.text); }, fail);
  },
  device(item, text) {
    const voice = Voices.pick();
    if (!voice) { if (item.asked) this.noVoice(); this.done(item); return; }
    const u = item.u = new SpeechSynthesisUtterance(text), done = () => this.done(item);
    u.voice = voice; u.lang = voice.lang; u.rate = settings.rate; u.onend = done; u.onerror = done;
    this.wd = setTimeout(done, 2500 + item.text.length * 350 / settings.rate);
    try { if (speechSynthesis.paused) speechSynthesis.resume(); speechSynthesis.speak(u); } catch (_) { done(); }
  }
};

/* ---------- the popup of a word or a selected sentence ---------- */
const WordPop = (() => {
  const box = $('wordPop');
  let token = 0, anchor = null;
  function hide() { token++; box.hidden = true; if (anchor && anchor.classList) anchor.classList.remove('sel'); anchor = null; }
  function place(r) {
    box.hidden = false;
    const w = box.offsetWidth, ht = box.offsetHeight;
    box.style.left = clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, innerWidth - w - 8)) + 'px';
    box.style.top = (r.bottom + ht + 10 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - ht - 8)) + 'px';
  }
  const meaning = r => (r ? [r.p && mk('div', 'wp-pron', r.p), mk('div', 'wp-en', r.e), r.note && mk('div', 'wp-note', r.note), mk('div', 'wp-src', r.src)]
    : [mk('div', 'wp-en', 'No translation found.')]);
  /* el: the word on the screen; word: with vowel marks; o.ctx: its sentence; o.near: its place there, for the translation; o.from: number of the word in the text (adds "Type / Write from here") */
  async function open(el, word, o = {}) {
    hide();
    const t = ++token, w = trimWord(word), he = mk('span', 'wp-he', w); he.lang = 'he'; he.dir = 'rtl';
    anchor = el; el.classList.add('sel');
    const wrong = button('Wrong pronunciation', async () => { wrong.hidden = true; await Sounds.wrong(wrong.sound); if (t === token) speak(); hint('This word is now read by the voice of your device.'); }, 'small'); wrong.hidden = true;
    const speak = () => Speech.say(w, o.near, sound => { if (t !== token) return; wrong.sound = sound; wrong.hidden = false; place(el.getBoundingClientRect()); });
    speak();
    const out = h('div', { className: 'wp-out' }, mk('div', 'wp-en', '…'));
    const add = button('', async () => { add.disabled = true; await Vocab.add(w, { ctx: o.ctx, src: o.src }); if (t === token) paintAdd(); }, 'small');
    /* A word that is known by heart goes to the archive: it is no longer asked and loses its underline */
    /* A word with a prefix, or part of an entry with several words: that entry is shown and can be archived here */
    const other = data.vocab.find(v => v.id === el.dataset.entry), entry = () => Vocab.find(w) || other;
    const part = other && !Vocab.find(w) && h('div', { className: 'wp-note' }, 'In your vocabulary: ', h('bdi', { lang: 'he' }, other.word), other.tr && ' (' + other.tr + ')');
    const arch = button('', () => { const v = entry(); if (v) Vocab.archive(v, !v.archived); paintAdd(); place(el.getBoundingClientRect()); }, 'small');
    const paintAdd = () => {
      const v = Vocab.find(w);
      add.textContent = !v ? 'Add to vocabulary' : v.archived ? 'In the archive ✓' : 'In vocabulary ✓'; add.disabled = !!v;
      const a = entry(); arch.hidden = !a; arch.textContent = a && a.archived ? 'Learn it again' : 'I know it: archive';
    };
    paintAdd();
    const listen = h('button', { type: 'button', className: 'icon-btn small', title: 'Listen again', ariaLabel: 'Listen again', onclick: speak }, icon('sound'));
    box.replaceChildren(h('div', { className: 'wp-top' }, he, listen), out, part || '', h('div', { className: 'wp-row' }, add, arch,
      o.from != null && button('Type from here', () => { hide(); App.setMode('type', o.from, o.sec); }, 'small'),
      o.from != null && button('Write from here', () => { hide(); App.setMode('write', o.from, o.sec); }, 'small'), wrong));
    const r = el.getBoundingClientRect();
    place(r);
    const res = await Translate.word(w, o.near);
    if (t !== token) return;
    out.replaceChildren(...meaning(res).filter(Boolean));
    place(el.getBoundingClientRect());
  }
  async function sentence(rect, text) {
    hide();
    const t = ++token, out = mk('div', 'wp-en', '…');
    Speech.say(text);
    box.replaceChildren(out, h('div', { className: 'wp-row' }, button('Listen again', () => Speech.say(text), 'small'), button('Close', hide, 'small')));
    place(rect);
    const res = await Translate.sentence(text);
    if (t !== token) return;
    out.textContent = res || (settings.onlineTranslate ? 'No translation. Check your internet connection.' : 'Sentences are translated online only. You can switch that on in Settings.');
    place(rect);
  }
  document.addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target) && !(e.target.closest && e.target.closest('.w'))) hide(); });
  document.addEventListener('keydown', e => { if (!box.hidden && e.key !== 'Escape' && !box.contains(e.target)) hide(); }, true);
  return { open, sentence, hide, get visible() { return !box.hidden; } };
})();

/* ---------- the line under a text that shows what the last word means (Type and Write) ---------- */
function meaningLine(el) {
  let t = 0;
  return {
    clear() { t++; el.replaceChildren(); el.hidden = !settings.showMeaning; },
    prefetch(w, at = {}) { if (settings.showMeaning && w) Translate.word(w, at.near); },
    async show(w, at = {}) {
      const my = ++t;
      el.hidden = !settings.showMeaning;
      if (el.hidden) return;
      const r = await Translate.word(w, at.near);
      if (my !== t) return;
      const he = mk('bdi', 'ml-he', w); he.lang = 'he'; Vocab.underline([he]);
      el.replaceChildren(he, ...(r ? [r.p && mk('span', 'ml-pron', r.p), mk('b', null, r.e)].filter(Boolean) : [mk('span', 'muted', 'no translation')]));
      if (!Vocab.find(w) && !he.dataset.entry) el.append(button('+ Vocabulary', async e => { const b = e.currentTarget; b.disabled = true; await Vocab.add(w, { ctx: at.ctx }); b.textContent = 'In vocabulary ✓'; }, 'small quiet'));
    }
  };
}

/* Where a word stands: ctx = its sentence, to keep with the word in the vocabulary ('' for a long one), near = { words, i } for the
   translation, at most 20 words on each side. A list of single words has no sentences. */
function placeAround(text, wordNo) {
  let n = 0;
  for (const s of text.split(/(?<=[.!?…׃])\s+|\n+/)) {
    const words = s.match(/\S+/g) || [], i = wordNo - n;
    if (i < words.length) {
      if (words.length < 2) break;
      const from = Math.max(0, i - 20), list = App.text && App.text.src === 'suggest';
      return { ctx: s.length < 300 && !list ? s.trim() : '', near: list ? null : { words: words.slice(from, i + 21), i: i - from } };
    }
    n += words.length;
  }
  return { ctx: '', near: null };
}
/* The same for word w of m, a part of the text src in Type or Write; from: number of its first word. The sentence may go on in the next part. */
const wordPlace = (src, from, m, w) => placeAround(src, from + countWords(m.targets.slice(0, m.words[w].start).map(t => t.ch).join('')));
