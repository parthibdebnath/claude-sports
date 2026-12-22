// volleyball/tests/logic.js: ball flight, the net, touches, serves, spikes, blocks, faults, scoring and sets, determinism,
// CPU matches per level, and the levels against human-like bots playing through the same input a person uses
// Plain Node, no browser. Run from volleyball/: node tests/logic.js [matches per pairing, default 60] [part]. Expect "logic ok"
// part: rules, cpu or people runs only that part, so the three can run side by side. Left out, everything runs (about two minutes)
const fs = require('fs'), path = require('path'), vm = require('vm');
const N = +process.argv[2] || 60, part = process.argv[3] || '', fails = [], on = p => !part || part === p;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const cx = vm.createContext({ Math, console });
vm.runInContext('const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;\n' + fs.readFileSync(path.join(__dirname, '../src/sim.js'), 'utf8'), cx);
const V = vm.runInContext('({ Match, Player, STEP, G, NET_H, COURT, BALL_R, LEVELS, LENGTHS, tDown, lob, drive, heightAtNet, SPIKE_Y, JV, READY_T, POINT_T, SPEED, DIVE })', cx);
const { STEP } = V;
// a match in the middle of a rally, with the ball put where a test wants it and nobody else near it
const rally = (o = {}) => { const M = new V.Match({ humans: [], level: 1, seed: 7, ...o }); M.phase = 'rally'; M.pt = 0; M.ball.live = true; M.lastTeam = -1; M.touches = 0; M.brain = () => { }; M.p.forEach((q, i) => { q.place((q.team ? 1 : -1) * (i & 1 ? 10 : 9.4)); q.anim = 'idle'; }); return M; };
const put = (M, x, y, vx, vy) => Object.assign(M.ball, { x, y, ox: x, oy: y, vx, vy, live: true, hard: false });
const until = (M, f, s = 8) => { for (let i = s / STEP; i-- > 0;) { M.tick(); if (f()) return true; } return false; };

if (on('rules')) {
// ---------- flight: a lob and a drive land where they are aimed, and the predictions match the stepped ball
{
  let worst = 0, apexErr = 0;
  for (const [x, y, tx, ap] of [[-8, 2.7, 5, 6], [-1, 1, -3, 4.5], [6, 0.8, -4, 5], [2, 2, 1.2, 4]]) {
    const M = rally(), o = {}; M.p.forEach(q => q.place(q.team ? 10.5 : -10.5)); V.lob(x, y, tx, V.BALL_R, ap, o); put(M, x, y, o.vx, o.vy);
    let top = 0; M.land = function () { this.ball.live = false; }; until(M, () => { top = Math.max(top, M.ball.y); return !M.ball.live; }); worst = Math.max(worst, Math.abs(M.ball.x - tx)); apexErr = Math.max(apexErr, Math.abs(top - ap));
  }
  ok(worst < 0.1 && apexErr < 0.05, `a lob lands where it is aimed (${worst.toFixed(3)} m off) at the height asked for (${apexErr.toFixed(3)} m off)`);
  const o = {}; V.drive(-1, 3.05, 5, V.BALL_R, 17, o); const t = V.tDown({ y: 3.05, vy: o.vy }, V.BALL_R); ok(Math.abs(-1 + o.vx * t - 5) < 0.02, 'a hard hit lands where it is aimed');
  ok(V.tDown({ y: 1, vy: 0 }, 2) === Infinity, 'a ball below a height never comes down to it');
}
// ---------- the net and the lines
{
  let M = rally(); put(M, -1, 1.5, 9, 0); until(M, () => M.phase === 'point'); ok(M.ball.x < 0 && M.lastWin === 1, 'a ball under the tape drops back on its own side');
  M = rally(); put(M, -1, 3.2, 6, 0.5); until(M, () => M.phase === 'point'); ok(M.ball.x > 0 && M.lastWin === 0, 'a ball over the tape goes through and wins the point where it lands');
  let through = 0; for (let v = 4; v <= 28; v += 1) for (let y = 0.4; y < 2.2; y += 0.2) { M = rally(); put(M, -0.5, y, v, 0); for (let i = 0; i < 30; i++) M.ballStep(); if (M.ball.x > 0.15) through++; } ok(!through, 'no ball goes through the net at any speed');
  for (const [x, team, win, why] of [[7.9, 0, 0, 'in'], [8.6, 0, 1, 'out'], [-7.9, 1, 1, 'in'], [-8.6, 1, 0, 'out'], [-8.6, 0, 1, 'out']]) { M = rally(); M.lastTeam = team; M.lastKind = 'free'; put(M, x, 0.3, 0, 0); until(M, () => M.phase === 'point'); ok(M.lastWin === win && M.lastWhy === why, `landing at ${x} off team ${team}: point to ${M.lastWin} (${M.lastWhy})`); }
  M = rally(); M.lastTeam = 0; M.lastKind = 'spike'; put(M, 4, 0.3, 0, 0); until(M, () => M.phase === 'point'); ok(M.lastWhy === 'kill' && M.stats.kills === 1, 'a spike that lands in is a kill');
  M = rally(); M.lastTeam = 0; M.lastKind = 'serve'; put(M, 4, 0.3, 0, 0); until(M, () => M.phase === 'point'); ok(M.lastWhy === 'ace' && M.stats.aces === 1, 'a serve that lands in is an ace');
}
// ---------- touches: pass, set, over. No double touch, and a fourth is one point, once
{
  const M = rally(), a = M.p[0], b = M.p[1]; a.place(-5); put(M, -5, 1.6, 0, -1); a.ready = 1; until(M, () => M.touches === 1, 1);
  ok(M.lastKind === 'pass' && M.ball.vy > 0, 'the first touch is a pass'); a.ready = 1; put(M, -5, 1.4, 0, -1); for (let i = 0; i < 10; i++) M.tick(); ok(M.touches === 1, 'nobody touches twice in a row');
  b.place(-2); put(M, -2, 2, 0, -1); b.ready = 1; until(M, () => M.touches === 2, 1); ok(M.lastKind === 'set', 'the second is a set');
  a.place(-5); put(M, -5, 1.6, 0, -1); a.ready = 1; until(M, () => M.touches === 3, 1); ok(M.lastKind === 'free' && V.heightAtNet(M.ball.x, M.ball.y, M.ball.vx, M.ball.vy) > V.NET_H, 'the third goes over the net');
  b.place(-5); put(M, -5, 1.6, 0, -1); b.ready = 1; const s0 = M.score[0] + M.score[1]; until(M, () => M.phase === 'point', 1); ok(M.lastWhy === 'four' && M.lastWin === 1, 'a fourth touch loses the point');
  until(M, () => M.phase === 'serve', 4); ok(M.score[0] + M.score[1] === s0 + 1, `a four-hit fault scores exactly one point (${M.score[0] + M.score[1] - s0})`);
}
// ---------- a person: serve by holding, spike by one press under a set, block, dive, assist
{
  const land = (power, aim) => { let sum = 0, out = 0, sp = 0; for (let k = 0; k < 60; k++) { const M = new V.Match({ humans: [[0, -1]], level: 1, seed: 100 + k }); M.serveTeam = 0; M.newPoint(); const I = M.ctl[0].in; M.brain = () => { }; M.p.forEach(q => { if (q.team) q.place(10.5); }); I.ap = I.a = true; M.tick(); I.ap = false; for (let i = 0; i < Math.round(power * 0.9 / STEP); i++) M.tick(); I.a = false; I.ar = true; I.mx = aim; M.tick(); I.ar = false; sp += Math.abs(M.ball.vx); M.assist = false; until(M, () => M.phase === 'point'); const x = M.ball.x; sum += x; if (M.lastWin === 1) out++; } return { x: sum / 60, out: out / 60, v: sp / 60 }; };
  const soft = land(0.1, 0), full = land(1, 0), deep = land(0.4, 1), short = land(0.4, -1);
  ok(soft.out === 0 && full.out > 0.02 && full.out < 0.3, `a soft serve is safe and a full one misses now and then (${(full.out * 100).toFixed(0)}%)`);
  ok(full.v > soft.v * 1.2, `full power is faster (${soft.v.toFixed(1)} to ${full.v.toFixed(1)} m/s across)`); ok(deep.x > short.x + 3, `the stick aims a serve deep or short (${deep.x.toFixed(1)}, ${short.x.toFixed(1)})`);
  // a set comes down near the net: one press at any moment of the last second makes a spike
  let hit = 0, n = 0; for (let w = 0; w < 1; w += 0.1) for (let k = 0; k < 5; k++) { const M = rally({ humans: [[0, 0]], assist: false, seed: 40 + k }), P = M.p[0], o = {}; P.place(-1.3); M.lastTeam = 0; M.touches = 2; M.lastP = M.p[1]; V.lob(-3, 1.5, -1, 2.9, 4.4, o); put(M, -3, 1.5, o.vx, o.vy); const tb = V.tDown(M.ball, V.SPIKE_Y), wait = tb - 0.1 - w; if (wait < 0) continue; for (let i = 0; i < wait / STEP; i++) M.tick(); P.in.ap = true; M.tick(); P.in.ap = false; n++; if (until(M, () => M.lastKind === 'spike', 2)) hit++; }
  ok(hit / n > 0.7, `one press under a set makes a spike (${hit} of ${n})`);
  const dive = r => { const M = rally({ humans: [[0, 0]], assist: false }), P = M.p[0]; P.place(-5); put(M, -5 + r, 1.2, 0, -1); P.in.ap = true; M.tick(); P.in.ap = false; until(M, () => M.touches === 1 || M.phase === 'point', 1); return M.touches === 1 && P.anim === 'dive'; };
  ok(dive(1.5) && !dive(2.2), 'a press dives for a low ball 1.5 m away and not for one 2.2 m away');
  const lazy = assist => { const M = rally({ humans: [[0, 0]], assist }); M.p[0].place(-5); put(M, -5, 2, 0, 0); until(M, () => M.touches === 1 || M.phase === 'point', 2); return M.touches === 1; }; ok(lazy(true) && !lazy(false), 'assist plays a ball you did not press for, and only when it is on');
  let blocks = 0; for (let k = 0; k < 200; k++) { const M = rally({ humans: [[0, 0]], seed: k + 1 }), P = M.p[0]; P.place(-0.6); M.lastTeam = 1; M.lastP = M.p[2]; M.lastKind = 'spike'; P.in.b = true; M.tick(); P.in.b = false; for (let i = 0; i < 0.3 / STEP; i++) M.tick(); const o = {}; V.drive(1, 3.0, -4, 0.13, 16, o); put(M, 1, 3.0, o.vx, o.vy); until(M, () => M.stats.blocks || M.phase === 'point', 1); blocks += M.stats.blocks; } ok(blocks > 50 && blocks < 170, `a timed jump at the net often blocks a spike (${blocks} of 200)`);
}
// ---------- scoring: two clear points, side-out, turns to serve, sets
{
  const M = new V.Match({ humans: [], level: 1, len: 0, seed: 3 }); M.serveTeam = 0; M.server = [0, 0]; M.newPoint(); const win = t => { M.phase = 'rally'; M.point(t, 'in'); if (!M.done && M.phase !== 'setend') M.newPoint(); };
  const s1 = M.sv; win(0); ok(M.sv === s1, 'the team that wins its serve keeps the server'); win(1); ok(M.serveTeam === 1, 'winning the rally wins the serve'); win(0); ok(M.sv !== s1 && M.serveTeam === 0, 'the partner serves next time');
  M.score = [10, 10]; win(0); ok(!M.done && M.pointFor(0) === 'Match point', '11-10 is not enough, and is match point'); win(1); win(1); win(1); ok(M.done && M.winner === 1, 'two clear points win the set');
  const B = new V.Match({ humans: [], level: 1, len: 3, seed: 3 }); B.score = [14, 3]; B.phase = 'rally'; B.point(0, 'in'); ok(B.phase === 'setend' && B.sets[0] === 1 && B.score[0] === 0 && B.lastSet[0] === 15, 'best of three: a set, then a fresh score'); B.score = [14, 3]; B.phase = 'rally'; B.point(0, 'in'); ok(B.done && B.winner === 0, 'two sets win the match');
}
}
// ---------- whole CPU matches: they end, nothing breaks, and the same seed replays the same
const play = (o, drive) => { const M = new V.Match(o); let t = 0, bad = '', run = 0; while (M.phase !== 'over' && t < 1800 && !bad) { if (drive) drive(M); const b0 = M.score[0] + M.score[1] + (M.sets[0] + M.sets[1]) * 100; M.tick(); for (const c of M.ctl) c.in.ap = c.in.ar = c.in.b = false; t += STEP; const d = M.score[0] + M.score[1] + (M.sets[0] + M.sets[1]) * 100 - b0; if (d > 1 && d < 50) bad = 'two points at once'; run = M.phase === 'rally' ? run + STEP : 0; if (run > 90) bad = 'a rally that never ends'; if (!isFinite(M.ball.x + M.ball.y)) bad = 'NaN'; for (const P of M.p) if (P.x * (P.team ? 1 : -1) < 0.29 || !isFinite(P.x)) bad = 'a player off their side'; } if (t >= 1800) bad = bad || 'no end'; M.time = t; M.bad = bad; return M; };
if (on('cpu')) {
  const a = play({ humans: [], level: 2, seed: 9 }), b = play({ humans: [], level: 2, seed: 9 }); ok(a.time === b.time && a.score.join() === b.score.join(), 'the same seed plays the same match');
  for (let L = 0; L < 3; L++) { const S = { r: 0, t: 0, k: 0, a: 0, b: 0, e: 0, m: 0, w: 0 }, bad = new Set(); for (let k = 0; k < N; k++) { const M = play({ humans: [], level: L, len: 0, seed: 1000 + k }); if (M.bad) bad.add(M.bad); S.r += M.stats.rallies; S.t += M.stats.touches; S.k += M.stats.kills; S.a += M.stats.aces; S.b += M.stats.blocks; S.e += M.stats.errors; S.m += M.time; S.w += M.winner === 0; } const p = v => (v / S.r * 100).toFixed(0) + '%', tr = S.t / S.r;
    ok(!bad.size && tr > 3 && tr < 25 && S.a / S.r < 0.25 && S.w / N > 0.3 && S.w / N < 0.7, `${V.LEVELS[L].name}: ${tr.toFixed(1)} touches a rally, kills ${p(S.k)}, aces ${p(S.a)}, blocks ${p(S.b)}, errors ${p(S.e)}, a set to 11 in ${(S.m / N / 60).toFixed(1)} min, left wins ${(S.w / N * 100).toFixed(0)}% ${[...bad]}`); }
  for (const [x, y] of [[1, 0], [2, 1]]) { let w = 0; for (let k = 0; k < N * 2; k++) w += play({ humans: [], levels: k & 1 ? [y, x] : [x, y], len: 0, seed: 5000 + k }).winner === (k & 1); ok(w / N / 2 > 0.55, `${V.LEVELS[x].name} beats ${V.LEVELS[y].name} ${(w / N / 2 * 100).toFixed(0)}%`); }
}
// ---------- a person-like bot: it sees the ball late, runs with the keys, and presses with a timing error
const bot = (o, seed) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; let next = 0, tx = -5, go = 0, id = -1, off = 0, hold = -1; return M => {
  const c = M.ctl[0], P = c.cur, I = c.in, b = M.ball; I.mx = 0;
  if (M.phase === 'serve') { if (M.sv === P) { if (hold < 0 && M.pt > 0.6) { hold = 0; I.ap = I.a = true; go = 0.2 + r() * o.power; } else if (hold >= 0) { hold += STEP; if (hold > go * 0.9) { I.a = false; I.ar = true; hold = -1; } } } return; }
  if (M.phase !== 'rally') return; const mine = M.plan[0] && M.plan[0].p === P;
  if (M.rallyTouches !== id) { id = M.rallyTouches; next = o.react * (0.7 + r() * 0.6); off = (r() - 0.5) * 2 * o.miss; go = (r() - 0.5) * 2 * o.timing; }
  next -= STEP; if (next > 0) { I.mx = Math.abs(tx - P.x) > 0.25 ? Math.sign(tx - P.x) : 0; return; }
  const n = M.lastTeam === 0 ? M.touches + 1 : 1, at = n === 3 ? V.SPIKE_Y : 1.4; let t = V.tDown(b, at); if (t === Infinity) t = V.tDown(b, 0.5); tx = mine && t < Infinity ? clampx(b.x + b.vx * t - 0.2) + off : -4.5; I.mx = Math.abs(tx - P.x) > 0.25 ? Math.sign(tx - P.x) : 0;
  const lead = n === 3 ? 0.5 : 0.15; if (mine && t < lead + go && !P.pressed) { I.ap = true; P.pressed = true; } if (!mine || t > 1) P.pressed = false; } };
const clampx = x => Math.max(-10, Math.min(-0.4, x));
if (on('people')) {
  const T = { newcomer: { react: 0.4, miss: 0.7, timing: 0.22, power: 0.3 }, regular: { react: 0.27, miss: 0.4, timing: 0.13, power: 0.5 }, expert: { react: 0.18, miss: 0.2, timing: 0.06, power: 0.65 } }, W = {};
  for (const k in T) { W[k] = []; for (let L = 0; L < 3; L++) { let w = 0; const bad = new Set(); for (let i = 0; i < N; i++) { const M = play({ humans: [[0, -1]], level: L, len: 0, seed: 9000 + i }, bot(T[k], 77 + i * 31)); if (M.bad) bad.add(M.bad); w += M.winner === 0; } W[k].push(Math.round(w / N * 100)); if (bad.size) ok(false, `${k} against ${V.LEVELS[L].name}: ${[...bad]}`); } console.log(`     a ${k} wins ${W[k].join('%, ')}% against Rookie, League, Pro`); }
  ok(W.newcomer[0] >= 45, 'a newcomer holds their own against Rookie'); ok(W.regular[1] >= 35 && W.regular[1] <= 75, 'a regular has an even fight with League'); ok(W.expert[2] >= 30 && W.expert[2] <= 75, 'Pro is hard for an expert and can be beaten'); ok(W.regular[0] >= W.regular[1] && W.regular[1] >= W.regular[2], 'the levels rank in order for the same person');
}
console.log(fails.length ? `logic FAILED (${fails.length})` : 'logic ok'); process.exit(fails.length ? 1 : 0);
