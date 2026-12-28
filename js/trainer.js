'use strict';
/* Vocabulary trainer: eight exercises with spaced repetition, starter words, adding many words, statistics. From the Hebrew Reader.
   It lives on the page Vocabulary; the list of words and the review dates are in js/vocab.js. */

/* Common words offered by topic; nothing is added unless it is ticked */
const STARTER = [
  ['Greetings and basics','שלום=hello, peace|תודה=thank you|בבקשה=please, you’re welcome|סליחה=sorry, excuse me|כן=yes|לא=no|להתראות=goodbye, see you|עכשיו=now|כאן=here|שם=there, name|גם=also|אבל=but|אולי=maybe|רק=only|עוד=more, another|הרבה=a lot|קצת=a little|מאוד=very|תמיד=always|ככה=like this'],
  ['Question words and people','מי=who|מה=what|איפה=where|מתי=when|למה=why|איך=how|כמה=how much, how many|אני=I|אתה=you (m.)|הוא=he|היא=she|אנחנו=we|הם=they|איש=man|אישה=woman|ילד=boy, child|ילדה=girl|חבר=friend (m.)|אנשים=people|שכן=neighbour'],
  ['Family and home','משפחה=family|אבא=dad|אמא=mum|אח=brother|אחות=sister, nurse|סבא=grandfather|סבתא=grandmother|בן=son|בת=daughter|בית=house, home|חדר=room|דלת=door|חלון=window|מטבח=kitchen|שולחן=table|כיסא=chair|מיטה=bed|מפתח=key|מדרגות=stairs|גינה=garden'],
  ['Food and drink','אוכל=food|לחם=bread|מים=water|חלב=milk|קפה=coffee|תה=tea|ביצה=egg|גבינה=cheese|בשר=meat|עוף=chicken, poultry|דג=fish|אורז=rice|ירקות=vegetables|פירות=fruit|תפוח=apple|עגבנייה=tomato|מלח=salt|סוכר=sugar|ארוחה=meal|מסעדה=restaurant'],
  ['Time and weather','יום=day|לילה=night|בוקר=morning|צהריים=noon|ערב=evening|שבוע=week|חודש=month|שנה=year|שעה=hour|דקה=minute|היום=today|מחר=tomorrow|אתמול=yesterday|קיץ=summer|חורף=winter|שמש=sun|גשם=rain|רוח=wind, spirit|חם=hot|קר=cold'],
  ['City and travel','עיר=city|רחוב=street|דרך=way, road|מכונית=car|אוטובוס=bus|רכבת=train|מטוס=plane|תחנה=station, stop|כרטיס=ticket, card|חנות=shop|שוק=market|בית ספר=school|בית חולים=hospital|ים=sea|הר=mountain|ימינה=to the right|שמאלה=to the left|ישר=straight|קרוב=near, close|רחוק=far'],
  ['Common verbs (basic form)','ללכת=to go, to walk|לבוא=to come|לאכול=to eat|לשתות=to drink|לישון=to sleep|לקרוא=to read, to call|לכתוב=to write|לדבר=to speak|לשמוע=to hear|לראות=to see|לדעת=to know|לחשוב=to think|לרצות=to want|לאהוב=to love, to like|לתת=to give|לקחת=to take|לקנות=to buy|לעבוד=to work|ללמוד=to learn, to study|לעזור=to help'],
  ['Describing words','גדול=big|קטן=small|טוב=good|רע=bad|חדש=new|ישן=old (of things)|יפה=beautiful|קל=easy, light|קשה=difficult, hard|מהיר=fast|לאט=slowly|חזק=strong|עייף=tired|שמח=happy|עצוב=sad|זול=cheap|יקר=expensive, dear|פתוח=open|סגור=closed|נכון=correct, right'],
  ['Numbers and colours','אחת=one|שתיים=two|שלוש=three|ארבע=four|חמש=five|שש=six|שבע=seven|שמונה=eight|תשע=nine|עשר=ten|מאה=hundred, century|אלף=thousand|לבן=white|שחור=black|אדום=red|כחול=blue|ירוק=green|צהוב=yellow|חום=brown, heat|אפור=grey'],
  ['News and reading','עיתון=newspaper|חדשות=news|ספר=book|סיפור=story|מילה=word|משפט=sentence, trial|שאלה=question|תשובה=answer|ממשלה=government|ראש הממשלה=prime minister|מדינה=state, country|עולם=world|מלחמה=war|משטרה=police|צבא=army|חוק=law|בחירות=elections|כסף=money, silver|עבודה=work, job|בעיה=problem']
 ].map(([t, l]) => [t, l.split('|').map(x => x.split('='))]);

const Trainer = (() => {
  const box = $('vocabBox');
  let S = null, run = null, view = '', scope = 'all', learned = [], backTo = null;
  /* S: { mode, extra, list: ids, total, done, n, ok, miss, seen: new words already shown, undo: [], pend: { v, g } } */
  const EX = Vocab.EXERCISE, { active, level, next, when, save, heb: shown } = Vocab;
  const byId = id => data.vocab.find(v => v.id === id), en = v => (v.tr || '').trim().toLowerCase();
  const hard = v => !!v.s && (v.s.l >= 3 || v.s.e <= 1.9), norm = t => plain(t).replace(/[^א-ת]/g, '');
  const inScope = v => scope === 'all' || (scope === 'hard' ? hard(v) : scope === 'week' ? v.added >= dayStart(-6) : v.src === scope.slice(4));
  const plan = () => Vocab.plan(inScope), today = () => Vocab.answersOn(dayKey()), max = () => (settings.roundSize === 'all' ? Infinity : +settings.roundSize);
  const he = v => h('div', { className: 'fc-he', lang: 'he', dir: 'rtl' }, shown(v)), mean = v => h('div', { className: 'fc-en' }, v.tr || '–'), lab = t => mk('div', 'muted', t);
  const row = (...k) => h('div', { className: 'row center wrap' }, ...k), qcard = (...k) => h('div', { className: 'card fc' }, ...k.flat().filter(Boolean));
  const listen = v => button('Listen', () => Speech.say(v.word), 'small'), auto = v => { if (settings.cardSay) Speech.say(v.word); };
  const tile = (v, t) => h('div', { className: 'tile' }, mk('b', null, String(v)), mk('span', null, t));
  const primary = (t, f) => button(t, f, 'primary'), num = (b, n) => { b.dataset.key = n; return b; };

  /* ---------- the sentence with a gap ---------- */
  function gapOf(v) {
    if (!v.ctx) return null;
    for (const m of v.ctx.matchAll(/\S+/g)) { const w = trimWord(m[0]); if (plain(w) === v.k) { const at = m.index + m[0].indexOf(w); return [v.ctx.slice(0, at), w, v.ctx.slice(at + w.length)]; } }
    return null;
  }
  const line = (...k) => h('p', { className: 'fc-ctx', lang: 'he', dir: 'rtl' }, ...k.map(t => (typeof t === 'string' ? Vocab.marked(t) : t)).flat());
  function sentence(v) {
    if (!v.ctx) return null;
    const g = gapOf(v), p = g ? line(g[0], mk('b', v.archived ? '' : 'in-vocab', g[1]), g[2]) : line(v.ctx);
    p.title = 'Listen to the sentence'; p.onclick = () => Speech.say(v.ctx); return p;
  }
  const answer = v => [he(v), mean(v), sentence(v), v.note && mk('p', 'muted', v.note)].filter(Boolean);

  /* ---------- a round ---------- */
  async function start(mode = 'mix', extra) {
    const p = plan();
    if (extra == null) extra = !(p.due.length + p.neu.length);
    let list = extra ? shuffle(p.all.slice()).slice(0, max()) : [...p.due, ...p.neu].slice(0, max());
    if (!extra && p.neu.length && list.length > 4 && !list.some(v => !v.s)) { const n = Math.min(p.neu.length, Math.ceil(list.length / 5)); list.splice(-n, n, ...p.neu.slice(0, n)); }       // room for a few new words among many due ones
    const bare = list.filter(v => !v.tr);
    if (bare.length) { box.replaceChildren(h('div', { className: 'card center' }, 'Looking up missing translations…')); await Promise.all(bare.map(v => Vocab.fill(v))); }
    if (App.tab !== 'vocab') { stop(); return; }
    list = list.filter(v => v.tr);
    if (!list.length) { stop(); hint(p.all.length ? 'These words have no translation yet. Connect to the internet, or add one with “Edit”.' : 'There are no words in this group.', true); return; }
    if (mode === 'gap') {
      const n = list.length; list = list.filter(gapOf);
      if (!list.length) { stop(); hint('None of these words has a sentence yet. Words that you save from a text keep their sentence.', true); return; }
      if (list.length < n) hint(`${plural(n - list.length, 'word')} left out, because no sentence is saved for ${n - list.length === 1 ? 'it' : 'them'}.`);
    }
    learned = [];
    S = { mode, extra, ids: list.map(v => v.id), list: list.map(v => v.id), total: list.length, done: 0, n: 0, ok: 0, miss: new Set(), seen: new Set(), undo: [], pend: null };
    run = new Run('cards', null); run.start();
    if (mode === 'match') match(); else ask();
  }
  /* Grades are stored when you go on, so that “Count as correct” can still change them */
  function commit() {
    if (!S || !S.pend) return;
    const { v, g } = S.pend, k = dayKey(), was = level(v), isNew = !v.s; S.pend = null;
    S.undo.push({ id: v.id, s: v.s ? { ...v.s } : null, k, day: data.answers[k] ? { ...data.answers[k] } : null, list: [...S.list], done: S.done, n: S.n, ok: S.ok, miss: [...S.miss], learned: [...learned] });
    if (S.undo.length > 30) S.undo.shift();
    S.list.shift(); S.n++; if (g) S.ok++; else S.miss.add(v.id);
    let again = g === 0;
    if (!S.extra) { v.s = next(v, g); again = v.s.st === 0; Vocab.touch(v, 'su'); if (level(v) === 'Learned' && was !== 'Learned') learned.push(v.id); }
    record(g > 0, isNew && !S.extra);
    if (again) S.list.splice(g === 0 ? 3 : 7, 0, v.id); else S.done++;
  }
  function record(ok, isNew) {
    const d = data.answers[dayKey()] || (data.answers[dayKey()] = { n: 0, ok: 0, nw: 0 });
    d.n++; if (ok) d.ok++; if (isNew) d.nw++;
    Store.save('answers');
    run.start(); run.p.n++; run.keep(); App.progressed(); Vocab.badge();
  }
  function undo() {
    if (!S || !S.undo.length) return;
    const u = S.undo.pop(), v = byId(u.id); S.pend = null;
    if (v) { if (u.s) v.s = u.s; else delete v.s; Vocab.touch(v, 'su'); }
    if (u.day) data.answers[u.k] = u.day; else delete data.answers[u.k];
    run.p.n = Math.max(0, run.p.n - 1); run.keep(); Store.save('answers');
    Object.assign(S, { list: u.list, done: u.done, n: u.n, ok: u.ok, miss: new Set(u.miss) }); learned = u.learned;
    ask();
  }
  const advance = g => { if (g != null) S.pend = { v: byId(S.list[0]), g }; commit(); ask(); };
  function stop() { commit(); if (run) run.stop(); S = run = null; view = ''; Speech.stopAll(); if (App.tab === 'vocab') Vocab.render(); }

  /* The frame around every question. Its head stays in view while the page scrolls, so that there is always a way out */
  function show(title, ...kids) {
    view = 'ask';
    box.replaceChildren(
      h('div', { className: 'round-head' }, h('div', { className: 'row between' }, h('span', {}, title, mk('span', 'muted', ` · ${S.done} of ${S.total} done`)), h('div', { className: 'row' }, S.undo.length > 0 && button('Undo', undo, 'small quiet'), button('✕ Exit', stop, 'small'))),
      h('div', { className: 'meter' }, h('i', { style: `width:${Math.round(100 * S.done / Math.max(1, S.total))}%` }))), ...kids.flat().filter(Boolean));
    box.parentElement.scrollTop = 0;
  }
  const title = () => (S.extra ? 'Extra practice' : EX[S.mode][0]);

  /* ---------- choosing the exercise ---------- */
  function others(v, f) {
    const seen = new Set([f(v)]), out = [];
    for (const x of shuffle(data.vocab.filter(x => x !== v && x.tr))) if (!seen.has(f(x))) { seen.add(f(x)); out.push(x); if (out.length === 3) break; }
    return out;
  }
  function pick(v) {
    if (S.mode !== 'mix') return S.mode;
    const three = others(v, en).length > 1, can = { flash: 1, choice: three, listen: !!Voices.pick() && three, type: 1, write: 1, gap: !!gapOf(v) && others(v, x => x.k).length > 1 };
    const i = v.s && v.s.st === 1 ? v.s.i : 0, want = i < 4 ? ['choice', 'flash', 'listen'] : i < 21 ? ['listen', 'gap', 'type', 'flash', 'write'] : ['type', 'write', 'gap'];
    const on = settings.mix.split(','), fit = l => l.filter(m => on.includes(m) && can[m]), l = fit(want).length ? fit(want) : fit(Object.keys(can));
    return l.length ? l[Math.floor(Math.random() * l.length)] : 'flash';
  }
  function ask() {
    while (S.list.length && !byId(S.list[0])) { S.list.shift(); S.total--; }
    if (!S.list.length) { summary(); return; }
    const v = byId(S.list[0]);
    if (!v.s && !S.extra && !S.seen.has(v.id) && S.mode !== 'flash') { intro(v); return; }
    let m = pick(v);
    if ((m === 'choice' || m === 'listen') && others(v, en).length < 2) { m = 'flash'; if (!S.few) { S.few = true; hint('This exercise needs at least three words with different meanings, so flashcards are used.'); } }
    if (m === 'gap' && others(v, x => x.k).length < 2) m = 'type';
    const toHeb = settings.cardSide === 'en' || (settings.cardSide === 'mix' && Math.random() < 0.5);
    ({ flash: () => flash(v, toHeb), choice: () => choice(v, toHeb), listen: () => choice(v, false, true), type: () => typeIt(v), write: () => write(v), gap: () => gap(v) })[m]();
  }
  function intro(v) {
    show('New word', qcard(lab('New word'), answer(v), listen(v)),
      row(button('I know this already', () => advance(3)), primary('Continue', () => { S.seen.add(v.id); S.list.shift(); S.list.splice(3, 0, v.id); ask(); })));
    auto(v);
  }
  const keys = t => mk('p', 'muted center keys', t);
  function grades(v) {
    if (S.extra) return [h('div', { className: 'grades two' }, num(button('Again', () => advance(0)), 1), num(primary('I knew it', () => advance(2)), 2)), keys('Keys: 1 again, 2 I knew it')];
    return [h('div', { className: 'grades' }, ['Again', 'Hard', 'Good', 'Easy'].map((l, g) => { const b = num(button('', () => advance(g), 'grade'), g + 1); b.append(mk('b', null, l), mk('small', null, when(next(v, g)))); return b; })), keys('Keys: 1 to 4')];
  }
  function flash(v, toHeb) {
    const turn = () => { run.start(); show(title(), qcard(answer(v), listen(v)), grades(v)); if (toHeb) auto(v); };
    show(title(), qcard(lab(toHeb ? 'How do you say this in Hebrew?' : 'What does this mean?'), toHeb ? mean(v) : [he(v), listen(v)]), h('div', { className: 'grades one' }, primary('Show answer', turn)), keys('Key: Space'));
    if (!toHeb) auto(v);
  }
  /* Result of an exercise that checks itself; under: the element it is added below, so that the choices stay in view */
  function result(v, ok, given, under) {
    S.pend = { v, g: ok ? 2 : 0 };
    const c = qcard(mk('div', ok ? 'fc-res ok' : 'fc-res no', ok ? '✓ Correct' : '✗ Not correct'), given && h('div', { className: 'muted' }, 'You wrote: ', h('bdi', {}, given)), answer(v), listen(v));
    const act = row(!ok && button('Count as correct', () => { S.pend.g = 2; advance(); }), primary('Continue', () => advance()));
    if (under) { under.after(c, act); act.scrollIntoView({ block: 'nearest' }); } else show(title(), c, act);
    if (!ok || given != null) auto(v);
  }
  function options(v, hebrew) {
    const all = shuffle([v, ...others(v, hebrew ? x => x.k : en)]); let done = false;
    const g = h('div', { className: 'choices' }, all.map((x, i) => {
      const b = num(button(hebrew ? shown(x) : x.tr, () => {
        if (done) return; done = true;
        [...g.children].forEach((c, j) => { c.disabled = true; if (all[j] === v) { c.classList.add('ok'); c.prepend('✓ '); } else if (c === b) { c.classList.add('no'); c.prepend('✗ '); } });
        result(v, x === v, null, g);
      }, hebrew ? 'he' : ''), i + 1);
      return b;
    }));
    return [g, keys(`Keys: 1 to ${all.length}`)];
  }
  function choice(v, toHeb, byEar) {
    show(title(), qcard(lab(byEar ? 'Which meaning do you hear?' : toHeb ? 'Which word is this in Hebrew?' : 'What does this mean?'), byEar ? button('Listen again', () => Speech.say(v.word)) : toHeb ? mean(v) : [he(v), listen(v)]), options(v, toHeb));
    if (byEar) Speech.say(v.word); else if (!toHeb) auto(v);
  }
  function gap(v) { const g = gapOf(v); show(title(), qcard(lab('Which word is missing?'), line(g[0], '\u2067_____\u2069', g[2])), options(v, true)); }
  function typeIt(v) {
    const inp = h('input', { type: 'text', className: 'fc-in', lang: 'he', dir: 'rtl', autocomplete: 'off', spellcheck: false, ariaLabel: 'Hebrew word' });
    if (matchMedia('(pointer: coarse)').matches) inp.inputMode = 'none';                       // the keys below are enough
    const put = c => { const a = inp.selectionStart, b = inp.selectionEnd; if (c) inp.setRangeText(c, a, b, 'end'); else inp.setRangeText('', a === b ? Math.max(0, a - 1) : a, b, 'end'); inp.focus(); };
    let hints = 0;
    const k = (c, label) => { const b = button(label || c, () => put(c)); if (label === '⌫') b.ariaLabel = 'Delete a letter'; return b; };
    show(title(), qcard(lab('Type this in Hebrew, without vowel marks'), mean(v)),
      h('form', { className: 'col', onsubmit: e => { e.preventDefault(); const t = inp.value.trim(); if (!t) { hint('Type the word first, or press “I don’t know”.'); return; } result(v, norm(t) === norm(v.k), t); } }, inp,
        h('div', { className: 'hekeys', dir: 'ltr' }, ['קראטוןםפ', 'שדגכעיחלךף', 'זסבהנמצתץ'].map((r, i) => h('div', {}, [...r].map(c => k(c)), i === 2 && k('', '⌫'))), h('div', {}, h('span', { className: 'wide' }, k(' ', 'Space')))),
        row(button('I don’t know', () => result(v, false)), button('Hint', () => { hints = Math.min(v.k.length, hints + 1); inp.value = v.k.slice(0, hints); inp.focus(); }), h('button', { type: 'submit', className: 'btn primary' }, 'Check'))));
    inp.focus();
  }
  function write(v) {
    const cv = h('canvas'), ghost = h('span', { lang: 'he', hidden: true }, shown(v)), pad = h('div', { className: 'fc-pad' }, ghost, cv), strokes = [];
    let c, cur = null, id = null, pen = false;
    const seg = (s, i) => { const a = s[Math.max(0, i - 1)], b = s[i]; c.lineWidth = b[2]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + .01, b[1]); c.stroke(); };
    const draw = () => { const r = devicePixelRatio || 1; cv.width = cv.clientWidth * r; cv.height = cv.clientHeight * r; c = cv.getContext('2d'); c.scale(r, r); c.lineCap = 'round'; c.strokeStyle = getComputedStyle(pad).color; for (const s of strokes) s.forEach((_, i) => seg(s, i)); };
    const add = e => { const b = cv.getBoundingClientRect(), evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of evs.length ? evs : [e]) { cur.push([x.clientX - b.left, x.clientY - b.top, settings.usePressure && e.pointerType === 'pen' && e.pressure ? 2.5 + e.pressure * 5 : 4.5]); seg(cur, cur.length - 1); } };
    cv.onpointerdown = e => { if (e.pointerType === 'pen') pen = true; else if (pen && settings.penOnly && e.pointerType === 'touch') return; if (cur) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } cur = []; id = e.pointerId; strokes.push(cur); add(e); run.start(); };
    cv.onpointermove = e => { if (cur && id === e.pointerId) add(e); };
    cv.onpointerup = cv.onpointercancel = e => { if (id === e.pointerId) cur = null; };
    const act = row(button('Clear', () => { strokes.length = 0; cur = null; draw(); }), button('Undo stroke', () => { strokes.pop(); cur = null; draw(); }), button('Trace', () => { ghost.hidden = !ghost.hidden; }),
      primary('Show answer', () => { q.replaceChildren(lab('Compare with your writing'), ...answer(v), listen(v)); act.replaceWith(...grades(v)); auto(v); }));
    const q = qcard(lab('Write this in Hebrew by hand'), mean(v));
    show(title(), q, pad, act);
    if ('ResizeObserver' in window) new ResizeObserver((_, ob) => { if (cv.isConnected) draw(); else ob.disconnect(); }).observe(cv);
    draw();
  }
  /* Matching pairs is a game: it counts as practice, but leaves the review dates alone */
  function match() {
    S.extra = true;
    const set = [], seen = new Set();
    for (const id of S.list) { const v = byId(id); if (v && !seen.has(en(v))) { seen.add(en(v)); set.push(v); if (set.length === 5) break; } }
    if (set.length < 2) { if (S.n) { summary(); return; } stop(); hint('Matching pairs needs at least two words with different meanings.', true); return; }
    S.list = S.list.filter(id => !set.some(v => v.id === id));
    const bad = new Set(), g = h('div', { className: 'choices' }), A = shuffle(set.slice()), B = shuffle(set.slice()); let sel = null, left = set.length;
    const make = (v, side) => {
      const b = button(side ? v.tr : shown(v), () => {
        if (!side) auto(v);
        g.querySelectorAll('.no').forEach(x => x.classList.remove('no'));
        if (!sel || sel.side === side) { if (sel) sel.b.classList.remove('on'); sel = sel && sel.b === b ? null : { b, v, side }; if (sel) b.classList.add('on'); return; }
        const a = sel; sel = null; a.b.classList.remove('on');
        if (a.v !== v) { bad.add(a.v.id); bad.add(v.id); a.b.classList.add('no'); b.classList.add('no'); return; }
        for (const x of [a.b, b]) { x.disabled = true; x.classList.add('ok'); x.prepend('✓ '); }
        const ok = !bad.has(v.id); S.n++; S.done++; if (ok) S.ok++; else S.miss.add(v.id); record(ok);
        if (!--left) { const more = S.list.length > 1; g.after(row(primary(more ? 'Next pairs' : 'Finish', () => (more ? match() : summary())))); }
      }, side ? '' : 'he');
      return b;
    };
    A.forEach((v, i) => g.append(make(v, 0), make(B[i], 1)));
    show(EX.match[0], keys('Tap a Hebrew word, then its meaning.'), g);
  }
  function summary() {
    const s = S; run.finish(); S = run = null; view = 'sum'; App.progressed();
    const fresh = learned.map(byId).filter(v => v && !v.archived), miss = [...s.miss].map(byId).filter(Boolean), p = plan(), more = p.due.length + p.neu.length, names = l => l.map(v => v.k).join(', ');
    const archive = l => { for (const v of l) { v.archived = true; Vocab.touch(v); } Vocab.badge(); };
    const askCard = settings.learned === 'ask' && fresh.length > 0 && h('div', { className: 'card' }, mk('h2', null, `${plural(fresh.length, 'word')} learned`), h('p', { dir: 'auto' }, names(fresh)), mk('p', 'muted', 'Archived words are no longer asked and lose their underline in the text.'),
      row(button('Archive', () => { archive(fresh); askCard.remove(); hint(`${plural(fresh.length, 'word')} archived.`); }), button('Keep reviewing', () => askCard.remove())));
    if (settings.learned === 'auto' && fresh.length) archive(fresh);
    const t = today();
    box.replaceChildren(...[h('div', { className: 'card center' }, mk('h2', null, 'Round finished'),
      mk('p', null, `${plural(s.n, 'answer')}, ${s.n ? Math.round(100 * s.ok / s.n) : 0}% known. Today: ${t.n} of ${settings.cardGoal}.` + (s.extra ? ' Extra practice does not change the review dates.' : '')),
      row(more ? primary('Keep training', () => start('mix', false)) : button('Extra practice', () => start('mix', true)), button('Back to the list', () => { view = ''; Vocab.render(); }, more ? '' : 'primary'), button('Read these words in a text', () => App.suggest(s.ids)))),
    settings.learned === 'auto' && fresh.length > 0 && h('div', { className: 'card', dir: 'auto' }, 'Learned and archived: ' + names(fresh)), askCard,
    miss.length > 0 && h('div', { className: 'card' }, mk('h2', null, 'Words to look at again'), h('ul', { className: 'v-list' }, miss.map(v => h('li', { className: 'v-row' }, h('button', { type: 'button', className: 'v-main', onclick: () => Speech.say(v.word) }, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, shown(v)), mk('span', 'v-tr', v.tr))))))].filter(Boolean));
  }

  /* ---------- pages: starter words, many words, statistics ---------- */
  function page(name, back, ...kids) { view = name; backTo = back; box.replaceChildren(h('div', { className: 'row' }, button('‹ Back', goBack, 'small'), mk('h2', null, name)), ...kids.filter(Boolean)); box.parentElement.scrollTop = 0; }
  function goBack() { const b = backTo; backTo = null; view = ''; if (b) b(); else Vocab.render(); }
  const saved = w => !!Vocab.find(w);
  function starter() {
    page('Starter words', null, mk('p', 'muted', 'Common words by topic. Choose a topic, then tick the words you want.'),
      h('ul', { className: 'v-list' }, STARTER.map(([t, l]) => h('li', { className: 'v-row' }, h('button', { type: 'button', className: 'v-main', onclick: () => topic(t, l) }, mk('span', 'v-tr', t), mk('span', 'muted', `${l.filter(x => saved(x[0])).length} of ${l.length} saved`))))));
  }
  function topic(t, l) {
    const free = l.filter(x => !saved(x[0])), boxes = [];
    const add = primary('Add', async () => {
      const L = free.filter((_, i) => boxes[i].checked), now = Date.now();
      L.forEach(([w, tr], i) => Vocab.put(w, tr, now + i));
      save(); Vocab.mark(); Vocab.badge(); hint(`${plural(L.length, 'word')} added.`); starter();
    });
    const upd = () => { const n = boxes.filter(b => b.checked).length; add.textContent = n ? `Add ${plural(n, 'word')}` : 'Add'; add.disabled = !n; };
    const all = on => { boxes.forEach(b => { b.checked = on; }); upd(); };
    page(t, starter, free.length > 0 && h('div', { className: 'row' }, button('Tick all', () => all(true), 'small'), button('Untick all', () => all(false), 'small'), add),
      h('ul', { className: 'v-list' }, l.map(x => { const i = free.indexOf(x), c = h('input', { type: 'checkbox', disabled: i < 0, checked: i < 0, onchange: upd }); if (i >= 0) boxes[i] = c; return h('li', { className: 'v-row' }, h('label', { className: 'v-main tick' }, c, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, x[0]), mk('span', 'v-tr', x[1]), i < 0 && mk('span', 'muted', 'saved'))); })));
    upd();
  }
  function addMany() {
    const ta = h('textarea', { rows: 8, dir: 'auto', placeholder: 'שלום = hello\nבית', ariaLabel: 'Words to add' }), go = primary('Add', async () => {
      const lines = ta.value.split('\n').filter(l => l.trim()), read = lines.map(l => { const m = l.trim().match(/^([\u0590-\u05FF][\u0590-\u05FF\s"'־-]*?)\s*(?:[=\t,;:–]\s*(.*)|\s-\s(.*))?$/); return m && { w: m[1].trim(), tr: (m[2] || m[3] || '').trim() }; }), good = read.filter(Boolean);
      if (!good.length) { hint('Enter at least one Hebrew word, one on each line.', true); return; }
      go.disabled = true; go.textContent = 'Adding…';
      let n = 0, dup = 0, none = 0;
      for (const r of good) { if (saved(r.w)) { dup++; continue; } const v = Vocab.put(r.w, r.tr); if (!v.tr) await Vocab.fill(v); if (!v.tr) none++; n++; }
      save(); Vocab.mark(); Vocab.badge();
      const bad = lines.filter((_, i) => !read[i]);
      hint(`${plural(n, 'word')} added` + (dup ? `, ${dup} already there` : '') + (none ? `, ${none} without a translation` : '') + (bad.length ? `, ${plural(bad.length, 'line')} not understood` : '') + '.', bad.length > 0);
      if (view !== 'Add many words') return;
      if (bad.length) { ta.value = bad.join('\n'); go.disabled = false; go.textContent = 'Add'; } else goBack();
    });
    page('Add many words', null, h('div', { className: 'card col' }, mk('p', null, 'One word on each line. You can add your own translation after “=”. Without one, it is looked up for you.'), ta, h('div', { className: 'row' }, go)));
    ta.focus();
  }
  function bars(rows) {
    const top = Math.max(1, ...rows.map(r => r[1]));
    return h('div', { className: 'bars' }, rows.flatMap(([l, n, t]) => [mk('span', 'muted', l), h('div', { title: t || `${l}: ${n}` }, h('i', { style: `width:${n ? Math.max(1, 100 * n / top) : 0}%` })), mk('b', null, String(n))]));
  }
  function stats() {
    const a = active(), day = i => (i === 0 ? 'Today' : new Date(dayStart(i)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })), on = i => Vocab.answersOn(dayKey(new Date(dayStart(i))));
    let n = 0, ok = 0; for (let i = 0; i > -30; i--) { const d = on(i); n += d.n; ok += d.ok; }
    const hd = a.filter(hard).sort((x, y) => y.s.l - x.s.l);
    page('Vocabulary statistics', null,
      h('div', { className: 'tiles' }, tile(`${today().n} / ${settings.cardGoal}`, 'answers today'), tile(n ? Math.round(100 * ok / n) + '%' : '–', 'correct, 30 days'), tile(n, 'answers, 30 days'), tile(a.length, 'words')),
      h('div', { className: 'card' }, mk('h2', null, 'Words by level'), bars(['New', 'Learning', 'Reviewing', 'Learned'].map(l => [l, a.filter(v => level(v) === l).length])), mk('p', 'muted', 'A word is learned once its next review is at least 3 weeks away.')),
      h('div', { className: 'card' }, mk('h2', null, 'Reviews coming up'), bars(Array.from({ length: 7 }, (_, i) => [day(i), a.filter(v => v.s && v.s.d < dayStart(i + 1) && (i === 0 || v.s.d >= dayStart(i))).length]))),
      h('div', { className: 'card' }, mk('h2', null, 'Answers in the last 14 days'), bars(Array.from({ length: 14 }, (_, i) => { const d = on(-i); return [day(-i), d.n, `${day(-i)}: ${d.n} answers, ${d.ok} correct`]; }))),
      hd.length > 0 && h('div', { className: 'card' }, mk('h2', null, 'Difficult words'), h('p', { dir: 'auto' }, hd.slice(0, 20).map(v => v.k).join(', ')), button('Practise these', () => { scope = 'hard'; start('mix'); }, 'primary')));
  }

  /* ---------- the box above the list ---------- */
  function panel() {
    const a = active(), p = plan(), n = p.due.length + p.neu.length, srcs = [...new Set(a.map(v => v.src).filter(Boolean))];
    if (scope.startsWith('src:') && !srcs.includes(scope.slice(4))) scope = 'all';
    const groups = [['all', 'All my words'], ['week', 'Saved in the last 7 days'], ['hard', 'Difficult words'], ...srcs.map(s => ['src:' + s, 'From: ' + s])];
    return h('div', { className: 'card col' },
      h('div', { className: 'row between wrap' }, mk('span', null, n ? `${plural(p.due.length, 'word')} to review, ${p.neu.length} new.` : p.all.length ? 'Nothing is due now. Extra practice does not change the review dates.' : a.length ? 'There are no words in this group.' : 'Add words from a text, or start with the starter words.'),
        a.length > 0 && h('select', { ariaLabel: 'Words to train', onchange: e => { scope = e.target.value; Vocab.render(); } }, groups.map(([v, t]) => h('option', { value: v, selected: v === scope }, t)))),
      p.all.length > 0 && h('div', { className: 'row wrap' }, button(n ? 'Start training' : 'Extra practice', () => start('mix'), 'primary')),
      p.all.length > 0 && h('div', { className: 'ex' }, Object.keys(EX).filter(m => m !== 'mix').map(m => { const b = button(EX[m][0], () => start(m), 'small'); b.title = EX[m][1]; return b; })),
      h('div', { className: 'row wrap' }, button('Starter words', starter, 'small quiet'), button('Add many words', addMany, 'small quiet'), button('Vocabulary statistics', stats, 'small quiet')));
  }
  return {
    panel, start, hard, gapOf, stop,
    get busy() { return view !== ''; },
    get run() { return run; },
    pause() { if (run) run.stop(); },
    commit,
    back() { if (S) stop(); else if (view === 'sum') { view = ''; Vocab.render(); } else if (view) goBack(); else return false; return true; },
    key(e) {
      if (!view || e.ctrlKey || e.altKey || e.metaKey) return false;
      if (e.key === 'Enter' || (e.key === ' ' && S)) { const b = [...box.querySelectorAll('.primary')].pop(); if (b && !b.disabled) b.click(); return !!b; }
      const b = S && /^[1-4]$/.test(e.key) && box.querySelector(`[data-key="${e.key}"]`);
      if (b && !b.disabled) b.click();
      return !!b;
    }
  };
})();
