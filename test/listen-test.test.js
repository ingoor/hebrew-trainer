// The separate page listen-test.html, with a simulated microphone (Chrome plays beeps), Gemini and speech recognition.
const { run } = require('./lib.js');
const plan = { said: 'הַיֶּלֶד קוֹרֵא סָפָר טוֹב בַּבַּיִת מְאֹד', extra: ['מְאֹד'], words: [[1, 'right'], [2, 'right'], [3, 'different', 'סָפָר', 'safar, not sefer'], [4, 'different', 'טוּב', 'tuv'], [5, 'right']].map(([no, result, heard = '', note = '']) => ({ no, result, heard, note })) };
run('listening test page', async ({ page, ok, url }) => {
  let answer = plan, status = 200; const sent = [];
  const net = r => {
    const q = r.request(), headers = { 'access-control-allow-origin': '*' }; if (!q.url().includes('generativelanguage')) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...headers, 'access-control-allow-headers': '*' } });
    sent.push({ url: q.url(), key: q.headers()['x-goog-api-key'], ...q.postDataJSON() });
    return r.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: JSON.stringify(answer) }] } }] } : {}) });
  };
  const init = () => {
    window.heard = ['הילד קורא ספר', 'בבית']; window.recErr = ''; window.starts = [];
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start(track) { starts.push(track ? track.kind : 'mic'); setTimeout(() => { if (recErr) { this.onerror({ error: recErr }); this.onend(); } }, 20); }
      stop() { if (this.over) return; this.over = 1; setTimeout(() => { if (heard.length) this.onresult({ results: heard.map(t => Object.assign([{ transcript: t }], { isFinal: true })) }); this.onend(); }, 30); }
      abort() {}
    };
  };
  const p = await page({ net, init, size: { width: 620, height: 780 } });
  const open = async () => { await p.goto(url + 'listen-test.html'); await p.waitForSelector('#sentence button'); };
  const read = async (ms = 600) => { await p.click('#go'); await p.waitForSelector('#go >> text=Stop'); await p.waitForTimeout(ms); await p.click('#go'); await p.waitForSelector('#go >> text=/Read again|Start reading/'); };
  const rows = () => p.$$eval('#found tr', l => l.slice(1).map(r => [...r.cells].slice(1).map(c => c.className || c.innerText.trim())));
  const total = () => p.$$eval('#total tr', l => l.slice(1).map(r => [...r.cells].map(c => c.innerText.trim()).join('|')));
  await open(); ok('without a key: says so and offers Chrome alone', await p.isVisible('#keyNote') && await p.getAttribute('#with button:nth-child(3)', 'aria-pressed') === 'true');
  await p.evaluate(() => localStorage.setItem('hebrew-trainer.genkey', 'KEY-1')); await open();
  ok('with the key of the app: both', !(await p.isVisible('#keyNote')) && await p.getAttribute('#with button:nth-child(1)', 'aria-pressed') === 'true');
  await p.click('#next'); await read();
  const q = sent[0], part = q.contents[0].parts, wav = Buffer.from(part[1].inlineData.data, 'base64');
  ok('Gemini gets the key and a WAV with 16 kHz', q.key === 'KEY-1' && /gemini-helium:generateContent/.test(q.url) && part[1].inlineData.mimeType === 'audio/wav' && wav.toString('latin1', 0, 4) === 'RIFF' && wav.readUInt32LE(24) === 16000 && wav.length > 12000, wav.length);
  ok('but not which mistakes are planned', !/safar|be-bayit/.test(JSON.stringify(q)));
  ok('Chrome listens to the same recording', (await p.evaluate(() => starts.join())) === 'audio');
  ok('results side by side', JSON.stringify(await rows()) === JSON.stringify([['muted', '✓', '✓'], ['muted', '✓', '✓'], ['mistake', 'hit', 'miss'], ['muted', 'false', 'false'], ['mistake', 'miss', 'miss']].map(r => [r[0] === 'muted' ? '' : r[0], r[1], r[2]])), await rows());
  ok('counted', JSON.stringify(await total()) === '["Gemini|1|1 of 2|1 of 3 correct words","Chrome|1|0 of 2|1 of 3 correct words"]', await total());
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
  await p.click('#sentence button:nth-child(4)'); ok('a word marked afterwards counts as planned', (await total())[0] === 'Gemini|1|2 of 3|0 of 2 correct words', await total());
  await open(); ok('results stay after a reload', (await total())[0].startsWith('Gemini|1|2 of 3'));
  await p.click('#next'); await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(); }); await p.click('#copy'); const t = await p.inputValue('#copyOut'); ok('report as text', /Gemini: 2 of 3 mistakes detected/.test(t) && /safar, not sefer/.test(t) && !/KEY-1/.test(t), t);
  /* one of them fails: the other result stays */
  status = 429; await read(); ok('Gemini refuses: said so, Chrome still counts', /allowance/.test(await p.innerText('#err')) && (await total())[0].startsWith('Gemini|0') && (await total())[1].startsWith('Chrome|1')); status = 200;
  await p.evaluate(() => { recErr = 'language-not-supported'; }); await read(); ok('no Hebrew in Chrome: said so, Gemini still counts', /does not support Hebrew/.test(await p.innerText('#err')) && (await total())[0].startsWith('Gemini|1') && (await total())[1].startsWith('Chrome|0'), await p.innerText('#err'));
  answer = { words: [] }; await p.click('#with button:nth-child(2)'); await read(); ok('incomplete answer', /heard no speech|incomplete/.test(await p.innerText('#err')));
  answer = { ...plan, words: plan.words.slice(0, 4) }; await read(); ok('a word missing in the answer is unclear, not right', (await rows())[4][1] === 'hit');
  await p.evaluate(() => { const c = new AudioContext(), d = c.createMediaStreamDestination(); navigator.mediaDevices.getUserMedia = async () => d.stream; }); const n = sent.length; await read(); ok('a silent recording is not sent', /silent|empty/.test(await p.innerText('#err')) && sent.length === n, await p.innerText('#err'));
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); }); await p.click('#go'); await p.waitForSelector('#err >> text=not allowed'); ok('microphone refused: can start again', await p.isEnabled('#go'));
  ok('fits the width', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  /* the page must not replace the app in the offline copy */
  const s = await page({ sw: true }); await s.evaluate(() => navigator.serviceWorker.ready); await s.reload(); await s.waitForFunction(() => navigator.serviceWorker.controller);
  await s.goto(url + 'listen-test.html'); await s.waitForSelector('#sentence button'); await s.waitForTimeout(300);
  ok('offline copy is still the app', await s.evaluate(async () => { const c = await caches.open((await caches.keys()).find(k => /^hebrew-trainer-\d/.test(k))); return /js\/app\.js/.test(await (await c.match('./')).text()); }));
}, ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
