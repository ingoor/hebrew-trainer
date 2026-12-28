'use strict';
/* Read: the whole text, flowing. Tap a word for its meaning; select several words to hear and translate them.
   Every mode has the same shape: open(x, from), leave(), move(d), restart(), key(e), refresh(), position(), run, live(). */
const ReadMode = (() => {
  const box = $('reader');
  let x = null, words = [], total = 0, first = 0, startWord = 0, run = null, timer = 0, scrolling = 0, down = false;

  function open(entry, from) {
    const same = x === entry && words.length;
    x = entry;
    if (!same) render();
    if (from != null) x.place.read = from;
    startRun();
    requestAnimationFrame(() => { scrollToWord(x.place.read || 0); startWord = first = firstVisible(); App.showPosition(); });
    timer = setInterval(tick, 2000);
  }
  function leave() { clearInterval(timer); remember(); if (run) { run.stop(); count(); } WordPop.hide(); }
  function startRun() { run = new Run('read', null); }

  function render() {
    box.replaceChildren(); words = []; total = 0;
    const lines = x.text.split('\n');
    lines.forEach((line, i) => {
      const title = i === 0 && lines.length > 1 && countWords(line) <= 10 && !/[.!?…:]$/.test(line.trim());
      const p = h(title ? 'h2' : 'p', { lang: 'he', dir: 'auto' });
      line.split(/(\s+)/).forEach(tok => {
        if (!tok) return;
        if (!tok.trim()) { p.append(' '); return; }
        const no = total++;
        if (!HEB_RE.test(tok)) { p.append(tok); return; }
        const w = trimWord(tok), at = tok.indexOf(w), s = mk('span', 'w', w);       // punctuation stays outside the word
        s.dataset.w = no;
        p.append(tok.slice(0, at), s, tok.slice(at + w.length));
        words.push(s);
      });
      box.append(p);
    });
    box.append(h('div', { className: 'read-end' },
      mk('p', 'muted', 'End of the text'),
      h('div', { className: 'row center' }, button('Type this text', () => App.setMode('type', 0)), button('Write this text', () => App.setMode('write', 0)), button('New suggested text', () => App.suggest()))));
    mark();
  }
  /* Words of the vocabulary are underlined */
  function mark() {
    const known = new Set(data.vocab.filter(v => !v.archived).map(v => v.k));
    for (const s of words) s.classList.toggle('in-vocab', known.has(plain(s.textContent)));
  }

  /* ----- place in the text ----- */
  const bounds = () => box.getBoundingClientRect();
  /* Words are in reading order, so their lines go down the page: a binary search finds the first or last one on the screen */
  function search(test) { let lo = 0, hi = words.length; while (lo < hi) { const m = (lo + hi) >> 1; if (test(words[m].getBoundingClientRect())) hi = m; else lo = m + 1; } return lo; }
  function firstVisible() { const t = bounds().top; const i = search(r => r.bottom > t + 4); return words[i] ? +words[i].dataset.w : 0; }
  function lastVisible() { const b = bounds().bottom; const i = search(r => r.bottom > b + 2) - 1; return words[i] ? +words[i].dataset.w : 0; }
  function scrollToWord(no) {
    const s = no > 0 && words.find(e => +e.dataset.w >= no);
    box.scrollTop = s ? box.scrollTop + s.getBoundingClientRect().top - bounds().top - 6 : 0;
  }
  function remember() {
    if (!x || App.mode !== 'read' || !words.length || !box.offsetHeight) return;
    first = firstVisible();
    if (x.place.read !== first) { x.place.read = first; Store.save('texts'); }
  }

  /* ----- reading time and words ----- */
  function alive() { if (run && App.practising) { run.start(); App.paintClock(); } }
  /* Words count as read once they were on the screen, but never faster than 300 words a minute: scrolling is not reading */
  function count() {
    if (!run || run.ms < 5000 || !words.length || !box.offsetHeight) return;
    const seen = Math.max(0, lastVisible() - startWord + 1);
    run.p.w = Math.max(run.p.w, Math.min(seen, Math.round(run.ms / 60000 * 300)));
    if (!run.p.done && lastVisible() >= +words[words.length - 1].dataset.w && run.p.w >= Math.min(total, total - startWord) * 0.8) run.p.done = true;
    run.keep();
    App.progressed();
  }
  function tick() { if (run && run.c.running && !run.idle) count(); }

  box.addEventListener('scroll', () => { alive(); clearTimeout(scrolling); scrolling = setTimeout(() => { remember(); App.showPosition(); }, 250); }, { passive: true });
  box.addEventListener('pointermove', alive, { passive: true });
  box.addEventListener('pointerdown', () => { down = true; alive(); });
  window.addEventListener('pointerup', () => { down = false; });
  window.addEventListener('pointercancel', () => { down = false; });
  box.addEventListener('click', e => {
    const w = e.target.closest('.w'), sel = getSelection();
    if (!w || (sel && !sel.isCollapsed)) return;
    const no = +w.dataset.w;
    WordPop.open(w, w.textContent, { ctx: sentenceAround(x.text, no), src: Texts.titleOf(x), from: no });
  });
  /* Several words selected: heard and translated once the selection stands still */
  let selTimer = 0, lastSel = '';
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    if (App.mode !== 'read') return;
    selTimer = setTimeout(function check() {
      if (down) { selTimer = setTimeout(check, 200); return; }
      const sel = getSelection(), text = sel ? sel.toString().replace(/\s+/g, ' ').trim() : '';
      if (!text || !sel.rangeCount || !box.contains(sel.anchorNode)) { lastSel = ''; return; }
      if (text === lastSel || (text.match(/\S*[א-ת]\S*/g) || []).length < 2) return;
      lastSel = text;
      WordPop.sentence(sel.getRangeAt(0).getBoundingClientRect(), text);
    }, 450);
  });

  return {
    open, leave, mark,
    move(d) { box.scrollBy({ top: d * box.clientHeight * 0.88 }); },
    restart() { leaveRun(); scrollToWord(0); startWord = 0; startRun(); },
    key(e) {
      const step = { PageDown: 1, ' ': e.shiftKey ? -1 : 1, PageUp: -1 }[e.key];
      if (step) { this.move(step); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { box.scrollBy({ top: e.key === 'ArrowDown' ? 60 : -60 }); return true; }
      return false;
    },
    refresh() { if (x) { const keep = x.place.read || 0; mark(); requestAnimationFrame(() => scrollToWord(keep)); } },
    position() {
      if (!words.length) return { text: '', prev: false, next: false };
      const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
      return { text: (end ? 100 : Math.round(100 * first / Math.max(1, total))) + '%', prev: box.scrollTop > 2, next: !end };
    },
    live() { return run ? [[String(run.p.w), 'words read']] : []; },
    forget() { x = null; words = []; box.replaceChildren(); },
    get run() { return run; }
  };
  function leaveRun() { if (run) { run.stop(); count(); } }
})();
