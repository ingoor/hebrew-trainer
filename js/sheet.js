'use strict';
/* Writing word by word or the whole text: one box per letter. You write every letter in its own box, right to left. When all boxes have
   ink and the pen rests, or with Check, every box is checked; you rewrite only the wrong ones. From the Writing Trainer.
   Strokes are kept per box in letter units (top line y=0, baseline y=100), like on the single writing pad.
   H is the writing mode: the text (m), the place in it (pos), the run, and what happens after a letter or a word. */
/* The room for the writing box: what the rows above and below it leave free in their panel. The box is then made as large as
   what is written in it, so that it stays right below the text to copy. The strip with your handwriting takes the rest. */
const ZOOM_W = 46;      // the zoom button has the upper left corner of the box for itself
function writeRoom() {
  const panel = $('padPanel'), gap = parseFloat(getComputedStyle(panel).rowGap) || 0;
  let height = panel.clientHeight;
  for (const el of panel.children) {
    if (el.id === 'padBox') continue;
    const cs = getComputedStyle(el), nav = el.id === 'pageNav' && settings.writeUnit === 'text';      // its place is kept, also with one page
    if (nav) height -= 46 + gap; else if (cs.display !== 'none') height -= (el.id === 'written' ? parseFloat(cs.minHeight) || 0 : el.offsetHeight) + gap;
  }
  if (settings.writeUnit === 'word' && getComputedStyle($('written')).display === 'none') height -= 54;      // the buttons of a wrong letter
  return { width: panel.clientWidth, height: Math.max(80, height) };
}
/* "How to write it" stands beside the writing box: same top, same height, and with one row also the same lines. pad: space above and below the row */
function boxSize(width, height, pad = 0) {
  const box = $('padBox'), head = $('modelStage').previousElementSibling, h = Math.floor(height) + 'px';
  box.style.width = Math.floor(width) + 'px'; box.style.height = $('modelStage').style.height = h;
  $('modelStage').style.paddingBlock = pad.toFixed(1) + 'px';
  const gap = parseFloat(getComputedStyle($('padPanel')).rowGap) || 0;
  head.style.marginTop = Math.max(0, box.getBoundingClientRect().top - $('padPanel').getBoundingClientRect().top - head.offsetHeight - gap) + 'px';
}
const makeSheet = H => {
  const multi = () => settings.writeUnit !== 'letter';
  const box = $('sheet'), svg = $('sheetSvg'), canvas = $('sheetInk'), ctx = canvas.getContext('2d');
  const btnLayer = $('sheetBtns'), navEl = $('pageNav');
  const CELL_GAP = 10, WORD_GAP = 60, ROW_GAP = 18, PAD = 10;
  let cells = [], pages = [], page = 0, sc = 1, Wu = 400, Hu = 300, dpr = 1, rect = null;
  let scopeWord = -1, tipWord = -1, focus = -1, last = -1, again = -1;      // again: the letter that is being written again
  let checkTimer = 0, advanceTimer = 0, restTimer = 0, activeId = null, cur = null, curCell = -1, penSeen = false, advancing = false;

  const cellW = ch => { const L = LETTERS[ch]; return L ? Math.min(240, Math.max(110, Math.ceil(L.w + 60))) : 140; };
  const pageCells = () => (pages[page] ? pages[page].cells : []);
  const pageDone = () => pageCells().length > 0 && pageCells().every(k => cells[k].st === 'ok');
  const open = c => c.st === 'empty' || c.st === 'wrong';

  /* ---------- which letters, and where ---------- */
  function buildCells() {
    cells = [];
    if (!H.m || H.run.complete) return;
    if (settings.writeUnit === 'word') {
      scopeWord = H.m.wordAt[H.pos];
      const wd = H.m.words[scopeWord];
      if (wd) cells = wordCells(wd);
    } else {
      scopeWord = -1;
      for (let i = 0; i < H.m.targets.length; i++) if (H.writable(i)) cells.push(newCell(i));
    }
  }
  const allCells = () => cells;
  function wordCells(wd) { const out = []; for (let i = wd.start; i < wd.end; i++) if (H.writable(i)) out.push(newCell(i)); return out; }
  function newCell(i) { const ch = H.m.targets[i].ch; return { i, ch, w: cellW(ch), st: 'empty', strokes: [], best: null, self: false }; }

  /* Rows right to left; a word moves to the next row as a whole when it fits there. */
  function pack(width, cells = allCells()) {
    const rows = [];
    let row = null;
    const newRow = () => { row = { items: [], width: 0 }; rows.push(row); };
    newRow();
    let k = 0;
    while (k < cells.length) {
      const w = H.m.wordAt[cells[k].i];
      let e = k; while (e < cells.length && H.m.wordAt[cells[e].i] === w) e++;
      const gw = cells.slice(k, e).reduce((a, c) => a + c.w, 0) + CELL_GAP * (e - k - 1);
      if (row.items.length && row.width + WORD_GAP + gw > width && gw <= width - 2 * PAD) newRow();
      for (let j = k; j < e; j++) {
        const gap = !row.items.length ? 0 : j === k ? WORD_GAP : CELL_GAP;
        if (row.items.length && row.width + gap + cells[j].w > width - 2 * PAD) { newRow(); row.items.push({ k: j, gap: 0 }); row.width = cells[j].w; continue; }
        row.items.push({ k: j, gap }); row.width += gap + cells[j].w;
      }
      k = e;
    }
    for (const r of rows) {
      r.y0 = LINES_Y0; r.y1 = LINES_Y1; r.h = r.y1 - r.y0;      // the same lines in every row
    }
    return rows.filter(r => r.items.length);
  }
  function paginate(rows, height) {
    const out = [];
    let pg = null;
    for (const r of rows) {
      if (!pg || (pg.rows.length && pg.h + ROW_GAP + r.h > height - 2 * PAD)) { pg = { rows: [], h: 0 }; out.push(pg); }
      pg.h += (pg.rows.length ? ROW_GAP : 0) + r.h; pg.rows.push(r);
    }
    return out;
  }
  function layout() {
    if (!H.m || !multi() || activeId !== null) return;
    const room = writeRoom(), EDGE = 4;            // the border of the box, both sides
    if (!room.width) return;
    const r = { width: room.width - EDGE - ZOOM_W, height: room.height - EDGE };
    dpr = window.devicePixelRatio || 1;
    let P = [];
    if (settings.writeUnit === 'word') {             // one size for the whole text: as big as its longest word allows
      const words = H.m.words.map(wordCells);
      const fits = (s, rows) => words.every(w => { const p = paginate(pack(r.width / s, w), r.height / s); return p.length <= 1 && (!p[0] || (p[0].rows.length <= rows && p[0].h <= r.height / s - 2 * PAD)); });
      const biggest = rows => { let s = 2.4; while (s > 0.3 && !fits(s, rows)) s *= 0.97; return Math.max(s, 0.3); };
      sc = biggest(1);
      if (sc < 0.35) sc = biggest(9);           // a long word on a narrow screen goes on in a second row, so that the letters stay large enough
      sc *= settings.writeSize / 100;
      P = paginate(pack(r.width / sc), r.height / sc);
      const all = words.map(w => pack(r.width / sc, w));                  // the box fits the longest word and stays the same for the others
      r.width = Math.min(r.width, (Math.max(0, ...all.flat().map(x => x.width)) + 2 * PAD) * sc);
      r.height = Math.min(r.height, Math.max(...all.map(rows => rows.reduce((a, x) => a + x.h + ROW_GAP, -ROW_GAP)), 0) * sc + 2 * PAD * sc);
    } else {                                   // whole text: as many rows as fit
      const ROW = LINES_Y1 - LINES_Y0, rowsAt = n => r.height / (n * ROW + (n - 1) * ROW_GAP + 2 * PAD);      // the scale at which n rows fill the height
      sc = Math.min(clamp(r.height / 620, 0.55, 1.3), rowsAt(1));
      if (r.width / sc < 420) sc = r.width / 420;
      if (rowsAt(2) < sc && ROW * rowsAt(2) > 85) sc = rowsAt(2);       // at least two rows, as long as they stay large enough to write in
      sc *= settings.writeSize / 100;
      P = paginate(pack(r.width / sc), r.height / sc);
      let n = 1; while (rowsAt(n + 1) >= sc) n++;
      if (P.length > 1 && rowsAt(n + 1) >= sc * 0.85) { sc = rowsAt(n + 1) * 0.999; P = paginate(pack(r.width / sc), r.height / sc); }      // slightly smaller letters, and one row more instead of an empty strip
      r.height = Math.min(r.height, (Math.max(...P.map(p => p.h), 0) + 2 * PAD) * sc);
    }
    r.width = Math.max(r.width + ZOOM_W, 2 * ZOOM_W); r.height = Math.max(r.height, ZOOM_W);
    boxSize(r.width + EDGE, r.height + EDGE, PAD * sc);
    Wu = r.width / sc; Hu = r.height / sc;
    const before = pages.length;
    pages = P.map((pg, pi) => {
      const ks = [];
      let y = PAD;
      for (const row of pg.rows) {
        let x = Wu - PAD;      // right edge of the row
        for (const it of row.items) {
          const c = cells[it.k];
          x -= it.gap;
          c.F = { x0: 120 - c.w / 2, x1: 120 + c.w / 2, y0: row.y0, y1: row.y1 };
          c.ox = x - c.w; c.oy = y; x = c.ox;
          ks.push(it.k);
        }
        y += row.h + ROW_GAP;
      }
      ks.forEach(k => { cells[k].page = pi; });
      return { cells: ks };
    });
    if (before && before !== pages.length && cells.some(c => c.st !== 'ok')) page = cells.find(c => c.st !== 'ok').page || 0;      // another size: the page you are on now
    page = clamp(page, 0, Math.max(0, pages.length - 1));
    box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
    svg.setAttribute('viewBox', `0 0 ${Wu.toFixed(1)} ${Hu.toFixed(1)}`);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    rect = box.getBoundingClientRect();
    render();
  }

  /* ---------- drawing ---------- */
  function render() {
    svg.replaceChildren();
    btnLayer.replaceChildren();
    const ask = asked();
    for (const k of pageCells()) {
      const c = cells[k], F = c.F;
      const g = svgEl('g', { transform: `translate(${(c.ox - F.x0).toFixed(1)} ${(c.oy - F.y0).toFixed(1)})`, 'data-ch': c.ch, 'data-st': c.st });
      g.append(svgEl('rect', { x: F.x0, y: F.y0, width: F.x1 - F.x0, height: F.y1 - F.y0, rx: 10, class: 'cell c-' + c.st + (k === (ask == null ? focus : ask) ? ' c-focus' : '') }));
      for (const { y, kind } of GUIDES) if (y > F.y0 && y < F.y1) g.append(svgEl('line', { x1: F.x0, x2: F.x1, y1: y, y2: y, class: 'g-guide ' + kind }));
      const L = LETTERS[c.ch];
      if (L && settings.showOutline && (c.st === 'empty' || c.st === 'ink')) {
        const o = svgEl('g', { class: 'p-outline' });
        for (const s of L.strokes) o.append(svgEl('path', { d: smoothPath(s) }));
        const nums = svgEl('g', { class: 'p-num' });
        L.strokes.forEach((s, n) => {
          nums.append(svgEl('circle', { cx: s[0][0], cy: s[0][1], r: 10 }));
          const t = svgEl('text', { x: s[0][0], y: s[0][1] + 0.5 }); t.textContent = String(n + 1); nums.append(t);
        });
        o.append(nums); g.append(o);
      }
      if (L && c.st === 'wrong') {
        const cmp = svgEl('g', { class: 'p-compare' });
        for (const s of L.strokes) cmp.append(svgEl('path', { d: smoothPath(s) }));
        g.append(cmp);
      }
      if (c.st === 'ok' || c.st === 'wrong') {
        const t = svgEl('text', { x: F.x0 + 10, y: F.y0 + 30, class: 'c-mark' }); t.textContent = c.st === 'ok' ? '✓' : '✗'; g.append(t);
      }
      svg.append(g);
    }
    askWrong();
    redraw();
    updateNav();
  }
  /* The first wrong letter has two buttons, clear of its box: ✗ deletes it to write it again, ✓ says it was right. When "How to write"
     is off, its strokes are shown there too, and stay until the letter is written again */
  const rewriting = k => k >= 0 && !H.modelOn() && pageCells().includes(k) && (cells[k].st === 'empty' || (cells[k].st === 'ink' && (activeId !== null || cells[k].strokes.length < LETTERS[cells[k].ch].strokes.length)));
  const asked = () => (rewriting(again) ? again : pageCells().find(k => cells[k].st === 'wrong'));
  let helped = -1;
  function askWrong() {
    const k = asked();
    if (k == null) { if (helped >= 0) { helped = -1; Help.stop(); } return; }
    const c = cells[k], help = !H.modelOn(), btns = c.st === 'wrong', name = LETTER_EN[c.ch] || 'this letter';
    const top = c.oy * sc + 2, bottom = (c.oy + c.F.y1 - c.F.y0) * sc + 2, R = $('padBox').getBoundingClientRect();
    const below = $('padPanel').getBoundingClientRect().bottom - R.top - bottom - 14, above = top - 12, up = help && below < 110 && above > below;      // rows above are right already
    const H0 = help ? clamp(up ? above : below, 54, 124) - 8 : 0, MW = H0 * 0.6704, W = (btns ? 100 : 8) + (help ? MW + (btns ? 8 : 0) : 0);
    const mid = (c.ox + c.w / 2) * sc + 2, left = clamp(mid - W / 2, Math.min(0, Wu * sc + 4 - W), Math.max(0, Wu * sc + 4 - W));
    const b = (cls, sign, title, fn) => { const e = mk('button', 'cell-btn ' + cls, sign); e.type = 'button'; e.title = title; e.setAttribute('aria-label', title); e.addEventListener('click', () => fn(k)); return e; };
    const box = h('div', { className: 'cell-ask' + (up ? ' up' : '') }, btns && b('cell-again-btn', '✗', `Delete ${name} and write it again`, rewrite), btns && b('cell-ok-btn', '✓', `I wrote ${name} right`, override));
    if (help) { Help.svg.style.width = MW + 'px'; Help.svg.style.height = H0 + 'px'; box.append(Help.svg); }
    box.style.left = left + 'px'; box.style.setProperty('--tip', clamp(mid - left, 12, W - 12) + 'px');
    if (up) box.style.bottom = (R.height - top + 7) + 'px'; else box.style.top = (bottom + 7) + 'px';
    btnLayer.append(box);
    if (help && (helped !== k || Help.letter !== c.ch)) { helped = k; Help.show(c.ch, true); }
  }
  const px = (c, p) => [(c.ox + p[0] - c.F.x0) * sc * dpr, (c.oy + p[1] - c.F.y0) * sc * dpr];
  const lineW = p => INK_W[settings.inkWidth] * (p[2] == null ? 1 : 0.45 + p[2] * 1.1) * sc * dpr;
  function seg(c, a, b) { const [x1, y1] = px(c, a), [x2, y2] = px(c, b); ctx.lineWidth = Math.max(1, lineW(b)); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function dot(c, a) { const [x, y] = px(c, a); ctx.beginPath(); ctx.arc(x, y, Math.max(1, lineW(a) / 2), 0, Math.PI * 2); ctx.fill(); }
  function redraw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#000';
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const k of pageCells()) {
      const c = cells[k];
      for (const s of c.strokes) { if (s.length === 1) dot(c, s[0]); for (let i = 1; i < s.length; i++) seg(c, s[i - 1], s[i]); }
    }
  }
  function updateNav() {
    navEl.hidden = !(settings.writeUnit === 'text' && pages.length > 1);
    if (navEl.hidden) return;
    $('pageInfo').textContent = `Page ${pages.length ? page + 1 : 0} of ${pages.length}`;
    const done = pageDone();                                 // turning pages only when every box here is right
    for (const id of ['pageBack', 'pageNext']) $(id).style.visibility = done ? '' : 'hidden';
    $('pageBack').disabled = page <= 0;
    $('pageNext').disabled = page >= pages.length - 1;
  }
  function goPage(n) {
    clearTimeout(checkTimer); clearTimeout(advanceTimer);
    const p = clamp(n, 0, pages.length - 1);
    if (p === page) return;
    page = p; render(); focusChanged(); updateButtons(); idle();
  }

  /* ---------- the letter you are on: highlighted box, "How to write it", translation ---------- */
  let sayTimer = 0;
  function focusChanged(opts = {}) {
    // first open box on this page, else the first open box anywhere
    let f = pageCells().find(k => open(cells[k]));
    if (f == null) f = cells.findIndex(open);
    if (f == null || f < 0) f = -1;
    const changed = f !== focus;
    focus = f;
    if (changed) render();
    H.paint();
    if (!changed || f < 0) return;
    const c = cells[f];
    Model.show(c.ch, !opts.silent && !opts.quiet && settings.autoPlay && H.modelOn());
    // say the letter's name when its box comes up (after the pen lifts, so it does not talk over a stroke)
    clearTimeout(sayTimer);
    if (!opts.silent && !opts.quiet && settings.sayLetter && App.practising && LETTER_NAMES[c.ch]) {
      const say = () => { if (focus !== f) return; if (activeId !== null) { sayTimer = setTimeout(say, 300); return; } Speech.letter(c.ch); };
      sayTimer = setTimeout(say, 350);
    }
    const w = H.m.wordAt[c.i];
    if (settings.writeUnit === 'text' && w !== tipWord && !opts.silent) { tipWord = w; H.wordComing(w); }
  }

  /* ---------- start a word or the text ---------- */
  function begin(opts = {}) {
    clearTimeout(checkTimer); clearTimeout(advanceTimer); advancing = false;
    page = 0; focus = -1; last = -1; tipWord = -1; again = helped = -1;
    buildCells();
    layout();
    if (settings.writeUnit === 'word' && scopeWord >= 0 && !opts.silent) { tipWord = scopeWord; H.wordComing(scopeWord); }
    focusChanged(opts);
    idle();
    updateButtons();
  }
  function idle() {
    if (!H.m) return;
    if (!cells.length) { H.say(H.run.complete ? null : mk('span', 'muted', 'There are no Hebrew letters to write in this part.')); return; }
    const wrong = cells.filter(c => c.st === 'wrong').length;
    if (wrong) { wrongResult(wrong); return; }
    H.say(...[mk('span', 'msg-idle', settings.writeUnit === 'word'
      ? `Write each letter of the word in its box, right to left (${cells.length} letter${cells.length === 1 ? '' : 's'}).`
      : 'Write from right to left. The check comes when all boxes here are full.')]);
  }
  function wrongResult(n) {
    H.say(...[mk('span', 'msg bad', `${n} letter${n === 1 ? '' : 's'} wrong.`),
      mk('span', null, 'Tap ✗ to write it again, or ✓ if it was right.')]);
  }

  /* ---------- pen input ---------- */
  function cellAt(u, v) {
    let best = -1, bd = Infinity;
    for (const k of pageCells()) {
      const c = cells[k], h = c.F.y1 - c.F.y0;
      const dx = u < c.ox ? c.ox - u : u > c.ox + c.w ? u - c.ox - c.w : 0;
      const dy = v < c.oy ? c.oy - v : v > c.oy + h ? v - c.oy - h : 0;
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = k; }
    }
    return bd <= 30 ? best : -1;
  }
  function point(e, c) {
    const u = (e.clientX - rect.left) / sc, v = (e.clientY - rect.top) / sc;
    const pr = settings.usePressure && e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : null;
    return [u - c.ox + c.F.x0, v - c.oy + c.F.y0, pr];
  }
  box.addEventListener('pointerdown', e => {
    if (e.target.closest && e.target.closest('button')) return;
    if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch' && settings.penOnly && penSeen) return;
    if (activeId !== null || e.button > 0) return;
    e.preventDefault();
    if (!H.m || H.run.complete) return;
    if (advancing) { clearTimeout(advanceTimer); advancing = false; begin(); }
    clearTimeout(checkTimer); clearTimeout(restTimer);
    rect = box.getBoundingClientRect();
    const k = cellAt((e.clientX - rect.left) / sc, (e.clientY - rect.top) / sc);
    if (k < 0) return;
    const c = cells[k];
    if (c.st === 'ok') { hint('This letter is already correct.'); return; }
    if (c.st === 'wrong') { again = k; c.st = 'empty'; c.strokes = []; c.best = null; render(); }
    Model.still(); if (helped >= 0) Help.still();
    H.run.start(); App.paintClock();
    try { box.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    activeId = e.pointerId; curCell = k;
    cur = [point(e, c)];
    c.strokes.push(cur);
    if (c.st === 'empty') { c.st = 'ink'; }
    dot(c, cur[0]);
  });
  box.addEventListener('pointermove', e => {
    if (e.pointerId !== activeId || !cur) return;
    e.preventDefault();
    const c = cells[curCell], evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) {
      const p = point(ev, c), lp = cur[cur.length - 1];
      if (Math.hypot(p[0] - lp[0], p[1] - lp[1]) < 0.6) continue;
      cur.push(p); seg(c, lp, p);
    }
  });
  const end = e => {
    if (e.pointerId !== activeId) return;
    activeId = null; cur = null; last = curCell;
    restTimer = setTimeout(() => { if (again >= 0 && cells[again] && cells[again].st === 'ink') { again = -1; render(); } }, 1500);      // written with fewer strokes: on to the next wrong letter
    render();
    focusChanged();
    updateButtons();
    scheduleCheck();
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('contextmenu', e => e.preventDefault());
  box.addEventListener('touchstart', e => { if (e.cancelable && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); }, { passive: false });
  if ('ResizeObserver' in window) { const o = new ResizeObserver(() => layout()); o.observe($('padPanel')); o.observe($('writeOrig')); }

  /* All boxes on the screen written and the pen rests: check */
  function scheduleCheck() {
    clearTimeout(checkTimer);
    if (settings.autoCheck === 'off' || last < 0) return;
    const c = cells[last], need = LETTERS[c.ch] ? LETTERS[c.ch].strokes.length : 1;
    const delay = +settings.autoCheck * 1000 * (c.strokes.length >= need ? 1 : 2.5);
    if (!pageCells().some(k => open(cells[k]))) checkTimer = setTimeout(check, delay);
  }

  /* ---------- checking ---------- */
  function check() {
    clearTimeout(checkTimer);
    if (activeId !== null) return;
    const todo = pageCells().map(k => cells[k]).filter(c => c.st === 'ink');
    if (!todo.length) { hint(cells.some(c => c.st === 'wrong') ? 'Rewrite the marked boxes first.' : 'Write the letters in the boxes first.'); return; }
    let wrong = 0;
    again = helped = -1;
    for (const c of todo) {
      const r = recognize(c.strokes.map(s => s.map(p => [p[0], p[1]])), c.ch, settings.strictness);
      if (r.ok) { c.st = 'ok'; H.attempt(c.i, c.ch, c.ch, true); }
      else { c.st = 'wrong'; c.best = r.status === 'ok' || r.status === 'wrong' ? r.best : '?'; H.attempt(c.i, c.ch, c.best, false); wrong++; }
    }
    if (wrong && settings.beepWrong) beep();
    settle();
  }
  function rewrite(k) {
    const c = cells[k];
    if (activeId !== null || !c || c.st !== 'wrong') return;
    clearTimeout(checkTimer);
    again = k; c.st = 'empty'; c.strokes = []; c.best = null;
    render(); focusChanged(); updateButtons();
    const n = cells.filter(x => x.st === 'wrong').length;
    if (n && asked() !== k) wrongResult(n); else H.say(mk('span', null, `Write ${LETTER_EN[c.ch] || 'the letter'} again in its box.`));
  }
  function override(k) {
    const c = cells[k];
    if (!c || c.st !== 'wrong') return;
    H.flip(c.i, c.ch, c.best || '?', true);
    c.st = 'ok'; c.self = true;
    if (!pageCells().some(j => open(cells[j])) && pageCells().some(j => cells[j].st === 'ink')) check(); else settle();      // letters written again meanwhile are still to be checked
  }
  /* After a check or an override: store the correct letters, move on when everything is right. */
  function settle() {
    for (const c of cells) if (c.st === 'ok') H.ink[c.i] = c.strokes.map(s => s.map(p => [p[0], p[1]]));
    const wrong = cells.filter(c => c.st === 'wrong').length, left = cells.some(c => c.st !== 'ok');
    if (!left) {                               // the word / the text is right
      if (settings.writeUnit === 'word') {
        const wd = H.m.words[scopeWord];
        H.pos = wd ? wd.end : H.pos; H.skip();
        H.changed();
        if (wd) H.wordDone(scopeWord);
        if (!H.run.complete) { H.say(...[mk('span', 'msg ok', 'Correct!')]); advancing = true; advanceTimer = setTimeout(() => { advancing = false; begin(); }, 1100); }
      } else {
        H.pos = H.m.targets.length;
        H.changed();
      }
      render(); updateButtons();
      return;
    }
    if (settings.writeUnit === 'text') {               // letters before the first open box count as written
      const first = cells.find(c => c.st !== 'ok');
      H.pos = first ? first.i : H.m.targets.length;
      H.changed();
    } else H.changed();
    render(); focusChanged(); updateButtons();
    if (wrong) wrongResult(wrong);
    else if (settings.writeUnit === 'text' && pageDone()) {      // everything here is right: the next page follows by itself
      H.say(mk('span', 'msg ok', 'Correct!'));
      clearTimeout(advanceTimer); advanceTimer = setTimeout(() => { const c = cells.find(x => x.st !== 'ok'); if (c) goPage(c.page); }, 1100);
    } else idle();
  }

  /* ---------- buttons ---------- */
  function updateButtons() {
    if (!multi()) return;
    const lastC = cells[last];
    $('undoBtn').disabled = !(lastC && lastC.st === 'ink' && lastC.strokes.length);
    $('clearPadBtn').disabled = !pageCells().some(k => cells[k].st === 'ink' || cells[k].st === 'wrong');
    $('checkBtn').disabled = !cells.some(c => c.st === 'ink');
  }
  function undo() {
    if (activeId !== null) return;
    clearTimeout(checkTimer);
    const c = cells[last];
    if (!c || c.st !== 'ink') return;
    c.strokes.pop();
    if (!c.strokes.length) c.st = 'empty';
    render(); focusChanged(); updateButtons();
  }
  function clear() {
    if (activeId !== null) return;
    clearTimeout(checkTimer);
    for (const k of pageCells()) { const c = cells[k]; if (c.st === 'ink' || c.st === 'wrong') { c.st = 'empty'; c.strokes = []; c.best = null; } }
    render(); focusChanged(); updateButtons(); idle();
  }
  $('pageBack').addEventListener('click', () => goPage(page - 1));
  $('pageNext').addEventListener('click', () => goPage(page + 1));

  return {
    begin, layout, redraw, check, undo, clear,
    /* The mode is left: nothing may happen by itself any more. Coming back goes on where it stopped */
    stop() { clearTimeout(checkTimer); clearTimeout(advanceTimer); clearTimeout(restTimer); clearTimeout(sayTimer); },
    resume() { if (advancing || !cells.length) begin({ quiet: true }); else layout(); },
    reset() { this.stop(); advancing = false; cells = []; pages = []; focus = -1; },
    focusIndex: () => (focus >= 0 && cells[focus] ? cells[focus].i : H.pos),
    get cells() { return cells; }, get scale() { return sc; }
  };
};
