'use strict';
/* Hebrew letters, look-alike characters, keyboard layout and clean-up of pasted text, from the Hebrew Typing Trainer and Hebrew Writing Trainer. */
const HEB_RE = /[א-תװ-ײ]/;
const MARK_RE = /^\p{M}$/u;
const isLatinLetter = c => /^[A-Za-zÀ-ɏ]$/.test(c);

const LETTER_NAMES = {
  'א': 'אָלֶף', 'ב': 'בֵּית', 'ג': 'גִּימֶל', 'ד': 'דָּלֶת', 'ה': 'הֵא', 'ו': 'וָו', 'ז': 'זַיִן', 'ח': 'חֵית', 'ט': 'טֵית',
  'י': 'יוֹד', 'כ': 'כַּף', 'ך': 'כָף סוֹפִית', 'ל': 'לָמֶד', 'מ': 'מֵם', 'ם': 'מֵם סוֹפִית', 'נ': 'נוּן', 'ן': 'נוּן סוֹפִית',
  'ס': 'סָמֶךְ', 'ע': 'עַיִן', 'פ': 'פֵּא', 'ף': 'פֵא סוֹפִית', 'צ': 'צָדִי', 'ץ': 'צָדִי סוֹפִית', 'ק': 'קוֹף', 'ר': 'רֵישׁ',
  'ש': 'שִׁין', 'ת': 'תָּו'
};

/* Characters that count as the same when comparing typed vs. original */
const CANON = {};
const addCanon = (to, chars) => { for (const c of chars) CANON[c] = to; };
addCanon('-', '־‐‑‒–—―−');      // maqaf, hyphens, dashes
addCanon("'", '׳‘’‚‛′');                   // geresh, single quotes
addCanon('"', '״“”„‟″«»');       // gershayim, double quotes
addCanon(':', '׃');                                                 // sof pasuq
addCanon('|', '׀');                                                 // paseq
addCanon('(', ')'); addCanon('[', ']'); addCanon('{', '}'); addCanon('<', '>'); // mirrored brackets
addCanon(' ', '\t               　');
const canon = c => CANON[c] || c;
const matches = (typed, expected) => typed === expected || canon(typed) === canon(expected);
const isWs = c => c === ' ' || c === '\n' || CANON[c] === ' ';

/* Standard Israeli layout (SI-1452, as in the Windows "Hebrew" layout), by physical key */
const HEB = {
  Backquote: [';', '~'], Digit1: ['1', '!'], Digit2: ['2', '@'], Digit3: ['3', '#'], Digit4: ['4', '$'], Digit5: ['5', '%'],
  Digit6: ['6', '^'], Digit7: ['7', '&'], Digit8: ['8', '*'], Digit9: ['9', ')'], Digit0: ['0', '('], Minus: ['-', '_'], Equal: ['=', '+'],
  KeyQ: ['/'], KeyW: ["'"], KeyE: ['ק'], KeyR: ['ר'], KeyT: ['א'], KeyY: ['ט'], KeyU: ['ו'], KeyI: ['ן'], KeyO: ['ם'], KeyP: ['פ'],
  BracketLeft: [']', '}'], BracketRight: ['[', '{'], Backslash: ['\\', '|'],
  KeyA: ['ש'], KeyS: ['ד'], KeyD: ['ג'], KeyF: ['כ'], KeyG: ['ע'], KeyH: ['י'], KeyJ: ['ח'], KeyK: ['ל'], KeyL: ['ך'],
  Semicolon: ['ף', ':'], Quote: [',', '"'],
  KeyZ: ['ז'], KeyX: ['ס'], KeyC: ['ב'], KeyV: ['ה'], KeyB: ['נ'], KeyN: ['מ'], KeyM: ['צ'],
  Comma: ['ת', '>'], Period: ['ץ', '<'], Slash: ['.', '?'], IntlBackslash: ['\\', '|']
};
/* Phonetic keyboard: the Latin letter that sounds like it; with Shift the final form */
const PHON = {
  a: ['א'], b: ['ב'], c: ['צ', 'ץ'], d: ['ד'], e: ['ע'], f: ['פ', 'ף'], g: ['ג'], h: ['ה'], i: ['י'], j: ['ח'],
  k: ['כ', 'ך'], l: ['ל'], m: ['מ', 'ם'], n: ['נ', 'ן'], o: ['ו'], p: ['פ', 'ף'], q: ['ק'], r: ['ר'], s: ['ס'],
  t: ['ת'], u: ['ו'], v: ['ו'], w: ['ש'], x: ['ח'], y: ['ט'], z: ['ז']
};
/* What Shift gives on the other keys there */
const SHIFT_US = { Backquote: '~', Digit1: '!', Digit2: '@', Digit3: '#', Digit4: '$', Digit5: '%', Digit6: '^', Digit7: '&', Digit8: '*', Digit9: '(', Digit0: ')', Minus: '_', Equal: '+', BracketLeft: '{', BracketRight: '}', Backslash: '|', Semicolon: ':', Quote: '"', Comma: '<', Period: '>', Slash: '?' };
const SHIFT_DE = { Backquote: '°', Digit1: '!', Digit2: '"', Digit3: '§', Digit4: '$', Digit5: '%', Digit6: '&', Digit7: '/', Digit8: '(', Digit9: ')', Digit0: '=', Minus: '?', Equal: '`', BracketRight: '*', Backslash: "'", Comma: ';', Period: ':', Slash: '_', IntlBackslash: '>' };
const LABEL_US = { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\' };
const LABEL_DE = { Backquote: '^', Minus: 'ß', Equal: '´', BracketLeft: 'Ü', BracketRight: '+', Backslash: '#', Semicolon: 'Ö', Quote: 'Ä', Comma: ',', Period: '.', Slash: '-', IntlBackslash: '<', KeyY: 'Z', KeyZ: 'Y' };
function latinLabel(code, layout) {
  if (layout === 'de' && LABEL_DE[code]) return LABEL_DE[code];
  if (/^Key[A-Z]$/.test(code)) return code[3];
  if (/^Digit\d$/.test(code)) return code[5];
  return LABEL_US[code] || '';
}

const LETTER_EN = {
  'א': 'alef', 'ב': 'bet / vet', 'ג': 'gimel', 'ד': 'dalet', 'ה': 'he', 'ו': 'vav', 'ז': 'zayin', 'ח': 'chet', 'ט': 'tet',
  'י': 'yod', 'כ': 'kaf / chaf', 'ך': 'final kaf', 'ל': 'lamed', 'מ': 'mem', 'ם': 'final mem', 'נ': 'nun', 'ן': 'final nun',
  'ס': 'samech', 'ע': 'ayin', 'פ': 'pe / fe', 'ף': 'final pe', 'צ': 'tsadi', 'ץ': 'final tsadi', 'ק': 'qof', 'ר': 'resh',
  'ש': 'shin / sin', 'ת': 'tav'
};
const ALPHABET_TEXT = 'א ב ג ד ה ו ז ח ט י כ ך ל מ ם נ ן ס ע פ ף צ ץ ק ר ש ת';

const INVISIBLE_RE = /[­​-‏‪-‮⁠-⁩﻿]/g;
const SPACE_LIKE_RE = /[\t   -   　]/g;
const PRESENTATION_RE = /[יִ-ﭏ]/g;
const ORPHAN_MARK_RE = /(^|\s)\p{M}+/gu;
const normalizeLight = s => s.replace(/\r\n?/g, '\n').replace(INVISIBLE_RE, '')
  .replace(PRESENTATION_RE, c => c.normalize('NFKD')).replace(/…/g, '...');
const stripOrphanMarks = s => s.replace(ORPHAN_MARK_RE, '$1');
function normalizeFull(s) {
  s = normalizeLight(s).replace(SPACE_LIKE_RE, ' ');
  s = s.split('\n').map(l => l.replace(/ {2,}/g, ' ').trim()).filter(l => l.length).join('\n');
  return stripOrphanMarks(s);
}
