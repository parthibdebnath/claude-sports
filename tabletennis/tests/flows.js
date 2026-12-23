// tabletennis/tests/flows.js: the shared checks (shared/tests/sport.js) plus the serve, a timed drive, a chop and a smash from the keyboard
// Run from tabletennis/: node tests/flows.js OUTDIR. Expect "flows ok"
const path = require('path');
require('../../shared/tests/sport')(path.join(__dirname, '..'), {
  hook: '__table', key: 'tabletennis', up: true, versus: 1,
  calm(M) { M.phase = 'rally'; M.pt = 0; M.fly = () => {}; M.think = P => { P.gx = P.x; P.gy = Math.abs(P.y); }; M.ball.live = false; M.ball.x = 0; M.ball.y = 0.5; M.ball.z = 1.2; for (const P of M.pl) { P.hit = null; P.place(0, P.s * 2.05); } }, win(M) { M.score = [11, 4]; M.lastW = 0; M.gameWon(); },
  async own({ G, K, ok, shot, wait, until, pg }) {
    // the timed parts run without the 3D picture, which a machine without a graphics card draws a few times a second. Pictures are taken in between
    const blind = on => G(on => { Stage.blind = on; }, on), look = async n => { await blind(false); await wait(250); await shot(n); await blind(true); }; await blind(true);
    const serve = () => G(() => { V.UI.setup.mode = 0; V.UI.act_go(); const M = V.Game.m; M.first = 0; M.startPoint(); });
    await serve(); await wait(300); await K.press('Space'); await until(pg, () => V.Game.m.toss && V.Game.m.toss.t > 0.76, null, 3000, 'the toss to come down'); await K.press('Space'); await until(pg, () => V.Game.m.phase === 'rally', null, 1500, 'the serve'); ok(true, 'Space tosses and Space serves');
    // the far player sends a ball. Press when the ring closes
    const feed = (x, t) => G(([x, t]) => { V.UI.act_go(); const M = V.Game.m, b = M.ball; M.startPoint(); M.phase = 'rally'; M.think = P => { P.gx = P.x; P.gy = 1.87; }; M.pl[1].place(0, 1.87); M.pl[0].place(0.2, -1.87); b.x = 0; b.y = 1.6; b.z = 1; M.rally = 3; M.launch(M.pl[1], x, -1, t, 0, false, 0.03); window.L = []; const e = M.emit; M.emit = function (k, o) { if (k === 'hit') L.push([o.kind, o.P.team, o.q]); this.ev.push(Object.assign({ k }, o)); }; }, [x, t]), due = () => until(pg, () => V.Game.m.arrive(V.Game.m.pl[0]).t < V.LEAD + 0.035, null, 4000, 'the ball');
    await feed(0.2, 0.8); await wait(200); await look('05_ring'); await feed(0.2, 0.8); await due(); await K.press('Space'); await wait(180); let L = await G(() => L); ok(L.length && L[0][0] === 'drive' && L[0][1] === 0 && L[0][2] > 0.5, 'a timed press drives the ball ' + JSON.stringify(L));
    await feed(0, 0.8); await due(); await K.press('KeyK'); await wait(250); L = await G(() => L); ok(L.length && L[0][0] === 'chop', 'K chops ' + JSON.stringify(L)); await feed(0.1, 1.15); await due(); await K.press('Space'); await wait(210); L = await G(() => L); ok(L.length && L[0][0] === 'smash', 'a high ball is smashed ' + JSON.stringify(L));
    await feed(0.6, 0.8); await until(pg, () => V.Game.m.phase === 'point', null, 5000, 'the point'); ok(await G(() => V.Game.m.score[1] === 1), 'a ball left alone is a point'); await look('05_point'); await serve(); await look('05_serve'); await blind(false);
  },
});
