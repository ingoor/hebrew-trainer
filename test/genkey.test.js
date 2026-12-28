// The Gemini key: saved as soon as it is entered, also when no text can be written; change and remove (Gemini is simulated).
const { run } = require('./lib.js');
run('Gemini key', async ({ page, ok }) => {
  let state = 'busy'; const keys = [];
  const p = await page({ net: r => {
    const q = r.request(), h = { 'access-control-allow-origin': '*' }; if (!q.url().includes('generativelanguage')) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...h, 'access-control-allow-headers': '*' } });
    keys.push(q.headers()['x-goog-api-key']);
    return state === 'busy' ? r.fulfill({ status: 503, headers: h, body: '{}' }) : r.fulfill({ status: 400, headers: h, body: '{"error":{"message":"API key not valid"}}' });
  } });
  const key = () => p.evaluate(() => localStorage.getItem('hebrew-trainer.genkey') || ''), open = () => p.evaluate(() => Gemini.open()), close = () => p.click('#genDlg .close');
  const reload = async () => { await p.reload(); await p.waitForFunction('typeof App !== "undefined" && App.ready'); };
  const remove = async () => { await p.click('#genBody >> text=Remove key'); await p.click('#askDlg >> text="Remove"'); await p.waitForSelector('#genKey'); };
  await open(); await p.click('#genBody >> text=Save key'); ok('nothing entered', /Enter your API key/.test(await p.innerText('#genMsg')) && !(await key()));
  await p.fill('#genKey', 'KEY ONE'); await p.click('#genBody >> text=Save key'); ok('not a key', /does not look like/.test(await p.innerText('#genMsg')) && !(await key()));
  await p.fill('#genKey', ' KEY-1 '); await p.click('#genBody >> text=Save key'); ok('saved without asking Gemini', await key() === 'KEY-1' && !keys.length && /saved/.test(await p.innerText('#genStat')) && !(await p.isVisible('#genKey')));
  await close(); await reload(); await open(); ok('still saved after a reload', await p.isVisible('#genBody >> text=Saved on this device') && !(await p.isVisible('#genKey')));
  await p.click('#genBody >> text=Change key'); await p.click('#genBody >> text=Cancel'); ok('change cancelled', await key() === 'KEY-1' && !(await p.isVisible('#genKey')));
  await p.click('#genBody >> text=Change key'); await p.fill('#genKey', 'KEY-2'); await close(); ok('closed while changing: the old key stays', await key() === 'KEY-1');
  await open(); await p.click('#genBody >> text=Change key'); await p.fill('#genKey', 'KEY-2'); await p.click('#genBody >> text=Save key'); ok('changed', await key() === 'KEY-2');
  await remove(); ok('removed', await key() === '');
  await p.fill('#genKey', 'KEY-3'); await p.click('#genGo'); await p.waitForSelector('#genMsg >> text=busy'); ok('Gemini busy: the key is kept', await key() === 'KEY-3' && keys.includes('KEY-3') && await p.isVisible('#genBody >> text=Saved on this device'));
  await remove(); await p.fill('#genKey', 'KEY-4'); await close(); ok('pasted and closed: kept', await key() === 'KEY-4');
  state = 'bad'; await open(); await p.click('#genGo'); await p.waitForSelector('#genMsg >> text=not accepted'); ok('a saved key that is refused stays, with a field for a new one', await key() === 'KEY-4' && await p.isVisible('#genKey'));
  await p.fill('#genKey', 'KEY-5'); await p.click('#genGo'); await p.waitForFunction(() => !document.getElementById('genGo').disabled); ok('a new key that is refused does not replace it', keys.pop() === 'KEY-5' && await key() === 'KEY-4' && await p.isVisible('#genKey')); await close();
  await p.evaluate(() => { Settings.open(); for (const d of document.querySelectorAll('#setBody details')) d.open = true; }); await p.click('#setBody >> text=Change or remove'); await remove(); await close(); ok('Settings shows the change at once', await p.isVisible('#setBody >> text=Not set up. Enter it'));
  if (process.env.SHOT) { await p.click('#setDlg .close'); await open(); await p.fill('#genKey', 'KEY-6'); await p.click('#genBody >> text=Save key'); await p.setViewportSize({ width: 620, height: 780 }); await p.locator('#genDlg').screenshot({ path: process.env.SHOT }); }
});
