'use strict';
/* A list of single words, to practise letters (suggested texts with sentences are written by js/gemini.js): words from the vocabulary that are due, words with weak letters of the skill, and every letter at least once.
   The choice of weak letters is the one of the Typing and Writing Trainer. */
function weakScores(skill) {
  const d = skillData(skill), hs = settings.historySessions, all = d.sessions;
  const n = hs === 'all' ? all.length : Math.min(all.length, +hs), span = Math.max(1, hs === 'all' ? all.length : +hs);
  const pool = all.slice(all.length - n).reverse().map((s, k) => ({ s, w: Math.pow(0.5, k / span) }));
  if (hs === 'all') for (const s of [d.archive, d.old]) if (s && s.count) pool.push({ s, w: 0.5 });
  const scores = new Map();
  for (const L of HEB_LETTERS) {
    let miss = 0, tries = 0;
    for (const { s, w } of pool) { tries += w * (s.att[L] || 0); miss += w * ((s.miss[L] && s.miss[L].n) || 0); }
    if (miss > 0) scores.set(L, miss / (tries + 2));     // +2 keeps one unlucky try from dominating
  }
  return scores;
}
function weightedPick(items, weights) {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
const randomOf = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* Returns { text, vocab: how many words came from the vocabulary } */
function suggestText(skill, N = settings.suggestWords) {
  const scores = weakScores(skill), picked = [], used = new Set(), covered = new Set();
  const add = w => { picked.push(w); used.add(plain(w)); for (const l of plain(w)) covered.add(l); };
  const fits = w => !used.has(w);
  // 1) up to half: words from the vocabulary, the ones to review first
  for (const v of Vocab.toPractise()) { if (picked.length >= Math.ceil(N / 2)) break; if (fits(plain(v.word)) && countWords(v.word) === 1) add(plain(v.word)); }
  const vocab = picked.length;
  // 2) half of the rest: words with weak letters
  if (scores.size) {
    const cands = WORDS.filter(w => WORD_LETTERS.get(w).some(l => scores.has(l)));
    for (let i = Math.round((N - picked.length) / 2); i > 0; i--) {
      const avail = cands.filter(fits);
      if (!avail.length) break;
      add(weightedPick(avail, avail.map(w => WORD_LETTERS.get(w).reduce((s, l) => s + (scores.get(l) || 0), 0))));
    }
  }
  // 3) every letter at least once, as far as the length allows
  while (picked.length < N) {
    const missing = new Set(HEB_LETTERS.filter(l => !covered.has(l)));
    if (!missing.size) break;
    let best = 0, words = [];
    for (const w of WORDS) {
      if (!fits(w)) continue;
      const g = WORD_LETTERS.get(w).filter(l => missing.has(l)).length;
      if (g > best) { best = g; words = [w]; } else if (g === best && g) words.push(w);
    }
    if (!best) break;
    add(randomOf(words));
  }
  // 4) the rest at random
  while (picked.length < N) { const w = randomOf(WORDS); if (fits(w)) add(w); }
  return { text: shuffle(picked).join(' '), vocab };
}
