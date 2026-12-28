'use strict';
/* Optional sync between devices. Without it the app is complete, and nothing here does or says anything.
   The central copy is a Google Sheet of the user, with books and pages in a Drive folder; the script is in the folder google-sheet.
   Every record is { y: kind, i: name, g: { group: [changed (ms), value] } }, and in each group the latest change counts.
   data.sync: { id, key: script address and secret, uid, rev: sheet and last state seen, seen: { kind: { 'name\tgroup': 'changed fingerprint' } }: what
   the sheet has, dirty: { kind: 1 } to be compared, off: clock difference, at, fullAt, err, url, folder }.
   So no other code has to say what it changed: Store.save names the kind, and the comparison finds the records.
   The address and the key are secret: they are never in a backup, in the address bar or in this repository. */
const Sync = (() => {
  const LINK = /#sync=([\w-]{20,200})\.(\w{16,100})\s*$/;
  const MIN = 6e4, LONG = 8000, BATCH = 1200, BATCH_SIZE = 1.5e6, EARLIEST = 3e12;
  let timer = 0, due = 0, running = false, moving = false, again = false, applying = false, wait = MIN, panelEl = null, got = null;
  const stuck = new Set(), z = () => data.sync, now = () => Date.now();

  /* ---------- this device ---------- */
  const dev = () => {
    let d = null; try { d = localStorage.getItem('hebrew-trainer.dev'); } catch (_) { /* ignore */ }
    if (!d) {
      const u = navigator.userAgent;
      d = (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : 'Computer') + '-' + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem('hebrew-trainer.dev', d); } catch (_) { /* ignore */ }
    }
    return d;
  };

  /* ---------- the kinds of records ----------
     all(put): calls put(name, group, changed or 0, value) for everything on this device. set(name, group, value, changed): takes over one group. */
  const P = ['st', 'p', 'd', 'i', 'e', 'n', 'l', 'x'], obj = v => !!v && typeof v === 'object' && !Array.isArray(v), str = v => (typeof v === 'string' ? v : '');
  const MODE = { r: 'read', a: 'type', w: 'write' };
  const long = x => !!x.kind || (x.text || '').length > LONG;                  // the content goes to Drive, not into the sheet
  const synced = x => !x.front && x.src !== 'example';
  const putSorted = (list, v, t) => { let i = list.length; while (i > 0 && t(list[i - 1]) > t(v)) i--; list.splice(i, 0, v); };
  /* Replaces the record with the same id; the one that is being practised now stays */
  function putRecord(list, v, t) {
    const i = list.findIndex(x => x.id === v.id), r = App.run;
    if (i < 0) putSorted(list, v, t); else if (!r || (list[i] !== r.p && list[i] !== r.s)) list[i] = v;
  }
  const KINDS = {
    r: { keys: ['wiped'],
      all(put) { for (const [k, t] of Object.entries(data.wiped)) put(k, 'd', t, 1); },
      set(k, g, v, u) {
        const [skill, what] = k.split('.'); if (!SKILLS[skill] || (data.wiped[k] || 0) >= u) return;
        const d = skillData(skill); data.wiped[k] = u;
        if (what === 'letters') { d.sessions = d.sessions.filter(s => s.t > u); if (d.foldT <= u) { d.archive = emptyAgg(); d.foldT = 0; } d.old = null; }
        else { d.progress = d.progress.filter(p => p.t > u); for (const b in data.badges) if (b.startsWith(skill + '.') && data.badges[b] <= u) delete data.badges[b]; }
        Store.save('skill:' + skill, 'badges');
      } },
    w: { keys: ['vocab', 'gone'],
      all(put) {
        for (const v of data.vocab) {
          put(v.k, 'w', v.u || v.added || 1, [v.word, v.tr || '', v.note || '', v.ctx || '', v.src || '', v.archived ? 1 : 0, v.added || 1]);
          put(v.k, 's', v.su || 1, v.s ? Object.fromEntries(P.map(f => [f, +v.s[f] || 0])) : null, !v.s);
          if (v.pr) put(v.k, 'p', v.pr.last || 1, [v.pr.type || 0, v.pr.cursive || 0, v.pr.print || 0]);
        }
        const have = new Set(data.vocab.map(v => v.k)); for (const [k, t] of Object.entries(data.gone)) if (!have.has(k)) put(k, 'w', t, null);
      },
      set(k, g, v, u) {
        let e = data.vocab.find(x => x.k === k);
        if (g === 'w') {
          if (!v) { if (e) data.vocab = data.vocab.filter(x => x !== e); data.gone[k] = u; return; }
          if (!Array.isArray(v) || !str(v[0])) return;
          delete data.gone[k];
          if (!e) { e = { id: newId('v'), k }; data.vocab.push(e); }
          e.word = v[0]; e.tr = str(v[1]); e.archived = !!v[5]; e.added = +v[6] || Date.now(); e.u = u;
          ['note', 'ctx', 'src'].forEach((f, i) => { if (str(v[i + 2])) e[f] = v[i + 2]; else delete e[f]; });
        } else if (!e) return;
        else if (g === 's') { e.su = u; if (obj(v) && P.every(f => Number.isFinite(v[f]))) e.s = Object.fromEntries(P.map(f => [f, v[f]])); else delete e.s; }
        else if (Array.isArray(v)) e.pr = { ...(v[0] && { type: v[0] }), ...(v[1] && { cursive: v[1] }), ...(v[2] && { print: v[2] }), last: u };
      } },
    t: { keys: ['texts', 'goneTexts'],
      all(put) {
        for (const x of data.texts) if (synced(x)) {
          put(x.id, 'm', x.t, { src: x.src, ...(x.kind && { kind: x.kind }), ...(x.title && { title: x.title }), ...(x.name && { name: x.name }), ...(x.url && { url: x.url }), ...(x.n && { n: x.n }), ...(long(x) || x.away ? { long: 1 } : { x: x.text }) });
          for (const [g, m] of Object.entries(MODE)) if (x.place[m] != null) put(x.id, g, (x.pt && x.pt[m]) || 1, [x.place[m], x.sec && x.sec[m] != null ? x.sec[m] : null]);
          if (x.did) put(x.id, 'd', 0, Object.keys(x.did).sort().reduce((o, k) => ({ ...o, [k]: 1 }), {}));
        }
        for (const [id, t] of Object.entries(data.goneTexts)) if (!Texts.find(id)) put(id, 'm', t, null);
      },
      set(id, g, v, u) {
        let x = Texts.find(id);
        if (g === 'm') {
          if (!v) { data.goneTexts[id] = u; if (x) { data.texts = data.texts.filter(o => o !== x); Store.doc.del(id); } return; }
          if (!obj(v)) return;
          delete data.goneTexts[id];
          if (x) {                                                               // the same text: take over what was changed, but never lose the formatting
            x.t = u; if (x.kind && !v.kind) return;
            if (Texts.SOURCES[v.src]) x.src = v.src;
            if (['html', 'epub', 'pdf'].includes(v.kind)) x.kind = v.kind;
            for (const f of ['title', 'name', 'url']) if (str(v[f])) x[f] = v[f]; else delete x[f];
            if (+v.n > 0) x.n = +v.n;
            return;
          }
          x = { id, t: u, src: Texts.SOURCES[v.src] ? v.src : 'own', place: {}, fresh: 1 };
          if (['html', 'epub', 'pdf'].includes(v.kind)) x.kind = v.kind;
          for (const f of ['title', 'name']) if (str(v[f])) x[f] = v[f].slice(0, 300);
          if (/^https?:\/\//.test(str(v.url))) x.url = v.url;
          if (Texts.isBook(x)) x.n = +v.n > 0 ? +v.n : 1;
          if (str(v.x).trim() && !x.kind) x.text = v.x; else x.away = 1;
          data.texts.push(x);
        } else if (!x) return;
        else if (g === 'd') { if (obj(v)) x.did = { ...x.did, ...Object.fromEntries(Object.values(MODE).filter(m => v[m]).map(m => [m, 1])) }; }
        else if (Array.isArray(v) && MODE[g]) {
          const m = MODE[g], w = Math.max(0, +v[0] || 0), s = v[1] == null ? null : Math.max(0, +v[1] || 0);
          if (x === App.text && m === App.mode && (x.place[m] !== w || (s != null && x.sec && x.sec[m] !== s)) && !x.fresh) elsewhere = { x, m, w, s };
          x.place[m] = w; if (s != null) x.sec = { ...x.sec, [m]: s }; x.pt = { ...x.pt, [m]: u };
        }
      } },
    p: { keys: Object.keys(SKILLS).map(s => 'skill:' + s),
      all(put) { for (const s in SKILLS) for (const p of skillData(s).progress) if (p.id) put(`${s}|${p.id}`, 'd', p.last || p.t, p); },
      set(k, g, v) { const s = k.split('|')[0]; if (SKILLS[s] && validProg(v)) { putRecord(skillData(s).progress, v, p => p.last || p.t); touched.add(s); } } },
    s: { keys: Object.keys(SKILLS).map(s => 'skill:' + s),
      all(put) {
        for (const s in SKILLS) {
          const d = skillData(s); for (const x of d.sessions) if (x.id) put(`${s}|${x.id}`, 'd', 0, x, false, x.t);
          if (d.archive.count) put(s + '|archive', 'd', d.foldT || 1, d.archive); if (d.old) put(s + '|old', 'd', d.old.count || 1, d.old);
        }
      },
      set(k, g, v, u) {
        const [s, id] = k.split('|'); if (!SKILLS[s] || !validSession(v)) return;
        const d = skillData(s); touched.add(s);
        if (id === 'archive') { d.archive = v; d.foldT = u; d.sessions = d.sessions.filter(x => x.o || x.t > u); } else if (id === 'old') d.old = v; else if (v.o || v.t > d.foldT) putRecord(d.sessions, v, x => x.t || 0);
      } },
    m: { keys: ['time'], all(put) { for (const x of data.time) put(x.id, 'd', x.last || x.t, x); }, set(k, g, v) { if (obj(v) && v.t > 0 && v.ms >= 0) putRecord(data.time, v, x => x.t); } },
    d: { keys: ['answers', 'oldAnswers', 'others'],
      all(put) { const me = dev(); for (const [who, list] of [[me, data.answers], ['old', data.oldAnswers]]) for (const [day, a] of Object.entries(list)) if (a) put(`${day}|${who}`, 'd', 0, [a.n || 0, a.ok || 0, a.nw || 0]); },
      set(k, g, v) {
        const [day, who] = k.split('|'); if (!Array.isArray(v)) return;
        const a = { n: +v[0] || 0, ok: +v[1] || 0, nw: +v[2] || 0 };
        if (who === dev()) data.answers[day] = a; else if (who === 'old') data.oldAnswers[day] = a; else (data.others[day] = data.others[day] || {})[who] = a;
      } },
    /* The first time a badge was earned counts, so an earlier date has to be the "later" change */
    b: { keys: ['badges'], raw: true, all(put) { for (const [k, t] of Object.entries(data.badges)) put(k, 'd', EARLIEST - t, t); }, set(k, g, v) { if (v > 0) data.badges[k] = Math.min(data.badges[k] || Infinity, v); } },
    o: { keys: ['settings'], all(put) { if (settings.remember) for (const k of Object.keys(DEFAULTS)) if (!LOCAL_SETTINGS.has(k)) put(k, 'd', 0, settings[k]); },
      set(k, g, v) { if (k in DEFAULTS && !LOCAL_SETTINGS.has(k) && settings.remember) { settings[k] = v; Object.assign(settings, cleanSettings(settings)); } } }
  };
  const OF = {}; for (const y in KINDS) for (const k of KINDS[y].keys) (OF[k] = OF[k] || []).push(y);
  let elsewhere = null; const touched = new Set();                      // elsewhere: another place in the open text; touched: skills to be saved

  function sig(v) {
    const s = JSON.stringify(v); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    return ((a >>> 0) * 2097152 + (b >>> 11)).toString(36);
  }
  const seenOf = (y, id) => { const s = z().seen[y] && z().seen[y][id]; if (!s) return null; const [u, g] = s.split(' '); return { u: +u, g }; };
  const mark = (y, id, u, g) => { (z().seen[y] = z().seen[y] || {})[id] = `${u} ${g}`; };
  /* Everything of one kind on this device: Map 'name\tgroup' → { u, v, g: fingerprint, open: the sheet does not have it yet } */
  function current(y) {
    const out = new Map();
    KINDS[y].all((i, group, u, v, empty, first) => {
      const id = i + '\t' + group, s = seenOf(y, id), g = sig(v);
      if (empty && !s) return;
      const open = !s || s.g !== g;
      out.set(id, { u: !open ? s.u : Math.round(s ? Math.max(u || now(), KINDS[y].raw ? 0 : s.u + 1) : u || first || 1), v, g, open });
      if (y === 't' && group === 'm' && s && !open && u > s.u) Object.assign(out.get(id), { u, open: true });      // used again
    });
    return out;
  }
  /* Times are sent in the time of the sheet when the clock of this device is wrong */
  const shift = (y, u, d) => (KINDS[y].raw || u < 1e11 ? u : u + d * (z().off || 0));

  /* ---------- noticing changes ---------- */
  function note(keys) {
    if (!z() || applying) return;
    let hit = false, soon = false;
    let first = false;
    for (const k of keys) for (const y of OF[k] || []) { hit = true; if ('wdor'.includes(y)) soon = true; if (!z().dirty[y]) { z().dirty[y] = 1; first = true; } }
    if (first) Store.save('sync');
    if (hit) { kick(soon ? 15e3 : 9e4); paint(); }
  }
  function kick(ms) {
    if (!z()) return;
    const at = now() + ms; if (timer && ms > 0 && (z().err || due <= at)) return;
    clearTimeout(timer); due = at; timer = setTimeout(() => { timer = 0; run(); }, ms);
  }
  const waiting = () => Object.keys(z().dirty).length > 0;

  /* ---------- talking to the script ---------- */
  async function post(q, ms) {
    const body = JSON.stringify(q), r = await fetch(`https://script.google.com/macros/s/${z().id}/exec`, { method: 'POST', body, credentials: 'omit', keepalive: new Blob([body]).size < 6e4, signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined });
    let j; try { j = await r.json(); } catch (_) { throw new Error('Google did not give the expected answer. Check that the web app is deployed with access for “Anyone”.'); }
    if (j && j.ok) return j;
    const e = j && j.error;
    throw new Error(e === 'key' ? 'The sheet refused the secret key. Connect again with a new link.' : e === 'busy' ? 'The sheet is busy. The app tries again by itself.' : e === 'restart' ? 'restart' : 'The script in the sheet reported a problem' + (j && j.message ? ': ' + j.message : '.'));
  }
  /* The scripts of the older apps look alike and also say "ok", but they keep nothing of this app. Only the right one sends now and more. */
  const checkScript = (j, my) => { if (typeof j.now === 'number' && typeof j.more === 'number') return;
    my.fullAt = 0;                                         // when the right script is back, everything is sent and compared again
    throw new Error('The sheet runs the script of another app, so nothing is saved there. Put the script of the Hebrew Trainer back and deploy it as a new version: Settings › Setup guide.'); };
  const offline = e => !navigator.onLine || e.name === 'TypeError' || e.name === 'TimeoutError' || e.name === 'AbortError';

  async function run(full) {
    if (!z() || Store.stale) return;
    if (running) { again = again || (full ? 'full' : true); return; }
    const my = z(); running = true; clearTimeout(timer); timer = 0;
    if (full) stuck.clear();
    if (!my.rev || now() - (my.fullAt || 0) > 7 * DAY) full = true;
    if (full) { for (const y in KINDS) my.dirty[y] = 1; got = new Set(); }
    paint();
    let since = full ? 0 : my.rev, fresh = 0;
    try {
      for (let more = true; more;) {
        /* What to send: at most one batch at a time */
        const items = new Map(), sent = [], kinds = Object.keys(my.dirty); let size = 0, left = false;
        for (const y of kinds) {
          delete my.dirty[y];
          for (const [id, c] of current(y)) {
            if (!c.open) continue;
            if (sent.length >= BATCH || size > BATCH_SIZE) { left = true; my.dirty[y] = 1; break; }
            const [i, g] = id.split('\t'), k = y + i, len = c.v ? JSON.stringify(c.v).length : 0;
            if (len > 44000) continue;
            if (!items.has(k)) items.set(k, { y, i, g: {} });
            items.get(k).g[g] = [shift(y, c.u, 1), c.v]; sent.push([y, id, c.u, c.g]); size += len + 60;
          }
        }
        const t0 = now();
        let j;
        try { j = await post({ key: my.key, dev: dev(), uid: my.uid, since, items: [...items.values()] }, 9e4); checkScript(j, my); } catch (e) { for (const y of kinds) my.dirty[y] = 1; throw e; }
        if (z() !== my) return;
        const off = j.now - (t0 + now()) / 2; my.off = Math.abs(off) > 1e4 ? Math.round(off) : 0;
        /* While a word is on screen in the trainer, only send. The changes of other devices follow right after. */
        const hold = Trainer.busy, answer = Array.isArray(j.items) ? j.items : [], back = new Set(answer.map(it => it.y + it.i));
        for (const [y, id, u, g] of sent) { if (got) got.add(y + id); if (!back.has(y + id.split('\t')[0])) mark(y, id, u, g); }
        if (/^https:\/\/docs\.google\.com\//.test(j.url)) my.url = j.url;
        if (/^https:\/\/drive\.google\.com\//.test(j.folder)) my.folder = j.folder;
        if (hold) { for (const [y] of sent) my.dirty[y] = 1; my.late = 1; got = null; break; }
        my.late = 0;
        if (j.full && !got) got = new Set();
        fresh += apply(answer);
        my.uid = j.uid; my.rev = since = j.rev;
        more = left || !!j.more;
      }
      if (got && !my.late) { missing(my); my.fullAt = now(); }
      my.at = now(); my.err = ''; wait = MIN;
    } catch (e) {
      if (z() !== my) return;
      console.warn('Sync', e);
      my.err = offline(e) ? 'No connection. The app tries again by itself.' : e.message;
      kick(wait); wait = Math.min(wait * 2, 15 * MIN);
    } finally {
      running = false; got = null;
      if (z() === my) { Store.save('sync'); if (my.late) kick(MIN); }
      paint();
      if (again) { const f = again === 'full'; again = false; run(f); } else if (z() === my && !my.err) move();
    }
    return fresh;
  }
  /* After a complete answer: what the sheet no longer has (a row that was removed by hand, an older copy of the sheet) is sent again */
  function missing(my) {
    let hit = false;
    for (const y in my.seen) for (const id in my.seen[y]) if (!got.has(y + id)) { delete my.seen[y][id]; my.dirty[y] = 1; hit = true; }
    if (hit) kick(2000);
  }

  /* ---------- taking over what other devices changed ---------- */
  const ORDER = 'rwtpsmdbo';
  function apply(items) {
    const mine = {}, kinds = new Set(); let count = 0, top = data.texts[0]; elsewhere = null; touched.clear(); applying = true;
    try {
      for (const it of items.filter(it => it && KINDS[it.y] && typeof it.i === 'string' && obj(it.g)).sort((a, b) => ORDER.indexOf(a.y) - ORDER.indexOf(b.y))) {
        const { y, i } = it, here = mine[y] || (mine[y] = current(y));
        const main = y === 't' ? 'm' : 'w';                                   // creates the record, so it comes first
        for (const g of Object.keys(it.g).sort((a, b) => (b === main) - (a === main))) {
          if (g === 'f' || !Array.isArray(it.g[g])) continue;
          const u = shift(y, +it.g[g][0] || 0, -1), v = it.g[g][1], id = i + '\t' + g, c = here.get(id), s = sig(v);
          if (got) got.add(y + id);
          if (c && c.g === s) { mark(y, id, Math.max(u, c.open && y === 't' ? 0 : u), s); if (y === 't' && g === 'm' && c.u > u) z().dirty.t = 1; else if (y === 't' && g === 'm' && v) Texts.find(i).t = Math.max(Texts.find(i).t, u); continue; }
          if (c && c.open && c.u > u) { z().dirty[y] = 1; continue; }             // changed here since then: goes out with the next round
          KINDS[y].set(i, g, v, u); mark(y, id, u, s); kinds.add(y); count++;
        }
        if (y === 't') { const x = Texts.find(i); if (x) { const f = Array.isArray(it.g.f) && +it.g.f[0]; if ((x.fc || 0) !== (f || 0)) { x.fc = f || 0; kinds.add('t'); } } }
      }
      if (kinds.has('t')) { data.texts.forEach(x => { delete x.fresh; }); Texts.trim(); for (const [id] of Object.entries(data.goneTexts).sort((a, b) => b[1] - a[1]).slice(200)) delete data.goneTexts[id]; }
      for (const s of touched) { const d = skillData(s); d.progress = d.progress.slice(-MAX_PROGRESS); foldSessions(d); }
      if (kinds.has('m')) data.time = data.time.slice(-MAX_PROGRESS);
      Store.save(...[...kinds].flatMap(y => KINDS[y].keys));
    } finally { applying = false; }
    if (kinds.size) refresh(kinds, top);
    return count;
  }
  function refresh(kinds, top) {
    if (kinds.has('w')) { Vocab.mark(); Vocab.badge(); }
    if (kinds.has('o')) { applying = true; Settings.changed(); applying = false; if (!App.busy && !$('setDlg').open) MODES[App.mode].refresh(); }
    if (kinds.has('t') && $('textDlg').open) drawTexts();
    if ('pmdbo'.split('').some(y => kinds.has(y))) { Progress.check(); showChip(); }
    const el = document.activeElement, typing = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.closest('#vocabBox');
    if (App.tab !== 'practice' && !typing) App.showTab(App.tab);
    /* Read on another device in the meantime: offered, never forced on somebody who is reading here */
    const first = data.texts[0];
    if (kinds.has('t') && first && first !== top && first !== App.text && first.t > App.text.t && !$('textDlg').open) tell(`Last used on another device: “${Texts.titleOf(first)}”.`, 'Open it', () => App.openText(first));
    else if (elsewhere && elsewhere.x === App.text) { const e = elsewhere; tell('You used this text on another device as well.', 'Go to that place', () => App.enter(e.w, e.s == null ? undefined : e.s)); }
  }
  function tell(text, label, go) { hint(text); $('status').append(' ', button(label, () => { hint(''); go(); }, 'small')); clearTimeout(hintTimer); hintTimer = setTimeout(() => { $('status').hidden = true; }, 15000); }

  /* ---------- books, pages and long texts: one at a time, in parts ---------- */
  const SLICE = 4 * 1024 * 1024, BIGGEST = 100 * 1024 * 1024, A = '<!--hebrew-trainer-->', B = '<!--/hebrew-trainer-->';
  const metered = () => { const c = navigator.connection; return !!c && (c.saveData || c.type === 'cellular'); };
  const goesUp = x => synced(x) && !x.away && long(x) && !!seenOf('t', x.id + '\tm') && (!x.fc || (!!x.url && (x.cu || 0) > x.fc));
  const comesDown = x => !!x.fc && (!!x.away || (!!x.url && x.fc > (x.cu || 0)));
  const b64 = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => no(f.error); f.readAsDataURL(b); });
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  async function upload(x) {
    const d = x.kind ? await Store.doc.get(x.id) : null, title = Texts.titleOf(x), cu = x.cu || now();
    if (x.kind && !(d && (d.blob || typeof d.html === 'string'))) return false;
    const b = !x.kind ? new Blob([x.text], { type: 'text/plain' }) : d.blob || new Blob([`<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>${esc(title)}</title><body>${A}${d.html}${B}</body></html>`], { type: 'text/html' });
    if (!b.size || b.size > BIGGEST) return false;
    const name = d && d.blob ? x.name : title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 100) + (x.kind ? '.html' : '.txt'), type = x.kind === 'epub' ? 'application/epub+zip' : x.kind === 'pdf' ? 'application/pdf' : b.type;
    let token, j;
    for (let from = 0; from < b.size && !(j && (j.done || j.unknown)); from += SLICE) { j = await post({ key: z().key, op: 'put', id: x.id, fc: cu, size: b.size, type, name, token, from, data: await b64(b.slice(from, from + SLICE)) }, 18e4); token = j.token; }
    if (j.done) { x.fc = j.fc; if (x.url && (x.cu || 0) <= cu) x.cu = cu; }
    return !!j.done;
  }
  async function fetchFile(x) {
    const parts = []; let had = 0, size = 1, fc = 0;
    while (had < size) {
      const j = await post({ key: z().key, op: 'get', id: x.id, from: had }, 18e4);
      if (j.gone || (fc && j.fc !== fc)) { x.fc = 0; return false; }
      const b = await (await fetch('data:application/octet-stream;base64,' + j.data)).blob(); if (!b.size) return false;
      parts.push(b); had += b.size; size = j.size; fc = j.fc;
    }
    if (Texts.isBook(x)) await Store.doc.put(x.id, { blob: new Blob(parts, { type: x.kind === 'pdf' ? 'application/pdf' : 'application/epub+zip' }) });
    else {
      const t = await new Blob(parts).text();
      if (x.kind) {
        const a = t.indexOf(A), o = t.lastIndexOf(B); if (a < 0 || o < a) return false;
        const html = Clean.html(t.slice(a + A.length, o)), { text } = wrapWords(Clean.element(html)); if (!text.trim()) return false;
        await Store.doc.put(x.id, { html }); x.text = text;
      } else { const text = normalizeFull(t); if (!text) return false; x.text = text; }
    }
    delete x.away; x.fc = fc; if (x.url) x.cu = fc;
    return true;
  }
  async function move() {
    if (moving || !z()) return;
    const my = z(); moving = true; let hit = false;
    try {
      for (let x; z() === my && (x = data.texts.find(x => !stuck.has(x.id + x.fc) && (goesUp(x) || comesDown(x)) && (!Texts.isBook(x) || !metered())));) {
        paint();
        let ok = false;
        try { ok = await (goesUp(x) ? upload(x) : fetchFile(x)); my.terr = ''; } catch (e) { console.warn('File', e); if (z() === my) { if (!offline(e) && e.message !== 'restart') my.terr = e.message; kick(5 * MIN); my.dirty.t = 1; } break; }
        if (!ok) stuck.add(x.id + x.fc);
        hit = true; if ($('textDlg').open) drawTexts();
      }
    } finally { moving = false; if (z() === my) { applying = true; if (hit) Store.save('texts'); Store.save('sync'); applying = false; } paint(); }
  }
  /* The app wants to open this text now */
  async function fetchDoc(x) {
    if (!z()) return;
    if (!x.fc) await run(true);
    if (!x.fc) return;
    try { await fetchFile(x); Store.save('texts'); } catch (e) { throw offline(e) ? new Error('This text is not on this device yet, and there is no connection to fetch it.') : e; }
  }

  /* ---------- connecting ---------- */
  function connect(id, key) {
    data.sync = { id, key, uid: '', rev: 0, seen: {}, dirty: {}, off: 0, at: 0, err: '' };
    stuck.clear(); for (const x of data.texts) delete x.fc;
    data.texts = data.texts.filter(x => !x.away || x === App.text);           // another sheet knows nothing of these files
    Store.save('texts', 'sync');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const n = data.vocab.length;
    return run(true).then(() => { const m = data.vocab.length - n; if (z() && z().at && !z().err) hint('Connected. ' + (m > 0 ? `${plural(m, 'word')} came from the sheet.` : 'Your data is in the sheet.')); });
  }
  async function disconnect() {
    if (!await ask('Disconnect this device?', [(waiting() ? 'Some changes have not been sent yet. ' : '') + 'The app goes on without sync. What is on this device stays here, and the sheet and the Drive folder stay as they are.'], 'Disconnect')) return;
    data.sync = null; clearTimeout(timer); timer = 0;
    data.texts = data.texts.filter(x => !x.away || x === App.text); for (const x of data.texts) delete x.fc;
    Store.save('texts', 'sync'); paint(); hint('Disconnected.');
  }
  async function confirmLink(m) {
    if (z() && z().id === m[1] && z().key === m[2]) { hint('This device is already connected.'); run(true); return; }
    if (await ask('Connect to your Google Sheet?', [z() ? 'This link connects the device to a different sheet.' : 'Your words, statistics, texts and settings will be shared between the devices that use this sheet.', 'What is on this device is merged with what is in the sheet. If a setting differs, the sheet counts.', 'Continue only if the link comes from your own sheet.'], 'Connect', 'Not now')) { connect(m[1], m[2]); paint(); }
  }
  /* A connection link was opened. The secret leaves the address bar at once, and nothing happens without a tap on Connect. */
  function fromLink() {
    const m = location.hash.match(LINK); if (!m) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    confirmLink(m);
  }
  const link = () => `${location.origin}${location.pathname}#sync=${z().id}.${z().key}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link()); hint('Link copied.'); } catch (_) { const i = h('input', { type: 'text', readOnly: true, value: link(), ariaLabel: 'Connection link' }); panelEl.append(i); i.select(); }
  }

  /* ---------- what the user sees ---------- */
  function filesLine() {
    const up = data.texts.filter(goesUp).length, down = data.texts.filter(comesDown).length;
    return [up && `${plural(up, 'text')} still to be stored in Google Drive.`, down && `${plural(down, 'text')} still to be loaded to this device.`, (up || down) && metered() && 'Books wait for Wi-Fi.'].filter(Boolean).join(' ');
  }
  function bookList() {
    const l = data.texts.filter(Texts.isBook), state = x => (x.away ? (x.fc ? 'in Google Drive, not on this device yet' : 'only on your other device so far') : x.fc ? 'on this device and in Google Drive'
      : stuck.has(x.id + x.fc) ? 'not in Google Drive: the file is missing here or larger than 100 MB' : 'waiting to be stored in Google Drive');
    return l.length > 0 && h('div', { id: 'syncBooks' }, mk('b', null, 'Books (EPUB, PDF)'), h('ul', {}, l.map(x => h('li', {}, h('bdi', {}, Texts.titleOf(x)), mk('span', 'muted', ': ' + state(x))))));
  }
  function paint() {
    const b = $('syncBtn'), s = z(), err = s && (s.err || s.terr);
    b.hidden = !s;
    if (s) { b.dataset.sync = err ? 'error' : running || moving || waiting() || !s.at ? 'busy' : 'on'; b.title = err ? 'Sync: ' + err : running || moving ? 'Syncing…' : waiting() ? 'Changes are waiting to be sent' : 'Synced ' + fmtDateTime(s.at); b.ariaLabel = b.title; }
    if (!panelEl || !panelEl.isConnected) return;
    if (!s && panelEl.querySelector('input')) return;                                // do not disturb typing
    draw();
  }
  function draw() {
    const s = z(), help = button('How to set it up', () => Guide.open('sync'), 'small');
    if (!s) {
      const i = h('input', { type: 'text', placeholder: '…#sync=…', autocomplete: 'off', spellcheck: false, ariaLabel: 'Connection link' });
      const go = () => { const m = i.value.trim().match(LINK); if (!m) { hint2('syncMsg', 'This is not a connection link. Copy the whole link from the tab “Connect” of your sheet.'); return; } i.value = ''; confirmLink(m); };
      i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
      panelEl.replaceChildren(mk('p', null, 'You do not need this on a single device: everything works and is stored in this browser.'), h('p', { className: 'muted' }, 'To use the same words, statistics, texts and settings on several devices, connect them to a Google Sheet of your own. ', help),
        h('div', { className: 'row' }, i, button('Connect', go)), h('p', { className: 'hint', id: 'syncMsg' }));
      return;
    }
    panelEl.replaceChildren(mk('p', null, running || moving ? 'Syncing…' : s.err || (s.terr ? 'Files: ' + s.terr : 'This device is connected.')),
      mk('p', 'muted', [s.at ? `Last synced ${fmtDateTime(s.at)}.` : 'Not synced yet.', waiting() && 'Changes are waiting to be sent.', filesLine()].filter(Boolean).join(' ')),
      ...[bookList()].filter(Boolean),
      h('div', { className: 'row wrap' }, h('button', { type: 'button', className: 'btn primary', disabled: running, onclick: () => run(true) }, 'Sync now'), s.url && button('Open the sheet', () => window.open(s.url, '_blank', 'noopener')), s.folder && button('Open the folder', () => window.open(s.folder, '_blank', 'noopener')),
        button('Copy link for another device', copy), button('Disconnect…', disconnect)),
      mk('p', 'muted', 'Open the copied link on the other device. Keep it private: whoever has it can read and change your data. Text size, voice, keyboard, layout and the look stay separate on each device.'));
  }

  /* ---------- when to sync ---------- */
  function start() {
    if (z()) { z().seen = z().seen || {}; z().dirty = z().dirty || {}; }
    $('syncBtn').onclick = () => { Settings.open(); for (const d of $('setBody').querySelectorAll('details')) { d.open = d.contains(panelEl); if (d.open) d.scrollIntoView(); } };
    paint(); fromLink(); run();
    window.addEventListener('hashchange', fromLink);
    window.addEventListener('online', () => { if (z()) run(); });
    document.addEventListener('visibilitychange', () => {
      if (!z()) return;
      if (document.hidden) { if (waiting()) run(); return; }
      stuck.clear(); if (waiting() || now() - (z().at || 0) > MIN) run();
    });
  }
  return { get on() { return !!z(); }, get busy() { return running || moving; }, note, start, run, fetchDoc, connect, dev, LINK, panel() { panelEl = mk('div'); draw(); return panelEl; } };
})();
