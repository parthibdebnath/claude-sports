// dodgeball/tests/flows.js: the shared checks (shared/tests/sport.js) plus the rush, a wound-up throw, a dodge, a catch and an out by keyboard
// Run from dodgeball/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__dodge', key: 'dodgeball',
  calm(M) { M.phase = 'live'; M.clock = 0; M.off0 = true; M.pl.forEach(P => { P.reset(); P.place(P.sd * 4, (P.i - 1.5) * 1.9); }); M.balls.forEach((b, i) => { b.own = null; b.live = -1; b.vx = b.vy = b.vz = 0; b.z = 0.17; b.x = i < 2 ? -7.3 : 7.3; b.y = (i & 1 ? 1 : -1) * 3.9; }); },
  win(M) { M.phase = 'live'; M.off0 = true; M.score = [M.need - 1, 0]; M.pl.forEach(P => { if (P.team) { P.out = true; P.st = 'bench'; } }); },
  async own({ G, K, ok, shot, wait, until, pg }) {
    await G(() => V.UI.act_go()); await wait(400); await shot('05_ready'); await until(pg, () => V.Game.m.phase === 'live', null, 4000, 'the start'); await K.down('ArrowRight'); await until(pg, () => V.Game.m.ctl[0].cur.ball || V.Game.m.balls.every(b => b.own), null, 5000, 'the rush'); await K.up('ArrowRight'); ok(true, 'the rush for the balls'); await wait(200); await shot('05_rush');
    await G(() => { const M = V.Game.m; window.__calm(M); M.take(M.ctl[0].cur, M.balls[0]); }); await K.down('Space'); await wait(120); await K.down('ArrowDown'); await wait(450); await shot('05_wind'); ok(await G(() => V.Game.m.ctl[0].tgt.y > 1), 'pointing down picks the rival at the bottom'); await K.up('Space'); await wait(160); await shot('05_throw'); await until(pg, () => V.Game.m.left(1) === 3, null, 3000, 'the hit'); await wait(120); await shot('05_hit'); await K.up('ArrowDown'); ok(true, 'holding and letting go of Space throws and hits');
    const coming = () => G(() => { const M = V.Game.m; window.__calm(M); const P = M.ctl[0].cur, O = M.T(1, 1); P.place(-4, 0); O.place(3, 0); M.take(O, M.balls[2]); M.toss(O, P, 0.4, 0, 0); }); await coming(); await until(pg, () => V.Game.m.balls[2].x < -1.7, null, 3000, 'the ball'); await K.down('ArrowUp'); await K.press('KeyK'); await wait(110); await shot('05_dodge'); await wait(500); await K.up('ArrowUp'); ok(await G(() => V.Game.m.stats.dodges[0] > 0 && V.Game.m.left(0) === 4), 'K dives under a ball');
    await coming(); await until(pg, () => V.Game.m.balls[2].x < -1.2, null, 3000, 'the ball'); await K.press('Space'); await wait(60); await shot('05_reach'); await until(pg, () => V.Game.m.stats.catches[0] === 1, null, 2000, 'the catch'); await wait(100); await shot('05_catch'); ok(await G(() => V.Game.m.left(1) === 3 && !!V.Game.m.ctl[0].cur.ball), 'Space in time catches, and the thrower is out');
    await coming(); const c = await G(() => V.Game.m.ctl[0].cur.i); await until(pg, () => V.Game.m.left(0) === 3, null, 3000, 'being hit'); await wait(150); await shot('05_out'); ok(await G(c => V.Game.m.ctl[0].cur.i !== c, c), 'being hit hands you a team-mate');
  },
});
