'use strict';
/* Test page, not part of the app: how well do Gemini and Chrome detect mistakes in Hebrew that is read aloud?
   Uses js/base.js and the Gemini key that the app saved in this browser. Can be deleted with listen-test.html after the test. */
(() => {
  const KEY = 'hebrew-trainer.genkey', SAVED = 'hebrew-trainer.listentest', MAX_MS = 60000, RATE = 16000;
  const MODELS = [['gemini-helium', 'Gemini Helium'], ['gemini-3.8-flash', 'Gemini 3.8 Flash'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite']];
  /* t: the sentence, spelled so that it is the same without vowel marks; m: planned mistakes, number of the word → what to say */
  const SENTENCES = [
    { t: 'דָּנָה הוֹלֶכֶת לַשּׁוּק וְקוֹנָה לֶחֶם וּגְבִינָה.', m: {}, why: 'Read this one without mistakes. It shows whether correct words are marked by error.' },
    { t: 'הַיֶּלֶד קוֹרֵא סֵפֶר טוֹב בַּבַּיִת.', m: { 2: 'say “safar”', 4: 'say “be-bayit”' }, why: 'Wrong vowels:' },
    { t: 'אִמָּא שׁוֹתָה קָפֶה עִם חָבֵר טוֹב.', m: { 2: 'say “kape”, with p', 4: 'say “chaber”, with b' }, why: 'Wrong consonants:' },
    { t: 'הַמּוֹרָה כּוֹתֶבֶת מִכְתָּב אָרוֹךְ לַתַּלְמִיד.', m: { 1: 'say “kotev”', 3: 'leave it out' }, why: 'A wrong form and a missing word:' },
    { t: 'אֶתְמוֹל הוּא לָמַד עִבְרִית וְכָתַב מִכְתָּב.', m: { 2: 'say “lomed”', 4: 'say “ve-katav”, with k' }, why: 'Another tense and a wrong consonant:' },
    { t: 'בָּעֶרֶב הַמִּשְׁפָּחָה יוֹשֶׁבֶת בַּסָּלוֹן, שׁוֹמַעַת מוּזִיקָה וּמְדַבֶּרֶת עַל הַיּוֹם.', m: {}, why: 'Your own mistakes: tap the words you will misread, then read.' }
  ].map(s => ({ ...s, w: s.t.split(' ') }));
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition, android = /Android/i.test(navigator.userAgent);
  const NAMES = { gemini: 'Gemini', chrome: 'Chrome' }, clean = w => w.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, ''), bare = w => clean(plain(w)).replace(/[^א-ת]/g, '');
  const key = () => { try { return localStorage.getItem(KEY) || ''; } catch (_) { return ''; } };

  /* ---------- state: one entry per sentence { plan: [word numbers], gemini, chrome }; a result is { words: [{ r, heard, note }], extra, said, by, ms } ---------- */
  const fresh = () => SENTENCES.map(s => ({ plan: Object.keys(s.m).map(Number) }));
  let state = fresh(), at = 0, use = !Recognition ? 'gemini' : !key() ? 'chrome' : android ? 'gemini' : 'both', run = null, audio = '';
  try { const o = JSON.parse(sessionStorage.getItem(SAVED)); if (Array.isArray(o) && o.length === state.length) state = o; } catch (_) { /* a new start */ }
  const save = () => { try { sessionStorage.setItem(SAVED, JSON.stringify(state)); } catch (_) { /* only until the page is closed */ } };
  const uses = who => use === who || use === 'both';

  /* ---------- the microphone ---------- */
  const mine = msg => Object.assign(new Error(msg), { mine: true });
  const micProblem = e => mine(e.name === 'NotAllowedError' ? 'The microphone is not allowed. Allow it for this page in the settings of the browser.'
    : e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not be opened. Another program may be using it.');
  /* 16 kHz mono WAV: every Gemini model accepts it, whatever format the browser records in */
  async function toWav(blob) {
    const ctx = new AudioContext(); let src;
    try { src = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close(); }
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(src.duration * RATE)), RATE), n = off.createBufferSource();
    n.buffer = src; n.connect(off.destination); n.start();
    const pcm = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + pcm.length * 2)), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) { const x = clamp(pcm[i], -1, 1); peak = Math.max(peak, Math.abs(x)); v.setInt16(44 + i * 2, x * 32767, true); }
    return { blob: new Blob([v], { type: 'audio/wav' }), peak };
  }
  const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

  /* ---------- Gemini ---------- */
  const SYSTEM = 'You check how a learner reads Hebrew aloud. You get a numbered Hebrew text with vowel marks and a recording. ' +
    'First write down what is really said, with vowel marks that show the sounds you hear, even if that is not a correct word. Then compare it with the text word by word. ' +
    'Report what you hear, not what the text makes you expect: a wrong vowel, a wrong consonant (such as b for v, p for f, k for ch), a wrong ending, another word or a missing word all count as different. ' +
    'The required pronunciation is that of modern Israeli Hebrew as the vowel marks show it. A foreign accent, a slow pace, pauses and a word that is repeated correctly are not mistakes. ' +
    'The reading may have no mistakes or several. If you cannot tell, use "unclear".';
  const SCHEMA = { type: 'object', required: ['said', 'words', 'extra'], properties: {
    said: { type: 'string', description: 'Everything that is said, in Hebrew letters with vowel marks for the sounds heard. Empty if there is no speech.' },
    words: { type: 'array', description: 'One entry for every word of the text, in order.', items: { type: 'object', required: ['no', 'heard', 'result', 'note'], properties: {
      no: { type: 'integer' }, heard: { type: 'string', description: 'The word as it was said, with vowel marks. Empty if it was left out.' },
      result: { type: 'string', enum: ['right', 'different', 'missing', 'unclear'] }, note: { type: 'string', description: 'If not right: the difference in Latin letters, at most 8 words. Otherwise empty.' } } } },
    extra: { type: 'array', items: { type: 'string' }, description: 'Words that were said but are not in the text.' } } };
  function geminiProblem(status, msg) {
    if (status === 401 || /API.?key/i.test(msg)) return 'The API key was not accepted. Change it in the Hebrew Trainer.';
    if (status === 429) return 'The free allowance of this model is used up for now. Choose another model or try again later.';
    if (status === 404) return 'This model is no longer available. Choose another one.';
    if (status >= 500) return 'This model is busy at the moment. Try again or choose another one.';
    return `Gemini could not do this (${status})${msg ? ': ' + msg : '.'}`;
  }
  async function askGemini(s, wav) {
    const model = $('model').value, t0 = performance.now(), n = s.w.length;
    const body = JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: 'The text:\n' + s.w.map((w, i) => `${i + 1}. ${clean(w)}`).join('\n') + '\n\nThe recording:' }, { inlineData: { mimeType: 'audio/wav', data: await base64(wav) } }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA } });
    let r, j;
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key() }, body, signal: AbortSignal.timeout(120000) });
      j = await r.json().catch(e => { if (e.name === 'TimeoutError') throw e; return {}; });
    } catch (e) { throw mine(e.name === 'TimeoutError' ? 'Gemini did not answer in time. Try again.' : 'No connection to Gemini. Check your internet connection.'); }
    if (!r.ok) throw mine(geminiProblem(r.status, (j.error && j.error.message) || ''));
    const c = j.candidates && j.candidates[0]; let o = null;
    try { o = JSON.parse(((c && c.content && c.content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join('')); } catch (_) { /* incomplete */ }
    if (!o || !Array.isArray(o.words)) throw mine('The answer of Gemini was incomplete. Try again.');
    const said = String(o.said || '').trim();
    if (!said) throw mine('Gemini heard no speech in the recording.');
    /* A word that Gemini left out of its list is unclear, not right */
    const words = Array.from({ length: n }, (_, i) => { const w = o.words.find(x => x && x.no === i + 1) || {}; return { r: /^(right|different|missing)$/.test(w.result) ? w.result : 'unclear', heard: String(w.heard || ''), note: String(w.note || '') }; });
    return { words, said, extra: (Array.isArray(o.extra) ? o.extra : []).map(String), by: MODELS.find(m => m[0] === model)[1], ms: performance.now() - t0 };
  }

  /* ---------- Chrome ---------- */
  /* Recognises until stop() is called. Chrome ends by itself after a pause and is then started again. */
  function listenChrome(track) {
    const parts = []; let r, stopped = false, error = '', done, quick = 0, t0 = 0, tEnd = 0;
    const end = new Promise(ok => { done = ok; });
    function start() {
      const own = []; parts.push(own); t0 = performance.now();
      r = new Recognition(); r.lang = 'he-IL'; r.continuous = !android; r.interimResults = false;
      r.onresult = e => { own.length = 0; for (const x of e.results) if (x.isFinal) own.push(x[0].transcript.trim()); };
      r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error; };
      r.onend = () => { quick = performance.now() - t0 < 500 ? quick + 1 : 0; if (stopped || error || quick > 3) { clearTimeout(tEnd); done(); } else start(); };
      try { if (track) r.start(track); else r.start(); } catch (_) { error = error || 'start'; done(); }
    }
    start();
    return { async stop() {
      const t = performance.now(); stopped = true; try { r.stop(); } catch (_) { /* has ended */ }
      tEnd = setTimeout(done, 8000); await end;
      try { r.abort(); } catch (_) { /* has ended */ }
      /* On Android a later result can repeat the earlier one and add to it */
      const said = parts.map(p => p.reduce((l, x) => { if (l.length && x.startsWith(l[l.length - 1])) l.pop(); return [...l, x]; }, []).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
      if (!said) throw mine({ 'not-allowed': 'Chrome was not allowed to listen.', 'service-not-allowed': 'The speech recognition is not available in this browser.', 'language-not-supported': 'The speech recognition of this device does not support Hebrew.',
        network: 'The speech recognition has no connection.', 'audio-capture': 'Chrome could not use the microphone.' }[error] || 'Chrome recognised nothing' + (error ? ` (${error}).` : '.'));
      return { said, ms: performance.now() - t };
    } };
  }
  /* Which word of the text is which word that was heard: the fewest changes (edit distance over words, similar words preferred) */
  function align(text, heard) {
    const a = text.map(bare), b = heard.map(bare), dist = (x, y) => {
      let row = Array.from({ length: y.length + 1 }, (_, i) => i);
      for (let i = 1; i <= x.length; i++) { const nx = [i]; for (let j = 1; j <= y.length; j++) nx[j] = Math.min(row[j] + 1, nx[j - 1] + 1, row[j - 1] + (x[i - 1] !== y[j - 1])); row = nx; }
      return row[y.length] / Math.max(1, x.length, y.length);
    };
    const cost = (i, j) => (a[i] === b[j] ? 0 : 0.6 + dist(a[i], b[j])), D = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) for (let j = 0; j <= b.length; j++) if (i || j) D[i][j] = Math.min(i ? D[i - 1][j] + 0.75 : 1e9, j ? D[i][j - 1] + 0.75 : 1e9, i && j ? D[i - 1][j - 1] + cost(i - 1, j - 1) : 1e9);
    const words = [], extra = []; let i = a.length, j = b.length;
    while (i || j) {
      if (i && j && Math.abs(D[i][j] - D[i - 1][j - 1] - cost(i - 1, j - 1)) < 1e-9) { i--; j--; words.unshift({ r: a[i] === b[j] ? 'right' : 'different', heard: heard[j], note: '' }); }
      else if (i && Math.abs(D[i][j] - D[i - 1][j] - 0.75) < 1e-9) { i--; words.unshift({ r: 'missing', heard: '', note: '' }); }
      else { j--; extra.unshift(heard[j]); }
    }
    return { words, extra };
  }

  /* ---------- one reading ---------- */
  async function start() {
    if (uses('gemini') && !key()) { $('err').textContent = 'No Gemini key is saved in this browser.'; return; }
    $('err').textContent = ''; $('state').textContent = 'Opening the microphone…'; run = { step: 'open' }; paint();
    const me = run, s = SENTENCES[at];
    try {
      if (uses('gemini')) {
        if (!navigator.mediaDevices || !window.MediaRecorder) throw mine('This browser cannot record.');
        me.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } }).catch(e => { throw micProblem(e); });
        me.rec = new MediaRecorder(me.stream); me.data = [];
        me.rec.ondataavailable = e => { if (e.data.size) me.data.push(e.data); };
        me.recEnd = new Promise(ok => { me.rec.onstop = ok; });
        me.rec.start();
      }
      if (uses('chrome')) me.chrome = listenChrome(me.stream && me.stream.getAudioTracks()[0]);
      me.step = 'read'; me.timer = setTimeout(stop, MAX_MS);
      $('state').textContent = 'Listening. Read the sentence aloud, then press Stop.'; paint();
      await new Promise(ok => { me.stop = ok; });
      clearTimeout(me.timer); me.step = 'check'; $('state').textContent = 'Checking…'; paint();
      const jobs = [];
      if (me.rec) jobs.push((async () => {
        if (me.rec.state !== 'inactive') me.rec.stop();
        await me.recEnd;
        const wav = await toWav(new Blob(me.data, { type: me.rec.mimeType })).catch(() => { throw mine('The recording is empty. Try again.'); });
        if (audio) URL.revokeObjectURL(audio); audio = URL.createObjectURL(wav.blob); paint();
        if (wav.peak < 0.01) throw mine('The recording is silent, so it was not sent to Gemini.' + (me.chrome ? ' Try “Listen with” Gemini and Chrome one after the other.' : ' Check the microphone.'));
        return ['gemini', await askGemini(s, wav.blob)];
      })());
      if (me.chrome) jobs.push(me.chrome.stop().then(c => ['chrome', { ...align(s.w, c.said.split(' ').filter(bare)), said: c.said, by: 'Chrome', ms: c.ms }]));
      const who = [me.rec && 'gemini', me.chrome && 'chrome'].filter(Boolean), out = await Promise.allSettled(jobs), bad = [];
      out.forEach((o, i) => {
        if (o.status === 'fulfilled') state[at][o.value[0]] = o.value[1];
        else { delete state[at][who[i]]; if (!o.reason.mine) console.warn(who[i], o.reason); bad.push(NAMES[who[i]] + ': ' + (o.reason.mine ? o.reason.message : 'something went wrong. Try again.')); }
      });
      $('err').textContent = bad.join(' '); save();
    } catch (e) { if (!e.mine) console.warn(e); $('err').textContent = e.mine ? e.message : 'The recording could not start. Try again.'; }
    finally { clearTimeout(me.timer); if (me.stream) me.stream.getTracks().forEach(t => t.stop()); run = null; $('state').textContent = ''; paint(); }
  }
  const stop = () => { if (run && run.stop) run.stop(); };

  /* ---------- the screen ---------- */
  const he = t => h('bdi', { lang: 'he', dir: 'rtl' }, t), row = (tag, cells) => h('tr', {}, cells.map(c => (c instanceof Node && /^T[DH]$/.test(c.tagName) ? c : h(tag, {}, c))));
  /* hit: a planned mistake was marked; miss: it was not; false: a word without a planned mistake was marked */
  const judge = (planned, w) => (w.r === 'right' ? (planned ? 'miss' : '') : planned ? 'hit' : 'false');
  const JUDGED = { hit: 'detected', miss: 'not detected', false: 'false alarm' };
  function cell(planned, w) {
    if (!w) return h('td', { className: 'muted' }, '–');
    const j = judge(planned, w);
    return h('td', { className: j }, j ? JUDGED[j] : '✓', w.r !== 'right' && h('small', {}, w.r === 'missing' ? 'not heard' : [w.r === 'unclear' ? 'unclear ' : 'heard ', w.heard && he(w.heard)], w.note && h('div', {}, w.note)));
  }
  function drawResult() {
    const s = SENTENCES[at], e = state[at];
    if (!e.gemini && !e.chrome) { $('found').replaceChildren(); return; }
    const said = who => e[who] && h('p', {}, `${e[who].by} (${(e[who].ms / 1000).toFixed(1)} s) heard: `, he(e[who].said), e[who].extra.length > 0 && [' Not in the text: ', he(e[who].extra.join(', '))]);
    $('found').replaceChildren(h('table', {}, row('th', ['Word', 'Planned', 'Gemini', 'Chrome']), s.w.map((w, i) => {
      const p = e.plan.includes(i); return row('td', [he(clean(w)), p ? 'mistake' : '', cell(p, e.gemini && e.gemini.words[i]), cell(p, e.chrome && e.chrome.words[i])]);
    })), ...['gemini', 'chrome'].map(said).filter(Boolean));
  }
  function totals(who) {
    const t = { read: 0, plan: 0, hit: 0, right: 0, false: 0 };
    for (const e of state) if (e[who]) { t.read++; e[who].words.forEach((w, i) => { const p = e.plan.includes(i), j = judge(p, w); if (p) t.plan++; else t.right++; if (j === 'hit' || j === 'false') t[j]++; }); }
    return t;
  }
  function drawTotal() {
    $('total').replaceChildren(h('table', {}, row('th', ['', 'Sentences', 'Mistakes detected', 'False alarms']), ['gemini', 'chrome'].map(who => {
      const t = totals(who); return row('td', [NAMES[who], String(t.read), t.read ? `${t.hit} of ${t.plan}` : '–', t.read ? `${t.false} of ${t.right} correct words` : '–']);
    })));
    $('copy').disabled = $('clear').disabled = !!run || !state.some(e => e.gemini || e.chrome);
  }
  function paint() {
    const s = SENTENCES[at], e = state[at], busy = !!run;
    $('with').replaceChildren(...[['both', 'Both at once'], ['gemini', 'Gemini'], ['chrome', 'Chrome']].map(([v, t]) => { const b = button(t, () => { use = v; paint(); }); b.setAttribute('aria-pressed', use === v); b.disabled = busy || (v !== 'gemini' && !Recognition); return b; }));
    $('withNote').textContent = !Recognition ? 'This browser has no speech recognition, so only Gemini can be tested.'
      : android ? 'On Android, Gemini and Chrome can disturb each other. Read each sentence twice: once with Gemini, once with Chrome.' : 'If one of them hears nothing, read the sentence twice: once with Gemini, once with Chrome.';
    $('keyNote').hidden = !!key(); $('model').disabled = busy;
    $('no').textContent = `Sentence ${at + 1} of ${SENTENCES.length}`; $('prev').disabled = busy || !at; $('next').disabled = busy || at === SENTENCES.length - 1;
    $('sentence').replaceChildren(...s.w.map((w, i) => { const on = e.plan.includes(i), b = h('button', { type: 'button', onclick: () => { e.plan = on ? e.plan.filter(x => x !== i) : [...e.plan, i]; save(); paint(); $('sentence').children[i].focus(); } }, w); b.setAttribute('aria-pressed', on); return b; }));
    $('why').textContent = s.why; $('plan').replaceChildren(...s.w.map((w, i) => (e.plan.includes(i) ? h('li', {}, he(clean(w)), ': ', s.m[i] || 'your own mistake') : null)).filter(Boolean));
    $('go').textContent = busy && run.step === 'read' ? 'Stop' : busy ? 'Please wait…' : e.gemini || e.chrome ? 'Read again' : 'Start reading'; $('go').disabled = busy && run.step !== 'read';
    $('play').hidden = !audio || busy;
    drawResult(); drawTotal();
  }
  /* The results as text, to paste into a message */
  function report() {
    const L = ['Listening test, ' + (android ? 'Android' : 'computer')];
    for (const who of ['gemini', 'chrome']) { const t = totals(who); if (t.read) L.push(`${NAMES[who]}: ${t.hit} of ${t.plan} mistakes detected, ${t.false} false alarms in ${t.right} correct words, ${plural(t.read, 'sentence')}`); }
    state.forEach((e, k) => {
      if (!e.gemini && !e.chrome) return;
      L.push('', `${k + 1}. ${SENTENCES[k].t}`, 'Planned: ' + (e.plan.map(i => `${clean(SENTENCES[k].w[i])} (${SENTENCES[k].m[i] || 'own'})`).join(', ') || 'none'));
      for (const who of ['gemini', 'chrome']) if (e[who]) L.push(`${e[who].by}, ${(e[who].ms / 1000).toFixed(1)} s, heard: ${e[who].said}`,
        '  Marked: ' + (e[who].words.map((w, i) => w.r !== 'right' && `${clean(SENTENCES[k].w[i])} ${w.r}${w.heard ? ' “' + w.heard + '”' : ''}${w.note ? ' (' + w.note + ')' : ''} [${JUDGED[judge(e.plan.includes(i), w)]}]`).filter(Boolean).join('; ') || 'nothing'));
    });
    return L.join('\n');
  }
  const move = d => { at = clamp(at + d, 0, SENTENCES.length - 1); if (audio) { URL.revokeObjectURL(audio); audio = ''; } $('err').textContent = ''; paint(); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
  $('go').onclick = () => (run ? stop() : start());
  $('play').onclick = () => new Audio(audio).play().catch(() => { $('err').textContent = 'The recording could not be played.'; });
  $('copy').onclick = async () => {
    const t = report(), box = $('copyOut'); box.value = t;
    try { await navigator.clipboard.writeText(t); box.hidden = true; $('copyMsg').textContent = 'Copied. Paste it into the chat.'; } catch (_) { box.hidden = false; box.select(); $('copyMsg').textContent = 'Copy the text below.'; }
  };
  $('clear').onclick = () => { state = fresh(); save(); $('copyMsg').textContent = ''; $('copyOut').hidden = true; paint(); };
  $('model').replaceChildren(...MODELS.map(([v, t]) => h('option', { value: v }, t)));
  addEventListener('focus', () => { if (!run) $('keyNote').hidden = !!key(); });
  paint();
})();
