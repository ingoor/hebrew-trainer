const { run, mode, openText } = require('./lib.js');
/* Dicta and Gemini as they answer: Dicta cuts the text into words and separators, marks prefixes with | and may drop letters */
const POINTED = { 'ספר': 'סֵפֶר', 'הספר': 'הַ|סַּפָּר', 'קרא': 'קָרָא', 'בבוקר': 'בַּ|בֹּקֶר', 'צה"ל': 'צַהַ"ל', 'בית': 'בֵּית' };
const dicta = d => d.split(/([^\u05D0-\u05EA"]+)/).filter(Boolean).map(w => (/[א-ת]/.test(w) ? { word: w, sep: false, options: [POINTED[w.replace(/^"|"$/g, '')] || w] } : { word: w, sep: true, options: [] }));
const clip = secs => { const n = 48000 * secs, b = Buffer.alloc(44 + n); b.write('RIFF'); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); [[16, 4], [1, 2], [1, 2], [24000, 4], [48000, 4], [2, 2], [16, 2]].reduce((o, [v, l]) => b.writeUIntLE(v, o, l), 16); b.write('data', 36); b.writeUInt32LE(n, 40); return b.toString('base64'); };
run('voice', async ({ page, ok }) => {
  const sent = [], made = []; let dictaUp = true, gem = () => ({ json: { steps: [{ type: 'model_output', content: [{ type: 'audio', data: clip(1), mime_type: 'audio/wav' }] }] } });
  const net = r => {
    const u = r.request().url();
    if (/dicta/.test(u)) { if (!dictaUp) return r.abort(); const q = r.request(); sent.push([JSON.parse(q.postData()).data, q.headers()['content-type']]); return r.fulfill({ json: dicta(JSON.parse(q.postData()).data), headers: { 'access-control-allow-origin': '*' } }); }
    if (/generativelanguage/.test(u)) { const b = JSON.parse(r.request().postData()); made.push([b.model, b.input[0].content[0].text]); return r.fulfill({ ...gem(b), headers: { 'access-control-allow-origin': '*' } }); }
    return r.abort();
  };
  const one = async p => { for (let i = 0; i < 60 && await p.evaluate(() => Sounds.count()) !== 1; i++) await p.waitForTimeout(100); };
  const init = () => { window.played = 0; HTMLMediaElement.prototype.play = function () { played++; setTimeout(() => this.onended && this.onended(), 20); return Promise.resolve(); }; };
  const p = await page({ net, init }), said = () => p.evaluate(() => spoken.splice(0));
  await openText(p, 'הספר קרא ספר בבוקר. צה״ל, בית־ספר! שָׁלוֹם'); await said();
  const tap = async i => { await p.keyboard.press('Escape'); await p.click(`#reader .w >> nth=${i}`); await p.waitForTimeout(150); return (await said()).join('|'); };
  ok('the vowels come from the sentence', await tap(0) === 'הַסַּפָּר', sent); ok('another word of it is not asked for again', await tap(2) === 'סֵפֶר' && sent.length === 1, sent);
  ok('sent as text, the whole sentence', /^text\/plain/.test(sent[0][1]) && sent[0][0] === 'הספר קרא ספר בבוקר.', sent[0]);
  ok('a word with fewer letters', await tap(3) === 'בַּבֹּקֶר'); ok('the screen stays the same', (await p.textContent('#wordPop .wp-he')) === 'בבוקר');
  const l = await p.evaluate(async () => [(await Vowels.find('בית־ספר, ספר!', null)).text, (await Vowels.find('שָׁלוֹם', null)).text]); ok('punctuation and own vowel marks stay', l[0] === 'בֵּית־סֵפֶר, סֵפֶר!' && l[1] === 'שָׁלוֹם', l);
  await p.evaluate(() => { settings.voiceVowels = false; }); ok('can be switched off', await tap(2) === 'ספר'); await p.evaluate(() => { settings.voiceVowels = true; });
  ok('without a key nothing goes to Gemini', !made.length);
  await mode(p, 'type'); await said(); for (const c of 'הספר ') await p.keyboard.press({ ה: 'v', ס: 'x', פ: 'p', ר: 'r', ' ': ' ' }[c]); await p.waitForTimeout(200); ok('Type: a finished word has its vowels', (await said()).includes('הַסַּפָּר')); await mode(p, 'read');
  /* down: spoken as before, at once */
  dictaUp = false; await openText(p, 'ילד קורא ספר'); await said(); ok('Dicta does not answer: the plain word', await tap(2) === 'ספר'); dictaUp = true;

  /* Gemini: the vocabulary before a tapped word */
  const g = await page({ net, init }), saidG = () => g.evaluate(() => spoken.splice(0)); sent.length = 0;
  await g.evaluate(() => { localStorage.setItem('hebrew-trainer.genkey', 'abc'); const v = Vocab.put('ספר', 'barber'); v.ctx = 'הספר קרא ספר.'; });
  await openText(g, 'קרא בבוקר'); await saidG(); await g.click('#reader .w >> nth=0'); await one(g); ok('the vocabulary comes first, with vowels', made.length === 1 && made[0][1] === 'סֵפֶר', made); ok('until then the device reads', (await saidG()).join() === 'קָרָא');
  await g.waitForTimeout(1800); ok('the next one waits', made.length === 1);
  await g.evaluate(() => { Vocab.say(data.vocab[0]); }); await g.waitForTimeout(200); const pl = [await g.evaluate(() => played), await saidG()]; ok('a stored sound is played, not the device', pl[0] === 1 && !pl[1].length, pl);
  await openText(g, 'קרא ספר עכשיו'); await g.click('#reader .w >> nth=1'); await g.waitForSelector('#wordPop >> text=Wrong pronunciation'); await saidG(); await g.click('#wordPop >> text=Wrong pronunciation'); await g.waitForTimeout(200); ok('a wrong sound is removed, the device reads', (await saidG()).join() === 'סֵפֶר' && await g.evaluate(() => Sounds.count()) === 0);
  await g.evaluate(() => Sounds.clear());
  /* the allowance is used up: the other model, then nobody until the time given */
  const limit = t => () => ({ status: 429, json: { error: { message: `Rate limit exceeded (limit: 10 requests per day on Free Tier). Please retry in ${t}.` } } });
  const h = await page({ net, init }); made.length = 0; gem = limit('12h24m46s');
  await h.evaluate(() => { localStorage.setItem('hebrew-trainer.genkey', 'abc'); Vocab.put('ספר', 'book'); Vocab.save(); Sounds.kick(); }); await h.waitForFunction(() => localStorage.getItem('hebrew-trainer.voicewait') && Object.keys(JSON.parse(localStorage.getItem('hebrew-trainer.voicewait')).till).length === 1);
  const w = await h.evaluate(() => JSON.parse(localStorage.getItem('hebrew-trainer.voicewait'))), hrs = (Object.values(w.till)[0] - Date.now()) / 3600000; ok('waits as long as Google says, and it does not count', hrs > 12.3 && hrs < 12.5 && w.n === 0, w);
  gem = () => ({ json: { steps: [{ type: 'model_output', content: [{ type: 'audio', data: clip(1) }] }] } }); await h.reload(); await h.waitForFunction('App.ready'); await one(h); ok('the other model goes on after a start', made.length === 2 && made[0][0] !== made[1][0], made);
  const j = await page({ net, init }); made.length = 0; gem = () => ({ json: { steps: [{ type: 'model_output', content: [{ type: 'audio', data: clip(9) }] }] } });
  await j.evaluate(() => { localStorage.setItem('hebrew-trainer.genkey', 'abc'); Vocab.put('ספר', 'book'); Sounds.kick(); }); await j.waitForTimeout(2200); ok('a sound that is far too long is not kept', made.length === 1 && await j.evaluate(() => Sounds.count()) === 0, made);
  /* a device without a Hebrew voice, offline, plays what is stored */
  await h.click('#setBtn'); await h.click('#setBody >> text=Words and speech'); await h.waitForTimeout(100); ok('settings show the number and delete', /Stored Gemini sounds\s*1/.test(await h.textContent('#setBody'))); await h.click('#setBody label:has-text("Stored Gemini sounds") button'); await h.waitForTimeout(150); ok('deleted', await h.evaluate(() => Sounds.count()) === 0);
});
