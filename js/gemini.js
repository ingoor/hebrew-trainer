'use strict';
/* New texts written by Gemini, with your own free key from Google. The key stays in this browser: it is not in backups and is not synced. */
const Gemini = (() => {
  const KEY = 'hebrew-trainer.genkey', MODELS = [['gemini-helium', 'Gemini Helium: newest'], ['gemini-3.8-flash', 'Gemini 3.8 Flash'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite: fastest']];
  const GEN_LEVELS={
   child:'a child aged 6 to 8 who is learning to read: short, simple sentences, everyday words, concrete events, some repetition',
   beginner:'an adult learner at CEFR level A1 to A2: short main clauses, very common words, mostly present tense with a little simple past, no idioms',
   intermediate:'an adult learner at CEFR level B1 to B2: all tenses, linked sentences, common idioms, a broader but still everyday vocabulary',
   advanced:'a reader at CEFR level C1 or above: the rich vocabulary, idiom and varied sentence structure of a good Israeli newspaper or short story'
  };
  /* One of each is drawn at random, so that the same settings still give a different text */
  const GEN_FORMS=['a short story','a diary entry','a letter to a friend','a dialogue between two people','a news-style report','a travel description','a humorous anecdote','a portrait of a person','a folk tale','an explanation of how something works'];
  const GEN_THEMES=['a market','the sea','a neighbour','a train journey','food and cooking','an animal','a mistake that turned out well','the weather','a small shop','music','a family visit','a lost object','work','a museum','sport','a garden','an invention','a holiday','the night','learning something new','a village','a city street','the desert','friendship'];
  const GEN_SCHEMA={type:'object',required:['title','paragraphs'],
   properties:{title:{type:'string'},paragraphs:{type:'array',items:{type:'string'}}}};
  const GEN_SYSTEM='You write reading texts for people learning Hebrew. Write natural, correct, contemporary Israeli Hebrew, with a clear beginning and end, and keep strictly to the level asked for. '+
   'Readers copy what they see, so check spelling, gender and number agreement, and any vowel marks. Everything in the title and paragraphs is Hebrew: no translation, transliteration, notes or formatting marks. '+
   'Put each paragraph, or each line of a dialogue, in its own entry.';
  const any = a => a[Math.floor(Math.random() * a.length)], hebWords = t => (t.match(/[א-ת][\u0591-\u05c7א-ת"'׳״־-]*/g) || []).length;
  const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch (_) { return ''; } };
  const setKey = v => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); return true; } catch (_) { return false; } };
  const typedKey = () => ($('genKey') ? $('genKey').value.trim() : ''), keyLike = k => /^[\x21-\x7e]+$/.test(k);
  const words = () => data.vocab.filter(v => !v.archived);
  let ctl = null, sug = null, edit = false;   // edit: another key is being entered; sug: a suggested text is wanted; { ids: words it should use, or null }
  /* The words to review first; after a round of training the words of that round */
  function wanted(n) {
    const first = sug.ids ? words().filter(v => sug.ids.includes(v.id)) : Vocab.toPractise();
    return [...new Set([...first, ...shuffle(words())])].slice(0, clamp(Math.round(n / 8), 5, 40));
  }

  function prompt(topic) {
    const n = settings.genWords, L = [`Write a new text of about ${n} Hebrew words (within 10%).`, `Reader: ${GEN_LEVELS[settings.genLevel]}.`];
    if (sug) L.push(`Form: ${any(GEN_FORMS)}. Choose a theme that suits the words below.`);
    else L.push(topic ? 'Topic, as the reader typed it: ' + topic : `Form: ${any(GEN_FORMS)}. Theme: ${any(GEN_THEMES)}.`);
    L.push(settings.genNikud ? 'Write every Hebrew word with full and correct vowel marks (nikud), in the title too.' : 'Write without vowel marks, in standard full spelling (ktiv male).');
    if (sug && words().length) {
      const l = wanted(n);
      L.push('The reader wants to review the words below by reading them in context. Write one connected text around them in which every sentence makes sense and leads to the next. ' +
        `Use as many as fit, at least ${Math.ceil(l.length / 2)}, in the form given wherever the grammar allows it, so that the reader recognises them. Never string words together; leave out any that would sound forced.`, l.map(v => v.k + (v.tr ? ` (${v.tr})` : '')).join(', '));
      const weak = App.mode === 'read' ? [] : [...weakScores(App.skill)].sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);
      if (weak.length) L.push('Where there is a choice between natural words, prefer ones with these letters: ' + weak.join(', '));
    } else if (settings.genVocab && words().length) L.push('The reader is practising the words below. Use as many as fit naturally, inflected as the sentence needs. Leave out any that would sound forced.',
      shuffle(words().slice()).slice(0, clamp(Math.round(n / 8), 5, 40)).map(v => v.k + (v.tr ? ` (${v.tr})` : '')).join(', '));
    if (data.genTitles.length) L.push('The reader has already read texts with these titles. Write something clearly different: ' + data.genTitles.join(' | '));
    return L.join('\n\n');
  }
  /* A problem that another model may not have: its allowance is used up, or it is busy or withdrawn */
  const skip = status => status === 429 || status === 404 || status >= 500;
  const badKey = (status, msg) => status === 401 || /API.?key/i.test(msg);
  function problem(status, msg) {
    if (badKey(status, msg)) return 'The API key was not accepted. Check it and paste it again.';
    if (status === 403) return 'This API key may not use Gemini. Create a new key in Google AI Studio.';
    if (status === 429) return 'The free allowance is used up for now. Try again in a minute, or tomorrow if the daily limit is reached.';
    if (status === 404) return 'The Gemini models this app knows are no longer available.';
    if (status >= 500) return 'Gemini is busy at the moment. Try again shortly.';
    return 'Gemini could not do this' + (msg ? ': ' + msg : '.');
  }
  /* Why the next model is asked, in few words */
  const passed = status => status === 429 ? 'has no free allowance left' : status === 404 ? 'is not available' : 'is busy';
  const modelName = id => MODELS.find(m => m[0] === id)[1].split(':')[0];
  const fail = msg => Object.assign(new Error(msg), { mine: true });
  async function call(key, topic, onText, onStage) {
    const body = JSON.stringify({ systemInstruction: { parts: [{ text: GEN_SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: prompt(topic) }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: GEN_SCHEMA, maxOutputTokens: Math.min(64000, 32000 + settings.genWords * 25) } });
    let idle; const alive = () => { clearTimeout(idle); idle = setTimeout(() => ctl && ctl.abort('idle'), 120000); };
    try {
      let r, model, last;
      for (model of [settings.genModel, ...MODELS.map(m => m[0]).filter(m => m !== settings.genModel)]) {
        onStage(`${r ? `${modelName(last)} ${passed(r.status)}. ` : ''}Waiting for ${modelName(model)}…`);
        last = model; alive();
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body, signal: ctl.signal });
        if (r.ok || !skip(r.status)) break;
        console.warn(model, 'answer', r.status);
      }
      if (!r.ok) { let j = await r.json().catch(() => ({})); if (Array.isArray(j)) j = j[0] || {}; const m = (j.error && j.error.message) || ''; throw Object.assign(fail(problem(r.status, m)), { key: badKey(r.status, m) }); }
      onStage(`${modelName(model)} has accepted the request and prepares the text…`);
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', text = '', stop = '';
      const line = l => {
        if (!l.startsWith('data:')) return;
        const ev = JSON.parse(l.slice(5)), c = ev.candidates && ev.candidates[0];
        if (ev.error) throw fail(problem(ev.error.code, ev.error.message || ''));
        if (ev.promptFeedback && ev.promptFeedback.blockReason) stop = 'SAFETY';
        if (!c) return;
        for (const p of (c.content && c.content.parts) || []) if (p.text && !p.thought) { text += p.text; onText(text); }
        if (c.finishReason) stop = c.finishReason;
      };
      for (;;) { const c = await reader.read(); if (c.done) break; alive(); buf += dec.decode(c.value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(line); }
      if (buf.trim()) line(buf);
      if (/SAFETY|BLOCKLIST|PROHIBITED|SPII|RECITATION/.test(stop)) throw fail('Gemini declined to write this. Try again or choose another topic.');
      if (stop === 'MAX_TOKENS') throw fail('The text became too long and was cut off. Try fewer words.');
      let out = null; if (stop === 'STOP') try { out = JSON.parse(text); } catch (_) { /* incomplete */ }
      const ps = out && Array.isArray(out.paragraphs) ? out.paragraphs.filter(p => typeof p === 'string' && p.trim()) : [];
      if (!ps.length) throw fail('The text arrived incomplete. Try again.');
      return { title: String(out.title || '').trim(), paragraphs: ps, model };
    } finally { clearTimeout(idle); }
  }

  /* The form in its own dialog */
  function render() {
    const seg = (label, k, opts, after) => h('div', { className: 'seg', role: 'group', ariaLabel: label }, opts.map(([v, t]) => { const b = button(t, () => { settings[k] = v; if (after) after(v); saveSettings(); render(); }); b.setAttribute('aria-pressed', settings[k] === v); return b; }));
    const check = (k, label, off) => h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: settings[k] && !off, disabled: !!off, onchange: e => { settings[k] = e.target.checked; saveSettings(); } }), label);
    const f = (label, ...kids) => h('div', { className: 'gen-row' }, mk('span', 'muted', label), h('div', { className: 'row wrap' }, kids));
    const n = h('input', { type: 'number', id: 'genN', min: 20, max: 1500, value: settings.genWords, ariaLabel: 'Number of words', onchange: e => { settings.genWords = clamp(Math.round(+e.target.value) || 200, 20, 1500); saveSettings(); render(); } });
    const topic = $('genTopic') ? $('genTopic').value : '', key = !!getKey(), nw = words().length;
    if (!MODELS.some(m => m[0] === settings.genModel)) settings.genModel = MODELS[0][0];
    $('genH').textContent = sug ? 'Suggested text' : 'New text by Gemini'; $('genSingle').hidden = !sug; $('genBody').hidden = !!ctl && !!sug;
    $('genBody').replaceChildren(...[
      sug && mk('p', null, nw ? 'Gemini writes a text that makes sense, with words from your vocabulary.' : 'Gemini writes a text that makes sense. Your vocabulary is empty, so it chooses the words.'),
      f('Words', seg('Words', 'genWords', [50, 100, 200, 400, 800].map(v => [v, String(v)])), n),
      /* Easy levels start with vowel marks, harder ones without; the box can still be changed */
      f('Difficulty', seg('Difficulty', 'genLevel', [['child', 'Child'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], v => { settings.genNikud = /child|beginner/.test(v); })),
      f('', !sug && check('genVocab', `Use words from my vocabulary (${nw})`, !nw), check('genNikud', 'Vowel marks')),
      !sug && f('Topic', h('input', { type: 'text', id: 'genTopic', maxLength: 200, value: topic, placeholder: 'Leave empty for a surprise', ariaLabel: 'Topic' })),
      f('Model', h('select', { ariaLabel: 'Model', onchange: e => { settings.genModel = e.target.value; saveSettings(); } }, MODELS.map(([v, t]) => h('option', { value: v, selected: v === settings.genModel }, t)))),
      key && !edit && f('API key', mk('span', null, 'Saved on this device'), button('Change key', () => { edit = true; render(); $('genKey').focus(); }, 'small'), button('Remove key', forget, 'small')),
      ...(key && !edit ? [] : [!key && h('p', {}, mk('b', null, 'Once on each device: '), 'get a free key from Google. Open ', h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Google AI Studio'), ', sign in, press “Create API key” if there is none, copy it and paste it here. ', button('Guide', () => Guide.open('gemini'), 'small')),
        f('API key', h('input', { type: 'password', id: 'genKey', autocomplete: 'off', spellcheck: false, placeholder: key ? 'Paste the new key' : 'Paste your Gemini API key', ariaLabel: 'API key' }),
          button('Save key', saveKey, 'small'), key && button('Cancel', () => { edit = false; hint2('genMsg', ''); render(); }, 'small')),
        h('p', { className: 'muted' }, 'The key is kept in this browser and sent only to Google. Google may use free requests to improve its products.')])].filter(Boolean));
  }
  /* The key is stored as soon as it is entered, whether or not a text can be written now */
  function saveKey() {
    const k = typedKey(), no = !k ? 'Enter your API key first.' : !keyLike(k) ? 'This does not look like an API key.' : !setKey(k) ? 'The key could not be saved in this browser.' : '';
    hint2('genMsg', no); if (no) { $('genKey').focus(); return; }
    edit = false; render(); $('genStat').textContent = 'API key saved on this device.'; Sounds.kick();
  }
  async function forget() {
    if (!await ask('Remove the API key?', ['It is removed from this browser. You can paste it again later.'], 'Remove')) return;
    setKey(''); edit = false; hint2('genMsg', ''); $('genStat').textContent = ''; render();
  }
  /* While Gemini works: a turning arrow and what is happening. E-ink and reduced motion: the arrow moves one step every 5 seconds, together with the word count */
  function progress() {
    const wheel = $('genWheel'), still = App.eink || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let count = '', turn = 0;
    const say = t => { if ($('genStat').textContent !== t) $('genStat').textContent = t; };
    const timer = setInterval(() => { if (still) wheel.style.transform = `scaleX(-1) rotate(${turn -= 45}deg)`; if (count) say(count); }, still ? 5000 : 1500);
    wheel.style.transform = ''; wheel.toggleAttribute('hidden', false);
    return {
      stage(t) { count = ''; say(t); },
      text(s) { const first = !count; count = `Writing the text: ${hebWords(s)} of about ${settings.genWords} words`; if (first) say(count); },
      end() { clearInterval(timer); wheel.toggleAttribute('hidden', true); say(''); }
    };
  }
  async function write() {
    if (ctl) return;
    const typed = typedKey(), old = getKey(), key = typed || old, msg = t => hint2('genMsg', t);
    msg('');
    if (!key) { msg('Enter your API key first.'); $('genKey').focus(); return; }
    if (!keyLike(key)) { msg('This does not look like an API key.'); return; }
    const kept = !typed || setKey(typed); edit = false;
    ctl = new AbortController(); $('genGo').disabled = true; $('genBody').hidden = !!sug; const prog = progress();
    try {
      const t = await call(key, $('genTopic') ? $('genTopic').value.trim() : '', prog.text, prog.stage);
      if (!kept) hint('The key could not be saved in this browser.', true);
      if (t.title) { data.genTitles = [plain(t.title), ...data.genTitles].slice(0, 20); Store.save('genTitles'); }
      const html = h('div', {}, t.title && h('h2', {}, t.title), t.paragraphs.map(p => h('p', {}, p))).innerHTML, x = Docs.openHtml(html, { src: 'gemini', title: t.title || 'Text by Gemini' });
      if (!x) throw fail('The text has no Hebrew in it. Try again.');
      $('genDlg').close(); App.openText(x, 0);
      const inText = new Set(Vocab.matcher()((x.text || '').split(/\s+/).filter(Boolean)).filter(Boolean)).size;
      if (sug && inText) hint(`${plural(inText, 'word')} from your vocabulary in this text.`);
      if (t.model !== settings.genModel) hint(`Written by ${modelName(t.model)}, because your chosen model was not available.`);
    } catch (e) {
      /* Google refused the key: a new one is dropped again, a saved one stays until it is replaced */
      if (e.key) { if (typed) setKey(old); edit = true; }
      if (ctl.signal.aborted) msg(ctl.signal.reason === 'idle' ? 'Gemini did not answer in time. Try again.' : '');
      else { console.warn('Gemini', e.name); msg(e.mine ? e.message : e instanceof TypeError ? 'No connection to Gemini. Check your internet connection.' : 'The text could not be written. Try again.'); }
    } finally { ctl = null; $('genGo').disabled = false; prog.end(); if ($('genDlg').open) render(); }
  }
  $('genForm').addEventListener('submit', e => { e.preventDefault(); write(); });
  $('genDlg').addEventListener('close', () => {
    /* Pasted for the first time and closed without a button: kept as well */
    const k = typedKey(); if (!ctl && !getKey() && keyLike(k) && setKey(k)) hint('API key saved on this device.');
    if ($('setDlg').open) Settings.render();
  });
  $('genDlg').addEventListener('close', () => { if (ctl && !$('genDlg').open) ctl.abort('closed'); });
  $('genSingle').addEventListener('click', () => { $('genDlg').close(); App.singleWords(); });
  function show(s) { if (ctl) return; sug = s; edit = false; hint2('genMsg', ''); $('genStat').textContent = ''; render(); if (!$('genDlg').open) openDialog($('genDlg')); }
  return { get ready() { return !!getKey(); }, get key() { return getKey(); }, open() { show(null); }, suggest(ids = null) { show({ ids }); if (getKey()) write(); } };
})();
