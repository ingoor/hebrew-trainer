const { run, mode, openText } = require('./lib.js'), fs = require('fs');
run('progress, flashcards, backup, offline', async ({ page, ok, browser }) => {
  const p = await page();
  /* All modes fill one goal and one streak; ratings stay apart */
  await p.evaluate(() => { const ago = (r, d, ms) => { r.p.t = r.p.last = Date.now() - d * DAY; r.p.ms = ms; };
    const t = new Run('type', 'type'); for (let i = 0; i < 100; i++) t.attempt('א', i < 5 ? 'ע' : 'א', i >= 5); t.finish(); ago(t, 0, 4 * 60000);
    const w = new Run('write', 'cursive'); for (let i = 0; i < 20; i++) w.attempt('ב', 'ב', true); w.finish(); ago(w, 1, 2 * 60000);
    const r = new Run('read', null); r.keep(); r.p.w = 100; ago(r, 2, 3 * 60000); const r2 = new Run('read', null); r2.keep(); ago(r2, 0, 5 * 60000); });
  let F = await p.evaluate(() => { const f = Progress.facts(); return { ms: f.goal.ms, st: f.st, sc: Object.fromEntries(Object.entries(f.skills).map(([k, v]) => [k, v.sc && v.sc.score])) }; });
  ok('today adds up over the modes', F.ms === 9 * 60000, F.ms); ok('streak of 3 days from three modes', F.st.cur === 3, F.st); ok('ratings are separate', F.sc.type === 58 && F.sc.cursive === 85 && F.sc.print === null, F.sc);
  await p.evaluate(() => { data.answers[dayKey(Date.now() - 3 * DAY)] = { n: 2, ok: 1, nw: 0 }; }); ok('flashcards count for the streak', await p.evaluate(() => Progress.facts().st.cur) === 4);
  /* reading time and words */
  await openText(p, Array(300).fill('מילה').join(' ')); await p.hover('#reader'); await p.mouse.move(600, 400); await p.waitForTimeout(100); ok('reading starts the clock', await p.evaluate(() => App.run.c.running));
  await p.evaluate(() => { App.run.c.acc += 20000; }); await p.waitForTimeout(2200); const w = await p.evaluate(() => App.run.p); ok('words read, never faster than 300 a minute', w.w > 50 && w.w <= 115 && w.ms > 20000, w);
  for (const t of ['stats', 'progress']) { await p.click(`#tabs [data-tab=${t}]`); ok(`${t} has content`, (await p.innerText(`#tab-${t}`)).length > 300 && !/null|undefined|NaN/.test(await p.innerText(`#tab-${t}`)), (await p.innerText(`#tab-${t}`)).match(/.{0,30}(null|undefined|NaN).{0,30}/)); }
  ok('badges are given', await p.evaluate(() => !!data.badges.streak3 && !!data.badges.first && !data.badges.goal)); await p.click('#progressBox .seg >> text=Typing'); ok('chart', await p.locator('#chartAcc svg').count() === 1); await p.hover('#chartAcc rect'); ok('chart tip', await p.isVisible('#chartTip'));

  /* Vocabulary and flashcards */
  await p.click('#tabs [data-tab=vocab]'); for (const x of ['שלום', 'בית', 'ילד']) { await p.fill('#vocabBox form input >> nth=0', x); await p.click('#vocabBox button[type=submit]'); await p.waitForTimeout(60); }
  ok('words added by hand get a meaning', await p.evaluate(() => data.vocab.length === 3 && data.vocab.every(v => v.tr))); await p.fill('#vocabBox form input >> nth=0', 'בית'); await p.click('#vocabBox button[type=submit]'); ok('no doubles', await p.evaluate(() => data.vocab.length) === 3);
  await p.click('#vocabBox .ex >> text=Flashcards'); ok('a card', await p.isVisible('.fc'));
  await p.keyboard.press(' '); await p.keyboard.press('4'); let v = await p.evaluate(() => data.vocab[0].s); ok('Easy: again in 4 days', v && v.st === 1 && v.i === 4, v);
  await p.click('text=Undo'); ok('Undo', await p.evaluate(() => !data.vocab[0].s && !data.answers[dayKey()])); 
  for (let i = 0; i < 30 && await p.isVisible('.fc'); i++) { await p.keyboard.press(' '); await p.keyboard.press(i === 1 ? '1' : '3'); }
  ok('round finished', (await p.innerText('#vocabBox')).includes('Round finished')); v = await p.evaluate(() => [data.vocab.map(v => v.s.st), data.answers[dayKey()], data.time.filter(t => t.kind === 'cards').length]); ok('all words learned today, answers and time are kept', v[0].join() === '1,1,1' && v[1].n === 7 && v[1].nw === 3 && v[2] === 1, v);
  await p.click('text=Back to the list'); ok('nothing is due now', (await p.innerText('#vocabBox')).includes('Nothing is due'));
  await p.fill('#vocabBox [type=search]', 'house'); ok('search by meaning', await p.locator('.v-row').count() === 1); await p.click('.v-row >> text=Archive'); ok('archive', await p.evaluate(() => Vocab.find('בית').archived)); await p.fill('#vocabBox [type=search]', '');
  await p.click('.v-row >> nth=0 >> text=Edit'); await p.fill('.v-row input[aria-label=Meaning]', 'changed'); await p.keyboard.press('Enter'); ok('edit', await p.evaluate(() => data.vocab.some(v => v.tr === 'changed')));
  await p.click('.v-row >> nth=0 >> text=Delete'); ok('delete', await p.evaluate(() => data.vocab.length) === 2); await p.click('#status >> text=Undo'); ok('undo delete', await p.evaluate(() => data.vocab.length) === 3);
  /* due words appear in suggested texts */
  await p.evaluate(() => { data.vocab.find(v => !v.archived).s.d = 1; }); ok('due words are in suggested texts', await p.evaluate(() => { const s = suggestText('type'); return s.vocab === 1 && s.text.split(' ').includes(data.vocab.find(v => !v.archived).k); }));

  /* Backup */
  const all = () => p.evaluate(() => JSON.stringify(data)), a = await all(); await p.click('#setBtn'); await p.evaluate(() => document.querySelectorAll('#setBody details').forEach(d => { d.open = true; }));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Save a backup')]), file = await dl.path(), json = fs.readFileSync(file, 'utf8');
  await p.evaluate(() => { data.vocab = []; Store.save('vocab'); return Store.flush(); }); await p.setInputFiles('#fileIn', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(json) }); await p.click('#askBody >> text=Restore', { strict: false }).catch(() => {}); 
  const btn = p.locator('#askBody .primary'); if (await btn.isVisible().catch(() => false)) await btn.click(); await p.waitForTimeout(600); await p.waitForFunction('typeof App !== "undefined" && App.ready'); const b = await all(), strip = s => { const o = JSON.parse(s); delete o.ui; o.texts.forEach(t => { delete t.t; delete t.place; }); return JSON.stringify(o); };
  ok('a backup brings everything back', strip(b) === strip(a), [a.length, b.length]);
  await p.setInputFiles('#fileIn', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await p.waitForTimeout(150); ok('another file is refused', (await p.innerText('#askBody')).includes('Not a backup'));

  /* First start: the question about the look; offline start */
  const c = await browser.newContext({ viewport: { width: 936, height: 702 } }), q = await c.newPage(), url = p.url(); await q.goto(url); await q.waitForSelector('#lookDlg[open]'); await q.keyboard.press('Escape'); ok('the first start asks for the look', await q.isVisible('#lookDlg')); await q.click('#lookDlg [data-look=eink]'); ok('e-ink is set', await q.evaluate(() => document.documentElement.dataset.look) === 'eink');
  await q.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 8000 }); await q.evaluate(() => { App.openText(Texts.add('נשמר במכשיר')); return Store.flush(); });
  await c.setOffline(true); await q.goto(url); await q.waitForFunction('typeof App !== "undefined" && App.ready', null, { timeout: 8000 }); ok('starts offline with the saved text', await q.evaluate(() => App.text.text) === 'נשמר במכשיר' && !(await q.isVisible('#lookDlg'))); await mode(q, 'write'); await q.waitForTimeout(200); ok('writing works offline', await q.locator('#padSvg .p-outline').count() === 1); await c.setOffline(false);
  /* A second window takes over what the first has saved */
  const q2 = await c.newPage(); await q2.goto(url); await q2.waitForFunction('typeof App !== "undefined" && App.ready'); await q2.evaluate(() => { data.settings.fontSize = 40; Store.save('settings'); return Store.flush(); }); await q.bringToFront(); await q.waitForTimeout(1200); await q.waitForFunction('typeof App !== "undefined" && App.ready'); ok('a second window: changes are taken over', await q.evaluate(() => settings.fontSize) === 40);
});
