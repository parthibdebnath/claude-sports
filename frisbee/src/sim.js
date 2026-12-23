// sim.js: five-a-side ultimate frisbee: the disc, throws that go flat, float or bend, cuts, marking, the stall count, turnovers, points, and the CPU
// Metres and seconds, no DOM. x along the field (team 0 attacks +x), y down the screen, z up. The middle of the field is (0, 0)
const STEP = 1 / 120, N5 = 5;
const GOAL = 22, END = 30, WY = 12;                      // goal lines at ±22, back lines at ±30, sidelines at ±12
const VM = 7.2, ACC = 17;                                // top speed (m/s), thrust
const HOLD = 0.24, STALL = 8;                            // how long a held button takes to become a float, seconds to throw
const DIVE = 0.3, DIVE_V = 10.5, FELL = 0.8;
// the three throws: speed over the ground, height of the arc, how far it bends aside (share of its length)
const THROWS = [{ name: 'Flat', v: 19, h: 0.5, side: 0 }, { name: 'Float', v: 9.8, h: 3.4, side: 0 }, { name: 'Bend', v: 15, h: 1, side: 0.2 }];
const dirOf = t => t ? -1 : 1;
// speed: share of top speed. react: how late a marker follows a cut. think: seconds between looks. block: chance to get a hand to a disc in reach
// err: throw scatter. read: how much room a thrower wants before throwing. dive: how keen a defender is to lay out
const LEVELS = [
  { name: 'Easy', rk: 0, speed: 0.87, react: 0.55, think: 0.6, block: 0.26, err: 1.5, read: 1.7, dive: 0.06 },
  { name: 'Medium', rk: 1, speed: 0.91, react: 0.48, think: 0.5, block: 0.3, err: 1.1, read: 1.9, dive: 0.12 },
  { name: 'Hard', rk: 2, speed: 0.935, react: 0.42, think: 0.4, block: 0.35, err: 0.85, read: 2.1, dive: 0.16 },
  { name: 'Expert', rk: 2, speed: 0.965, react: 0.33, think: 0.3, block: 0.42, err: 0.6, read: 2.2, dive: 0.22 },
  { name: 'Team', rk: 1, speed: 0.97, react: 0.34, think: 0.34, block: 0.42, err: 0.9, read: 2, dive: 0.18 },   // a person's team-mates
];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
class Player {
  constructor(team, i) { this.team = team; this.i = i; this.x = this.y = this.vx = this.vy = this.ox = this.oy = 0; this.h = team ? Math.PI : 0; this.in = { x: 0, y: 0 }; this.human = 0; this.reset(); }
  reset() { this.vx = this.vy = 0; this.down = this.dive = this.dcd = this.throwT = this.catchT = this.wait = 0; this.think = 0; this.tx = this.x; this.ty = this.y; this.sx = this.x; this.sy = this.y; this.lx = this.ly = 0; this.kind = 0; this.cutT = 0; this.leap = 9; }
  place(x, y) { this.x = this.ox = x; this.y = this.oy = y; this.reset(); }
}
class Match {
  // o: { humans: [team per person], level, to (points to win), seed, levels: [per team], assist }
  constructor(o) {
    this.level = o.level || 0; this.rnd = rng(o.seed || 1); this.ev = []; this.assist = o.assist !== false; this.levels = o.levels ? o.levels.slice() : [this.level, this.level]; if (!o.levels) for (const t of o.humans || []) this.levels[t] = 4;
    this.pl = []; for (let t = 0; t < 2; t++) for (let i = 0; i < N5; i++) this.pl.push(new Player(t, i));
    this.disc = { x: 0, y: 0, z: 1, ox: 0, oy: 0, oz: 1, own: null, air: null, rest: false, vx: 0, vy: 0 };
    this.ctl = (o.humans || []).map((team, k) => ({ team, n: k + 1, cur: null, held: 0, kind: 0, tgt: null, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }));
    this.score = [0, 0]; this.to = o.to || 5; this.t = 0; this.pt = 0; this.winner = -1; this.stall = 0; this.stats = { throws: [0, 0], caught: [0, 0], turns: [0, 0], blocks: [0, 0], dives: [0, 0], best: [0, 0] }; this.chain = 0; this.pull(this.rnd() < 0.5 ? 0 : 1, true);
  }
  L(t) { return LEVELS[this.levels[t]]; }
  T(t, i) { return this.pl[t * N5 + i]; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  // ---------- the pull: both teams on their goal lines, and team t throws the disc down the field to start a point
  home(P) { return [-dirOf(P.team) * (GOAL - 0.3), (P.i - 2) * 4.2]; }
  pull(t, now) { this.phase = 'pull'; this.pt = 0; this.off = 1 - t; this.puller = this.T(t, 2); this.gone = false; const D = this.disc; D.own = this.puller; D.air = null; D.rest = false; this.stall = 0; if (now) for (const P of this.pl) { const [x, y] = this.home(P); P.place(x, y); } for (const P of this.pl) { P.human = 0; P.cutT = 0; P.down = P.dive = 0; } for (const c of this.ctl) { c.cur = null; c.held = 0; } const n = [0, 0]; for (const c of this.ctl) this.take(c, this.T(c.team, n[c.team]++ ? 3 : 1)); }
  pullStep() {
    let all = true; if (!this.gone) { for (const P of this.pl) { const [x, y] = this.home(P), m = Math.hypot(x - P.x, y - P.y); if (m > 0.3) { P.in.x = (x - P.x) / m; P.in.y = (y - P.y) / m; if (m > 1) all = false; } else { P.in.x = P.in.y = 0; P.h = wrap(P.h + clamp(wrap((P.team ? Math.PI : 0) - P.h), -9 * STEP, 9 * STEP)); } this.timers(P); this.move(P, m > 6 ? 1.6 : 1); } this.hand(); if (all && this.pt > 1.1 || this.pt > 7) { const d = dirOf(this.puller.team); this.gone = true; this.launch(this.puller, d * (GOAL - 7 + this.rnd() * 6), (this.rnd() - 0.5) * 12, 1, null, 14); this.phase = 'live'; this.pt = 0; this.pulling = true; this.emit('pull', { p: this.puller }); const near = this.near(this.off, this.disc.air.x1, this.disc.air.y1); for (const c of this.ctl) if (c.team === this.off && c.n === 1 || c.team === this.off && this.ctl[0].team !== this.off) this.take(c, near); } }
  }
  // ---------- people
  take(c, P) { if (!P || P === c.cur || P.human) return; if (c.cur) c.cur.human = 0; c.cur = P; P.human = c.n; c.held = 0; c.tgt = null; }
  carryTo(P) { if (P.human) return; let b = null; for (const c of this.ctl) if (c.team === P.team && (c.cur === this.disc.by || !b)) b = c; if (b) this.take(b, P); }
  near(t, x, y, all) { let b = null, bd = 1e9; for (let i = 0; i < N5; i++) { const P = this.T(t, i); if (P.human && !all || P.down > 0.2) continue; const d = Math.hypot(P.x - x, P.y - y); if (d < bd) { bd = d; b = P; } } return b; }
  // the team-mate the stick points at from P, or the best-placed one with the stick at rest
  aim(P, x, y, old) { let b = null, bs = -1e9; const m = Math.hypot(x, y); for (let i = 0; i < N5; i++) { const Q = this.T(P.team, i); if (Q === P || Q.down > 0) continue; const dx = Q.x - P.x, dy = Q.y - P.y, d = Math.hypot(dx, dy) || 1, s = m > 0.25 ? (dx * x + dy * y) / (d * m) * 10 - d * 0.04 : Math.min(4, this.open(P, Q, 0)) + (Q.x - P.x) * dirOf(P.team) * 0.09 + (Q === old ? 1.2 : 0); if (s > bs) { bs = s; b = Q; } } return b; }
  control(c) {
    const P = c.cur, I = c.in, D = this.disc, A = D.air; P.in.x = I.x; P.in.y = I.y; if (c.stale) { if (Math.hypot(I.x - c.hx, I.y - c.hy) > 0.35) c.stale = false; else P.in.x = P.in.y = 0; }
    if (c.wait) { if (!I.a && !I.b) c.wait = false; I.ar = false; I.br = false; }
    if (D.own === P) { P.in.x = P.in.y = 0; if (P.wait > 0) return; if (Math.hypot(I.x, I.y) > 0.25) c.keep = 0.2; else c.keep = Math.max(0, (c.keep || 0) - STEP); if (!c.tgt || c.keep === 0.2 || c.held <= 0 && !c.keep) c.tgt = this.aim(P, I.x, I.y, c.tgt); if (c.wait) return; if (I.a) c.held += STEP; c.kind = c.held > HOLD ? 1 : 0; if (c.tgt && (I.br || I.bp && !I.b)) { this.throwTo(P, c.tgt, 2); c.held = 0; } else if (c.tgt && I.ar && c.held > 0) { this.throwTo(P, c.tgt, c.kind); c.held = 0; } return; }
    // with the stick at rest they play on by themselves: guard their mark, cut, run to the disc. Only a person makes them dive
    if (Math.hypot(P.in.x, P.in.y) < 0.2 && P.down <= 0 && P.dive <= 0) this.brain(P, true);
    if (A) { if ((I.bp || I.ap && P === A.to) && P.dcd <= 0 && !this.pulling) return this.lay(P, I.x, I.y); }
    if (c.team !== this.off) { if (I.ap) { const q = A && !this.pulling ? this.near(c.team, A.x1, A.y1) : D.own ? this.near(c.team, D.x, D.y) : null; this.take(c, q); } else if (I.bp && P.dcd <= 0 && !A) this.lay(P, I.x, I.y); }
  }
  run(P, x, y, k = 1) { const dx = x - P.x, dy = y - P.y, m = Math.hypot(dx, dy); if (m < 0.2) { P.in.x = P.in.y = 0; } else { const q = Math.min(1, m / 0.9) * k; P.in.x = dx / m * q; P.in.y = dy / m * q; } }
  // lay out: a dive towards the disc if it is roughly that way, else where the stick or the body points
  lay(P, x, y) { const D = this.disc, A = D.air, T = 0.18; let gx = D.x, gy = D.y; if (A) { const p = this.at(A, Math.min(1, (A.t + T) / A.T)); gx = p[0]; gy = p[1]; } const dx = gx - P.x, dy = gy - P.y, d = Math.hypot(dx, dy) || 1; let m = Math.hypot(x, y); if (m < 0.2 || d < 6 && (dx * x + dy * y) / (d * m) > 0.2) { x = dx / d; y = dy / d; m = 1; } P.lx = x / m; P.ly = y / m; P.dive = DIVE; P.dcd = 1.6; P.leap = 0; P.h = Math.atan2(y, x); this.stats.dives[P.team]++; this.emit('dive', { p: P }); }
  // ---------- throwing
  // where Q will be T seconds from now if they keep going (a CPU cutter stops at the end of its cut)
  ahead(Q, T) { let x = Q.x + Q.vx * T, y = Q.y + Q.vy * T; if (!Q.human) { const m = Math.hypot(Q.tx - Q.x, Q.ty - Q.y), v = Math.hypot(Q.vx, Q.vy) * T; if (v > m) { x = Q.tx; y = Q.ty; } } else if (T > 0.7) { const k = 0.7 / T; x = Q.x + Q.vx * T * k; y = Q.y + Q.vy * T * k; } return [clamp(x, -END + 0.5, END - 0.5), clamp(y, -WY + 0.5, WY - 0.5)]; }
  lead(P, Q, kind) { const v = THROWS[kind].v; let T = Math.max(0.25, far(P, Q) / v), p = null; for (let i = 0; i < 3; i++) { p = this.ahead(Q, T); T = Math.max(0.25, Math.hypot(p[0] - P.x, p[1] - P.y) / v * (1 + Math.abs(THROWS[kind].side) * 0.3)); } return [p[0], p[1], T]; }
  // a point along a throw, u from 0 to 1. The bend is a bow to one side
  at(A, u) { const b = 4 * u * (1 - u), dx = A.x1 - A.x0, dy = A.y1 - A.y0; return [A.x0 + dx * u - dy * A.side * b, A.y0 + dy * u + dx * A.side * b, A.z0 + (A.z1 - A.z0) * u + A.h * b]; }
  // metres from a throw to the nearest defender who could reach it: at the end of it, and on the way for low ones
  open(P, Q, kind, side = 0) {
    const [x, y, T] = this.lead(P, Q, kind), K = THROWS[kind], dx = x - P.x, dy = y - P.y; let m = 9; for (let i = 0; i < N5; i++) { const E = this.T(1 - P.team, i); if (E.down > 0) continue; m = Math.min(m, Math.hypot(E.x + E.vx * T * 0.5 - x, E.y + E.vy * T * 0.5 - y)); if (kind === 1) continue; for (const u of [0.2, 0.4, 0.6, 0.8]) { const b = 4 * u * (1 - u) * side * K.side, px = P.x + dx * u - dy * b, py = P.y + dy * u + dx * b; m = Math.min(m, Math.hypot(E.x + E.vx * T * u * 0.5 - px, E.y + E.vy * T * u * 0.5 - py) + 0.7); } } return m;
  }
  bendSide(P, Q) { const a = this.open(P, Q, 2, 1), b = this.open(P, Q, 2, -1); return a >= b ? 1 : -1; }
  throwTo(P, Q, kind) {
    const [x, y, T] = this.lead(P, Q, kind), d = Math.hypot(x - P.x, y - P.y), late = Math.max(0, this.stall - STALL + 2), e = (0.16 + d * 0.026) * (P.human ? (this.assist ? 0.75 : 1.5) : this.L(P.team).err) * (1 + late * 0.35) * (kind === 2 ? 1.25 : 1), g = () => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.4; const side = kind === 2 ? this.bendSide(P, Q) : 0;
    this.stats.throws[P.team]++; this.launch(P, x + g() * e, y + g() * e, kind, Q, 0, side); this.emit('throw', { p: P, kind }); this.carryTo(Q); for (const c of this.ctl) { if (c.cur === Q) { c.stale = true; c.hx = c.in.x; c.hy = c.in.y; } if (c.team !== P.team && far(c.cur, { x, y }) > 7) this.take(c, this.near(c.team, x, y)); }
  }
  launch(P, x, y, kind, to, v = 0, side = 0) { const D = this.disc, K = THROWS[kind], d = Math.hypot(x - P.x, y - P.y); D.own = null; D.rest = false; D.by = P; D.air = { x0: D.x, y0: D.y, z0: 1.15, x1: x, y1: y, z1: v ? 0.1 : 1.1, t: 0, T: Math.max(0.25, d / (v || K.v) * (1 + K.side * 0.3)), h: (v ? 5 : K.h) * clamp(d / 14, 0.35, 1.3), side: K.side * side, to, team: P.team, by: P, kind, tried: 0 }; P.throwT = 0.35; P.h = Math.atan2(y - P.y, x - P.x); this.stall = 0; }
  flight() {
    const D = this.disc, A = D.air; A.t += STEP; const u = Math.min(1, A.t / A.T), p = this.at(A, u); D.vx = (p[0] - D.x) / STEP; D.vy = (p[1] - D.y) / STEP; D.x = p[0]; D.y = p[1]; D.z = p[2];
    if (this.pulling) { if (u < 1) return; this.pulling = false; this.ground(this.off); return; }
    if (A.t > 0.12) for (let i = 0; i < N5; i++) { const E = this.T(1 - A.team, i), r = E.dive > 0 ? 1.25 : 0.65; if (E.down > 0 || D.z > (E.dive > 0 ? 1.7 : 2.3) || A.tried & 1 << i && E.dive <= 0 || A.tried & 32 << i || Math.hypot(E.x - D.x, E.y - D.y) > r) continue; A.tried |= (E.dive > 0 ? 32 : 1) << i; const q = E.human ? (E.dive > 0 ? 0.85 : 0.5) : this.L(E.team).block * (E.dive > 0 ? 1.2 : 1); if (this.rnd() < q * (u > 0.88 ? 0.5 : 1) * (A.kind || E.dive > 0 ? 1 : 0.55)) { this.stats.blocks[E.team]++; if (E.dive <= 0 && this.rnd() < 0.45) { this.emit('steal', { p: E }); return this.caught(E); } this.emit('block', { p: E }); return this.turn(D.x, D.y); } }
    // a receiver can take it anywhere late in its flight, not only at the end
    if (u > 0.8) { const Q = A.to; if (Q && Q.down <= 0 && D.z < 2.4 && far(Q, D) < 0.55 && !this.crowd(Q, D)) return this.caught(Q); } if (u < 1) return;
    if (Math.abs(D.x) > END || Math.abs(D.y) > WY) { this.emit('out'); return this.turn(D.x, D.y); }
    let R = null, E = null, ro = 9, dd = 9; for (const P of this.pl) { if (P.down > 0 || P === A.by) continue; const q = far(P, D), r = P.dive > 0 ? 1.9 : 1.35; if (q > r) continue; if (P.team === A.team) { if (q < ro) { ro = q; R = P; } } else if (q < dd) { dd = q; E = P; } }
    if (R && Math.abs(R.x) <= END + 0.5 && Math.abs(R.y) <= WY + 0.5) { const c = E ? clamp(0.7 + (dd - ro) * 0.4 + (R.dive > 0 ? 0.1 : 0) - ((E.human ? 0.45 : this.L(E.team).block) - 0.45) * 0.5, 0.12, 0.94) : ro > 1 ? 0.85 : 0.98; if (this.rnd() < c) return this.caught(R); }
    if (E && this.rnd() < 0.35) { this.stats.blocks[E.team]++; this.emit('steal', { p: E }); return this.caught(E); } this.emit(E ? 'block' : 'drop', { p: E || R || A.to }); this.turn(D.x, D.y);
  }
  crowd(Q, D) { for (let i = 0; i < N5; i++) { const E = this.T(1 - Q.team, i); if (E.down <= 0 && far(E, D) < 1.3) return true; } return false; }
  caught(R) {
    const D = this.disc, A = D.air, same = A && A.team === R.team; if (same) { this.stats.caught[R.team]++; this.chain++; this.stats.best[R.team] = Math.max(this.stats.best[R.team], this.chain); } else { this.chain = 0; if (A) this.stats.turns[A.team]++; } this.lay2 = R.dive > 0; D.own = R; D.air = null; D.rest = false; this.off = R.team; R.catchT = 0.3; this.stall = 0;
    this.emit('catch', { p: R, dive: this.lay2, same }); if (R.x * dirOf(R.team) > GOAL) return this.point(R); this.settle(R); }
  // R has the disc: a beat to stop, then they may throw. The person on that side takes over
  settle(R) { const D = this.disc; R.wait = 0.22; R.think = this.L(R.team).think * (0.6 + this.rnd() * 0.6) + 0.3; this.carryTo(R); for (const c of this.ctl) { c.held = 0; c.wait = c.in.a || c.in.b; c.tgt = null; c.stale = false; if (c.team !== R.team && far(c.cur, R) > 9) this.take(c, this.near(c.team, R.x, R.y)); } for (let i = 0; i < N5; i++) { const Q = this.T(R.team, i); if (Q !== R) Q.cutT = Math.min(Q.cutT, this.rnd() * 0.5); } this.marks(); D.by = R; }
  // the other side's disc from here (from the sideline or their own goal line if it went out)
  turn(x, y) { const A = this.disc.air, t = A ? A.team : this.off; this.stats.turns[t]++; this.chain = 0; this.ground(1 - t, x, y); this.emit('turn', { t: 1 - t }); }
  ground(t, x = this.disc.x, y = this.disc.y) { const D = this.disc, d = dirOf(t); D.air = D.own = null; D.rest = true; D.restT = 0; D.x = clamp(x, -END + 0.5, END - 0.5); if (D.x * d > GOAL) D.x = d * GOAL; if (D.x * d < -GOAL) D.x = -d * GOAL; D.y = clamp(y, -WY + 0.4, WY - 0.4); D.z = 0.08; this.off = t; this.stall = 0; const P = this.near(t, D.x, D.y, true); this.picker = P; if (P && !P.human) { let b = null; for (const c of this.ctl) if (c.team === t && (!b || far(c.cur, D) < far(b.cur, D))) b = c; if (b) this.take(b, P); } this.marks(); }
  point(R) { const t = R.team; this.score[t]++; this.phase = 'goal'; this.pt = 0; this.scorer = R; this.goalT = t; this.emit('goal', { t, p: R, dive: this.lay2 }); }
  // who guards whom: each defender takes the nearest free opponent, the thrower first
  marks() { const t = 1 - this.off, used = []; this.mark = this.mark || []; const D = this.disc, S = []; for (let i = 0; i < N5; i++) S.push(this.T(this.off, i)); S.sort((a, b) => (a === D.own || a === this.picker ? -1 : b === D.own || b === this.picker ? 1 : b.x * dirOf(this.off) - a.x * dirOf(this.off))); for (const Q of S) { let b = -1, bd = 1e9; for (let i = 0; i < N5; i++) { if (used[i]) continue; const e = far(this.T(t, i), Q); if (e < bd) { bd = e; b = i; } } used[b] = true; this.mark[b] = Q; } }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; const D = this.disc; for (const P of this.pl) { P.ox = P.x; P.oy = P.y; } D.ox = D.x; D.oy = D.y; D.oz = D.z; if (this.phase === 'over') return; if (this.phase === 'pull') return this.pullStep();
    if (this.phase === 'goal') { for (const P of this.pl) { this.timers(P); P.in.x = P.in.y = 0; if (P.team === this.goalT && P !== this.scorer && far(P, this.scorer) > 1.7) this.run(P, this.scorer.x, this.scorer.y, 0.85); this.move(P); } this.hand(); if (this.pt > 2.4) { if (this.score[this.goalT] >= this.to) { this.phase = 'over'; this.winner = this.goalT; this.emit('over'); } else this.pull(this.goalT); } return; }
    for (const c of this.ctl) this.control(c); for (const P of this.pl) { this.timers(P); if (!P.human) this.brain(P); this.move(P); } this.bump();
    if (D.air) return this.flight(); if (D.rest) { D.restT += STEP; for (let i = 0; i < N5; i++) { const P = this.T(this.off, i); if (P.down <= 0 && far(P, D) < 0.7 && D.restT > 0.35) { D.rest = false; D.own = P; this.stall = 0; this.emit('pick', { p: P }); this.settle(P); this.hand(); return; } } return; }
    const O = D.own; if (!O) return; this.hand(); let m = 9; for (let i = 0; i < N5; i++) { const E = this.T(1 - O.team, i); if (E.down <= 0) m = Math.min(m, far(E, O)); } if (m < 3.6) { const s = Math.floor(this.stall); this.stall += STEP; if (Math.floor(this.stall) > s) this.emit('count', { n: Math.floor(this.stall) }); if (this.stall >= STALL) { this.emit('stall', { p: O }); this.turn(O.x, O.y); } }
  }
  hand() { const D = this.disc, O = D.own; if (!O) return; D.x = O.x + Math.cos(O.h) * 0.3; D.y = O.y + Math.sin(O.h) * 0.3; D.z = 1.15; }
  timers(P) { for (const k of ['down', 'dcd', 'throwT', 'catchT', 'wait']) if (P[k] > 0) P[k] -= STEP; if (P.dive > 0) { P.dive -= STEP; if (P.dive <= 0) P.down = this.disc.own === P ? 0.45 : FELL; } P.leap += STEP; }
  move(P, k0 = 1) {
    const hold = this.disc.own === P && this.phase !== 'pull', I = P.in; let x = I.x, y = I.y, k = VM * k0 * (P.human ? 1 : this.L(P.team).speed) * (P.team === this.off ? 1 : 0.96), a = ACC; if (hold && this.phase === 'live' || P.down > 0) { x = y = 0; a = hold ? 26 : 12; } if (P.dive > 0) { x = P.lx; y = P.ly; k = DIVE_V; a = 80; } const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const dx = x * k - P.vx, dy = y * k - P.vy, d = Math.hypot(dx, dy), s = Math.min(d, a * STEP); if (d > 0) { P.vx += dx / d * s; P.vy += dy / d * s; } P.x = clamp(P.x + P.vx * STEP, -END - 1.5, END + 1.5); P.y = clamp(P.y + P.vy * STEP, -WY - 1.5, WY + 1.5); if (m > 0.1 && P.dive <= 0) P.h = wrap(P.h + clamp(wrap(Math.atan2(y, x) - P.h), -10 * STEP, 10 * STEP)); else if (hold) { const c = P.human ? this.ctl[P.human - 1] : null, Q = c ? c.tgt : P.look; const w = Q ? Math.atan2(Q.y - P.y, Q.x - P.x) : P.team ? Math.PI : 0; P.h = wrap(P.h + clamp(wrap(w - P.h), -7 * STEP, 7 * STEP)); }
  }
  // no contact: people slide round each other, and nobody stands on the thrower
  bump() { const S = this.pl, O = this.disc.own; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) { const A = S[i], B = S[j], dx = B.x - A.x, dy = B.y - A.y, R = (O === A || O === B) && A.team !== B.team ? 1.3 : 0.7; if (dx > R || dx < -R || dy > R || dy < -R) continue; const d = Math.hypot(dx, dy) || 0.01, o = R - d; if (o > 0) { const w = O === A ? 0 : O === B ? 1 : 0.5; A.x -= dx / d * o * w; A.y -= dy / d * o * w; B.x += dx / d * o * (1 - w); B.y += dy / d * o * (1 - w); } } }
  // ---------- the CPU
  brain(P, tame) {
    const D = this.disc, A = D.air, L = this.L(P.team), d = dirOf(P.team); P.think -= STEP; if (P.down > 0 || P.dive > 0) return; if (P.team === this.off) {
      if (D.own === P) return this.thrower(P, L, d); if (D.rest) { if (this.near(P.team, D.x, D.y, true) === P) return this.run(P, D.x, D.y); return this.cut(P, L, d); }
      if (A) { if (this.pulling) { if (this.near(P.team, A.x1, A.y1, true) === P) return this.run(P, A.x1, A.y1); return this.cut(P, L, d); } if (P === A.to) { if (!tame && A.T - A.t < 0.22 && P.dcd <= 0 && Math.hypot(A.x1 - P.x, A.y1 - P.y) > 1.1 && this.rnd() < 0.15) return this.lay(P, 0, 0); return this.run(P, A.x1, A.y1); } } return this.cut(P, L, d); }
    // defence: run down a throw you can reach, else follow your mark, a step to the disc side and a step deep
    if (A && !this.pulling) { P.cutT += STEP; const m = Math.hypot(A.x1 - P.x, A.y1 - P.y), left = A.T - A.t; if (P.cutT > L.react * 0.8 && (m < left * VM + 2.5 || m < 5)) { if (!tame && P.dcd <= 0 && m > 0.8 && m < 3.2 && left < 0.3 && this.rnd() < L.dive * 6 * STEP) return this.lay(P, 0, 0); return this.run(P, A.x1, A.y1); } } else P.cutT = 0;
    const Q = this.mark && this.mark[P.i]; if (!Q || Q.team === P.team) return this.run(P, P.x, P.y); if (Q === D.own || D.rest && Q === this.picker) { const gx = -d * END, dx = gx - Q.x, dy = -Q.y * 0.4, m = Math.hypot(dx, dy) || 1; return this.run(P, Q.x + dx / m * 1.9, Q.y + dy / m * 1.9 + Math.sin(this.t * 2.4 + P.i) * 0.8); }
    const k = 1 - Math.exp(-STEP / L.react); P.sx += (Q.x + Q.vx * 0.2 - P.sx) * k; P.sy += (Q.y + Q.vy * 0.2 - P.sy) * k; const bx = D.x - P.sx, by = D.y - P.sy, bm = Math.hypot(bx, by) || 1; this.run(P, P.sx + bx / bm * 0.7 - d * 1, P.sy + by / bm * 0.7);
  }
  // a cut: pick a spot with room, run there, look again. One stays near as the safe pass, and somebody always threatens the end zone
  cut(P, L, d) {
    P.cutT -= STEP; if (P.cutT <= 0 || Math.hypot(P.tx - P.x, P.ty - P.y) < 0.7 && P.cutT < 0.8) {
      const D = this.disc, H = D.own || D, safe = this.safe(P), r = this.rnd; let bs = -1e9; for (let n = 0; n < 7; n++) { const a = r() * TAU, q = safe ? 5 + r() * 4 : 7 + r() * 13; let x = H.x + Math.cos(a) * q * 1.15, y = H.y + Math.sin(a) * q; if (Math.abs(x) > END - 1.2 || Math.abs(y) > WY - 1) continue; let s = r() * 1.2 + (safe ? -Math.abs((x - H.x) * d + 1.5) * 0.12 : (x - H.x) * d * 0.13 + (x * d > GOAL + 0.8 ? 1.8 : 0)); for (let j = 0; j < N5; j++) { const M = this.T(P.team, j); if (M !== P && M !== D.own) { const e = Math.hypot((M === P ? x : M.tx) - x, (M === P ? y : M.ty) - y); if (e < 6) s -= (6 - e) * 0.4; } const E = this.T(1 - P.team, j), e = Math.hypot(E.x - x, E.y - y); if (e < 5) s -= (5 - e) * 0.3; } s -= Math.hypot(x - P.x, y - P.y) * 0.03; if (s > bs) { bs = s; P.tx = x; P.ty = y; } } P.cutT = 1 + r() * 1.3;
    } this.run(P, P.tx, P.ty, 1);
  }
  safe(P) { const D = this.disc; let n = 0; const e = far(P, D); for (let i = 0; i < N5; i++) { const Q = this.T(P.team, i); if (Q !== P && Q !== D.own && far(Q, D) < e) n++; } return n === 0; }
  thrower(P, L, d) {
    P.in.x = P.in.y = 0; if (P.wait > 0 || P.think > 0) return; P.think = L.think * (0.6 + this.rnd() * 0.6); let best = null, bs = -1e9, kind = 0; const want = L.read - Math.max(0, this.stall - 3) * 0.32;
    for (let i = 0; i < N5; i++) { const Q = this.T(P.team, i); if (Q === P || Q.down > 0) continue; for (let k = 0; k < 3; k++) { const p = this.lead(P, Q, k), o = Math.min(4.5, k === 2 ? Math.max(this.open(P, Q, 2, 1), this.open(P, Q, 2, -1)) : this.open(P, Q, k)) + (this.rnd() - 0.5) * L.err, g = (p[0] - P.x) * d; if (o < want) continue; const s = o * 0.8 + clamp(g, -8, 18) * 0.13 + (p[0] * d > GOAL + 0.4 ? 2.5 : 0) - (k ? 0.7 : 0) - Math.max(0, Math.hypot(p[0] - P.x, p[1] - P.y) - 20) * 0.15; if (s > bs) { bs = s; best = Q; kind = k; } } }
    P.look = best || P.look; if (best) return this.throwTo(P, best, kind); if (this.stall > STALL - 1.2) { const Q = this.aim(P, 0, 0, null); if (Q) this.throwTo(P, Q, this.rnd() < 0.5 ? 1 : 0); }
  }
}
