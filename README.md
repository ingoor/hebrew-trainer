# Hebrew Trainer (prototype)

One web app that joins the Hebrew Reader, the Hebrew Typing Trainer and the Hebrew Writing Trainer:
open a text once, then **read** it, **type** it or **write** it by hand.

Open it: https://ingoor.github.io/hebrew-trainer/ (works offline after the first visit and can be installed)

## What it does

- **One text, three modes.** Read shows the whole text. Type and Write split it at sentence ends (25 and 6 words, a setting). Each mode keeps its own place.
- **Texts:** paste (headings and bold words stay), EPUB, PDF (also scanned ones), web pages with the headlines of news sites, a suggested text, a new text on your own topic, single words to practise letters, the alphabet, or one of the last 20. The last 5 books always stay in the list.
- **Suggested texts** are written by Gemini around the words of the vocabulary that are due, so that they make sense. This needs a free key from Google on each device.
- **Read:** contents, sections that follow while scrolling, copy mode, meaning while pointing, right click to add a word. At the end, or with Self-check, you say how well you understood the text and which words you knew.
- **Type:** Hebrew or phonetic keyboard, keys on the screen, hands that show the finger, speech for letters and words, wrong letters corrected by themselves or by hand.
- **Write:** letter by letter, word by word or a whole text on pages, always cursive, stroke order, a view with more room. The text to copy is right above the writing box; both have their own size.
- **Words, in every mode:** tap a word to hear it, translate it as it is meant in its sentence (Google; else own vocabulary, built-in dictionary, Google or MyMemory for the word alone), add it to the vocabulary, or archive it when you know it by heart. Words of the vocabulary that are not archived have a dotted underline in all three modes, also with prefixes (בשוק for שוק), in the line below the text and in example sentences.
- **Pronunciation:** the voice of the device gets the vowel marks that Dicta finds from the sentence. With a Gemini key, a Gemini voice reads the words of the vocabulary and what was listened to; a few sounds are made each day and stored on the device.
- **Vocabulary:** seven exercises with spaced repetition (smart mix, flashcards, multiple choice, listening, typing, handwriting, fill the gap) and matching pairs, starter words, adding many words, statistics, export and import.
- **Statistics per skill** (typing, writing; also writing print if it was practised earlier): wrong letters, rating, records, charts.
- **Shared by all modes:** streak, daily goal in minutes or texts, badges, voice, look, text size.
- **Two looks:** Paper (colour) and E-ink (black and white, no movement), each light and dark.
- **Copy from the older apps** (Settings › Data): reads their data, books and settings in the same browser and never changes them.
- **Backup** to a file, and restore. EPUB and PDF files are not in it.
- **Sync between devices is optional.** Without it everything works and stays in the browser. With it, words, statistics, texts, books and settings are shared through a Google Sheet and a Drive folder of your own: [how to set it up](https://ingoor.github.io/hebrew-trainer/#guide-sync).
- **Setup guide** in the app (Settings), also at [#guide](https://ingoor.github.io/hebrew-trainer/#guide): first steps, Gemini key, sync, a new device, data of the older apps.

## How it is built

Plain HTML, CSS and JavaScript without a build step. The files in `js/` are classic scripts with one shared scope, loaded in the order in `index.html`, so the page also opens by double-click.

| File | Content |
|---|---|
| `js/base.js` | small helpers, days, messages |
| `js/store.js` | settings, everything that is saved, backup |
| `js/text.js` | letters and words of a text, splitting into parts, the last 20 texts and 5 books |
| `js/dict.js`, `js/hebrew.js`, `js/letters.js` | dictionary; letters and keyboard layout; stroke models and the letter check (copied unchanged) |
| `js/words.js` | translation, speech, the popup of a word |
| `js/voice.js` | vowel marks for the voice (Dicta), stored sounds of the Gemini voice |
| `js/session.js` | one run: clock and letter counts |
| `js/suggest.js` | lists of single words: due words, weak letters, all 27 letters |
| `js/review.js` | the self-check after reading |
| `js/guide.js` | the setup guide; the steps for sync are only here |
| `js/docs.js` | books, PDF, web pages, formatted text: opening, cleaning, sections |
| `js/gemini.js` | suggested texts and texts on a topic, written by Gemini |
| `js/read.js`, `js/type.js`, `js/write.js` | the three modes, all with the same functions: `open leave move restart key refresh position live run` |
| `js/hands.js`, `js/sheet.js` | the hands over the keyboard; writing words and texts, one box per letter |
| `js/vocab.js`, `js/trainer.js` | the list of words and its files; the exercises |
| `js/progress.js` | statistics, progress, badges |
| `js/import.js` | copying from the older apps |
| `js/sync.js` | optional sync; the script for the sheet is in `google-sheet/` |
| `js/app.js` | tabs, dialogs, settings, keys, start |
| `sw.js` | offline copy |

Notes for later work:

- **Data is in IndexedDB `hebrew-trainer`,** not in localStorage. All apps on this address share about 5 MB of localStorage, and the older apps do not notice a failed save. Only look and theme are in localStorage.
- **Release:** raise `APP_VERSION` in `js/base.js` and `VERSION` in `sw.js` together, and add the changes at the top of `js/changes.js` (shown in Settings › About). A new file must be added to `index.html` and `sw.js`.
- **Ratings** are comparable with the older apps: typing counts parts from 20 letters and gives full speed points at 120 letters/min, writing from 10 letters and at 20 letters/min.
- **Typing or writing a vocabulary word** without a mistake is counted with the word, but does not move its review date.
- **Copied entries carry `o: 1`.** Copying again replaces exactly those.
- **Books and pages** are in the store `docs` of the same database, one entry each. Libraries (JSZip, pdf.js, Readability, Tesseract) are loaded only when they are needed.
- **What leaves the device:** words, sentences and the titles in the list of last texts go for translation to Google or MyMemory (can be switched off), addresses of web pages to r.jina.ai or microlink.io, wishes for a text to Gemini, and everything in the list above to your own sheet when sync is connected.
- **Sync:** `Store.save` names what was saved, and `js/sync.js` finds the changed records by comparing. A new kind of data needs an entry in `KINDS` there and in `google-sheet/Code.gs`. Settings that belong to one device are in `LOCAL_SETTINGS` (`js/store.js`).
- **No keys, sync links or personal data in this repository.** It is public.
- The code comes from `ingoor.github.io` at `c305d27` (reader and typing), `hebrew-writing-trainer` at `85f078c` and the reader repository at `06345e0`. Later changes there are not in here.

## Tests

They need Node, an installed Chrome and `playwright-core`:

```
npm install --no-save playwright-core
sh test/all.sh
```

`node test/server.js` starts a small server to try the app at http://localhost:8765.

## Credits

- Cursive letter shapes: based on the font **Ktav Yad CLM** by Maxim Iorsh, Culmus project, GNU GPL 2. Stroke order after the chart of Behrman House.
- Letter check: based on the **$P point-cloud recognizer** by R.-D. Vatavu, L. Anthony and J. O. Wobbrock.
- Vowel marks for the voice: **Nakdan** by Dicta, The Israel Center for Text Analysis.
- Icons: Tabler Icons (MIT). Fonts: Assistant and Frank Ruhl Libre (SIL Open Font License), loaded from Google Fonts.
