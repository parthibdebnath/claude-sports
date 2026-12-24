// golf/tests/logic.js: scoring, hole data, ball physics invariants, rules (sand, water, cup, pick-up), the CPU planner and CPU levels
// Run from golf/: node tests/logic.js [rounds per level and hole, default 6]. Expect "logic ok". Takes a few minutes: the CPU plans every shot by simulation
const { chromium, url, checker } = require('../../shared/tests/pw');
const N = +process.argv[2] || 6;
(async () => {
  const br = await chromium.launch({ blind: true }), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__golf);

  // ---------- scoring helpers
  const sc = await pg.evaluate(() => {
    const g = window.__golf, card = [3, 4, null, 2, null, null, null, null, null];
    return {
      limit: g.strokeLimit(4), tot: g.cardTotal(card), par: g.cardPar(card), rel: [g.relText(0), g.relText(3), g.relText(-2)],
      res: [g.holeResult(3, 1, false), g.holeResult(4, 2, false), g.holeResult(4, 3, false), g.holeResult(4, 4, false), g.holeResult(4, 5, false), g.holeResult(4, 6, false), g.holeResult(4, 7, false), g.holeResult(4, 10, true), g.holeResult(5, 2, false)],
      n: g.HOLES.length, pars: g.HOLES.map(h => h.par),
    };
  });
  ok(sc.limit === 10, 'stroke limit is par + 6, got ' + sc.limit);
  const parPlayed = sc.pars[0] + sc.pars[1] + sc.pars[3];
  ok(sc.tot === 9 && sc.par === parPlayed, `card total ${sc.tot} (want 9) and par of the holes played ${sc.par} (want ${parPlayed})`);
  ok(sc.rel.join() === 'E,+3,-2', 'relative text ' + sc.rel);
  ok(sc.res.join('|') === 'Hole in one!|Eagle!|Birdie!|Par|Bogey|Double bogey|+3|Picked up|Albatross!', 'result words ' + sc.res.join('|'));
  ok(sc.n === 9 && sc.pars.every(p => p >= 2 && p <= 5), 'nine holes with pars 2 to 5: ' + sc.pars);

  // ---------- hole data: tee and cup on dry ground with room round them, whole-tick mover periods
  const hv = await pg.evaluate(() => {
    const g = window.__golf;
    return g.COURSE.map(h => {
      const bad = [];
      for (const [px, py] of [h.tee, [h.cx, h.cy]]) {
        if (!g.onCourse(h, px, py) || g.inWater(h, px, py)) bad.push('tee or cup not on dry course');
        for (let a = 0; a < 16; a++) { const x = px + Math.cos(a * Math.PI / 8) * 0.35, y = py + Math.sin(a * Math.PI / 8) * 0.35; if (!g.onCourse(h, x, y) || g.inWater(h, x, y)) bad.push('no 0.35 m clearance'); }
      }
      if (!Number.isInteger(h.cycle)) bad.push('cycle not a whole number of steps');
      for (const r of h.rects) if (!Number.isInteger(Math.round(r.per * 240)) || Math.abs(r.per * 240 - Math.round(r.per * 240)) > 1e-9) bad.push('mover period not whole ticks');
      return { name: h.name, bad: [...new Set(bad)] };
    });
  });
  for (const h of hv) ok(!h.bad.length, `hole "${h.name}" data: ${h.bad}`);

  // ---------- physics: random shots from each tee at random moments of the movers' cycle
  const ph = await pg.evaluate(n => {
    const g = window.__golf; let seed = 12345; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    return g.COURSE.map(h => {
      const b = new g.Ball(h), r = { name: h.name, outside: 0, nan: 0, cut: 0, maxT: 0, water: 0, sunk: 0, badRest: 0 };
      for (let k = 0; k < n; k++) {
        b.reset(h.tee[0], h.tee[1], Math.floor(rnd() * 4000));
        g.applyShot(b, { angle: rnd() * 6.2832 - 3.1416, power: 0.05 + rnd() * 0.95 });
        let steps = 0;
        while (b.live) {
          b.step(); steps++;
          if (!isFinite(b.x + b.y + b.vx + b.vy)) { r.nan++; break; }
          if (steps % 8 === 0 && b.state === 0 && !g.onCourse(h, b.x, b.y)) r.outside++;
        }
        if (b.t > g.MAXT) r.cut++;
        r.maxT = Math.max(r.maxT, b.t * g.STEP);
        if (b.state === 2) { r.water++; if (!g.inWater(h, b.x, b.y)) r.badRest++; }
        else if (b.state === 1) { r.sunk++; if (b.x !== h.cx || b.y !== h.cy) r.badRest++; }
        else if (g.inWater(h, b.x, b.y) || !g.onCourse(h, b.x, b.y) || b.vx !== 0 || b.vy !== 0) r.badRest++;
      }
      return r;
    });
  }, 400);
  for (const r of ph) {
    console.log(`${r.name}: longest shot ${r.maxT.toFixed(1)} s, ${r.water} water, ${r.sunk} in the cup of 400`);
    ok(r.nan === 0, `${r.name}: no NaN or Infinity in the physics`);
    ok(r.outside === 0, `${r.name}: the ball never leaves the course (${r.outside} samples outside)`);
    ok(r.cut === 0 && r.maxT < 20, `${r.name}: every shot comes to rest on its own within 20 s (longest ${r.maxT.toFixed(1)} s, ${r.cut} cut off)`);
    ok(r.badRest === 0, `${r.name}: a stopped ball rests on dry course, a water or cup ball is where it should be (${r.badRest} wrong)`);
  }

  // ---------- rules on small test holes: sand grips, water sinks, slopes bend the path, walls bounce, the cup keeps slow balls only
  const rules = await pg.evaluate(() => {
    const g = window.__golf, rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
    const mk = (extra, tee = [1, 2], cup = [39, 3.5]) => g.prepareHole(Object.assign({ name: 't', par: 2, poly: rect(40, 4), tee, cup }, extra), 99);
    const run = (h, ang, pw) => { const b = new g.Ball(h); g.applyShot(b, { angle: ang, power: pw }); while (b.live) b.step(); return b; };
    const grass = run(mk({}), 0, 0.6), sand = run(mk({ sand: [rect(40, 4)] }), 0, 0.6);
    const wet = run(mk({ water: [[[10, 0], [12, 0], [12, 4], [10, 4]]] }), 0, 0.9);
    const slope = run(mk({ slopes: [{ p: rect(40, 4), a: [0, 0.6] }] }), 0, 0.4);
    const rest = run(mk({ slopes: [{ p: rect(40, 4), a: [0, 0.6] }] }, [20, 2]), 0, 0.03);
    // a bank: stays inside the 4 m wide strip
    const hb = mk({}), bb = new g.Ball(hb); g.applyShot(bb, { angle: -0.3, power: 1 }); let minY = 9, maxY = -9;
    while (bb.live) { bb.step(); minY = Math.min(minY, bb.y); maxY = Math.max(maxY, bb.y); }
    // the cup: 0.5 m away and slow drops in, 3 m away and fast skips over
    const hc = mk({}, [5.5, 2], [6, 2]), slow = new g.Ball(hc); g.applyShot(slow, { angle: 0, power: 0.1 }); while (slow.live) slow.step();
    const hf = mk({}, [3, 2], [6, 2]), fast = new g.Ball(hf); g.applyShot(fast, { angle: 0, power: 0.8 }); while (fast.live && fast.x < 6.6) fast.step();
    return {
      grassX: grass.x, sandX: sand.x, wet: { s: wet.state, x: wet.x }, slopeY: slope.y, restT: rest.t, restState: rest.state, minY, maxY, slowState: slow.state,
      fast: { s: fast.state, v: Math.hypot(fast.vx, fast.vy), x: fast.x },
    };
  });
  console.log(`rules: grass stop x ${rules.grassX.toFixed(2)}, sand stop x ${rules.sandX.toFixed(2)}`);
  ok(rules.grassX > 5 && rules.sandX < 1 + (rules.grassX - 1) * 0.5, `sand stops the ball in under half the distance of grass (${rules.sandX.toFixed(2)} v ${rules.grassX.toFixed(2)})`);
  ok(rules.wet.s === 2 && rules.wet.x >= 10 && rules.wet.x <= 12, 'a ball rolling into the pond ends in the water, x ' + rules.wet.x.toFixed(2));
  ok(rules.slopeY > 2.4, 'a side slope bends the ball down the page, y ' + rules.slopeY.toFixed(2));
  ok(rules.restState === 0 && rules.restT < 240 * 3, 'a gentle slope does not keep a slow ball rolling, t ' + rules.restT);
  ok(rules.minY >= 0.17 - 2e-3 && rules.maxY <= 3.83 + 2e-3, `the ball bounces off both walls and stays in the strip, y ${rules.minY.toFixed(3)} to ${rules.maxY.toFixed(3)}`);
  ok(rules.slowState === 1, 'a slow ball rolling over the cup drops in');
  ok(rules.fast.s === 0 && rules.fast.v > 3, `a fast ball skips over the cup, speed ${rules.fast.v.toFixed(2)}`);

  // ---------- turn rules through the real game flow, fast-forwarded: a plan holes out, water costs a stroke and returns the ball, par + 6 picks it up
  const flow = await pg.evaluate(() => {
    const g = window.__golf, G = g.Game; G.fast = true; g.UI.show(null);
    G.start([{ k: 0, i: 0 }]);
    const run = (cond, cap = 5000) => { let n = 0; while (!cond() && n++ < cap) G.update(1 / 60); return n < cap; };
    const o = {};
    o.intro = run(() => G.phase === 'aim');
    const P = G.P; G.shoot(g.planNow(G.h, P.x, P.y, G.ball.tick));
    o.rolling = G.phase === 'roll'; o.holed = run(() => G.hole === 1 && G.phase === 'aim'); o.card0 = P.card[0];
    G.loadHole(5); o.aim6 = run(() => G.phase === 'aim');
    // find a shot from this tee that ends in the water
    const tb = new g.Ball(G.h); let wetShot = null;
    for (let a = -3.1; a < 3.1 && !wetShot; a += 0.05) for (const pw of [0.5, 0.8, 1]) {
      tb.reset(G.h.tee[0], G.h.tee[1], 0); g.applyShot(tb, { angle: a, power: pw }); while (tb.live) tb.step();
      if (tb.state === 2) { wetShot = { angle: a, power: pw }; break; }
    }
    o.found = !!wetShot; if (!wetShot) return o;
    G.shoot(wetShot); o.back = run(() => G.phase === 'aim');
    o.wet = { str: P.str, x: P.x, y: P.y, bx: G.ball.x, by: G.ball.y, tx: G.h.tee[0], ty: G.h.tee[1], state: G.ball.state };
    let guard = 0; while (G.hole === 5 && guard++ < 80) { if (G.phase === 'aim') G.shoot(wetShot); G.update(1 / 60); }
    o.hole = G.hole; o.card5 = P.card[5]; o.limit = g.strokeLimit(g.HOLES[5].par);
    G.idle(); G.fast = false;
    return o;
  });
  ok(flow.intro && flow.rolling, 'the round starts and a shot puts the game in the roll phase');
  ok(flow.holed && flow.card0 === 1, 'the planned shot holes out in one on the first hole, card ' + flow.card0);
  ok(flow.found, 'hole 6 has a shot from the tee that ends in the water');
  ok(flow.aim6 && flow.back, 'after the splash the same player is up again');
  ok(flow.wet.str === 2 && flow.wet.x === flow.wet.tx && flow.wet.y === flow.wet.ty && flow.wet.bx === flow.wet.tx && flow.wet.by === flow.wet.ty && flow.wet.state === 0,
    'water: one stroke plus one penalty, ball back at the last spot: ' + JSON.stringify(flow.wet));
  ok(flow.hole === 6 && flow.card5 === flow.limit, `the ball is picked up at the stroke limit and the card shows ${flow.limit}, got ${flow.card5}`);

  // ---------- the planner: working in slices gives the same plan, and a plan repeats after one cycle of the movers
  const pl = await pg.evaluate(() => {
    const g = window.__golf, h = g.COURSE[6], t = h.tee;
    const a = new g.Planner(h, t[0], t[1], 0); let n = 0; while (!a.run(3) && n++ < 1e6);
    const b = g.planNow(h, t[0], t[1], 0);
    const sim = tick => { const ball = new g.Ball(h); ball.reset(t[0], t[1], tick); g.applyShot(ball, { angle: 0.05, power: 0.85 }); while (ball.live) ball.step(); return [ball.x, ball.y, ball.state]; };
    return { a: a.out, b, cycle: h.cycle, p0: sim(123), p1: sim(123 + h.cycle) };
  });
  ok(pl.a.angle === pl.b.angle && pl.a.power === pl.b.power, 'a sliced plan equals the whole plan');
  ok(pl.cycle === 960 && Math.hypot(pl.p0[0] - pl.p1[0], pl.p0[1] - pl.p1[1]) < 1e-3 && pl.p0[2] === pl.p1[2], 'the windmill hole repeats exactly every 960 steps: ' + JSON.stringify([pl.p0, pl.p1]));

  // ---------- CPU levels: N rounds of every hole per level, played by the real physics. The best level must hole out within the limit every time
  const avgs = [];
  for (let level = 0; level < 4; level++) {
    const r = await pg.evaluate(({ level, n }) => {
      const g = window.__golf, per = g.COURSE.map(() => 0), fails = [];
      for (const h of g.COURSE) for (let s = 0; s < n; s++) {
        const lim = g.strokeLimit(h.par), b = new g.Ball(h); let str = 0, x = h.tee[0], y = h.tee[1], tick = 0, sunk = false;
        while (str < lim) {
          b.reset(x, y, tick); g.applyShot(b, g.cpuShot(level, g.planNow(h, x, y, tick)));
          while (b.live) b.step();
          str++; tick = b.tick;
          if (b.state === 1) { sunk = true; break; }
          if (b.state === 2) { str++; continue; }
          x = b.x; y = b.y;
        }
        per[h.id] += Math.min(str, lim); if (!sunk) fails.push(h.name);
      }
      return { name: g.CPU_LEVELS[level].name, per: per.map(v => v / n), fails };
    }, { level, n: N });
    const total = r.per.reduce((s, v) => s + v, 0); avgs.push(total);
    console.log(`${r.name}: ${total.toFixed(1)} strokes a round (par ${sc.pars.reduce((s, v) => s + v, 0)}), per hole ${r.per.map(v => v.toFixed(1)).join(' ')}, picked up ${r.fails.length} times`);
    if (level >= 2) {
      ok(r.fails.length === 0, `${r.name} holes out within the stroke limit on every hole in ${N} rounds, failures: ${[...new Set(r.fails)]}`);
      r.per.forEach((v, i) => ok(v <= sc.pars[i] + 3, `${r.name} averages ${v.toFixed(1)} on hole ${i + 1} (par ${sc.pars[i]})`));
    }
  }
  ok(avgs[0] > avgs[1] + 0.2 && avgs[1] > avgs[2] + 0.1 && avgs[2] > avgs[3] + 0.1, 'CPU levels rank in order (strokes per round): Easy ' + avgs[0].toFixed(1) + ', Medium ' + avgs[1].toFixed(1) + ', Hard ' + avgs[2].toFixed(1) + ', Expert ' + avgs[3].toFixed(1));

  // ---------- a whole round of four CPU players through the real game flow
  const full = await pg.evaluate(() => {
    const g = window.__golf, G = g.Game; G.fast = true; g.UI.show(null);
    G.start([{ k: 1, i: 0 }, { k: 2, i: 1 }, { k: 3, i: 2 }, { k: 5, i: 3 }]);
    let n = 0; while (G.phase !== 'over' && n++ < 400000) G.update(1 / 60);
    const out = { phase: G.phase, cards: G.players.map(p => p.card.slice()), lims: g.HOLES.map(h => g.strokeLimit(h.par)) };
    G.idle(); G.fast = false; return out;
  });
  ok(full.phase === 'over', 'four CPU players finish the round');
  ok(full.cards.every(c => c.length === 9 && c.every((v, i) => Number.isInteger(v) && v >= 1 && v <= full.lims[i])), 'every card has nine scores from 1 to the stroke limit: ' + JSON.stringify(full.cards));

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('logic FAILED', e.message); process.exit(1); });
