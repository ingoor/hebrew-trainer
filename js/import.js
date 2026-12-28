'use strict';
/* Copies the data of the three older apps, when they were used in this browser at the same address. It only reads: their keys and
   their database are never written. Copied entries carry o: 1; copying again replaces exactly those, so nothing is there twice. */
const OldApps = (() => {
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), arr = v => (Array.isArray(v) ? v : []);
  const STORES = { type: 'hebrew-typing-trainer.sessions.v1', cursive: 'hebrew-writing-trainer.sessions.v1', print: 'hebrew-writing-trainer.print.sessions.v1' };
  const SHARED = new Set(['first', 'perfect', 's10', 's50', 'streak3', 'streak7', 'goal', 'hour']);

  const any = () => { try { return [...Object.values(STORES), 'hv', 'hrec', 'hts', 'hebrew-typing-trainer.texts.v1', 'hebrew-writing-trainer.texts.v1'].some(k => localStorage.getItem(k) !== null); } catch (_) { return false; } };

  /* The Reader keeps the content of pasted texts in its database `hr`. A missing database must not be created by looking. */
  function readerDocs(ids) {
    if (!ids.length) return Promise.resolve(new Map());
    return new Promise(done => {
      const out = new Map();
      let r;
      try { r = indexedDB.open('hr'); } catch (_) { done(out); return; }
      r.onupgradeneeded = () => r.transaction.abort();
      r.onerror = e => { e.preventDefault(); done(out); };
      r.onsuccess = () => {
        const db = r.result, end = () => { db.close(); done(out); };
        if (!db.objectStoreNames.contains('k')) { end(); return; }
        const t = db.transaction('k'), s = t.objectStore('k');
        for (const id of ids) { const q = s.get('r:' + id); q.onsuccess = () => { if (obj(q.result)) out.set(id, q.result); }; }
        t.oncomplete = t.onerror = t.onabort = end;
      };
    });
  }
  /* One text of the Reader as an entry of this app with its content: { x, doc }, or null when its content is not there */
  function readerText(r, d, i) {
    const t = Math.max(r.at || 0, r.pu || 0) || Date.now() - i * 1000, title = typeof r.title === 'string' ? r.title.trim().slice(0, 300) : '', name = String(r.name || title || 'Text');
    const sec = Number.isInteger(r.i) && r.i > 0 ? r.i : 0, f = r.f > 0 && r.f <= 1 ? r.f : 0;
    if (!d) return null;
    if (r.kind === 'epub' || r.kind === 'pdf') {
      if (!(d.blob instanceof Blob)) return null;
      return { x: { id: Texts.idOf(`file|${d.blob.size}|${name}`), t, src: 'book', kind: r.kind, name, title: title || name, n: r.n > 0 ? r.n : 1, place: {}, sec: { read: sec }, f }, doc: { blob: d.blob } };
    }
    if (typeof d.html !== 'string' || r.front) return null;
    const html = Clean.html(d.html), { text, n } = wrapWords(Clean.element(html));
    if (!HEB_RE.test(text)) return null;
    const url = r.kind === 'url' && /^https?:/.test(name) ? name : '';
    return { x: { id: Texts.idOf(url ? 'url|' + url : text), t, src: url ? 'web' : 'own', kind: 'html', ...(url && { url }), title: title && title !== url ? title : Texts.titleOf({ text }), text, place: { read: Math.floor(Math.min(1, (sec + f) / (r.n > 0 ? r.n : 1)) * n) } }, doc: { html } };
  }

  /* The settings of the three apps under their new names. Writing first, so that what both have comes from the Typing Trainer */
  function oldSettings() {
    const s = {}, take = (o, map) => { for (const [a, b] of Object.entries(map)) if (a in o) { const neg = b[0] === '!', k = neg ? b.slice(1) : b, v = neg ? !o[a] : o[a]; if (typeof v === typeof DEFAULTS[k]) s[k] = v; } };
    const same = l => Object.fromEntries(l.split(' ').map(k => [k, k])), both = { ...same('highlightNext onlineTranslate showErrors fontSize voiceURI rate historySessions goalType goalMinutes goalTexts'),
      showTranslation: 'showMeaning', speakWordPreview: 'sayFirst', speakWordDone: 'sayWord', hideTimer: '!showTimer', hideStats: '!showStats', hideProgress: '!showProgress' };
    const w = get('hebrew-writing-trainer.settings.v1'), t = get('hebrew-typing-trainer.settings.v1');
    if (obj(w)) take(w, { ...both, ...same('showOutline autoCheck strictness penOnly usePressure inkWidth padSide zoom writeSize autoPlay animMode animSpeed sayLetter'), hideModel: '!showModel', hideModelMulti: '!showModelMulti' });
    if (obj(t)) take(t, { ...both, ...same('showHands animateHands spellLetters autoSelect inputMode keyLabels'), hideKeyboard: '!showKeyboard', highlightNextKey: 'highlightKey', wordCount: 'suggestWords' });
    const plainKey = k => { try { return String(localStorage.getItem(k) || '').replace(/"/g, ''); } catch (_) { return ''; } };
    for (const [k, n] of [['hebrew-writing-trainer.script.v1', 'script'], ['hebrew-writing-trainer.unit.v1', 'writeUnit']]) if (CHOICES[n].includes(plainKey(k))) s[n] = plainKey(k);
    const o = get('hto'), g = get('hgen');
    if (obj(o)) {
      take({ ...o, size: String(o.size), mix: Array.isArray(o.mix) ? o.mix.join(',') : null }, { neu: 'newPerDay', size: 'roundSize', goal: 'cardGoal', dir: 'cardSide', auto: 'cardSay', vowels: 'showVowels', done: 'learned', mix: 'mix' });
    }
    if (obj(g)) take(g, { n: 'genWords', level: 'genLevel', voc: 'genVocab', nik: 'genNikud', model: 'genModel' });
    if (!t && !w && +plainKey('hfs') > 0) s.fontSize = +plainKey('hfs');
    if (!t && !w && +plainKey('hrate') > 0) s.rate = +plainKey('hrate');
    const clean = cleanSettings({ ...settings, ...s });
    return Object.fromEntries(Object.keys(s).filter(k => clean[k] !== settings[k]).map(k => [k, clean[k]]));
  }

  async function read() {
    const found = { skills: {}, texts: [], vocab: [], answers: null, badges: {} };
    for (const [skill, k] of Object.entries(STORES)) {
      const o = get(k);
      if (!obj(o) || !Array.isArray(o.sessions)) continue;
      const s = cleanSkill(o), sum = (m, f) => Object.values(m).reduce((a, v) => a + f(v), 0);
      if (!s.progress.length) s.progress = s.sessions.map(x => ({ t: x.t || 0, last: x.t || 0, k: sum(x.att, v => v), e: sum(x.miss, v => v.n || 0) })).filter(p => p.k > 0);
      found.skills[skill] = { sessions: s.sessions, progress: s.progress, old: s.archive.count || Object.keys(s.archive.att).length ? s.archive : null };
      if (obj(o.badges)) for (const [id, t] of Object.entries(o.badges)) if (t > 0) { const n = SHARED.has(id) ? id : `${skill}.${id}`; found.badges[n] = Math.min(found.badges[n] || Infinity, t); }
    }
    const put = (raw, t, src) => { const text = typeof raw === 'string' ? normalizeFull(raw) : ''; if (text && t > 0) found.texts.push({ text, t, src }); };
    for (const x of arr(get('hebrew-typing-trainer.texts.v1'))) if (x && !x.gone) put(x.text, x.t, x.mode === 'auto' ? 'suggest' : 'own');
    for (const x of arr(get('hebrew-writing-trainer.texts.v1'))) if (x) put(x.x, x.u, x.m === 'auto' ? 'suggest' : 'own');
    const recs = arr(get('hrec')).filter(x => x && x.id != null), docs = await readerDocs(recs.map(x => x.id));
    found.docs = recs.map((r, i) => { try { return readerText(r, docs.get(r.id), i); } catch (e) { console.warn(e); return null; } }).filter(Boolean);
    found.away = recs.filter(r => !r.front && !docs.has(r.id)).length;
    found.settings = oldSettings();
    found.vocab = arr(get('hv')).filter(v => v && typeof v.word === 'string' && v.word.trim());
    const a = get('hts'); if (obj(a)) found.answers = a;
    return found;
  }
  /* What copying would add; nothing is changed here */
  function preview(f) {
    const known = new Set(data.vocab.map(v => v.k)), ids = new Set(data.texts.map(x => x.id)), rows = [];
    const row = (name, n, fresh) => { if (n) rows.push([name, n, fresh]); };
    for (const [s, d] of Object.entries(f.skills)) { const have = new Set(skillData(s).progress.map(p => p.id)); row(SKILLS[s].name + ': sessions', d.progress.length, d.progress.filter((p, i) => !have.has(p.id || `o${s}p${i}`)).length); }
    const tx = [...new Set([...f.texts.map(x => Texts.idOf(x.text)), ...f.docs.map(d => d.x.id)])];
    row('Texts, books and pages (the newest 20 are kept)', tx.length, tx.filter(i => !ids.has(i)).length);
    row('Vocabulary', f.vocab.length, f.vocab.filter(v => !known.has(plain(trimWord(v.word)))).length);
    row('Days with flashcards', f.answers ? Object.keys(f.answers).length : 0, f.answers ? Object.keys(f.answers).filter(k => !data.oldAnswers[k]).length : 0);
    row('Badges', Object.keys(f.badges).length, Object.keys(f.badges).filter(k => !data.badges[k]).length);
    return rows;
  }
  async function apply(f, withSettings) {
    for (const [s, d] of Object.entries(f.skills)) {
      const mine = skillData(s), mark = (list, kind) => list.map((x, i) => ({ ...x, id: x.id || `o${s}${kind}${i}`, o: 1 }));
      const join = (own, old) => { const seen = new Set(own.map(x => x.id)); return [...own, ...old.filter(x => !seen.has(x.id))]; };
      mine.progress = join(mine.progress.filter(p => !p.o), mark(d.progress, 'p')).sort((a, b) => (a.last || a.t) - (b.last || b.t)).slice(-MAX_PROGRESS);
      mine.sessions = join(mine.sessions.filter(p => !p.o), mark(d.sessions, 's')).sort((a, b) => (a.t || 0) - (b.t || 0));
      mine.old = d.old ? structuredClone(d.old) : null;
      foldSessions(mine);
      Store.save('skill:' + s);
    }
    for (const x of f.texts) {
      const id = Texts.idOf(x.text), had = Texts.find(id);
      if (had) had.t = Math.max(had.t, x.t); else data.texts.push({ id, t: x.t, text: x.text, src: x.src, place: {}, o: 1 });
    }
    /* A text that is here already keeps its place, but gets its formatting. Only what stays in the list is stored. */
    for (const { x } of f.docs) { const had = Texts.find(x.id); if (had) { had.t = Math.max(had.t, x.t); if (!had.kind) Object.assign(had, { kind: x.kind, title: x.title, src: x.src }); } else data.texts.push({ ...x, o: 1 }); }
    Texts.trim();
    for (const { x, doc } of f.docs) { const e = Texts.find(x.id); if (e && !await Store.doc.get(x.id)) try { await Store.doc.put(x.id, doc); e.cu = Date.now(); } catch (err) { console.warn(err); hint('Not all books could be stored: the browser storage may be full.', true); } }
    Store.save('texts');
    if (withSettings) { Object.assign(settings, f.settings); saveSettings(); }
    for (const v of f.vocab) {
      const k = plain(trimWord(v.word)), had = data.vocab.find(x => x.k === k), s = obj(v.s) && v.s.d >= 0 ? { ...v.s } : null;
      if (!had) {
        const n = { id: newId('v'), word: v.word.trim(), k, tr: typeof v.tr === 'string' ? v.tr : '', added: v.added > 0 ? v.added : Date.now(), archived: !!v.archived, o: 1 };
        for (const p of ['ctx', 'src', 'note']) if (typeof v[p] === 'string' && v[p]) n[p] = v[p];
        n.u = data.gone[k] ? Date.now() : n.added; delete data.gone[k];
        if (s) { n.s = s; n.su = Math.max(1, Math.min(Date.now(), s.d - (s.i || 0) * DAY)); }
        data.vocab.push(n);
      } else {                                     // the word is here already: only take over what is missing or further on
        if (!had.tr && v.tr && typeof v.tr === 'string') { had.tr = v.tr; had.u = Date.now(); }
        if (s && (!had.s || (s.n || 0) > (had.s.n || 0))) { had.s = s; had.su = Date.now(); }
      }
    }
    Store.save('vocab', 'gone');
    if (f.answers) { data.oldAnswers = {}; for (const [k, a] of Object.entries(f.answers)) if (/^\d{4}-\d\d-\d\d$/.test(k) && obj(a)) data.oldAnswers[k] = { n: +a.n || 0, ok: +a.ok || 0, nw: +a.nw || 0 }; Store.save('oldAnswers'); }
    for (const [id, t] of Object.entries(f.badges)) data.badges[id] = Math.min(data.badges[id] || Infinity, t);
    Store.save('badges');
  }
  return { any, read, preview, apply };
})();
