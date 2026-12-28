'use strict';
/* Statistics (letters of one skill) and Progress (streak, goal and badges shared by all modes; rating, bests and charts per skill).
   Rating, records and charts are those of the Typing and Writing Trainer. */
const Progress = (() => {
  const GRAPH = 30, LEVELS = [[0, 'Beginner'], [20, 'Learner'], [40, 'Intermediate'], [60, 'Advanced'], [80, 'Expert']];
  const tsOf = p => p.last || p.t, num = v => Math.round(v).toLocaleString('en-US'), pct = v => Math.round(v * 100) + '%';
  const accOf = p => (p.k ? (p.k - p.e) / p.k : 0), lpmOf = p => (p.ms && p.ms >= 5000 ? (p.k - p.e) / (p.ms / 60000) : null);
  const countedOf = skill => skillData(skill).progress.filter(p => p.k >= SKILLS[skill].min);
  const skillNames = Object.keys(SKILLS);

  /* ---------- letters ---------- */
  function letterWindow(skill, n) {
    const d = skillData(skill), agg = emptyAgg(), ss = d.sessions;
    if (!n) { mergeInto(agg, d.archive); if (d.old) mergeInto(agg, d.old); }
    for (let i = n ? Math.max(0, ss.length - n) : 0; i < ss.length; i++) mergeInto(agg, ss[i]);
    return agg;
  }
  const span = () => (settings.historySessions === 'all' ? null : +settings.historySessions);
  const letters = skill => letterWindow(skill, span());
  function grade(agg, L) {
    const att = agg.att[L] || 0, miss = (agg.miss[L] && agg.miss[L].n) || 0, rate = att ? miss / att : 0;
    return { cls: att < 5 ? 'h-none' : rate < 0.05 ? 'h-good' : rate < 0.15 ? 'h-warn' : 'h-bad', text: `${LETTER_EN[L]}: ${miss} wrong of ${plural(att, 'try').replace('trys', 'tries')}`, att, rate };
  }
  const mastered = skill => { const w = letterWindow(skill, 10); return HEB_LETTERS.every(L => (w.att[L] || 0) >= 5 && ((w.miss[L] && w.miss[L].n) || 0) / w.att[L] < 0.05); };

  /* ---------- one skill ---------- */
  function aggregate(list) {
    let k = 0, e = 0, ck = 0, ms = 0;
    for (const p of list) { k += p.k; e += p.e; if (lpmOf(p) != null) { ck += p.k - p.e; ms += p.ms; } }
    return { k, acc: k ? (k - e) / k : null, lpm: ms ? ck / (ms / 60000) : null };
  }
  /* 70% accuracy (80% = 0 points, 100% = full), 30% speed, over the last 5 rated sessions */
  function rating(skill, counted) {
    const recent = counted.slice(-5);
    if (!recent.length) return null;
    const a = aggregate(recent), acc = clamp((a.acc - 0.8) / 0.2, 0, 1), spd = a.lpm == null ? null : clamp(a.lpm / SKILLS[skill].full, 0, 1);
    return { score: Math.round(100 * (spd == null ? acc : 0.7 * acc + 0.3 * spd)), acc: a.acc, lpm: a.lpm, n: recent.length };
  }
  function levelOf(score) {
    let i = 0; LEVELS.forEach(([min], j) => { if (score >= min) i = j; });
    const lo = LEVELS[i][0], next = LEVELS[i + 1];
    return { name: LEVELS[i][1], next: next && next[1], toNext: next ? next[0] - score : 0, frac: (score - lo) / ((next ? next[0] : 100) - lo) };
  }
  function records(counted) {
    let fast = null, acc = null, run = null;
    for (const p of counted) {
      const l = lpmOf(p), a = accOf(p);
      if (l != null && (!fast || l > fast.v)) fast = { v: l, t: tsOf(p) };
      if (!acc || a > acc.v || (a === acc.v && p.k > acc.k)) acc = { v: a, k: p.k, t: tsOf(p) };
      if (p.run != null && (!run || p.run > run.v)) run = { v: p.run, t: tsOf(p) };
    }
    return { fast, acc, run };
  }
  /* What the card adds after a finished part */
  function feedback(skill, p) {
    const min = SKILLS[skill].min;
    if (p.k < min) return [`Parts with at least ${min} letters count for your rating and records.`];
    const prev = countedOf(skill).filter(x => x !== p);
    if (!prev.length) return ['Your first rated part. Keep going to see your progress.'];
    const out = [], before = records(prev), l = lpmOf(p), a = accOf(p), avg = aggregate(prev.slice(-5));
    if (l != null && before.fast && l > before.fast.v) out.push(`New record: your fastest part (${Math.round(l)} letters/min).`);
    if (a > before.acc.v) out.push(`New record: your most accurate part (${pct(a)}).`);
    if (before.run && p.run > before.run.v) out.push(`New record: ${p.run} letters in a row without a mistake.`);
    if (l != null && avg.lpm != null) { const d = Math.round(l - avg.lpm); out.push(d > 0 ? `${d} letters/min faster than your recent average.` : d < 0 ? `${-d} letters/min slower than your recent average.` : 'Right on your recent average speed.'); }
    if (avg.acc != null) { const d = Math.round((a - avg.acc) * 100); if (d) out.push(`Accuracy ${Math.abs(d)}% ${d > 0 ? 'above' : 'below'} your recent average.`); }
    if (p.e === 0) out.push('No mistakes at all!');
    return out;
  }

  /* ---------- all modes together ---------- */
  /* A day counts for the streak with one rated letter session, a minute of reading, or a flashcard answer */
  function activeDays() {
    const days = new Set(), read = new Map();
    for (const s of skillNames) for (const p of countedOf(s)) days.add(dayIndex(tsOf(p)));
    for (const p of data.time) { const d = dayIndex(tsOf(p)); if (p.kind === 'cards') { if (p.n > 0) days.add(d); } else read.set(d, (read.get(d) || 0) + p.ms); }
    for (const [d, ms] of read) if (ms >= 60000) days.add(d);
    for (const src of [data.answers, data.oldAnswers]) for (const [k, a] of Object.entries(src)) if (a && a.n > 0) { const [y, m, d] = k.split('-'); days.add(dayIndex(+new Date(+y, m - 1, +d, 12))); }
    return days;
  }
  function streaks() {
    const set = activeDays(), days = [...set].sort((a, b) => a - b), today = dayIndex(Date.now());
    let best = 0, run = 0, prev = null, cur = 0;
    for (const d of days) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    for (let d = set.has(today) ? today : today - 1; set.has(d); d--) cur++;
    return { cur, best, today: set.has(today) };
  }
  /* Practice time per mode between two days */
  function times(from, to) {
    const t = { read: 0, type: 0, write: 0, cards: 0 }, add = (k, p) => { const d = dayIndex(tsOf(p)); if (d >= from && d <= to) t[k] += p.ms || 0; };
    for (const s of skillNames) for (const p of skillData(s).progress) add(s === 'type' ? 'type' : 'write', p);
    for (const p of data.time) add(p.kind === 'cards' ? 'cards' : 'read', p);
    return { ...t, all: t.read + t.type + t.write + t.cards };
  }
  function facts() {
    const today = dayIndex(Date.now()), skills = {};
    let sessions = data.time.filter(p => p.done || p.ms >= 60000).length, done = data.time.some(p => p.kind === 'read' && p.done), perfect = false;
    for (const s of skillNames) {
      const counted = countedOf(s);
      sessions += counted.length;
      if (skillData(s).progress.some(p => p.done)) done = true;
      if (counted.some(p => p.done && !p.e)) perfect = true;
      skills[s] = { counted, rec: records(counted), sc: rating(s, counted) };
    }
    const ms = times(today, today).all, texts = settings.goalType === 'texts', target = texts ? settings.goalTexts : settings.goalMinutes;
    const have = texts ? [...skillNames.flatMap(s => skillData(s).progress), ...data.time.filter(p => p.kind === 'read')].filter(p => p.done && dayIndex(tsOf(p)) === today).length : Math.floor(ms / 60000);
    const goal = { ms, have, target, reached: have >= target, unit: texts ? 'texts' : 'min', long: texts ? 'finished parts and texts' : 'minutes', frac: texts ? have / target : ms / 60000 / target };
    return { skills, sessions, done, perfect, st: streaks(), goal, total: times(-1, 9e9).all, three: data.texts.some(x => x.did && x.did.read && x.did.type && x.did.write) };
  }
  const SHARED = [
    ['first', 'First text', 'Finish a part or a text', F => F.done], ['perfect', 'Perfect', 'Finish a rated part without a single mistake', F => F.perfect],
    ['three', 'Three ways', 'Read, type and write the same text', F => F.three], ['s10', '10 sessions', 'Practise 10 times, in any mode', F => F.sessions >= 10], ['s50', '50 sessions', 'Practise 50 times, in any mode', F => F.sessions >= 50],
    ['streak3', '3-day streak', 'Practise 3 days in a row', F => F.st.best >= 3], ['streak7', '7-day streak', 'Practise 7 days in a row', F => F.st.best >= 7], ['goal', 'Goal getter', 'Reach your daily goal', F => F.goal.reached],
    ['hour', 'Marathon', '1 hour of practice in total', F => F.total >= 3600000]
  ].map(([id, name, need, test]) => ({ id, name, need, test, group: 'All modes' }));
  const perSkill = skill => {
    const [a, b] = skill === 'type' ? [60, 120] : [10, 20], S = F => F.skills[skill];
    return [['acc95', 'Sharpshooter', '95% accuracy in a rated part', F => S(F).rec.acc && S(F).rec.acc.v >= 0.95], ['spd' + a, skill === 'type' ? 'Quick fingers' : 'Steady pen', `${a} letters/min in a rated part`, F => S(F).rec.fast && S(F).rec.fast.v >= a],
      ['spd' + b, skill === 'type' ? 'Rocket' : 'Flying pen', `${b} letters/min in a rated part`, F => S(F).rec.fast && S(F).rec.fast.v >= b], ['master', 'Letter master', 'All 27 letters under 5% wrong (last 10 sessions, 5 tries each)', () => mastered(skill)],
      ['expert', 'Expert', 'Reach a rating of 80', F => S(F).sc && S(F).sc.score >= 80]].map(([id, name, need, test]) => ({ id: `${skill}.${id}`, name, need, test, group: SKILLS[skill].name }));
  };
  const BADGES = [...SHARED, ...skillNames.flatMap(perSkill)];
  /* Gives out new badges; returns what to tell the user */
  let goalWas = null;
  function check() {
    const F = facts(), fresh = BADGES.filter(b => !data.badges[b.id] && b.test(F)), msgs = [];
    for (const b of fresh) data.badges[b.id] = Date.now();
    if (fresh.length) Store.save('badges');
    if (F.goal.reached && goalWas === false) msgs.push('Daily goal reached.');
    goalWas = F.goal.reached;
    if (fresh.length) msgs.push('Badge earned: ' + fresh.map(b => b.name + (b.group === 'All modes' ? '' : ` (${b.group.toLowerCase()})`)).join(', ') + '.');
    return { msgs, F };
  }

  /* ---------- screens ---------- */
  const skillPicker = redraw => h('div', { className: 'seg', role: 'group', ariaLabel: 'Skill' }, shownSkills().map(s => { const b = button(SKILLS[s].name, () => { data.ui.skill = s; Store.save('ui'); redraw(); }); b.setAttribute('aria-pressed', data.ui.skill === s); return b; }));
  const charLabel = c => (c === ' ' ? 'Space' : c === '\n' ? 'Enter' : null);
  function missList(agg) {
    const items = Object.entries(agg.miss).filter(([, m]) => m.n > 0).map(([ch, m]) => { const tries = Math.max(agg.att[ch] || 0, m.n); return { ch, n: m.n, tries, rate: m.n / tries, inst: m.inst || {} }; })
      .sort((a, b) => b.rate - a.rate || b.n - a.n || a.ch.localeCompare(b.ch, 'he'));
    if (!items.length) return mk('p', 'muted', 'No wrong letters.');
    return h('ul', { className: 'miss' }, items.map(it => {
      const inst = Object.entries(it.inst).sort((a, b) => b[1] - a[1]).flatMap(([t, n], i) => [i ? ', ' : '', mk('bdi', null, charLabel(t) || t), ` ${n}×`]);
      return h('li', {}, h('span', { className: 'm-char', lang: 'he' }, charLabel(it.ch) || it.ch), h('span', {}, h('span', { className: 'm-count' }, `${it.n} of ${it.tries} wrong (${pct(it.rate)})`), inst.length > 0 && h('span', { className: 'muted m-inst' }, 'instead: ', ...inst)));
    }));
  }
  function renderStats() {
    const run = App.run, cur = run && run.saved && run.skill === data.ui.skill && Object.keys(run.s.att).length ? run.s : null;
    const skill = data.ui.skill, d = skillData(skill), agg = letters(skill), all = settings.historySessions === 'all', use = skill === 'type' ? null : SCRIPTS[skill];
    const grid = h('ul', { className: 'heatgrid' }, ALPHABET_TEXT.split(' ').map(L => {
      const g = grade(agg, L), li = h('li', { className: 'hg ' + g.cls, title: g.text }, h('span', { className: 'hg-print', lang: 'he' }, L), h('span', { className: 'hg-pct' }, g.att ? `${pct(g.rate)} of ${g.att}` : 'no tries'));
      if (use) li.prepend(inkSvg(use[L].map(f => { const s = []; for (let i = 0; i < f.length; i += 2) s.push([f[i], f[i + 1]]); return s; }), 'hg-ink', 12));
      return li;
    }));
    const pick = h('select', { ariaLabel: 'Sessions', onchange: e => { settings.historySessions = e.target.value; saveSettings(); renderStats(); } }, CHOICES.historySessions.map(v => h('option', { value: v, selected: v === settings.historySessions }, v === 'all' ? 'All sessions' : `Last ${v} sessions`)));
    $('statsBox').replaceChildren(...[h('div', { className: 'row between wrap' }, skillPicker(renderStats), pick),
      h('div', { className: 'card' }, mk('h2', null, 'Letters at a glance'), grid, h('p', { className: 'legend muted' }, mk('span', 'lg h-good', 'under 5% wrong'), mk('span', 'lg h-warn', '5 to 15%'), mk('span', 'lg h-bad', 'over 15%'), mk('span', 'lg h-none', 'fewer than 5 tries'))),
      cur && h('div', { className: 'card' }, mk('h2', null, 'Wrong letters, this session'), missList(cur)),
      h('div', { className: 'card' }, mk('h2', null, all ? 'Wrong letters since the start' : `Wrong letters, last ${settings.historySessions} sessions`), missList(agg)),
      !all && (d.sessions.length > +settings.historySessions || d.archive.count || d.old) && h('details', { className: 'card' }, mk('summary', null, 'Wrong letters since the start'), missList(letterWindow(skill, null)))].filter(Boolean));
  }
  const kv = rows => h('ul', { className: 'kv' }, rows.map(([k, v, sub]) => h('li', {}, mk('span', 'kv-k', k), mk('span', 'kv-v', v), sub && mk('span', 'kv-sub muted', sub))));
  const meter = f => h('div', { className: 'meter' }, h('i', { style: `width:${Math.round(100 * clamp(f, 0, 1))}%` }));
  function delta(now, before, unit, f = 1) {
    if (now == null || before == null) return 'no data for the 7 days before';
    const d = Math.round((now - before) * f);
    return !d ? 'same as the 7 days before' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${unit} ${d > 0 ? 'more' : 'less'} than the 7 days before`;
  }
  function render() {
    const { F } = check(), skill = data.ui.skill, K = F.skills[skill], sc = K.sc, lv = sc && levelOf(sc.score), today = dayIndex(Date.now()), t = times(today, today), w = times(today - 6, today), b = times(today - 13, today - 7);
    const NAMES = { read: 'Read', type: 'Type', write: 'Write', cards: 'Flashcards' }, min = SKILLS[skill].min;
    const week = K.counted.filter(p => dayIndex(tsOf(p)) >= today - 6), before = K.counted.filter(p => { const d = dayIndex(tsOf(p)); return d >= today - 13 && d < today - 6; }), wa = aggregate(week), wb = aggregate(before), r = K.rec, all = skillData(skill).progress;
    const badge = x => { const on = data.badges[x.id]; return h('li', { className: 'bdg' + (on ? ' on' : ''), title: x.need }, mk('span', 'b-icon', on ? '★' : '☆'), h('span', {}, mk('b', null, x.name), mk('span', 'muted', on ? 'Earned ' + fmtDate(on) : x.need))); };
    const shown = shownSkills(), list = BADGES.filter(x => shown.includes(x.id.split('.')[0]) || !SKILLS[x.id.split('.')[0]]), groups = [...new Set(list.map(x => x.group))];
    const charts = h('div', { className: 'charts', id: 'charts' }, h('figure', {}, mk('figcaption', null, 'Accuracy'), h('div', { id: 'chartAcc' })), h('figure', {}, mk('figcaption', null, 'Speed (letters/min)'), h('div', { id: 'chartSpd' })), h('div', { id: 'chartTip', hidden: true }));
    $('progressBox').replaceChildren(
      h('div', { className: 'cols' },
        h('div', { className: 'card' }, mk('h2', null, 'Streak'), mk('p', 'big', plural(F.st.cur, 'day')), mk('p', 'muted', (F.st.today ? 'You practised today.' : F.st.cur ? 'Practise today to keep it going.' : 'Practise today to start a streak.') + ` Best: ${plural(F.st.best, 'day')}.`)),
        h('div', { className: 'card' }, mk('h2', null, 'Goal today'), mk('p', 'big', `${F.goal.have} of ${F.goal.target} ${F.goal.unit}`), meter(F.goal.frac), mk('p', 'muted', F.goal.reached ? 'Reached ✓' : `${F.goal.target - F.goal.have} ${F.goal.unit === 'min' ? 'min' : 'finished parts or texts'} to go, in any mode.`)),
        h('div', { className: 'card' }, mk('h2', null, 'Practice time'), h('table', { className: 'tbl' }, h('tr', {}, ['', 'Today', '7 days'].map(x => mk('th', null, x))), Object.entries(NAMES).map(([k, n]) => h('tr', {}, mk('td', null, n), mk('td', null, fmtDur(t[k])), mk('td', null, fmtDur(w[k])))), h('tr', { className: 'sum' }, mk('td', null, 'All'), mk('td', null, fmtDur(t.all)), mk('td', null, fmtDur(w.all)))),
          b.all > 0 && mk('p', 'muted', delta(w.all, b.all, ' min', 1 / 60000)))),
      ...[Review.history()].filter(Boolean),
      h('div', { className: 'row' }, skillPicker(render)),
      h('div', { className: 'cols' },
        h('div', { className: 'card' }, mk('h2', null, 'Rating: ' + SKILLS[skill].name.toLowerCase()), h('p', { className: 'big' }, sc ? String(sc.score) : '–', sc && mk('small', null, lv.name)), meter(sc ? lv.frac : 0),
          mk('p', 'muted', sc ? (lv.next ? `${plural(lv.toNext, 'point')} to ${lv.next}. ` : 'Top level. ') + `Last ${plural(sc.n, 'rated session')}: ${pct(sc.acc)} accuracy${sc.lpm == null ? '' : `, ${Math.round(sc.lpm)} letters/min`}.` : `A session with at least ${min} letters gives your first rating.`)),
        h('div', { className: 'card' }, mk('h2', null, 'Last 7 days'), kv([['Accuracy', wa.acc == null ? '–' : pct(wa.acc), delta(wa.acc, wb.acc, '%', 100)], ['Speed', wa.lpm == null ? '–' : `${Math.round(wa.lpm)} letters/min`, delta(wa.lpm, wb.lpm, '')]])),
        h('div', { className: 'card' }, mk('h2', null, 'Personal bests'), kv([['Fastest', r.fast ? `${Math.round(r.fast.v)} letters/min` : '–', r.fast && fmtDate(r.fast.t)], ['Most accurate', r.acc ? pct(r.acc.v) : '–', r.acc && fmtDate(r.acc.t)], ['Longest run without a mistake', r.run ? plural(r.run.v, 'letter') : '–', r.run && fmtDate(r.run.t)]]),
          mk('p', 'muted', `${num(all.reduce((a, p) => a + p.k, 0))} letters ${SKILLS[skill].verb} in ${plural(all.length, 'session')}.`))),
      h('div', { className: 'card' }, mk('h2', null, `Last ${GRAPH} rated sessions`), charts, h('details', {}, mk('summary', null, 'As a table'), h('div', { className: 'scroll', id: 'chartTable' }))),
      h('div', { className: 'card' }, mk('h2', null, `Badges (${list.filter(x => data.badges[x.id]).length} of ${list.length})`), groups.map(g => [mk('h3', null, g), h('ul', { className: 'badges' }, list.filter(x => x.group === g).map(badge))]).flat()));
    renderCharts();
  }

  /* ---------- charts: accuracy and speed, sharing the session axis ---------- */
  let points = [], drawnWidth = 0;
  function renderCharts() {
    const skill = data.ui.skill, all = skillData(skill).progress, none = `No rated sessions yet (at least ${SKILLS[skill].min} letters).`;
    if (!$('chartAcc')) return;
    drawnWidth = $('charts').clientWidth;
    points = countedOf(skill).slice(-GRAPH).map(p => ({ p, no: all.indexOf(p) + 1, acc: accOf(p) * 100, lpm: lpmOf(p) }));
    draw($('chartAcc'), points.map(d => d.acc), { label: 'Accuracy per session', fmt: v => Math.round(v) + '%', empty: none, domain: v => [Math.max(0, Math.min(80, Math.floor((Math.min(...v) - 2) / 10) * 10)), 100] });
    draw($('chartSpd'), points.map(d => d.lpm), { label: 'Speed per session', fmt: v => String(Math.round(v)), empty: none, domain: v => [0, Math.max(SKILLS[skill].full / 3, Math.ceil(Math.max(...v) * 1.15 / 20) * 20)] });
    $('chartTable').replaceChildren(points.length ? h('table', { className: 'tbl' }, h('tr', {}, ['Session', 'Date', 'Letters', 'Accuracy', 'Letters/min', 'Finished'].map(x => mk('th', null, x))),
      points.slice().reverse().map(d => h('tr', {}, [d.no, fmtDateTime(tsOf(d.p)), num(d.p.k), pct(d.acc / 100), d.lpm == null ? '–' : Math.round(d.lpm), d.p.done ? 'yes' : 'no'].map(v => mk('td', null, String(v)))))) : mk('p', 'muted', none));
  }
  function draw(box, vals, o) {
    box.replaceChildren(); box._geo = null;
    const known = vals.filter(v => v != null);
    if (!known.length) { box.append(mk('p', 'muted', o.empty)); return; }
    const W = Math.max(240, box.clientWidth || 400), H = 170, m = { l: 38, r: 44, t: 12, b: 24 }, n = vals.length;
    let [y0, y1] = o.domain(known);
    const raw = (y1 - y0) / 4 || 1, pow = 10 ** Math.floor(Math.log10(raw)), f = raw / pow, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
    y1 = y0 + Math.ceil((y1 - y0) / step) * step;
    const x = i => m.l + (n === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (n - 1)), y = v => m.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.label }), text = (s, a) => { const t = svgEl('text', a); t.textContent = s; svg.append(t); };
    for (let v = y0; v <= y1 + step / 1000; v += step) { svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'grid' })); text(o.fmt(v), { x: m.l - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }); }
    for (const i of new Set([0, Math.floor((n - 1) / 2), n - 1])) text('#' + points[i].no, { x: x(i), y: H - 6, class: 'axis', 'text-anchor': n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' });
    let d = '', pen = false;
    vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
    svg.append(svgEl('path', { d, class: 'line' }));
    vals.forEach((v, i) => { if (v != null && vals[i - 1] == null && vals[i + 1] == null && i !== n - 1) svg.append(svgEl('circle', { cx: x(i), cy: y(v), r: 3, class: 'dot' })); });
    let li = n - 1; while (li >= 0 && vals[li] == null) li--;
    svg.append(svgEl('circle', { cx: x(li), cy: y(vals[li]), r: 4, class: 'dot' })); text(o.fmt(vals[li]), { x: x(li) + 8, y: y(vals[li]) + 4, class: 'direct' });
    const cross = svgEl('line', { y1: m.t, y2: H - m.b, class: 'cross', visibility: 'hidden' }), dot = svgEl('circle', { r: 4, class: 'dot', visibility: 'hidden' }), hit = svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
    svg.append(cross, dot, hit); box.append(svg);
    box._geo = { x, y, vals, cross, dot };
    hit.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width; hover(n === 1 ? 0 : clamp(Math.round((px - m.l) / ((W - m.l - m.r) / (n - 1))), 0, n - 1), e); });
    hit.addEventListener('pointerleave', () => { for (const g of geos()) { g.cross.setAttribute('visibility', 'hidden'); g.dot.setAttribute('visibility', 'hidden'); } $('chartTip').hidden = true; });
  }
  const geos = () => [$('chartAcc'), $('chartSpd')].map(b => b._geo).filter(Boolean);
  function hover(i, e) {
    for (const g of geos()) {
      g.cross.setAttribute('x1', g.x(i)); g.cross.setAttribute('x2', g.x(i)); g.cross.setAttribute('visibility', 'visible');
      const v = g.vals[i];
      g.dot.setAttribute('visibility', v == null ? 'hidden' : 'visible');
      if (v != null) { g.dot.setAttribute('cx', g.x(i)); g.dot.setAttribute('cy', g.y(v)); }
    }
    const d = points[i], tip = $('chartTip'), r = $('charts').getBoundingClientRect();
    tip.replaceChildren(mk('b', null, `${Math.round(d.acc)}% accuracy, ${d.lpm == null ? 'speed not measured' : Math.round(d.lpm) + ' letters/min'}`), mk('span', null, `Session ${d.no}, ${fmtDateTime(tsOf(d.p))}, ${plural(d.p.k, 'letter')}`));
    tip.hidden = false;
    tip.style.left = clamp(e.clientX - r.left + 14, 0, Math.max(0, r.width - tip.offsetWidth)) + 'px';
    tip.style.top = Math.max(0, e.clientY - r.top - tip.offsetHeight - 12) + 'px';
  }
  window.addEventListener('resize', () => requestAnimationFrame(() => { const c = $('charts'); if (c && c.clientWidth && c.clientWidth !== drawnWidth) renderCharts(); }));

  return { letters, grade, feedback, check, facts, render, renderStats, records, countedOf, BADGES, accOf, lpmOf };
})();
