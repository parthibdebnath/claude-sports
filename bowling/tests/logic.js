// bowling/tests/logic.js: scoring, frame tracking, splits, ball and pin physics, and the CPU levels
// Run from bowling/: node tests/logic.js [throws per level, default 300]. Expect "logic ok"
const { chromium, url, checker } = require('../../shared/tests/pw');
const N = +process.argv[2] || 300;
(async () => {
  const br = await chromium.launch({ blind: true }), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__bowl);

  // ---------- scoring: [rolls, final total or the running totals so far]
  const cases = await pg.evaluate(() => {
    const { scoreCard, frameState } = window.__bowl, tot = r => scoreCard(r).frames.map(f => f.total);
    const rep = (a, n) => Array(n).fill(a).flat();
    return {
      perfect: tot(rep([10], 12))[9], spares: tot(rep([5], 21))[9], nines: tot(rep([9, 0], 10))[9], zero: tot(rep([0], 20))[9],
      classic: tot([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1])[9],
      tenthSpare: tot([...rep([0], 18), 7, 3, 10])[9], tenthOpen: tot([...rep([0], 18), 3, 4])[9], tenthXX: tot([...rep([0], 18), 10, 10, 7])[9], tenthX_spare: tot([...rep([0], 18), 10, 3, 7])[9],
      pending: tot([10, 10]), pendingSpare: tot([6, 4]), partial: tot([3, 4, 10, 2]),
      marks: scoreCard([10, 7, 3, 0, 0, ...rep([0], 12), 10, 0, 10]).frames.map(f => f.marks.join('')).join('|'),
      fs: [frameState([]), frameState([10]), frameState([3]), frameState([...rep([0], 18), 10]), frameState([...rep([0], 18), 10, 10]), frameState([...rep([0], 18), 10, 3]), frameState([...rep([0], 18), 3, 7]), frameState([...rep([0], 18), 3, 4]), frameState(rep([10], 12))],
    };
  });
  ok(cases.perfect === 300, 'perfect game 300, got ' + cases.perfect);
  ok(cases.spares === 150, 'all 5-spares 150, got ' + cases.spares);
  ok(cases.nines === 90, 'all 9-0 frames 90, got ' + cases.nines);
  ok(cases.zero === 0, 'all gutters 0, got ' + cases.zero);
  ok(cases.classic === 167, 'classic example 167, got ' + cases.classic);
  ok(cases.tenthSpare === 20 && cases.tenthOpen === 7 && cases.tenthXX === 27 && cases.tenthX_spare === 20, 'tenth frame bonus balls ' + [cases.tenthSpare, cases.tenthOpen, cases.tenthXX, cases.tenthX_spare]);
  ok(cases.pending[0] === null && cases.pendingSpare[0] === null, 'strike and spare totals wait for their bonus balls');
  ok(cases.partial[0] === 7 && cases.partial[1] === null, 'running totals ' + JSON.stringify(cases.partial.slice(0, 3)));
  ok(cases.marks.startsWith('X|7/|--|') && cases.marks.endsWith('|X-/'), 'marks ' + cases.marks);
  const fs = cases.fs.map(s => `${s.frame}.${s.ball}${s.fresh ? 'f' : ''}${s.done ? 'd' : ''}`).join(' ');
  ok(fs === '0.0f 1.0f 0.1 9.1f 9.2f 9.2 9.2f 9.2d 9.3d', 'frame states ' + fs);

  // ---------- splits
  const sp = await pg.evaluate(() => {
    const { isSplit } = window.__bowl, up = list => Array.from({ length: 10 }, (_, i) => list.includes(i + 1));
    return [isSplit(up([7, 10])), isSplit(up([4, 6])), isSplit(up([2, 4, 5, 8])), isSplit(up([1, 7, 10])), isSplit(up([10])), isSplit(up([5, 7]))];
  });
  ok(sp.join() === 'true,true,false,false,false,true', '7-10, 4-6, 5-7 are splits, a connected group or a standing head pin are not: ' + sp);

  // ---------- physics: gutter balls, a straight ball at the head pin, and CPU throws at every level
  const ph = await pg.evaluate(N => {
    const { Lane, cpuThrow, L } = window.__bowl, lane = new Lane(), FULL = Array(10).fill(true);
    const roll = (y0, ang, spin, pw) => {
      lane.rack(FULL); lane.throwBall(y0, ang, spin, pw);
      let steps = 0; while (!lane.settled() && lane.t < 10) { lane.step(); steps++; } lane.events.length = 0;
      const bad = lane.pins.some(p => !isFinite(p.x + p.y + p.tilt + p.vx + p.vy)) || !isFinite(lane.ball.x + lane.ball.y);
      return { down: lane.standing().filter(s => !s).length, t: lane.t, gutter: lane.ball.gutter, bad };
    };
    const gutterL = roll(0.3, -0.06, 0, 0.6), gutterR = roll(-0.3, 0.06, 0, 0.6), head = roll(0, 0, 0, 1);
    const lv = [0, 1, 2, 3].map(l => {
      let strikes = 0, pins = 0, gut = 0, maxT = 0, bad = 0;
      for (let k = 0; k < N; k++) { const s = cpuThrow(FULL, l, -1), r = roll(s.y0, s.ang, s.spin, s.power); pins += r.down; strikes += r.down === 10; gut += r.down === 0 && !!r.gutter; maxT = Math.max(maxT, r.t); bad += r.bad; }
      return { strike: strikes / N, pins: pins / N, gut, maxT, bad };
    });
    // spares: leave single corner pins and check the CPU's plan reaches them
    const spare = [7, 10].map(pin => {
      let made = 0;
      for (let k = 0; k < 40; k++) { const st = FULL.map((_, i) => i === pin - 1); const s = window.__bowl.cpuPlan(st, 2, -1); lane.rack(st); lane.throwBall(s.y0, s.ang, s.spin, s.power); while (!lane.settled() && lane.t < 10) lane.step(); lane.events.length = 0; made += !lane.standing()[pin - 1]; }
      return made / 40;
    });
    return { gutterL, gutterR, head, lv, spare };
  }, N);
  ok(ph.gutterL.down === 0 && ph.gutterL.gutter && ph.gutterR.down === 0 && ph.gutterR.gutter, 'balls aimed off the lane drop into the gutter and miss every pin');
  ok(ph.head.down >= 3 && !ph.head.bad, 'a full-power straight ball through the head pin knocks pins over, got ' + ph.head.down);
  ph.lv.forEach((r, i) => {
    console.log(`level ${i}: strike ${(r.strike * 100).toFixed(0)}%, ${r.pins.toFixed(2)} pins per first ball, ${r.gut} gutters, longest roll ${r.maxT.toFixed(1)} s`);
    ok(!r.bad, `level ${i}: no NaN or Infinity in the physics`);
    ok(r.maxT < 9.5, `level ${i}: every roll settles before the 10 s cut-off`);
    ok(r.pins > 5.5 && r.pins < 9.8, `level ${i}: pins per first ball ${r.pins.toFixed(2)} in a believable range`);
  });
  ok(ph.lv[0].pins < ph.lv[1].pins && ph.lv[1].pins < ph.lv[2].pins, 'CPU levels rank in order by pins per first ball');
  ok(ph.lv[0].strike < ph.lv[2].strike, 'Hard strikes more often than Easy');
  // 300 balls a level leave about 4 points of noise on the strike gap, so the pin gap carries the check
  ok(ph.lv[2].pins - ph.lv[1].pins >= 0.4 && ph.lv[2].strike > ph.lv[1].strike, `Hard is clearly stronger than Medium: ${(ph.lv[2].pins - ph.lv[1].pins).toFixed(2)} more pins (at least 0.4) and more strikes`);
  ok(ph.lv[3].pins > ph.lv[2].pins && ph.lv[3].strike > ph.lv[2].strike, 'Expert is stronger still');
  ok(ph.spare[0] > 0.5 && ph.spare[1] > 0.5, 'Hard CPU converts single corner pins more often than not: 7 pin ' + ph.spare[0] + ', 10 pin ' + ph.spare[1]);

  // ---------- whole games: four CPU bowlers, fast-forwarded through the real game flow
  const games = await pg.evaluate(() => {
    const { Game, UI, scoreCard, frameState } = window.__bowl, out = [];
    for (let g = 0; g < 60; g++) {
      Game.start([{ k: 1, i: 0 }, { k: 2, i: 1 }, { k: 3, i: 2 }, { k: 5, i: 3 }]); Game.fast = true; UI.show(null);
      let n = 0; while (Game.phase !== 'over' && n++ < 300000) Game.update(1 / 60);
      out.push(Game.players.map(p => ({ t: scoreCard(p.rolls).frames[9].total, done: frameState(p.rolls).done, n: p.rolls.length, bad: p.rolls.some(v => v < 0 || v > 10) })));
    }
    Game.players = []; Game.phase = 'idle'; Game.fast = false;
    return out;
  });
  const flat = games.flat();
  ok(flat.every(p => p.done && p.t >= 0 && p.t <= 300 && !p.bad && p.n >= 11 && p.n <= 21), 'every CPU game finishes with 11 to 21 balls and a total from 0 to 300');
  const avg = l => flat.filter((_, i) => i % 4 === l).reduce((s, p) => s + p.t, 0) / games.length;
  console.log('average game: Easy ' + avg(0).toFixed(0) + ', Medium ' + avg(1).toFixed(0) + ', Hard ' + avg(2).toFixed(0) + ', Expert ' + avg(3).toFixed(0));
  ok(avg(0) < avg(2) && avg(2) < avg(3), 'Easy averages less than Hard, and Hard less than Expert');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})();
