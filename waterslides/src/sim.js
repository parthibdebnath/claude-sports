// sim.js: a race of four rubber rings down a flume. s is the way down the slide (m), q the angle up the wall (0 the bottom, + right), h how
// far off the wall a rider flies. Turns throw riders outwards, gravity brings them back. No DOM
const STEP = 1 / 120, RAD = 3, GRAV = 9.8, RIM = 1.42, SIDE = 4, POINTS = [5, 3, 2, 1], CRUISE = 17, RUNOUT = 60;
// parts: [length, turn (1/radius, + right), slope (1 is normal, more is steeper), kind]. kind: t a tunnel, j a drop to fly from
const SLIDES = [
  { name: 'Lagoon', parts: [[40, 0, 1], [45, 0.016, 1], [35, 0, 1.2], [50, -0.02, 1], [30, 0, 1.5, 'j'], [30, 0, 1], [55, 0.022, 1.1], [40, -0.012, 1], [50, 0, 1.1, 't'], [45, -0.02, 1, 't'], [30, 0, 1], [40, 0.02, 1.2], [26, 0, 1.6, 'j'], [44, 0, 1], [50, -0.024, 1], [50, 0.018, 1.1], [60, 0, 1.3]] },
  { name: 'Volcano', parts: [[35, 0, 1.1], [40, 0.028, 1.1], [40, -0.028, 1.1], [50, 0, 1.2, 't'], [50, 0.03, 1.2, 't'], [45, -0.03, 1.1, 't'], [28, 0, 1.7, 'j'], [35, 0, 1], [40, -0.032, 1.1], [35, 0.034, 1.1], [30, 0, 1.3], [60, -0.026, 1.2, 't'], [26, 0, 1.8, 'j'], [36, 0, 1], [40, 0.034, 1.1], [40, -0.034, 1.1], [35, 0.03, 1.1], [60, 0, 1.4]] },
  { name: 'Skyline', parts: [[40, 0, 1.2], [28, 0, 1.7, 'j'], [40, 0, 1], [60, 0.03, 1], [30, 0, 1.3], [60, -0.032, 1.1], [26, 0, 1.9, 'j'], [40, 0, 1], [35, 0.036, 1.1], [35, -0.036, 1.1], [35, 0.036, 1.1], [55, 0, 1.3, 't'], [26, 0, 1.9, 'j'], [40, 0, 1], [70, -0.034, 1.1], [45, 0.03, 1.2], [70, 0, 1.4]] },
];
// err: radians of error in the line it wants, slow: seconds it looks ahead less, use: how readily it boosts, miss: how often it does not see a duck, rings: how far it goes out of its way for a golden ring
const LEVELS = [{ name: 'Easy', err: 0.66, gain: 4.2, use: 0.12, miss: 0.72, start: 0.05, shove: 0.05 }, { name: 'Medium', err: 0.33, gain: 7.5, use: 0.7, miss: 0.25, start: 0.45, shove: 0.4 }, { name: 'Hard', err: 0.16, gain: 10, use: 1, miss: 0.06, start: 0.85, shove: 0.8 }, { name: 'Expert', err: 0.03, gain: 13, use: 1, miss: 0.02, start: 1, shove: 1, rings: 0.7 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false });
// a slide, sampled every metre: turn, slope, half opening (RIM, or pi in a tunnel), the current's angle, and the things on it
class Slide {
  constructor(i, r) {
    const D = this.D = SLIDES[i]; let n = 0; for (const p of D.parts) n += p[0]; this.end = n; const N = this.N = n + RUNOUT + 130; this.turn = new Float32Array(N); this.slope = new Float32Array(N).fill(1); this.open = new Float32Array(N).fill(RIM); this.flow = new Float32Array(N); this.jumps = []; let s = 0;
    for (const [l, c, p, k] of D.parts) { for (let j = 0; j < l; j++) { this.turn[s + j] = c; this.slope[s + j] = p; if (k === 't') this.open[s + j] = Math.PI; } if (k === 'j') this.jumps.push(s + 6); s += l; } for (; s < N; s++) this.slope[s] = 0.35;
    for (const [a, w] of [[this.turn, 9], [this.slope, 6], [this.open, 5]]) { const b = a.slice(); for (let j = 0; j < N; j++) { let v = 0, m = 0; for (let q = Math.max(0, j - w); q <= Math.min(N - 1, j + w); q++) { v += b[q]; m++; } a[j] = v / m; } }
    // the current swings up the outside of the turns and wanders on the straights
    const f1 = 0.05 + r() * 0.02, f2 = 0.11 + r() * 0.03, o1 = r() * 6, o2 = r() * 6; for (let j = 0; j < N; j++) this.flow[j] = clamp(-Math.atan(this.turn[j] * CRUISE * CRUISE / GRAV) * 0.75 + 0.3 * Math.sin(j * f1 + o1) + 0.16 * Math.sin(j * f2 + o2), -0.95, 0.95);
    // rings in arcs of four, ducks a little off the current
    this.rings = []; this.ducks = []; for (let a = 45; a < n - 40; a += 52 + r() * 22) { const base = this.at(this.flow, a) * 0.5 + (r() - 0.5) * 1.3, d = (r() - 0.5) * 0.24; for (let j = 0; j < 4; j++) this.rings.push({ s: a + j * 4, q: clamp(base + d * j, -1.05, 1.05), by: 0 }); } for (let a = 70; a < n - 30; a += 34 + r() * 30) { if (this.jumps.some(j => a > j - 12 && a < j + 34)) continue; this.ducks.push({ s: a, q: clamp(this.at(this.flow, a) + (r() < 0.5 ? -1 : 1) * (0.32 + r() * 0.4), -1, 1), hit: 0, t: 0 }); }
  }
  at(a, s) { const i = s < 0 ? 0 : s >= this.N - 1 ? this.N - 2 : Math.floor(s), f = clamp(s - i, 0, 1); return a[i] + (a[i + 1] - a[i]) * f; }
}
class Rider {
  constructor(team) { this.team = team; this.in = blank(); this.human = false; this.reset(0); }
  // st: wait, ride, out (over the rim), done
  reset(slot) { this.s = 0; this.q = (slot - 1.5) * 0.52; this.w = 0; this.v = 0; this.h = 0; this.u = 0; this.st = 'wait'; this.t = 0; this.fuel = 0.25; this.boost = 0; this.hot = 0; this.cool = 0; this.spin = 0; this.slip = 0; this.time = 0; this.next = 0; this.brain = null; this.place = 0; this.rings = 0; this.lean = 0; this.outs = 0; this.side = 1; this.pushed = false; }
}
class Match {
  // o: { humans: [team, ...], level, levels, slide: 0 to 2, or 3 for the cup of all three, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [0, 1, 2, 3].map(() => this.level); this.rnd = rng(o.seed || 1); this.ev = []; this.pl = [0, 1, 2, 3].map(i => new Rider(i)); this.ctl = o.humans.map((team, i) => ({ n: i + 1, team, cur: this.pl[team], in: typeof newIn === 'function' ? newIn() : blank() })); for (const c of this.ctl) c.cur.human = true; let u = 0; for (const P of this.pl) P.off = P.human ? 1 : [1, 1.25, 1.5, 1.8][u++];
    this.order = o.slide === 3 ? [0, 1, 2] : [o.slide || 0]; this.score = [0, 0, 0, 0]; this.golds = [0, 0, 0, 0]; this.res = []; this.t = 0; this.at = 0; this.winner = -1; this.stats = this.pl.map(() => ({ rings: 0, outs: 0 })); this.begin();
  }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  begin() { this.S = new Slide(this.order[this.at], this.rnd); this.clock = 0; this.home = 0; this.left = 0; this.n = 4; const o = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } this.pl.forEach((P, i) => P.reset(o[i])); this.go('ready'); this.emit('slide', { S: this.S }); }
  input(P) { const c = this.ctl.find(c => c.cur === P); return c && c.in; }
  tick() {
    this.t += STEP; this.pt += STEP;
    if (this.phase === 'ready') { const n = Math.ceil(3.6 - this.pt); if (n !== this.n && n > 0 && n < 4) { this.n = n; this.emit('count', { n }); } if (this.pt >= 3.6) { this.go('live'); this.emit('go'); } return; }
    if (this.phase === 'over') return; for (const P of this.pl) this.move(P); this.bump(); for (const D of this.S.ducks) if (D.t > 0) D.t -= STEP;
    if (this.phase === 'live') { this.clock += STEP; const H = this.ctl.length ? this.ctl.map(c => c.cur) : this.pl; if (H.every(P => P.st === 'done')) this.left += STEP; if (this.home === SIDE || this.left > 4 || this.clock > 150) this.close(); }
    else if (this.pt > 4.2) { if (this.at + 1 < this.order.length) { this.at++; this.begin(); } else { this.winner = this.table()[0]; this.go('over'); this.emit('over'); } }
  }
  rank() { return [0, 1, 2, 3].sort((a, b) => { const A = this.pl[a], B = this.pl[b]; return A.place && B.place ? A.place - B.place : A.place ? -1 : B.place ? 1 : B.s - A.s; }); }
  table() { const L = this.res.length ? this.res[this.res.length - 1].rank : [0, 1, 2, 3]; return [0, 1, 2, 3].sort((a, b) => this.score[b] - this.score[a] || this.golds[b] - this.golds[a] || L.indexOf(a) - L.indexOf(b)); }
  close() { const r = this.rank(); for (const t of r) { const P = this.pl[t]; if (!P.time) P.time = this.clock + Math.max(0, this.S.end - P.s) / 16; } r.forEach((t, i) => { this.score[t] += POINTS[i]; }); this.golds[r[0]]++; this.res.push({ rank: r, times: this.pl.map(P => P.time), S: this.S }); this.go('end'); this.emit('result', { rank: r }); }
  move(P) {
    const S = this.S, I = this.input(P) || this.think(P); P.t += STEP; if (P.cool > 0) P.cool -= STEP; if (P.hot > 0) P.hot -= STEP; P.boost = Math.max(0, P.boost - STEP * 3); P.spin *= 1 - STEP * 2.2; if (P.slip > 0) P.slip -= STEP;
    if (P.st === 'wait') { if (I.ap && !P.pushed && this.clock < 0.6) { P.pushed = true; const q = clamp(1 - this.clock / 0.45, 0, 1); P.v = 7 + 5 * q; P.fuel = Math.min(1, P.fuel + 0.2 * q); P.st = 'ride'; P.t = 0; this.emit('push', { P, q }); } else if (this.clock >= 0.6) { P.st = 'ride'; P.t = 0; P.v = 6; } return; }
    // over the rim: a second and a half in the air, then back into the middle
    if (P.st === 'out') { P.s += 4 * STEP; if (P.t > 1.5) { P.st = 'ride'; P.t = 0; P.q = 0; P.w = 0; P.v = 9; P.h = 1.6; P.u = 0; P.slip = 0; this.emit('back', { P }); } return; }
    const k = S.at(S.turn, P.s), sl = S.at(S.slope, P.s), open = S.at(S.open, P.s), air = P.h > 0.02, x = P.st === 'done' ? 0 : I.x; P.lean += (x - P.lean) * STEP * 9;
    // round the pipe: gravity, the turn's throw, the lean, and water that damps it all
    let a = -GRAV / RAD * Math.sin(P.q) - k * P.v * P.v / RAD * Math.cos(P.q); if (air) a *= 0.35; a += x * (air ? 1.2 : P.slip > 0 ? 2 : 6.2); P.w += (a - P.w * (air ? 0.4 : 1.5)) * STEP; P.q += P.w * STEP;
    if (open > 2.6) { if (P.q > Math.PI) P.q -= TAU; else if (P.q < -Math.PI) P.q += TAU; } else { const L = open - 0.06, side = P.q > 0 ? 1 : -1; if (Math.abs(P.q) > L) { if (P.w * side > 1.45 && P.st !== 'done' && !air) { P.st = 'out'; P.t = 0; P.side = side; P.h = 0; P.outs++; P.boost = 0; this.stats[P.team].outs++; this.emit('out', { P }); return; } P.q = side * L; if (P.w * side > 0) { P.w *= -0.4; P.v *= 0.985; } } }
    // the current carries, a boost pushes, high walls and slips cost
    const off = Math.abs(P.q - S.at(S.flow, P.s)), inn = off < 0.27 && !air && P.st !== 'done'; P.inn = inn; if (inn) P.fuel = Math.min(1, P.fuel + STEP * 0.085); const push = I.a && P.fuel > 0 && P.st === 'ride' && P.slip <= 0; if (push) { if (!P.on) this.emit('boost', { P }); P.fuel = Math.max(0, P.fuel - STEP * 0.42); P.boost = Math.min(1, P.boost + STEP * 9); } P.on = push;
    const top = (P.st === 'done' ? 5 : CRUISE * (0.72 + 0.28 * sl)) + (inn ? 3.2 : 0) + (P.hot > 0 ? 2.2 : 0) - Math.min(3.5, off * 2.4) + P.boost * 6.5; if (I.y > 0.5 && P.st === 'ride') P.v -= STEP * 9; P.v += (top - P.v) * STEP * (top > P.v ? 0.85 : P.st === 'done' ? 1.1 : 0.55); P.v = Math.max(2, P.v); const s0 = P.s; P.s += P.v * STEP;
    if (P.h > 0 || P.u > 0) { P.u -= GRAV * 1.25 * STEP; P.h += P.u * STEP; if (P.h <= 0) { P.h = 0; if (P.u < -3) this.emit('splash', { P, u: -P.u }); P.u = 0; } } for (const j of S.jumps) if (s0 < j && P.s >= j) { P.u = 3 + P.v * 0.19; P.h = 0.03; this.emit('jump', { P }); }
    if (P.st === 'done') return;
    for (const R of S.rings) if (Math.abs(R.s - P.s) < 0.75 && !(R.by & 1 << P.team) && Math.abs(R.q - P.q) < 0.3 && P.h < 1.3) { R.by |= 1 << P.team; P.rings++; this.stats[P.team].rings++; P.fuel = Math.min(1, P.fuel + 0.13); P.hot = Math.max(P.hot, 0.5); this.emit('ring', { P, R }); }
    for (const D of S.ducks) if (D.t <= 0 && Math.abs(D.s - P.s) < 0.7 && Math.abs(D.q - P.q) < 0.24 && P.h < 0.8) { D.t = 1.6; D.side = P.q > D.q ? -1 : 1; P.v *= 0.62; P.spin = 9 * -D.side; P.slip = 0.45; P.w += -D.side * 0.9; this.emit('duck', { P, D }); }
    if (I.bp && P.cool <= 0) { P.cool = 1; let hit = false; for (const O of this.pl) if (O !== P && O.st === 'ride' && Math.abs(O.s - P.s) < 2.4 && Math.abs(O.q - P.q) < 0.85 && Math.abs(O.h - P.h) < 1) { const d = O.q >= P.q ? 1 : -1; O.w += d * 2.5; O.v *= 0.86; O.slip = 0.35; O.spin = d * 6; P.w -= d * 0.5; hit = true; this.emit('shove', { P, O }); } if (!hit) this.emit('swing', { P }); }
    if (P.s >= S.end) { P.st = 'done'; P.t = 0; P.time = this.clock; P.place = ++this.home; this.emit('home', { P, place: P.place }); }
  }
  // rubber rings bounce off each other
  bump() { for (let i = 0; i < 3; i++) for (let j = i + 1; j < 4; j++) { const A = this.pl[i], B = this.pl[j]; if (A.st !== 'ride' || B.st !== 'ride' || Math.abs(A.h - B.h) > 0.9) continue; const ds = A.s - B.s, dq = (A.q - B.q) * RAD, d = Math.hypot(ds, dq); if (d > 1.25 || d < 1e-6) continue; const n = dq / d, m = ds / d, o = (1.25 - d) * 0.5; A.q += n * o / RAD; B.q -= n * o / RAD; A.s += m * o; B.s -= m * o; const rq = (A.w - B.w) * RAD * n + (A.v - B.v) * m; if (rq < 0) { A.w -= rq * n * 0.75 / RAD; B.w += rq * n * 0.75 / RAD; A.v -= rq * m * 0.6; B.v += rq * m * 0.6; if (rq < -1.2) this.emit('bump', { A, B }); } } }
  // ---------- the CPU: aims for the current a little ahead, picks up rings, goes round ducks
  norm() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  think(P) {
    const L = this.levels[P.team], Z = typeof L === 'object' ? L : LEVELS[L], I = P.in, S = this.S, B = P.brain || (P.brain = { t: 0, e: this.norm() * Z.err, duck: null, see: true, at: this.rnd() < Z.start / P.off ? 0.05 + this.rnd() * 0.2 : 9 }); I.ap = I.bp = I.br = I.ar = false; I.y = 0;
    if (P.st === 'wait') { I.x = 0; I.a = false; if (this.clock >= B.at) I.ap = true; return I; }
    B.t -= STEP; if (B.t <= 0) { B.t = 0.5 + this.rnd() * 0.5; B.e = this.norm() * Z.err * P.off; B.go = this.rnd() < Z.use; }
    const ahead = P.s + P.v * 0.4; let want = S.at(S.flow, ahead) + B.e; const D = S.ducks.find(d => d.t <= 0 && d.s > P.s + 0.5 && d.s < P.s + P.v * 0.95); if (D) { if (B.duck !== D) { B.duck = D; B.see = this.rnd() > Z.miss * P.off * 0.7; } if (B.see && Math.abs(want - D.q) < 0.42) want = D.q + (want >= D.q ? 0.44 : -0.44); }
    if (Z.rings && !D) { const R = S.rings.find(r => !(r.by & 1 << P.team) && r.s > P.s + 1 && r.s < P.s + P.v * 0.8); if (R && Math.abs(R.q - want) < Z.rings) want = R.q; }
    const lim = S.at(S.open, P.s + P.v * 0.3) < 2.6 ? 1.08 : 1.6; want = clamp(want, -lim, lim); const k = S.at(S.turn, P.s + P.v * 0.12), hold = GRAV / RAD * Math.sin(P.q) + k * P.v * P.v / RAD * Math.cos(P.q); I.x = clamp((hold * 0.85 + (want - P.q) * Z.gain - P.w * 2.6) / 6.2, -1, 1); if (Math.abs(I.x) < 0.12) I.x = 0;
    I.a = !!B.go && P.fuel > (P.on ? 0.02 : 0.4) && Math.abs(P.q - want) < 0.5; if (P.cool <= 0 && Z.shove && this.rnd() < Z.shove * STEP * 3) for (const O of this.pl) if (O !== P && O.st === 'ride' && Math.abs(O.s - P.s) < 2 && Math.abs(O.q - P.q) < 0.7) I.bp = true; return I;
  }
}
