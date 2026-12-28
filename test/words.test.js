const { run, mode, openText } = require('./lib.js');
run('words', async ({ page, ok }) => {
  const asked = [];
  const p = await page({ net: r => {
    const u = new URL(r.request().url()), q = u.searchParams.get('q'); asked.push([u.hostname, q]);
    if (u.pathname === '/translate_a/t') return r.fulfill({ json: ['no mark'] });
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
  /* the list of last texts */
  await p.keyboard.press('Escape'); await p.evaluate(() => { for (const x of [...data.texts]) if (x !== App.text) Texts.remove(x.id); Vocab.put('דבורה', 'bee'); Texts.add('כלב דבורה', 'suggest'); Texts.add('Hello שלום לך', 'own'); Texts.add('כלב', 'own'); Texts.add('אבג', 'alpha'); });
  const en = q => q.evaluate(() => Object.fromEntries([...document.querySelectorAll('#textList li')].map(l => { const e = l.querySelector('.text-en'); return [l.querySelector('.text-line').textContent, e && !e.hidden ? e.textContent : null]; })));
  const list = async () => { await p.click('#textBtn'); await p.waitForFunction(() => [...document.querySelectorAll('.text-en')].every(e => e.hidden || e.textContent)); return en(p); }; let l = await list(), a0 = asked.length;
  ok('titles in English', l['כלב'] === 'dog' && l['כלב דבורה'] === 'dog, bee' && /^google:/.test(l['Hello שלום לך']) && l.Alphabet === null && Object.values(l).filter(Boolean).length === 4, l);
  await p.keyboard.press('Escape'); l = await list(); ok('not asked for again', asked.length === a0 && Object.values(l).filter(Boolean).length === 4, [asked.length, a0]); await p.click('#textList .icon-btn >> nth=0'); await p.waitForTimeout(100); ok('also after removing one', Object.entries(await en(p)).length === 4 && Object.entries(await en(p)).every(([t, e]) => t === 'Alphabet' || e), await en(p)); await p.keyboard.press('Escape');
  /* a word in its sentence: the marked word comes back marked */
  const seen = []; let mode2 = 'good';
  const c = await page({ net: r => {
    const u = new URL(r.request().url()), q = u.searchParams.get('q') || '';
    if (u.pathname === '/translate_a/t') {
      seen.push(q); const w = (/<span>(.*?)<\/span>/.exec(q) || [])[1];
      if (mode2 === 'down') return r.abort();
      if (mode2 === 'slow') return new Promise(d => setTimeout(d, 4000)).then(() => r.fulfill({ json: ['<span>too late</span>'] })).catch(() => {});
      return r.fulfill({ json: [mode2 === 'unmarked' ? 'no mark here' : `Some <span>${w === 'ההגנה' ? 'the protection' : w === 'לחם' ? 'the &quot;rye&quot; &amp; bread' : 'in:' + 'x'.repeat(w.length)}</span> text`] });
    }
    if (u.pathname === '/translate_a/single') return r.fulfill({ json: [[['the defense', q, null, null, 1], [null, null, null, 'hahagna']], [['noun', ['protection', 'defense', 'defence', 'security'], [], 'הגנה']], 'iw'] });
    return r.abort();
  } });
  const T = 'שלום & "ההגנה" על בית־ספר, <טוב>.\nבִּזְכוּת ההגנה שהוענקה לשמורה. אכלתי לחם טרי. לבד', pop = async (box, i) => { await c.keyboard.press('Escape'); await c.click(`${box} .w >> nth=${i}`); await c.waitForFunction(() => !/^…/.test(($('wordPop').querySelector('.wp-en') || {}).textContent || '…')); return c.textContent('#wordPop'); };
  await openText(c, T);
  let t = await pop('#reader', 1); ok('meaning in the sentence first, others below', /the protection.*protection, defense.*in this sentence/.test(t), t); ok('nothing undefined or false in the popup', !/undefined|false|null/.test(t), t);
  ok('the sentence is sent, safely written', seen[0] === 'שלום &amp; "<span>ההגנה</span>" על בית־ספר, &lt;טוב>.', seen[0]);
  await c.click('#wordPop >> text=Add to vocabulary'); await c.waitForFunction(() => (Vocab.find('ההגנה') || {}).tr); ok('saved: sentence and dictionary', await c.evaluate(() => Vocab.find('ההגנה').tr) === 'the protection (defense, security)', await c.evaluate(() => Vocab.find('ההגנה').tr));
  const s0 = seen.length; t = await pop('#reader', 1); ok('same place is not asked again; own meaning below', seen.length === s0 && t.includes('My vocabulary: the protection (defense, security)') && !/undefined|false/.test(t), t);
  /* every word of the text is marked at its own place, in all three modes */
  for (const m of ['read', 'type', 'write']) {
    await c.evaluate(() => { data.tr = {}; }); await mode(c, m); await c.waitForTimeout(80);
    const bad = await c.evaluate(async m => { const M = { read: '#reader', type: '#typeOrig', write: '#writeOrig' }[m], out = []; for (const el of document.querySelectorAll(M + ' .w')) { WordPop.hide(); el.click(); await new Promise(r => setTimeout(r, 60)); const src = $('wordPop').querySelector('.wp-src'); if (!src || !/in this sentence/.test(src.textContent)) out.push(el.textContent); } WordPop.hide(); return out; }, m);
    ok(`${m}: all words but the single one have a meaning in the sentence`, m === 'write' ? !bad.length : bad.length === 1 && bad[0] === 'לבד', bad);
  }
  ok('Type and Write send the whole sentence, also when a part ends inside it', await c.evaluate(() => { const s = 'אחת שתיים שלוש ארבע חמש שש.', p = splitParts(s, 3)[1], a = wordPlace(s, p.from, textModel(p.text), 1); return p.text === 'ארבע חמש שש.' && a.ctx === s && a.near.words[a.near.i] === 'חמש'; }));
  await mode(c, 'read'); t = await c.evaluate(async () => (await Translate.word('לחם', placeAround('אכלתי לחם טרי.', 1).near)).e); ok('special characters are read back', t === 'the "rye" & bread', t);
  for (mode2 of ['down', 'unmarked', 'slow']) { await c.evaluate(() => { data.tr = {}; }); const at = Date.now(); t = await pop('#reader', 1); ok(`${mode2}: the word alone is translated, soon`, !/in this sentence|too late/.test(t) && Date.now() - at < 3500, [t, Date.now() - at]); }
  /* a list of single words has no sentences */
  const s1 = seen.length; await c.keyboard.press('Escape'); await c.evaluate(() => { App.openText(Texts.add('כלב חתול', 'suggest'), 0); }); await pop('#reader', 0); ok('a word list sends no sentence', seen.length === s1, seen.slice(s1));
  /* offline */
  const q = await page(); await openText(q, 'שלום והבית קפיטריה');
  await q.click('#reader .w >> nth=0'); await q.waitForTimeout(150); ok('offline: built-in word', /hello|peace/i.test(await q.textContent('#wordPop'))); await q.keyboard.press('Escape');
  await q.click('#reader .w >> nth=1'); await q.waitForTimeout(300); ok('offline: word with prefixes', /house|home/i.test(await q.textContent('#wordPop')), await q.textContent('#wordPop')); await q.keyboard.press('Escape');
  await q.click('#reader .w >> nth=2'); await q.waitForTimeout(300); ok('offline: unknown word says so', (await q.textContent('#wordPop')).includes('No translation'), await q.textContent('#wordPop'));
  await q.keyboard.press('Escape'); await q.evaluate(() => { Texts.add('כלב חתול', 'suggest'); }); await q.click('#textBtn'); await q.waitForTimeout(500); l = await en(q); ok('offline: single words from the dictionary, no empty line for others', l['כלב חתול'] === 'dog, cat' && l['שלום והבית קפיטריה'] === null, l); await q.keyboard.press('Escape');
  await q.evaluate(() => { settings.onlineTranslate = false; }); const m0 = asked.length; await q.click('#reader .w >> nth=1'); ok('online translation can be switched off', asked.length === m0);
});
