'use strict';
/* The own judgement of a reading: how well was the text understood, and which words of the vocabulary were known.
   It stands at the end of every text, and behind the button "Self-check" at any time (a book is not read in one go). */
const Review = (() => {
  const GRADES = ['', 'Hardly', 'Partly', 'Mostly', 'Completely'], SHOWN = 30;

  function wordRow(v) {
    const li = h('li', { className: 'v-row rv-row' }), shown = settings.showVowels ? v.word : v.k;
    const meaning = h('button', { type: 'button', className: 'rv-tr', onclick: () => { meaning.textContent = v.tr || 'No meaning saved'; meaning.classList.add('open'); } }, 'Show the meaning');
    function choices() {
      const pick = (label, g) => button(label, () => {
        const r = Vocab.judge(v, g);
        meaning.click();
        acts.replaceChildren(mk('span', 'muted', r.text), button('Undo', () => { r.undo(); acts.replaceChildren(...choices()); }, 'small quiet'));
      }, 'small');
      return [pick('Didn’t know', 0), pick('Knew it', 2), pick('By heart: archive', 'archive')];
    }
    const acts = h('span', { className: 'row wrap rv-acts' }, choices());
    li.append(h('button', { type: 'button', className: 'v-main', title: 'Listen', onclick: () => Speech.say(v.word) }, h('span', { className: 'v-he', lang: 'he', dir: 'rtl' }, shown)), meaning, acts);
    return li;
  }
  function wordList(words) {
    if (!words.length) return mk('p', 'muted', 'No words of your vocabulary were in this text. Tap a word in the text to add it.');
    const ul = h('ul', { className: 'v-list' }, words.slice(0, SHOWN).map(wordRow)), box = h('div', { className: 'rv-words' }, mk('h3', null, `${plural(words.length, 'word')} from your vocabulary in this text`), mk('p', 'muted', 'Did you know them while reading? “Didn’t know” brings a word back soon. “Knew it” moves the review date of words that are new or due.'), ul);
    if (words.length > SHOWN) box.append(button(`Show all ${words.length}`, e => { e.currentTarget.remove(); ul.append(...words.slice(SHOWN).map(wordRow)); }, 'small'));
    return box;
  }
  /* run(): the current run of reading; words(): the words of the vocabulary in what was read; end: the text was read to its end */
  function build({ run, words, title, end }) {
    const list = h('div'), seg = h('div', { className: 'seg', role: 'group', ariaLabel: 'How well did you understand it?' }, [1, 2, 3, 4].map(g => button(GRADES[g], () => {
      const r = run(); if (!r) return;
      r.p.g = g; r.p.ti = title().slice(0, 80); if (end) r.p.done = true;
      r.keep(); App.progressed(); paint();
      if (!list.firstChild) list.replaceChildren(wordList(words()));
    })));
    const paint = () => { const r = run(), g = r && r.p.g; [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', g === i + 1)); };
    paint();
    return h('div', { className: 'review' }, mk('h2', null, 'How well did you understand it?'), seg, list);
  }
  /* The last judgements, for the page Progress */
  function history() {
    const l = data.time.filter(p => p.kind === 'read' && p.g).sort((a, b) => b.t - a.t).slice(0, 10);
    return l.length > 0 && h('div', { className: 'card', id: 'readings' }, mk('h2', null, 'How well you understood your last texts'), h('div', { className: 'scroll' }, h('table', { className: 'tbl' }, h('tr', {}, ['Date', 'Text', 'Words read', 'Understood'].map(x => mk('th', null, x))),
      l.map(p => h('tr', {}, mk('td', null, fmtDate(p.t)), h('td', { dir: 'auto' }, p.ti || ''), mk('td', null, String(p.w || 0)), mk('td', null, GRADES[p.g] || ''))))));
  }
  return { build, history };
})();
