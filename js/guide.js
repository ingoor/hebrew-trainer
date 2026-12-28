'use strict';
/* The setup guide, also without internet. Addresses that open a chapter: #guide, #guide-gemini, #guide-sync, #guide-device, #guide-old */
const Guide = (() => {
  const REPO = 'https://github.com/ingoor/hebrew-trainer/blob/main/google-sheet/', scripts = {};
  const b = t => mk('b', null, t), link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
  const steps = (...l) => h('ol', {}, l.map(x => h('li', {}, x))), p = (...k) => h('p', {}, k), note = (...k) => h('p', { className: 'muted' }, k);
  /* The files are loaded when the chapter opens, because browsers only let a page copy right after a tap */
  function load() { for (const f of ['Code.gs', 'appsscript.json']) if (!scripts[f]) fetch('google-sheet/' + f).then(r => (r.ok ? r.text() : '')).then(t => { scripts[f] = t; }, () => {}); }
  async function copy(f) {
    try { if (!scripts[f]) throw 0; await navigator.clipboard.writeText(scripts[f]); hint2('guideMsg', `${f} is copied. Paste it in Google.`); } catch (_) { load(); $('guideMsg').replaceChildren(`${f} could not be copied. `, link(REPO + f, 'Open it on GitHub'), ' and copy it there.'); }
  }
  const CHAPTERS = {
    start: ['First steps', () => [steps(
      ['Choose a text with ', b('Text'), ': paste one, open a book or a web page, or take a suggested text.'],
      ['Switch between ', b('Read, Type and Write'), ' at any time. It stays the same text.'],
      ['Tap a word to hear it, see its meaning and add it to your vocabulary. Words of your vocabulary are underlined with dots. If you know one by heart, tap it and choose ', b('I know it: archive'), '.'],
      ['At the end of a text, say how well you understood it and which words you knew. In a book, use ', b('Self-check'), ' whenever you stop.'],
      ['Review your words on the page ', b('Vocabulary'), '.']),
    note('Everything works without an account and is stored in this browser. The next two chapters are optional.')]],
    gemini: ['Texts written by Gemini (free key, optional)', () => [
      p('Suggested texts are written by Gemini, the AI of Google, with words from your vocabulary. For this you need your own free key, once on each device. It takes about two minutes.'),
      steps(['Open ', link('https://aistudio.google.com/apikey', 'Google AI Studio'), ' and sign in with a Google account. The first time, accept the terms.'],
        ['The page ', b('API keys'), ' may already show a key that Google made for you. If not, press ', b('Create API key'), '. If it asks for a project, let it create a new one.'],
        'Copy the key.',
        ['Come back here, press the button below, paste the key and press ', b('Save key'), '. To change or remove it later: Settings › Texts by Gemini › Your free key.']),
      h('div', { className: 'row' }, button('Enter the key', () => { $('guideDlg').close(); Gemini.open(); }, 'primary')),
      note('The key stays in this browser. It is not in backups and is not synced, so repeat this on every device. Never give it to anybody. Google sets a daily limit for free use, and may use free requests to improve its products.'),
      note('Length, difficulty and vowel marks of the texts: Settings › Texts by Gemini. Without a key you can still use your own texts, books, web pages and lists of single words.')]],
    sync: ['Sync between your devices (optional)', () => [
      p('You do not need this on a single device. With it, your devices share words, statistics, texts, settings and your last books (EPUB and PDF, with your place in them) through a Google Sheet and a folder in your own Google Drive. It is free. Do this once, best on a computer; it takes about ten minutes.'),
      steps(['Create a ', link('https://sheets.new', 'new Google Sheet'), ', for example “Hebrew Trainer”. Do not use the sheet of an older app.'],
        ['In the sheet, choose ', b('Extensions › Apps Script'), '. Delete the text there and paste the script. ', button('Copy the script', () => copy('Code.gs'), 'small')],
        ['Open ', b('Project Settings'), ' (gear) and tick ', b('Show "appsscript.json" manifest file in editor'), '. Go back to the editor, open appsscript.json and replace its text. ', button('Copy appsscript.json', () => copy('appsscript.json'), 'small'), ' Save.'],
        ['Choose the function ', b('setup'), ' at the top and press ', b('Run'), '. Google asks for permission. The script can only use this one sheet and files that it made itself. If Google says that the app is not verified: it is your own script, so choose Advanced and go on.'],
        ['Choose ', b('Deploy › New deployment'), ', type ', b('Web app'), ', execute as ', b('Me'), ', access ', b('Anyone'), '. Press Deploy and copy the web app address.'],
        ['In the sheet, open the tab ', b('Connect'), ' and paste the address into cell B2.'],
        ['In Google Drive, drag the sheet into the folder ', b('Hebrew Trainer'), ', which the script made for your books. Then everything is in one place. (You may also move this folder anywhere you like.)'],
        ['On every device, open the link in cell B4 and confirm.']),
      h('p', { className: 'hint', id: 'guideMsg', role: 'status' }),
      note('“Anyone” is needed so that the app can reach the script. It only answers to the secret key in your link, so keep the link private.'),
      note(link(REPO + 'README.md', 'More about sync'), ': what is shared, what happens with changes on two devices, updating the script.')]],
    device: ['A new device', () => [steps(
      ['Open ', b('ingoor.github.io/hebrew-trainer'), ' on it and choose the look.'],
      ['To have it like an app, also offline: in Chrome or Edge choose ', b('Install app'), ' or ', b('Add to Home screen'), ' in the menu; on an iPhone or iPad choose ', b('Share › Add to Home Screen'), ' in Safari.'],
      ['With sync: on a connected device choose ', b('Settings › Sync between devices › Copy link for another device'), ', and open that link on the new one. Without sync: ', b('Settings › Data › Save a backup'), ' and restore it on the new device.'],
      ['Enter the Gemini key again, if you use it. It is never synced.', ' ', button('How to get a key', () => open('gemini'), 'small')],
      'For speech, the device needs a Hebrew voice: install Hebrew in its text-to-speech settings.')]],
    old: ['Data from the older apps', () => [steps(
      'Open this app in the browser, and on the device, where you used the Hebrew Reader, the Typing Trainer or the Writing Trainer.',
      ['Choose ', b('Settings › Data › Copy from the older apps'), '.'],
      'With sync, do this on one device only. The others get it from there.'),
    note('The older apps keep their data and work as before.')]]
  };
  function open(chapter = 'start') {
    if (!CHAPTERS[chapter]) chapter = 'start';
    $('guideBody').replaceChildren(...Object.entries(CHAPTERS).map(([k, [title, body]]) => h('details', { className: 'group', id: 'guide-' + k, open: k === chapter }, mk('summary', null, title), body())));
    load();
    if (!$('guideDlg').open) openDialog($('guideDlg'));
    $('guide-' + chapter).scrollIntoView({ block: 'start' });
  }
  function fromLink() { const m = location.hash.match(/^#guide(?:-(\w+))?$/); if (m) { history.replaceState(null, '', location.pathname + location.search); open(m[1]); } }
  window.addEventListener('hashchange', () => { if (App.ready) fromLink(); });
  return { open, fromLink };
})();
