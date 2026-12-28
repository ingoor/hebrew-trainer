'use strict';
/* Type: one part of the text, the typed text below it, and the keyboard, which can also be tapped.
   Key handling and layouts are those of the Typing Trainer. */
const TypeMode = (() => {
  const origEl = $('typeOrig'), typedEl = $('typed'), kbEl = $('kb'), meaning = meaningLine($('typeMeaning'));
  let x = null, parts = [], k = 0, m = null, size = 0;
  let typed = [], ok = [], run = null, wrongWords = new Set(), spans = [];
  let heat = false;

  function open(entry, from) {
    const again = x === entry && size === settings.typePart && m;
    if (!again) { x = entry; size = settings.typePart; parts = splitParts(x.text, size); }
    if (from != null) x.place.type = from;
    const want = partAt(parts, x.place.type || 0);
    if (again && want === k && !run.complete) { layoutKeys(); paint(); return; }
    k = want;
    start();
  }
  function start() {
    m = textModel(parts[k].text);
    typed = []; ok = []; wrongWords = new Set(); run = new Run('type', 'type');
    x.place.type = parts[k].from; Store.save('texts');
    Speech.stopAll(); meaning.clear();
    renderOrig(); layoutKeys(); skip(); paint();
    prefetch(0);
    App.showPosition();
  }
  function leave() { if (run) run.stop(); Speech.stopAll(); }

  /* ----- the text ----- */
  function renderOrig() {
    origEl.replaceChildren(); spans = [];
    let word = null, wi = -1;
    m.targets.forEach((t, i) => {
      const s = mk('span', 'ch' + (t.ch === '\n' ? ' nl' : ''), t.ch === '\n' ? '\n' : t.disp), w = m.wordAt[i];
      if (w < 0) { origEl.append(s); word = null; wi = -1; }
      else { if (w !== wi) { word = mk('span', 'w'); word.dataset.w = w; origEl.append(word); wi = w; } word.append(s); }
      spans.push(s);
    });
    origEl.scrollTop = 0;
  }
  const badLast = () => typed.length > 0 && !ok[typed.length - 1];
  const pos = () => (badLast() ? typed.length - 1 : typed.length);     // a wrong letter is overwritten by the next key
  const expected = () => (m && m.targets[pos()] ? m.targets[pos()].ch : null);
  /* Characters that no key makes (é, emoji ...) are filled in by themselves */
  function skip() { while (!badLast() && typed.length < m.targets.length && settings.inputMode === 'map' && !findKey(m.targets[typed.length].ch)) { typed.push(m.targets[typed.length].ch); ok.push(true); } }
  function paint() {
    if (!m) return;
    const p = pos(), end = run.complete;
    spans.forEach((s, i) => { s.classList.toggle('done', i < p || end); s.classList.toggle('hl', settings.highlightNext && !end && i === p); });
    typedEl.replaceChildren(...typed.map((c, i) => mk('span', ok[i] ? 't' : 't bad', c === '\n' && !ok[i] ? '⏎' : c)));
    if (!end) typedEl.append(mk('span', 'caret'));
    typedEl.classList.toggle('empty', !typed.length);
    keepVisible(origEl, spans[p]); keepVisible(typedEl, typedEl.lastElementChild);
    paintKeys();
    App.paintClock();
  }

  /* ----- typing ----- */
  function type(ch, code) {
    if (!m || run.complete) return;
    if (!m.targets[pos()]) return;
    const p = pos(), want = m.targets[p].ch, good = matches(ch, want), w = m.wordAt[p];
    typed.length = ok.length = p;
    typed.push(good ? want : ch); ok.push(good);
    run.start(); run.attempt(canonLetter(want), good ? want : ch, good);
    flash(code, good ? 'ok' : 'bad');
    if (!good) { if (w >= 0) wrongWords.add(w); if (settings.beepWrong) beep(); }
    else if (settings.sayLetter) Speech.letter(ch);
    if (!good && settings.inputMode === 'os' && /^[A-Za-z]$/.test(ch) && HEB_RE.test(want))
      hint('Your keyboard is not set to Hebrew. Switch it, or choose “Works with any keyboard” in Settings.', true);
    if (good) {
      skip();
      if (w >= 0 && m.words[w].end - 1 === p) wordDone(w);
      if (typed.length >= m.targets.length) { finish(); return; }
    }
    paint();
  }
  const canonLetter = c => (HEB_RE.test(c) ? c : canon(c));
  function wordDone(w) {
    if (settings.sayWord) Speech.word(m.words[w].say);
    meaning.show(m.words[w].say);
    prefetch(w + 1);
  }
  const prefetch = w => { if (m.words[w]) meaning.prefetch(m.words[w].say); };
  function back(word) {
    if (!typed.length || run.complete) return;
    run.start();
    do { typed.pop(); ok.pop(); } while (word && typed.length && !isWs(typed[typed.length - 1]));
    paint();
  }
  function finish() {
    const clean = m.words.filter((_, i) => !wrongWords.has(i)).map(w => w.say);
    App.partDone('type', { run, k, parts, clean });
    const next = parts[k + 1];
    x.place.type = next ? next.from : 0; Store.save('texts');
    paint();
  }

  /* ----- keys of a real keyboard ----- */
  const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'Dead', 'Process', 'Unidentified']);
  const codeOf = k => (!k || k.length !== 1 ? '' : /[a-z]/i.test(k) ? 'Key' + k.toUpperCase() : /\d/.test(k) ? 'Digit' + k : k === ' ' ? 'Space' : '');
  const layoutName = () => (settings.keyLabels === 'de' ? 'de' : 'us');
  function latin(e, code, upper) { if (/^[a-zA-Z]$/.test(e.key || '')) return e.key; const l = latinLabel(code, layoutName()).toLowerCase(); return upper ? l.toUpperCase() : l; }
  const single = c => (c && [...c].length === 1 ? c : null);
  function charOf(e, want) {
    const code = e.code || codeOf(e.key);
    if (e.key === 'Enter') return '\n';
    if (e.key === ' ' || code === 'Space') return ' ';
    const altGr = e.ctrlKey && e.altKey, letterKey = /^Key[A-Z]$/.test(code);
    if (code.startsWith('Numpad')) return single(e.key);
    const caps = !!(e.getModifierState && e.getModifierState('CapsLock'));
    if (!altGr && letterKey && want && isLatinLetter(want)) return latin(e, code, e.shiftKey !== caps);
    if (settings.inputMode === 'os') return single(e.key);
    if (altGr) return code === 'Digit4' ? '₪' : code === 'KeyE' ? '€' : null;
    const f = HEB[code];
    if (!f) return single(e.key);
    return e.shiftKey ? (letterKey ? latin(e, code, true) : f[1] || f[0]) : f[0];
  }
  function key(e) {
    if (e.isComposing) return false;
    if (e.key === 'Shift') { kbEl.classList.add('shifted'); return false; }
    if (e.key === 'Backspace') { back(e.ctrlKey || e.altKey); return true; }
    if (MODIFIERS.has(e.key) && !e.code) return false;
    if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|NumLock|ScrollLock|Fn)$/.test(e.key)) return false;
    if ((e.ctrlKey && !e.altKey) || e.metaKey || (e.altKey && !e.ctrlKey)) return false;       // browser shortcuts
    if (e.key.length > 1 && e.key !== 'Enter' && !HEB[e.code]) return false;                      // arrows, F keys, Tab ...
    const ch = charOf(e, expected());
    if (ch != null) type(ch, e.code || codeOf(e.key));
    return true;
  }
  document.addEventListener('keyup', e => { if (e.key === 'Shift') kbEl.classList.remove('shifted'); });

  /* ----- keyboard on the screen ----- */
  const row = s => s.split('').map(c => 'Key' + c), DIGITS = row('1234567890').map(c => c.replace('Key', 'Digit'));
  const BOTTOM = [['ShiftLeft', 2.5], ['Space', 8], ['Enter', 2.5]];
  const WIDE = {
    us: [['Backquote', ...DIGITS, 'Minus', 'Equal', ['Backspace', 2]], [['', 1.5], ...row('QWERTYUIOP'), 'BracketLeft', 'BracketRight', ['Backslash', 1.5]],
      [['', 1.75], ...row('ASDFGHJKL'), 'Semicolon', 'Quote', ['Enter', 2.25]], [['ShiftLeft', 2.25], ...row('ZXCVBNM'), 'Comma', 'Period', 'Slash', ['ShiftRight', 2.75]], [['', 3], ['Space', 9], ['', 3]]],
    de: [['Backquote', ...DIGITS, 'Minus', 'Equal', ['Backspace', 2]], [['', 1.5], ...row('QWERTYUIOP'), 'BracketLeft', 'BracketRight', ['', 1.5]],
      [['', 1.75], ...row('ASDFGHJKL'), 'Semicolon', 'Quote', 'Backslash', ['Enter', 1.25]], [['ShiftLeft', 1.25], 'IntlBackslash', ...row('ZXCVBNM'), 'Comma', 'Period', 'Slash', ['ShiftRight', 2.75]], [['', 3], ['Space', 9], ['', 3]]]
  };
  /* Phones: the same places for the letters, without the keys that Hebrew does not need */
  const NARROW = [[...DIGITS, 'Minus'], [...row('WERTYUIOP'), ['Backspace', 2]], [...row('ASDFGHJKL'), 'Semicolon', 'Quote'], [['', 0.5], ...row('ZXCVBNM'), 'Comma', 'Period', 'Slash', ['', 0.5]], BOTTOM];
  const SPECIAL = { Backspace: '⌫', Enter: '⏎', ShiftLeft: '⇧', ShiftRight: '⇧', Space: '' };
  const NAMES = { Backspace: 'Backspace', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift', Space: 'Space' };
  let keyEls = new Map(), keyFor = new Map(), keyForCanon = new Map(), laidOut = '';
  function faces(code) {
    const lat = latinLabel(code, layoutName()), f = HEB[code];
    if (!f) return { n: lat, s: lat, lat };
    return { n: f[0], s: /^Key/.test(code) ? lat.toUpperCase() : f[1] || f[0], lat };
  }
  const findKey = c => keyFor.get(c) || keyForCanon.get(canon(c)) || null;
  function layoutKeys() {
    const wrap = $('kbWrap');
    wrap.hidden = !settings.showKeyboard;
    const narrow = $('typeView').clientWidth < 620, sig = [narrow, settings.keyLabels].join();
    if (sig === laidOut) return;
    laidOut = sig;
    kbEl.replaceChildren(); kbEl.classList.toggle('narrow', narrow);
    keyEls = new Map(); keyFor = new Map(); keyForCanon = new Map();
    const reg = (c, code, shift) => { if (c && !keyFor.has(c)) keyFor.set(c, { code, shift }); };
    for (const r of (narrow ? NARROW : WIDE[layoutName()])) {
      const rowEl = mk('div', 'kb-row'), cols = [];
      for (const spec of r) {
        const [code, w = 1] = Array.isArray(spec) ? spec : [spec];
        cols.push(`minmax(0, ${w}fr)`);
        if (!code) { rowEl.append(mk('span')); continue; }
        const b = h('button', { type: 'button', className: 'key', tabIndex: -1 });
        b.dataset.code = code;
        if (code in SPECIAL) { b.classList.add('special'); b.textContent = SPECIAL[code]; b.ariaLabel = NAMES[code]; }
        else {
          const f = faces(code);
          b.append(mk('span', 'n', f.n), mk('span', 's', f.s));
          if (settings.keyLabels !== 'hebrew') b.append(mk('span', 'lat', f.lat));
          reg(f.n, code, false); reg(f.s, code, true);
          if (/^Key/.test(code)) { reg(f.lat.toLowerCase(), code, false); reg(f.lat.toUpperCase(), code, true); }
        }
        rowEl.append(b);
        if (!keyEls.has(code)) keyEls.set(code, []);
        keyEls.get(code).push(b);
      }
      rowEl.style.gridTemplateColumns = cols.join(' ');
      kbEl.append(rowEl);
    }
    /* Characters that only the wide keyboard shows can still be typed on a real one */
    for (const code of Object.keys(HEB)) { const f = faces(code); reg(f.n, code, false); reg(f.s, code, true); }
    reg(' ', 'Space', false); reg('\n', 'Enter', false); reg('₪', 'Digit4', false); reg('€', 'KeyE', false);
    for (const [c, v] of keyFor) if (!keyForCanon.has(canon(c))) keyForCanon.set(canon(c), v);
  }
  function paintKeys() {
    for (const els of keyEls.values()) for (const e of els) e.classList.remove('next', 'h-good', 'h-warn', 'h-bad', 'h-none');
    kbEl.classList.toggle('heat', heat); $('heatBtn').setAttribute('aria-pressed', heat); $('kbBtn').setAttribute('aria-pressed', settings.showKeyboard);
    if (heat) {
      const w = Progress.letters('type');
      for (const L of HEB_LETTERS) { const f = findKey(L), c = Progress.grade(w, L); if (f) for (const e of keyEls.get(f.code) || []) { e.classList.add(c.cls); e.title = c.text; } }
    }
    const want = !run.complete && settings.highlightKey ? expected() : null, f = want && findKey(want);
    if (!f) return;
    for (const code of [f.code, ...(f.shift ? ['ShiftLeft', 'ShiftRight'] : [])]) for (const e of keyEls.get(code) || []) e.classList.add('next');
  }
  const timers = new Map();
  function flash(code, kind) {
    const els = keyEls.get(code) || [];
    if (App.eink && kind === 'ok') return;                 // every change on e-ink leaves a shadow
    clearTimeout(timers.get(code));
    for (const e of els) { e.classList.remove('ok', 'bad'); e.classList.add(kind); }
    timers.set(code, setTimeout(() => { for (const e of els) e.classList.remove(kind); }, 300));
  }
  kbEl.addEventListener('pointerdown', e => {
    const b = e.target.closest('.key');
    if (!b || e.button > 0) return;
    e.preventDefault();
    const code = b.dataset.code, shifted = kbEl.classList.contains('shifted');
    if (/^Shift/.test(code)) { kbEl.classList.toggle('shifted'); return; }
    if (code === 'Backspace') { back(); return; }
    kbEl.classList.remove('shifted');
    if (code === 'Enter') type('\n', code);
    else if (code === 'Space') type(' ', code);
    else {
      const f = faces(code), want = expected();
      type(want && isLatinLetter(want) && /^Key/.test(code) ? (shifted ? f.lat.toUpperCase() : f.lat.toLowerCase()) : shifted ? f.s : f.n, code);
    }
  });
  kbEl.addEventListener('contextmenu', e => e.preventDefault());
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (m && App.mode === 'type') { layoutKeys(); paintKeys(); } }).observe($('typeView'));
  origEl.addEventListener('click', e => {
    const w = e.target.closest('.w');
    if (w) { const wd = m.words[+w.dataset.w]; WordPop.open(w, wd.say, { ctx: sentenceAround(m.text, countWords(m.targets.slice(0, wd.start).map(t => t.ch).join(''))), src: Texts.titleOf(x) }); }
  });
  $('kbBtn').addEventListener('click', () => { settings.showKeyboard = !settings.showKeyboard; saveSettings(); layoutKeys(); paint(); });
  $('heatBtn').addEventListener('click', () => { heat = !heat; if (heat && !settings.showKeyboard) $('kbBtn').click(); paintKeys(); });

  return {
    open, leave, key,
    move(d) { if (!parts[k + d]) return; k += d; start(); },
    restart() { start(); },
    refresh() { if (!m) return; if (size !== settings.typePart) { open(x); return; } laidOut = ''; layoutKeys(); meaning.clear(); paint(); },
    position: () => ({ text: `Part ${k + 1} of ${parts.length}`, prev: k > 0, next: k < parts.length - 1 }),
    live: () => App.letterStats(run),
    forget() { x = m = null; },
    get run() { return run; }
  };
})();
function keepVisible(box, el) {
  if (!el || box.scrollHeight <= box.clientHeight) return;
  const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (r.top < b.top + 2) box.scrollTop -= b.top - r.top + 8; else if (r.bottom > b.bottom - 2) box.scrollTop += r.bottom - b.bottom + 8;
}
