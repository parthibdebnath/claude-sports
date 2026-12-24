// shared/tests/people.js: is everybody in the real games moving like a person? Run from the repo root after building: node shared/tests/people.js [GAME…]
// Each game plays itself (the presets of perf.js) for a few seconds while every figure is measured on every frame. Expect "people ok"
//   glides: travelling upright without stepping   slides: how far a standing foot drifts, as a share of the way the body goes
//   uneven: the speed of a moving body jumping up and down between frames, because the game draws whole steps instead of the moment between two
// The screen is a made-up one of 100 Hz, which fits no game's step, so this cannot pass by luck
//   snaps: a joint jumping within the body faster than any swing   frozen: somebody standing without any movement at all
// The rig alone is checked in shared/tests/motion.js. WHY=1 lists what every snap was. Three games at a time, about a minute for all of them
const path = require('path'), { chromium, url, wait } = require('./pw.js'), { PRESETS } = require('./perf.js'), root = path.join(__dirname, '../..');
// skates, skis, stones and rings glide by right, and so does a sumo wrestler: the feet slide over the clay, pushing or pushed
const GAMES = { basketball: {}, football: {}, frisbee: {}, dodgeball: {}, tabletennis: {}, sumo: { glide: 1 }, sevens: {}, tennis: {}, badminton: {}, athletics: {}, volleyball: {}, world: {}, discgolf: {}, bowling: {}, curling: { glide: 1 }, icehockey: { glide: 1 }, skiing: { glide: 1 }, waterslides: { glide: 1 } };
const SPY = () => {
  const old = Art.solve, S = window.__ppl = { figs: new Map(), nan: 0, n: 0, glide: 0, move: 0, snap: 0, worst: 0, slide: 0, way: 0, fast: 0, still: 0, frozen: 0, run: 0, odd: 0, why: {} };
  Art.solve = function (f, dt, rate) {
    old(f, dt, rate); if (!(dt > .004 && dt < .12)) return; S.n++; const J = f.J, s = f.s, p = S.figs.get(f); for (const v of J) if (v !== v) { S.nan++; break; }
    const R = new Float32Array(48); for (let i = 0; i < 16; i++) { R[i * 3] = (J[i * 3] - f.x) / s; R[i * 3 + 1] = (J[i * 3 + 1] - f.y) / s; R[i * 3 + 2] = J[i * 3 + 2] / s - f.z / s; } const now = { R, J: Float32Array.from(J), x: f.x, y: f.y, h: f.h, t: performance.now(), a: p ? p.a : 0, v: p ? Math.hypot(f.x - p.x, f.y - p.y) / s / dt : 0, pv: p ? p.v : 0 }; S.figs.set(f, now); if (!p || now.t - p.t > 250) return;
    const d = Math.hypot(f.x - p.x, f.y - p.y) / s, v = d / dt, up = !f.tilt && !f.roll && f.z < .05; if (v > 16) return; S.fast = Math.max(S.fast, v);
    if (p.v > 1.5 && p.pv > 1.5 || v > 1.5 && p.pv > 1.5) { S.run++; const lo = Math.min(v, p.pv); if ((p.v < lo * .7 && lo - p.v > .8) || p.v > Math.max(v, p.pv) * 1.35 + .8) S.odd++; }
    let j = 0, w = 0; for (let i = 0; i < 16; i++) { const e = Math.hypot(R[i * 3] - p.R[i * 3], R[i * 3 + 1] - p.R[i * 3 + 1], R[i * 3 + 2] - p.R[i * 3 + 2]); if (e > j) { j = e; w = i; } } if (Math.abs(f.h - p.h) < .3) { const q = j / Math.max(dt, 1 / 60); if (q > S.worst) S.worst = q; if (q > (rate >= 20 ? 62 : 27)) { /* a hit, throw or dive may be that fast */ S.snap++; const k = `joint ${w} run ${f.run.toFixed(1)} legs ${f.m.k.toFixed(1)} tilt ${(+f.tilt).toFixed(1)} roll ${(+f.roll).toFixed(1)} rate ${rate}`; S.why[k] = (S.why[k] || 0) + 1; } }
    if (v > 1 && up) { S.move++; if (f.m.k < .3) S.glide++; else if (f.m.k > .9) for (const k of [44, 47]) if (J[k] / s < .05 && p.J[k] / s < .05) { S.slide += Math.hypot(J[k - 2] - p.J[k - 2], J[k - 1] - p.J[k - 1]) / s; S.way += d; } }
    if (v < .05) { S.still++; now.a = j < 1e-5 ? p.a + 1 : 0; if (now.a > 45) S.frozen++; }
  };
};
async function game(b, id) {
  const o = GAMES[id], P = PRESETS[id] || (id === 'tennis' || id === 'badminton' ? { file: path.join(root, 'courts/index.html'), q: '?sport=' + id } : { file: path.join(root, id, 'index.html') }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), err = []; p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { let t = 0; window.requestAnimationFrame = f => setTimeout(() => { t = Math.max(t, performance.now() - 40) + 10; f(t); }, 7); window.cancelAnimationFrame = id => clearTimeout(id); });
  await p.goto((await url(P.file)) + (P.q || '')); await wait(700); const live = await p.evaluate(() => typeof Art !== 'undefined' && !!Art.solve); if (!live) { await p.close(); return { id, bad: ['no shared figures in this page'] }; }
  await p.evaluate(SPY); await p.evaluate(() => { if (typeof Stage !== 'undefined') Stage.blind = true; });   // the 3D picture is slow without a GPU, and only the joints matter here
  if (P.start) await p.evaluate(P.start); await wait(9000); const r = await p.evaluate(() => { const { figs, ...q } = __ppl; q.figs = figs.size; return q; }); await p.close(); const bad = [];
  const un = r.run ? r.odd / r.run : 0; if (un > .02) bad.push('uneven'); const gl = r.move ? r.glide / r.move : 0, sl = r.way ? r.slide / r.way : 0; if (err.length) bad.push('page error: ' + err[0]); if (!r.n) bad.push('nobody was drawn'); if (r.nan) bad.push('a joint is not a number'); if (!o.glide && gl > .12) bad.push('glides'); if (sl > .3) bad.push('feet slide'); if (r.snap > r.n * .002) bad.push('snaps'); if (r.frozen > r.n * .02) bad.push('frozen');
  return { id, bad, why: r.why, line: `${r.figs} people, ${r.n} poses, glides ${(gl * 100).toFixed(0)}%, slides ${(sl * 100).toFixed(0)}%, uneven ${(un * 100).toFixed(0)}%, snaps ${r.snap} (fastest joint ${r.worst.toFixed(0)} m/s), frozen ${r.frozen}, top speed ${r.fast.toFixed(1)}` };
}
(async () => {
  const want = process.argv.slice(2), ids = want.length ? want.filter(i => GAMES[i] || console.log('skip ' + i + ': not in this test')) : Object.keys(GAMES), b = await chromium.launch(); let fail = 0;
  await Promise.all([0, 1, 2].map(async () => { for (let id; (id = ids.shift());) { let r; try { r = await game(b, id); } catch (e) { r = { id, bad: [e.message.split('\n')[0]] }; } if (r.bad.length) fail++; if (process.env.WHY && r.why) console.log(r.id, JSON.stringify(r.why, null, 1)); console.log((r.bad.length ? 'FAIL ' : 'ok   ') + id.padEnd(12) + (r.line || '') + (r.bad.length ? '  <- ' + r.bad.join(', ') : '')); } }));
  await b.close(); console.log(fail ? `people FAILED (${fail})` : 'people ok'); process.exit(fail ? 1 : 0);
})();
