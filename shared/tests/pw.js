// shared/tests/pw.js: finds Playwright for the resort's test scripts
// Order: a normal require (global install or one in the game folder), then the copy installed in sevens-rush/node_modules
// Locally that copy needs PLAYWRIGHT_BROWSERS_PATH=0 (see CLAUDE.md)
const path = require('path');
function load() {
  const tries = [process.env.PW, 'playwright', path.resolve(__dirname, '../../sevens-rush/node_modules/playwright')].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (e) { } }
  throw new Error('Playwright not found. Install it outside package.json, see CLAUDE.md');
}
const pw = load();
// every page a test opens has been told the rules of every game already, so that a match starts at once, unless FIRST=1 is set or the
// browser is opened with chromium.launch({ first: true }): shared/tests/coach.js looks at the first-play card itself
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];   // the 3D stage without a graphics card
// without a graphics card a full picture takes a tenth of a second, so tests draw a small rough one, unless FULL=1 is set or the address says ?light=on or ?q=
const lite = b => { if (process.env.FULL) return b; const make = b.newContext.bind(b); b.newContext = async q => { const c = await make(q); await c.addInitScript(() => { window.STAGE_LITE = 1; }); return c; }; b.newPage = async q => { const c = await b.newContext(q), p = await c.newPage(), close = p.close.bind(p); p.close = async () => { await close(); await c.close(); }; return p; }; return b; };
// launch({ blind: true }), for tests about rules, links and controls: the stage draws only while a picture is taken, so the game runs at its full
// speed and a wait of 300 ms is 300 ms of play on a busy machine too
const EYES = async (p, on) => p.evaluate(async on => {
  if (typeof Stage === 'undefined') return; if (!on) { Stage.blind = window.STAGE_WAS; return; }
  window.STAGE_WAS = Stage.blind; Stage.blind = false; const n = Stage.frames, t = performance.now(); dispatchEvent(new Event('resize')); while (Stage.frames < n + 2 && performance.now() - t < 700) await new Promise(r => setTimeout(r, 20));
}, on).catch(() => { });
const blind = b => { const make = b.newContext.bind(b); b.newContext = async q => {
  const c = await make(q), page = c.newPage.bind(c); await c.addInitScript(() => { window.STAGE_BLIND = 1; });
  c.newPage = async () => { const p = await page(), shoot = p.screenshot.bind(p); p.screenshot = async o => { await EYES(p, true); try { return await shoot(o); } finally { await EYES(p, false); } }; return p; }; return c;
}; return b; };
const chromium = {
  async launch(o = {}) {
    const { first, blind: dark, ...rest } = o, b0 = await pw.chromium.launch({ ...rest, args: [...GL, ...(rest.args || [])] }), b = dark && !process.env.FULL ? blind(lite(b0)) : lite(b0); if (first || process.env.FIRST) return b;
    const all = JSON.stringify(Object.fromEntries(Object.keys(require('../lessons')).map(k => [k, 1]))), make = b.newContext.bind(b);
    b.newContext = async q => { const c = await make(q); await c.addInitScript(v => { try { const put = () => { if (!localStorage.getItem('resort.coach')) localStorage.setItem('resort.coach', v); }, clear = Storage.prototype.clear; put(); Storage.prototype.clear = function () { clear.call(this); put(); }; } catch (e) { } }, all); return c; };
    b.newPage = async q => { const c = await b.newContext(q), p = await c.newPage(), close = p.close.bind(p); p.close = async () => { await close(); await c.close(); }; return p; };
    return b;
  },
};
// a file:// URL for a built page, or GAME_URL when set (to test a deployed copy)
function url(file, query = '') {
  if (process.env.GAME_URL) return process.env.GAME_URL + query;
  return 'file:///' + path.resolve(file).replace(/\\/g, '/') + query;
}
// tiny assertion helper: every failure is printed, the exit code reports the total
function checker() {
  const fails = [];
  const ok = (cond, msg) => { if (!cond) { fails.push(msg); console.log('FAIL', msg); } return !!cond; };
  ok.fails = fails;
  return ok;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// poll a page until fn() is truthy, or fail after ms
async function until(page, fn, arg, ms = 15000, what = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await page.evaluate(fn, arg)) return true; await wait(50); }
  throw new Error('timed out waiting for ' + what);
}
module.exports = { ...pw, chromium, url, checker, wait, until };
