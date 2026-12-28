'use strict';
/* The vocabulary: words added from any mode, the list, and flashcards with the spaced repetition of the Hebrew Reader.
   v.s = { st: 0 learning | 1 review, p: learning step, d: due (ms), i: interval in days, e: ease, n: answers, l: lapses, x: days after relearning } */
const Vocab = (() => {
  const box = $('vocabBox'), LEARNED = 21;
  const EXERCISE = { mix: ['Smart mix', 'Fits the exercise to how well you know each word'], flash: ['Flashcards', 'Turn the card and grade yourself'], choice: ['Multiple choice', 'Pick the right answer out of four'], listen: ['Listening', 'Hear the word, pick its meaning'],
    type: ['Typing', 'Spell the Hebrew word'], write: ['Handwriting', 'Write the Hebrew word with the pen'], gap: ['Fill the gap', 'Complete the sentence you found the word in'], match: ['Matching pairs', 'Connect words and meanings'] };
  const key = w => plain(trimWord(w));
  const valid = v => !!v && typeof v === 'object' && typeof v.id === 'string' && typeof v.word === 'string' && !!v.word.trim() && typeof v.k === 'string';
  const find = w => { const k = key(w); return data.vocab.find(v => v.k === k); };
  const active = () => data.vocab.filter(v => !v.archived);
  /* ---------- the dotted underline: every word that is in the vocabulary and not archived, wherever it stands ----------
     matcher() gives a function: the words of a text in order -> for each the entry it belongs to, or undefined. A word also belongs to
     an entry when only prefixes stand before it (בשוק, ושבשוק: שוק), unless it is a word of its own: כלב is in the dictionary, so it is
     not כ + לב. Entries of several words are found when all their words follow each other (also בית הספר for בית ספר). */
  const PREFIX = /^ו?(?:ש|כש|מש|לכש)?(?:מה|[הבלכמ])?$/;
  function stems(w) {
    const l = [w]; if (DICT.has(w) || find(w)) return l;
    for (let n = 1; n <= 5 && w.length - n >= 2; n++) if (PREFIX.test(w.slice(0, n))) l.push(w.slice(n));
    return l;
  }
  function matcher() {
    const one = new Map(), many = new Map(), known = new Map();
    for (const v of active()) { const p = v.k.split(/\s+/).map(trimWord); if (p.length < 2) one.set(v.k, v); else many.set(p[0], [...(many.get(p[0]) || []), { v, p }]); }
    const look = w => { if (!known.has(w)) { const l = one.size || many.size ? stems(w) : []; known.set(w, { v: one.get(l.find(x => one.has(x))), many: many.size ? l.flatMap(x => many.get(x) || []) : [] }); } return known.get(w); };
    return words => {
      const k = words.map(key), found = k.map(look), hit = found.map(f => f.v);
      found.forEach((f, i) => { for (const { v, p } of f.many) if (p.every((x, n) => !n || k[i + n] === x || k[i + n] === 'ה' + x)) p.forEach((_, n) => { hit[i + n] = hit[i + n] || v; }); });
      return hit;
    };
  }
  /* els (each gets the id of its entry): the elements of the words; words: their text, when it is not simply what they show */
  function underline(els, words = els.map(e => e.textContent), match = matcher()) {
    match(words).forEach((v, i) => { els[i].classList.toggle('in-vocab', !!v); if (v) els[i].dataset.entry = v.id; else delete els[i].dataset.entry; });
  }
  /* A sentence as nodes, with its words underlined */
  function marked(text) {
    const els = [], out = text.split(/(\s+)/).map(t => { if (!HEB_RE.test(t)) return t; const w = trimWord(t), at = t.indexOf(w), e = mk('span', '', w); els.push(e); return [t.slice(0, at), e, t.slice(at + w.length)]; }).flat();
    underline(els); return out;
  }
  /* The vocabulary changed: the texts of all modes, and the word shown under them */
  function mark() { for (const m of Object.values(MODES)) m.mark(); for (const e of document.querySelectorAll('.ml-he')) underline([e]); }
  const level = v => (!v.s ? 'New' : v.s.st === 0 ? 'Learning' : v.s.i < LEARNED ? 'Reviewing' : 'Learned');
  const isDue = v => !!v.s && v.s.d < dayStart(1);
  const save = () => Store.save('vocab');
  /* A word changed: u for the word itself, su for its reviews. Synced devices take the newest of each */
  const touch = (v, what = 'u') => { v[what] = Date.now(); save(); };
  const heb = v => (settings.showVowels ? v.word : v.k);
  function put(w, tr, added = Date.now()) { const v = { id: newId('v'), word: w, k: key(w), tr: tr || '', added, archived: false, u: Date.now() }; data.vocab.push(v); delete data.gone[v.k]; return v; }
  /* Deleted words are remembered for the synced devices */
  function remove(v) { const i = data.vocab.indexOf(v); if (i >= 0) data.vocab.splice(i, 1); data.gone[v.k] = Date.now(); Store.save('vocab', 'gone'); return i; }
  /* The number of words to review now, on the tab */
  function badge() { const p = plan(), n = p.due.length + p.neu.length, b = $('dueBadge'); b.textContent = n; b.hidden = !n; }

  function archive(v, on = true) { v.archived = on; touch(v); badge(); Vocab.mark(); }
  /* The own judgement after a reading. g: 0 did not know it, 2 knew it, 'archive' known by heart. “Knew it” moves the review date only of
     words that are new or due, like the trainer. Returns what happened and how to undo it */
  function judge(v, g) {
    if (g === 'archive') { archive(v); return { text: 'Archived', undo: () => archive(v, false) }; }
    if (g && v.s && !isDue(v)) return { text: 'Review date stays: ' + fmtDate(v.s.d), undo() {} };
    const was = v.s ? { ...v.s } : null, k = dayKey(), count = n => { const d = data.answers[k] || (data.answers[k] = { n: 0, ok: 0, nw: 0 }); d.n = Math.max(0, d.n + n); if (g) d.ok = Math.max(0, d.ok + n); if (!was) d.nw = Math.max(0, d.nw + n); Store.save('answers'); badge(); };
    v.s = next(v, g && !was ? 3 : g); touch(v, 'su'); count(1);
    return { text: 'Again in ' + when(v.s), undo() { if (was) v.s = was; else delete v.s; touch(v, 'su'); count(-1); } };
  }

  async function add(word, o = {}) {
    const w = trimWord(word.trim());
    let v = find(w);
    if (v) { if (v.archived) { v.archived = false; touch(v); } if (o.tr) { v.tr = o.tr; touch(v); } }
    else {
      v = put(w, o.tr);
      if (o.ctx) v.ctx = o.ctx;
      if (o.src) v.src = o.src;
      save();
      if (!v.tr) await fill(v);
    }
    Vocab.mark(); badge(); Sounds.kick();
    return v;
  }
  /* The place of a word in the sentence kept with it, or null */
  function near(v) { const words = (v.ctx || '').match(/\S+/g) || [], i = words.findIndex(x => trimWord(x) === v.word); return i < 0 ? null : { words, i }; }
  const say = v => Speech.say(v.word, near(v));
  /* The meaning in the sentence kept with the word, if there is one, with other meanings in brackets */
  async function fill(v) {
    const r = await Translate.word(v.word, near(v));
    if (r && !v.tr) { v.tr = r.save || r.e; touch(v); }
    return v;
  }

  /* Words that suggested texts should use: due ones first, then new ones; in each group the ones practised longest ago first */
  function toPractise() {
    const last = v => (v.pr && v.pr.last) || 0, group = a => shuffle(a).sort((x, y) => last(x) - last(y));
    return [...group(active().filter(isDue)), ...group(active().filter(v => !v.s))];
  }
  /* Words typed or written without a mistake: noted with the word, but the review date stays as it is */
  function practised(skill, words) {
    let n = 0;
    const match = matcher();
    for (const v of new Set(words.map(w => match([w])[0]).filter(Boolean))) {
      v.pr = v.pr || {}; v.pr[skill] = (v.pr[skill] || 0) + 1; v.pr.last = Date.now(); touch(v); n++;
    }
    if (n) save();
    return n;
  }

  /* ---------- spaced repetition: grade 0 again, 1 hard, 2 good, 3 easy (from the Hebrew Reader) ---------- */
  function next(v, g) {
    const s = Object.assign({ st: 0, p: 0, d: 0, i: 0, e: 2.5, n: 0, l: 0, x: 0 }, v.s), now = Date.now(), min = m => now + m * 6e4;
    s.n++;
    const review = i => { s.st = 1; s.p = 0; s.x = 0; s.i = Math.min(365, Math.round(i)); s.d = dayStart(s.i); };
    if (s.st === 0) {
      if (g === 0) { s.p = 0; s.d = min(1); }
      else if (g === 1) s.d = min(6);
      else if (g === 3) review(Math.max(4, s.x));
      else if (s.p === 0) { s.p = 1; s.d = min(10); }
      else review(Math.max(1, s.x));
    } else if (g === 0) { s.l++; s.e = Math.max(1.3, s.e - 0.2); s.x = Math.max(1, Math.round(s.i * 0.2)); s.i = 0; s.st = 0; s.p = 1; s.d = min(10); }
    else {
      const late = Math.max(0, (now - s.d) / DAY), i = s.i, a = Math.max(i + 1, i * 1.2), b = Math.max(a + 1, (i + late / 2) * s.e), c = Math.max(b + 1, (i + late) * s.e * 1.3);
      if (g === 1) s.e = Math.max(1.3, s.e - 0.15);
      if (g === 3) s.e = Math.min(3.2, s.e + 0.15);
      review([0, a, b, c][g]);
    }
    s.e = +s.e.toFixed(2);
    return s;
  }
  const when = s => (s.st === 0 ? Math.max(1, Math.round((s.d - Date.now()) / 6e4)) + ' min' : s.i < 31 ? plural(s.i, 'day') : s.i < 365 ? plural(Math.round(s.i / 30.4), 'month') : '1 year');
  /* Answers of a day: on this device, copied from the Hebrew Reader, and on the other synced devices */
  const answersOn = k => { const t = { n: 0, ok: 0, nw: 0 }; for (const a of [data.answers[k], data.oldAnswers[k], ...Object.values(data.others[k] || {})]) if (a) for (const f of ['n', 'ok', 'nw']) t[f] += a[f] || 0; return t; };
  function plan(fits = () => true) {
    const a = active().filter(fits), due = a.filter(isDue).sort((x, y) => x.s.d - y.s.d);
    const neu = a.filter(v => !v.s).sort((x, y) => x.added - y.added).slice(0, Math.max(0, settings.newPerDay - answersOn(dayKey()).nw));
    return { all: a, due, neu };
  }

  /* ---------- the list ---------- */
  const F = { q: '', sort: 'new', show: 'active', max: 100 }; let mixed = null;
  const SORTS = { new: ['Newest first', (a, b) => b.added - a.added], old: ['Oldest first', (a, b) => a.added - b.added], mix: ['Shuffled', (a, b) => mixed.get(a.id) - mixed.get(b.id)], abc: ['Alphabet', (a, b) => a.k.localeCompare(b.k, 'he')], due: ['Next review', (a, b) => (a.s ? a.s.d : 9e15) - (b.s ? b.s.d : 9e15)],
    hard: ['Most forgotten', (a, b) => ((b.s && b.s.l) || 0) - ((a.s && a.s.l) || 0)] };
  let listEl = null, editing = null;
  const nextReview = v => { if (!v.s) return 'not trained yet'; const d = dayIndex(v.s.d) - dayIndex(Date.now()); return d <= 0 ? 'due now' : d === 1 ? 'due tomorrow' : `due in ${d} days`; };
  function rowOf(v) {
    if (editing === v.id) {
      const f = (label, el) => h('label', { className: 'edit-f' }, mk('span', 'muted', label), el), text = (value, label) => h('input', { type: 'text', value: value || '', ariaLabel: label });
      const word = text(v.word, 'Hebrew word'), tr = text(v.tr, 'Meaning'), note = text(v.note, 'Note'), ctx = h('textarea', { rows: 2, dir: 'rtl', lang: 'he', value: v.ctx || '', ariaLabel: 'Example sentence' }); word.dir = 'rtl'; word.lang = 'he';
      const done = () => {
        const w = word.value.trim(), k = key(w);
        if (!HEB_RE.test(k)) { hint('Enter a Hebrew word.', true); return; }
        if (data.vocab.some(o => o !== v && o.k === k)) { hint('This word is already in your vocabulary.', true); return; }
        if (k !== v.k) { data.gone[v.k] = Date.now(); delete data.gone[k]; Store.save('gone'); }
        Object.assign(v, { word: w, k, tr: tr.value.trim() });
        if (note.value.trim()) v.note = note.value.trim(); else delete v.note;
        if (ctx.value.trim()) v.ctx = ctx.value.trim(); else delete v.ctx;
        editing = null; touch(v); Vocab.mark(); drawList();
      };
      return h('li', { className: 'v-row' }, h('form', { className: 'v-edit', onsubmit: e => { e.preventDefault(); done(); } }, f('Hebrew', word), f('Meaning', tr), f('Own note', note), f('Example sentence', ctx),
        mk('p', 'muted', v.s ? `${level(v)}, ${nextReview(v)}. ${plural(v.s.n, 'answer')}, forgotten ${plural(v.s.l, 'time')}.` : 'Not trained yet.'),
        h('div', { className: 'row wrap' }, h('button', { type: 'submit', className: 'btn small primary' }, 'Save'), button('Cancel', () => { editing = null; drawList(); }, 'small'), button('Listen', () => say(v), 'small'),
          v.s && button('Start over', async () => { if (await ask('Start this word over?', ['Its review dates and answers are cleared. The word stays.'], 'Start over')) { delete v.s; touch(v, 'su'); badge(); drawList(); } }, 'small'))));
    }
    const pr = v.pr || {}, did = [pr.type && `typed ${pr.type}×`, (pr.cursive || pr.print) && `written ${(pr.cursive || 0) + (pr.print || 0)}×`].filter(Boolean).join(', ');
    return h('li', { className: 'v-row' },
      h('button', { type: 'button', className: 'v-main', title: 'Listen', onclick: () => say(v) }, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, heb(v)), mk('span', 'v-tr', v.tr || 'no translation')),
      mk('span', 'v-sub', [v.archived ? 'Archived' : `${level(v)}, ${nextReview(v)}`, did].filter(Boolean).join(' · ')),
      h('span', { className: 'row v-act' }, button('Edit', () => { editing = v.id; drawList(); }, 'small quiet'),
        button(v.archived ? 'Restore' : 'Archive', () => { v.archived = !v.archived; touch(v); render(); }, 'small quiet'),
        button('Delete', () => { const i = remove(v); render(); toastUndo(`“${v.word}” deleted.`, () => { data.vocab.splice(i, 0, v); delete data.gone[v.k]; Store.save('gone'); touch(v); render(); }); }, 'small quiet')));
  }
  function toastUndo(text, back) { hint(text); $('status').append(' ', button('Undo', () => { back(); hint(''); }, 'small')); }
  function drawList() {
    const q = F.q.trim().toLowerCase(), hq = plain(q);
    if (F.sort === 'mix' && (!mixed || data.vocab.some(v => !mixed.has(v.id)))) mixed = new Map(shuffle(data.vocab.map(v => v.id)).map((id, i) => [id, i]));
    const all = data.vocab.filter(v => (F.show === 'all' || (F.show === 'archived') === !!v.archived) && (!q || v.k.includes(hq) || (v.tr || '').toLowerCase().includes(q))).sort(SORTS[F.sort][1]);
    listEl.replaceChildren(...all.slice(0, F.max).map(rowOf));
    if (!all.length) listEl.append(mk('li', 'muted', q ? 'No word fits your search.' : F.show === 'archived' ? 'Nothing is archived.' : 'No words yet. Tap a word in a text and choose “Add to vocabulary”.'));
    if (all.length > F.max) listEl.append(h('li', {}, button(`Show ${Math.min(100, all.length - F.max)} more of ${all.length}`, () => { F.max += 100; drawList(); })));
    const f = editing && listEl.querySelector('input'); if (f) f.focus();
  }
  const pick = (label, value, opts, on) => h('select', { ariaLabel: label, onchange: e => on(e.target.value) }, Object.entries(opts).map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  function render() {
    badge();
    if (Trainer.busy) return;
    const p = plan(), a = active(), tile = (v, t) => h('div', { className: 'tile' }, mk('b', null, String(v)), mk('span', null, t));
    const word = h('input', { type: 'text', dir: 'rtl', lang: 'he', placeholder: 'מילה', ariaLabel: 'Hebrew word' }), tr = h('input', { type: 'text', placeholder: 'Meaning (empty = look it up)', ariaLabel: 'Meaning' });
    const form = h('form', { className: 'row wrap', onsubmit: async e => {
      e.preventDefault();
      const w = normalizeFull(word.value).replace(/\n/g, ' ');
      if (!HEB_RE.test(w)) { hint('Write a Hebrew word first.', true); word.focus(); return; }
      const had = !!find(w); word.value = '';
      const v = await add(w, { tr: tr.value.trim() });
      hint(had ? `“${v.word}” is already in your vocabulary.` : `“${v.word}” added.`); render(); box.querySelector('form input').focus();
    } }, word, tr, h('button', { type: 'submit', className: 'btn' }, 'Add word'));
    listEl = mk('ul', 'v-list');
    box.replaceChildren(
      h('div', { className: 'tiles' }, tile(p.due.length, 'to review'), tile(p.neu.length, 'new today'), tile(a.filter(v => level(v) === 'Learned').length, 'learned'), tile(a.length, 'words')),
      Trainer.panel(),
      h('div', { className: 'card' }, form),
      h('div', { className: 'row wrap v-tools' }, h('input', { type: 'search', placeholder: 'Search', ariaLabel: 'Search the vocabulary', value: F.q, oninput: e => { F.q = e.target.value; F.max = 100; drawList(); } }),
        pick('Sort', F.sort, Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, v[0]])), v => { F.sort = v; mixed = null; drawList(); }), pick('Show', F.show, { active: 'My words', archived: 'Archived', all: 'All, with archived' }, v => { F.show = v; drawList(); }),
        button('Save as file', exportWords, 'small quiet'), button('Add from file…', () => $('wordsIn').click(), 'small quiet')),
      listEl);
    drawList();
  }
  /* ---------- the vocabulary as a file; files of the Hebrew Reader fit as well ---------- */
  function exportWords() {
    if (!data.vocab.length) { hint('There are no words to save yet.'); return; }
    download(`hebrew-vocabulary-${dayKey()}.json`, JSON.stringify({ exported: new Date().toISOString(), vocab: data.vocab.map(v => ({ ...v, tts: v.k })) }, null, 1));
  }
  /* Adds what is new; for words that are here already it only fills in what is missing */
  function importWords(raw) {
    let list; try { list = JSON.parse(raw); } catch (_) { return null; }
    list = Array.isArray(list) ? list : list && (list.vocab || (list.data && list.data.vocab));
    if (!Array.isArray(list)) return null;
    let added = 0, filled = 0;
    const str = x => (typeof x === 'string' ? x.trim().slice(0, 500) : ''), num = (x, lo, hi) => (Number.isFinite(x) ? clamp(x, lo, hi) : null);
    for (const e of list) {
      if (!e || typeof e !== 'object') continue;
      const w = str(e.word) || str(e.k); if (!HEB_RE.test(w)) continue;
      const s = e.s && num(e.s.d, 0, 9e15) != null && (e.s.st === 0 || e.s.st === 1) ? { st: e.s.st, p: num(e.s.p, 0, 9) || 0, d: e.s.d, i: num(e.s.i, 0, 365) || 0, e: num(e.s.e, 1.3, 3.2) || 2.5, n: num(e.s.n, 0, 1e6) || 0, l: num(e.s.l, 0, 1e6) || 0, x: num(e.s.x, 0, 365) || 0 } : null;
      let v = find(w), more = !v;
      if (!v) { v = put(w, str(e.tr), num(e.added, 1, 9e15) || Date.now()); v.archived = !!e.archived; added++; }
      for (const [f, x] of [['tr', str(e.tr)], ['ctx', str(e.ctx)], ['src', str(e.src)], ['note', str(e.note)], ['s', s]]) if (x && !v[f]) { v[f] = x; if (f === 's') v.su = Date.now(); if (!more) { more = true; filled++; } }
      if (more) v.u = Date.now();
    }
    save(); Vocab.mark(); badge();
    return { added, filled };
  }
  $('wordsIn').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = importWords(await f.text());
    if (!r) { hint('This file has no vocabulary in it. Nothing was changed.', true); return; }
    hint(`${plural(r.added, 'word')} added, ${plural(r.filled, 'word')} completed.`); render();
  });
  return {
    archive, judge, matcher, underline, marked, mark,
    EXERCISE, find, valid, add, put, fill, near, say, touch, remove, save, heb, badge, toPractise, practised, next, when, plan, answersOn, active, render, level, importWords,
    start: () => Trainer.start('mix'), back: () => Trainer.back(), pause: () => Trainer.pause(), key: e => Trainer.key(e)
  };
})();
