// sim.js: pool. Balls that slide and roll, cushions, pockets, the rules of 8-ball and 9-ball, and a CPU that plans by trying shots
// Metres and seconds, no DOM. The cloth is the rectangle |x| <= L, |y| <= B with the middle at (0, 0). Ball 0 is the cue ball
const STEP = 1 / 120, SUB = 4, DT = STEP / SUB;
const L = 1.27, B = 0.635, R = 0.034;                    // half length, half width, ball radius (a little big, to read well on a phone)
const CM = 0.1, SM = 0.068;                              // how far the corner and side pockets cut into the rails
const SLIDE = 2.2, ROLL = 0.3, CUSH = 0.74, HITS = 0.965; // m/s²: friction while sliding, while rolling. Speed kept off a cushion, and by a ball
const VMAX = 6.2;
const POCK = [[-L - 0.012, -B - 0.012], [0, -B - 0.036], [L + 0.012, -B - 0.012], [-L - 0.012, B + 0.012], [0, B + 0.036], [L + 0.012, B + 0.012]], PR = [0.064, 0.056, 0.064, 0.064, 0.056, 0.064];
const JAWS = []; for (const s of [-1, 1]) for (const [x, y] of [[-L + CM, B], [-SM, B], [SM, B], [L - CM, B]]) JAWS.push([x, y * s]); for (const s of [-1, 1]) for (const y of [-B + CM, B - CM]) JAWS.push([s * L, y]);
// aim: spread of the angle in radians, pow: of the power. look: shots tried before choosing. next: does it plan the following shot
const LEVELS = [{ name: 'Easy', aim: 0.034, pow: 0.18, look: 4, next: 0 }, { name: 'Medium', aim: 0.0095, pow: 0.09, look: 12, next: 0.4 }, { name: 'Hard', aim: 0.0042, pow: 0.05, look: 26, next: 1 }, { name: 'Expert', aim: 0.0022, pow: 0.03, look: 44, next: 1.2 }];
// the players walk round the table on a rectangle outside it. s: how far along it from the corner (-WX, -WY)
const WX = L + 0.52, WY = B + 0.52, ROUND = 4 * (WX + WY), WALK = 1.7;
function rimAt(s, o) { s = (s % ROUND + ROUND) % ROUND; const a = 2 * WX, b = 2 * WY; if (s < a) { o.x = s - WX; o.y = -WY; o.hx = 1; o.hy = 0; } else if ((s -= a) < b) { o.x = WX; o.y = s - WY; o.hx = 0; o.hy = 1; } else if ((s -= b) < a) { o.x = WX - s; o.y = WY; o.hx = -1; o.hy = 0; } else { s -= a; o.x = -WX; o.y = WY - s; o.hx = 0; o.hy = -1; } if (o.v < 0) { o.hx = -o.hx; o.hy = -o.hy; } }
function rimFrom(x, y, u, v) { const tx = u > 0 ? (WX - x) / u : u < 0 ? (-WX - x) / u : 1e9, ty = v > 0 ? (WY - y) / v : v < 0 ? (-WY - y) / v : 1e9; if (tx < ty) { const q = y + v * tx; return u > 0 ? 2 * WX + q + WY : 4 * WX + 2 * WY + WY - q; } const q = x + u * ty; return v < 0 ? q + WX : 2 * WX + 2 * WY + WX - q; }
const rimGap = (a, b) => { let d = (b - a) % ROUND; if (d > ROUND / 2) d -= ROUND; if (d < -ROUND / 2) d += ROUND; return d; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const powV = p => 0.35 + (VMAX - 0.35) * Math.pow(p, 1.5);

// ---------- the table: n balls in flat arrays, so that the CPU can copy it cheaply. (vx, vy): speed, (sx, sy): what the ball would do if it rolled
class Table {
  constructor(n) { this.n = n; for (const k of ['x', 'y', 'vx', 'vy', 'sx', 'sy']) this[k] = new Float64Array(n); this.on = new Uint8Array(n).fill(1); this.first = -1; this.pots = []; this.rails = 0; this.ev = null; }
  copy(o) { for (const k of ['x', 'y', 'vx', 'vy', 'sx', 'sy', 'on']) this[k].set(o[k]); this.first = -1; this.pots.length = 0; this.rails = 0; return this; }
  strike(a, p, spin) { const v = powV(p); this.vx[0] = Math.cos(a) * v; this.vy[0] = Math.sin(a) * v; const s = spin > 0 ? 1.25 : spin < 0 ? -0.95 : 0.15; this.sx[0] = this.vx[0] * s; this.sy[0] = this.vy[0] * s; this.first = -1; this.pots.length = 0; this.rails = 0; }
  moving() { for (let i = 0; i < this.n; i++) if (this.on[i] && (this.vx[i] || this.vy[i])) return true; return false; }
  sub() {
    const { n, x, y, vx, vy, sx, sy, on } = this;
    for (let i = 0; i < n; i++) {
      if (!on[i]) continue; let a = vx[i], b = vy[i]; if (!a && !b && !sx[i] && !sy[i]) continue; const ux = a - sx[i], uy = b - sy[i], u = Math.hypot(ux, uy);
      if (u > 0.02) { const q = Math.min(1, SLIDE * DT * 3.5 / u); vx[i] -= ux * q / 3.5; vy[i] -= uy * q / 3.5; sx[i] += ux * q * 2.5 / 3.5; sy[i] += uy * q * 2.5 / 3.5; }
      else { const v = Math.hypot(a, b), q = v < ROLL * DT * 1.5 ? 0 : 1 - ROLL * DT / v; vx[i] = sx[i] = a * q; vy[i] = sy[i] = b * q; }
      x[i] += vx[i] * DT; y[i] += vy[i] * DT;
    }
    for (let i = 0; i < n; i++) {
      if (!on[i]) continue; const still = !vx[i] && !vy[i]; for (let j = i + 1; j < n; j++) {
        if (!on[j] || still && !vx[j] && !vy[j]) continue; const dx = x[j] - x[i]; if (dx > 2 * R || dx < -2 * R) continue; const dy = y[j] - y[i], d2 = dx * dx + dy * dy; if (d2 >= 4 * R * R || !d2) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * R - d) / 2 + 1e-6; x[i] -= nx * o; y[i] -= ny * o; x[j] += nx * o; y[j] += ny * o; const v = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny; if (v <= 0) continue;
        const k = v * (1 + HITS) / 2; vx[i] -= nx * k; vy[i] -= ny * k; vx[j] += nx * k; vy[j] += ny * k; if (i === 0 && this.first < 0) this.first = j; if (this.ev) this.ev.push({ k: 'hit', v, x: x[i] + nx * R, y: y[i] + ny * R });
      }
      if (!vx[i] && !vy[i]) continue; const ax = Math.abs(x[i]), ay = Math.abs(y[i]); if (ax < L - R - 0.001 && ay < B - R - 0.001) continue;
      for (let p = 0; p < 6; p++) if (Math.hypot(x[i] - POCK[p][0], y[i] - POCK[p][1]) < PR[p] || p === 5 && (ax > L + 0.03 || ay > B + 0.05)) { let q = p; if (p === 5) for (let m = 0, e = 9; m < 6; m++) { const f = Math.hypot(x[i] - POCK[m][0], y[i] - POCK[m][1]); if (f < e) { e = f; q = m; } } on[i] = 0; if (this.ev) this.ev.push({ k: 'pot', i, p: q, x: x[i], y: y[i], v: Math.hypot(vx[i], vy[i]) }); vx[i] = vy[i] = sx[i] = sy[i] = 0; this.pots.push(i); break; }
      if (!on[i]) continue;
      // straight cushions between the pocket mouths, then the points at the mouths
      if (ay > B - R && (ax > SM && ax < L - CM) && y[i] * vy[i] > 0) this.rail(i, 0, Math.sign(y[i])); if (ax > L - R && ay < B - CM && x[i] * vx[i] > 0) this.rail(i, Math.sign(x[i]), 0);
      for (const J of JAWS) { const dx = x[i] - J[0], dy = y[i] - J[1], d = Math.hypot(dx, dy); if (d >= R || !d) continue; const nx = dx / d, ny = dy / d; x[i] += nx * (R - d); y[i] += ny * (R - d); const v = vx[i] * nx + vy[i] * ny; if (v < 0) { vx[i] -= nx * v * 1.6; vy[i] -= ny * v * 1.6; sx[i] = vx[i]; sy[i] = vy[i]; } }
    }
  }
  rail(i, nx, ny) { const { x, y, vx, vy, sx, sy } = this, v = Math.abs(vx[i] * nx + vy[i] * ny); if (nx) { x[i] = nx * (L - R); vx[i] *= -CUSH; vy[i] *= 0.93; sx[i] *= -0.35; } else { y[i] = ny * (B - R); vy[i] *= -CUSH; vx[i] *= 0.93; sy[i] *= -0.35; } this.rails++; if (this.ev) this.ev.push({ k: 'rail', v, x: x[i], y: y[i] }); }
  settle(max = 14) { for (let t = 0; t < max / DT; t++) { this.sub(); if (!(t & 15) && !this.moving()) break; } return this; }
  free(i, X, Y) { if (Math.abs(X) > L - R - 0.004 || Math.abs(Y) > B - R - 0.004) return false; for (let j = 0; j < this.n; j++) if (j !== i && this.on[j] && Math.hypot(this.x[j] - X, this.y[j] - Y) < 2 * R + 0.002) return false; return true; }
  // is the straight way from (x0, y0) to (x1, y1) clear for a ball, but for balls a and b
  clear(x0, y0, x1, y1, a, b) { const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < 1e-6) return true; const ux = dx / d, uy = dy / d; for (let j = 0; j < this.n; j++) { if (!this.on[j] || j === a || j === b) continue; const px = this.x[j] - x0, py = this.y[j] - y0, t = px * ux + py * uy; if (t < 0 || t > d + R) continue; if (Math.abs(px * uy - py * ux) < 2 * R * 0.99) return false; } return true; }
}
// the first thing a ball sent from the cue ball at angle a meets: {t, ball (or -1), x, y, and for a ball the way it goes}
function ray(T, a, out) {
  const ux = Math.cos(a), uy = Math.sin(a), x0 = T.x[0], y0 = T.y[0]; let t = 9, b = -1; for (let j = 1; j < T.n; j++) { if (!T.on[j]) continue; const px = T.x[j] - x0, py = T.y[j] - y0, f = px * ux + py * uy, s = Math.abs(px * uy - py * ux); if (f <= 0 || s >= 2 * R) continue; const e = f - Math.sqrt(4 * R * R - s * s); if (e < t) { t = Math.max(0, e); b = j; } }
  const tx = ux ? ((ux > 0 ? L - R : R - L) - x0) / ux : 9, ty = uy ? ((uy > 0 ? B - R : R - B) - y0) / uy : 9, w = Math.max(0, Math.min(tx, ty)); if (w < t) { t = w; b = -1; } out.t = t; out.ball = b; out.x = x0 + ux * t; out.y = y0 + uy * t; if (b >= 0) { const nx = (T.x[b] - out.x) / (2 * R), ny = (T.y[b] - out.y) / (2 * R), c = ux * nx + uy * ny; out.nx = nx; out.ny = ny; out.cut = c; out.cx = ux - nx * c; out.cy = uy - ny * c; } return out;
}
const lowest = T => { for (let i = 1; i < T.n; i++) if (T.on[i]) return i; return -1; };
class Match {
  // o: { people: how many of the two are people (0, 1, 2), level, levels, nine: 9-ball, to: frames to win, seed, assist }
  constructor(o) {
    this.o = o; this.nine = !!o.nine; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.rnd = rng(o.seed || 1); this.ev = []; this.people = [o.people > 0, o.people > 1]; this.to = o.to || 1; this.score = [0, 0]; this.t = 0; this.winner = -1; this.stats = { shots: [0, 0], pots: [0, 0], fouls: [0, 0], best: [0, 0] };
    this.ctl = o.people ? [{ team: 0, n: 1, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }] : []; this.T = new Table(this.nine ? 10 : 16); this.T.ev = this.ev; this.S = new Table(this.T.n); this.hit = { t: 0, ball: -1, x: 0, y: 0, nx: 0, ny: 0, cx: 0, cy: 0, cut: 0 }; this.breaker = this.rnd() < 0.5 ? 0 : 1; this.pl = [0, 1].map(t => ({ s: t ? ROUND * 0.62 : ROUND * 0.9, v: 0, to: 0, x: 0, y: 0, hx: 1, hy: 0 })); this.rack();
  }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  rack() {
    const T = this.T, d = 2 * R + 0.0006, x0 = L * 0.5, put = (i, r, c) => { T.x[i] = x0 + r * d * 0.8662; T.y[i] = (c - r / 2) * d; }; T.on.fill(1); for (const k of ['vx', 'vy', 'sx', 'sy']) T[k].fill(0); const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = this.rnd() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    if (this.nine) { const s = [[0, 0], [1, 0], [1, 1], [2, 0], [2, 2], [3, 0], [3, 1], [4, 0]], cells = [[1, 0], [1, 1], [2, 0], [2, 2], [3, 0.5], [3, 1.5], [3, 2.5]], rest = mix([2, 3, 4, 5, 6, 7, 8]); T.x[1] = x0; T.y[1] = 0; T.x[9] = x0 + 2 * d * 0.8662; T.y[9] = 0; const C = [[1, 0], [1, 1], [2, 0], [2, 2], [3, 1], [3, 2], [4, 2]]; rest.forEach((b, i) => put(b, C[i][0], C[i][1])); }
    else { const a = mix([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]); let n = 0; for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++) put(r === 2 && c === 1 ? 8 : a[n++], r, c); }
    for (let i = 1; i < T.n; i++) { T.x[i] += (this.rnd() - 0.5) * 0.0004; T.y[i] += (this.rnd() - 0.5) * 0.0004; } T.x[0] = -L * 0.5; T.y[0] = 0; this.turn = this.breaker; this.group = [0, 0]; this.first = true; this.run = 0; this.scoreT = 0; this.ready(false);
  }
  // group: 1 solids, 2 stripes, 0 not decided
  kind(i) { return i < 8 ? 1 : i > 8 ? 2 : 3; }
  left(t) { const g = this.group[t]; let n = 0; for (let i = 1; i < this.T.n; i++) if (this.T.on[i] && (this.nine || (g ? this.kind(i) === g : i !== 8))) n++; return n; }
  // may player t hit ball i first
  legal(t, i, T = this.T) { if (this.nine) return i === lowest(T); const g = this.group[t]; if (!g) return i !== 8; let own = 0; for (let j = 1; j < 16; j++) if (T.on[j] && this.kind(j) === g) own++; return own ? this.kind(i) === g : i === 8; }
  ready(place) { this.phase = place ? 'place' : 'aim'; this.pt = 0; this.pow = 0; this.charge = -1; this.spin = 0; this.plan = null; this.wait = 0.5; const T = this.T; if (place) { T.on[0] = 1; T.vx[0] = T.vy[0] = T.sx[0] = T.sy[0] = 0; let x = -L * 0.5, y = 0, n = 0; while (!T.free(0, x, y) && n++ < 400) { x = (this.rnd() * 2 - 1) * (L - 0.1); y = (this.rnd() * 2 - 1) * (B - 0.1); } T.x[0] = x; T.y[0] = y; } this.aimAt(); }
  // start by pointing at the nearest ball one may hit
  aimAt() { const T = this.T; let b = -1, bd = 9; for (let i = 1; i < T.n; i++) if (T.on[i] && this.legal(this.turn, i)) { const d = Math.hypot(T.x[i] - T.x[0], T.y[i] - T.y[0]) + (T.clear(T.x[0], T.y[0], T.x[i], T.y[i], 0, i) ? 0 : 3); if (d < bd) { bd = d; b = i; } } this.a = b > 0 ? Math.atan2(T.y[b] - T.y[0], T.x[b] - T.x[0]) : 0; this.va = 0; }
  human() { return this.people[this.turn]; }
  // whoever shoots goes to stand behind the cue ball, the other one keeps out of the way
  walk() {
    const T = this.T, A = this.pl[this.turn], O = this.pl[1 - this.turn], a = this.plan && this.plan.go != null ? this.plan.go : this.a; if ((this.phase === 'aim' || this.phase === 'place') && T.on[0]) A.to = rimFrom(T.x[0], T.y[0], -Math.cos(a), -Math.sin(a)); const g = rimGap(A.to, O.to); if (Math.abs(g) < 1.15) O.to = A.to + (g < 0 ? -1.5 : 1.5);
    for (const P of this.pl) { const d = rimGap(P.s, P.to), w = clamp(d * 3.2, -WALK, WALK); P.v += clamp(w - P.v, -5 * STEP, 5 * STEP); if (Math.abs(d) < 0.02 && Math.abs(P.v) < 0.1) P.v = 0; P.s += P.v * STEP; rimAt(P.s, P); }
  }
  // ---------- people
  control(c) {
    const I = c.in, T = this.T; if (this.phase === 'place') { const x = T.x[0] + I.x * 0.7 * STEP, y = T.y[0] + I.y * 0.7 * STEP; this.moveCue(x, y); if (I.ap && !this.placing) { this.phase = 'aim'; this.pt = 0; this.charge = -1; this.aimAt(); this.emit('set'); } return; }
    if (this.charge < 0) { const w = I.x * 1.5 + I.y * 0.12; if (!w) this.va = 0; else { if (this.va * w < 0) this.va = 0; this.va += (w - this.va) * Math.min(1, STEP * (Math.abs(this.va) < 0.1 ? 1.2 : 1.8)); this.va = clamp(this.va, -Math.abs(w), Math.abs(w)); this.a += this.va * STEP; } if (I.bp) { this.spin = this.spin === 0 ? 1 : this.spin === 1 ? -1 : 0; this.emit('spin'); } if (I.ap && this.pt > 0.1) { this.charge = 0; } return; }
    if (I.bp) { this.charge = -1; this.pow = 0; return; } this.a += (I.x * 0.1 + I.y * 0.03) * STEP; this.charge += STEP; const u = this.charge / 1.15 % 2; this.pow = u < 1 ? u : 2 - u; if (!I.a) this.shoot(this.a, Math.max(0.03, this.pow), this.spin);
  }
  moveCue(x, y) { const T = this.T; x = clamp(x, R - L + 0.005, L - R - 0.005); y = clamp(y, R - B + 0.005, B - R - 0.005); if (T.free(0, x, y)) { T.x[0] = x; T.y[0] = y; } else if (T.free(0, x, T.y[0])) T.x[0] = x; else if (T.free(0, T.x[0], y)) T.y[0] = y; }
  shoot(a, p, spin) { this.T.strike(a, p, spin); this.stats.shots[this.turn]++; this.phase = 'roll'; this.pt = 0; this.charge = -1; this.shotP = p; this.emit('cue', { v: p, x: this.T.x[0], y: this.T.y[0] }); }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; this.walk(); if (this.phase === 'over') return; const T = this.T;
    if (this.phase === 'roll') { for (let i = 0; i < SUB; i++) T.sub(); if (this.pt > 0.2 && !T.moving() || this.pt > 25) { T.vx.fill(0); T.vy.fill(0); T.sx.fill(0); T.sy.fill(0); this.judge(); } return; }
    if (this.phase === 'won') { if (this.pt > 2.4) { if (this.score[this.last] >= this.to) { this.phase = 'over'; this.winner = this.last; this.emit('over'); } else { this.breaker = 1 - this.breaker; this.rack(); this.emit('rack'); } } return; }
    if (this.human()) { if (this.ctl[0]) this.control(this.ctl[0]); } else this.cpu();
  }
  // ---------- the rules, once everything has stopped
  judge() {
    const T = this.T, t = this.turn, pots = T.pots.slice(), cue = pots.includes(0), balls = pots.filter(i => i), f = T.first; let foul = cue ? 'Cue ball down' : f < 0 ? 'No ball hit' : '', on = this.first; this.first = false; const before = new Table(T.n); before.on.set(T.on); for (const i of balls) before.on[i] = 1; if (!foul && !this.legal(t, f, before)) foul = 'Wrong ball first'; this.stats.pots[t] += balls.length; this.balls = balls.length;
    if (this.nine) { if (balls.includes(9)) { if (!foul) return this.frame(t, 'The nine is down'); T.on[9] = 1; this.spot(9); } }
    else if (balls.includes(8)) { if (on) { T.on[8] = 1; this.spot(8); } else { const g = this.group[t]; let own = 0; for (let j = 1; j < 16; j++) if (before.on[j] && this.kind(j) === g) own++; const good = !foul && g && !own; return this.frame(good ? t : 1 - t, good ? 'The eight is down' : foul && g && !own ? 'Foul on the eight' : 'The eight went too soon'); } }
    let keep = false; if (!foul && !this.nine) { if (!this.group[t] && !on) { const q = balls.find(i => i !== 8); if (q) { this.group[t] = this.kind(q); this.group[1 - t] = 3 - this.group[t]; this.emit('group', { t, g: this.group[t] }); } } keep = balls.some(i => i !== 8 && (!this.group[t] || this.kind(i) === this.group[t])); } else if (!foul) keep = balls.length > 0;
    if (foul) { this.stats.fouls[t]++; this.emit('foul', { t, why: foul }); } if (keep) { this.run += balls.length; this.stats.best[t] = Math.max(this.stats.best[t], this.run); this.emit('keep', { t, n: balls.length }); } else { this.turn = 1 - t; this.run = 0; if (!foul) this.emit('turn', { t: this.turn }); } if (cue) T.on[0] = 0; this.ready(!!foul);
  }
  spot(i) { const T = this.T; let x = L * 0.5; T.vx[i] = T.vy[i] = T.sx[i] = T.sy[i] = 0; while (!T.free(i, x, 0) && x < L - R - 0.01) x += 0.01; while (!T.free(i, x, 0) && x > 0) x -= 0.01; T.x[i] = x; T.y[i] = 0; }
  frame(t, why) { this.score[t]++; this.last = t; this.phase = 'won'; this.pt = 0; this.emit('frame', { t, why }); }
  // ---------- the CPU: list the shots that could work, try the best ones on a copy of the table, a few each step, then play the best with a shaky hand
  shots(T, t) {
    const out = [], x0 = T.x[0], y0 = T.y[0]; for (let i = 1; i < T.n; i++) { if (!T.on[i] || !this.legal(t, i, T)) continue; for (let p = 0; p < 6; p++) {
      const side = p === 1 || p === 4, px = POCK[p][0] * (side ? 1 : 0.985), py = POCK[p][1] * (side ? 0.99 : 0.97), dx = px - T.x[i], dy = py - T.y[i], d = Math.hypot(dx, dy), gx = T.x[i] - dx / d * 2 * R, gy = T.y[i] - dy / d * 2 * R; if (Math.abs(gx) > L - R || Math.abs(gy) > B - R) continue; const ax = gx - x0, ay = gy - y0, e = Math.hypot(ax, ay), cut = (ax * dx + ay * dy) / (e * d); if (cut < 0.22 || side && Math.abs(dy) / d < 0.45) continue;
      if (!T.clear(T.x[i], T.y[i], px, py, i, 0) || !T.clear(x0, y0, gx, gy, 0, i)) continue; out.push({ a: Math.atan2(ay, ax), i, p, d, e, cut, ease: cut * cut / ((0.25 + d) * (0.5 + e)) * (side ? 0.7 : 1) }); } } return out.sort((a, b) => b.ease - a.ease);
  }
  need(q) { return clamp(Math.pow((Math.sqrt(2 * ROLL * (q.d + 0.35)) / Math.max(0.25, q.cut) + 0.6 + q.e * 0.35 - 0.35) / (VMAX - 0.35), 1 / 1.5), 0.12, 0.9); }
  cpu() {
    const T = this.T, V = LEVELS[this.levels[this.turn]]; if (this.wait > 0) { this.wait -= STEP; if (this.wait > 0) return; }
    if (this.phase === 'place') { let b = null, bs = -1; for (let n = 0; n < 40; n++) { const x = (this.rnd() * 2 - 1) * (L - 0.12), y = (this.rnd() * 2 - 1) * (B - 0.12); if (!T.free(0, x, y)) continue; const ox = T.x[0], oy = T.y[0]; T.x[0] = x; T.y[0] = y; const s = this.shots(T, this.turn)[0]; T.x[0] = ox; T.y[0] = oy; const v = s ? s.ease : 0; if (v > bs) { bs = v; b = [x, y]; } } if (b) { T.x[0] = b[0]; T.y[0] = b[1]; } this.phase = 'aim'; this.pt = 0; this.wait = 0.5; this.emit('set'); this.aimAt(); return; }
    if (!this.plan) {
      const P = this.plan = { list: [], n: 0, best: null, bs: -1e9 }; if (this.first) P.best = { a: Math.atan2(-T.y[0], T.x[1] - T.x[0]) + this.gauss() * 0.004, p: 0.97, s: 0 }; else {
        const c = this.shots(T, this.turn), q = Math.max(2, V.look / 4 | 0); for (const s of c.slice(0, q)) for (const [k, sp] of [[1, 0], [1.25, V.next ? 1 : 0], [1.05, V.next ? -1 : 0], [1.55, 0]]) if (P.list.length < V.look) P.list.push({ a: s.a, p: Math.min(1, this.need(s) * k), s: sp, w: 1 });
        for (let n = 0, m = Math.max(4, V.look * 0.6); n < m; n++) { const own = []; for (let i = 1; i < T.n; i++) if (T.on[i] && this.legal(this.turn, i)) own.push(i); const i = own[this.rnd() * own.length | 0]; if (!i) break; let x = T.x[i], y = T.y[i]; if (n & 1) { const s = this.rnd() < 0.5 ? 1 : -1; if (this.rnd() < 0.5) y = s * 2 * (B - R) - y; else x = s * 2 * (L - R) - x; } P.list.push({ a: Math.atan2(y - T.y[0], x - T.x[0]) + (this.rnd() - 0.5) * 0.08, p: 0.35 + this.rnd() * 0.35, s: 0, w: 0 }); } } return; }
    const P = this.plan; if (P.n < P.list.length) { const s = P.list[P.n++], v = this.value(s, V); if (v > P.bs) { P.bs = v; P.best = s; } return; }
    const s = P.best || { a: this.a, p: 0.4, s: 0 }; if (P.go == null) { P.go = s.a + this.gauss() * V.aim; P.t = 0; P.a0 = this.a; let d = P.go - P.a0; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; P.d = d; P.p = clamp(s.p * (1 + this.gauss() * V.pow), 0.05, 1); this.spin = s.s; }
    if (P.t < 0.7 && Math.abs(rimGap(this.pl[this.turn].s, this.pl[this.turn].to)) > 0.25 && P.t > 0.45) return;   // turns the cue while walking up, shoots only once it is there
    P.t += STEP; const u = Math.min(1, P.t / 0.7); this.a = P.a0 + P.d * (1 - (1 - u) ** 3); if (P.t > 0.8) { this.pow = Math.min(P.p, (P.t - 0.8) / 0.5 * P.p); this.charge = this.pow; } if (P.t > 1.4) { this.charge = -1; this.shoot(P.go, P.p, s.s); }
  }
  // what a shot does on a copy of the table, in points
  value(s, V) {
    const S = this.S.copy(this.T), t = this.turn; S.strike(s.a, s.p, s.s); S.settle(9); const f = S.first; let v = 0; if (f < 0 || !this.legal(t, f) || !S.on[0]) v -= 6; const g = this.group[t]; for (const i of S.pots) { if (!i) continue; if (this.nine) v += i === 9 ? v < 0 ? -1 : 20 : 3; else if (i === 8) v += v >= 0 && this.legal(t, 8) ? 20 : -30; else v += !g || this.kind(i) === g ? 3 : -1.2; }
    if (V.next && v > 0 && S.on[0]) { const q = this.shots(S, t)[0]; v += V.next * (q ? Math.min(2.4, q.ease * 1.6) : -1); } else if (V.next && v > -5 && S.on[0]) { const q = this.shots(S, 1 - t)[0]; v -= V.next * (q ? Math.min(1.5, q.ease) : -0.5); } return v + s.w * 0.4 - s.p * 0.3;
  }
}
