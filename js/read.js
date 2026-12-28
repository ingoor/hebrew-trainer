'use strict';
/* Read: the whole text, flowing; books load section after section while you scroll. Tap a word for its meaning; select several words to
   hear and translate them. Every mode has the same shape: open(x, from), leave(), move(d), restart(), key(e), refresh(), position(), run, live(). */
const ReadMode = (() => {
  const box = $('reader'), KEEP = 7;                       // sections of a book that stay on the page
  let x = null, secs = [], doc = null, first = { i: 0, w: 0 }, start = null, run = null, timer = 0, scrolling = 0, down = false, token = 0, filling = false;
  /* secs: the sections on the page, in order: { i, el, spans, n words, text } */

  async function open(entry, from, sec) {
    const my = ++token, same = x === entry && secs.length, plain = !entry.kind;
    leaveRun(); clearInterval(timer);
    x = entry; run = null;
    if (from != null) Texts.place(x, 'read', from, Texts.isBook(x) ? sec != null ? sec : secOf() : null);
    if (!same) {
      box.replaceChildren(); secs = []; doc = null; start = null;
      if (plain) { box.append(insert(Docs.plainPage(x.text), 0).el); box.append(ending()); } else {
        try {
          const d = await Docs.load(x);
          if (my !== token) return;
          doc = d;
          if (secOf() >= d.n) Texts.place(x, 'read', 0, 0);
          await insertAt(secOf(), my);
        } catch (e) { if (my === token) { console.warn(e); App.failed(messageOf(e, 'This text could not be opened'), () => App.openText(entry), e.noFile); } return; } finally { if (my === token) Loading.hide(); }
        if (my !== token) return;
      }
    } else if (Texts.isBook(x) && !secs.some(s => s.i === secOf())) { await show(secOf(), x.place.read || 0); if (my !== token) return; }
    if (App.mode !== 'read') return;
    mark(); startRun(); clearInterval(timer);
    requestAnimationFrame(async () => { if (my !== token) return; if (x.f != null) { const s = secs.find(s => s.i === secOf()); x.place.read = Math.floor(x.f * (s ? s.el.querySelectorAll('.w').length : 0)); delete x.f; Store.save('texts'); } await land(secOf(), x.place.read || 0, my); if (my !== token) return; first = firstVisible(); start = first; App.showPosition(); fill(); });
    timer = setInterval(tick, 2000);
  }
  const secOf = () => (Texts.isBook(x) && x.sec && x.sec.read) || 0;
  function leave() { clearInterval(timer); remember(); leaveRun(); WordPop.hide(); hideTip(); token++; }
  function leaveRun() { if (run) { run.stop(); count(); } }
  function startRun() { run = new Run('read', null); start = first; paintReview(); }

  /* ----- sections ----- */
  function insert(el, i) {
    const { text, spans, n } = wrapWords(el), s = { i, el, spans, n, text };
    el.dataset.sec = i;
    if (doc && doc.decorate) doc.decorate(el);
    secs.push(s); secs.sort((a, b) => a.i - b.i);
    return s;
  }
  async function insertAt(i, my) {
    const el = await doc.section(i);
    if (my !== token || secs.some(s => s.i === i)) return null;
    const s = insert(el, i), k = secs.indexOf(s), before = secs[k + 1];
    if (doc.n > 1 && doc.unit === 'Page') el.prepend(mk('div', 'pageno muted', `Page ${i + 1}`));
    if (before) before.el.before(el); else { const end = box.querySelector('.read-end'); if (end) end.before(el); else box.append(el); }
    if (i === doc.n - 1 && !box.querySelector('.read-end')) box.append(ending());
    markIn(s);
    return s;
  }
  /* Shows section i alone, for a jump */
  async function show(i, word) {
    const my = token;
    if (!secs.some(s => s.i === i)) {
      box.replaceChildren(); secs = [];
      try { await insertAt(i, my); } catch (e) { console.warn(e); hint(messageOf(e, 'This section could not be opened'), true); }
    }
    if (my !== token) return;
    await land(i, word || 0, my); if (my !== token) return;
    remember(); App.showPosition(); fill();
  }
  /* Goes to a word. Near the end of a section the page is too short to get there until the next section follows */
  async function land(i, no, my) {
    scrollTo(i, no);
    if (!doc || filling || (!no && secs[0].i === i)) return;          // the top of the page is always reached
    filling = true;
    try {
      for (let n = 0; n < 10 && my === token && box.offsetHeight && box.scrollHeight - box.scrollTop - box.clientHeight < 3 && secs[secs.length - 1].i < doc.n - 1; n++) { await insertAt(secs[secs.length - 1].i + 1, my); if (my === token) scrollTo(i, no); }
    } catch (e) { console.warn(e); } finally { filling = false; }
  }
  /* Keeps the next and the previous section ready, and removes sections far away */
  async function fill() {
    if (filling || !doc || doc.n < 2 || !secs.length || !box.offsetHeight) return;
    filling = true;
    const my = token;
    try {
      for (let n = 0; n < 30 && my === token; n++) {
        const lo = secs[0].i, hi = secs[secs.length - 1].i, h1 = box.clientHeight;
        if (hi < doc.n - 1 && box.scrollHeight - box.scrollTop - h1 < h1 * 1.5) { await insertAt(hi + 1, my); if (my === token) drop(-1); }
        else if (lo > 0 && box.scrollTop < h1 * .8) await still(() => insertAt(lo - 1, my)).then(() => { if (my === token) drop(1); });
        else break;
      }
    } catch (e) { console.warn(e); hint(messageOf(e, 'The next section could not be read'), true); } finally { filling = false; }
    if (my === token) App.showPosition();
  }
  /* Changes something above without moving what is on the screen */
  async function still(f) {
    const s = secs.find(o => o.el.getBoundingClientRect().bottom > bounds().top) || secs[0];
    const at = () => s.el.getBoundingClientRect().top; let was = at();
    const seen = () => { was = at(); };
    box.addEventListener('scroll', seen); box.style.overflowAnchor = 'none';
    await f();
    box.removeEventListener('scroll', seen);
    const d = at() - was; if (d) box.scrollTop += d;
    box.style.overflowAnchor = '';
  }
  function drop(side) {
    while (secs.length > KEEP) {
      const s = side < 0 ? secs[0] : secs[secs.length - 1];
      const r = s.el.getBoundingClientRect(), b = bounds();
      if (r.bottom > b.top && r.top < b.bottom) return;
      if (side < 0) { const h0 = box.scrollHeight, t = box.scrollTop; box.style.overflowAnchor = 'none'; s.el.remove(); box.scrollTop = t - (h0 - box.scrollHeight); box.style.overflowAnchor = ''; } else { s.el.remove(); const e = box.querySelector('.read-end'); if (e) e.remove(); }
      secs.splice(secs.indexOf(s), 1);
    }
  }
  /* The words of the vocabulary in what was read: of a book only from where this reading began to what is on the screen */
  function readWords() {
    const from = start || first, to = lastVisible(), book = Texts.isBook(x), at = (s, w) => s.i * 1e7 + +w.dataset.w, a = from.i * 1e7 + from.w, b = to.i * 1e7 + to.w, set = new Set();
    for (const s of secs) for (const w of s.spans) if (!book || (at(s, w) >= a && at(s, w) <= b)) set.add(plain(w.textContent));
    const rank = v => (!v.s ? 1 : v.s.d < dayStart(1) ? 0 : 2);
    return data.vocab.filter(v => !v.archived && set.has(v.k)).sort((p, q) => rank(p) - rank(q));
  }
  const review = end => Review.build({ run: () => run, words: readWords, title: () => Texts.titleOf(x), end });
  function paintReview() { const e = box.querySelector('.read-end .review'); if (e) e.replaceWith(review(true)); }
  $('selfBtn').addEventListener('click', () => { if (!run || !hasWords()) return; hideTip(); WordPop.hide(); count(); $('reviewBody').replaceChildren(review(false)); openDialog($('reviewDlg')); });
  $('reviewDlg').addEventListener('close', () => { if (App.mode === 'read') paintReview(); });
  const ending = () => h('div', { className: 'read-end' },
    mk('p', 'muted', Texts.isBook(x) ? 'End of the book' : 'End of the text'), review(true),
    h('div', { className: 'row center' }, button('Type this text', () => App.setMode('type', 0, 0)), button('Write this text', () => App.setMode('write', 0, 0)), button('New suggested text', () => App.suggest())));
  /* Words of the vocabulary are underlined */
  const known = () => new Set(data.vocab.filter(v => !v.archived).map(v => v.k));
  function markIn(s, set = known()) { for (const w of s.spans) w.classList.toggle('in-vocab', set.has(plain(w.textContent))); }
  function mark() { const set = known(); for (const s of secs) markIn(s, set); }

  /* ----- place in the text ----- */
  const bounds = () => box.getBoundingClientRect();
  /* Words are in reading order, so their lines go down the page: a binary search finds the first or last one on the screen */
  function search(words, test) { let lo = 0, hi = words.length; while (lo < hi) { const m = (lo + hi) >> 1; if (test(words[m].getBoundingClientRect())) hi = m; else lo = m + 1; } return lo; }
  function firstVisible() {
    const t = bounds().top;
    for (const s of secs) { if (s.el.getBoundingClientRect().bottom <= t + 4) continue; const w = s.spans[search(s.spans, r => r.bottom > t + 4)]; if (w) return { i: s.i, w: +w.dataset.w }; }
    const s = secs[0]; return { i: s ? s.i : 0, w: 0 };
  }
  function lastVisible() {
    const b = bounds().bottom;
    for (const s of [...secs].reverse()) { if (s.el.getBoundingClientRect().top >= b) continue; const w = s.spans[search(s.spans, r => r.bottom > b + 2) - 1]; if (w) return { i: s.i, w: +w.dataset.w }; }
    return first;
  }
  function scrollTo(i, no) {
    const s = secs.find(o => o.i === i); if (!s) return;
    const w = no > 0 && s.spans.find(e => +e.dataset.w >= no), el = w || (secs[0] === s ? null : s.el);
    box.scrollTop = el ? box.scrollTop + el.getBoundingClientRect().top - bounds().top - 6 : 0;
  }
  const hasWords = () => secs.some(s => s.spans.length);
  function remember() {
    if (!x || App.mode !== 'read' || !hasWords() || !box.offsetHeight) return;
    first = firstVisible();
    Texts.place(x, 'read', first.w, Texts.isBook(x) ? first.i : null);
  }

  /* ----- reading time and words ----- */
  function alive() { if (run && App.practising) { run.start(); App.paintClock(); } }
  const between = (a, b) => (a.i === b.i ? b.w - a.w + 1 : secs.reduce((n, s) => n + (s.i > a.i && s.i < b.i ? s.n : s.i === a.i ? s.n - a.w : s.i === b.i ? b.w + 1 : 0), 0));
  /* Words count as read once they were on the screen, but never faster than 300 words a minute: scrolling is not reading */
  function count() {
    if (!run || !start || run.ms < 5000 || !hasWords() || !box.offsetHeight) return;
    const to = lastVisible(), seen = Math.max(0, between(start, to)), last = secs[secs.length - 1], w = last.spans[last.spans.length - 1];
    run.p.w = Math.max(run.p.w, Math.min(seen, Math.round(run.ms / 60000 * 300)));
    if (!run.p.done && w && (!doc || last.i === doc.n - 1) && to.i === last.i && to.w >= +w.dataset.w && run.p.w >= seen * 0.8) run.p.done = true;
    run.keep();
    App.progressed();
  }
  function tick() { if (run && run.c.running && !run.idle) count(); }

  /* On a phone the header makes room while you scroll down */
  let lastTop = 0, way = 0;
  function slim() {
    const t = box.scrollTop, d = t - lastTop; lastTop = t;
    way = d > 0 === way > 0 ? way + d : d;
    if (innerWidth > 640 && innerHeight > 520) { document.body.classList.remove('slim'); return; }
    if (way > 60 && t > 80 && box.scrollHeight - t - box.clientHeight > 160) document.body.classList.add('slim'); else if (way < -40 || t < 20) document.body.classList.remove('slim');
  }
  box.addEventListener('scroll', () => { alive(); slim(); hideTip(); clearTimeout(scrolling); scrolling = setTimeout(() => { remember(); App.showPosition(); fill(); }, 250); }, { passive: true });
  box.addEventListener('pointermove', alive, { passive: true });
  box.addEventListener('pointerdown', () => { down = true; alive(); });
  window.addEventListener('pointerup', () => { down = false; });
  window.addEventListener('pointercancel', () => { down = false; });
  const place = w => { const s = secs.find(o => o.el.contains(w)), no = +w.dataset.w; return { ctx: sentenceAround(s.text, no), src: Texts.titleOf(x), from: no, sec: s.i }; };
  function pick(w) {
    hideTip();
    if (copying) copy(w.textContent, `Copied “${w.textContent}”`); else WordPop.open(w, w.textContent, place(w));
  }
  box.addEventListener('click', e => {
    const w = e.target.closest('.w'), sel = getSelection();
    if (e.target.closest('a')) e.preventDefault();
    if (w && (!sel || sel.isCollapsed)) pick(w);
  });

  /* ----- mouse: the meaning while pointing at a word, a right click adds it to the vocabulary ----- */
  const tip = $('hoverTip');
  let over = null, tipTimer = 0;
  function hideTip() { over = null; clearTimeout(tipTimer); tip.hidden = true; }
  box.addEventListener('pointerover', e => {
    const w = e.target.closest('.w');
    if (w === over) return;
    hideTip();
    if (!w || e.pointerType !== 'mouse' || e.buttons || !settings.hover || copying || WordPop.visible) return;
    over = w;
    tipTimer = setTimeout(async () => {
      const r = await Translate.word(w.textContent);
      if (over !== w || !r || WordPop.visible) return;
      tip.textContent = r.e; tip.hidden = false;
      const a = w.getBoundingClientRect();
      tip.style.left = clamp(a.left + a.width / 2 - tip.offsetWidth / 2, 8, Math.max(8, innerWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = (a.top - tip.offsetHeight - 6 < 8 ? a.bottom + 6 : a.top - tip.offsetHeight - 6) + 'px';
    }, 250);
  });
  box.addEventListener('pointerleave', hideTip);
  let pointer = 'mouse';
  box.addEventListener('pointerdown', e => { pointer = e.pointerType; }, true);
  box.addEventListener('contextmenu', async e => {
    const w = e.target.closest('.w');
    if (!w || pointer !== 'mouse' || copying) return;
    e.preventDefault(); hideTip();
    const word = plain(w.textContent), v = Vocab.find(w.textContent);
    if (v && !v.archived) { hint(`“${word}” is in your vocabulary already.`); return; }
    const p = place(w);
    await Vocab.add(w.textContent, { ctx: p.ctx, src: p.src });
    hint(`“${word}” was added to your vocabulary.`);
  });

  /* ----- copy mode: selected text and tapped words are only copied, nothing is read aloud. Off after every start ----- */
  let copying = false;
  async function copy(t, msg) {
    try { await navigator.clipboard.writeText(t); hint(msg); } catch (e) {
      /* Browsers only let a page copy shortly after a tap, and a long press does not count as one */
      ask('Copy this text?', [t.length > 200 ? t.slice(0, 200) + '…' : t], 'Copy').then(ok => { if (ok) navigator.clipboard.writeText(t).then(() => hint(msg), () => hint('The text could not be copied.', true)); });
    }
  }
  function setCopy(on) {
    copying = on; $('copyBtn').setAttribute('aria-pressed', on);
    hideTip(); WordPop.hide(); getSelection().removeAllRanges(); lastSel = '';
    if (on) Speech.stopAll();
    hint(on ? 'Copy mode is on: select text or tap a word to copy it.' : 'Copy mode is off.');
  }
  $('copyBtn').addEventListener('click', () => setCopy(!copying));

  /* ----- several words selected: heard and translated once the selection stands still ----- */
  let selTimer = 0, lastSel = '';
  function selected() {
    const sel = getSelection(), raw = sel ? sel.toString().trim() : '', text = raw.replace(/\s+/g, ' ');
    if (!text || !sel.rangeCount || !box.contains(sel.anchorNode)) { lastSel = ''; return; }
    if (text === lastSel || (!copying && (text.match(/\S*[א-ת]\S*/g) || []).length < 2)) return;
    lastSel = text; hideTip();
    if (copying) copy(raw, 'Copied.'); else WordPop.sentence(sel.getRangeAt(0).getBoundingClientRect(), text);
  }
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    if (App.mode !== 'read') return;
    selTimer = setTimeout(function check() { if (down) selTimer = setTimeout(check, 200); else selected(); }, 450);
  });
  /* A pen on a touch screen selects whole words when it is drawn across the text. The browser would scroll instead, so the move is
     taken over here. Fingers, and a pen that starts in the margin, still scroll. */
  let pen = null;
  function caretAt(px, py) {
    let n, o;
    if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(px, py); if (c) { n = c.offsetNode; o = c.offset; } }
    else if (document.caretRangeFromPoint) { const c = document.caretRangeFromPoint(px, py); if (c) { n = c.startContainer; o = c.startOffset; } }
    return n && n.nodeType === 3 && box.contains(n) ? { n, o } : null;
  }
  function penRange(a, b) {
    const r = document.createRange(); r.setStart(a.n, a.o); r.collapse(true);
    if (r.comparePoint(b.n, b.o) < 0) r.setStart(b.n, b.o); else r.setEnd(b.n, b.o);
    const s = r.startContainer.parentElement.closest('.w'), e = r.endContainer.parentElement.closest('.w');
    if (s) r.setStart(s.firstChild, 0);
    if (e) r.setEnd(e.firstChild, e.firstChild.length);
    return r;
  }
  box.addEventListener('touchstart', e => {
    pen = null;
    if (pointer !== 'pen' || e.touches.length !== 1 || e.target === box || e.target.closest('button')) return;
    const c = caretAt(e.touches[0].clientX, e.touches[0].clientY);
    if (c) pen = { from: c, range: null };
  }, { passive: true });
  box.addEventListener('touchmove', e => {
    if (!pen || !e.cancelable) return;
    e.preventDefault();
    const c = caretAt(e.touches[0].clientX, e.touches[0].clientY); if (!c) return;
    WordPop.hide(); pen.range = penRange(pen.from, c);
    const s = getSelection(); s.removeAllRanges(); s.addRange(pen.range);
  }, { passive: false });
  box.addEventListener('touchend', e => {
    const p = pen; pen = null; if (!p || !p.range) return;
    e.preventDefault(); down = false;
    if (/\s/.test(p.range.toString().trim())) { clearTimeout(selTimer); selected(); return; }
    const w = p.from.n.parentElement.closest('.w'); getSelection().removeAllRanges(); if (w) pick(w);      // the pen slipped a little on one word
  }, { passive: false });
  box.addEventListener('touchcancel', () => { pen = null; });

  /* ----- contents ----- */
  function openToc() {
    if (!doc || doc.n < 2) return;
    const go = i => { $('tocDlg').close(); show(clamp(i, 0, doc.n - 1), 0); box.focus(); }, here = first.i, unit = doc.unit.toLowerCase();
    const cur = doc.toc.reduce((c, t, k) => (t.i <= here ? k : c), -1);
    $('tocNo').max = doc.n; $('tocNo').value = here + 1; $('tocLabel').textContent = `Go to ${unit}`; $('tocOf').textContent = `of ${doc.n}`;
    $('tocForm').onsubmit = e => { e.preventDefault(); go((+$('tocNo').value || 1) - 1); };
    $('tocList').replaceChildren(...(doc.toc.length ? doc.toc.map((t, k) => { const b = button(t.label, () => go(t.i), 'toc' + (k === cur ? ' cur' : '') + (t.depth ? ' sub' : '')); b.dir = 'auto'; return h('li', {}, b); }) : [mk('li', 'muted', 'This file has no table of contents.')]));
    openDialog($('tocDlg'));
    const c = $('tocList').querySelector('.cur'); if (c) c.scrollIntoView({ block: 'center' });
  }

  return {
    open, leave, mark, openToc, show,
    get copying() { return copying; }, setCopy, get section() { return first.i; },
    move(d) { box.scrollBy({ top: d * box.clientHeight * 0.88 }); },
    restart() { leaveRun(); if (Texts.isBook(x)) scrollTo(first.i, 0); else scrollTo(0, 0); first = firstVisible(); startRun(); },
    key(e) {
      const step = { PageDown: 1, ' ': e.shiftKey ? -1 : 1, PageUp: -1 }[e.key], k = e.key.toLowerCase();
      if (step) { this.move(step); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { box.scrollBy({ top: e.key === 'ArrowDown' ? 60 : -60 }); return true; }
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (k === 'n' || k === 'p') { const i = first.i + (k === 'n' ? 1 : -1); if (doc && i >= 0 && i < doc.n) show(i, 0); else this.move(k === 'n' ? 1 : -1); return true; }
      const f = { c: openToc, y: () => setCopy(!copying), s: () => Speech.repeat(), v: () => App.showTab('vocab'), t: () => { App.showTab('vocab'); Vocab.start(); }, o: openTexts, r: openTexts, '+': () => App.size(2), '=': () => App.size(2), '-': () => App.size(-2) }[k];
      if (f) f();
      return !!f;
    },
    refresh() { if (x) { const at = { ...first }; mark(); requestAnimationFrame(() => { scrollTo(at.i, at.w); fill(); }); } },
    position() {
      if (!secs.length) return { text: '', prev: false, next: false, frac: 0 };
      const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4, s = secs.find(o => o.i === first.i) || secs[0], n = doc ? doc.n : 1, last = secs[secs.length - 1].i === n - 1;
      const frac = end && last ? 1 : (s.i + first.w / Math.max(1, s.n)) / n;
      return { text: n > 1 ? `${s.i + 1} / ${n}` : Math.round(100 * frac) + '%', title: n > 1 ? `${doc.unit} ${s.i + 1} of ${n}, ${Math.round(100 * frac)}% of the book. Contents (C)` : '', toc: n > 1, prev: box.scrollTop > 2 || secs[0].i > 0, next: !end || !last, frac };
    },
    live() { return run ? [[String(run.p.w), 'words read']] : []; },
    forget() { token++; x = null; secs = []; doc = null; box.replaceChildren(); },
    get run() { return run; }
  };
})();
