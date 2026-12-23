// courts/tests/logic.js: scoring, line calls, serve rules, the shot solver and CPU matches, run in Node (no browser)
// Run from courts/: node tests/logic.js [matches per check, default 8] [part: rules, tennis or badminton]. Expect "logic ok"
const { loadSim, cpuMatch } = require('./headless');
const N = +process.argv[2] || 8, PART = process.argv[3];
const X = loadSim(), fails = [];
const ok = (c, msg) => { if (!c) { fails.push(msg); console.log('FAIL', msg); } };

// ---------- tennis scoring
if (!PART || PART === 'rules') {
{
  const s = new X.TennisScore({ sets: 1, games: 6 }); s.server = 0; const names = ['Ann', 'Bo'];
  ok(s.call(names) === 'Love all', 'love all: ' + s.call(names));
  s.point(0); ok(s.call(names) === '15–love', '15-love: ' + s.call(names));
  s.point(1); s.point(1); ok(s.call(names) === '15–30', 'server first: ' + s.call(names));
  s.point(0); s.point(0); s.point(1); ok(s.call(names) === 'Deuce', 'deuce: ' + s.call(names));
  s.point(1); ok(s.call(names) === 'Advantage Bo' && s.pointLabel(1) === 'AD', 'advantage: ' + s.call(names));
  ok(s.pressure() && s.pressure().text === 'Break point' && s.pressure().w === 1, 'break point at advantage receiver');
  s.point(0); ok(s.call(names) === 'Deuce', 'back to deuce');
  s.point(1); const r = s.point(1); ok(r === 'game' && s.games[1] === 1 && s.server === 1, 'game to the receiver and the serve passes: ' + r + ' ' + s.games + ' ' + s.server);
  // to 5-5, 6-5, 6-6 tiebreak, then 7-5 in the tiebreak wins the set and match
  const game = w => { for (let i = 0; i < 4; i++) s.point(w); };
  for (let i = 0; i < 4; i++) { game(0); game(1); } // 4-5
  game(0); ok(s.games.join() === '5,5' && !s.tb, '5-5 no tiebreak yet: ' + s.games);
  game(0); game(1); ok(s.tb && s.games.join() === '6,6', 'tiebreak at 6-6');
  const tbServer = s.server, seq = [];
  for (let i = 0; i < 5; i++) { s.point(i % 2); seq.push(s.server); }
  ok(seq.join() === [1 - tbServer, 1 - tbServer, tbServer, tbServer, 1 - tbServer].join(), 'tiebreak serve changes after 1 point then every 2: ' + seq + ' from ' + tbServer);
  ok(s.call(names) === '3–2' || s.call(names) === '2–3', 'tiebreak call in numbers: ' + s.call(names));
  s.point(0); s.point(0); s.point(1); s.point(0); s.point(0);
  ok(s.done && s.winner === 0 && s.hist[0].join() === '7,6', 'tiebreak decides the set 7-6: ' + JSON.stringify(s.hist));
  // a quick match: one deuce as usual, then a deciding point
  const q = new X.TennisScore({ sets: 1, games: 2, quick: true }); for (let i = 0; i < 3; i++) { q.point(0); q.point(1); } q.point(0); ok(q.games[0] === 0, 'quick match: advantage does not win the game'); q.point(1); ok(q.call(names) === 'Deciding point', 'the second deuce is a deciding point: ' + q.call(names)); ok(q.point(1) === 'game' && q.games[1] === 1, 'which wins the game');
  // best of three short sets
  const t = new X.TennisScore({ sets: 2, games: 4 }); let res;
  for (let g = 0; g < 4; g++) for (let i = 0; i < 4; i++) res = t.point(1);
  ok(res === 'set' && t.sets[1] === 1 && !t.done, 'first set to 4');
  for (let g = 0; g < 4; g++) for (let i = 0; i < 4; i++) res = t.point(1);
  ok(res === 'match' && t.done && t.winner === 1, 'straight sets wins');
  const u = new X.TennisScore({ sets: 1, games: 4 }); for (let g = 0; g < 3; g++) for (let i = 0; i < 4; i++) u.point(0);
  for (let i = 0; i < 3; i++) u.point(0);
  ok(u.pressure() && u.pressure().text === 'Match point', 'match point: ' + JSON.stringify(u.pressure()));
}
// ---------- badminton scoring
{
  const s = new X.BadScore({ pts: 11, cap: 15, games: 2 });
  s.server = 0; s.point(1); ok(s.server === 1 && s.call() === '1–0', 'rally winner serves, server first: ' + s.call());
  ok(!s.deuceSide, 'odd score serves from the left');
  for (let i = 0; i < 9; i++) { s.point(0); s.point(1); } // 9-10
  s.point(0); ok(s.call() === '10-all', 'all square: ' + s.call());
  s.point(0); ok(s.games[0] === 0, '11-10 is not a game, two clear');
  s.point(0); ok(s.games[0] === 1 && s.pts.join() === '0,0', '12-10 wins the game');
  for (let i = 0; i < 14; i++) { s.point(0); s.point(1); }
  s.point(0);
  ok(s.games[0] + s.games[1] === 2 && s.hist[1].join() === '15,14', 'the cap at 15 ends a long game: ' + JSON.stringify(s.hist));
  ok(s.done, 'best of three over at 2 games');
}
// ---------- the solver lands where it aims, and clears the net
{
  const S = X.SPORTS.tennis, surf = X.SURFACES[0];
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    const from = { x: (Math.random() - 0.5) * 8, y: -11 - Math.random() * 2, z: 0.6 + Math.random() }, tx = (Math.random() - 0.5) * 7, ty = 3 + Math.random() * 8;
    const v = X.solveShot(S, surf, from, tx, ty, 0.1, 0.7, 34, 0.18);
    const b = { ...from, vx: v.vx, vy: v.vy, vz: v.vz, spin: 0.7, roll: false }, ev = [];
    for (let k = 0; k < 2000 && !ev.some(e => e.k === 'bounce' || e.k === 'net'); k++) X.flight(b, S, surf, ev);
    const e = ev[0]; if (!e || e.k !== 'bounce') { worst = 99; continue; }
    worst = Math.max(worst, Math.hypot(e.x - tx, e.y - ty));
  }
  ok(worst < 0.15, 'tennis drives land within 15 cm of the target, worst ' + worst.toFixed(3));
  const B = X.SPORTS.badminton; let bw = 0;
  for (const [kind, ang, vmax, ty] of [['clear', 0.9, 40, 6], ['drop', 0.32, 16, 2.3], ['smash', -0.3, 40, 4], ['drive', 0.06, 26, 4]]) {
    const from = { x: 0, y: -5, z: kind === 'smash' ? 2.5 : 1.6 }, v = X.solveShot(B, surf, from, 1, ty, ang, 0, vmax, 0.08);
    const b = { ...from, vx: v.vx, vy: v.vy, vz: v.vz, spin: 0, roll: false }, ev = [];
    for (let k = 0; k < 3000 && !ev.length; k++) X.flight(b, B, surf, ev);
    const e = ev[0]; const d = e && e.k === 'land' ? Math.hypot(e.x - 1, e.y - ty) : 99; bw = Math.max(bw, d);
    if (d > 0.25) console.log('  badminton', kind, e);
  }
  ok(bw < 0.25, 'badminton shots land within 25 cm, worst ' + bw.toFixed(3));
}
// ---------- line calls and serve rules, with two players who never swing
function rules(sport) {
  const m = new X.Match({ sport, surf: 0, len: 0, players: [{ name: 'A', color: '#f00', cpu: -1 }, { name: 'B', color: '#00f', cpu: -1 }] });
  m.fast = true; m.score.server = 0; m.place(true); m.go('serve');
  return m;
}
// launch from the near player towards (tx, ty) and run until something is decided
function play(m, tx, ty, opt = {}) {
  const S = m.S, P = m.players[opt.from || 0], b = m.ball;
  Object.assign(b, { x: opt.x ?? P.x, y: opt.y ?? P.y, z: opt.z ?? (S.bounce ? 2.6 : 1.0) });
  const v = opt.v || X.solveShot(S, m.surf, b, tx, ty, opt.ang ?? (S.bounce ? 0.02 : 0.3), 0, opt.vmax || 40, 0.1);
  m.shots = opt.shots ?? 0; m.launch(P, v, 0, !!opt.serve, opt.serve ? 'serve' : 'drive'); m.go('rally');
  for (let i = 0; i < 4000 && m.phase === 'rally'; i++) m.step();
  return { phase: m.phase, msg: m.msg, pts: m.score.pts.slice() };
}
{
  // serve from the right (deuce) court: the near server stands at x > 0 and must land in the far box with x < 0
  let m = rules('tennis'); ok(m.serveX(m.players[0]) === 1, 'near server starts in the right-hand court');
  let r = play(m, -2, 4.5, { serve: true });
  ok(r.phase === 'dead' && r.pts[0] === 1, 'a good serve that is not returned wins the point (ace): ' + JSON.stringify(r));
  ok(m.stats.aces[0] === 1 && /Ace/.test(m.msg.sub), 'counted as an ace: ' + m.msg.sub);
  m = rules('tennis'); r = play(m, 2, 4.5, { serve: true });
  ok(r.phase === 'fault' && m.second && r.msg.text === 'Fault', 'a serve into the wrong box is a fault: ' + JSON.stringify(r.msg));
  let jump = 0; for (let i = 0; i < 240 * 8 && m.phase !== 'serve'; i++) { const was = m.players.map(P => [P.x, P.y]); m.step(); m.players.forEach((P, k) => { jump = Math.max(jump, Math.hypot(P.x - was[k][0], P.y - was[k][1])); }); }
  ok(m.phase === 'serve', 'the server serves again after a fault'); ok(jump < 0.05, 'everybody walks back to their marks, nobody jumps there: ' + jump.toFixed(3));
  r = play(m, -2, 8.5, { serve: true });
  ok(r.phase === 'dead' && r.pts[1] === 1 && m.msg.sub === 'Double fault', 'a second fault loses the point: ' + JSON.stringify(m.msg));
  m = rules('tennis'); const lv = X.solveShot(m.S, m.surf, { x: m.players[0].x, y: m.players[0].y, z: 2.6 }, -2, 4.5, 0.02, 0, 40, 0.1);
  // a serve that clips the tape and still lands in is a let: aim it just over the net with a lower launch
  let letSeen = false;
  for (let tries = 0; tries < 30 && !letSeen; tries++) { m = rules('tennis'); const low = { ...lv, vz: lv.vz - 0.35 - tries * 0.03 }; r = play(m, 0, 0, { serve: true, v: low }); if (r.msg && r.msg.text === 'Let') letSeen = true; }
  ok(letSeen, 'a net-cord serve that lands in the box is a let');
  // rally: long, wide, into the net, and a double bounce
  m = rules('tennis'); r = play(m, 0, 12.6, { z: 1, ang: 0.1, shots: 3 }); ok(r.pts[1] === 1 && m.msg.sub === 'Long!', 'past the baseline is out: ' + m.msg.sub);
  m = rules('tennis'); r = play(m, 4.4, 9, { z: 1, ang: 0.1, shots: 3 }); ok(r.pts[1] === 1 && m.msg.sub === 'Wide!', 'past the singles sideline is wide: ' + m.msg.sub);
  m = rules('tennis'); r = play(m, 4.05, 9, { z: 1, ang: 0.1, shots: 3 }); ok(r.pts[0] === 1 && m.msg.sub === 'Winner', 'a ball on the line is in: ' + m.msg.sub);
  m = rules('tennis'); const sv = X.solveShot(m.S, m.surf, { x: 0, y: -11, z: 1 }, 0, 8, 0.08, 0, 40, 0.1);
  r = play(m, 0, 0, { z: 1, x: 0, y: -11, v: { ...sv, vz: sv.vz - 2.5 }, shots: 3 }); ok(r.pts[1] === 1 && m.msg.sub === 'Into the net', 'a ball that stays on the hitter\'s side loses: ' + (m.msg && m.msg.sub));
}
{
  let m = rules('badminton'); ok(m.serveX(m.players[0]) === 1, 'badminton: even score serves from the right');
  let r = play(m, -1, 3.2, { serve: true, ang: 0.3 }); ok(r.pts[0] === 1 && m.score.server === 0, 'a serve landing in the diagonal court wins the rally: ' + JSON.stringify(r));
  m = rules('badminton'); r = play(m, -1, 1.2, { serve: true, ang: 0.3 }); ok(r.pts[1] === 1 && m.score.server === 1, 'short of the short service line is a fault, and the serve passes: ' + JSON.stringify(m.msg));
  m = rules('badminton'); r = play(m, 0.5, 6.9, { z: 1.8, ang: 0.6, shots: 4 }); ok(r.pts[1] === 1 && m.msg.sub === 'Long!', 'past the back line is out: ' + (m.msg && m.msg.sub));
  m = rules('badminton'); r = play(m, -2.9, 5, { z: 1.8, ang: 0.4, shots: 4 }); ok(r.pts[1] === 1 && m.msg.sub === 'Wide!', 'between the singles and doubles lines is out in singles: ' + (m.msg && m.msg.sub));
}
}
// ---------- CPU matches: every length and surface finishes, no NaN, plausible rallies, levels in order
for (const sp of ['tennis', 'badminton'].filter(q => !PART || PART === q)) {
  for (let len = 0; len < 4; len++) {
    const r = cpuMatch(X, sp, [1, 1], len, len % 3);
    ok(r.over && !r.nan, `${sp} length ${len} finishes (over ${r.over}, nan ${r.nan}, ${r.secs}s)`);
    ok(r.avgRally > 2.5 && r.avgRally < 30, `${sp} length ${len} rallies average ${r.avgRally}`);
    if (sp === 'tennis' && len === 0) console.log('  sample', JSON.stringify({ whys: r.whys, kinds: r.kinds, avgRally: r.avgRally }));
  }
  for (const [a, b, share] of [[1, 0, 0.6], [2, 1, 0.6], [3, 2, 0.5], [2, 0, 0.75]]) {
    let won = 0; for (let i = 0; i < N; i++) { const flip = i % 2, r = cpuMatch(X, sp, flip ? [a, b] : [b, a], 0, sp === 'tennis' ? i % 3 : 0); if (r.winner === (flip ? 0 : 1)) won++; }
    const nm = X.CPU_LV; ok(won >= Math.ceil(N * share), `${sp}: ${nm[a].name} beats ${nm[b].name} in ${won} of ${N}`); console.log(`  ${sp}: ${nm[a].name} beats ${nm[b].name} in ${won} of ${N}`);
  }
}
console.log(fails.length ? `logic FAILED (${fails.length})` : 'logic ok');
process.exit(fails.length ? 1 : 0);
