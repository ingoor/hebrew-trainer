// While Gemini writes: the turning arrow and what is happening, also on e-ink (Gemini is simulated, piece by piece).
const { run } = require('./lib.js');
run('Gemini progress', async ({ page, ok }) => {
  const fake = () => {
    const real = window.fetch; localStorage.setItem('hebrew-trainer.genkey', 'KEY');
    window.fetch = (u, o) => !String(u).includes('generativelanguage') ? real(u, o) : new Promise((res, rej) => {
      o.signal.addEventListener('abort', () => rej(new DOMException('', 'AbortError')));
      window.busy = status => res(new Response('{}', { status }));
      window.accept = () => res(new Response(new ReadableStream({ start(c) {
        window.piece = (text, end) => { c.enqueue(new TextEncoder().encode('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, ...(end && { finishReason: 'STOP' }) }] }) + '\n')); if (end) c.close(); };
      } }), { status: 200 }));
    });
  };
  const stat = (p, t) => p.waitForFunction(t => document.getElementById('genStat').textContent === t, t).then(() => true, () => false);
  const shot = async (p, n) => { if (process.env.SHOT) await p.locator('#genDlg').screenshot({ path: `${process.env.SHOT}-${n}.png` }); };
  const turn = p => p.evaluate(() => getComputedStyle(document.getElementById('genWheel')).transform);
  const p = await page({ init: fake });
  await p.evaluate(() => Gemini.open()); ok('no arrow before the start', !(await p.isVisible('#genWheel')));
  await p.click('#genGo'); ok('names the model it waits for', await stat(p, 'Waiting for Gemini Helium…') && await p.isVisible('#genWheel'));
  const a = await turn(p); await p.waitForTimeout(200); ok('the arrow turns', a !== await turn(p));
  await p.evaluate(() => busy(503)); ok('busy: says so and names the next model', await stat(p, 'Gemini Helium is busy. Waiting for Gemini 3.8 Flash…')); await shot(p, 'paper');
  await p.evaluate(() => busy(429)); ok('allowance used up: says so', await stat(p, 'Gemini 3.8 Flash has no free allowance left. Waiting for Gemini 3.5 Flash-Lite…'));
  await p.evaluate(() => accept()); ok('accepted', await stat(p, 'Gemini 3.5 Flash-Lite has accepted the request and prepares the text…'));
  await p.evaluate(() => piece('{"title":"סיפור","paragraphs":["זה סיפור')); ok('counts the words', await stat(p, 'Writing the text: 3 of about 200 words'));
  await p.evaluate(() => piece(' קצר')); ok('the count goes on', await stat(p, 'Writing the text: 4 of about 200 words'));
  await p.evaluate(() => piece('."]}', true)); await p.waitForFunction(() => App.text.src === 'gemini'); await p.evaluate(() => Gemini.open());
  ok('afterwards the arrow and the line are gone', !(await p.isVisible('#genWheel')) && await p.innerText('#genStat') === '');
  await p.click('#genGo'); await stat(p, 'Waiting for Gemini Helium…'); await p.click('#genDlg .close'); await p.waitForFunction(() => !document.getElementById('genGo').disabled); await p.evaluate(() => Gemini.open());
  ok('closed while waiting: no arrow either', !(await p.isVisible('#genWheel')) && await p.innerText('#genMsg') === '');
  /* E-ink: nothing moves by itself; one step every 5 seconds */
  const e = await page({ init: fake, size: { width: 620, height: 830 } }); await e.evaluate(() => { Look.set('look', 'eink'); Gemini.open(); });
  await e.click('#genGo'); await e.evaluate(() => accept()); await e.waitForFunction(() => window.piece); await e.evaluate(() => piece('{"title":"סיפור","paragraphs":["זה סיפור')); await stat(e, 'Writing the text: 3 of about 200 words');
  const b = await turn(e); await e.evaluate(() => piece(' קצר')); await e.waitForTimeout(2000); ok('e-ink: the arrow and the count stand still between the steps', b === await turn(e) && /: 3 of/.test(await e.innerText('#genStat')));
  ok('e-ink: arrow and count change together', await stat(e, 'Writing the text: 4 of about 200 words') && b !== await turn(e)); await shot(e, 'eink');
});
