// sim.js: curling. Stones that slow down and curl, sweeping, the ends and their scores, and a CPU that plans by trying stones on a copy
// LEVELS: how far off aim (m at the tee), weight and the eye for the stone's speed are, how many stones are thought about, how keenly they sweep
// Metres and seconds, no DOM. x along the sheet from the release (0) to the tee (TEE), y across it (down the screen), the middle at 0
const STEP = 1 / 120, TEE = 22, HOG = 15.6, BACK = TEE + 1.83, SIDE = 2.25, SR = 0.19, RINGS = [1.83, 1.22, 0.61, 0.17], HOUSE = 1.83;
const FR = 0.42, CURL = 0.047, SWF = 0.8, SWC = 0.5;    // slowing in m/s², curl, and what is left of both under a broom
const V0 = 3.35, VP = 2.45, STONES = 4, SLIDE = 1.15;                 // speed at no weight and what full weight adds. Stones per team in an end
const LEVELS = [{ name: 'Easy', aim: 0.17, pow: 0.05, eye: 0.03, look: 8, sweep: 0.35 }, { name: 'Medium', aim: 0.1, pow: 0.024, eye: 0.022, look: 20, sweep: 0.85 }, { name: 'Hard', aim: 0.06, pow: 0.014, eye: 0.013, look: 34, sweep: 1, deep: 5 }, { name: 'Expert', aim: 0.014, pow: 0.0045, eye: 0.004, look: 44, sweep: 1, deep: 8, fine: 40 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const speedOf = p => V0 + VP * p, weightFor = d => (Math.sqrt(2 * FR * d) - V0) / VP;   // weight that stops after d metres
class Sheet {
  constructor() { const n = STONES * 2; this.n = n; for (const k of ['x', 'y', 'vx', 'vy']) this[k] = new Float64Array(n); this.on = new Uint8Array(n); this.team = new Uint8Array(n); this.cur = -1; this.w = 0; this.sweep = false; this.ev = null; this.hit = false; }
  copy(o) { for (const k of ['x', 'y', 'vx', 'vy', 'on', 'team']) this[k].set(o[k]); this.cur = o.cur; this.w = o.w; this.sweep = false; this.hit = o.hit; return this; }
  // throw stone i for team t at the broom y = b on the tee line, curling to w (-1 up the screen, 1 down)
  launch(i, t, b, p, w) { const v = speedOf(p), d = Math.hypot(TEE, b); this.x[i] = this.y[i] = 0; this.vx[i] = v * TEE / d; this.vy[i] = v * b / d; this.on[i] = 1; this.team[i] = t; this.cur = i; this.w = w; this.sweep = false; this.hit = false; }
  moving() { for (let i = 0; i < this.n; i++) if (this.on[i] && (this.vx[i] || this.vy[i])) return true; return false; }
  step(dt) {
    const { n, x, y, vx, vy, on, cur } = this;
    for (let i = 0; i < n; i++) {
      if (!on[i] || !vx[i] && !vy[i]) continue; const v = Math.hypot(vx[i], vy[i]), sw = i === cur && this.sweep, nv = v - FR * (sw ? SWF : 1) * dt; if (nv <= 0.004) { vx[i] = vy[i] = 0; continue; }
      let a = vx[i] / v, b = vy[i] / v; if (i === cur && !this.hit) { const q = this.w * CURL * (sw ? SWC : 1) * dt / (v + 0.5), t = a; a -= b * q; b += t * q; } vx[i] = a * nv; vy[i] = b * nv; x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      if (Math.abs(y[i]) > SIDE - SR || x[i] > BACK + SR) { on[i] = 0; vx[i] = vy[i] = 0; if (this.ev) this.ev.push({ k: 'gone', i, x: x[i], y: y[i] }); }
    }
    for (let i = 0; i < n; i++) if (on[i]) for (let j = i + 1; j < n; j++) {
      if (!on[j] || !vx[i] && !vy[i] && !vx[j] && !vy[j]) continue; const dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy; if (d2 >= 4 * SR * SR || !d2) continue; const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * SR - d) / 2 + 1e-6; x[i] -= nx * o; y[i] -= ny * o; x[j] += nx * o; y[j] += ny * o; const v = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny; if (v <= 0) continue; const k = v * 0.97; vx[i] -= nx * k; vy[i] -= ny * k; vx[j] += nx * k; vy[j] += ny * k; if (i === cur || j === cur) this.hit = true; if (this.ev) this.ev.push({ k: 'hit', v, x: x[i] + nx * SR, y: y[i] + ny * SR });
    }
  }
  // the thrown stone has to pass the hog line, unless it hit something
  settle(dt = 1 / 60) { for (let i = 0; i < 1800 && this.moving(); i++) this.step(dt); this.tidy(); return this; }
  tidy() { const c = this.cur; if (c >= 0 && this.on[c] && this.x[c] < HOG + SR && !this.hit) { this.on[c] = 0; return true; } return false; }
  dist(i) { return Math.hypot(this.x[i] - TEE, this.y[i]); }
  // who lies closest and with how many: positive for team 0
  count() { const b = [9, 9]; for (let i = 0; i < this.n; i++) if (this.on[i]) { const d = this.dist(i); if (d < HOUSE + SR && d < b[this.team[i]]) b[this.team[i]] = d; } if (b[0] === 9 && b[1] === 9) return 0; const t = b[0] < b[1] ? 0 : 1; let k = 0; for (let i = 0; i < this.n; i++) if (this.on[i] && this.team[i] === t && this.dist(i) < Math.min(HOUSE + SR, b[1 - t])) k++; return t ? -k : k; }
}
const TMP = new Sheet();
class Match {
  // o: { people: 0, 1 or 2, level, levels, ends, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.rnd = rng(o.seed || 1); this.ev = []; this.people = [o.people > 0, o.people > 1]; this.ends = o.ends || 2; this.end = 0; this.score = [0, 0]; this.log = []; this.t = 0; this.pt = 0; this.winner = -1; this.stats = { good: [0, 0], swept: [0, 0], best: 0 };
    this.ctl = o.people ? [{ team: 0, n: 1, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }] : []; this.S = new Sheet(); this.S.ev = this.ev; this.C = new Sheet(); this.before = new Sheet(); this.hammer = this.rnd() < 0.5 ? 0 : 1; this.b = 0; this.w = 1; this.startEnd();
  }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  // the team with the last stone of the end throws second
  get turn() { return this.n & 1 ? this.hammer : 1 - this.hammer; }
  human() { return this.people[this.turn]; }
  startEnd() { this.end++; this.n = 0; this.S.on.fill(0); this.S.vx.fill(0); this.S.vy.fill(0); this.S.cur = -1; this.ready(); }
  ready() { this.go('aim'); this.charge = -1; this.pow = 0; this.plan = null; this.sta = 1; this.sweeping = false; this.pred = null; this.b = 0; this.vb = 0; this.S.cur = -1; this.fast = false; }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; if (this.phase === 'over') return;
    if (this.phase === 'aim') { if (this.human()) { if (this.ctl[0]) this.control(this.ctl[0]); } else this.think(); return; }
    if (this.phase === 'slide') { if (this.pt > SLIDE) { const S = this.S; this.before.copy(S); S.launch(this.n, this.turn, this.b, this.pow, this.w); this.go('run'); this.emit('off', { p: this.pow }); } return; }
    if (this.phase === 'run') { this.run(); return; }
    if (this.phase === 'rest') { if (this.pt > 0.9) { this.n++; if (this.n >= STONES * 2) this.count(); else this.ready(); } return; }
    if (this.phase === 'end' && this.pt > 3) { if (this.end >= this.ends && this.score[0] !== this.score[1]) { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.go('over'); this.emit('over', { t: this.winner }); } else { this.startEnd(); this.emit('next'); } }
  }
  // ---------- people: left and right move the broom, alt flips the curl, holding act builds weight
  control(c) {
    const I = c.in; if (this.charge < 0) { const u = I.x; this.vb = u ? this.vb + (u - this.vb) * Math.min(1, STEP * 3) : 0; this.aim(this.b + this.vb * 1.5 * STEP); if (I.bp) { this.w = -this.w; this.emit('flip'); } if (I.ap && this.pt > 0.15) this.charge = 0; return; }
    if (I.bp) { this.charge = -1; this.pow = 0; return; } this.charge += STEP; const u = this.charge / 1.7 % 2; this.pow = u < 1 ? u : 2 - u; if (!I.a) this.release(Math.max(0.02, this.pow));
  }
  aim(b) { this.b = clamp(b, -2.6, 2.6); }
  release(p) { this.pow = p; this.charge = -1; this.go('slide'); this.emit('slide'); }
  // ---------- the stone is on its way. Sweeping tires, and rest brings a little back
  run() {
    const S = this.S, c = this.human() ? this.ctl[0] : null; let want = false; if (c) want = c.in.a; else { this.fast = !!(this.ctl[0] && this.ctl[0].in.a); want = this.cpuSweep(); } const can = S.on[S.cur] && !S.hit && S.vx[S.cur] > 0.05; if (this.sta <= 0) this.tired = true; else if (this.sta > 0.2) this.tired = false; const on = want && can && !this.tired; if (on !== this.sweeping) { this.sweeping = on; } if (on) { this.sta = Math.max(0, this.sta - STEP / 4.6); this.stats.swept[this.turn] += STEP; } else this.sta = Math.min(1, this.sta + STEP / 16);
    S.sweep = on; for (let k = this.fast ? 3 : 1; k-- > 0;) S.step(STEP); if (S.moving() && this.pt < 40) return; const short = S.tidy(); this.rule(); if (short) this.emit('short'); const v = S.count() * (this.turn ? -1 : 1); if (S.on[this.n] && S.dist(this.n) < 0.62) this.stats.good[this.turn]++; this.emit('rest', { short, v }); this.go('rest');
  }
  // the first four stones of an end may not knock any stone of the other side out of play, as in mixed doubles: so that there is something to fight over
  rule() { if (this.n >= 4) return; const A = this.before, S = this.S, t = this.turn; for (let i = 0; i < S.n; i++) if (A.on[i] && A.team[i] !== t && !S.on[i]) { S.on.set(A.on); S.x.set(A.x); S.y.set(A.y); S.vx.fill(0); S.vy.fill(0); S.on[this.n] = 0; this.emit('guard'); return; } }
  count() { const c = this.S.count(), t = c > 0 ? 0 : 1, k = Math.abs(c); this.last = { t, k }; if (k) { this.score[t] += k; this.hammer = 1 - t; } this.log.push(c); this.stats.best = Math.max(this.stats.best, k); this.emit('count', { t, n: k }); this.go('end'); }
  // where stone and all would stop from here, swept to the end or not
  ahead(sweep, dt = 1 / 40, eye = 1) { const C = this.C.copy(this.S), q = C.cur; C.vx[q] *= eye; C.vy[q] *= eye; C.sweep = sweep; let left = this.sta * 4.6; for (let i = 0; i < 1200 && C.moving(); i++) { if (sweep && (left -= dt) < 0) C.sweep = false; C.step(dt); } C.tidy(); return C; }
  // ---------- how good a finished sheet is for team t
  value(S, t) {
    const c = S.count() * (t ? -1 : 1), last = this.n >= STONES * 2 - 1; let v = c * (last ? 3 : 1.6); if (last) return v; for (let i = 0; i < S.n; i++) if (S.on[i]) { const d = S.dist(i), s = S.team[i] === t ? 1 : -1; if (d < HOUSE + SR) v += s * (0.5 - d * 0.18); else if (S.x[i] < TEE) v += s * (Math.abs(S.y[i]) < 0.9 ? 0.22 : 0.08); } return v;
  }
  // how far a stone of weight p drifts sideways by the time it reaches x, on empty ice (looked up in a table made once)
  drift(p, x) { const i = clamp(Math.round(p * 20), 0, 20), T = DRIFT[i] || (DRIFT[i] = path(i / 20)); return T[clamp(Math.round(x * 2), 0, T.length - 1)]; }
  // the broom that brings weight p over (x, y)
  broom(p, w, x, y) { return (y - w * this.drift(p, x)) * TEE / x; }
  list(t, look) {
    const S = this.S, L = [], add = (x, y, p, w) => L.push({ b: clamp(this.broom(p, w, x, y), -2.6, 2.6), p: clamp(p, 0.02, 1), w }), r = this.rnd, d = weightFor(TEE), foes = []; for (let i = 0; i < this.n; i++) if (S.on[i] && S.team[i] !== t) foes.push(i); foes.sort((a, b) => S.dist(a) - S.dist(b));
    for (const w of [1, -1]) { add(TEE, 0, d, w); for (const i of foes.slice(0, 3)) { add(S.x[i], S.y[i], 0.82, w); add(S.x[i] - 2 * SR, S.y[i] * 0.85, weightFor(S.x[i] - 2 * SR), w); } if (this.n < 4) add(TEE - 3.1, 0, weightFor(TEE - 3.1), w); } while (L.length < look) { const y = (r() - 0.5) * 2, x = TEE + (r() - 0.6) * 1.8; if (r() < 0.6) add(x, y, weightFor(x), r() < 0.5 ? 1 : -1); else if (foes.length) { const i = foes[r() * foes.length | 0]; add(S.x[i], S.y[i] + (r() - 0.5) * 0.3, 0.55 + r() * 0.4, r() < 0.5 ? 1 : -1); } else add(x, y * 0.5, weightFor(x), 1); } return L;
  }
  try(s, t) { const C = this.C.copy(this.S); C.launch(this.n, t, s.b, s.p, s.w); C.settle(1 / 40); if (this.n < 4) for (let i = 0; i < this.n; i++) if (!C.on[i] && this.S.on[i] && this.S.team[i] !== t) return -9; return this.value(C, t); }
  // the sheet after stone s and the other side's best plain answer to it: a draw to the tee or a takeout of the two nearest stones
  reply(s, t) {
    const A = this.A || (this.A = new Sheet()), real = this.S; A.copy(real); A.launch(this.n, t, s.b, s.p, s.w); A.settle(1 / 40); this.S = A; this.n++; let worst = 9; const d = weightFor(TEE), L = [], own = []; for (let i = 0; i < this.n; i++) if (A.on[i] && A.team[i] === t && A.dist(i) < 2.2) own.push(i); own.sort((a, b) => A.dist(a) - A.dist(b)); for (const w of [1, -1]) { L.push({ b: this.broom(d, w, TEE, 0), p: d, w }); for (const i of own.slice(0, 2)) L.push({ b: this.broom(0.82, w, A.x[i], A.y[i]), p: 0.82, w }); }
    for (const q of L) { const C = this.C.copy(A); C.launch(this.n, 1 - t, q.b, q.p, q.w); C.settle(1 / 40); worst = Math.min(worst, this.value(C, t)); } this.n--; this.S = real; return worst;
  }
  think() {
    const t = this.turn, V = LEVELS[this.levels[t]]; if (this.pt < 0.4) return; if (!this.plan) { this.plan = { L: this.list(t, V.look), i: 0, best: null, v: -1e9 }; return; } const P = this.plan; if (P.i < P.L.length) { const s = P.L[P.i++]; let v = this.try(s, t); if (V.look > 10 && v > P.v) { const e = V.aim, a = this.try({ b: s.b + e, p: s.p + V.pow * 0.6, w: s.w }, t), b = this.try({ b: s.b - e, p: s.p - V.pow * 0.6, w: s.w }, t); v = v * 0.5 + (a + b) * 0.25; } s.v = v; if (v > P.v) { P.v = v; P.best = s; } return; }
    // Expert works on its best few ideas: a touch more or less of everything
    if (V.fine && !P.fine) { P.fine = 1; const T = P.L.slice().sort((a, b) => b.v - a.v).slice(0, 6); for (let i = 0; i < V.fine; i++) { const q = T[i % 6], e = i < V.fine / 2 ? 1 : 0.4; P.L.push({ b: clamp(q.b + this.gauss() * 0.14 * e, -2.6, 2.6), p: clamp(q.p + this.gauss() * 0.03 * e, 0.02, 1), w: q.w }); } return; }
    // Hard takes its best few ideas and looks at what the other side could answer
    if (V.deep && this.n < STONES * 2 - 1) { if (!P.top) { P.top = P.L.sort((a, b) => b.v - a.v).slice(0, V.deep); P.j = 0; P.v = -1e9; } if (P.j < P.top.length) { const s = P.top[P.j++], v = s.v * 0.35 + this.reply(s, t); if (v > P.v) { P.v = v; P.best = s; } return; } }
    const s = P.best; if (P.t == null) { P.t = 0; this.w = s.w; this.eye = 1 + this.gauss() * V.eye; P.b = s.b + this.gauss() * V.aim; P.p = clamp(s.p + this.gauss() * V.pow - (s.p < 0.6 ? V.pow * 0.4 : 0), 0.02, 1); P.b0 = this.b; } P.t += STEP; const u = Math.min(1, P.t / 0.8); this.aim(lerp(P.b0, P.b, u * u * (3 - 2 * u))); if (P.t > 1) { this.charge = P.t - 1; this.pow = Math.min(P.p, this.charge / 1.1); if (this.pow >= P.p) this.release(P.p); }
  }
  // a few times a second: would sweeping from here end better?
  cpuSweep() { const V = LEVELS[this.levels[this.turn]], S = this.S; if (!S.on[S.cur] || S.hit || S.x[S.cur] < 3) return false; if (this.pt >= (this.look || 0) || this.look > this.pt + 0.4) { this.look = this.pt + 0.3; const t = this.turn, a = this.value(this.ahead(false, 1 / 40, this.eye), t), b = this.value(this.ahead(true, 1 / 40, this.eye), t); this.sw = b > a + 0.05 && this.rnd() < V.sweep; } return this.sw; }
}
const DRIFT = []; function path(p) { const S = TMP; S.on.fill(0); S.launch(0, 0, 0, p, 1); const T = []; for (let i = 0; i < 2400 && S.on[0] && (S.vx[0] || S.vy[0]); i++) { S.step(1 / 60); while (T.length <= S.x[0] * 2) T.push(S.y[0]); } while (T.length < 60) T.push(T[T.length - 1] || 0); return T; }
