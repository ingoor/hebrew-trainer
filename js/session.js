'use strict';
/* One run = one part of a text in one mode. It has the clock and the letter statistics.
   Saved per skill: progress { id, t: start, last, k: letters, e: wrong, ms, done, run: longest run without a mistake }
   and sessions { id, t, att: { letter: tries }, miss: { letter: { n, inst: { instead: n } } } }, as in the Typing and Writing Trainer. */
const MAX_SESSIONS = 3000, MAX_PROGRESS = 6000;
/* Without a sign of life for this long nobody is practising: the clock stops, and the time since then does not count. */
const IDLE = { type: 30000, write: 60000, read: 120000, cards: 60000 };

class Run {
  constructor(kind, skill) {
    const t = Date.now();
    this.kind = kind; this.skill = skill;                 // skill: type | cursive | print, or null for reading and cards
    this.saved = false; this.streak = 0; this.complete = false;
    this.c = { started: false, running: false, paused: false, acc: 0, since: 0, active: 0 };
    this.p = skill ? { id: newId('p'), t, last: t, k: 0, e: 0, ms: 0, done: false, run: 0 } : { id: newId('r'), t, last: t, ms: 0, kind, w: 0, n: 0, done: false };
    this.s = skill ? { id: newId('s'), t, att: {}, miss: {} } : null;
  }
  /* ----- clock ----- */
  get idle() { return this.c.running && performance.now() - this.c.active > IDLE[this.kind]; }
  get span() { return this.c.running ? (this.idle ? this.c.active : performance.now()) - this.c.since : 0; }
  get ms() { return this.c.acc + this.span; }
  start() {
    if (this.complete) return;
    if (this.idle) this.stop();
    const c = this.c; c.started = true; c.paused = false; c.active = performance.now();
    if (!c.running) { c.running = true; c.since = c.active; }
  }
  stop() { if (!this.c.running) return; this.c.acc += this.span; this.c.running = false; this.keepTime(); }
  pause() { this.stop(); this.c.paused = true; }
  keepTime() { this.p.ms = Math.round(this.ms); if (this.saved) Store.save(this.where); }
  get where() { return this.skill ? 'skill:' + this.skill : 'time'; }
  /* ----- letters ----- */
  attempt(expected, got, ok) {
    const s = this.s, p = this.p;
    s.att[expected] = (s.att[expected] || 0) + 1;
    if (!ok) this.miss(expected, got);
    p.k++; if (!ok) p.e++;
    this.streak = ok ? this.streak + 1 : 0;
    p.run = Math.max(p.run, this.streak);
    this.keep();
  }
  miss(expected, got) { const m = this.s.miss[expected] || (this.s.miss[expected] = { n: 0, inst: {} }); m.n++; m.inst[got] = (m.inst[got] || 0) + 1; }
  /* The last check of a letter is turned round: "I wrote it right" / "It was wrong" */
  flip(expected, got, toOk) {
    const p = this.p, m = this.s.miss[expected];
    if (toOk) {
      if (m && m.n > 0) { m.n--; if (m.inst[got] && !--m.inst[got]) delete m.inst[got]; if (!m.n) delete this.s.miss[expected]; }
      p.e = Math.max(0, p.e - 1); this.streak++; p.run = Math.max(p.run, this.streak);
    } else { this.miss(expected, got); p.e++; this.streak = 0; }
    this.keep();
  }
  /* The run is stored from its first letter on (reading: from its first counted seconds on). */
  keep() {
    this.p.last = Date.now(); this.p.ms = Math.round(this.ms);
    if (!this.saved) {
      this.saved = true;
      if (this.skill) {
        const d = skillData(this.skill);
        d.progress.push(this.p); d.sessions.push(this.s);
        while (d.progress.length > MAX_PROGRESS) d.progress.shift();
        foldSessions(d);
      } else { data.time.push(this.p); while (data.time.length > MAX_PROGRESS) data.time.shift(); }
    }
    Store.save(this.where);
  }
  finish() { this.stop(); this.complete = true; this.p.done = true; this.keep(); }
}
/* Beyond the limit the oldest sessions are added together. Copied ones (o) go into `old`, which copying again replaces. */
function foldSessions(d) {
  while (d.sessions.length > MAX_SESSIONS) {
    const s = d.sessions.shift(), agg = s.o ? (d.old = d.old || emptyAgg()) : d.archive;
    mergeInto(agg, s); agg.count = (agg.count || 0) + 1;
    if (!s.o) d.foldT = Math.max(d.foldT, s.t);
  }
}
function mergeInto(agg, s) {
  for (const [c, n] of Object.entries(s.att || {})) agg.att[c] = (agg.att[c] || 0) + n;
  for (const [c, m] of Object.entries(s.miss || {})) {
    const a = agg.miss[c] || (agg.miss[c] = { n: 0, inst: {} });
    a.n += m.n;
    for (const [t, k] of Object.entries(m.inst || {})) a.inst[t] = (a.inst[t] || 0) + k;
  }
}
/* Starts the statistics of a skill again. data.wiped says when, so that synced devices drop what is older */
function resetSkill(skill, what) {
  const d = skillData(skill), now = Date.now();
  if (what === 'letters') { d.sessions = []; d.archive = emptyAgg(); d.old = null; d.foldT = 0; data.wiped[skill + '.letters'] = now; } else {
    d.progress = []; data.wiped[skill + '.progress'] = now;
    for (const b of Object.keys(data.badges)) if (b.startsWith(skill + '.')) delete data.badges[b];
  }
  Store.save('skill:' + skill, 'badges', 'wiped');
}
