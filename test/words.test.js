const { run, mode, openText } = require('./lib.js');
run('words', async ({ page, ok }) => {
  const asked = [];
  const p = await page({ net: r => {
    const u = new URL(r.request().url()), q = u.searchParams.get('q'); asked.push([u.hostname, q]);
    if (u.hostname === 'translate.googleapis.com' && !/בלגן/.test(q)) return r.fulfill({ json: [[['google:' + q.length, q, null, null, 1], [null, null, null, 'pron']], null, 'iw'] });
    if (u.hostname === 'api.mymemory.translated.net') return r.fulfill({ json: { responseStatus: 200, responseData: { translatedText: 'memory answer' } } });
    return r.abort();
  } });
  await openText(p, 'שלום לכולם. הקפיטריה נסגרה בגלל בלגן גדול.');
  const box = { read: '#reader', type: '#typeOrig', write: '#writeOrig' };
  for (const [m, i, word] of [['read', 0, 'שלום'], ['type', 1, 'לכולם'], ['write', 0, 'שלום']]) {
    await mode(p, m); await p.waitForTimeout(80); await p.evaluate(() => { spoken.length = 0; });
    await p.click(`${box[m]} .w >> nth=${i}`); await p.waitForTimeout(120);
    ok(`${m}: tapping a word opens it`, await p.isVisible('#wordPop') && (await p.textContent('#wordPop')).includes(word), await p.textContent('#wordPop'));
    ok(`${m}: it is spoken`, (await p.evaluate(() => spoken)).includes(word)); await p.waitForFunction(() => !/^…/.test(($('wordPop').querySelector('.wp-en') || {}).textContent || '…')).catch(() => {}); ok(`${m}: it has a meaning`, !/No translation|…/.test(await p.textContent('#wordPop .wp-out')), await p.textContent('#wordPop .wp-out'));
    if (i === 0 && m === 'write') ok('the word is already in the vocabulary there', (await p.textContent('#wordPop')).includes('In vocabulary'));
    else { await p.click('#wordPop >> text=Add to vocabulary'); await p.waitForTimeout(80); ok(`${m}: added to the vocabulary`, await p.evaluate(w => { const v = Vocab.find(w); return !!v && !!v.tr && !!v.src; }, word)); }
    await p.keyboard.press('Escape'); ok(`${m}: Esc closes the popup, without a pause`, !(await p.isVisible('#wordPop')) && !(await p.evaluate(() => App.paused)));
  }
  await mode(p, 'read'); ok('vocabulary words are underlined in the text', await p.locator('#reader .in-vocab').count() === 2, await p.locator('#reader .in-vocab').count());
  await p.click('#reader .w >> nth=2'); await p.waitForTimeout(150); ok('Google for other words', (await p.textContent('#wordPop')).includes('google:'), await p.textContent('#wordPop'));
  await p.click('#reader .w >> nth=5'); await p.waitForTimeout(200); ok('MyMemory when Google fails', (await p.textContent('#wordPop')).includes('memory answer'), await p.textContent('#wordPop'));
  const n = asked.length; await p.keyboard.press('Escape'); await p.click('#reader .w >> nth=2'); await p.waitForTimeout(100); ok('a known translation is not asked again', asked.length === n); await p.keyboard.press('Escape');
  /* a selected sentence */
  await p.evaluate(() => { const w = document.querySelectorAll('#reader .w'), r = document.createRange(); r.setStartBefore(w[0]); r.setEndAfter(w[3]); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }); await p.waitForTimeout(900);
  await p.waitForFunction(() => !/^…/.test(($('wordPop').querySelector('.wp-en') || {}).textContent || '…')).catch(() => {}); ok('a selection is translated', (await p.textContent('#wordPop')).includes('google:'), await p.textContent('#wordPop'));
  /* offline */
  const q = await page(); await openText(q, 'שלום והבית קפיטריה');
  await q.click('#reader .w >> nth=0'); await q.waitForTimeout(150); ok('offline: built-in word', /hello|peace/i.test(await q.textContent('#wordPop'))); await q.keyboard.press('Escape');
  await q.click('#reader .w >> nth=1'); await q.waitForTimeout(300); ok('offline: word with prefixes', /house|home/i.test(await q.textContent('#wordPop')), await q.textContent('#wordPop')); await q.keyboard.press('Escape');
  await q.click('#reader .w >> nth=2'); await q.waitForTimeout(300); ok('offline: unknown word says so', (await q.textContent('#wordPop')).includes('No translation'), await q.textContent('#wordPop'));
  await q.evaluate(() => { settings.onlineTranslate = false; }); const m0 = asked.length; await q.click('#reader .w >> nth=1'); ok('online translation can be switched off', asked.length === m0);
});
