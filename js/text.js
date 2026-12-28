'use strict';
/* The text: its letters and words, its parts, and the list of the last 20 texts and 5 books. */

/* Letters and words of a text, as in the Typing and Writing Trainer.
   targets: { ch, disp: with vowel marks }, words: { start, end, say }, wordAt[i]: the word of letter i or -1 */
function textModel(text) {
  const targets = [];
  for (const ch of text) {
    if (MARK_RE.test(ch) && targets.length) targets[targets.length - 1].disp += ch;
    else targets.push({ ch, disp: ch });
  }
  const n = targets.length, words = [], wordAt = new Array(n).fill(-1);
  let i = 0;
  while (i < n) {
    if (isWs(targets[i].ch)) { i++; continue; }
    let j = i, heb = false;
    while (j < n && !isWs(targets[j].ch)) { if (HEB_RE.test(targets[j].ch)) heb = true; j++; }
    if (heb) {
      let disp = '';
      for (let k = i; k < j; k++) { disp += targets[k].disp; wordAt[k] = words.length; }
      words.push({ start: i, end: j, say: trimWord(disp) });
    }
    i = j;
  }
  return { text, targets, words, wordAt };
}
const trimWord = w => w.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '') || w;

/* ---------- parts ----------
   Cuts a text into parts of at most `max` words: at the end of a sentence where possible, else at a comma, else between words.
   A part is { text, from: number of its first word, n: its words }. Words are counted by the spaces between them, so that a place
   in the text means the same in all modes. No word is ever lost: the parts together hold all words in order. */
const countWords = s => (s.match(/\S+/g) || []).length;
function splitParts(text, max) {
  const units = [];                                       // sentences: { words: [...], line: starts a new line }
  for (const line of text.split('\n')) {
    let cur = [], first = true;
    const push = () => { if (cur.length) { units.push({ words: cur, line: first }); first = false; cur = []; } };
    for (const w of line.match(/\S+/g) || []) { cur.push(w); if (/[.!?…׃]["'”״’)\]»]*$/.test(w)) push(); }
    push();
  }
  const pieces = [];
  for (const u of units) {
    if (u.words.length <= max) { pieces.push(u); continue; }
    /* A long sentence: pieces of about the same size, moved to a comma when one is near */
    let rest = u.words, line = u.line;
    while (rest.length > max) {
      const size = Math.ceil(rest.length / Math.ceil(rest.length / max));
      let cut = size;
      for (let k = Math.min(max, rest.length - 1); k >= Math.max(1, Math.ceil(size * 0.6)); k--) if (/[,;:–—-]$/.test(rest[k - 1])) { cut = k; break; }
      pieces.push({ words: rest.slice(0, cut), line }); rest = rest.slice(cut); line = false;
    }
    pieces.push({ words: rest, line });
  }
  const parts = [];
  let from = 0;
  for (const p of pieces) {
    const last = parts[parts.length - 1], s = p.words.join(' ');
    if (last && last.n + p.words.length <= max) { last.text += (p.line ? '\n' : ' ') + s; last.n += p.words.length; }
    else parts.push({ text: s, from, n: p.words.length });
    from += p.words.length;
  }
  return parts;
}
const partAt = (parts, word) => { let k = 0; parts.forEach((p, i) => { if (p.from <= word) k = i; }); return k; };

/* ---------- the last 20 texts, and in any case the last 5 books ---------- */
const EXAMPLE_TEXT = `בוקר בשוק
דנה הולכת לשוק בבוקר. היא קונה לחם, גבינה ופירות. המוכר אומר: שלום, מה שלומך היום? דנה אומרת: טוב מאוד, תודה!
בשוק יש הרבה אנשים. ילד קטן אוכל תפוח אדום. אישה זקנה מחפשת עגבניות טובות. דנה שומעת מוזיקה יפה מבית הקפה.
אחרי הקניות דנה שותה קפה עם חברה. הן מדברות וצוחקות. בצהריים דנה חוזרת הביתה ומבשלת ארוחה טובה.`;
const Texts = (() => {
  const MAX = 20, BOOKS = 5;                               // as TEXTS and BOOKS in google-sheet/Code.gs
  const SOURCES = { own: 'Own text', suggest: 'Single words', alpha: 'Alphabet', example: 'Example', web: 'Web page', gemini: 'Written by Gemini', book: 'Book' };
  const isBook = x => !!x && (x.kind === 'epub' || x.kind === 'pdf');
  const valid = x => !!x && typeof x === 'object' && typeof x.id === 'string' && x.t > 0 && !!x.place && typeof x.place === 'object' && (isBook(x) ? x.n > 0 : (typeof x.text === 'string' && !!x.text.trim()) || x.away === 1);
  /* The same text always gets the same id (cyrb53), so that it is one entry however it was opened. */
  function idOf(x) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let k = 0; k < x.length; k++) { const c = x.charCodeAt(k); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '-' + x.length.toString(36);
  }
  const find = id => data.texts.find(x => x.id === id);
  function titleOf(x) {
    if (x.src === 'alpha') return 'Alphabet';
    if (x.title) return x.title;
    if (!x.text) return x.name || 'Text';
    const line = plain(x.text.split('\n')[0]).replace(/\s+/g, ' ');
    return (x.src === 'suggest' ? 'Words: ' : '') + (line.length > 60 ? line.slice(0, 60).replace(/\s\S*$/, '') + '…' : line);
  }
  function trim() {
    const all = data.texts.sort((a, b) => b.t - a.t);
    /* Many short texts must not push out a book that is still being read */
    let books = 0; const old = [];
    data.texts = all.filter((x, i) => { const stay = (isBook(x) && ++books <= BOOKS) || i < MAX; if (!stay) old.push(x); return stay; });
    for (const x of old) if (x.kind) Store.doc.del(x.id);
  }
  /* Books, pages and formatted texts: o has the fields of the entry, content goes to the store for documents */
  function put(id, o, content) {
    let x = find(id);
    if (x) Object.assign(x, o); else { x = { id, place: {}, ...o }; data.texts.push(x); }
    x.t = Date.now(); delete x.away;
    if (content) Store.doc.put(id, content).then(() => { x.cu = Date.now(); Store.save('texts'); }).catch(e => { console.warn('No copy saved', e); hint('A copy could not be saved: the browser storage may be full. You have to open it again next time.', true); });
    trim(); Store.save('texts');
    return x;
  }
  /* Where you are in a text: word number, and for books the section. pt says when, so that synced devices take the newest place. */
  function place(x, mode, word, sec) {
    if (x.place[mode] === word && (sec == null || (x.sec && x.sec[mode] === sec))) return;
    x.place[mode] = word;
    if (sec != null) x.sec = { ...x.sec, [mode]: sec };
    x.pt = { ...x.pt, [mode]: Date.now() };
    Store.save('texts');
  }
  /* The text that Type and Write work on: the whole text, or the open section of a book */
  const bodyOf = x => (isBook(x) ? Docs.body(x) : x.text);
  /* Puts a text at the top of the list; returns its entry, or null when there is nothing in it. */
  function add(raw, src = 'own') {
    const text = normalizeFull(raw || '');
    if (!text) return null;
    const id = idOf(text), had = find(id);
    const x = had || { id, t: 0, text, src, place: {} };
    x.t = Date.now();
    if (!had) data.texts.push(x);
    trim();
    Store.save('texts');
    return x;
  }
  function touch(x) { x.t = Date.now(); trim(); Store.save('texts'); }
  function remove(id) { data.texts = data.texts.filter(x => x.id !== id); data.goneTexts[id] = Date.now(); Store.doc.del(id); Store.save('texts', 'goneTexts'); }
  return { valid, idOf, find, add, put, place, touch, remove, titleOf, trim, bodyOf, isBook, SOURCES };
})();
