'use strict';
/* See-through hands over the keyboard on the screen: they show which finger reaches for the next key. From the Typing Trainer. */
const Hands = (() => {
  const stage = $('kbStage'), svg = $('handsSvg');
  const sv = (tag, attrs, parent) => { const el = svgEl(tag, attrs); if (parent) parent.append(el); return el; };
  /* the touch-typing finger for every key: L/R = hand, 5 = little finger, 4 ring, 3 middle, 2 index, 1 thumb */
  const FINGER_KEYS = {
    L5: ['Backquote', 'Digit1', 'KeyQ', 'KeyA', 'ShiftLeft', 'IntlBackslash', 'KeyZ'], L4: ['Digit2', 'KeyW', 'KeyS', 'KeyX'], L3: ['Digit3', 'KeyE', 'KeyD', 'KeyC'],
    L2: ['Digit4', 'Digit5', 'KeyR', 'KeyT', 'KeyF', 'KeyG', 'KeyV', 'KeyB'], R1: ['Space'], R2: ['Digit6', 'Digit7', 'KeyY', 'KeyU', 'KeyH', 'KeyJ', 'KeyN', 'KeyM'],
    R3: ['Digit8', 'KeyI', 'KeyK', 'Comma'], R4: ['Digit9', 'KeyO', 'KeyL', 'Period'],
    R5: ['Digit0', 'Minus', 'Equal', 'Backspace', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Enter', 'Slash', 'ShiftRight']
  };
  const FINGER_OF = new Map(Object.entries(FINGER_KEYS).flatMap(([f, codes]) => codes.map(c => [c, f])));
  const REST_KEY = { L5: 'KeyA', L4: 'KeyS', L3: 'KeyD', L2: 'KeyF', R2: 'KeyJ', R3: 'KeyK', R4: 'KeyL', R5: 'Semicolon' };
  const LEN = { 5: 1.5, 4: 1.9, 3: 2.05, 2: 1.9 };          // knuckle to fingertip, in key rows
  const IDS = ['L5', 'L4', 'L3', 'L2', 'L1', 'R1', 'R2', 'R3', 'R4', 'R5'];
  const PERIOD = 1700;                                       // ms for one reach, press and return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- the picture, built once ---- */
  const defs = sv('defs', {}, svg), shapeIds = [], fingerPath = {};
  for (const id of IDS) { fingerPath[id] = sv('path', { id: 'hf-' + id }, defs); shapeIds.push('hf-' + id); }
  const palmPath = { L: sv('path', { id: 'hp-L' }, defs), R: sv('path', { id: 'hp-R' }, defs) };
  shapeIds.push('hp-L', 'hp-R');
  const grad = sv('linearGradient', { id: 'hFadeG', gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 }, defs);
  sv('stop', { offset: 0, 'stop-color': '#fff' }, grad); sv('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 }, grad);
  const fadeMask = sv('mask', { id: 'hFade', maskUnits: 'userSpaceOnUse' }, defs), fadeRect = sv('rect', { fill: 'url(#hFadeG)' }, fadeMask);
  const cutMask = sv('mask', { id: 'hCut', maskUnits: 'userSpaceOnUse' }, defs), cutRect = sv('rect', { fill: '#fff' }, cutMask);
  for (const s of shapeIds) sv('use', { href: '#' + s, fill: '#000', stroke: 'none' }, cutMask);
  const root = sv('g', { mask: 'url(#hFade)' }, svg), ringLayer = sv('g', { class: 'ring-layer', mask: 'url(#hCut)' }, root);
  for (const s of shapeIds) sv('use', { href: '#' + s, class: 'h-ring' }, ringLayer);
  const fillLayer = sv('g', { class: 'fill-layer' }, root);
  for (const s of shapeIds) sv('use', { href: '#' + s, class: 'h-fill' }, fillLayer);
  const actLayer = sv('g', {}, root);
  const pathLines = [0, 1].map(() => sv('line', { class: 'h-path' }, actLayer)), ripples = [0, 1].map(() => sv('circle', { class: 'h-ripple' }, actLayer)), actUse = {};
  for (const id of IDS) { actUse[id] = sv('use', { href: '#hf-' + id, class: 'h-act' }, actLayer); actUse[id].style.display = 'none'; }

  /* ---- places, worked out again when the keyboard is drawn or changes its size ---- */
  let ready = false, rp = 40, keys = new Map();
  const kc = new Map(), geo = {};                             // key code -> centre of the key; finger -> { rest, base, r }
  const f1 = n => n.toFixed(1);
  function capsule(b, t, r) {
    let dx = t.x - b.x, dy = t.y - b.y, L = Math.hypot(dx, dy);
    if (L < 0.01) { dx = 0; dy = -1; L = 1; }
    const nx = -dy / L * r, ny = dx / L * r;
    return `M${f1(b.x + nx)} ${f1(b.y + ny)}L${f1(t.x + nx)} ${f1(t.y + ny)}A${f1(r)} ${f1(r)} 0 0 0 ${f1(t.x - nx)} ${f1(t.y - ny)}L${f1(b.x - nx)} ${f1(b.y - ny)}A${f1(r)} ${f1(r)} 0 0 0 ${f1(b.x + nx)} ${f1(b.y + ny)}Z`;
  }
  const palm = (x1, y1, x2, y2, r) => `M${f1(x1 + r)} ${f1(y1)}H${f1(x2 - r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x2)} ${f1(y1 + r)}V${f1(y2)}H${f1(x1)}V${f1(y1 + r)}A${f1(r)} ${f1(r)} 0 0 1 ${f1(x1 + r)} ${f1(y1)}Z`;

  function layout(keyEls) {
    if (keyEls) keys = keyEls;
    ready = false;
    const on = settings.showHands && settings.showKeyboard && !$('kb').classList.contains('narrow');
    svg.style.display = on ? '' : 'none';
    const sr = stage.getBoundingClientRect();
    if (!on || sr.width < 40 || sr.height < 40) return;
    kc.clear();
    for (const [code, els] of keys) { const r = els[0].getBoundingClientRect(); kc.set(code, { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2, w: r.width }); }
    const A = kc.get('KeyA'), S = kc.get('KeyS'), Q = kc.get('KeyQ'), SP = kc.get('Space');
    if (!A || !S || !Q || !SP) return;
    const W = sr.width, H = sr.height, px = Math.abs(S.x - A.x), R = 0.36 * px;
    rp = Math.abs(A.y - Q.y);
    svg.setAttribute('viewBox', `0 0 ${f1(W)} ${f1(H)}`);
    for (const m of [fadeMask, cutMask, fadeRect, cutRect]) for (const [k, v] of Object.entries({ x: -50, y: -50, width: W + 100, height: H + 100 })) m.setAttribute(k, v);
    grad.setAttribute('y1', H - 1.9 * rp); grad.setAttribute('y2', H);
    for (const hand of ['L', 'R']) {
      const ids = ['2', '3', '4', '5'].map(n => hand + n), tips = ids.map(id => kc.get(REST_KEY[id])), cx = tips.reduce((a, t) => a + t.x, 0) / 4;
      ids.forEach((id, i) => { const tip = { x: tips[i].x, y: tips[i].y }; geo[id] = { rest: tip, base: { x: tip.x + (cx - tip.x) * 0.2, y: tip.y + LEN[id[1]] * rp }, r: R }; });
      const sign = hand === 'L' ? -1 : 1, tx = SP.x - SP.w / 2 + SP.w * (hand === 'L' ? 0.38 : 0.62);
      geo[hand + '1'] = { rest: { x: tx, y: SP.y }, base: { x: tx + sign * px, y: SP.y + rp }, r: 0.4 * px };
      const bx = ids.map(id => geo[id].base.x), top = ids.reduce((a, id) => a + geo[id].base.y, 0) / 4;
      palmPath[hand].setAttribute('d', palm(Math.min(...bx) - R - (hand === 'R' ? 0.6 * px : 0), top, Math.max(...bx) + R + (hand === 'L' ? 0.6 * px : 0), H + 1.6 * rp, R * 1.1));
    }
    ready = true;
    reach(); draw(performance.now()); wake();
  }

  /* ---- what has to move ---- */
  let target = null, sig = '', t0 = 0;
  const active = new Map();                                   // finger -> { x, y, main }
  function reach() {
    active.clear();
    const main = target && ready && FINGER_OF.get(target.code), k = main && kc.get(target.code);
    if (!k) return;
    active.set(main, { x: target.code === 'Space' ? geo.R1.rest.x : k.x, y: k.y, main: true });
    if (target.shift) {                                       // the little finger of the other hand holds Shift
      const other = main[0] === 'L' ? 'R5' : 'L5', s = kc.get(other === 'R5' ? 'ShiftRight' : 'ShiftLeft');
      if (s) active.set(other, { x: s.x, y: s.y, main: false });
    }
  }
  function aim(t) {
    const s = t ? t.code + (t.shift ? '+' : '') : '';
    if (s === sig && ready) return;
    sig = s; target = t;
    reach(); t0 = performance.now(); draw(t0); wake();
  }

  /* ---- movement ---- */
  const ease = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function profile(t) {
    let go = 0;
    if (t >= 0.10 && t < 0.40) go = ease((t - 0.10) / 0.30); else if (t >= 0.40 && t < 0.60) go = 1; else if (t >= 0.60 && t < 0.90) go = 1 - ease((t - 0.60) / 0.30);
    return { go, press: t >= 0.40 && t < 0.58 ? Math.sin(Math.PI * (t - 0.40) / 0.18) : 0, hold: t >= 0.38 && t < 0.62 ? Math.min(1, (t - 0.38) / 0.04, (0.62 - t) / 0.04) : 0, rip: t >= 0.40 && t < 0.64 ? (t - 0.40) / 0.24 : -1 };
  }
  const moves = () => settings.animateHands && !reduce.matches && !App.eink;
  function draw(now) {
    if (!ready) return;
    const m = moves(), pr = m ? profile(((now - t0) % PERIOD) / PERIOD) : { go: 1, press: 0, hold: 0, rip: -1 };
    for (const id of IDS) {
      const g = geo[id], a = active.get(id);
      let tip = g.rest;
      if (a) {
        const dip = (a.main ? pr.press : pr.hold) * 0.16 * rp;
        tip = { x: g.rest.x + (a.x - g.rest.x) * pr.go, y: g.rest.y + (a.y - g.rest.y) * pr.go };
        const dx = g.base.x - tip.x, dy = g.base.y - tip.y, L = Math.hypot(dx, dy) || 1;
        tip = { x: tip.x + dx / L * dip, y: tip.y + dy / L * dip };
      }
      actUse[id].style.display = a ? '' : 'none';
      fingerPath[id].setAttribute('d', capsule(g.base, tip, g.r));
    }
    [...pathLines, ...ripples].forEach(e => { e.style.display = 'none'; });
    let i = 0;
    for (const [id, a] of active) {
      const g = geo[id], l = pathLines[i], c = ripples[i++];
      if (Math.hypot(a.x - g.rest.x, a.y - g.rest.y) > 0.25 * rp) { for (const [k, v] of Object.entries({ x1: g.rest.x, y1: g.rest.y, x2: a.x, y2: a.y })) l.setAttribute(k, f1(v)); l.style.display = ''; }
      if (pr.rip >= 0) { for (const [k, v] of Object.entries({ cx: a.x, cy: a.y, r: g.r * (0.5 + 0.9 * pr.rip), opacity: 1 - pr.rip })) c.setAttribute(k, v.toFixed(2)); c.style.display = ''; }
    }
  }
  let raf = 0;
  const running = () => ready && moves() && active.size > 0 && !document.hidden && App.practising && App.mode === 'type';
  function loop(now) { raf = 0; draw(now); wake(); }
  function wake() { if (!raf && running()) raf = requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', wake);
  if ('ResizeObserver' in window) new ResizeObserver(() => layout()).observe(stage);
  return { layout, aim, wake };
})();
