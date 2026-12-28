'use strict';
/* Write: one part of the text, letter by letter with a pen. The stroke-order animation, the pad and the
   write / check / accept flow are those of the Writing Trainer; the check itself is in letters.js. */

/* ---------- drawing helpers ---------- */
function drawGuides(svg, F = FRAME) {
  const g = svgEl('g', { 'aria-hidden': 'true' });
  for (const { y, kind } of GUIDES) if (y > F.y0 && y < F.y1) g.append(svgEl('line', { x1: F.x0, x2: F.x1, y1: y, y2: y, class: 'g-guide ' + kind }));
  svg.append(g);
}
/* A small picture of strokes (a model letter or your own ink), cropped to its width, with the guide lines' height. */
function inkSvg(strokes, cls, width) {
  let minX = Infinity, maxX = -Infinity;
  for (const s of strokes) for (const p of s) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
  if (!isFinite(minX)) { minX = 100; maxX = 140; }
  const svg = svgEl('svg', { class: cls, viewBox: `${(minX - 10).toFixed(1)} -105 ${(maxX - minX + 20).toFixed(1)} 330`, 'aria-hidden': 'true' });
  for (const s of strokes) svg.append(svgEl('path', { d: smoothPath(s), 'stroke-width': width || 12 }));
  return svg;
}
const letterSvg = (ch, cls) => inkSvg(LETTERS[ch] ? LETTERS[ch].strokes : [], cls, 12);
const strokeWord = n => plural(n, 'stroke');

/* ---------- "How to write it" ---------- */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const Model = (() => {
  const svg = $('modelSvg');
  let ch = null, timer = 0, raf = 0, playing = false;
  /* Steps suit e-ink: each step is a full, still picture that the screen can show cleanly. */
  const STEP_MS = { slow: 700, normal: 450, fast: 280 }, SPEED = { slow: 90, normal: 150, fast: 240 };
  const chevron = (x, y, a) => svgEl('path', { d: 'M-4.5 -5 L1.5 0 L-4.5 5', class: 'm-arrow', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a * 180 / Math.PI).toFixed(0)})` });
  function startDots(L, upto) {
    const g = svgEl('g', { class: 'm-start' }), px = svg.clientHeight / (LINES_Y1 - LINES_Y0), big = clamp(0.75 / (px || 1), 1, 1.7);
    L.strokes.slice(0, upto).forEach((s, k) => {
      g.append(svgEl('circle', { cx: s[0][0], cy: s[0][1], r: 11 * big }));
      const t = svgEl('text', { x: s[0][0], y: s[0][1] + 0.5, style: `font-size: ${15 * big}px` }); t.textContent = String(k + 1); g.append(t);
    });
    return g;
  }
  function draw(L, k, len) {        // strokes before k complete, stroke k drawn up to `len`; k = strokes.length: all done
    svg.replaceChildren();
    drawGuides(svg, MFRAME);
    if (!L) return;
    const done = k >= L.strokes.length;
    if (!done) { const g = svgEl('g', { class: 'm-ghost' }); for (const s of L.strokes) g.append(svgEl('path', { d: smoothPath(s) })); svg.append(g); }
    const ink = svgEl('g', { class: 'm-ink' });
    L.strokes.forEach((s, i) => {
      if (i < k) ink.append(svgEl('path', { d: smoothPath(s) }));
      else if (i === k && len > 0) ink.append(svgEl('path', { d: smoothPath(partialStroke(s, len)) }));
    });
    svg.append(ink);
    if (done) for (const s of L.strokes) for (const [x, y, a] of arrowSpots(s, 60)) svg.append(chevron(x, y, a));
    svg.append(startDots(L, done ? L.strokes.length : k + 1));
    if (!done && len > 0) { const part = partialStroke(L.strokes[k], len), tip = part[part.length - 1]; svg.append(svgEl('circle', { cx: tip[0], cy: tip[1], r: 6, class: 'm-tip' })); }
  }
  function stop() { clearTimeout(timer); cancelAnimationFrame(raf); playing = false; }
  function still() { stop(); draw(LETTERS[ch], Infinity, 0); }
  function play() {
    stop();
    const L = LETTERS[ch];
    if (!L || settings.animMode === 'off' || !settings.showModel) { draw(L, Infinity, 0); return; }
    playing = true;
    if (settings.animMode === 'steps' || App.eink || reduceMotion.matches) {
      const frames = [];
      L.strokes.forEach((s, k) => {
        const len = L.lens[k], n = Math.max(2, Math.round(len / 36));
        frames.push([k, 0, 1.6]);
        for (let j = 1; j <= n; j++) frames.push([k, len * j / n, j === n ? 1.6 : 1]);
      });
      frames.push([Infinity, 0, 1]);
      let f = 0;
      const tick = () => { if (!playing) return; draw(L, frames[f][0], frames[f][1]); f++; if (f < frames.length) timer = setTimeout(tick, STEP_MS[settings.animSpeed] * frames[f - 1][2]); else playing = false; };
      tick();
    } else {
      const speed = SPEED[settings.animSpeed], gap = 350, total = L.lens.reduce((a, b) => a + b, 0) / speed * 1000 + gap * L.strokes.length, t0 = performance.now();
      const tick = now => {
        if (!playing) return;
        let t = now - t0;
        if (t >= total) { draw(L, Infinity, 0); playing = false; return; }
        let k = 0;
        for (; k < L.strokes.length; k++) { const dur = L.lens[k] / speed * 1000 + gap; if (t < dur) break; t -= dur; }
        draw(L, k, Math.max(0, (t - gap) / 1000 * speed));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
  }
  function show(c, autoplay) {
    ch = c;
    $('modelPrint').textContent = c || ''; $('modelName').textContent = c ? LETTER_EN[c] || '' : '';
    $('strokeCount').textContent = c ? strokeWord(LETTERS[c].strokes.length) : '';
    if (c && autoplay) play(); else still();
  }
  return { show, play, stop, still, get letter() { return ch; } };
})();

/* ---------- the pad ---------- */
const INK_W = { thin: 5.5, medium: 8.5, thick: 12.5 };
const Pad = (() => {
  const frame = $('padFrame'), svg = $('padSvg'), canvas = $('padInk'), ctx = canvas.getContext('2d');
  let strokes = [], cur = null, activeId = null, penSeen = false, rect = null, scale = 1, dpr = 1;
  let outlineCh = null, compareCh = null, mark = null;
  const letterPaths = (L, cls) => { const g = svgEl('g', { class: cls }); for (const s of L.strokes) g.append(svgEl('path', { d: smoothPath(s) })); return g; };
  function renderSvg() {
    svg.replaceChildren();
    drawGuides(svg);
    const L = outlineCh && LETTERS[outlineCh];
    if (L) {
      const g = letterPaths(L, 'p-outline'), nums = svgEl('g', { class: 'p-num' });
      L.strokes.forEach((s, k) => { nums.append(svgEl('circle', { cx: s[0][0], cy: s[0][1], r: 10 })); const t = svgEl('text', { x: s[0][0], y: s[0][1] + 0.5 }); t.textContent = String(k + 1); nums.append(t); });
      g.append(nums); svg.append(g);
    }
    if (compareCh && LETTERS[compareCh]) svg.append(letterPaths(LETTERS[compareCh], 'p-compare'));
    if (mark) { const t = svgEl('text', { x: FRAME.x1 - 8, y: FRAME.y0 + 44, class: 'p-mark' }); t.textContent = mark; svg.append(t); }
  }
  function layout() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const F = padFrameFor(r.width, r.height);
    if (['x0', 'x1', 'y0', 'y1'].some(k => F[k] !== FRAME[k])) {
      Object.assign(FRAME, F);
      svg.setAttribute('viewBox', `${F.x0} ${F.y0} ${F.x1 - F.x0} ${F.y1 - F.y0}`);
      renderSvg();
    }
    rect = r; scale = r.width / (FRAME.x1 - FRAME.x0); dpr = window.devicePixelRatio || 1;
    const w = Math.round(r.width * dpr), ht = Math.round(r.height * dpr);
    if (canvas.width !== w || canvas.height !== ht) { canvas.width = w; canvas.height = ht; }
    redraw();
  }
  const px = p => [(p[0] - FRAME.x0) * scale * dpr, (p[1] - FRAME.y0) * scale * dpr];
  const lineWidth = p => Math.max(1, INK_W[settings.inkWidth] * (p[2] == null ? 1 : 0.45 + p[2] * 1.1) * scale * dpr);
  function segment(a, b) { const [x1, y1] = px(a), [x2, y2] = px(b); ctx.lineWidth = lineWidth(b); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function dot(a) { const [x, y] = px(a); ctx.beginPath(); ctx.arc(x, y, lineWidth(a) / 2, 0, Math.PI * 2); ctx.fill(); }
  function redraw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#000';
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of strokes) { if (s.length === 1) dot(s[0]); for (let i = 1; i < s.length; i++) segment(s[i - 1], s[i]); }
  }
  const point = e => [FRAME.x0 + (e.clientX - rect.left) / scale, FRAME.y0 + (e.clientY - rect.top) / scale, settings.usePressure && e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : null];
  frame.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch' && settings.penOnly && penSeen) return;     // palm or finger while using the pen
    if (activeId !== null || e.button > 0) return;
    e.preventDefault();
    if (!WriteMode.penDown()) return;
    layout();
    try { frame.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    activeId = e.pointerId; cur = [point(e)]; strokes.push(cur); dot(cur[0]);
  });
  frame.addEventListener('pointermove', e => {
    if (e.pointerId !== activeId || !cur) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) {
      const p = point(ev), last = cur[cur.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.6) continue;
      cur.push(p); segment(last, p);
    }
  });
  const end = e => { if (e.pointerId !== activeId) return; activeId = null; cur = null; WriteMode.penUp(); };
  frame.addEventListener('pointerup', end);
  frame.addEventListener('pointercancel', end);
  frame.addEventListener('contextmenu', e => e.preventDefault());
  frame.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });   // no scrolling or zooming on the pad
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (activeId === null) layout(); }).observe(frame);
  return {
    layout, redraw,
    clear() { strokes = []; cur = null; activeId = null; redraw(); },
    undo() { if (activeId === null) { strokes.pop(); redraw(); } },
    count: () => strokes.length,
    strokes: () => strokes.map(s => s.map(p => [p[0], p[1]])),
    set(s) { strokes = s.map(st => st.map(p => [p[0], p[1], null])); redraw(); },
    show(o) { if ('outline' in o) outlineCh = o.outline; if ('compare' in o) compareCh = o.compare; if ('mark' in o) mark = o.mark; renderSvg(); },
    drawing: () => activeId !== null
  };
})();

/* ---------- writing: write, check, accept ---------- */
const WriteMode = (() => {
  const origEl = $('writeOrig'), written = $('written'), result = $('result'), meaning = meaningLine($('writeMeaning'));
  let x = null, parts = [], k = 0, m = null, size = 0, script = '';
  let pos = 0, ink = [], run = null, wrongWords = new Set(), spans = [];
  let phase = 'write', last = null, wrong = null, checkTimer = 0, nextTimer = 0;      // phase: write | ok (about to move on) | wrong

  function open(entry, from) {
    if (script !== settings.script) { script = settings.script; buildLetters(script); m = null; }
    const again = x === entry && size === settings.writePart && m;
    if (!again) { x = entry; size = settings.writePart; parts = splitParts(x.text, size); }
    if (from != null) x.place.write = from;
    const want = partAt(parts, x.place.write || 0);
    if (again && want === k && !run.complete) { requestAnimationFrame(() => letter({ quiet: phase !== 'ok', keep: phase !== 'ok' })); paint(); return; }
    k = want;
    start();
  }
  const writable = i => i < m.targets.length && !!LETTERS[m.targets[i].ch];
  const expected = () => (m && writable(pos) ? m.targets[pos].ch : null);
  /* Only Hebrew letters are written; spaces, punctuation and digits are skipped. */
  function skip() { while (pos < m.targets.length && !writable(pos)) pos++; }
  function start() {
    m = textModel(parts[k].text);
    pos = 0; ink = []; last = wrong = null; wrongWords = new Set(); run = new Run('write', script);
    x.place.write = parts[k].from; Store.save('texts');
    Speech.stopAll(); meaning.clear();
    renderOrig(); skip(); paint();
    requestAnimationFrame(() => letter());
    App.showPosition();
  }
  function leave() { clearTimeout(checkTimer); clearTimeout(nextTimer); Model.stop(); if (run) run.stop(); Speech.stopAll(); }

  function renderOrig() {
    origEl.replaceChildren(); spans = [];
    let word = null, wi = -1;
    m.targets.forEach((t, i) => {
      const s = mk('span', 'ch', t.disp), w = m.wordAt[i];
      if (w < 0) { origEl.append(s); wi = -1; }
      else { if (w !== wi) { word = mk('span', 'w'); word.dataset.w = w; origEl.append(word); wi = w; } word.append(s); }
      spans.push(s);
    });
  }
  function paint() {
    const end = run.complete;
    spans.forEach((s, i) => { s.classList.toggle('done', i < pos || end); s.classList.toggle('hl', settings.highlightNext && !end && i === pos); });
    keepVisible(origEl, spans[Math.min(pos, spans.length - 1)]);
    written.replaceChildren();
    for (let i = 0; i < Math.min(pos, m.targets.length); i++) {
      const c = m.targets[i].ch;
      written.append(ink[i] ? inkSvg(ink[i], 'wl', 13) : c === '\n' || isWs(c) ? mk('span', 'ws') : mk('span', 'wc', m.targets[i].disp));
    }
    if (!pos || !written.childNodes.length) written.append(mk('span', 'muted ltr', 'Your handwriting appears here.'));
    keepVisible(written, written.lastElementChild);
    $('undoLetterBtn').disabled = !last || end;
    App.paintClock();
  }
  const say = (...kids) => result.replaceChildren(...kids.filter(Boolean));

  /* Shows the current letter in the model and on the pad */
  function letter(o = {}) {
    clearTimeout(checkTimer); clearTimeout(nextTimer);
    const ch = expected();
    Pad.layout();
    if (o.keep) { Model.show(ch, false); return; }
    phase = 'write'; wrong = null;
    Pad.clear(); Pad.show({ compare: null, mark: null, outline: ch && settings.showOutline ? ch : null });
    Model.show(ch, !o.quiet && settings.autoPlay && settings.showModel);
    if (!ch) { say(run.complete ? null : mk('span', 'muted', 'There are no Hebrew letters to write in this part.')); return; }
    say(mk('span', null, `Write ${LETTER_EN[ch]}`));
    if (!o.quiet && settings.sayLetter && App.practising) Speech.letter(ch);
    const w = m.wordAt[pos];
    if (w >= 0 && firstOf(w) === pos) meaning.prefetch(m.words[w].say);
  }
  const firstOf = w => { for (let i = m.words[w].start; i < m.words[w].end; i++) if (writable(i)) return i; return -1; };
  const lastOf = w => { for (let i = m.words[w].end - 1; i >= m.words[w].start; i--) if (writable(i)) return i; return -1; };

  function penDown() {
    if (!m || !expected()) { if (phase !== 'ok') return false; }
    if (run.complete) return false;
    clearTimeout(checkTimer);
    if (phase === 'ok') letter({ quiet: true });
    if (phase === 'wrong') again();
    Model.still();
    run.start(); App.paintClock();
    return true;
  }
  function penUp() {
    if (settings.autoCheck === 'off' || phase !== 'write') return;
    clearTimeout(checkTimer);
    // a letter with more strokes still to come gets a longer pause before the automatic check
    const exp = expected(), need = exp ? LETTERS[exp].strokes.length : 1;
    checkTimer = setTimeout(check, +settings.autoCheck * 1000 * (Pad.count() >= need ? 1 : 2.5));
  }
  function check() {
    clearTimeout(checkTimer);
    const exp = expected();
    if (phase !== 'write' || Pad.drawing() || !exp) return;
    const r = Pad.count() ? recognize(Pad.strokes(), exp, settings.strictness) : { status: 'empty' };
    if (r.status === 'empty') { hint('Write the letter in the box first.'); return; }
    if (r.status === 'tiny') { say(mk('span', 'msg bad', 'Too small. Write between the lines.'), button('Clear', again, 'small')); return; }
    if (r.ok) {
      run.attempt(exp, exp, true);
      const need = LETTERS[exp].strokes.length;
      accept(r.strokes !== need ? `${LETTER_EN[exp]} is usually written in ${strokeWord(need)}` : '');
      return;
    }
    run.attempt(exp, r.best, false);
    if (m.wordAt[pos] >= 0) wrongWords.add(m.wordAt[pos]);
    phase = 'wrong'; wrong = { exp, best: r.best, strokes: Pad.strokes() };
    Pad.show({ compare: exp });
    if (settings.beepWrong) beep();
    say(mk('span', 'msg bad', 'Not quite.'),
      r.best !== exp ? h('span', {}, 'It looks more like ', letterSvg(r.best, 'mini'), ` ${r.best} (${LETTER_EN[r.best]}).`) : mk('span', null, 'Compare it with the dotted letter.'),
      button('Try again', again, 'small primary'), button('I wrote it right', override, 'small'));
    App.paintClock();
  }
  /* The letter counts as written: keep the ink, move on */
  function accept(note) {
    const i = pos;
    ink[i] = Pad.strokes(); pos++; skip();
    last = { i, ink: ink[i] }; phase = 'ok';
    Pad.show({ compare: null, mark: '✓' });
    const w = m.wordAt[i];
    if (w >= 0 && lastOf(w) === i) { if (settings.sayWord) Speech.word(m.words[w].say); meaning.show(m.words[w].say); }
    if (pos >= m.targets.length) { finish(); return; }
    say(mk('span', 'msg ok', 'Correct!'), note && mk('span', 'muted', note), button('It was wrong', undoLast, 'small'));
    paint();
    nextTimer = setTimeout(() => { if (phase === 'ok') letter(); }, note ? 1600 : 800);
  }
  function again() { clearTimeout(checkTimer); Pad.clear(); Pad.show({ compare: null, mark: null }); phase = 'write'; wrong = null; const ch = expected(); say(ch && mk('span', null, `Write ${LETTER_EN[ch]}`)); }
  function override() {
    if (phase !== 'wrong' || !wrong) return;
    run.flip(wrong.exp, wrong.best, true);
    wrongWords.delete(m.wordAt[pos]);
    Pad.set(wrong.strokes);
    accept('');
  }
  /* "It was wrong": back one letter, counted as wrong */
  function undoLast() {
    if (!last || run.complete) return;
    const { i, ink: strokes } = last, exp = m.targets[i].ch;
    run.flip(exp, '?', false);
    if (m.wordAt[i] >= 0) wrongWords.add(m.wordAt[i]);
    pos = i; ink.length = i; last = null;
    letter({ quiet: true });
    Pad.set(strokes); Pad.show({ compare: exp });
    phase = 'wrong'; wrong = { exp, best: '?', strokes };
    say(mk('span', 'msg bad', 'Marked as wrong.'), button('Try again', again, 'small primary'));
    paint();
  }
  function finish() {
    const clean = m.words.filter((_, i) => !wrongWords.has(i)).map(w => w.say);
    say();
    App.partDone('write', { run, k, parts, clean });
    const next = parts[k + 1];
    x.place.write = next ? next.from : 0; Store.save('texts');
    paint();
  }

  $('checkBtn').addEventListener('click', check);
  $('undoBtn').addEventListener('click', () => { if (phase === 'write') { clearTimeout(checkTimer); Pad.undo(); if (Pad.count()) penUp(); } else if (phase === 'wrong') again(); });
  $('clearPadBtn').addEventListener('click', () => { if (phase !== 'ok') again(); });
  $('replayBtn').addEventListener('click', () => Model.play());
  $('undoLetterBtn').addEventListener('click', undoLast);
  $('modelBtn').addEventListener('click', () => { settings.showModel = !settings.showModel; saveSettings(); refresh(); });
  $('outlineBtn').addEventListener('click', () => { settings.showOutline = !settings.showOutline; saveSettings(); refresh(); });
  $('scriptSel').addEventListener('change', e => { settings.script = e.target.value; saveSettings(); refresh(); });
  origEl.addEventListener('click', e => {
    const w = e.target.closest('.w');
    if (w) { const wd = m.words[+w.dataset.w]; WordPop.open(w, wd.say, { ctx: sentenceAround(m.text, countWords(m.targets.slice(0, wd.start).map(t => t.ch).join(''))), src: Texts.titleOf(x) }); }
  });
  function controls() {
    $('writeView').classList.toggle('no-model', !settings.showModel); $('writeView').classList.toggle('pad-left', settings.padSide === 'left');
    $('modelBtn').setAttribute('aria-pressed', settings.showModel); $('outlineBtn').setAttribute('aria-pressed', settings.showOutline);
    $('scriptSel').value = settings.script;
  }
  function refresh() {
    controls();
    if (!m) return;
    if (script !== settings.script || size !== settings.writePart) { leave(); open(x); return; }
    meaning.clear();
    Pad.show({ outline: phase === 'write' && settings.showOutline ? expected() : null });
    requestAnimationFrame(() => { Pad.layout(); Model.still(); });
    paint();
  }
  return {
    open(entry, from) { controls(); open(entry, from); }, leave, refresh, penDown, penUp,
    move(d) { if (!parts[k + d]) return; leave(); k += d; start(); },
    restart() { leave(); start(); },
    key(e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return false;
      if (e.key === 'Enter') { if (phase === 'wrong') again(); else check(); return true; }
      if (e.key === 'Backspace') { $('undoBtn').click(); return true; }
      return false;
    },
    position: () => ({ text: `Part ${k + 1} of ${parts.length}`, prev: k > 0, next: k < parts.length - 1 }),
    live: () => App.letterStats(run),
    forget() { x = m = null; },
    get run() { return run; }
  };
})();
