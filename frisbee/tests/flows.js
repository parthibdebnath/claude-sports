// frisbee/tests/flows.js: the shared checks (shared/tests/sport.js) plus aiming, a flat throw, a float, a bend, a dive, switching player,
// a player who guards with the stick at rest, and a point. Run from frisbee/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__fris', key: 'frisbee',
  // a team-mate holds the disc and nobody acts by themselves, so the person's player is free to run
  calm(M) { M.phase = 'live'; M.pulling = false; M.pt = 0; M.brain = P => { P.in.x = P.in.y = 0; }; M.pl.forEach(P => { P.vx = P.vy = 0; if (!P.human) P.place(P.team ? 26 : -26, (P.i - 2) * 4); }); const H = [0, 1, 2, 3, 4].map(i => M.T(0, i)).find(P => !P.human), D = M.disc; H.place(-20, 9); M.off = 0; D.air = null; D.rest = false; D.own = H; for (const c of M.ctl) { c.stale = false; c.wait = false; } M.stall = 0; M.hand(); },
  win(M) { M.score = [M.to, 0]; M.phase = 'goal'; M.goalT = 0; M.scorer = M.pl[0]; M.pt = 2.2; },
  async own({ G, K, ok, shot, wait, until, pg }) {
    // the person holds the disc at (0, 0) with team-mates at (9, -6) and (9, 6)
    const calm = () => G(() => { const M = V.Game.m; window.__calm(M); M.pl.forEach(P => P.place(P.team ? 26 : -26, (P.i - 2) * 4)); M.T(0, 1).place(9, -6); M.T(0, 2).place(9, 6); const H = M.T(0, 0), c = M.ctl[0]; H.place(0, 0); M.disc.own = H; M.take(c, H); M.settle(H); H.wait = 0; c.stale = c.wait = false; M.hand(); }); await G(() => V.UI.act_go()); await until(pg, () => V.Game.m.phase === 'live', null, 9000, 'the throw-off'); ok(true, 'a point starts with a throw-off'); await calm();
    await K.down('ArrowRight'); await K.down('ArrowDown'); await wait(120); ok(await G(() => V.Game.m.ctl[0].tgt === V.Game.m.T(0, 2)), 'the arrows point at a team-mate'); await wait(400); ok(await G(() => Math.abs(V.Game.m.T(0, 0).x) < 0.2), 'and do not move the thrower'); await shot('05_aim');
    await K.press('Space'); await wait(100); ok(await G(() => V.Game.m.disc.air && V.Game.m.disc.air.kind === 0 && V.Game.m.ctl[0].cur === V.Game.m.T(0, 2)), 'a tap of Space throws flat and you drive the catcher');
    await until(pg, () => !V.Game.m.disc.air, null, 4000, 'the catch'); ok(await G(() => V.Game.m.disc.own === V.Game.m.T(0, 2)), 'who catches it with the old direction still held');
    await calm(); await K.down('Space'); await wait(450); await K.up('Space'); await wait(250); ok(await G(() => V.Game.m.disc.air && V.Game.m.disc.air.kind === 1), 'holding Space floats it'); await shot('05_float');
    await calm(); await K.press('KeyK'); await wait(100); ok(await G(() => V.Game.m.disc.air && V.Game.m.disc.air.kind === 2), 'K bends it'); await K.press('KeyK'); await wait(60); ok(await G(() => V.Game.m.ctl[0].cur.dive > 0), 'K dives while it is in the air'); await shot('05_dive'); await K.up('ArrowRight'); await K.up('ArrowDown');
    // defence: the other side has it, far from the person's player
    await G(() => { const M = V.Game.m; window.__calm(M); const O = M.T(1, 0); O.place(6, 0); M.disc.own = O; M.off = 1; M.take(M.ctl[0], M.T(0, 0)); M.T(0, 0).place(-2, 0); M.settle(O); M.brain = P => { if (P === O) { P.in.x = P.in.y = 0; } else M.constructor.prototype.brain.call(M, P); }; M.T(0, 4).place(4, 1); M.marks(); }); await wait(60); await K.press('Space'); await wait(80); ok(await G(() => V.Game.m.ctl[0].cur === V.Game.m.T(0, 4)), 'Space switches to the player nearest the disc');
    await G(() => { const M = V.Game.m; M.T(0, 4).place(-6, 6); }); await wait(1800); ok(await G(() => { const M = V.Game.m, P = M.ctl[0].cur, Q = M.mark[P.i]; return Math.hypot(P.x - Q.x, P.y - Q.y) < 4.5; }), 'hands off, your player goes to guard their opponent');
    await calm(); await G(() => { const M = V.Game.m, Q = M.T(0, 1); M.T(0, 0).place(14, 0); Q.place(25, 0); M.T(0, 2).place(-20, 0); M.pl.forEach(P => P.team && P.place(-24, P.i * 2)); M.hand(); }); await K.down('ArrowRight'); await wait(100); await K.press('Space'); await wait(30); await K.up('ArrowRight'); await until(pg, () => V.Game.m.phase === 'goal', null, 4000, 'the point'); await wait(300); await shot('05_point'); ok(await G(() => V.Game.m.score[0] === 1), 'a catch in the end zone scores');
  },
});
