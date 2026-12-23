// shared/tests/feel.js: does everything the computer steers move as if it had weight and a mind? Run it first, before looking at a game and before changing one.
// node shared/tests/feel.js [GAME…] from the repo root after building (about 20 s for all). Expect "feel ok". LEVEL=0..3 picks the level (default 1), SECS the time
// Each game plays itself through its own page with nothing drawn, and every mover is sampled 60 times a second:
//   dither: changes its mind and back again (two reversals within 0.35 s), per minute of moving. A person does it a few times, a badly steered CPU dozens
//   kicks: share of moving frames in which the speed changes by over 45% of its own top speed at once, which nothing with mass can do
//   asleep: longest time in seconds that a slow, free ball lay within reach of somebody's side while nobody went for it
// Limits are per kind of mover: a hand (mallet) may be quick, a body or a car may not. Bumps between cars are real kicks and allowed for
const path = require('path'), { chromium, wait } = require('./pw.js'), { PRESETS } = require('./perf.js'), root = path.join(__dirname, '../..');
const LEVEL = +(process.env.LEVEL || 1), SECS = +(process.env.SECS || 90);
const sport = (hook, who, ball, o = {}) => ({ start: `(() => { const V = window.${hook}; V.UI.setup.level = ${LEVEL}; V.UI.act_watch(); })()`, m: `window.${hook}.Game.m`, who, ball, tick: 'tick', dither: 14, kicks: 0.02, ...o });
const GAMES = {
  airhockey: { start: `(() => { const P = window.__puck; P.UI.setup.mode = 0; P.UI.setup.level = ${LEVEL}; P.UI.act_go(); P.Game.M.ai0 = new P.Cpu(P.CPU_LEVELS[${LEVEL}], P.Game.M.m[0]); P.Game.M.cpu0 = ${LEVEL}; })()`, m: 'window.__puck.Game.M', who: 'm', ball: 'p', tick: 'step', dt: 1 / 240, dither: 20, kicks: 0.02, asleep: 1.2, slow: 0.5 },
  icehockey: sport('__ice', 'sk', 'puck'), football: sport('__foot', 'pl', 'ball'), frisbee: sport('__fris', 'pl', 'disc'), basketball: sport('__hoop', 'pl', 'ball'),
  dodgeball: sport('__dodge', 'pl'), tabletennis: sport('__table', 'pl', 'ball', { dither: 25, kicks: 0.05 }), volleyball: sport('__volley', 'p', 'ball'), sumo: sport('__sumo', 'pl', null, { kicks: 0.06, knock: 'hurt' }), carfootball: sport('__carfoot', 'cars', 'ball', { kicks: 0.05 }),
  bumper: { m: 'window.__bump.Game.m', who: 'cars', tick: 'tick', dither: 14, kicks: 0.08 },
  racing: { m: 'window.__race.Game.race', who: 'order', tick: 'tick', dither: 6, kicks: 0.03 },
  sevens: { start: `__game.UI.startMatch({ home: 0, away: 1, ctrls: [], mode: 'exhibition' })`, m: '__game.M', who: 'players', ball: 'ball', tick: 'tick', dither: 14, kicks: 0.02 },
  tennis: { file: 'courts/index.html', q: '?sport=tennis', courts: 1, tick: 'step', dt: 1 / 240, dither: 14, kicks: 0.03 }, badminton: { file: 'courts/index.html', q: '?sport=badminton', courts: 1, tick: 'step', dt: 1 / 240, dither: 14, kicks: 0.03 },
};
const MEASURE = ({ g, secs, level }) => {
  let M = g.courts ? null : eval(g.m); const dt = g.dt || 1 / 120, sub = Math.round(1 / 60 / dt), n = secs * 60, tr = new Map(), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  if (g.courts) { const C = window.__courts; C.Game.demo = null; M = C.Game.makeDemo ? (C.Game.makeDemo(), C.Game.m || C.Game.demo) : C.Game.m; }
  if (!M) return { err: 'no match' }; const who = () => g.courts ? (M.P || M.players || M.pl) : M[g.who]; let asleep = 0, worst = 0, played = 0;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < sub; k++) { M[g.tick](); if (M.ev) M.ev.length = 0; } if (M.phase === 'over' || M.phase === 'end') break; played++;
    const L = who(); if (!L) return { err: 'no movers: ' + Object.keys(M).join(',') }; L.forEach(o => { let a = tr.get(o); if (!a) tr.set(o, a = []); a.push(o.x, o.y); if (g.knock) { (a.hit || (a.hit = [])).push(o[g.knock] > 0); } });
    if (g.ball && g.asleep) { const b = M[g.ball]; if (M.phase === 'play' && Math.hypot(b.vx, b.vy) < g.slow) { const near = L.reduce((q, o) => dist(o, b) < dist(q, b) ? o : q), a = tr.get(near), m = a.length, was = m > 8 ? Math.hypot(a[m - 8] - b.x, a[m - 7] - b.y) : 9; if (dist(near, b) > 0.13 && was - dist(near, b) < 0.01) asleep += 1 / 60; else asleep = 0; if (asleep > worst) worst = asleep; } else asleep = 0; }
  }
  let dither = 0, kicks = 0, move = 0; for (const a of tr.values()) {
    const m = a.length / 2, vx = [], vy = [], sp = []; for (let i = 1; i < m; i++) { let x = (a[i * 2] - a[i * 2 - 2]) * 60, y = (a[i * 2 + 1] - a[i * 2 - 1]) * 60; vx.push(x); vy.push(y); sp.push(Math.hypot(x, y)); }
    const s = [...sp].sort((x, y) => x - y), top = s[s.length * 0.97 | 0] || 0; if (top < 0.05) continue; let last = -99, prev = 0;
    for (let i = 3; i < sp.length; i++) {
      if (a.hit && (a.hit[i + 1] || a.hit[i] || a.hit[i - 3])) { last = -99; continue; }   // knocked about by a blow, not moving by itself
      if (sp[i] > top * 2.5 || sp[i - 1] > top * 2.5 || sp[i - 2] > top * 2.5) continue;   // put somewhere else, not moved
      if (sp[i] > top * 0.12) move++; if (Math.hypot(vx[i] - vx[i - 1], vy[i] - vy[i - 1]) > top * 0.45) kicks++;
      if (sp[i] > top * 0.12 && sp[i - 3] > top * 0.12 && vx[i] * vx[i - 3] + vy[i] * vy[i - 3] < -0.2 * sp[i] * sp[i - 3] && i - prev > 3) { if (i - last < 21) dither++; last = prev = i; }
    }
  }
  return { played: played / 60, movers: tr.size, dither: move ? dither / (move / 3600) : 0, kicks: move ? kicks / move : 0, asleep: worst };
};
(async () => {
  const want = process.argv.slice(2), ids = want.length ? want : Object.keys(GAMES), b = await chromium.launch(), rows = []; let fail = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let id; (id = ids.shift());) {
    const g = GAMES[id], P = PRESETS[id] || {}, p = await b.newPage({ viewport: { width: 480, height: 270 } }), bad = []; let r;
    try { await p.goto('file://' + (P.file || path.join(root, g.file)) + (g.q || '')); await wait(900); const s = g.start || P.start; if (s) await p.evaluate(s); await p.evaluate(() => { if (typeof Loop !== 'undefined' && Loop.next) Loop.next = () => { }; }); r = await p.evaluate(MEASURE, { g, secs: SECS, level: LEVEL }); } catch (e) { r = { err: e.message.split('\n')[0] }; }
    await p.close(); if (r.err) bad.push(r.err); else { if (r.dither > g.dither) bad.push('dithers'); if (r.kicks > g.kicks) bad.push('no weight'); if (g.asleep && r.asleep > g.asleep) bad.push('ignores the ball'); }
    if (bad.length) fail++; console.log((bad.length ? 'FAIL ' : 'ok   ') + id.padEnd(12) + (r.err ? '' : `${r.movers} movers, ${r.played.toFixed(0)} s, dither ${r.dither.toFixed(1)}/min, kicks ${(r.kicks * 100).toFixed(1)}%${g.asleep ? `, asleep ${r.asleep.toFixed(1)} s` : ''}`) + (bad.length ? '  <- ' + bad.join(', ') : ''));
  } })); await b.close(); console.log(fail ? `feel FAILED (${fail})` : 'feel ok'); process.exit(fail ? 1 : 0);
})();
