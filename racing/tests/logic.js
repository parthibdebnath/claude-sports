// racing/tests/logic.js: track geometry, lap counting, collisions, the CPU drivers and their levels
// Run from racing/: node tests/logic.js [seeds per level, default 4]. Expect "logic ok"
const { chromium, url, checker } = require('../../shared/tests/pw');
const SEEDS = +process.argv[2] || 4;
(async () => {
  const br = await chromium.launch({ blind: true }), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__race);
  const NT = await pg.evaluate(() => window.__race.TRACKS.length);
  ok(NT === 3, 'three tracks, got ' + NT);

  // ---------- geometry: walls clear of the kerb, corners wider than the wall offset, no two parts of the track touching
  const geo = await pg.evaluate(() => window.__race.TRACKS.map((_, i) => {
    const T = window.__race.getTrack(i); return { name: T.name, half: T.half, kerb: T.kerb, wallD: T.wallD, minR: T.minR, gap: T.gap, L: T.L };
  }));
  for (const g of geo) {
    ok(g.wallD >= g.half + g.kerb + 2.5, `${g.name}: wall ${g.wallD.toFixed(1)} m is clear of the kerb`);
    ok(g.minR >= g.wallD + 4, `${g.name}: tightest corner radius ${g.minR.toFixed(1)} m is wider than the wall offset`);
    ok(g.gap > 2 * g.wallD + 6, `${g.name}: separate parts of the track stay ${g.gap.toFixed(1)} m apart`);
    ok(g.L > 800 && g.L < 1800, `${g.name}: length ${g.L.toFixed(0)} m`);
  }

  // ---------- lap counting on synthetic walks along the track
  const laps = await pg.evaluate(() => {
    const { getTrack, cpAdvance, lapsDone } = window.__race, T = getTrack(0), L = T.L, out = {};
    const walk = (pts, start) => {
      const c = { cpn: 0, sPrev: start == null ? L - 5 : start }, ev = [];
      for (const s of pts) { const e = cpAdvance(c, ((s % L) + L) % L, T); if (e) ev.push(e); }
      return { ev, laps: lapsDone(c, T), cpn: c.cpn };
    };
    // points from a to b in steps of 3 m (negative step walks backwards)
    const fwd = (a, b, step = 3) => Array.from({ length: Math.floor(Math.abs((b - a) / step)) + 1 }, (_, i) => a + i * step);
    // from just before the line: the first crossing is the start, then two more crossings are two laps
    out.two = walk(fwd(L - 5, 3 * L + 10));
    out.cut = walk([...fwd(L - 5, L + 10), ...fwd(L + 20, 0.4 * L + L, 3), 1.6 * L, ...fwd(1.9 * L, 2 * L + 8)]);
    out.rev = walk(fwd(L + 40, L - 60, -3).concat(fwd(L - 60, L - 200, -3)), L + 40);
    out.revFwd = walk([...fwd(L - 5, L - 100, -3), ...fwd(L - 100, L + 10)], L - 5);
    // jitter across the line must count once
    out.jitter = walk([L - 3, L + 3, L - 2, L + 2, L - 1, L + 1, L + 6], L - 6);
    return out;
  });
  const cnt = (ev, k) => ev.filter(e => e === k).length;
  ok(cnt(laps.two.ev, 3) === 1 && cnt(laps.two.ev, 2) === 2 && laps.two.laps === 2, 'two clean laps count two laps ' + JSON.stringify(laps.two));
  ok(cnt(laps.cut.ev, 2) === 0 && laps.cut.laps === 0, 'cutting across the track gives no lap ' + JSON.stringify(laps.cut));
  ok(laps.rev.ev.length === 0, 'reversing through the line gives nothing ' + JSON.stringify(laps.rev));
  ok(cnt(laps.revFwd.ev, 2) === 0 && laps.revFwd.laps === 0, 'reverse then forward gives no lap ' + JSON.stringify(laps.revFwd));
  ok(cnt(laps.jitter.ev, 3) === 1 && laps.jitter.cpn === 1, 'jitter on the start line counts once ' + JSON.stringify(laps.jitter));

  // ---------- car physics sanity
  const phys = await pg.evaluate(() => {
    const { Car, CAR } = window.__race, o = {};
    // a straight stand-in track along +x with the lateral offset equal to y, so no wall or other car interferes
    const T = { half: 7, kerb: 1.1, wallD: 1e9, near(x, y, h, W, q) { q.i = 0; q.s = x; q.d = y; q.tx = 1; q.ty = 0; q.cx = x; q.cy = 0; return q; } };
    const drive = (y, sec, th, br, v0) => {
      const c = new Car('t', '#fff', true); c.x = 0; c.y = y; c.a = 0; c.vx = v0; c.in.th = th; c.in.br = br;
      for (let k = 0; k < sec * 120; k++) c.step(T, 1 / 120);
      return c.speed;
    };
    o.v3 = drive(0, 3, 1, 0, 0); o.vTop = drive(0, 20, 1, 0, 0); o.vmax = CAR.vmax;
    // holding the brake stops the car, then reverses it: time the stop, then check the reverse speed cap
    const c = new Car('t', '#fff', true); c.vx = 60; c.in.br = 1; o.stopT = 99;
    for (let k = 0; k < 4 * 120; k++) { c.step(T, 1 / 120); if (c.speed < 0.6 && o.stopT === 99) o.stopT = k / 120; }
    o.rev = c.speed; o.vrev = CAR.vrev;
    o.road = o.v3; o.grass = drive(T.half + T.kerb + 2, 3, 1, 0, 0);
    return o;
  });
  ok(phys.v3 > 20 && phys.v3 < 50, 'speed after 3 s of throttle is plausible: ' + phys.v3.toFixed(1));
  ok(phys.vTop > 40 && phys.vTop <= phys.vmax + 0.5, 'top speed is bounded: ' + phys.vTop.toFixed(1));
  ok(phys.stopT < 2.2, 'the car stops from 60 m/s under full braking in ' + phys.stopT.toFixed(2) + ' s');
  ok(phys.rev <= phys.vrev + 0.5, 'holding the brake then reverses at most ' + phys.vrev + ' m/s: ' + phys.rev.toFixed(2));
  ok(phys.grass < phys.road * 0.75, `grass is slower than road: ${phys.grass.toFixed(1)} against ${phys.road.toFixed(1)}`);

  // ---------- walls: random driving never leaves the walls, never tunnels, speeds stay finite
  const fuzz = await pg.evaluate(() => {
    const { getTrack, Race, CAR, TRACKS } = window.__race, out = [];
    for (let ti = 0; ti < TRACKS.length; ti++) {
      const T = getTrack(ti), R = new Race(T, { laps: 99, level: 1, human: true, seed: 7 + ti, count: false }), P = R.human;
      let worst = -9, vmax = 0, bad = 0, steer = 0, th = 1, br = 0, seed = 12345 + ti;
      const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      for (let k = 0; k < 40 * 120; k++) {
        if (k % 30 === 0) { steer = rnd() < 0.3 ? (rnd() < 0.5 ? -1 : 1) : (rnd() - 0.5) * 1.2; th = rnd() < 0.8 ? 1 : 0; br = rnd() < 0.1 ? 1 : 0; }
        P.in.st = steer; P.in.th = th; P.in.br = br; P.auto = false; R.tick();
        for (const c of R.cars) {
          if (!isFinite(c.x + c.y + c.vx + c.vy + c.a)) bad++;
          const e = Math.abs(c.d) + CAR.r - T.wallD; if (e > worst) worst = e; if (c.speed > vmax) vmax = c.speed;
        }
      }
      out.push({ name: T.name, worst, vmax, bad, resets: P.resets });
    }
    return out;
  });
  for (const f of fuzz) {
    ok(f.bad === 0, `${f.name}: no NaN positions`);
    ok(f.worst <= 0.35, `${f.name}: random driving stayed inside the walls (worst overshoot ${f.worst.toFixed(2)} m)`);
    ok(f.vmax < 70, `${f.name}: speed stays bounded (${f.vmax.toFixed(1)})`);
  }

  // head-on and right-angle hits at top speed
  const hits = await pg.evaluate(() => {
    const { getTrack, Race, CAR } = window.__race, T = getTrack(0), out = {};
    const R = new Race(T, { laps: 9, level: 1, human: true, seed: 3, count: false }), P = R.human;
    // run into the outer wall at 60 m/s, head on
    for (const c of R.cars) if (c !== P) c.fin = 1;
    const wall = ang => {
      const q = T.at(T.L * 0.1, 0); P.putAt(T, T.L * 0.1, 0); P.refresh(T);
      P.a = q.a + ang; P.vx = Math.cos(P.a) * 60; P.vy = Math.sin(P.a) * 60; let worst = -9;
      for (let k = 0; k < 4 * 120; k++) { P.in.th = 0; P.in.br = 0; P.in.st = 0; R.tick(); const e = Math.abs(P.d) + CAR.r - T.wallD; if (e > worst) worst = e; }
      return worst;
    };
    out.straight = wall(Math.PI / 2); out.angled = wall(0.5); out.back = wall(-Math.PI / 2);
    // two cars head on
    const R2 = new Race(T, { laps: 9, level: 1, human: false, seed: 4, count: false });
    // cars marked human take their own inputs (all zero), so the CPU driver does not steer them away
    const A = R2.cars[0], B = R2.cars[1]; A.human = B.human = true;
    A.putAt(T, 300, 0); B.putAt(T, 340, 0); B.a = A.a + Math.PI;
    A.vx = Math.cos(A.a) * 45; A.vy = Math.sin(A.a) * 45; B.vx = Math.cos(B.a) * 45; B.vy = Math.sin(B.a) * 45;
    let minD = 99; for (let k = 0; k < 2 * 120; k++) { R2.tick(); minD = Math.min(minD, Math.hypot(A.x - B.x, A.y - B.y)); }
    out.head = minD;
    // a six car pile-up on one spot must separate with no overlap left
    const R3 = new Race(T, { laps: 9, level: 1, human: false, seed: 5, count: false });
    R3.cars.forEach((c, i) => { c.human = true; c.putAt(T, 500, 0); c.x += (i % 3) * 0.3; c.y += (i >> 1) * 0.3; });
    for (let k = 0; k < 2.5 * 120; k++) R3.tick();
    let ov = 0; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const a = R3.cars[i], b = R3.cars[j]; if (Math.hypot(a.x - b.x, a.y - b.y) < 1.9) ov++; }
    out.pile = ov; out.pileOk = R3.cars.every(c => isFinite(c.x) && Math.abs(c.d) + CAR.r <= T.wallD + 0.35);
    return out;
  });
  ok(hits.straight <= 0.35, 'a 60 m/s hit on the wall does not tunnel (overshoot ' + hits.straight.toFixed(2) + ')');
  ok(hits.angled <= 0.35, 'an angled hit stays inside the walls (' + hits.angled.toFixed(2) + ')');
  ok(hits.back <= 0.35, 'a hit on the inner wall stays inside (' + hits.back.toFixed(2) + ')');
  ok(hits.head > 3.0,'two cars meeting head on do not pass through each other (closest ' + hits.head.toFixed(2) + ' m)');
  ok(hits.pile === 0 && hits.pileOk, 'a pile of six cars separates and stays inside the walls');

  // ---------- CPU races on every track: everyone finishes, nobody lives on the grass
  const races = await pg.evaluate(() => {
    const { getTrack, Race, TRACKS } = window.__race, out = [];
    for (let ti = 0; ti < TRACKS.length; ti++) {
      const T = getTrack(ti), R = new Race(T, { laps: 3, level: 1, human: false, seed: 11 + ti, count: false }), t0 = performance.now();
      R.advance(600);
      const cs = R.cars;
      out.push({ name: T.name, done: R.done, fin: cs.filter(c => c.fin).length, offMax: Math.max(...cs.map(c => c.offMax)), resets: Math.max(...cs.map(c => c.resets)),
        end: R.t, best: Math.min(...cs.map(c => c.best)), ms: (performance.now() - t0) / (R.t / (1 / 120)) * 1000 });
    }
    return out;
  });
  for (const r of races) {
    ok(r.done && r.fin === 6, `${r.name}: all six CPU cars finish 3 laps (${r.fin} did, race ended at ${r.end.toFixed(0)} s)`);
    ok(r.offMax < 5, `${r.name}: longest time on the grass ${r.offMax.toFixed(1)} s`);
    ok(r.resets <= 3, `${r.name}: most resets by one car ${r.resets}`);
    console.log(`  ${r.name}: race ${r.end.toFixed(0)} s, best lap ${r.best.toFixed(1)} s, ${r.ms.toFixed(1)} us per tick`);
  }

  // ---------- levels rank in order: whole races at one level, mean finish time of the grid
  const lv = await pg.evaluate(seeds => {
    const { getTrack, Race, TRACKS, LEVELS } = window.__race, avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    const same = LEVELS.map(() => []);
    for (let ti = 0; ti < TRACKS.length; ti++) for (let s = 0; s < seeds; s++) for (let l = 0; l < LEVELS.length; l++) {
      const R = new Race(getTrack(ti), { laps: 2, level: l, human: false, seed: 100 + s * 7 + ti, count: false }); R.advance(600);
      same[l].push(avg(R.cars.map(c => c.fin || R.t)));
    }
    return same.map(avg);
  }, SEEDS);
  ok(lv[0] > lv[1] * 1.05 && lv[1] > lv[2] * 1.03 && lv[2] > lv[3] * 1.02, 'race times rank Easy > Medium > Hard > Expert: ' + lv.map(x => x.toFixed(1)).join(' > '));
  console.log('  mean finish times (s):', lv.map(x => x.toFixed(1)).join(' / '));

  // ---------- catch-up is mild: racing against a person changes the CPU times by only a few percent
  // the person's car is driven by the CPU (auto), because an idle car on the grid would block the cars behind it
  const cu = await pg.evaluate(() => {
    const { getTrack, Race } = window.__race, T = getTrack(1), a = new Race(T, { laps: 3, level: 1, human: false, seed: 21, count: false }), b = new Race(T, { laps: 3, level: 1, human: true, seed: 21, count: false });
    b.human.auto = true;
    a.advance(600); b.advance(600);
    const m = R => { const cs = R.cars.filter(c => !c.human); return cs.reduce((x, c) => x + (c.fin || R.t), 0) / cs.length; };
    return { a: m(a), b: m(b) };
  });
  ok(Math.abs(cu.b / cu.a - 1) < 0.06, `catch-up stays under 6%: ${cu.a.toFixed(1)} s against ${cu.b.toFixed(1)} s`);

  // ---------- determinism: the same seed gives the same race
  const det = await pg.evaluate(() => {
    const { getTrack, Race } = window.__race, run = () => { const R = new Race(getTrack(2), { laps: 2, level: 1, human: false, seed: 5, count: false }); R.advance(600); return R.cars.map(c => c.fin.toFixed(3)).join(); };
    return run() === run();
  });
  ok(det, 'the same seed gives the same result');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('logic FAILED', e.message); process.exit(1); });
