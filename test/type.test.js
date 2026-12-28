const { run, mode, openText } = require('./lib.js');
run('typing', async ({ page, ok }) => {
  const p = await page(), prog = () => p.evaluate(() => { const r = App.run; return { ...r.p, att: r.s.att, miss: r.s.miss }; }), typed = () => p.evaluate(() => [...document.querySelectorAll('#typed .t')].map(e => e.textContent + (e.classList.contains('bad') ? '!' : '')).join(''));
  await openText(p, 'שלום, דנה'); await mode(p, 'type');
  const code = c => p.evaluate(c => { for (const [k, f] of Object.entries(HEB)) if (f[0] === c) return k; return c === ' ' ? 'Space' : ''; }, c);
  await p.keyboard.press('KeyA'); ok('a right letter (key a = ש)', await typed() === 'ש', await typed());
  await p.keyboard.press('KeyA'); ok('a wrong letter is shown as wrong', await typed() === 'שש!', await typed());
  await p.keyboard.press('KeyK'); ok('the next key overwrites it', await typed() === 'של');
  await p.keyboard.press('Backspace'); ok('Backspace', await typed() === 'ש');
  await p.keyboard.press('KeyK');
  let s = await prog(); ok('letters and mistakes are counted', s.k === 4 && s.e === 1 && s.miss['ל'].inst['ש'] === 1, s);
  /* tapping the keyboard on the screen */
  for (const c of 'ום') await p.click(`#kb [data-code=${await code(c)}]`);
  ok('tapping keys types too', await typed() === 'שלום', await typed());
  ok('the finished word is spoken', (await p.evaluate(() => spoken)).includes('שלום') === false, await p.evaluate(() => spoken));   // "שלום," ends with the comma
  await p.click('#kb [data-code=Quote]'); await p.waitForTimeout(150);
  ok('the word is spoken with its punctuation gone', (await p.evaluate(() => spoken)).includes('שלום'), await p.evaluate(() => spoken));
  ok('its meaning is shown', /hello|peace/i.test(await p.textContent('#typeMeaning')), await p.textContent('#typeMeaning'));
  await p.click('#kb [data-code=Space]');
  await p.keyboard.press('KeyS'); await p.keyboard.press('KeyB'); await p.keyboard.press('KeyV'); await p.waitForTimeout(100);
  ok('the finished card is shown', await p.isVisible('#cardWrap'), await typed());
  s = await prog(); ok('the run is finished', s.done && s.k === 11 && s.e === 1, s);
  ok('the text knows it was typed', await p.evaluate(() => App.text.did.type) === 1);

  /* capital letters, punctuation, line breaks, characters no key has, final letters */
  const T = 'Windows בית־ספר (טוב)?\n“כן”… é 5%'; await openText(p, T);
  const want = await p.evaluate(() => textModel(App.text.text).targets.map(t => t.ch));
  for (let i = 0; i < 60 && !(await p.isVisible('#cardWrap')); i++) {
    const k = await p.evaluate(() => { const e = document.querySelector('#kb .key.next:not([data-code^=Shift])'); return e && [e.dataset.code, !!document.querySelector('#kb .key.next[data-code^=Shift]')]; });
    if (!k) { ok('every character has a key', false, [i, want.join('')]); break; }
    if (k[1]) await p.keyboard.down('Shift'); await p.keyboard.press(k[0]); if (k[1]) await p.keyboard.up('Shift');
  }
  s = await prog(); ok('following the marked keys types a mixed text without a mistake', s.done && s.e === 0, [s, await typed()]);

  /* shift by tapping */
  await openText(p, '!א'); await p.click('#kb [data-code=ShiftLeft]'); await p.click('#kb [data-code=Digit1]'); ok('tapped Shift', await typed() === '!', await typed());

  /* pause, restart, keys while a dialog or the popup is open */
  await openText(p, 'שלום לכולם'); await p.keyboard.press('KeyA'); await p.keyboard.press('Escape'); ok('Esc pauses', await p.isVisible('#cardWrap') && await p.evaluate(() => App.paused));
  const ms = await p.evaluate(() => App.run.ms); await p.waitForTimeout(300); ok('the clock stands still', await p.evaluate(() => App.run.ms) === ms);
  await p.keyboard.press('KeyK'); ok('keys do nothing while paused', await typed() === 'ש'); await p.keyboard.press('Enter'); ok('Enter continues', !(await p.isVisible('#cardWrap')));
  await p.keyboard.press('KeyK'); ok('typing goes on', await typed() === 'של');
  await p.click('#setBtn'); await p.keyboard.press('KeyU'); ok('keys do nothing in Settings', await typed() === 'של'); await p.keyboard.press('Escape'); await p.waitForTimeout(60); ok('Esc closes only the dialog', !(await p.evaluate(() => App.paused)) && !(await p.evaluate(() => !!document.querySelector('dialog[open]'))));
  ok('after Settings the keys belong to the text', await p.evaluate(() => document.activeElement === document.body), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 90)));
  await p.click('#heatBtn'); ok('weak letters on the keys', await p.locator('#kb .h-none').count() > 10); await p.keyboard.press('Space'); ok('after tapping a button keys type again', (await typed()).startsWith('של '), await typed());
  await p.keyboard.press('Control+Enter'); ok('Ctrl+Enter starts again', await typed() === '');

  /* parts: next part by Enter; the clean words are noted with the vocabulary, the review date stays */
  await p.evaluate(async () => { await Vocab.add('שלום'); Vocab.find('שלום').s = { st: 1, p: 0, d: dayStart(5), i: 5, e: 2.5, n: 3, l: 0, x: 0 }; settings.typePart = 5; });
  await openText(p, 'שלום. שלום אבא אמא ילד. סוף');
  const d0 = await p.evaluate(() => Vocab.find('שלום').s.d);
  const go = async () => { for (let i = 0; i < 80 && !(await p.isVisible('#cardWrap')); i++) await p.keyboard.press(await p.evaluate(() => document.querySelector('#kb .key.next').dataset.code)); };
  await go(); ok('a part ends with a card', (await p.textContent('#cardIn')).includes('Part 1 of'), await p.textContent('#cardIn'));
  ok('vocabulary: typed counter goes up, date stays', await p.evaluate(d => { const v = Vocab.find('שלום'); return v.pr.type === 1 && v.s.d === d; }, d0));
  await p.keyboard.press('Enter'); ok('Enter opens the next part', (await p.textContent('#posText')).startsWith('Part 2'));
  await go(); ok('the end of the text', (await p.textContent('#cardIn')).includes('Text finished'));
  await p.click('#cardIn >> text=Write this part'); ok('"Write this part" opens the same words', (await p.textContent('#writeOrig')).includes('סוף'), await p.textContent('#writeOrig'));

  /* idle: the clock stops after 30 seconds and does not count them */
  await mode(p, 'type'); await openText(p, 'שלום לכולם'); await p.keyboard.press('KeyA'); await p.evaluate(() => { App.run.c.active -= 40000; App.run.c.since -= 40000; });
  ok('idle time is not counted', await p.evaluate(() => App.run.idle && App.run.ms < 2000)); await p.waitForTimeout(1200); ok('the clock is stopped', !(await p.evaluate(() => App.run.c.running)));
});
