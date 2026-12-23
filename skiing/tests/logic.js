// skiing/tests/logic.js: turning, tucking, edges, gates, penalties, falls, jumps, runs, CPU races per level and person-like bots
// Plain Node. Run from skiing/: node tests/logic.js [matches, default 30] [rules|cpu|people]. Expect "logic ok"
const fs = require('fs'), path = require('path'), vm = require('vm');
const N = +process.argv[2] || 30, part = process.argv[3] || '', on = p => !part || p === part, fails = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const cx = vm.createContext({ Math }); vm.runInContext('const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;\n' + fs.readFileSync(path.join(__dirname, '../src/sim.js'), 'utf8'), cx);
const V = vm.runInContext('({ Match, STEP, LEVELS, EVENTS, NET, WIDE, line })', cx), { STEP } = V;
const clr = M => { for (const c of M.ctl) c.in.ap = c.in.ar = c.in.bp = c.in.br = false; }, run = (M, s, f) => { for (let i = Math.round(s / STEP); i-- > 0;) { M.tick(); clr(M); if (f && f()) return true; } return false; };
const live = (o = {}) => { const M = new V.Match({ humans: [0], seed: 3, ...o }); run(M, 5, () => M.phase === 'live'); return M; }, open = o => { const M = live(o); M.gates = [{ d: 9e3, x: 0, s: 1, hit: [0, 0] }]; M.end = 9e3; M.jumps = []; return M; };
if (on('rules')) {
  { const M = new V.Match({ humans: [0], seed: 3 }); M.ctl[0].in.x = 1; run(M, 2); ok(M.phase === 'ready' && M.pl[0].d === 0, 'the start gate holds until the count is over'); }
  { const M = open(), P = M.pl[0], I = M.ctl[0].in; run(M, 9); const v = P.v; I.a = true; run(M, 6); const t = P.v; I.a = false; ok(v > 11 && t > v + 2, `standing ${v.toFixed(1)}, tucked ${t.toFixed(1)} m/s`); I.y = 1; run(M, 2); ok(P.v < 11, 'pulling back brakes'); }
  { const f = (b, a) => { const M = open(), P = M.pl[0], I = M.ctl[0].in; run(M, 5); I.x = 1; I.b = b; I.a = a; run(M, 0.4); return P; }, p = f(false, false), e = f(true, false), t = f(false, true); ok(p.a > 0.4 && e.a > p.a * 1.25 && t.a < p.a * 0.85, `0.4 s of turning: ${p.a.toFixed(2)} rad, hard edge ${e.a.toFixed(2)}, tucked ${t.a.toFixed(2)}`); ok(e.v < p.v, 'a hard edge costs speed'); }
  { const f = r => { const M = live(), P = M.pl[0], G = M.gates[0]; P.d = G.d - 0.1; P.x = P.cx + G.x + G.s * r; P.a = 0; P.v = 10; run(M, 0.05); return [M, P]; }; ok(f(1.5)[1].pen === 0 && f(1.5)[1].got === 1, 'through a gate'); ok(f(0.4)[1].v > 10.3 && f(0.4)[0].stats.tight[0] === 1, 'close to the pole gives speed'); ok(f(-0.6)[1].pen === 1 && f(4.4)[1].pen === 1, 'past a gate costs a second'); }
  { const M = open(), P = M.pl[0]; M.ctl[0].in.x = 1; run(M, 6, () => P.st === 'fall'); ok(P.st === 'fall', 'the net trips you up'); M.ctl[0].in.x = 0; run(M, 2); ok(P.st === 'ski' && P.v > 2, 'and you get going again'); }
  { const M = live({ event: 1 }), P = M.pl[0]; P.d = M.jumps[0] - 1; P.v = 15; P.x = P.cx; run(M, 0.3); ok(P.air && P.z > 0.2, 'a jump lifts you'); run(M, 2); ok(!P.air, 'and you land'); }
  { const M = live(), [A, B] = M.pl; M.need = 2; A.d = B.d = M.end - 1; A.v = 10; B.v = 9; A.next = B.next = 99; A.pen = 5; run(M, 2, () => M.phase === 'end'); ok(M.score[1] === 1, 'penalties count at the finish'); run(M, 4); ok(M.phase === 'ready' && M.pl[0].lane === 1, 'the next run swaps the courses'); }
  { const q = M => { M.ctl[0].in.ap = M.ctl[0].in.a = true; run(M, 0.05); return M.pl[0].v; }, M = live(); ok(q(M) > 5.5, 'a push right at the start'); }
}
const play = (o, drive) => { const M = new V.Match({ humans: [], need: 1, ...o }); let t = 0, bad = ''; while (M.phase !== 'over' && t < 400 && !bad) { if (drive) drive(M); M.tick(); M.ev.length = 0; clr(M); t += STEP; for (const P of M.pl) if (!isFinite(P.x + P.d + P.v)) bad = 'NaN'; } if (t >= 400) bad = bad || 'no end'; M.bad = bad; return M; };
if (on('cpu')) {
  const a = play({ level: 1, seed: 9 }), b = play({ level: 1, seed: 9 }); ok(a.t === b.t && a.score.join() === b.score.join(), 'the same seed skis the same race');
  for (let e = 0; e < 2; e++) for (let l = 0; l < 3; l++) { let t = 0, s = 0, m = 0, c = 0, g = 0; const bad = new Set(); for (let k = 0; k < N; k++) { const M = play({ level: l, event: e, seed: 100 + k }); if (M.bad) bad.add(M.bad); t += M.log[0][0]; s += M.winner; m += M.stats.miss[0]; c += M.stats.tight[0]; g += Math.abs(M.log[0][0] - M.log[0][1]); } ok(!bad.size && t / N > 20 && t / N < 60, `${V.EVENTS[e].name}, ${V.LEVELS[l].name}: ${(t / N).toFixed(1)} s, ${(m / N).toFixed(1)} missed, ${(c / N).toFixed(0)} tight, gap ${(g / N).toFixed(1)} s, right wins ${(s / N * 100).toFixed(0)}% ${[...bad]}`); }
  for (const [x, y] of [[1, 0], [2, 1]]) { let w = 0; for (let k = 0; k < N * 2; k++) w += play({ levels: k & 1 ? [y, x] : [x, y], seed: 700 + k, event: k >> 1 & 1 }).winner === (k & 1); ok(w / N / 2 > 0.6, `${V.LEVELS[x].name} beats ${V.LEVELS[y].name} ${(w / N / 2 * 100).toFixed(0)}%`); }
}
const { bot, KINDS } = require('./person.js')(V);
if (on('people')) {
  const T = KINDS, W = {}, bad = new Set();
  for (const k in T) { W[k] = []; const sc = []; for (let l = 0; l < 3; l++) { let w = 0, a = 0, m = 0; for (let i = 0; i < N * 2; i++) { const M = play({ humans: [0], level: l, seed: 300 + i, event: i & 1 }, bot(T[k], 11 + i * 71)); if (M.bad) bad.add(M.bad); w += M.winner === 0; a += M.log[0][0] - M.log[0][1]; m += M.stats.miss[0]; } W[k].push(Math.round(w / N / 2 * 100)); sc.push((a / N / 2).toFixed(1) + ' s'); if (l === 2) sc.push((m / N / 2).toFixed(1) + ' missed'); } console.log(`     a ${k} wins ${W[k].join('%, ')}% against Easy, Medium, Hard (${sc.join(', ')})`); }
  for (let i = 0; i < 6; i++) { const A = bot(T.regular, 5 + i, 0), B = bot(T.newcomer, 99 + i, 1), M = play({ humans: [0, 1], seed: 40 + i, need: 2 }, m => { A(m); B(m); }); if (M.bad) bad.add('two people: ' + M.bad); } ok(!bad.size, 'no race breaks with people in it ' + [...bad]);
  ok(W.newcomer[0] >= 40, 'a newcomer holds their own against Easy'); ok(W.regular[1] >= 32 && W.regular[1] <= 88, 'a regular has an even race with Medium (real keys take off about 20 points: shared/tests/play.js)'); ok(W.expert[2] >= 22 && W.expert[2] <= 78, 'Hard is hard for an expert and can be beaten'); ok(W.regular[0] >= W.regular[1] && W.regular[1] >= W.regular[2], 'the levels rank in order');
}
console.log(fails.length ? `logic FAILED (${fails.length})` : 'logic ok'); process.exit(fails.length ? 1 : 0);
