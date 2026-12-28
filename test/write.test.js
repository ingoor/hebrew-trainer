const { run, mode, openText } = require('./lib.js');
run('writing', async ({ page, ok }) => {
  const p = await page();
  /* Every model letter, a little shaky, is accepted as itself; clearly different letters are refused */
  for (const script of ['cursive', 'print']) {
    const r = await p.evaluate(script => {
      buildLetters(script); const no = [], wrongOk = [], L = Object.keys(LETTERS); let refused = 0, all = 0, seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
      const ink = (c, a) => LETTERS[c].strokes.map(s => s.filter((_, i) => i % 2 === 0 || i === s.length - 1).map(([x, y]) => [x + rnd() * a, y + rnd() * a]));
      for (const c of L) for (const a of [0, 4]) { const q = recognize(ink(c, a), c, 'normal'); if (!q.ok) no.push([c, a, q.best]); }
      for (const c of L) for (const e of L) if (c !== e) { all++; if (!recognize(ink(c, 0), e, 'normal').ok) refused++; else wrongOk.push(c + '→' + e); }
      return { n: L.length, no, refused, all, wrongOk };
    }, script);
    ok(`${script}: 27 letters`, r.n === 27, r.n); ok(`${script}: every letter is accepted as itself`, !r.no.length, r.no); ok(`${script}: other letters are refused`, r.refused / r.all > 0.93, r);
    console.log(`  ${script}: ${r.refused} of ${r.all} other letters refused; accepted: ${r.wrongOk.join(' ')}`);
  }
  await p.evaluate(() => { buildLetters('cursive'); settings.autoCheck = 'off'; settings.animMode = 'off'; });
  /* Real pointer input on the pad */
  const draw = async ch => {
    const pts = await p.evaluate(ch => { const r = document.getElementById('padInk').getBoundingClientRect(), k = r.width / (FRAME.x1 - FRAME.x0); return LETTERS[ch].strokes.map(s => s.filter((_, i) => i % 3 === 0 || i === s.length - 1).map(([x, y]) => [r.left + (x - FRAME.x0) * k, r.top + (y - FRAME.y0) * k])); }, ch);
    for (const s of pts) { await p.mouse.move(...s[0]); await p.mouse.down(); for (const q of s.slice(1)) await p.mouse.move(...q); await p.mouse.up(); }
  };
  const prog = () => p.evaluate(() => { const r = App.run; return { ...r.p, att: r.s.att, miss: r.s.miss }; }), hl = () => p.evaluate(() => { const e = document.querySelector('#writeOrig .hl'); return e && e.textContent; }), res = () => p.textContent('#result');
  await openText(p, 'שלום, דנה.'); await mode(p, 'write'); await p.waitForTimeout(100);
  await p.click('#checkBtn'); ok('an empty pad is not counted', (await prog()).k === 0);
  await draw('ש'); await p.click('#checkBtn'); ok('a right letter', (await res()).includes('Correct'), await res()); await p.waitForTimeout(900); ok('the next letter', await hl() === 'ל', await hl());
  await draw('ם'); await p.keyboard.press('Enter'); ok('a wrong letter', (await res()).includes('Not quite'), await res()); ok('the right shape is shown for comparison', await p.locator('#padSvg .p-compare').count() === 1);
  await p.click('#result >> text=Try again'); ok('Try again clears the pad', await p.evaluate(() => Pad.count()) === 0);
  await draw('ל'); await draw('ל'); await p.keyboard.press('Backspace'); const n = await p.evaluate(() => Pad.count()); ok('Backspace takes one stroke back', n === await p.evaluate(() => LETTERS['ל'].strokes.length * 2 - 1), n);
  await p.click('#clearPadBtn'); await draw('ל'); await p.click('#checkBtn'); await p.waitForTimeout(900);
  let s = await prog(); ok('counts', s.k === 3 && s.e === 1 && s.miss['ל'].n === 1, s);
  await draw('ת'); await p.click('#checkBtn'); await p.click('#result >> text=I wrote it right'); s = await prog(); ok('"I wrote it right" takes the mistake back', s.e === 1 && !s.miss['ו'], s); await p.waitForTimeout(900);
  await draw('ם'); await p.click('#checkBtn'); await p.click('#undoLetterBtn'); s = await prog(); ok('"was wrong" counts as a mistake', s.e === 2 && s.miss['ם'].n === 1 && await hl() === 'ם', s);
  await p.click('#result >> text=Try again'); await draw('ם'); await p.click('#checkBtn'); await p.waitForTimeout(100);
  ok('the word is spoken and explained', (await p.evaluate(() => spoken)).includes('שלום') && /hello|peace/i.test(await p.textContent('#writeMeaning')), await p.textContent('#writeMeaning'));
  await p.waitForTimeout(900); ok('punctuation and spaces are skipped', await hl() === 'ד', await hl());
  ok('own handwriting is shown', await p.locator('#written .wl').count() === 4);
  /* automatic check */
  await p.evaluate(() => { settings.autoCheck = '0.5'; }); await draw('ד'); await p.waitForTimeout(700); ok('automatic check', (await res()).includes('Correct'), await res()); await p.waitForTimeout(900);
  /* a new letter may begin before the pad has moved on */
  await draw('נ'); await p.click('#checkBtn'); await draw('ה'); await p.click('#checkBtn').catch(() => {}); await p.waitForTimeout(300);
  ok('finished: card and rating', await p.isVisible('#cardWrap') && (await prog()).done, await res()); ok('full stop at the end is skipped', (await p.textContent('#cardIn')).includes('inished'));
  s = await p.evaluate(() => [skillData('cursive').progress.length, skillData('print').progress.length, skillData('type').progress.length]); ok('stored for cursive only', s.join() === '1,0,0', s);
  /* always cursive, also when print was saved; what was recorded for print stays and can still be seen */
  await p.click('#cardIn >> text=Again'); await p.waitForTimeout(150); await draw('ש'); await p.click('#checkBtn'); ok('again', (await res()).includes('Correct'), await res());
  s = await p.evaluate(() => { const names = () => { Progress.renderStats(); return [...document.querySelectorAll('#statsBox .seg button')].map(b => b.textContent).join(); }, a = names(); skillData('print').progress.push({ ...skillData('cursive').progress[0], id: 'x' }); const b = names(); skillData('print').progress.pop(); return [document.querySelector('#scriptSel'), 'script' in cleanSettings({ script: 'print' }), App.run.skill, a, b]; });
  ok('no choice of print', !s[0] && !s[1] && s[2] === 'cursive' && s[3] === 'Typing,Writing cursive' && s[4] === 'Typing,Writing cursive,Writing print', s);
  /* finger ignored after a pen; model and outline buttons; resize keeps the ink */
  await p.waitForTimeout(900); const fire = (type, kind) => p.evaluate(([t, k]) => { const f = document.getElementById('padFrame'), r = f.getBoundingClientRect(); f.dispatchEvent(new PointerEvent(t, { pointerId: k === 'pen' ? 5 : 6, pointerType: k, clientX: r.left + 50, clientY: r.top + 50, bubbles: true, cancelable: true, pressure: .5 })); }, [type, kind]);
  await fire('pointerdown', 'pen'); await fire('pointerup', 'pen'); const c1 = await p.evaluate(() => Pad.count()); await fire('pointerdown', 'touch'); await fire('pointerup', 'touch'); ok('a hand on the screen does not draw while a pen is used', c1 === 1 && await p.evaluate(() => Pad.count()) === 1);
  await p.click('#modelBtn'); ok('"How to write" hides the model', !(await p.isVisible('#modelSvg'))); await p.click('#outlineBtn'); ok('"Outline" hides the outline', await p.locator('#padSvg .p-outline').count() === 0);
  await p.setViewportSize({ width: 936, height: 702 }); await p.waitForTimeout(150); ok('ink survives a new size', await p.evaluate(() => Pad.count()) === 1);
  /* the model is off: it is shown after a mistake, until the letter is right */
  await p.click('#clearPadBtn'); const ex = await p.evaluate(() => MODES.write.run && document.querySelector('#writeOrig .hl').textContent), bad = ex === 'ש' ? 'ל' : 'ש', seen = () => p.isVisible('#padHelp .help-svg'); ok('no help before the check', !(await seen())); await draw(bad); await p.click('#checkBtn'); ok('help after a mistake', await seen() && !(await p.isVisible('#modelSvg')) && await p.evaluate(() => Help.letter) === ex, [ex, await res()]);
  await p.click('#result >> text=Try again'); ok('still there while writing again', await seen()); await draw(ex); await p.click('#checkBtn'); ok('gone when it is right', !(await seen()) && (await res()).includes('Correct'), await res()); await p.waitForTimeout(900);
  /* a text without Hebrew letters in one part */
  await openText(p, 'שלום. 1 2 3 4 5 6. שלום'); await p.click('#nextBtn'); await p.waitForTimeout(100); ok('a part without letters says so', (await res()).includes('no Hebrew letters'), await res());
  await p.click('#nextBtn'); await p.waitForTimeout(100); ok('and the next part can be written', await hl() === 'ש');
});
