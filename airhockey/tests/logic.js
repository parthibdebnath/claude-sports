// airhockey/tests/logic.js: table geometry, puck and mallet physics, the match rules and the CPU levels
// Run from airhockey/: node tests/logic.js [matches per pairing, default 16]. Expect "logic ok"
// The CPU levels are measured against two human-like bots (the same CPU code with a person's reaction time and speed)
const { chromium, url, checker } = require('../../shared/tests/pw');
const N = +process.argv[2] || 60;   // 16 unseeded matches failed one run in five by luck
(async () => {
  const br = await chromium.launch(), pg = await br.newPage(), errs = [], ok = checker();
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__puck);

  // ---------- geometry helpers
  const geo = await pg.evaluate(() => {
    const { fold, inHalf, HL, HW, MR, CR, PR } = window.__puck, YL = HW - PR;
    const folds = [fold(0), fold(YL * 0.5), fold(YL * 1.5), fold(-YL * 1.5), fold(YL * 4.5)].map(v => +v.toFixed(4));
    // inHalf: random points far outside the table land inside the right half, rounded corners included
    let bad = 0;
    for (let i = 0; i < 4000; i++) {
      const sx = i % 2 ? 1 : -1, x = (Math.random() - 0.5) * 4, y = (Math.random() - 0.5) * 3;
      inHalf(sx, x, y); const cx = CX, cy = CY;
      if (cx * sx < MR - 1e-9 || Math.abs(cx) > HL - MR + 1e-9 || Math.abs(cy) > HW - MR + 1e-9) bad++;
      const ex = HL - CR, ey = HW - CR;
      if (Math.abs(cx) > ex && Math.abs(cy) > ey && Math.hypot(Math.abs(cx) - ex, Math.abs(cy) - ey) > CR - MR + 1e-9) bad++;
    }
    return { folds, YL: +YL.toFixed(4), bad };
  });
  ok(geo.folds[0] === 0 && geo.folds[1] === +(geo.YL * 0.5).toFixed(4) && geo.folds[2] === +(geo.YL * 0.5).toFixed(4) && geo.folds[3] === +(-geo.YL * 0.5).toFixed(4), 'fold reflects off the side rails ' + geo.folds);
  ok(geo.bad === 0, 'inHalf keeps a mallet inside its half and the rounded corners, misses: ' + geo.bad);

  // ---------- physics in a match with no players (both mallets parked at home)
  const phys = await pg.evaluate(() => {
    const { Match, STEP, HL, HW, PR, MR, GW, VMAX, WREST } = window.__puck, r = {};
    const fresh = () => { const M = new Match({ cpu: -1, goals: 7 }); M.phase = 'play'; for (const m of M.m) { m.x = m.tx = m.sx * 0.5; m.y = m.ty = 0.4; } return M; };
    const run = (M, s) => { for (let i = 0; i < s / STEP && M.phase === 'play'; i++) M.step(); };
    // straight into the far goal
    let M = fresh(); M.place(0.5, 0, false); M.p.vx = -4; run(M, 1);
    r.goal = M.phase === 'goal' && M.score[1] === 1 && M.score[0] === 0;
    // into the end rail beside the slot: bounces back with WREST
    M = fresh(); M.place(0.5, GW + 0.1, false); M.p.vx = 4; run(M, 0.3);
    r.endRail = M.phase === 'play' && M.p.vx < 0 && Math.abs(M.p.vx) > 4 * WREST * 0.9 && Math.abs(M.p.vx) < 4;
    // side rail
    M = fresh(); M.place(0.3, 0, false); M.p.vy = 3; run(M, 0.4);
    r.sideRail = M.p.vy < 0 && Math.abs(M.p.y) <= HW - PR + 1e-9;
    // a post: aimed at the corner of the slot it must not pass through the rail
    M = fresh(); M.place(0.6, GW + PR * 0.4, false); M.p.vx = 5; run(M, 0.5);
    r.post = M.phase === 'goal' || M.p.vx < 0;
    // friction: a 2 m/s puck on its own slows by e^(-FRICTION t)
    M = fresh(); M.place(-0.3, 0, false); M.p.vy = 0.3; M.p.vx = 0; run(M, 1);
    r.friction = +(Math.hypot(M.p.vx, M.p.vy) / 0.3).toFixed(3);
    // a mallet driven fast through the puck: the puck leaves with at most VMAX and never sits inside the mallet
    M = fresh(); M.place(-0.3, 0, false); const m = M.m[0]; m.x = m.tx = -0.8; m.y = m.ty = 0; m.cap = 30; m.aim(-0.05, 0);
    let overlap = 0;
    for (let i = 0; i < 240 && M.phase === 'play'; i++) { M.step(); if (M.p.on && Math.hypot(M.p.x - m.x, M.p.y - m.y) < PR + MR - 0.004) overlap++; }
    r.vmax = M.top <= VMAX + 1e-9 && M.top > 3 && overlap === 0;
    // the stuck rule: a dead puck in one half goes to the other half after STUCK_T, and the handover is announced
    M = fresh(); M.place(-0.5, 0.2, false); let hand = null;
    for (let i = 0; i < 6 / STEP; i++) { M.step(); for (const e of M.ev) if (e.k === 'hand') hand = { side: e.side, t: M.t }; M.ev.length = 0; }
    r.hand = hand && hand.side === 1 && M.p.x > 0;
    // a puck stopped dead on the centre line still gets handed over
    M = fresh(); M.place(0, 0.1, false); hand = null;
    for (let i = 0; i < 6 / STEP; i++) { M.step(); for (const e of M.ev) if (e.k === 'hand') hand = e; M.ev.length = 0; }
    r.centre = !!hand;
    return r;
  });
  ok(phys.goal, 'a puck through the far slot scores for the attacker');
  ok(phys.endRail, 'the end rail beside the slot bounces the puck back');
  ok(phys.sideRail, 'the side rail bounces the puck and keeps it on the table');
  ok(phys.post, 'a puck at the post either goes in or comes back out');
  ok(phys.friction > 0.8 && phys.friction < 0.86, 'air friction over one second, got ' + phys.friction);
  ok(phys.vmax, 'a smashed puck is capped at VMAX');
  ok(phys.hand, 'a puck left dead in one half is handed to the other side');
  ok(phys.centre, 'a puck dead on the centre line is handed over too');

  // ---------- rules over full matches: first serve, serve after a goal, the win, nothing escapes the table
  const rules = await pg.evaluate(() => {
    const { Match, STEP, HL, HW, PR, MR } = window.__puck, r = { serve0: 0, serveAfter: 0, wins: 0, oob: 0, nan: 0, inside: 0, slow: 0, n: 0 };
    for (let k = 0; k < 8; k++) {
      const M = new Match({ cpu: k % 3, cpu0: (k + 1) % 3, goals: 5, first: k % 2 });
      if (Math.sign(M.p.x) === (k % 2 ? 1 : -1)) r.serve0++;
      let wasGoal = false, conceded = -1;
      for (let i = 0; i < 600 / STEP && M.phase !== 'over'; i++) {
        M.step(); const p = M.p;
        if (!isFinite(p.x + p.y + p.vx + p.vy)) r.nan++;
        if (p.on && M.phase === 'play' && (Math.abs(p.y) > HW - PR + 1e-6 || Math.abs(p.x) > HL + PR)) r.oob++;
        if (p.on && M.phase === 'play') for (const m of M.m) if (Math.hypot(p.x - m.x, p.y - m.y) < PR + MR - 0.004) r.inside++;
        for (const e of M.ev) if (e.k === 'goal') conceded = 1 - e.side;
        M.ev.length = 0;
        if (wasGoal && M.phase === 'play') { r.n++; if (Math.sign(M.p.x) === (conceded ? 1 : -1)) r.serveAfter++; }
        wasGoal = M.phase === 'goal';
      }
      if (M.phase === 'over' && Math.max(...M.score) === 5 && M.score[M.win] === 5) r.wins++;
      if (M.t > 300) r.slow++;
    }
    return r;
  });
  ok(rules.serve0 === 8, 'the first serve is from the chosen side, ' + rules.serve0 + '/8');
  ok(rules.serveAfter === rules.n && rules.n > 20, `after a goal the side that conceded serves (${rules.serveAfter}/${rules.n})`);
  ok(rules.wins === 8, 'every match ends at the target score, ' + rules.wins + '/8');
  ok(!rules.oob && !rules.nan, `the puck stays on the table and finite (out ${rules.oob}, NaN ${rules.nan})`);
  ok(rules.inside === 0, 'the puck never rests inside a mallet, steps: ' + rules.inside);
  ok(rules.slow <= 1, 'CPU matches to 5 finish inside 5 minutes, slow ones: ' + rules.slow);

  // ---------- the CPU levels against two human-like bots
  const bal = await pg.evaluate((N) => {
    let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;   // the same matches every time
    const { Match, Cpu, STEP, HL, GW, PR, fold } = window.__puck;
    const HUM = { casual: { think: 0.35, speed: 6, err: 0.1, aggr: 0.5 }, avg: { think: 0.22, speed: 9, err: 0.06, aggr: 0.6 } };
    const out = {};
    for (const h in HUM) for (const lv of [0, 1, 2]) {
      const st = { win: 0, own: 0, conceded: 0, t: 0 };
      for (let k = 0; k < N; k++) {
        const M = new Match({ cpu: lv, goals: 7, first: k % 2 }); M.ai0 = new Cpu(HUM[h], M.m[0]); let last = null;
        for (let i = 0; i < 600 / STEP && M.phase !== 'over'; i++) {
          const pre = { x: M.p.x, y: M.p.y, vx: M.p.vx, vy: M.p.vy }; M.step();
          for (const e of M.ev) {
            if (e.k === 'hit') { const sx = e.side ? 1 : -1; let into = false; if (pre.vx * sx > 0.2) { const t = (HL - pre.x * sx) / (pre.vx * sx); into = Math.abs(fold(pre.y + pre.vy * t)) < GW + PR; } last = { side: e.side, into }; }
            if (e.k === 'goal' && e.side === 0) { st.conceded++; if (last && last.side === 1 && !last.into) st.own++; }
          }
          M.ev.length = 0;
        }
        if (M.win === 0) st.win++; st.t += M.t;
      }
      st.t = Math.round(st.t / N); out[h + lv] = st;
    }
    return out;
  }, N);
  const pct = (h, lv) => bal[h + lv].win / N;
  console.log('human-like bot wins out of', N, Object.entries(bal).map(([k, v]) => `${k}:${v.win} (${v.t}s, own ${v.own}/${v.conceded})`).join(' '));
  ok(pct('casual', 0) >= 0.6, 'a casual player beats Easy most of the time: ' + pct('casual', 0));
  ok(pct('avg', 0) >= 0.85, 'an average player beats Easy nearly always: ' + pct('avg', 0));
  ok(pct('avg', 1) >= 0.3 && pct('avg', 1) <= 0.85, 'an average player and Medium are a fair match: ' + pct('avg', 1));
  ok(pct('avg', 2) > 0 && pct('avg', 2) <= 0.4, 'Hard beats an average player most of the time but not always: ' + pct('avg', 2));
  ok(pct('avg', 0) >= pct('avg', 1) && pct('avg', 1) >= pct('avg', 2), 'the levels rank in order');
  ok(bal.avg2.own <= bal.avg2.conceded * 0.6, `Hard does not mostly beat itself (${bal.avg2.own} own of ${bal.avg2.conceded})`);
  ok(Object.values(bal).every(v => v.t < 420), 'matches to 7 last under 7 minutes on average');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(ok.fails.length ? `logic FAILED (${ok.fails.length})` : 'logic ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('logic FAILED', e.message); process.exit(1); });
