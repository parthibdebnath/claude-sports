// shared/tests/stall.js: how long each game loads, and the longest freeze from pressing Start to 3 s into play, on a phone slowed 4x
// The frame times of perf.js start after 1.5 s of play, so they never see a frozen kick-off. Three games had one of 1 to 4.7 s in December 2026.
// Run from the repo root after building, with nothing else running: node shared/tests/stall.js [GAME ...]   (about 130 s for all). Expect "stall ok"
const { PRESETS } = require('./perf'), { chromium } = require('./pw');
const LIMIT = 1200, names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PRESETS), wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch(); let bad = 0;
  for (const n of names) {
    const P = PRESETS[n], cx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), pg = await cx.newPage(), cdp = await cx.newCDPSession(pg);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const t = Date.now(); await pg.goto('file://' + P.file + (P.q || '')); await pg.waitForFunction(P.ready || 'true'); const load = Date.now() - t; await wait(600);
    const [at, worst] = await pg.evaluate(start => new Promise(done => {
      let last = performance.now(), best = [0, 0]; const t0 = last; eval(start);
      const f = () => { const t = performance.now(); if (t - last > best[1]) best = [Math.round(last - t0), Math.round(t - last)]; last = t; t - t0 < 3000 ? requestAnimationFrame(f) : done(best); }; f();
    }), P.start);
    const over = worst > LIMIT; bad += over; console.log(`${over ? 'FAIL' : 'ok  '} ${n.padEnd(13)} loads in ${load} ms, longest freeze ${worst} ms (${at} ms after the start)`); await cx.close();
  }
  await br.close(); console.log(bad ? `stall FAILED (${bad})` : 'stall ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
