// Writing word by word and the whole text: one box per letter.
const { run, mode, openText } = require('./lib.js');
run('writing words and texts', async ({ page, ok }) => {
  const p = await page(); await mode(p, 'write');
  await p.evaluate(() => { settings.autoCheck = 'off'; settings.sayLetter = false; saveSettings(); });
  await p.selectOption('#unitSel', 'word'); await openText(p, 'גד בא, דג'); await p.waitForTimeout(150);
  /* draws the model of letter `as` into box k */
  const draw = async (k, as) => {
    const pts = await p.evaluate(([k, as]) => { const s = MODES.write.sheet, c = s.cells[k], r = $('sheet').getBoundingClientRect(); return LETTERS[as || c.ch].strokes.map(st => st.map(q => [r.left + (c.ox + q[0] - c.F.x0) * s.scale, r.top + (c.oy + q[1] - c.F.y0) * s.scale])); }, [k, as]);
    for (const st of pts) { await p.mouse.move(...st[0]); await p.mouse.down(); for (let i = 1; i < st.length; i++) await p.mouse.move(...st[i], { steps: 3 }); await p.mouse.up(); }
  };
  const st = () => p.evaluate(() => MODES.write.sheet.cells.map(c => c.st).join()), n = () => p.evaluate(() => MODES.write.sheet.cells.length);
  ok('one box for each letter of the word', await n() === 2 && await p.locator('#sheetSvg .cell').count() === 2 && !(await p.isVisible('#padStage')));
  ok('the word is marked in the text', await p.evaluate(() => [...document.querySelectorAll('#writeOrig .hl')].map(e => e.textContent).join('')) === 'גד');
  ok('its meaning is shown when it begins', await p.evaluate(() => MODES.write.sheet.focusIndex()) === 0);
  await draw(0); await draw(1, 'ש'); ok('ink in both boxes', await st() === 'ink,ink', await st()); await p.click('#undoBtn'); ok('undo takes the last stroke back', (await p.evaluate(() => MODES.write.sheet.cells[1].strokes.length)) === (await p.evaluate(() => LETTERS['ש'].strokes.length)) - 1); await p.click('#clearPadBtn'); ok('clear', await st() === 'empty,empty'); await draw(0); await draw(1, 'ש'); await p.click('#checkBtn'); await p.waitForTimeout(50);
  ok('a wrong box is marked, the right one kept', await st() === 'ok,wrong', await st()); await draw(1); await p.click('#checkBtn'); ok('correct after writing again', await st() === 'ok,ok', await st());
  await p.waitForFunction(() => MODES.write.sheet.cells[0].ch === 'ב'); ok('the next word follows by itself', await n() === 2); await draw(0, 'ל'); await draw(1); await p.click('#checkBtn'); ok('wrong again', await st() === 'wrong,ok', await st()); await p.click('.cell-ok-btn'); await p.waitForTimeout(60);
  ok('“I wrote it right” counts', await p.evaluate(() => App.run.p.k === 5 && App.run.p.e === 1), await p.evaluate(() => App.run.p));
  await p.waitForFunction(() => MODES.write.sheet.cells[1] && MODES.write.sheet.cells[1].ch === 'ג'); await draw(0); await draw(1); await p.click('#checkBtn'); await p.waitForTimeout(80); ok('finished after the last word', await p.isVisible('#cardWrap') && await p.evaluate(() => App.run.p.done && App.run.p.k === 7));
  /* whole text, on pages */
  await p.selectOption('#unitSel', 'text'); await openText(p, 'גד בא לגן דוד רב. '.repeat(6).trim()); await p.waitForTimeout(150);
  const pages = await p.innerText('#pageInfo'); ok('a long text has pages', /Page 1 of [2-9]/.test(pages), pages); ok('no box outside the page', await p.evaluate(() => { const s = MODES.write.sheet, r = $('sheet').getBoundingClientRect(); return s.cells.filter(c => c.page === 0).every(c => c.ox >= 0 && (c.ox + c.w) * s.scale <= r.width + 1 && (c.oy + c.F.y1 - c.F.y0) * s.scale <= r.height + 1); }));
  await p.click('#pageNext'); ok('next page', /Page 2/.test(await p.innerText('#pageInfo'))); await p.click('#pageBack');
  const a = await p.evaluate(() => MODES.write.sheet.scale); for (let i = 0; i < 3; i++) await p.click('#sizeDownBtn'); await p.waitForTimeout(80); const b = await p.evaluate(() => MODES.write.sheet.scale); ok('smaller letters', Math.abs(b / a - 0.7) < 0.02 && await p.innerText('#sizeOut') === '70%', [a, b]); for (let i = 0; i < 3; i++) await p.click('#sizeUpBtn');
  /* a whole short text, checked by itself */
  await openText(p, 'גד בא'); await p.waitForTimeout(120); await p.evaluate(() => { settings.autoCheck = '0.5'; }); for (let i = 0; i < 4; i++) await draw(i); await p.waitForTimeout(900); ok('checked when the pen rests', await p.isVisible('#cardWrap') && await p.evaluate(() => App.run.p.k === 4 && App.run.p.e === 0), await st());
  /* more room */
  await openText(p, 'גד בא'); await p.click('#zoomBtn'); await p.waitForTimeout(80); ok('zoom hides the rest', !(await p.isVisible('header')) && !(await p.isVisible('#writeOrig')) && await p.isVisible('#sheet')); await p.click('#zoomBtn'); ok('and shows it again', await p.isVisible('header'));
  await p.click('#modelBtn'); ok('the model can be shown here on its own', await p.isVisible('.model-panel') && await p.evaluate(() => settings.showModelMulti && settings.showModel));
  /* letter by letter: size, meaning at the start of a word */
  await p.selectOption('#unitSel', 'letter'); await openText(p, 'שלום'); await p.waitForTimeout(150); ok('the pad is back', await p.isVisible('#padFrame') && !(await p.isVisible('#sheet'))); ok('meaning before writing', /hello|peace/.test(await p.innerText('#writeMeaning')));
  const w1 = await p.evaluate(() => $('padFrame').offsetHeight); await p.evaluate(() => { settings.writeSize = 50; MODES.write.refresh(); }); ok('a smaller pad', Math.abs(await p.evaluate(() => $('padFrame').offsetHeight) / w1 - 0.5) < 0.03);
  /* phone */
  await p.setViewportSize({ width: 360, height: 740 }); await p.selectOption('#unitSel', 'word'); await openText(p, 'להתראות'); await p.waitForTimeout(150); ok('fits on a phone', await p.evaluate(() => { const s = MODES.write.sheet, r = $('sheet').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && s.cells.every(c => c.ox >= -1 && c.oy >= -1 && (c.ox + c.w) * s.scale <= r.width + 1 && (c.oy + c.F.y1 - c.F.y0) * s.scale <= r.height + 1); }));
});
