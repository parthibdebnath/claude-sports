// shared/tests/compare.js: is this build faster than an older one? Times both in turn, twice, and keeps the better run of each
// A cloud machine's speed drifts by up to 40% between runs, so two perf.js results taken minutes apart say little. These share the drift.
// Run from the repo root after building, with nothing else running: node shared/tests/compare.js REV GAME ...   (REV: a commit or branch; about 20 s a game)
const { PRESETS } = require('./perf'), { chromium } = require('./pw'), { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [rev, ...games] = process.argv.slice(2), root = path.resolve(__dirname, '../..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compare-')), SECS = 3, wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch();
  const run = async (file, P) => {
    const cx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), pg = await cx.newPage(), cdp = await cx.newCDPSession(pg);
    const M = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    await cdp.send('Performance.enable'); await pg.goto('file://' + file); await pg.waitForFunction(P.ready || 'true'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await pg.evaluate(P.start); await wait(2000); const a = await M();
    const f = (await pg.evaluate(ms => new Promise(done => { const d = []; let l = 0; const t0 = performance.now(), k = t => { if (l) d.push(t - l); l = t; performance.now() - t0 < ms ? requestAnimationFrame(k) : done(d); }; requestAnimationFrame(k); }), SECS * 1000)).sort((x, y) => x - y);
    const z = await M(); await cx.close(); return { p50: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)], js: (z.ScriptDuration - a.ScriptDuration) * 1000 / f.length, task: (z.TaskDuration - a.TaskDuration) * 1000 / f.length };
  };
  const say = r => `${r.p50.toFixed(0)}/${r.p95.toFixed(0)} ms, script ${r.js.toFixed(1)}, total ${r.task.toFixed(1)}`;
  for (const g of games) {
    const P = PRESETS[g], old = path.join(dir, g + '.html'); fs.writeFileSync(old, execFileSync('git', ['show', `${rev}:${path.relative(root, P.file)}`], { cwd: root, maxBuffer: 1e8 }));
    const best = [null, null]; for (let i = 0; i < 2; i++) for (const [k, file] of [old, P.file].entries()) { const r = await run(file, P); if (!best[k] || r.task < best[k].task) best[k] = r; }
    console.log(`${g.padEnd(12)} ${say(best[0])}  ->  ${say(best[1])}  (${(best[0].task / best[1].task).toFixed(2)}x)`);
  }
  await br.close(); fs.rmSync(dir, { recursive: true });
})().catch(e => { console.error(e); process.exit(1); });
