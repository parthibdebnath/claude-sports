// shared/tests/motion.js: do people move like people? Checks the shared rig (shared/figure.js) in numbers, in plain Node, in about a second
// Run from the repo root: node shared/tests/motion.js [another figure.js to compare]. Expect "motion ok"
// For the eye: node shared/tests/motion-sheet.js OUT.png draws the same movements as rows of frames. Look at it after every change to the rig
const fs = require('fs'), path = require('path'), vm = require('vm'), dir = path.join(__dirname, '..');
const cx = vm.createContext({ Math, console, document: { createElement: () => ({ getContext: () => ({}) }) } });
vm.runInContext(fs.readFileSync(path.join(dir, 'art.js'), 'utf8').replace(/^const Art\b/m, 'var Art'), cx);
vm.runInContext(fs.readFileSync(process.argv[2] ? path.resolve(process.argv[2]) : path.join(dir, 'figure.js'), 'utf8'), cx);
const Art = cx.Art, fails = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const person = s => Art.person({ skin: '#c68a5e', hair: '#222222', style: 'short' }, { shirt: '#ff0000', shorts: '#0000ff', sock: '#ffffff' }, s), TAU = Math.PI * 2, DT = 1 / 60;
const J = (f, i) => [f.J[i * 3], f.J[i * 3 + 1], f.J[i * 3 + 2]], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), xy = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const HEAD = 13, NECK = 12, HIP = 16, ANKLE = [2, 5], TOE = [14, 15], HAND = [8, 11];
// a figure going at v m/s, dir radians away from the way it faces. Returns its frames once it has settled, each a copy of the joints
function go(v, { dir = 0, s = 1, secs = 3, run = null, turn = null } = {}) {
  const f = person(s), out = []; let h = 0.6; f.pose = Art.POSE.stand;
  for (let i = 0; i < (1 + secs) / DT; i++) {
    if (turn) h += turn * DT; f.x += Math.cos(h + dir) * v * DT; f.y += Math.sin(h + dir) * v * DT; f.h = h; f.run = run === null ? Math.min(1, Math.max(0, (v - 0.4) / 3)) : run; f.phase += v * DT * 1.6; Art.solve(f, DT);
    if (i >= 1 / DT) out.push({ x: f.x, y: f.y, J: Float64Array.from(f.J), at: k => [out0(k, 0), out0(k, 1), out0(k, 2)] }); function out0(k, c) { return J0[k * 3 + c]; } const J0 = Float64Array.from(f.J);
  }
  return out;
}
const range = a => Math.max(...a) - Math.min(...a), low = fr => Math.min(...TOE.map(t => fr.at(t)[2]));
// how far a foot slides while it carries the body, as a share of the way the body goes meanwhile
function slide(F) {
  let s = 0, way = 0; for (let i = 1; i < F.length; i++) for (const t of TOE) { const a = F[i - 1].at(t), b = F[i].at(t); if (a[2] < 0.05 && b[2] < 0.05) { s += xy(a, b); way += Math.hypot(F[i].x - F[i - 1].x, F[i].y - F[i - 1].y); } }
  return way ? s / way : 1;
}
const steps = F => { let n = 0; for (const t of TOE) for (let i = 1; i < F.length; i++) if (F[i - 1].at(t)[2] >= 0.05 && F[i].at(t)[2] < 0.05) n++; return n / (F.length * DT); };
for (const [n, v, o] of [['walking', 1.4], ['jogging', 3], ['sprinting', 7], ['walking backwards', 1.4, { dir: Math.PI }], ['shuffling sideways', 2, { dir: Math.PI / 2 }], ['a big figure jogging', 4, { s: 1.4 }]]) {
  const F = go(v, o), s = slide(F), c = steps(F); ok(s < 0.12, `${n}: the standing foot stays put (slides ${(s * 100).toFixed(0)}% of the way)`); ok(c > 1.2 && c < 5.6, `${n}: ${c.toFixed(1)} steps a second`);
}
{ const W = go(1.4), R = go(6), up = F => F.filter(q => TOE.every(t => q.at(t)[2] > 0.05)).length / F.length; ok(up(W) < 0.02, `walking keeps a foot on the ground (${(up(W) * 100).toFixed(0)}% in the air)`); ok(up(R) > 0.12 && up(R) < 0.6, `running has a moment in the air (${(up(R) * 100).toFixed(0)}%)`);
  for (const [n, F] of [['walking', W], ['running', R]]) {
    const b = range(F.map(q => q.at(HIP)[2])); ok(b > 0.015 && b < 0.13, `${n}: the hips rise and fall ${(b * 100).toFixed(1)} cm`);
    ok(Math.min(...F.map(low)) > -0.03, `${n}: no foot sinks into the ground (${(Math.min(...F.map(low)) * 100).toFixed(1)} cm)`);
    const pitch = F.map(q => { const a = q.at(ANKLE[0]), t = q.at(TOE[0]); return Math.asin(Math.max(-1, Math.min(1, (t[2] - a[2]) / dist(a, t)))); }); ok(Math.max(...pitch) > 0.1 && Math.min(...pitch) < -0.55, `${n}: the foot rolls from the heel (${Math.max(...pitch).toFixed(2)}) to the toes (${Math.min(...pitch).toFixed(2)} rad)`);
    let jerk = 0; for (let i = 2; i < F.length; i++) for (let k = 0; k < 18; k++) { const a = F[i - 2].at(k), m = F[i - 1].at(k), z = F[i].at(k); jerk = Math.max(jerk, Math.hypot(a[0] + z[0] - 2 * m[0], a[1] + z[1] - 2 * m[1], a[2] + z[2] - 2 * m[2])); } ok(jerk < 0.09, `${n}: nothing jumps between frames (${(jerk * 100).toFixed(1)} cm)`);
    // opposite arm and leg, and shoulders that turn against the hips
    const fw = (q, a, b) => { const p = q.at(a), r = q.at(b); return (p[0] - r[0]) * Math.cos(0.6) + (p[1] - r[1]) * Math.sin(0.6); }; let m = 0; for (const q of F) m += Math.sign(fw(q, ANKLE[0], ANKLE[1])) === Math.sign(fw(q, HAND[1], HAND[0])) ? 1 : 0; ok(m / F.length > 0.75, `${n}: opposite arm and leg go together (${(m / F.length * 100).toFixed(0)}% of the time)`);
    let n2 = 0; for (const q of F) { const sh = fw(q, 9, 6), hp = fw(q, 3, 0); n2 += Math.abs(sh) > 0.015 && Math.abs(hp) > 0.008 && sh * hp < 0 ? 1 : 0; } ok(n2 / F.length > 0.5, `${n}: the shoulders turn against the hips (${(n2 / F.length * 100).toFixed(0)}%)`);
  } }
{ // standing: alive but planted, and no two people alike
  const A = person(1), B = person(1), a = [], b = []; for (let i = 0; i < 12 / DT; i++) { for (const [f, o] of [[A, a], [B, b]]) { Art.solve(f, DT); if (i > 60) o.push(Float64Array.from(f.J)); } }
  const sp = (o, k, c) => range(o.map(q => q[k * 3 + c])), chest = Math.hypot(sp(a, NECK, 0), sp(a, NECK, 1), sp(a, NECK, 2)), feet = Math.max(...ANKLE.map(k => Math.hypot(sp(a, k, 0), sp(a, k, 1), sp(a, k, 2)))), top = Math.max(...a.slice(1).map((q, i) => Math.hypot(q[36] - a[i][36], q[37] - a[i][37], q[38] - a[i][38]))) / DT;
  ok(chest > 0.02 && chest < 0.16, `standing: the chest moves ${(chest * 100).toFixed(1)} cm in 12 s`); ok(feet < 0.012, `standing: the feet stay where they are (${(feet * 100).toFixed(1)} cm)`); ok(top < 0.12, `standing: never fast (${(top * 100).toFixed(1)} cm/s)`);
  let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.hypot(a[i][36] - b[i][36], a[i][37] - b[i][37], a[i][38] - b[i][38])); ok(d > 0.01, `two people standing do not move as one (${(d * 100).toFixed(1)} cm apart)`); }
{ // starting, stopping and turning: the body answers
  const side = F => { let m = 0; for (const q of F) { const n = q.at(NECK), h = q.at(HIP); m = Math.max(m, xy(n, h)); } return m; }, S = go(6), T = go(6, { turn: 2.6 }); ok(side(T) > side(S) + 0.015, `a runner leans into a turn (${(side(S) * 100).toFixed(1)} -> ${(side(T) * 100).toFixed(1)} cm)`);
  const f = person(1); let bad = 0, last = null, where = ''; f.pose = Art.POSE.stand; let v = 0; for (let i = 0; i < 240; i++) { const want = i < 60 ? 0 : i < 150 ? 5 : 0; v += Math.max(-0.7, Math.min(0.7, want - v)); f.x += v * DT; f.run = Math.max(0, Math.min(1, v / 3)); f.phase += v * DT * 1.6; Art.solve(f, DT); const q = Float64Array.from(f.J); if (last) for (let k = 0; k < 17; k++) { const d = Math.hypot(q[k * 3] - last[k * 3] - v * DT, q[k * 3 + 1] - last[k * 3 + 1], q[k * 3 + 2] - last[k * 3 + 2]); if (d > bad) { bad = d; where = `joint ${k}, frame ${i}`; } } last = q; } ok(bad < 0.32, `starting and stopping in an eighth of a second does not snap (${(bad * 100).toFixed(0)} cm in a frame, ${where})`); }
{ // footwork: short dashes from side to side with dead stops, and turning on the spot. A foot on the ground may not be dragged
  const f = person(1), G = (n, secs, move) => { let s = 0, l = null, worst = 0; for (let i = 0; i < secs / DT; i++) { move(i * DT, f); f.phase += DT; Art.solve(f, DT); const q = Float64Array.from(f.J); if (l && i > 30) for (const t of TOE) { const z = t * 3; if (q[z + 2] < 0.05 && l[z + 2] < 0.05) { const d = Math.hypot(q[z] - l[z], q[z + 1] - l[z + 1]); s += d; worst = Math.max(worst, d); } } l = q; } return [s, worst]; };
  let v = 0; const [a, w] = G('dash', 12, (t, f) => { const want = Math.floor(t / 0.5) % 2 ? 0 : Math.floor(t) % 2 ? 2.4 : -2.4; v += Math.max(-0.25, Math.min(0.25, want - v)); f.h = 1.57; f.x += v * DT; f.run = Math.min(0.75, Math.abs(v) / 2.6); }); ok(a < 1.4 && w < 0.05, `dashing from side to side drags the feet ${(a * 100).toFixed(0)} cm in 11.5 m (at most ${(w * 100).toFixed(1)} cm in a frame)`);
  let up = 0; const [b, w2] = G('turn', 6, (t, f) => { f.run = 0; f.h = 1.57 + 1.6 * Math.sin(t * 1.4); for (const k of TOE) if (f.J[k * 3 + 2] > 0.06) up++; }); ok(b < 0.35 && w2 < 0.04 && up > 20, `turning on the spot steps round (drags ${(b * 100).toFixed(0)} cm in 6 s, at most ${(w2 * 100).toFixed(1)} cm in a frame)`); }
{ // bones keep their length in every movement
  const L = [[0, 1, 0.45], [1, 2, 0.46], [3, 4, 0.45], [4, 5, 0.46], [6, 7, 0.3], [7, 8, 0.29]]; let e = 0; for (const v of [1.4, 3, 7]) for (const q of go(v)) for (const [a, b, l] of L) e = Math.max(e, Math.abs(dist(q.at(a), q.at(b)) - l) / l); ok(e < 0.06, `bones keep their length (${(e * 100).toFixed(1)}% off at worst)`); }
{ const f = person(1), g = []; for (let i = 0; i < 300; i++) g.push(Object.assign(person(1), { run: i % 3 / 2 })); for (let r = 0; r < 20; r++) for (const p of g) Art.solve(p, DT); const t = process.hrtime.bigint(); for (let r = 0; r < 30; r++) for (const p of g) { p.x += 0.05; Art.solve(p, DT); } const us = Number(process.hrtime.bigint() - t) / 9e6; ok(us < 60, `one figure costs ${us.toFixed(1)} µs a frame to pose`); }
console.log(fails.length ? `motion FAILED (${fails.length})` : 'motion ok'); process.exit(fails.length ? 1 : 0);
