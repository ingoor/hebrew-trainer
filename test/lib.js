// Shared by the tests. Needs playwright-core (npm install --no-save playwright-core) and an installed Chrome.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), serve = require('./server.js');
exports.run = async (name, fn, args = []) => {
  const s = await serve(0), url = `http://localhost:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args });
  let bad = 0, n = 0;
  const ok = (what, cond, info) => { n++; if (!cond) { bad++; console.log(`  FAIL ${name}: ${what}`, info === undefined ? '' : JSON.stringify(info)); } };
  const page = async (o = {}) => {
    const c = o.context || await b.newContext({ viewport: o.size || { width: 1280, height: 800 }, serviceWorkers: o.sw ? 'allow' : 'block', acceptDownloads: true });
    if (!o.context) await c.addInitScript(() => {
      localStorage.setItem('hebrew-trainer.look', localStorage.getItem('hebrew-trainer.look') || 'paper');
      /* a Hebrew voice that only writes down what it was asked to say */
      window.spoken = []; const v = { lang: 'he-IL', name: 'Test', voiceURI: 'test', localService: true };
      Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [v], speak: u => { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }, cancel() {}, resume() {}, addEventListener() {} } });
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    });
    if (o.net !== 'real') await c.route(/^https:\/\//, r => (o.net ? o.net(r) : r.abort()));
    if (o.init) await c.addInitScript(o.init, o.arg);
    const p = await c.newPage(); p.setDefaultTimeout(12000);
    p.on('pageerror', e => ok('no script errors', false, e.stack));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) ok('no console errors', false, m.text()); });
    await p.goto(url); await p.waitForFunction('typeof App !== "undefined" && App.ready');
    return p;
  };
  try { await fn({ page, ok, url, browser: b }); } catch (e) { ok('runs to the end', false, e.stack); }
  await b.close(); s.close();
  console.log(`${bad ? 'FAILED' : 'ok'}  ${name}: ${n - bad} of ${n} checks`);
  if (bad) process.exitCode = 1;
};
exports.mode = (p, m) => p.click(`#modes [data-mode=${m}]`);
exports.openText = (p, t, from = 0) => p.evaluate(([t, f]) => { App.openText(Texts.add(t), f); }, [t, from]);
