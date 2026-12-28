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
const makeModel = (svg, label) => {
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
  /* asked: with the button. Then it always plays, also when "Still picture" is set */
  function play(asked) {
    stop();
    const L = LETTERS[ch];
    if (!L || (settings.animMode === 'off' && !asked)) { draw(L, Infinity, 0); return; }
    playing = true;
    if (settings.animMode !== 'smooth' || App.eink || reduceMotion.matches) {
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
    if (label) $('modelName').textContent = c ? LETTER_EN[c] || '' : '';
    if (label) $('strokeCount').textContent = c ? strokeWord(LETTERS[c].strokes.length) : '';
    if (c && autoplay) play(); else still();
  }
  return { show, play, stop, still, svg, get letter() { return ch; } };
};
const Model = makeModel($('modelSvg'), true);
/* The same picture at a letter that was checked as wrong, when "How to write" is off. It covers free space and moves nothing. Tap: play again */
const Help = makeModel(svgEl('svg', { class: 'help-svg', viewBox: '0 -122 240 358', 'aria-hidden': 'true' }), false);
Help.svg.addEventListener('click', () => Help.play(true));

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
    if (settings.writeUnit !== 'letter') return;
    const room = writeRoom(), z = settings.writeSize / 100;
    if (!room.width) return;
    boxSize(Math.min(room.width, room.height * 1.25) * z, Math.min(room.height, room.width / (FRAME_W / (LINES_Y1 - LINES_Y0))) * z);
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
  if ('ResizeObserver' in window) { const o = new ResizeObserver(() => { if (activeId === null) layout(); }); o.observe($('padPanel')); o.observe($('writeOrig')); }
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
  let x = null, src = '', parts = [], k = 0, m = null, size = '';
  const multi = () => settings.writeUnit !== 'letter', longest = () => (settings.writeUnit === 'text' ? 60 : settings.writePart), sizeKey = () => settings.writeUnit + longest();
  let pos = 0, ink = [], run = null, wrongWords = new Set(), spans = [];
  let phase = 'write', helping = false, last = null, wrong = null, checkTimer = 0, nextTimer = 0;      // phase: write | ok (about to move on) | wrong

  function open(entry, from) {
    const again = x === entry && src === Texts.bodyOf(entry) && size === sizeKey() && m;
    if (!again) { x = entry; src = Texts.bodyOf(x); size = sizeKey(); parts = splitParts(src, longest()); }
    const want = partAt(parts, from != null ? from : x.place.write || 0);
    if (again && want === k && !run.complete) { requestAnimationFrame(() => { if (multi()) sheet.resume(); else letter({ quiet: phase !== 'ok', keep: phase !== 'ok' }); }); paint(); return; }
    k = want;
    start();
  }
  const writable = i => i < m.targets.length && !!LETTERS[m.targets[i].ch];
  const expected = () => (m && writable(pos) ? m.targets[pos].ch : null);
  /* Only Hebrew letters are written; spaces, punctuation and digits are skipped. */
  function skip() { while (pos < m.targets.length && !writable(pos)) pos++; }
  function start() {
    m = textModel(parts[k].text);
    pos = 0; ink = []; last = wrong = null; wrongWords = new Set(); run = new Run('write', 'cursive');
    Texts.place(x, 'write', parts[k].from, Docs.bodySec(x));
    Speech.stopAll(); meaning.clear(); sheet.reset();
    renderOrig(); skip(); paint();
    requestAnimationFrame(() => { if (multi()) sheet.begin(); else letter(); });
    App.showPosition();
  }
  function leave() { clearTimeout(checkTimer); clearTimeout(nextTimer); sheet.stop(); Model.stop(); Help.stop(); if (run) run.stop(); Speech.stopAll(); }
  /* A new word begins: hear it and see its meaning before writing it, both as set */
  function coming(w) {
    if (w < 0 || !App.practising) return;
    const at = wordPlace(src, parts[k].from, m, w);
    if (settings.sayFirst) Speech.word(m.words[w].say, at.near); else if (settings.sayWord) Vowels.ahead(at.near);
    if (settings.writeMeaning === 'reach') meaning.show(m.words[w].say, at); else meaning.prefetch(m.words[w].say, at);
  }
  function wordDone(w) { if (settings.sayWord) Speech.word(m.words[w].say, wordPlace(src, parts[k].from, m, w).near); if (settings.writeMeaning === 'done') meaning.show(m.words[w].say, wordPlace(src, parts[k].from, m, w)); }
  const sheet = makeSheet({
    get m() { return m; }, get run() { return run; }, get ink() { return ink; }, get pos() { return pos; }, set pos(v) { pos = v; },
    writable: i => writable(i), skip: () => skip(), paint: () => paint(), say: (...a) => say(...a), modelOn: () => settings.showModelMulti,
    attempt(i, exp, got, ok) { run.attempt(exp, got, ok); if (!ok && m.wordAt[i] >= 0) wrongWords.add(m.wordAt[i]); App.paintClock(); },
    flip(i, exp, got, toOk) { run.flip(exp, got, toOk); wrongWords.delete(m.wordAt[i]); },
    changed() { paint(); if (pos >= m.targets.length) finish(); },
    wordComing: coming, wordDone
  });

  function renderOrig() {
    origEl.replaceChildren(); spans = [];
    let word = null, wi = -1;
    m.targets.forEach((t, i) => {
      const s = mk('span', 'ch', t.disp), w = m.wordAt[i];
      if (w < 0) { origEl.append(s); wi = -1; }
      else { if (w !== wi) { word = mk('span', 'w'); word.dataset.w = w; origEl.append(word); wi = w; } word.append(s); }
      spans.push(s);
    });
    mark();
  }
  /* Words of the vocabulary are underlined, as in Read */
  function mark() { if (m) { const els = [...origEl.querySelectorAll('.w')]; Vocab.underline(els, els.map(e => m.words[+e.dataset.w].say)); } }
  function paint() {
    const end = run.complete, at = multi() ? sheet.focusIndex() : pos, w = m.wordAt[at];
    spans.forEach((s, i) => { s.classList.toggle('done', i < pos || end); s.classList.toggle('hl', settings.highlightNext && !end && (settings.writeUnit === 'word' && w >= 0 ? m.wordAt[i] === w : i === at)); });
    keepVisible(origEl, spans[Math.min(at, spans.length - 1)]);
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
    phase = 'write'; wrong = null; help(false);
    Pad.clear(); Pad.show({ compare: null, mark: null, outline: ch && settings.showOutline ? ch : null });
    Model.show(ch, !o.quiet && settings.autoPlay && settings.showModel);
    if (!ch) { say(run.complete ? null : mk('span', 'muted', 'There are no Hebrew letters to write in this part.')); return; }
    say(mk('span', null, `Write ${LETTER_EN[ch]}`));
    const w = m.wordAt[pos];
    if (!o.quiet && w >= 0 && firstOf(w) === pos) coming(w);
    if (!o.quiet && settings.sayLetter && App.practising) Speech.letter(ch);
  }
  const firstOf = w => { for (let i = m.words[w].start; i < m.words[w].end; i++) if (writable(i)) return i; return -1; };
  const lastOf = w => { for (let i = m.words[w].end - 1; i >= m.words[w].start; i--) if (writable(i)) return i; return -1; };

  function penDown() {
    if (!m || !expected()) { if (phase !== 'ok') return false; }
    if (run.complete) return false;
    clearTimeout(checkTimer);
    if (phase === 'ok') letter({ quiet: true });
    if (phase === 'wrong') again();
    Model.still(); if (helping) Help.still();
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
    help(true);
    if (settings.beepWrong) beep();
    say(mk('span', 'msg bad', 'Not quite.'),
      r.best !== exp ? h('span', {}, 'It looks more like ', letterSvg(r.best, 'mini'), ` ${r.best} (${LETTER_EN[r.best]}).`) : mk('span', null, 'Compare it with the dotted letter.'),
      button('Try again', again, 'small primary'), button('I wrote it right', override, 'small'));
    App.paintClock();
  }
  /* Letter by letter: how to write the letter that was wrong, until it is right. Beside the pad, else in its free margin, else below */
  function help(on) {
    const el = $('padHelp'), was = !el.hidden;
    helping = on;
    el.hidden = !(on && !multi() && !settings.showModel && expected());
    if (el.hidden) { if (was) Help.stop(); return; }
    const b = $('padBox').getBoundingClientRect(), p = $('padPanel').getBoundingClientRect(), free = b.left - p.left, margin = (b.width - b.height * 0.6704) / 2;
    const w = free >= 76 ? Math.min(free - 8, 110) : margin >= 56 ? Math.min(margin - 6, 110) : 60, ht = w / 0.6704;
    el.style.width = w + 'px'; el.style.height = ht + 'px';
    el.style.left = (free >= 76 ? -w - 8 : 4) + 'px'; el.style.top = (free >= 76 ? 0 : margin >= 56 ? Math.max(46, b.height - ht - 8) : b.height + 4) + 'px';
    el.style.pointerEvents = free < 76 && margin >= 56 ? 'none' : '';
    if (Help.svg.parentNode !== el) el.append(Help.svg);
    if (!was || Help.letter !== expected()) Help.show(expected(), true);
  }
  /* The letter counts as written: keep the ink, move on */
  function accept(note) {
    const i = pos;
    ink[i] = Pad.strokes(); pos++; skip();
    last = { i, ink: ink[i] }; phase = 'ok'; help(false);
    Pad.show({ compare: null, mark: '✓' });
    const w = m.wordAt[i];
    if (w >= 0 && lastOf(w) === i) wordDone(w);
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
    phase = 'wrong'; wrong = { exp, best: '?', strokes }; help(true);
    say(mk('span', 'msg bad', 'Marked as wrong.'), button('Try again', again, 'small primary'));
    paint();
  }
  function finish() {
    const clean = m.words.filter((_, i) => !wrongWords.has(i)).map(w => w.say);
    say();
    App.partDone('write', { run, k, parts, clean });
    Docs.nextPlace(x, 'write', parts[k + 1]);
    paint();
  }

  $('checkBtn').addEventListener('click', () => { if (multi()) sheet.check(); else check(); });
  $('undoBtn').addEventListener('click', () => { if (multi()) sheet.undo(); else if (phase === 'write') { clearTimeout(checkTimer); Pad.undo(); if (Pad.count()) penUp(); } else if (phase === 'wrong') again(); });
  $('clearPadBtn').addEventListener('click', () => { if (multi()) sheet.clear(); else if (phase !== 'ok') again(); });
  $('replayBtn').addEventListener('click', () => Model.play(true));
  $('undoLetterBtn').addEventListener('click', undoLast);
  $('modelBtn').addEventListener('click', () => { const s = multi() ? 'showModelMulti' : 'showModel'; settings[s] = !settings[s]; saveSettings(); refresh(); });
  $('unitSel').addEventListener('change', e => { settings.writeUnit = e.target.value; saveSettings(); refresh(); });
  $('zoomBtn').addEventListener('click', () => { settings.zoom = !settings.zoom; saveSettings(); App.classes(); refresh(); });
  for (const [id, d] of [['sizeDownBtn', -10], ['sizeUpBtn', 10]]) $(id).addEventListener('click', () => { settings.writeSize = clamp(settings.writeSize + d, ...RANGES.writeSize); saveSettings(); refresh(); });
  for (const [id, d] of [['textDownBtn', -4], ['textUpBtn', 4]]) $(id).addEventListener('click', () => { settings.writeText = clamp(settings.writeText + d, ...RANGES.writeText); saveSettings(); refresh(); });
  $('outlineBtn').addEventListener('click', () => { settings.showOutline = !settings.showOutline; saveSettings(); refresh(); });
  origEl.addEventListener('click', e => {
    const w = e.target.closest('.w');
    if (w) { const wd = m.words[+w.dataset.w]; WordPop.open(w, wd.say, { ...wordPlace(src, parts[k].from, m, +w.dataset.w), src: Texts.titleOf(x) }); }
  });
  function controls() {
    const v = $('writeView'), model = multi() ? settings.showModelMulti : settings.showModel;
    v.classList.toggle('no-model', !model); v.classList.toggle('pad-left', settings.padSide === 'left'); v.classList.toggle('multi', multi()); v.classList.toggle('whole', settings.writeUnit === 'text');
    v.style.setProperty('--wt', settings.writeText + 'px');
    $('textDownBtn').disabled = settings.writeText <= RANGES.writeText[0]; $('textUpBtn').disabled = settings.writeText >= RANGES.writeText[1];
    $('padStage').hidden = multi(); $('sheetStage').hidden = !multi(); if (multi()) $('padHelp').hidden = true; $('pageNav').hidden = settings.writeUnit !== 'text'; $('undoLetterBtn').hidden = multi();
    for (const id of ['undoBtn', 'clearPadBtn', 'checkBtn']) if (!multi()) $(id).disabled = false;
    $('unitSel').value = settings.writeUnit; $('sizeOut').textContent = settings.writeSize + '%'; $('sizeDownBtn').disabled = settings.writeSize <= RANGES.writeSize[0]; $('sizeUpBtn').disabled = settings.writeSize >= RANGES.writeSize[1];
    $('zoomBtn').setAttribute('aria-pressed', settings.zoom); $('zoomBtn').title = $('zoomBtn').ariaLabel = settings.zoom ? 'Show everything again' : 'More room for writing'; $('zoomBtn').replaceChildren(icon(settings.zoom ? 'zoom-out' : 'zoom-in'));
    $('modelBtn').setAttribute('aria-pressed', model); $('outlineBtn').setAttribute('aria-pressed', settings.showOutline);
  }
  function refresh() {
    controls();
    if (!m) return;
    if (size !== sizeKey()) { leave(); open(x); return; }
    if (multi()) { requestAnimationFrame(() => { sheet.layout(); Model.still(); }); paint(); return; }
    Pad.show({ outline: phase === 'write' && settings.showOutline ? expected() : null });
    requestAnimationFrame(() => { Pad.layout(); Model.still(); help(helping); });
    paint();
  }
  return {
    open(entry, from) { controls(); open(entry, from); }, leave, refresh, mark, penDown, penUp,
    move(d) { if (!parts[k + d]) return; leave(); k += d; start(); },
    restart() { leave(); start(); },
    key(e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return false;
      if (e.key === 'Enter') { if (multi()) sheet.check(); else if (phase === 'wrong') again(); else check(); return true; }
      if (e.key === 'Backspace') { $('undoBtn').click(); return true; }
      return false;
    },
    position: () => ({ text: `Part ${k + 1} of ${parts.length}`, prev: k > 0, next: k < parts.length - 1 }),
    live: () => App.letterStats(run),
    get parts() { return parts; },
    get sheet() { return sheet; }, get run() { return run; }
  };
})();
