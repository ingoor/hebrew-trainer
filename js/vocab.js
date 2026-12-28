'use strict';
/* The vocabulary: words added from any mode, the list, and flashcards with the spaced repetition of the Hebrew Reader.
   v.s = { st: 0 learning | 1 review, p: learning step, d: due (ms), i: interval in days, e: ease, n: answers, l: lapses, x: days after relearning } */
const Vocab = (() => {
  const box = $('vocabBox'), LEARNED = 21;
  const key = w => plain(trimWord(w));
  const valid = v => !!v && typeof v === 'object' && typeof v.id === 'string' && typeof v.word === 'string' && !!v.word.trim() && typeof v.k === 'string';
  const find = w => { const k = key(w); return data.vocab.find(v => v.k === k); };
  const active = () => data.vocab.filter(v => !v.archived);
  const level = v => (!v.s ? 'New' : v.s.st === 0 ? 'Learning' : v.s.i < LEARNED ? 'Reviewing' : 'Learned');
  const isDue = v => !!v.s && v.s.d < dayStart(1);
  const save = () => Store.save('vocab');

  async function add(word, o = {}) {
    const w = trimWord(word.trim());
    let v = find(w);
    if (v) { if (v.archived) { v.archived = false; save(); } if (o.tr) { v.tr = o.tr; save(); } }
    else {
      v = { id: newId('v'), word: w, k: key(w), tr: o.tr || '', added: Date.now(), archived: false };
      if (o.ctx) v.ctx = o.ctx;
      if (o.src) v.src = o.src;
      data.vocab.push(v); save();
      if (!v.tr) await fill(v);
    }
    ReadMode.mark();
    return v;
  }
  async function fill(v) { const r = await Translate.word(v.word); if (r && !v.tr) { v.tr = r.e; save(); } return v; }

  /* Words that suggested texts should use: due ones first, then new ones; in each group the ones practised longest ago first */
  function toPractise() {
    const last = v => (v.pr && v.pr.last) || 0, group = a => shuffle(a).sort((x, y) => last(x) - last(y));
    return [...group(active().filter(isDue)), ...group(active().filter(v => !v.s))];
  }
  /* Words typed or written without a mistake: noted with the word, but the review date stays as it is */
  function practised(skill, words) {
    let n = 0;
    for (const k of new Set(words.map(key))) {
      const v = data.vocab.find(x => x.k === k && !x.archived);
      if (!v) continue;
      v.pr = v.pr || {}; v.pr[skill] = (v.pr[skill] || 0) + 1; v.pr.last = Date.now(); n++;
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
  const answersOn = k => { const a = data.answers[k] || {}, b = data.oldAnswers[k] || {}; return { n: (a.n || 0) + (b.n || 0), nw: (a.nw || 0) + (b.nw || 0) }; };
  function plan() {
    const a = active(), due = a.filter(isDue).sort((x, y) => x.s.d - y.s.d);
    const neu = a.filter(v => !v.s).sort((x, y) => x.added - y.added).slice(0, Math.max(0, settings.newPerDay - answersOn(dayKey()).nw));
    return { due, neu };
  }

  /* ---------- flashcards ---------- */
  let S = null, run = null;                        // S: { list: ids, total, done, n, ok, extra, turned, toHeb, undo }
  async function start(extra) {
    const p = plan();
    let list = extra ? shuffle(active()).slice(0, 20) : [...p.due, ...p.neu];
    const bare = list.filter(v => !v.tr);
    if (bare.length) { box.replaceChildren(h('div', { className: 'card center' }, 'Looking up missing translations…')); await Promise.all(bare.map(fill)); }
    if (App.tab !== 'vocab') { render(); return; }
    list = list.filter(v => v.tr);
    if (!list.length) { render(); hint('These words have no translation yet. Connect to the internet, or add one with “Edit”.', true); return; }
    S = { list: list.map(v => v.id), total: list.length, done: 0, n: 0, ok: 0, extra, turned: false, undo: null };
    run = new Run('cards', null); run.start();
    ask();
  }
  const current = () => S && data.vocab.find(v => v.id === S.list[0]);
  function ask() {
    while (S.list.length && !current()) { S.list.shift(); S.total--; }
    if (!S.list.length) { summary(); return; }
    S.turned = false;
    S.toHeb = settings.cardSide === 'en' || (settings.cardSide === 'mix' && Math.random() < 0.5);
    card();
    if (!S.toHeb) Speech.say(current().word);
  }
  const heb = w => h('div', { className: 'fc-he', lang: 'he', dir: 'rtl' }, w);
  function card() {
    const v = current(), listen = button('Listen', () => Speech.say(v.word), 'small');
    const face = S.turned ? [heb(v.word), h('div', { className: 'fc-en' }, v.tr), v.ctx && h('p', { className: 'fc-ctx', lang: 'he', dir: 'rtl' }, v.ctx), v.note && mk('p', 'muted', v.note), listen]
      : S.toHeb ? [mk('div', 'muted', 'How do you say this in Hebrew?'), h('div', { className: 'fc-en' }, v.tr)] : [mk('div', 'muted', 'What does this mean?'), heb(v.word), listen];
    const grades = ['Again', 'Hard', 'Good', 'Easy'].map((l, g) => { const b = button('', () => grade(g), 'grade'); b.append(mk('b', null, l), mk('small', null, when(next(v, g)))); return b; });
    box.replaceChildren(
      h('div', { className: 'row between' }, h('span', {}, S.extra ? 'Extra practice' : 'Flashcards', mk('span', 'muted', ` · ${S.done} of ${S.total} done`)),
        h('div', { className: 'row' }, S.undo && button('Undo', undo, 'small quiet'), button('Stop', stop, 'small'))),
      h('div', { className: 'meter' }, h('i', { style: `width:${Math.round(100 * S.done / S.total)}%` })),
      h('div', { className: 'card fc' }, ...face),
      S.turned ? (S.extra ? h('div', { className: 'grades two' }, button('Again', () => grade(0)), button('I knew it', () => grade(2), 'primary')) : h('div', { className: 'grades' }, ...grades))
        : h('div', { className: 'grades one' }, button('Show answer', turn, 'primary')),
      mk('p', 'muted center keys', S.turned ? (S.extra ? 'Keys: 1 again, 2 I knew it' : 'Keys: 1 to 4') : 'Key: Space'));
  }
  function turn() { S.turned = true; run.start(); card(); if (S.toHeb) Speech.say(current().word); }
  /* Again and learning cards come back in this round; extra practice leaves the review dates alone */
  function grade(g) {
    const v = current(), k = dayKey(), d = data.answers[k] || (data.answers[k] = { n: 0, ok: 0, nw: 0 });
    S.undo = { id: v.id, s: v.s ? { ...v.s } : null, day: { ...d }, k, list: [...S.list], done: S.done, n: S.n, ok: S.ok };
    S.list.shift(); S.n++; if (g) S.ok++;
    d.n++; if (g) d.ok++; if (!v.s && !S.extra) d.nw++;
    let again = g === 0;
    if (!S.extra) { v.s = next(v, g); again = v.s.st === 0; save(); }
    if (again) S.list.splice(g === 0 ? 3 : 7, 0, v.id); else S.done++;
    Store.save('answers');
    run.start(); run.p.n++; run.keep();
    App.progressed();
    ask();
  }
  function undo() {
    const u = S.undo, v = data.vocab.find(x => x.id === u.id);
    if (v) { if (u.s) v.s = u.s; else delete v.s; }
    data.answers[u.k] = u.day; run.p.n = Math.max(0, run.p.n - 1); run.keep();
    Object.assign(S, { list: u.list, done: u.done, n: u.n, ok: u.ok, undo: null });
    save(); Store.save('answers'); ask();
  }
  function stop() { if (run) run.stop(); S = run = null; Speech.stopAll(); render(); }
  function summary() {
    const { n, ok, extra } = S;
    run.finish(); S = run = null; App.progressed();
    box.replaceChildren(h('div', { className: 'card center' }, mk('h2', null, 'Round finished'),
      mk('p', null, `${plural(n, 'answer')}, ${n ? Math.round(100 * ok / n) : 0}% known.` + (extra ? ' Extra practice does not change the review dates.' : '')),
      h('div', { className: 'row center' }, button('Back to the list', render, 'primary'), button('Practise these words in a text', () => App.suggest()))));
  }

  /* ---------- the list ---------- */
  const F = { q: '', sort: 'new', show: 'active', max: 100 };
  const SORTS = { new: ['Newest first', (a, b) => b.added - a.added], abc: ['Alphabet', (a, b) => a.k.localeCompare(b.k, 'he')], due: ['Next review', (a, b) => (a.s ? a.s.d : 9e15) - (b.s ? b.s.d : 9e15)],
    hard: ['Most forgotten', (a, b) => ((b.s && b.s.l) || 0) - ((a.s && a.s.l) || 0)] };
  let listEl = null, editing = null;
  const nextReview = v => { if (!v.s) return 'not trained yet'; const d = dayIndex(v.s.d) - dayIndex(Date.now()); return d <= 0 ? 'due now' : d === 1 ? 'due tomorrow' : `due in ${d} days`; };
  function rowOf(v) {
    if (editing === v.id) {
      const tr = h('input', { type: 'text', value: v.tr || '', ariaLabel: 'Meaning' }), note = h('input', { type: 'text', value: v.note || '', ariaLabel: 'Note', placeholder: 'Own note' });
      const done = () => { v.tr = tr.value.trim(); v.note = note.value.trim(); if (!v.note) delete v.note; editing = null; save(); drawList(); };
      return h('li', { className: 'v-row' }, h('form', { className: 'row wrap', onsubmit: e => { e.preventDefault(); done(); } }, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, v.word), tr, note,
        h('button', { type: 'submit', className: 'btn small primary' }, 'Save'), button('Cancel', () => { editing = null; drawList(); }, 'small')));
    }
    const pr = v.pr || {}, did = [pr.type && `typed ${pr.type}×`, (pr.cursive || pr.print) && `written ${(pr.cursive || 0) + (pr.print || 0)}×`].filter(Boolean).join(', ');
    return h('li', { className: 'v-row' },
      h('button', { type: 'button', className: 'v-main', title: 'Listen', onclick: () => Speech.say(v.word) }, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, v.word), mk('span', 'v-tr', v.tr || 'no translation')),
      mk('span', 'v-sub', [v.archived ? 'Archived' : `${level(v)}, ${nextReview(v)}`, did].filter(Boolean).join(' · ')),
      h('span', { className: 'row v-act' }, button('Edit', () => { editing = v.id; drawList(); }, 'small quiet'),
        button(v.archived ? 'Restore' : 'Archive', () => { v.archived = !v.archived; save(); render(); }, 'small quiet'),
        button('Delete', () => { const i = data.vocab.indexOf(v); data.vocab.splice(i, 1); save(); render(); toastUndo(`“${v.word}” deleted.`, () => { data.vocab.splice(i, 0, v); save(); render(); }); }, 'small quiet')));
  }
  function toastUndo(text, back) { hint(text); $('status').append(' ', button('Undo', () => { back(); hint(''); }, 'small')); }
  function drawList() {
    const q = F.q.trim().toLowerCase(), hq = plain(q);
    const all = data.vocab.filter(v => (F.show === 'archived') === !!v.archived && (!q || v.k.includes(hq) || (v.tr || '').toLowerCase().includes(q))).sort(SORTS[F.sort][1]);
    listEl.replaceChildren(...all.slice(0, F.max).map(rowOf));
    if (!all.length) listEl.append(mk('li', 'muted', q ? 'No word fits your search.' : F.show === 'archived' ? 'Nothing is archived.' : 'No words yet. Tap a word in a text and choose “Add to vocabulary”.'));
    if (all.length > F.max) listEl.append(h('li', {}, button(`Show ${Math.min(100, all.length - F.max)} more of ${all.length}`, () => { F.max += 100; drawList(); })));
    const f = editing && listEl.querySelector('input'); if (f) f.focus();
  }
  const pick = (label, value, opts, on) => h('select', { ariaLabel: label, onchange: e => on(e.target.value) }, Object.entries(opts).map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  function render() {
    if (S) { card(); return; }
    const p = plan(), a = active(), n = p.due.length + p.neu.length, tile = (v, t) => h('div', { className: 'tile' }, mk('b', null, String(v)), mk('span', null, t));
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
      h('div', { className: 'card row between wrap' }, mk('span', null, n ? `${plural(p.due.length, 'word')} to review, ${p.neu.length} new.` : a.length ? 'Nothing is due now. Extra practice does not change the review dates.' : 'Add words from a text, or type one here.'),
        a.length > 0 && button(n ? 'Start flashcards' : 'Extra practice', () => start(!n), n ? 'primary' : '')),
      h('div', { className: 'card' }, form),
      h('div', { className: 'row wrap v-tools' }, h('input', { type: 'search', placeholder: 'Search', ariaLabel: 'Search the vocabulary', value: F.q, oninput: e => { F.q = e.target.value; F.max = 100; drawList(); } }),
        pick('Sort', F.sort, Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, v[0]])), v => { F.sort = v; drawList(); }), pick('Show', F.show, { active: 'My words', archived: 'Archived' }, v => { F.show = v; drawList(); })),
      listEl);
    drawList();
  }
  return {
    find, valid, add, toPractise, practised, next, plan, render, level,
    pause() { if (run) run.stop(); },
    key(e) {
      if (!S || e.ctrlKey || e.altKey || e.metaKey) return false;
      if (!S.turned) { if (e.key === ' ' || e.key === 'Enter') { turn(); return true; } return false; }
      const g = '1234'.indexOf(e.key);
      if (g < 0 || (S.extra && g > 1)) return false;
      grade(S.extra ? [0, 2][g] : g);
      return true;
    }
  };
})();
