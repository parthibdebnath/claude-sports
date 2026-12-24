// basketball/tests/flows.js: the shared checks (shared/tests/sport.js) plus a timed shot, a pass, a dunk, a jump, a switch and a steal by keyboard
// Run from basketball/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__hoop', key: 'basketball',
  // nobody acts by themselves and a team-mate holds the ball, so the person's player is free to run
  calm(M) { M.phase = 'live'; M.pt = 1; M.tipT = 0; M.clock = 100; M.brain = P => { P.in.x = P.in.y = 0; }; M.pl.forEach((P, i) => P.place(P.team ? 10 : -4, (P.i - 1) * 3)); const H = [2, 1, 0].map(i => M.T(0, i)).find(P => !P.human); M.off = -1; M.ball.own = H; M.ball.fly = null; M.off = 0; M.shot = 15; M.hold(H); },
  win(M) { M.phase = 'live'; M.score = [12, 7]; M.ball.fly = null; M.clock = 0.05; },
  async own({ G, K, ok, shot, wait, until, pg }) {
    const has = (x, y = 0) => G(([x, y]) => { const M = V.Game.m; window.__calm(M); const c = M.ctl[0], P = c.cur; P.place(x, y); M.give(P); P.wait = 0; M.hold(P); M.odds = () => 1; }, [x, y]);
    await G(() => V.UI.act_go()); await until(pg, () => V.Game.m.phase === 'live', null, 4000, 'the tip-off'); ok(true, 'the ball goes up'); await has(5); await K.down('Space'); await wait(330); await shot('05_shot'); await K.up('Space'); await until(pg, () => V.Game.m.phase === 'basket', null, 4000, 'the basket'); await wait(120); await shot('05_basket'); ok(await G(() => V.Game.m.score[0] === 3), 'holding and letting go of Space shoots, three from outside');
    await has(0); await K.down('ArrowDown'); await until(pg, () => V.Game.m.ctl[0].in.y > 0.5 && V.Game.m.ctl[0].tgt && V.Game.m.ctl[0].tgt.y > 1, null, 3000, 'the aim'); const t = await G(() => V.Game.m.ctl[0].tgt.i); await K.press('KeyK'); await K.up('ArrowDown'); await until(pg, t => V.Game.m.ball.own && V.Game.m.ball.own.i === t && V.Game.m.ctl[0].cur.i === t, t, 3000, 'the pass'); ok(true, 'K passes where you point and you drive the catcher');
    await has(7.2); await G(() => V.Game.m.pl.forEach(P => P.team && P.place(-10, P.i))); await K.down('ArrowRight'); await until(pg, () => { const M = V.Game.m; M.rnd = () => 0.5; return M.canDunk(M.ctl[0].cur); }, null, 4000, 'the run at the hoop'); await K.press('Space'); await wait(200); await shot('05_dunk'); await until(pg, () => V.Game.m.stats.dunks[0] > 0, null, 3000, 'the dunk'); ok(true, 'Space on the run dunks'); await K.up('ArrowRight');
    const theirs = x => G(x => { const M = V.Game.m; window.__calm(M); const O = M.T(1, 0); O.place(0, 0); M.give(O); M.ctl[0].cur.place(x, 0); }, x); await theirs(1.2); await K.press('Space'); await wait(120); ok(await G(() => V.Game.m.ctl[0].cur.z > 0.1), 'Space near the ball jumps'); await theirs(1.1); await K.press('KeyK'); await wait(60); ok(await G(() => V.Game.m.ctl[0].cur.scd > 0), 'K reaches for it');
    await theirs(-9); await G(() => { const M = V.Game.m, Q = M.pl.find(P => !P.team && !P.human); Q.place(-2, 0); window.__q = Q; }); await K.press('Space'); await wait(80); ok(await G(() => V.Game.m.ctl[0].cur === window.__q), 'Space from far away switches player');
  },
});
