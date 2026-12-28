const { run, mode, openText } = require('./lib.js');
run('one text in three modes, parts', async ({ page, ok }) => {
  const p = await page();
  /* Splitting: no word lost, doubled or moved, parts not longer than asked */
  const r = await p.evaluate(() => {
    const W = ['שלום', 'בְּרֵאשִׁית', 'Windows', '3.14', 'בית־ספר', 'א.', 'מה?', 'כן,', '"היי!"', 'ארה״ב', '–', '😀', 'הלך;'], out = [];
    let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
    const texts = [EXAMPLE_TEXT, ALPHABET_TEXT, Array(500).fill('מילה').join(' '), 'א', '- אחד\n- שתיים\n\n\n- שלוש'];
    for (let i = 0; i < 300; i++) texts.push(Array.from({ length: 1 + rnd(120) }, () => W[rnd(W.length)] + (rnd(9) ? ' ' : '\n')).join(''));
    for (const raw of texts) { const t = normalizeFull(raw), words = t.match(/\S+/g); for (const max of [1, 6, 25, 60]) {
      const parts = splitParts(t, max), got = parts.flatMap(x => x.text.match(/\S+/g));
      let from = 0; const okFrom = parts.every(x => { const y = x.from === from && x.n === countWords(x.text) && x.n <= max && x.n > 0; from += x.n; return y; });
      if (got.join('|') !== words.join('|') || !okFrom) out.push([max, t.slice(0, 80)]);
      const m = textModel(t); if (m.targets.map(x => x.disp).join('') !== t) out.push(['model', t.slice(0, 80)]);
    } }
    return { n: texts.length * 4, out: out.slice(0, 5) };
  });
  ok(`splitting ${r.n} times keeps every word`, !r.out.length, r.out);

  const sent = i => `זה המשפט מספר ${i} והוא ארוך מאוד מאוד.`, T = Array.from({ length: 60 }, (_, i) => sent(i + 1)).join(' ');
  await openText(p, T);
  await p.evaluate(() => { document.getElementById('reader').scrollTop = 500; }); await p.waitForTimeout(400);
  const read = await p.evaluate(() => App.text.place.read); ok('reading place is kept', read > 5, read);
  await mode(p, 'type'); ok('Type shows the first part of the same text', (await p.textContent('#typeOrig')).startsWith('זה המשפט מספר 1 '));
  await p.click('#nextBtn'); await p.click('#nextBtn'); const typePos = await p.textContent('#posText'); ok('Type goes on by part', typePos.startsWith('Part 3 of'), typePos);
  await mode(p, 'write'); ok('Write shows the first part of the same text', (await p.textContent('#writeOrig')).startsWith('זה המשפט מספר 1'));
  await p.click('#nextBtn'); const writePos = await p.textContent('#posText');
  await mode(p, 'read'); await p.waitForTimeout(100); ok('reading place after two other modes', Math.abs(await p.evaluate(() => App.text.place.read) - read) < 3);
  await mode(p, 'type'); ok('typing place after switching', await p.textContent('#posText') === typePos);
  await mode(p, 'write'); ok('writing place after switching', await p.textContent('#posText') === writePos);
  await p.evaluate(() => Store.flush()); await p.reload(); await p.waitForFunction('typeof App !== "undefined" && App.ready');
  ok('after a reload: mode and place', await p.evaluate(() => App.mode) === 'write' && await p.textContent('#posText') === writePos);
  ok('after a reload: text', await p.evaluate(t => App.text.text === t, T));
  await mode(p, 'type'); ok('after a reload: typing place', await p.textContent('#posText') === typePos);
  await mode(p, 'read'); await p.waitForTimeout(200); ok('after a reload: reading place', Math.abs(await p.evaluate(() => App.text.place.read) - read) < 3);

  /* Text dialog: paste, suggested, alphabet, list of 20, remove */
  await p.click('#textBtn'); await p.fill('#pasteIn', 'hello'); await p.click('#pasteForm button[type=submit]'); ok('a text without Hebrew is refused', (await p.textContent('#pasteMsg')).length > 5);
  await p.fill('#pasteIn', 'חתול שחור\nישן'); await p.click('#pasteForm button[type=submit]'); ok('a pasted text is opened', await p.evaluate(() => App.text.text) === 'חתול שחור\nישן');
  await p.click('#textBtn'); await p.click('#singleBtn'); const sug = await p.evaluate(() => [App.text.src, countWords(App.text.text), new Set(App.text.text.replace(/\s/g, '')).size]);
  ok('single words: 20 words with all 27 letters', sug[0] === 'suggest' && sug[1] === 20 && sug[2] >= 27, sug);
  await p.click('#textBtn'); await p.click('#alphaBtn'); ok('alphabet', await p.evaluate(() => App.text.text === ALPHABET_TEXT));
  for (let i = 0; i < 25; i++) await p.evaluate(i => Texts.add('טקסט מספר ' + i), i);
  ok('at most 20 texts', await p.evaluate(() => data.texts.length) === 20);
  await openText(p, 'חתול שחור'); await p.click('#textBtn'); await p.click('#textList .icon-btn >> nth=0'); ok('a text can be removed', await p.locator('#textList li').count() === 19); await p.keyboard.press('Escape');

  /* Type from here / write from here */
  await openText(p, T); await mode(p, 'read'); await p.click('#reader .w >> nth=20'); await p.click('#wordPop >> text=Write from here');
  ok('"Write from here" opens the part with that word', await p.evaluate(() => App.mode === 'write' && MODES.write.position().text !== 'Part 1 of 60'), await p.textContent('#posText'));
});
