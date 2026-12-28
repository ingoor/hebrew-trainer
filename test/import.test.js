const { run } = require('./lib.js');
run('copying from the older apps', async ({ page, ok }) => {
  const t0 = Date.now() - 5 * 864e5, day = i => t0 + i * 864e5;
  const store = (pre, n, extra = {}) => ({ sessions: Array.from({ length: n }, (_, i) => ({ id: pre + 's' + i, t: day(i), att: { 'א': 10, 'ב': 5 }, miss: { 'ב': { n: 1, inst: { 'כ': 1 } } } })), archive: { att: { 'א': 100 }, miss: { 'א': { n: 7, inst: { 'ע': 7 } } }, count: 12 },
    progress: Array.from({ length: n }, (_, i) => ({ id: pre + 'p' + i, t: day(i), last: day(i) + 60000, k: 40, e: 2, ms: 60000, done: true, run: 20, mode: 'manual' })), badges: { first: day(0), acc95: day(1), streak3: day(2) }, ...extra });
  const old = {
    'hebrew-typing-trainer.sessions.v1': store('t', 4), 'hebrew-writing-trainer.sessions.v1': store('c', 3), 'hebrew-writing-trainer.print.sessions.v1': store('p', 2, { badges: { first: day(0) - 1000, spd10: day(1) } }),
    'hebrew-typing-trainer.texts.v1': [{ id: 't1', t: day(3), mode: 'manual', text: 'טקסט אחד' }, { id: 't2', t: day(2), gone: true }, { id: 't3', t: day(1), mode: 'auto', text: 'משותף לשניהם' }],
    'hebrew-writing-trainer.texts.v1': [{ i: 'w1', u: day(4), x: 'משותף לשניהם', m: 'auto' }, { i: 'w2', u: day(2), x: 'טקסט כתיבה', m: 'manual' }],
    'hebrew-typing-trainer.sync.v1': { secret: 'must not be read' },
    hv: [{ id: 1, word: 'שָׁלוֹם', k: 'שלום', tr: 'hello', added: day(0), s: { st: 1, p: 0, d: day(9), i: 9, e: 2.5, n: 5, l: 1, x: 0 }, ctx: 'שלום לך', src: 'Book', note: 'my note' }, { id: 2, word: 'בית', k: 'בית', tr: 'house', added: day(1), archived: true }, null, { bad: 1 }],
    hts: { '2026-12-20': { n: 5, ok: 4, nw: 2 }, '2026-12-21': { n: 3, ok: 3, nw: 0 } },
    hrec: [{ id: 'p:1', kind: 'paste', title: 'x', at: day(4) + 5 }, { id: 'f:2', kind: 'epub', title: 'book', at: day(4) }]
  };
  const seed = o => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const k in o) localStorage.setItem(k, typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k])); } };
  const p = await page({ init: seed, arg: old });
  await p.evaluate(() => new Promise(done => { const r = indexedDB.open('hr', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => { const t = r.result.transaction('k', 'readwrite'); t.objectStore('k').put({ html: '<p>טקסט מהקורא</p><p>שורה שנייה<script>window.hacked=1</scr' + 'ipt></p>' }, 'r:p:1'); t.oncomplete = () => { r.result.close(); done(); }; }; }));
  const snap = () => p.evaluate(async () => { const ls = Object.keys(localStorage).filter(k => !k.startsWith('hebrew-trainer.')).sort().map(k => [k, localStorage.getItem(k)]);
    const hr = await new Promise(d => { const r = indexedDB.open('hr'); r.onsuccess = () => { const s = r.result.transaction('k').objectStore('k'), a = s.getAll(), b = s.getAllKeys(); s.transaction.oncomplete = () => { r.result.close(); d([b.result, a.result, r.result.version]); }; }; }); return JSON.stringify([ls, hr]); });
  const mine = () => p.evaluate(() => JSON.stringify({ s: Object.keys(SKILLS).map(k => [skillData(k).progress.map(x => x.id), skillData(k).sessions.map(x => x.id), skillData(k).old]), t: data.texts.map(x => [x.id, x.text]).sort(), v: data.vocab.map(({ id, ...v }) => v), a: data.oldAnswers, b: data.badges }));
  await p.evaluate(async () => { await Vocab.add('בית', { tr: 'my own meaning' }); Texts.add('טקסט אחד'); const r = new Run('type', 'type'); r.attempt('א', 'א', true); r.finish(); });
  const before = await snap(), copy = async () => { await p.click('#setBtn'); await p.evaluate(() => { [...document.querySelectorAll('#setBody summary')].find(s => s.textContent === 'Data').parentNode.open = true; }); await p.click('text=Copy from the older apps…'); await p.waitForSelector('#askDlg[open]'); const t = await p.innerText('#askBody'); await p.click('#askBody .primary'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); return t; };
  const t1 = await copy(); ok('the preview counts what is there', /Typing: sessions\s+4\s+4/.test(t1) && /Vocabulary\s+2\s+1/.test(t1) && /Texts[^\n]*\s4\s+3/.test(t1), t1);
  const one = await mine(), d = JSON.parse(one);
  ok('sessions are copied per skill, own ones stay', d.s[0][0].length === 5 && d.s[1][0].length === 3 && d.s[2][0].length === 2, d.s.map(x => x[0].length));
  ok('texts of all three apps, no doubles', d.t.length === 5 && d.t.some(x => x[1] === 'טקסט מהקורא\nשורה שנייה'), d.t);
  const v = d.v.find(x => x.k === 'שלום'); ok('words with their review dates', v && v.s.i === 9 && v.note === 'my note' && v.word === 'שָׁלוֹם', v); ok('own meaning is kept', d.v.find(x => x.k === 'בית').tr === 'my own meaning');
  ok('badges with the earliest date', d.b.first === day(0) - 1000 && d.b['type.acc95'] === day(1) && d.b['print.spd10'] === day(1), d.b); ok('answers per day', d.a['2026-12-20'].n === 5);
  ok('nothing in a copied page is run', await p.evaluate(() => !window.hacked));
  ok('letters since the start include the old total once', await p.evaluate(() => { data.ui.skill = 'type'; App.showTab('stats'); return [...document.querySelectorAll('.m-count')].some(e => e.textContent.includes('7 of 14')); }), await p.innerText('#statsBox'));
  const t2 = await copy(); ok('second time: nothing new', /Everything is here already/.test(t2), t2); ok('second time: nothing twice', await mine() === one);
  ok('the older apps\' data is byte for byte the same', await snap() === before);
  await p.evaluate(() => Store.flush()); await p.reload(); await p.waitForFunction('App.ready'); ok('still there after a reload', JSON.parse(await mine()).v.length === 2);
  /* broken and missing data */
  const q = await page({ init: seed, arg: { hv: '{broken', 'hebrew-typing-trainer.sessions.v1': '[]', hrec: [{ id: 'x', kind: 'paste' }], hts: 'null' } });
  ok('broken data does no harm', await q.evaluate(async () => { const f = await OldApps.read(); OldApps.apply(f); return OldApps.preview(f).length === 0; }));
  ok('a missing Reader database is not created', await q.evaluate(async () => !(await indexedDB.databases()).some(d => d.name === 'hr')));
});
