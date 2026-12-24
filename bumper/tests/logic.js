// bumper/tests/logic.js: car handling, boosts, collisions (impulse, stun, spin), falls and knock-off credit, the shrinking edge,
// rounds, draws and matches, determinism, and the CPU levels against each other and against human-like bots
// Run from bumper/: node tests/logic.js [matches per pairing, default 24]. Expect "logic ok". Takes about a minute
const { chromium, url, checker } = require('../../shared/tests/pw');
const N = +process.argv[2] || 24;
(async () => {
  const br = await chromium.launch({ blind: true }), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__bump);

  // ---------- one car on its own
  const h = await pg.evaluate(() => {
    const B = window.__bump, r = {}, dt = B.STEP;
    const M = new B.Match({ humans: 1, level: 1, seed: 5, count: false });
    // the other three far away and parked
    const [c, ...rest] = M.cars; rest.forEach((q, k) => { q.alive = false; q.fallT = 99; });
    c.place(-12, 0, 0);
    const run = (s, f) => { for (let k = Math.round(s / dt); k-- > 0;) { if (f) f(); c.step(dt); } };
    c.in.x = 1; run(1); r.v1 = c.speed; run(3); r.vmax = c.speed; r.x = c.x;
    c.in.x = 0; run(3); r.stopped = c.speed;
    // turning: wanting +y makes the car come round and then drive that way
    c.place(-5, 0, 0); c.in.y = 1; run(0.5); r.turned = Math.abs(B.Car.prototype.constructor && c.a - Math.PI / 2) < 0.05 && c.vy > 1;
    // boost: a press adds speed once, then the cooldown blocks a second press
    c.place(-12, 0, 0); c.in.x = 1; c.in.y = 0; run(4);
    const v0 = c.speed; c.in.b = true; c.step(dt); r.boost = c.speed - v0; c.in.b = false; c.step(dt); c.in.b = true; c.step(dt);
    r.cd = c.cd > 2 && c.boostT > 0.3; r.peak = 0; c.in.b = false; run(0.6, () => { r.peak = Math.max(r.peak, c.speed); });
    run(1.5); r.after = c.speed;
    return r;
  });
  ok(Math.abs(h.vmax - 9) < 0.3 && h.v1 > 6, `a car is quick off the mark (${h.v1.toFixed(1)} m/s after 1 s) and tops out at about 9 m/s (${h.vmax.toFixed(2)})`);
  ok(h.stopped < 0.01, 'let go and it rolls to a stop');
  ok(h.turned, 'the car turns to face the wanted direction and drives that way');
  ok(h.boost > 6 && h.boost < 7, 'a boost adds about 6.5 m/s, got ' + h.boost.toFixed(2));
  ok(h.cd && h.peak > 13 && h.peak <= 15.6, `a second press during the cooldown does nothing, and a boost from top speed peaks near 15.5 m/s (${h.peak.toFixed(2)})`);
  ok(Math.abs(h.after - 9) < 0.5, 'after a boost the car settles back to its top speed');

  // ---------- two cars meeting
  const k = await pg.evaluate(() => {
    const B = window.__bump, r = {};
    const pair = () => { const M = new B.Match({ humans: 0, level: 1, seed: 3, count: false }); M.cars[2].alive = M.cars[3].alive = false; M.cars[2].fallT = M.cars[3].fallT = 99; M.drive = () => {}; return M; };
    const run = (M, s) => { for (let k = Math.round(s / B.STEP); k-- > 0;) { for (const c of M.cars) if (c.alive) c.step(B.STEP); M.collide(); } };
    // head on at equal speed: they bounce apart, symmetric, nobody spins, and no overlap is left
    let M = pair(), A = M.cars[0], C = M.cars[1];
    A.place(-3, 0, 0); C.place(3, 0, Math.PI); A.vx = 8; C.vx = -8;
    run(M, 0.6); r.headOn = [A.vx, C.vx, A.w, C.w];
    r.sep = Math.hypot(A.x - C.x, A.y - C.y);
    // T-bone: A drives nose first into C's side. C takes the bigger shove, slides stunned and spins
    M = pair(); A = M.cars[0]; C = M.cars[1];
    A.place(-3, 0.3, 0); C.place(0, 0, Math.PI / 2); A.vx = 9;
    let stun = 0; for (let k = 0; k < 24; k++) { for (const c of M.cars) if (c.alive) c.step(B.STEP); M.collide(); stun = Math.max(stun, C.stunT); }
    r.tbone = { a: Math.hypot(A.vx, A.vy), c: Math.hypot(C.vx, C.vy), stun, spin: Math.abs(C.w) + Math.abs(C.a - Math.PI / 2), by: C.by === A };
    // a soft touch does not stun or give credit
    M = pair(); A = M.cars[0]; C = M.cars[1];
    A.place(-2, 0, 0); C.place(0, 0, Math.PI / 2); A.vx = 1.2; run(M, 0.5); r.soft = C.stunT === 0 && C.by === null;
    // a pile of cars pushed together never leaves NaN and ends apart
    M = new B.Match({ humans: 0, level: 1, seed: 9, count: false }); M.drive = () => {};
    M.cars.forEach((c, i) => { c.place(0.1 * i, 0.05 * i, i); c.vx = 3 - i; });
    run(M, 1); r.pile = M.cars.every(c => isFinite(c.x + c.y + c.vx + c.vy + c.a + c.w));
    let minD = 9; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) minD = Math.min(minD, Math.hypot(M.cars[i].x - M.cars[j].x, M.cars[i].y - M.cars[j].y));
    r.pileSep = minD;
    r.mass = [B.hitMass(1), B.hitMass(0), B.hitMass(-1)];
    return r;
  });
  ok(k.headOn[0] < -1 && k.headOn[1] > 1 && Math.abs(k.headOn[0] + k.headOn[1]) < 0.05 && Math.abs(k.headOn[2]) < 1e-6, 'head on: both bounce back equally, no spin ' + k.headOn.map(v => v.toFixed(2)));
  ok(k.sep > 2, 'the cars end apart');
  ok(k.tbone.c > k.tbone.a + 2 && k.tbone.stun > 0.2 && k.tbone.spin > 0.3 && k.tbone.by, 'a T-bone shoves the struck car hardest, stuns and spins it, and credits the hitter ' + JSON.stringify(k.tbone));
  ok(k.soft, 'a soft touch neither stuns nor counts');
  ok(k.pile && k.pileSep > 1, 'four cars pushed together separate with no NaN, min distance ' + k.pileSep.toFixed(2));
  ok(k.mass[0] > k.mass[1] && k.mass[1] > k.mass[2], 'nose first is heavier than side on, and tail first lightest');

  // ---------- falls, credit, the edge, rounds and draws
  const f = await pg.evaluate(() => {
    const B = window.__bump, r = {};
    // driving off alone: a fall with no credit
    let M = new B.Match({ humans: 0, level: 1, seed: 4, sfx: true, count: false }); M.drive = () => {};
    const ev = []; const tick = () => { M.tick(); ev.push(...M.ev); M.ev.length = 0; };
    M.cars.forEach((c, i) => c.place(-6 + 4 * i, 0, 0)); M.cars[3].place(14, 0, 0); M.cars[3].in.x = 1;
    for (let k = 0; k < 240; k++) tick();
    const fall = ev.find(e => e.k === 'fall'); r.self = fall && fall.car === M.cars[3] && !fall.by && M.cars[3].falls === 1;
    // a shove off the edge: credit to the shover
    M.cars[0].place(11, 0, 0); M.cars[1].place(8, 0, 0); M.cars[1].vx = 12; M.cars[1].in.x = 1; ev.length = 0;
    for (let k = 0; k < 240 && !ev.some(e => e.k === 'fall'); k++) tick();
    const f2 = ev.find(e => e.k === 'fall'); r.credit = f2 && f2.car === M.cars[0] && f2.by === M.cars[1] && M.cars[1].kos === 1;
    // the last car standing wins the round
    M.cars[1].in.x = 0; M.cars[1].place(0, 0, 0); M.cars[2].place(13, 0, 0); M.cars[2].in.x = 1; ev.length = 0;
    for (let k = 0; k < 240 && M.phase === 'play'; k++) tick();
    r.round = M.phase === 'end' && M.roundWinner === M.cars[1] && M.cars[1].wins === 1;
    for (let k = 0; k < Math.round((B.END_T + 0.1) / B.STEP); k++) tick();
    r.next = M.round === 2 && M.cars.every(c => c.alive && Math.abs(Math.hypot(c.x, c.y) - 9) < 1e-9) && M.R === B.R0;
    // two cars falling on the same step: a draw, no point
    M = new B.Match({ humans: 0, level: 1, seed: 4, sfx: true, count: false }); M.drive = () => {};
    M.cars[0].alive = M.cars[1].alive = false; M.cars[0].fallT = M.cars[1].fallT = 99;
    M.cars[2].place(15.995, 0, 0); M.cars[3].place(-15.995, 0, Math.PI); M.cars[2].vx = 2; M.cars[3].vx = -2;
    M.tick(); r.draw = M.phase === 'end' && M.roundWinner === null && M.cars.every(c => c.wins === 0);
    // the edge: still for SHRINK_T, then moving in faster and faster; a round where nobody moves still ends
    M = new B.Match({ humans: 0, level: 1, seed: 4, count: false }); M.drive = () => {};
    M.advance(B.SHRINK_T - 0.1); r.still = M.R === B.R0;
    M.advance(5); const r1 = M.R; M.advance(5); const r2 = M.R; r.shrink = r1 < B.R0 && (B.R0 - r1) < (r1 - r2) * 1.2 + 0.5 && r2 < r1;
    M.advance(40); r.ends = M.phase !== 'play' || M.round > 1; r.endT = M.t;
    return r;
  });
  ok(f.self, 'a car that drives off alone falls with no credit');
  ok(f.credit, 'a car shoved off counts as the shover\'s knock-off');
  ok(f.round && f.next, 'the last car standing wins the round and the next round resets the ring');
  ok(f.draw, 'the last two falling together is a draw with no point');
  ok(f.still && f.shrink, 'the edge waits, then moves in faster and faster');
  ok(f.ends, 'a round where nobody moves still ends');

  // ---------- full CPU matches: rules, timing, determinism, levels
  const m = await pg.evaluate((N) => {
    const B = window.__bump, r = { bad: 0, rounds: 0, len: 0, maxLen: 0, falls: 0, credited: 0, overNeed: 0 };
    for (const lv of [0, 1, 2, 3]) for (let s = 1; s <= N / 2; s++) {
      const M = new B.Match({ humans: 0, level: lv, need: 3, seed: s * 31 + lv, sfx: true, count: false });
      while (!M.done && M.round < 30) {
        M.tick();
        for (const e of M.ev) { if (e.k === 'fall') { r.falls++; if (e.by) r.credited++; } if (e.k === 'round') { r.rounds++; r.len += M.t; r.maxLen = Math.max(r.maxLen, M.t); } }
        M.ev.length = 0;
        for (const c of M.cars) if (!isFinite(c.x + c.y + c.vx + c.vy + c.a)) r.bad++;
      }
      if (!M.done || M.winner.wins !== 3 || M.cars.some(c => c.wins > 3)) r.overNeed++;
      const st = M.standings(); for (let i = 1; i < 4; i++) if (st[i].wins > st[i - 1].wins) r.overNeed++;
    }
    // the same seed plays the same match
    const play = () => { const M = new B.Match({ humans: 0, level: 1, need: 2, seed: 77, count: false }); while (!M.done) M.tick(); return M.cars.map(c => c.wins + ':' + c.kos).join() + '@' + M.t.toFixed(4); };
    r.same = play() === play();
    // mixed levels in one arena: Easy, Medium, Hard, Medium
    const lvOf = [0, 1, 2, 1], wins = [0, 0, 0, 0], d0 = B.Match.prototype.drive;
    for (let s = 1; s <= N * 2; s++) {
      const M = new B.Match({ humans: 0, level: 1, need: 1, seed: s * 7 + 3, count: false });
      M.drive = function (c) { this.level = lvOf[c.i]; d0.call(this, c); this.level = 1; };
      for (const c of M.cars) c.spd = B.LEVELS[lvOf[c.i]].spd;
      while (!M.done) M.tick(); wins[M.winner.i]++;
    }
    r.mixed = wins;
    // Expert against three Hard cars
    { const w = [0, 0]; for (let s = 1; s <= N * 4; s++) { const M = new B.Match({ humans: 0, level: 2, need: 1, seed: s * 11 + 5, count: false }), me = s & 3; M.drive = function (c) { this.level = c.i === me ? 3 : 2; d0.call(this, c); this.level = 2; }; M.cars[me].champ = true; while (!M.done) M.tick(); w[M.winner.i === me ? 0 : 1]++; } r.expert = w[0] / (w[0] + w[1]); }
    // a human-like bot in seat 0 (the CPU's own logic with a person's reaction, aim and caution, full speed) against three CPUs
    const bots = { casual: { react: 0.45, err: 0.25, edge: 1.6, boost: 0.3, spd: 1, dodge: 0 }, avg: { react: 0.3, err: 0.13, edge: 2.6, boost: 0.5, spd: 1, dodge: 0.2 }, sharp: { react: 0.2, err: 0.08, edge: 3.2, boost: 0.65, spd: 1, dodge: 0.4 } };
    r.bot = {};
    for (const [bn, bot] of Object.entries(bots)) for (const lv of [0, 1, 2, 3]) {
      B.LEVELS.push(bot); const bi = B.LEVELS.length - 1; let rw = 0, rounds = 0;
      for (let s = 1; s <= N; s++) {
        const M = new B.Match({ humans: 0, level: lv, need: 2, seed: s * 13 + lv, sfx: true, count: false });
        M.drive = function (c) { this.level = c.i === 0 ? bi : lv; d0.call(this, c); this.level = lv; };
        M.cars[0].spd = 1;
        while (!M.done) { M.tick(); for (const e of M.ev) if (e.k === 'round') { rounds++; if (e.car === M.cars[0]) rw++; } M.ev.length = 0; }
      }
      B.LEVELS.pop();
      r.bot[bn + ' v ' + B.LEVELS[lv].name] = +(rw / rounds).toFixed(2);
    }
    return r;
  }, N);
  console.log('rounds', m.rounds, 'average', (m.len / m.rounds).toFixed(1), 's, longest', m.maxLen.toFixed(1), 's; mixed wins R L P L', m.mixed.join(' '));
  console.log('bot round-win share (fair share 0.25):', JSON.stringify(m.bot));
  ok(!m.bad, 'no NaN in any CPU match');
  ok(!m.overNeed, 'every match ends at the target and the standings are in order');
  ok(m.maxLen < 58, 'every round ends within a minute, longest ' + m.maxLen.toFixed(1) + ' s');
  ok(m.len / m.rounds > 12 && m.len / m.rounds < 40, 'rounds last 12 to 40 s on average');
  ok(m.credited / m.falls > 0.8, 'most falls are knock-offs, not cars driving off: ' + (m.credited / m.falls).toFixed(2));
  ok(m.same, 'the same seed plays the same match');
  ok(m.mixed[2] > m.mixed[1] && m.mixed[2] > m.mixed[3] && m.mixed[2] > m.mixed[0] && m.mixed[0] <= Math.min(m.mixed[1], m.mixed[3]) + 2, 'in one arena Hard wins most and Easy least ' + m.mixed);
  ok(m.expert > 0.3, 'the champion wins more than its share against three Hard ones: ' + m.expert.toFixed(2));
  const b = m.bot;
  ok(b['sharp v Expert'] <= b['sharp v Hard'] + 0.02 && b['sharp v Expert'] >= 0.08, 'Expert is harder than Hard and can still be beaten ' + b['sharp v Expert']);
  ok(b['casual v Easy'] >= 0.2, 'a casual player holds their own against Easy CPUs');
  ok(b['avg v Easy'] >= 0.3, 'an average player beats Easy CPUs more than their share');
  ok(b['avg v Medium'] >= 0.17 && b['avg v Medium'] <= 0.38, 'Medium is an even fight for an average player');
  ok(b['sharp v Hard'] >= 0.12 && b['sharp v Hard'] <= 0.35, 'Hard is an even fight for a sharp player');
  ok(b['avg v Hard'] < b['avg v Medium'] && b['avg v Medium'] < b['avg v Easy'], 'the levels rank in order for the same player');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('logic FAILED', e.message); process.exit(1); });
