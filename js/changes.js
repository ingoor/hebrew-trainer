'use strict';
/* What changed, for Settings › About. Every release adds an entry at the top: v = APP_VERSION, short = one line below the version,
   all = every change, for the Change Log. About shows the first 10; older entries can be deleted here. */
const CHANGES = [
  { v: '0.4.15', short: 'Better pronunciation, with a Gemini voice for your words.', all: [
    'The voice gets the vowel marks of a word, found from its sentence by Dicta. The text on the screen stays the same.',
    'With a Gemini key, words are read by a Gemini voice. Your vocabulary comes first; a few new sounds are made each day and stored on the device, also for use offline.',
    'Until a word has its sound, the voice of the device reads it.',
    '“Wrong pronunciation” at a tapped word removes its Gemini sound.',
    'Settings › Words and speech switches both off.'] },
  { v: '0.4.14', short: 'Texts by Gemini: a turning arrow and what is happening.', all: [
    'While Gemini writes a text, an arrow turns and a line says what is happening: waiting, preparing, or the number of words written.',
    'When a model is busy or has no free allowance left, the line says so and names the model that is asked next.',
    'E-ink: the arrow moves one step every 5 seconds, together with the number of words, so that the screen does not flicker.'] },
  { v: '0.4.13', short: 'Vocabulary: “Exit” stays in view during an exercise.', all: [
    'The top row of an exercise, with Undo, Exit and the progress, stays in view while the page scrolls.',
    '“Stop” is now called “✕ Exit”. As before, the answers given so far are kept.'] },
  { v: '0.4.12', short: 'A word is translated as it is meant in its sentence.', all: [
    'A tapped word shows its meaning in the sentence first. Your vocabulary, the dictionary or other meanings follow below.',
    'The same meaning appears in Type and Write, and while pointing at a word.',
    'Adding a word to your vocabulary saves the meaning in the sentence, with other meanings in brackets.',
    'Words that are already in your vocabulary keep their meaning.',
    'Without a connection, words are translated as before.',
    'Fixed: the word “undefined” appeared below the translation.'] },
  { v: '0.4.11', short: 'About shows what is new, with a Change Log.', all: [
    'About shows the changes of the current version in short.',
    'The Change Log lists all changes of the last 10 versions.'] },
  { v: '0.4.10', short: 'Write shows the stroke order after a wrong letter.', all: [
    'When “How to write” is off, the stroke order appears at a letter that was checked as wrong.',
    'It stays while the letter is written again, then goes away. A tap plays it again.',
    'Nothing on the page moves when it appears.'] },
  { v: '0.4.9', short: 'Writing a whole text: more rows, checked page by page.', all: [
    'The writing box shows as many rows as fit. The letters become slightly smaller when one more row fits that way.',
    'The letters are checked when all boxes on the page are written. When all are right, the next page follows by itself.',
    'Back and Next appear only when every letter on the page is right.',
    'The strip with your own handwriting is not shown for a whole text, to leave room for the rows.'] },
  { v: '0.4.8', short: 'Delete a wrong letter with ✗ and write it again.', all: [
    'Word by word and whole text: ✗ deletes only the wrong letter, ✓ says it was right.',
    'Both buttons are below the box and no longer cover it.',
    'Fixed: ✓ on one letter also accepted other letters that were not checked yet.',
    'Fixed: the zoom button was blank in the larger view.'] },
  { v: '0.4.7', short: 'The Gemini key is saved as soon as it is entered.', all: [
    'The key is saved at once, also when no text could be written.',
    'New buttons to change or remove the key.',
    'When Google refuses a new key, the earlier one stays.'] },
  { v: '0.4.6', short: 'Write: new layout, always cursive.', all: [
    'The text to copy is right above the writing box, and the box fits the longest word.',
    'The text to copy and the writing each have their own size buttons, with labels, also on narrower screens.',
    'The zoom button is in the corner of the writing box.',
    '“How to write” is in line with the writing box.',
    'The button for the stroke order always plays it.',
    'Writing is always cursive. Earlier records of print stay.'] },
  { v: '0.4.5', short: 'Sync warns when the script of another app is in the sheet.', all: [
    'The cloud shows ! when the script of another app answers in the Google Sheet, and Settings › Sync says what to do.',
    'The changes stay marked as unsent until the right script is back.'] },
  { v: '0.4.4', short: 'Darker letter outlines in the Paper look.', all: [
    'The letter to trace and the model letter are darker, so that colour e-ink screens show them.'] },
  { v: '0.4.3', short: 'English translation below the titles of the last texts.', all: [
    'The list of last texts shows an English translation below each Hebrew title.'] },
  { v: '0.4.2', short: 'Vocabulary words are underlined with prefixes too.', all: [
    'Words of the vocabulary are also underlined with a prefix, such as בשוק for שוק, and count as practised.',
    'The message after a finished part closes with a click outside it.',
    'That message leads to both other modes: read, type or write the same part.'] }
];
