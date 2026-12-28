// Settings: phonetic keyboard, hands, wrong letters, hidden parts, goal by texts, resets.
const { run, mode, openText } = require('./lib.js');
run('typing options and settings', async ({ page, ok }) => {
  const p = await page(), set = o => p.evaluate(o => { Object.assign(settings, o); Settings.changed(); MODES[App.mode].refresh(); }, o), typed = () => p.evaluate(() => $('typed').textContent);
  await mode(p, 'type');
  /* phonetic */
  await set({ inputMode: 'phonetic' }); await openText(p, 'שלום בן');
  for (const k of ['w', 'l', 'u', 'Shift+M', ' ', 'b', 'Shift+N']) await p.keyboard.press(k);
  ok('phonetic letters, Shift gives final forms', await p.evaluate(() => App.run.p.k === 7 && App.run.p.e === 0 && App.run.complete), await typed());
  ok('its keys show both letters', await p.evaluate(() => { const b = document.querySelector('#kb [data-code=KeyW]') || [...document.querySelectorAll('#kb .key')].find(e => /w/i.test(e.textContent)); return /ש/.test(b.textContent) && /w/i.test(b.textContent); }));
  for (const w of [1280, 390]) { await p.setViewportSize({ width: w, height: 800 }); await openText(p, 'גשם צהוב פה, ץ!'); await p.waitForTimeout(60); const bad = await p.evaluate(() => [...'אבגדהוזחטיכךלמםנןסעפףצץקרשת'].filter(c => { const o = [...document.querySelectorAll('#kb .key')].some(b => b.textContent.includes(c)); return !o; })); ok(`phonetic: every letter has a key at ${w} px`, !bad.length, bad); }
  await p.setViewportSize({ width: 1280, height: 800 });
  /* wrong letters must be removed by hand */
  await set({ inputMode: 'map', autoSelect: false }); await openText(p, 'שלום');
  await p.keyboard.press('KeyT'); await p.keyboard.press('KeyA'); ok('a wrong letter blocks', await p.evaluate(() => App.run.p.k) === 1 && await typed() === 'א', await typed());
  ok('Backspace is the next key', await p.evaluate(() => /⌫|Back/i.test((document.querySelector('#kb .key.next') || {}).textContent || '')), await p.evaluate(() => (document.querySelector('#kb .key.next') || {}).outerHTML));
  await p.keyboard.press('Backspace'); await p.keyboard.press('KeyA'); ok('then the right one goes in', await typed() === 'ש', await typed());
  await set({ autoSelect: true, showErrors: false }); await openText(p, 'שלום'); await p.keyboard.press('KeyT'); ok('wrong letters without a mark', await p.locator('#typed .bad').count() === 0); await set({ showErrors: true }); ok('and with it', await p.locator('#typed .bad').count() === 1);
  /* hands */
  await openText(p, 'שלג שמח'); await p.waitForTimeout(80);
  const act = () => p.evaluate(() => [...document.querySelectorAll('#handsSvg .h-act')].filter(e => e.style.display !== 'none').map(e => e.getAttribute('href')).join());
  ok('hands: the left little finger types ש', await p.isVisible('#handsSvg') && await act() === '#hf-L5', await act()); await p.keyboard.press('KeyA'); ok('then the right hand types ל', /hf-R/.test(await act()), await act());
  const d = () => p.evaluate(() => document.querySelector('#hf-R3').getAttribute('d')); const d1 = await d(); await p.waitForTimeout(700); ok('the hand moves', await d() !== d1);
  await p.click('#handsBtn'); ok('hands off', !(await p.isVisible('#handsSvg'))); await p.click('#handsBtn'); ok('and on', await p.isVisible('#handsSvg'));
  /* speech and meaning */
  await set({ sayFirst: true, spellLetters: false, sayWord: false, meaningPlace: 'word' }); await p.evaluate(() => { spoken.length = 0; }); await openText(p, 'שלום בית'); await p.waitForTimeout(60);
  for (const k of ['KeyA', 'KeyK', 'KeyU', 'KeyO', 'Space']) await p.keyboard.press(k); await p.waitForTimeout(80); ok('each word is said before it is typed', (await p.evaluate(() => spoken.join())) === 'שלום,בית', await p.evaluate(() => spoken.join()));
  await p.waitForTimeout(150); ok('the meaning is above the word', await p.isVisible('#wordTip') && /hello|peace/.test(await p.innerText('#wordTip'))); await p.waitForTimeout(3000); ok('for 3 seconds', !(await p.isVisible('#wordTip')));
  /* hidden parts */
  await set({ showTimer: false, showStats: false, showProgress: false }); ok('clock, statistics and progress can be hidden', !(await p.isVisible('#clock')) && !(await p.isVisible('#live')) && !(await p.isVisible('#chip')) && await p.locator('#tabs button:visible').count() === 2); await set({ showTimer: true, showStats: true, showProgress: true });
  /* goal in texts */
  await set({ goalType: 'texts', goalTexts: 2 }); await p.evaluate(() => showChip()); ok('goal in texts', /\/2 texts/.test(await p.innerText('#chip')), await p.innerText('#chip'));
  /* every setting has a control, and the dialog keeps its groups open */
  await p.click('#setBtn'); await p.evaluate(() => document.querySelectorAll('#setBody details').forEach(d => { d.open = true; })); await p.selectOption('#setBody select:has(option[value=texts]):has(option[value=minutes])', 'minutes'); ok('the goal field follows its unit', /min/.test(await p.evaluate(() => [...document.querySelectorAll('#setBody .set')].find(e => e.textContent.startsWith('Daily goal') && e.querySelector('output')).textContent)) && await p.evaluate(() => document.querySelectorAll('#setBody details[open]').length) > 5);
  await p.click('#setBody >> text=Listen'); await p.waitForTimeout(100); ok('voice test', (await p.evaluate(() => spoken.join())).includes('מה שלומך'));
  /* what is new, and the Change Log */
  await p.evaluate(() => { document.querySelectorAll('#setBody details').forEach(d => { d.open = /^About/.test(d.firstChild.textContent); }); });
  ok('the newest entry is this version', await p.evaluate(() => CHANGES[0].v === APP_VERSION)); ok('sw.js has the same version', require('fs').readFileSync(__dirname + '/../sw.js', 'utf8').includes(`VERSION = '${await p.evaluate(() => APP_VERSION)}'`));
  ok('every entry is complete', await p.evaluate(() => CHANGES.every(c => c.v && c.short && c.all.length)));
  ok('About shows the short changes, the log is closed', await p.isVisible('.whats-new') && !(await p.isVisible('.change')));
  await p.click('#setBody summary >> text=Change Log'); ok('the log opens with the last 10 versions', await p.locator('.change:visible').count() === 10);
  /* resets */
  await p.evaluate(() => { data.ui.skill = 'type'; Settings.render(); document.querySelectorAll('#setBody details').forEach(d => { d.open = true; }); }); await p.click('text=Delete the letter statistics…'); await p.click('#askBody .primary'); await p.waitForTimeout(80);
  ok('letter statistics start again, progress stays', await p.evaluate(() => { const d = skillData('type'); return d.sessions.length === 0 && d.progress.length > 0 && data.wiped['type.letters'] > 0; }));
  await p.click('text=Delete ratings and records…'); await p.click('#askBody .primary'); await p.waitForTimeout(80); ok('progress starts again', await p.evaluate(() => skillData('type').progress.length === 0));
  await p.click('#setBody button >> text=Standard settings'); await p.click('#askBody .primary'); await p.waitForTimeout(80); ok('standard settings', await p.evaluate(() => JSON.stringify(settings) === JSON.stringify(DEFAULTS)));
  /* not remembering */
  await p.evaluate(() => { settings.fontSize = 40; settings.remember = false; saveSettings(); return Store.flush(); }); await p.reload(); await p.waitForFunction('typeof App !== "undefined" && App.ready'); ok('settings are not remembered when that is off', await p.evaluate(() => settings.fontSize === 28 && settings.remember === false));
  /* pasting */
  await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const c = new DataTransfer(); c.setData('text/plain', 'כותרת\nמילה חדשה כאן'); c.setData('text/html', '<h2>כותרת</h2><p>מילה <b>חדשה</b> כאן</p><script>window.hacked=1</script>'); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: c, bubbles: true, cancelable: true })); });
  await mode(p, 'read'); await p.waitForTimeout(200); ok('Ctrl+V opens the text with its format', await p.locator('#reader .sec h2').count() === 1 && await p.locator('#reader b').count() === 1 && await p.evaluate(() => !window.hacked && App.text.text === 'כותרת\nמילה חדשה כאן'), await p.evaluate(() => App.text));
});
