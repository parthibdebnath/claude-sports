// sumo/tests/flows.js: the shared checks (shared/tests/sport.js) plus a shove, a charge, a sidestep, a throw and a push out by keyboard
// Run from sumo/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__sumo', key: 'sumo', versus: 1,
  calm(M) { M.phase = 'live'; M.clock = 0; M.off0 = true; M.pl.forEach((P, i) => { P.reset(); P.place(i ? 1 : -1, i ? 0.6 : -0.6); }); },
  win(M) { M.phase = 'live'; M.off0 = true; M.score = [M.need - 1, 1]; M.pl[1].place(3, 0); },
  async own({ G, K, ok, shot, wait, until, pg }) {
    const at = (a, b) => G(([a, b]) => { const M = V.Game.m; window.__calm(M); M.pl[0].place(a, 0); M.pl[1].place(b, 0); }, [a, b]);
    await G(() => V.UI.act_go()); await wait(350); await shot('05_salt'); await wait(700); await shot('05_ready'); await until(pg, () => V.Game.m.phase === 'live', null, 4000, 'the start'); ok(true, 'the bout starts by itself'); await at(-0.5, 0.5); await K.press('Space'); await wait(90); await shot('05_shove'); await wait(250); ok(await G(() => V.Game.m.pl[1].x > 0.6 && V.Game.m.pl[1].bal < 1), 'Space shoves');
    await at(-1.1, 0.4); await K.down('Space'); await wait(600); await shot('05_load'); await K.up('Space'); await until(pg, () => V.Game.m.pl[1].bal < 0.95, null, 2000, 'the charge'); await wait(40); await shot('05_charge'); ok(true, 'holding Space and letting go charges');
    await at(-0.5, 0.5); await K.down('ArrowDown'); await wait(40); await K.press('KeyK'); await wait(120); ok(await G(() => V.Game.m.pl[0].st === 'step' || V.Game.m.pl[0].y > 0.4), 'K with an arrow sidesteps'); await shot('05_dodge'); await K.up('ArrowDown');
    await at(-0.5, 0.5); await G(() => { V.Game.m.pl[1].bal = 0.15; }); await wait(80); await shot('05_cue'); await K.press('KeyK'); await until(pg, () => V.Game.m.how === 'throw', null, 3000, 'the throw'); await wait(500); await shot('05_throw'); ok(await G(() => V.Game.m.score[0] === 1), 'K up close throws a rival out of balance'); await wait(900); await shot('05_down');
    await until(pg, () => V.Game.m.phase === 'ready', null, 6000, 'the next bout'); await at(1.2, 2.05); await K.press('Space'); await until(pg, () => V.Game.m.phase === 'fell', null, 3000, 'the push out'); await wait(350); await shot('05_out'); ok(await G(() => V.Game.m.how === 'out'), 'a shove at the edge pushes them out');
  },
});
