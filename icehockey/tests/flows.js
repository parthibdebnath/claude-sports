// icehockey/tests/flows.js: the shared checks (shared/tests/sport.js) plus a face-off, a pass, a wound-up shot and a check by keyboard
// Run from icehockey/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__ice', key: 'icehockey',
  calm(M) { M.phase = 'play'; M.clock = 50; M.brain = P => { P.in.x = P.in.y = 0; }; M.contest = () => { }; M.sk.forEach((P, i) => { if (!P.gk) P.place(P.team ? 8 : -8, -5 + (i % 4) * 5); }); Object.assign(M.puck, { own: null, to: null, shot: null, x: 0, y: 0, z: 0, vx: 0, vy: 0 }); },
  win(M) { M.phase = 'play'; M.period = 3; M.score = [3, 1]; M.clock = 0.05; },
  async own({ G, K, ok, shot, wait, until, pg }) {
    await G(() => { V.UI.act_go(); const M = V.Game.m; M.sk[4].human = 0; M.faceAt[1] = M.drop + 1; }); await until(pg, () => { const M = V.Game.m; return M.pt >= M.drop; }, null, 4000, 'the drop'); await K.press('Space'); await wait(120); ok(await G(() => V.Game.m.phase === 'play' && V.Game.m.puck.last.team === 0), 'Space at the drop wins the face-off');
    const give = () => G(() => { delete V.Game.m.contest; window.__calm(V.Game.m); const M = V.Game.m; delete M.contest; const P = M.ctl[0].cur; P.place(8, -2); M.sk.filter(q => !q.team && !q.gk && q !== P).forEach((q, i) => q.place(4 + i * 5, 5)); M.sk.filter(q => q.team && !q.gk).forEach((q, i) => q.place(-10, i * 2)); M.gain(P); });
    await give(); const who = await G(() => V.Game.m.ctl[0].cur.i); await K.down('ArrowDown'); await K.press('Space'); await wait(80); await K.up('ArrowDown'); ok(await G(w => V.Game.m.ctl[0].cur.i !== w && V.Game.m.stats.passes[0] > 0, who), 'Space passes and you take over the receiver');
    await give(); await K.down('KeyK'); await wait(420); const c = await G(() => V.Game.m.ctl[0].cur.charge); await shot('05_windup'); await K.up('KeyK'); await wait(60); ok(c > 0.3 && await G(() => V.Game.m.stats.shots[0] > 0), `holding K winds up a shot (${c.toFixed(2)}) and letting go takes it`);
    await G(() => { window.__calm(V.Game.m); const M = V.Game.m, P = M.ctl[0].cur, O = M.sk[4]; delete M.contest; P.place(0, 0); O.place(2, 0); M.gain(O); M.take(M.ctl[0], P); }); await K.down('ArrowRight'); await K.press('KeyK'); await wait(260); await K.up('ArrowRight'); ok(await G(() => V.Game.m.stats.checks[0] > 0 && V.Game.m.sk[4].down > 0), 'K without the puck checks the carrier');
  },
});
