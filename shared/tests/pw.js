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
module.exports = { ...pw, url, checker, wait, until };
