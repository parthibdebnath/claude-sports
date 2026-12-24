// discgolf/tests/logic.js: zones and holes, disc flight (distance, curve, fade, wind), the basket's catch rules, hazards, the guide,
// power tables, scoring and the CPU levels over full rounds
// Run from discgolf/: node tests/logic.js [rounds per level, default 6]. Expect "logic ok". Takes about a minute
const { chromium, url, checker } = require('../../shared/tests/pw');
const N = +process.argv[2] || 6;
(async () => {
  const br = await chromium.launch({ blind: true }), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__disc);

  // ---------- zones and hole preparation
  const z = await pg.evaluate(() => {
    const { prepareHole, HOLES, inWater, isOut, onFair } = window.__disc, r = {};
    const sq = mkZone([[0, 0], [10, 0], [10, 10], [0, 10]]);
    r.zone = [inZone(sq, 5, 5), inZone(sq, 11, 5), inZone(sq, -0.1, 5), inZone(sq, 9.9, 9.9)].join();
    const isl = prepareHole(HOLES[7], 7);
    r.island = [inWater(isl, 30, 23), inWater(isl, 50, 23), isOut(isl, -1, 5), isOut(isl, 30, 23)].join();
    const road = prepareHole(HOLES[6], 6); r.road = isOut(road, 40, 3) && !isOut(road, 40, 20);
    r.fair = onFair(prepareHole(HOLES[0], 0), 30, 18) && !onFair(prepareHole(HOLES[0], 0), 30, 4);
    // the scattered forest is the same every time and keeps clear of the tee, the basket and water
    let same = true, clear = true;
    HOLES.forEach((H, i) => {
      const a = prepareHole(H, i), b = prepareHole(H, i);
      if (a.no !== b.no || a.ox.some((v, k) => v !== b.ox[k])) same = false;
      for (let k = (H.trees || []).length; k < a.nTrees; k++) {
        const x = a.ox[k * 5], y = a.ox[k * 5 + 1], rad = a.ox[k * 5 + 2];
        if (Math.hypot(x - a.tee[0], y - a.tee[1]) < 6 + rad - 1e-9 || Math.hypot(x - a.bx, y - a.by) < 3 + rad - 1e-9 || inWater(a, x, y)) clear = false;
      }
    });
    r.same = same; r.clear = clear;
    // a straight line from each tee: nothing grows on the tee pad or the basket
    return r;
  });
  ok(z.zone === 'true,false,false,true', 'point in polygon ' + z.zone);
  ok(z.island === 'true,false,true,false', 'water with a dry island, and the map edge is out ' + z.island);
  ok(z.road && z.fair, 'the road is out of bounds and fairways are found');
  ok(z.same, 'the scattered forest is identical on every load');
  ok(z.clear, 'scattered trees keep clear of tees, baskets and water');

  // ---------- flight on open ground
  const f = await pg.evaluate(() => {
    const { Disc, applyThrow, DRIVE_D, PUTT_D, powerFor, prepareHole, HOLES, previewPath, STEP } = window.__disc, r = {};
    const open = () => ({ id: -1, def: {}, tee: [0, 0], bx: 1e9, by: 1e9, w: 1e9, hgt: 1e9, wx: 0, wy: 0, fair: [], water: [], land: [], ob: [], ox: null, no: 0 });
    const fly = (s, h = open(), x = 0, y = 0) => { const d = new Disc(h); d.reset(x, y); applyThrow(d, s); let n = 0; while (d.live && n++ < 20 * 240) d.step(); return d; };
    let mono = true; for (let i = 1; i < DRIVE_D.length; i++) if (DRIVE_D[i] < DRIVE_D[i - 1] || PUTT_D[i] < PUTT_D[i - 1]) mono = false;
    r.mono = mono; r.maxDrive = DRIVE_D[DRIVE_D.length - 1]; r.maxPutt = PUTT_D[PUTT_D.length - 1];
    // powerFor inverts the drive table
    let inv = 0; for (const dist of [20, 45, 70, 90]) { const d = fly({ angle: 0, power: powerFor(dist, false), curve: 0 }); inv = Math.max(inv, Math.abs(d.x - dist)); }
    r.inv = inv;
    // curve: positive bends right (y grows, since y runs down the page), and a slow curved throw fades back the other way
    const st = fly({ angle: 0, power: 0.8, curve: 0 }), rt = fly({ angle: 0, power: 0.8, curve: 1 }), lt = fly({ angle: 0, power: 0.8, curve: -1 });
    r.curve = [+st.y.toFixed(2), +rt.y.toFixed(2), +lt.y.toFixed(2)];
    const slow = fly({ angle: 0, power: 0.25, curve: 1 }); r.fade = +slow.y.toFixed(2);
    // wind blows the disc downwind
    const wh = open(); wh.wy = 2; const wd = fly({ angle: 0, power: 0.7, curve: 0 }, wh); r.wind = +wd.y.toFixed(2);
    // the guide follows the real flight in the same wind
    const out = new Float64Array(260 * 3), n = previewPath(wh, 0, 0, { angle: 0, power: 0.7, curve: 0 }, out);
    const d2 = new Disc(wh); d2.reset(0, 0); applyThrow(d2, { angle: 0, power: 0.7, curve: 0 }); while (d2.air) d2.step();
    r.guide = Math.hypot(out[(n - 1) * 3] - d2.x, out[(n - 1) * 3 + 1] - d2.y);
    // nothing stays airborne or moving forever
    r.ends = [0, 0.5, 1].every(p => fly({ angle: 1, power: p, curve: p - 0.5 }).live === false);
    return r;
  });
  ok(f.mono, 'drive and putt distance grow with power');
  ok(f.maxDrive > 85 && f.maxDrive < 115, 'a full drive comes to rest about 100 m out, got ' + f.maxDrive.toFixed(1));
  ok(f.maxPutt > 6 && f.maxPutt < 14, 'a full putt reaches the chains from about 8 to 12 m, got ' + f.maxPutt.toFixed(1));
  ok(f.inv < 2.5, 'powerFor lands a drive within 2.5 m of the asked distance, worst ' + f.inv.toFixed(2));
  ok(f.curve[1] > f.curve[0] + 1 && f.curve[2] < f.curve[0] - 1, 'curve bends right and left ' + f.curve);
  ok(f.fade < 0, 'a slow right-curve throw fades left at the end, y ' + f.fade);
  ok(f.wind > 1, 'a crosswind drifts the disc downwind, y ' + f.wind);
  ok(f.guide < 0.5, 'the guide ends where the real disc lands, off by ' + f.guide.toFixed(2) + ' m');
  ok(f.ends, 'every throw comes to rest');

  // ---------- the basket and hazards
  const b = await pg.evaluate(() => {
    const { Disc, applyThrow, powerFor, prepareHole, HOLES, CATCH_R } = window.__disc, r = {};
    const h = prepareHole(HOLES[0], 0);
    const from = (x, y, s) => { const d = new Disc(h); d.reset(x, y); applyThrow(d, s); while (d.live) d.step(); return d; };
    r.putts = [2, 4, 6, 8, 10, 11.5].map(dist => from(h.bx - dist, h.by, { angle: 0, power: powerFor(dist, true), curve: 0 }).state).join('');
    // a putt well wide misses, a putt far too hard sails past
    r.wide = from(h.bx - 6, h.by, { angle: 0.2, power: powerFor(6, true), curve: 0 }).state;
    r.soft = from(h.bx - 7, h.by, { angle: 0, power: 0, curve: 0 }).state;
    // a drive reaching the chains at 12 m/s clanks out; at 8 m/s it stays in. A putt at 14 m/s (full power) stays in
    const at = (v, putt) => { const d = new Disc(h); d.reset(h.bx - 0.5, h.by); applyThrow(d, { angle: 0, power: 0.5, curve: 0 }); d.vx = v; d.vy = 0; d.z = 0.9; d.vz = 0; d.putt = putt; d.cv = 0; while (d.live) d.step(); return d.state; };
    r.fast = at(12, false) === 0 && at(8, false) === 1 && at(14, true) === 1;
    // water costs the throw: into the lake on Island Basket
    const isl = prepareHole(HOLES[7], 7), d = new Disc(isl); d.reset(isl.tee[0], isl.tee[1]); applyThrow(d, { angle: 0, power: 0.35, curve: 0 }); while (d.live) d.step();
    r.water = d.state;
    // a hard throw straight into the forest stops dead early
    const t = new Disc(h); t.reset(h.tee[0], h.tee[1]); applyThrow(t, { angle: -Math.PI / 2, power: 0.9, curve: 0 }); while (t.live) t.step();
    r.tree = t.dead && Math.hypot(t.x - h.tee[0], t.y - h.tee[1]) < 25;
    // the road on Road Stakes is out of bounds
    const rd = prepareHole(HOLES[6], 6), o = new Disc(rd); o.reset(rd.tee[0], rd.tee[1]); applyThrow(o, { angle: -Math.PI / 2 + 0.25, power: 0.5, curve: 0 }); while (o.live) o.step();
    r.ob = o.state;
    return r;
  });
  ok(b.putts === '111111', 'straight putts at the right power drop in from 2 to 11.5 m: ' + b.putts);
  ok(b.wide === 0 && b.soft === 0, 'a wide putt and a putt far too soft miss');
  ok(b.fast, 'a fast drive into the chains spits out, a slower one and any putt stay in');
  ok(b.water === 2, 'a disc in the lake is in the water');
  ok(b.tree, 'a throw into the trees is knocked down early');
  ok(b.ob === 3, 'a disc on the road is out of bounds, state ' + b.ob);

  // ---------- scoring
  const s = await pg.evaluate(() => {
    const { holeResult, strokeLimit, cardTotal, cardPar, relText } = window.__disc;
    return [holeResult(3, 1), holeResult(4, 2), holeResult(3, 2), holeResult(3, 3), holeResult(3, 4), holeResult(3, 5), holeResult(3, 7), strokeLimit(3), cardTotal([3, null, 4]), cardPar([3, null, 4]), relText(0), relText(2), relText(-3)].join('|');
  });
  ok(s === 'Ace!|Eagle!|Birdie!|Par|Bogey|Double bogey|+4|8|7|6|E|+2|-3', 'hole results and totals ' + s);

  // ---------- the CPU over full rounds
  const cpu = await pg.evaluate((N) => {
    const { HOLES, prepareHole, Disc, applyThrow, planNow, cpuThrow, strokeLimit } = window.__disc, out = [];
    let bad = 0;
    for (const lv of [0, 1, 2, 3]) {
      let tot = 0;
      for (let k = 0; k < N; k++) HOLES.forEach((H, i) => {
        const h = prepareHole(H, i), d = new Disc(h); let x = h.tee[0], y = h.tee[1], n = 0;
        while (n < strokeLimit(H.par)) {
          const s = cpuThrow(lv, planNow(h, x, y, lv));
          if (!isFinite(s.angle + s.power + s.curve) || s.power < 0 || s.power > 1) bad++;
          d.reset(x, y); applyThrow(d, s); while (d.live) d.step(); n++;
          if (d.state === 1) break; if (d.state >= 2) { n++; continue; } x = d.x; y = d.y;
        }
        tot += Math.min(n, strokeLimit(H.par));
      });
      out.push(tot / N);
    }
    return { out, bad };
  }, N);
  console.log('CPU average rounds (par 30): Easy', cpu.out[0].toFixed(1), 'Medium', cpu.out[1].toFixed(1), 'Hard', cpu.out[2].toFixed(1), 'Expert', cpu.out[3].toFixed(1));
  ok(!cpu.bad, 'every CPU throw is a valid throw');
  ok(cpu.out[0] > cpu.out[1] && cpu.out[1] > cpu.out[2] && cpu.out[2] > cpu.out[3], 'the levels rank in order');
  ok(cpu.out[2] >= 21 && cpu.out[2] <= 29, 'Hard shoots a little under par');
  ok(cpu.out[1] >= 25 && cpu.out[1] <= 33, 'Medium shoots around par or a little under');
  ok(cpu.out[0] >= 33 && cpu.out[0] <= 46, 'Easy shoots well over par');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('logic FAILED', e.message); process.exit(1); });
