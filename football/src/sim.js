// sim.js: six-a-side American football on a fifty-yard field: plays and routes, the pass, the run, blocks, tackles, downs, drives, kicks, and the CPU
// Yards and seconds, no DOM. x along the field (team 0 attacks +x), y down the screen, z up. The middle of the field is (0, 0)
const STEP = 1 / 120;
const GOAL = 25, END = 33, WY = 13;                       // goal lines at ±25, back of the end zones, sidelines at ±13
const VM = 7.4, ACC = 20, G = 10.7;                       // a receiver's top speed (yd/s), thrust, gravity
const BULLET = 22, LOB = 14.5, HOLD = 0.24;               // pass speeds, how long a held button takes to become a lob
const JUKE = 0.38, JUKE_CD = 1.5, BURST = 0.8, DIVE = 0.24, FELL = 0.95;
const dirOf = t => t ? -1 : 1;
// speed: share of top speed. react: how late a defender sees a cut. think: seconds between a carrier's or passer's looks. tackle: chance a tackle holds
// shed: seconds a rusher needs to beat a block. err: pass scatter. pick: how often a defender with position takes the ball. read: how open a passer wants a target
const LEVELS = [
  { name: 'Easy', rk: 0, speed: 0.87, react: 0.44, think: 0.5, tackle: 0.55, shed: 3.9, err: 1.5, pick: 0.13, read: 1.5, kick: 0.62 },
  { name: 'Medium', rk: 1, speed: 0.92, react: 0.32, think: 0.36, tackle: 0.67, shed: 3, err: 1.05, pick: 0.2, read: 1.9, kick: 0.78 },
  { name: 'Hard', rk: 2, speed: 0.95, react: 0.27, think: 0.27, tackle: 0.73, shed: 2.5, err: 0.75, pick: 0.27, read: 2.2, kick: 0.9 },
  { name: 'Expert', rk: 2, speed: 0.985, react: 0.2, think: 0.2, tackle: 0.8, shed: 2.2, err: 0.5, pick: 0.32, read: 2.4, kick: 0.97 },
  { name: 'Team', rk: 1, speed: 0.95, react: 0.26, think: 0.3, tackle: 0.75, shed: 2.7, err: 0.9, pick: 0.27, read: 2, kick: 0.8 },   // a person's team-mates
];
// offence: 0 passer, 1 and 2 wide receivers, 3 runner, 4 and 5 line. Where they line up behind the ball (x back, y), and each play's routes as
// points from the start: [yards forward, yards towards the middle (minus is out)]. stop: wait at the last point. A run names the runner's path instead
const FORM = [[-4.6, 0], [-0.8, -9.5], [-0.8, 9.5], [-4.4, 2.6], [-0.9, -1.5], [-0.9, 1.5]];
const PLAYS = [
  { name: 'Slants', sub: 'Quick and short', r: [0, [[2.5, 0], [12, 8], [20, 14]], [[2.5, 0], [12, 8], [20, 14]], [[2, -5], [6, -8], [16, -9]]], stop: [0, 0, 0, 0], first: 1 },
  { name: 'Go deep', sub: 'Long, needs time', r: [0, [[34, 0]], [[11, 0], [30, 9]], [[6, 1]]], stop: [0, 0, 0, 1], first: 1 },
  { name: 'Curls', sub: 'Run out, turn back', r: [0, [[9, 0], [7.4, 1.4]], [[6.5, 0], [7.5, -3]], [[1, -7], [18, -9]]], stop: [0, 1, 1, 0], first: 1 },
  { name: 'Sweep', sub: 'Run round the end', run: [[1, 6.5], [5, 8.5], [30, 8]], r: [0, [[8, 2]], [[4, 1]], 0], stop: [0, 0, 0, 0] },
  { name: 'Dive', sub: 'Run up the middle', run: [[4, -2.4], [30, -2]], r: [0, [[8, 3]], [[8, 3]], 0], stop: [0, 0, 0, 0] },
  { name: 'Field goal', sub: 'Three points', kick: 1, r: [0, 0, 0, 0], stop: [0, 0, 0, 0] },
];
// defence: 0 linebacker, 1 and 2 corners, 3 safety, 4 and 5 rushers. Where they stand past the ball
const DEFS = [
  { name: 'Man', sub: 'One each, one deep', at: [[5, 1.5], [3.6, -9], [3.6, 9], [13, 0], [1, -1.5], [1, 1.5]] },
  { name: 'Zone', sub: 'Guard the deep ball', at: [[5.5, 0], [6.5, -8.5], [6.5, 8.5], [14, 0], [1, -1.5], [1, 1.5]] },
  { name: 'Blitz', sub: 'Three chase the passer', at: [[1.6, 4], [2.6, -9], [2.6, 9], [6, 2.5], [1, -1.5], [1, 1.5]] },
];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
class Player {
  constructor(team, i) { this.team = team; this.i = i; this.x = this.y = this.vx = this.vy = this.ox = this.oy = 0; this.h = team ? Math.PI : 0; this.in = { x: 0, y: 0 }; this.human = 0; this.reset(); }
  reset() { this.vx = this.vy = 0; this.down = this.juke = this.jcd = this.burst = this.bcd = this.dive = this.dcd = this.free = this.slow = this.throwT = this.catchT = 0; this.hits = 0; this.block = null; this.shed = 0; this.think = 0; this.wp = 0; this.sx = this.x; this.sy = this.y; this.seen = 0; this.leap = 9; this.lx = this.ly = 0; this.jy = 0; }
  place(x, y) { this.x = this.ox = x; this.y = this.oy = y; this.reset(); }
}
class Match {
  // o: { humans: [team per person], level, drives, seed, levels: [per team], assist }
  constructor(o) {
    this.level = o.level || 0; this.rnd = rng(o.seed || 1); this.ev = []; this.assist = o.assist !== false; this.levels = o.levels ? o.levels.slice() : [this.level, this.level]; if (!o.levels) for (const t of o.humans || []) this.levels[t] = 4;
    this.pl = []; for (let t = 0; t < 2; t++) for (let i = 0; i < 6; i++) this.pl.push(new Player(t, i));
    this.ball = { x: 0, y: 0, z: 0.3, ox: 0, oy: 0, oz: 0.3, own: null, air: null };
    this.ctl = (o.humans || []).map((team, k) => ({ team, n: k + 1, cur: null, sel: 0, held: 0, tgt: 1, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }));
    this.score = [0, 0]; this.drives = o.drives || 3; this.idx = 0; this.first = this.rnd() < 0.5 ? 0 : 1; this.t = 0; this.pt = 0; this.winner = -1; this.kick = null;
    this.stats = { yards: [0, 0], passes: [0, 0], caught: [0, 0], runs: [0, 0], sacks: [0, 0], picks: [0, 0], jukes: [0, 0], firsts: [0, 0], tds: [0, 0], plays: 0 }; this.startDrive(null);
  }
  L(t) { return LEVELS[this.levels[t]]; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  T(t, i) { return this.pl[t * 6 + i]; }
  get toGoal() { return GOAL - this.los * dirOf(this.off); }
  get ot() { return this.idx >= this.drives * 2; }
  // ---------- drives and downs. los: where the ball is spotted (x), line: the x to reach for a first down
  startDrive(x) {
    this.off = (this.first + this.idx) & 1; const d = dirOf(this.off); this.los = x == null ? (this.ot ? d * 10 : -d * 15) : clamp(x, -GOAL + 1, GOAL - 1); if (x != null && this.los * d < -GOAL + 5) this.los = -d * (GOAL - 5);
    this.by = 0; this.down = 1; this.line = this.los + d * 10; this.fromX = this.los; this.emit('drive', { t: this.off }); this.toCall();
  }
  toCall() {
    this.phase = 'call'; this.pt = 0; this.play = this.def = -1; const b = this.ball; b.own = b.air = null; b.z = 0.25; this.kick = null; this.result = null;
    for (const P of this.pl) P.human = 0; for (const c of this.ctl) { c.cur = null; c.held = 0; c.used = c.stale = false; } const n = [0, 0]; for (const c of this.ctl) { const k = n[c.team]++, o = c.team === this.off; this.take(c, this.T(c.team, o ? (k ? 1 : 0) : k ? 3 : 0)); c.sel = 0; c.main = !k; }
  }
  plays() { return this.kickYards() <= 40 ? 6 : 5; }          // the field goal card shows in range
  kickYards() { return this.toGoal + 13; }                    // the posts stand at the back of the end zone, the kicker five yards behind the ball
  person(t) { for (const c of this.ctl) if (c.team === t && c.main) return c; return null; }
  callStep() {
    for (const c of this.ctl) {
      if (!c.main) continue; const o = c.team === this.off, n = o ? this.plays() : DEFS.length, I = c.in, was = c.lr || 0, now = I.x > 0.5 ? 1 : I.x < -0.5 ? -1 : 0; c.lr = now; if ((o ? this.play : this.def) >= 0) continue;
      if (now && now !== was) { c.sel = (c.sel + now + n) % n; this.emit('card'); } if (I.ap && this.pt > 0.25) { if (o) this.play = c.sel; else this.def = c.sel; this.emit('pick'); }
    }
    if (this.pt > 0.5) { if (this.play < 0 && !this.person(this.off)) this.play = this.pickPlay(); if (this.def < 0 && !this.person(1 - this.off)) this.def = this.pickDef(); }
    if (this.play >= 0 && this.def >= 0) this.lineUp();
  }
  pickPlay() {
    const need = Math.abs(this.line - this.los), r = this.rnd(), late = this.idx >= this.drives * 2 - 1, behind = this.score[1 - this.off] - this.score[this.off];
    if (this.down === 4 && this.plays() === 6 && need > 2.5 && !(late && behind > 3) && this.kickYards() < 24 + this.L(this.off).rk * 6) return 5;
    if (need > 11) return r < 0.4 ? 1 : r < 0.75 ? 2 : 0; if (need < 3.5) return r < 0.4 ? 4 : r < 0.6 ? 3 : r < 0.85 ? 0 : 2; return r < 0.3 ? 0 : r < 0.48 ? 1 : r < 0.7 ? 2 : r < 0.86 ? 3 : 4;
  }
  pickDef() { const need = Math.abs(this.line - this.los), r = this.rnd(); return need > 9 ? (r < 0.35 ? 0 : r < 0.8 ? 1 : 2) : r < 0.5 ? 0 : r < 0.75 ? 1 : 2; }
  spot(P) { const d = dirOf(this.off), o = P.team === this.off, a = o ? FORM[P.i] : DEFS[Math.max(0, this.def)].at[P.i], m = P.i === 3 && o || P.i === 0 && !o ? this.flip : 1; return [clamp(this.los + a[0] * d * (o ? 1 : 1), -END + 1, END - 1), a[1] * m]; }
  lineUp() { this.phase = 'set'; this.pt = 0; this.flip = this.rnd() < 0.5 ? 1 : -1; this.snapAt = 0.9 + this.rnd() * 0.7; for (const c of this.ctl) c.tgt = PLAYS[this.play].first || 1; this.emit('set'); }
  // everyone jogs to their mark, then the snap: the person on offence presses, the CPU goes when it is ready
  walk(ready) {
    let all = true; for (const P of this.pl) { const [x, y] = this.spot(P), dx = x - P.x, dy = y - P.y, m = Math.hypot(dx, dy); if (m > 0.15) { const v = clamp(m * 3.6, 1.4, 14), ex = dx / m * v - P.vx, ey = dy / m * v - P.vy, e = Math.hypot(ex, ey), s = e ? Math.min(1, 34 * STEP / e) : 0; P.vx += ex * s; P.vy += ey * s; P.x += P.vx * STEP; P.y += P.vy * STEP; P.h = wrap(P.h + clamp(wrap(Math.atan2(dy, dx) - P.h), -10 * STEP, 10 * STEP)); if (m > 0.4) all = false; } else { P.vx = P.vy = 0; const w = P.team ? Math.PI : 0; P.h = wrap(P.h + clamp(wrap(w - P.h), -9 * STEP, 9 * STEP)); } P.down = Math.max(0, P.down - STEP); }
    const b = this.ball; b.x += (this.los - b.x) * 0.08; b.y += (this.by - b.y) * 0.08; b.z += (0.25 - b.z) * 0.1; return all;
  }
  setStep() {
    const all = this.walk() || this.pt > 2.2, c = this.person(this.off); if (c && c.in.ap && this.pt > 0.25) this.ask = true; if (!all) { this.snapAt = Math.max(this.snapAt, this.pt + 0.35); return; }
    if (c ? this.ask || this.pt > 12 : this.pt > this.snapAt) this.snap();
  }
  snap() {
    this.ask = false; const b = this.ball; for (const P of this.pl) { const [x, y] = this.spot(P), h = P.team ? Math.PI : 0; P.place(x, y); P.h = h; P.shed = 0; }
    this.cur = PLAYS[this.play]; this.phase = 'live'; this.pt = 0; this.thrown = false; this.stats.plays++; this.start = this.los; this.crossed = false; for (const c of this.ctl) { c.held = 0; c.in.ap = c.in.ar = c.in.bp = false; c.wait = c.in.a; }
    b.own = this.T(this.off, 0); b.air = null; this.emit('snap'); for (let i = 4; i < 6; i++) this.T(1 - this.off, i).shed = this.shedTime(1 - this.off);
    if (this.cur.kick) { this.phase = 'kick'; this.kick = { y: this.kickYards(), at: -1, off: 0 }; if (!this.person(this.off)) { this.kick.cpu = 0.9 + this.rnd() * 0.8; } }
    if (this.cur.run) this.handoff = 0.42;
  }
  shedTime(t, k = 1) { return this.L(t).shed * k * (0.45 + this.rnd() * 1.1); }
  // ---------- people
  take(c, P) { if (!P || P === c.cur || P.human) return; if (c.cur) c.cur.human = 0; c.cur = P; P.human = c.n; c.held = 0; }
  carryTo(P) { if (P.human) return; let best = null; for (const c of this.ctl) if (c.team === P.team && (!best || far(c.cur, P) < far(best.cur, P))) best = c; if (this.ctl.length > 1 && this.ctl[0].team === this.ctl[1].team && P.team === this.off && !this.pick) best = this.ctl[0]; if (best) this.take(best, P); }
  near(t, x, y) { let b = null, bd = 1e9; for (let i = 0; i < 6; i++) { const P = this.T(t, i); if (P.human || P.down > 0.2 || i > 3 && P.block) continue; const d = Math.hypot(P.x - x, P.y - y); if (d < bd) { bd = d; b = P; } } return b; }
  control(c) {
    const P = c.cur, I = c.in, b = this.ball, mine = P.team === this.off, A = b.air; P.in.x = I.x; P.in.y = I.y;
    // the stick was steering the passer: it does not count for the receiver until it moves
    if (c.stale) { if (Math.hypot(I.x - c.hx, I.y - c.hy) > 0.35) c.stale = false; else P.in.x = P.in.y = 0; } if (c.wait) { if (!I.a) c.wait = false; I.ar = false; }
    if (b.own === P) {
      if (P.i === 0 && mine && !this.crossed && !this.cur.run && !this.pick) {   // the passer: tap for a bullet, hold for a lob, b for the next receiver
        if (I.bp) { c.tgt = c.tgt % 3 + 1; this.emit('target'); } if (c.wait) return; if (I.a) c.held += STEP; if (I.ar && c.held > 0 || I.ap && I.ar) { this.pass(P, this.T(P.team, c.tgt), c.held > HOLD); c.held = 0; } return;
      }
      if (I.ap && P.bcd <= 0) { P.burst = BURST; P.bcd = 3.6; this.emit('burst', { p: P }); } if (I.bp && P.jcd <= 0) this.dodge(P, I.y); return;
    }
    if (A) {   // nobody steering: run to where the ball comes down
      const mate = P.team === A.team; if (P === A.to || !mate) { if (Math.hypot(P.in.x, P.in.y) < 0.2 && P === A.to) { const dx = A.x1 - P.x, dy = A.y1 - P.y, m = Math.hypot(dx, dy); if (m > 0.25) { P.in.x = dx / m; P.in.y = dy / m; } } }
      if (I.bp && !c.used) { c.used = true; P.leap = 0; this.emit('leap', { p: P }); } if (!mate && I.ap) this.take(c, this.near(P.team, A.x1, A.y1)); return;
    }
    const O = b.own; if (O && O.team !== P.team) { if (I.ap) this.take(c, this.near(P.team, O.x + O.vx * 0.4, O.y + O.vy * 0.4)); if (I.bp && P.dcd <= 0) this.lunge(P, I.x, I.y, O); }
  }
  dodge(P, y) { P.juke = JUKE; P.jcd = JUKE_CD; P.jy = Math.abs(y) > 0.3 ? Math.sign(y) : this.rnd() < 0.5 ? -1 : 1; this.emit('juke', { p: P }); }
  lunge(P, x, y, O) { let m = Math.hypot(x, y); const dx = O.x + O.vx * 0.15 - P.x, dy = O.y + O.vy * 0.15 - P.y, d = Math.hypot(dx, dy) || 1; if (m < 0.2 || d < 4.5 && (dx * x + dy * y) / (d * m) > 0.4) { x = dx / d; y = dy / d; m = 1; } P.lx = x / m; P.ly = y / m; P.dive = DIVE; P.dcd = 1.7; P.h = Math.atan2(y, x); this.emit('dive', { p: P }); }
  // ---------- passing: the ball is led to where the route will be when it gets there
  ahead(Q, T) {   // Q's place T seconds from now on its route
    let x = Q.x, y = Q.y, left = VM * (Q.team === this.off ? this.L(Q.team).speed : 1) * 0.95 * T, i = Q.wp; const r = this.cur.r[Q.i]; if (Q.human) return [Q.x + Q.vx * T, Q.y + Q.vy * T]; if (!r) return [x, y];
    while (i < r.length && left > 0) { const [px, py] = this.route(Q, i), d = Math.hypot(px - x, py - y); if (d > left) { x += (px - x) / d * left; y += (py - y) / d * left; left = 0; } else { x = px; y = py; left -= d; i++; } } return [x, y];
  }
  route(Q, i) { const d = dirOf(this.off), a = FORM[Q.i], p = this.cur.r[Q.i][i], y0 = Q.i === 3 ? a[1] * this.flip : a[1], s = -Math.sign(y0); return [clamp(this.los + (a[0] + p[0]) * d, -END + 0.8, END - 0.8), clamp(y0 + p[1] * s, -WY + 0.8, WY - 0.8)]; }
  lead(P, Q, lob) { const v = lob ? LOB : BULLET; let T = Math.max(0.2, far(P, Q) / v), p = null; for (let i = 0; i < 3; i++) { p = this.ahead(Q, T + 0.05); T = Math.max(0.2, Math.hypot(p[0] - P.x, p[1] - P.y) / v); } return [clamp(p[0], -END + 0.6, END - 0.6), clamp(p[1], -WY + 0.7, WY - 0.7), T]; }
  // yards between a throw to Q now and the nearest defender when it gets there
  open(Q, lob) { const P = this.ball.own; if (!P) return 0; const [x, y, T] = this.lead(P, Q, lob); let m = 9; for (let i = 0; i < 6; i++) { const D = this.T(1 - Q.team, i); if (D.down > 0 || D.block) continue; m = Math.min(m, Math.hypot(D.x + D.vx * T * 0.7 - x, D.y + D.vy * T * 0.7 - y)); if (!lob) { const u = clamp(((D.x - P.x) * (x - P.x) + (D.y - P.y) * (y - P.y)) / ((x - P.x) ** 2 + (y - P.y) ** 2 || 1), 0, 1); if (u > 0.12 && u < 0.92) m = Math.min(m, Math.hypot(P.x + (x - P.x) * u - D.x, P.y + (y - P.y) * u - D.y) + 0.5); } } return m; }
  pass(P, Q, lob, away) {
    const b = this.ball; let [x, y, T] = this.lead(P, Q, lob); const d = Math.hypot(x - P.x, y - P.y); let press = 9; for (let i = 0; i < 6; i++) { const D = this.T(1 - P.team, i); if (D.down <= 0) press = Math.min(press, far(D, P)); }
    const e = (0.22 + d * 0.022) * (P.human ? (this.assist ? 0.8 : 1.5) : this.L(P.team).err) * (press < 2 ? 1.8 : 1) * (Math.hypot(P.vx, P.vy) > 4 ? 1.35 : 1), g = () => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.4; x += g() * e; y += g() * e; if (away) { y = Math.sign(Q.y || 1) * (WY + 2.5); x = P.x + dirOf(P.team) * 14; T = 1.1; }
    b.own = null; b.air = { x0: b.x, y0: b.y, x1: x, y1: y, z0: 1.9, z1: 1.45, t: 0, T, lob, to: Q, team: P.team, by: P, tried: 0 }; b.air.vz = (b.air.z1 - b.air.z0 + G / 2 * T * T) / T; P.throwT = 0.35; P.h = Math.atan2(y - P.y, x - P.x); this.thrown = true; this.stats.passes[P.team]++; this.emit('pass', { p: P, lob }); for (const c of this.ctl) c.used = false;
    if (!away) this.carryTo(Q); for (const c of this.ctl) if (c.cur === Q) { c.stale = true; c.hx = c.in.x; c.hy = c.in.y; } for (const c of this.ctl) if (c.team !== P.team && far(c.cur, { x, y }) > 7) this.take(c, this.near(c.team, x, y));
  }
  flight() {
    const b = this.ball, A = b.air; A.t += STEP; const u = Math.min(1, A.t / A.T); b.x = lerp(A.x0, A.x1, u); b.y = lerp(A.y0, A.y1, u); b.z = A.z0 + A.vz * A.t - G / 2 * A.t * A.t;
    // a defender in the lane gets one try at a low ball
    if (u < 0.93 && A.t > 0.1 && b.z < 2.5) for (let i = 0; i < 6; i++) { const D = this.T(1 - A.team, i); if (D.down > 0 || A.tried & 1 << i || Math.hypot(D.x - b.x, D.y - b.y) > (D.leap < 0.35 ? 1.3 : 0.7)) continue; A.tried |= 1 << i; const L = this.L(D.team), r = this.rnd(); if (r < L.pick * 0.4) return this.steal(D); if (r < L.pick * 0.4 + 0.22) return this.drop('tipped', D); }
    if (u < 1) return; if (Math.abs(A.y1) > WY || Math.abs(A.x1) > END) return this.drop('wide');
    let R = null, D = null, ro = 1.6, dd = 1.5; for (const P of this.pl) { if (P.down > 0 || P.i > 3 && P.team === A.team || P === A.by) continue; const q = far(P, b) - (P.leap < 0.4 ? 0.55 : 0); if (P.team === A.team) { if (q < ro) { ro = q; R = P; } } else if (q < dd) { dd = q; D = P; } }
    if (!R && !D) return this.drop('missed'); if (!R) return this.rnd() < this.L(D.team).pick ? this.steal(D) : this.drop('broken', D);
    const p = D ? clamp(0.6 + (dd - ro) * 0.4 + (R.leap < 0.4 ? 0.14 : 0) + (R.human ? 0.05 : 0) - (this.L(D.team).pick - 0.24) * 0.4, 0.12, 0.94) : ro > 1.1 ? 0.78 : 0.97; if (this.rnd() < p) return this.caught(R); if (D && dd < ro + 0.4 && this.rnd() < this.L(D.team).pick * 0.8) return this.steal(D); this.drop(D ? 'broken' : 'dropped', D || R);
  }
  caught(R) { const b = this.ball; b.own = R; b.air = null; R.catchT = 0.3; this.stats.caught[R.team]++; this.crossed = true; this.emit('catch', { p: R }); this.carryTo(R); this.chase(R); }
  steal(D) { const b = this.ball; b.own = D; b.air = null; D.catchT = 0.3; this.pick = D; this.stats.picks[D.team]++; this.crossed = true; this.emit('steal', { p: D }); this.carryTo(D); this.chase(D); for (const P of this.pl) { P.block = null; P.seen = 0; } }
  drop(why, p) { const b = this.ball, A = b.air; b.air = null; b.loose = { vx: (this.rnd() - 0.5) * 4, vy: (this.rnd() - 0.5) * 4, vz: 2 }; this.dead('incomplete', { how: why, p, to: A && A.to }); }
  chase(O) { for (const c of this.ctl) if (c.team !== O.team && far(c.cur, O) > 6) this.take(c, this.near(c.team, O.x, O.y)); }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; const b = this.ball; for (const P of this.pl) { P.ox = P.x; P.oy = P.y; } b.ox = b.x; b.oy = b.y; b.oz = b.z; if (this.phase === 'over') return;
    if (this.phase === 'call') { this.walk(); this.callStep(); return; } if (this.phase === 'set') return this.setStep(); if (this.phase === 'kick') return this.kickStep();
    if (this.phase === 'dead') { this.after(); return; }
    for (const c of this.ctl) this.control(c); if (this.phase !== 'live') return;
    if (this.cur.run && this.handoff > 0 && (this.handoff -= STEP) <= 0 && b.own && b.own.i === 0) { const R = this.T(this.off, 3); b.own = R; this.crossed = true; this.stats.runs[this.off]++; this.emit('hand', { p: R }); this.carryTo(R); }
    for (const P of this.pl) { this.timers(P); if (!P.human) this.brain(P); if (this.phase !== 'live') return; }
    this.blocks(); for (const P of this.pl) this.move(P); this.bump();
    if (b.air) { this.flight(); return; } const O = b.own; if (!O) return; b.x = O.x + Math.cos(O.h) * 0.3; b.y = O.y + Math.sin(O.h) * 0.3; b.z = 1.25;
    if (!this.crossed && O.i === 0 && (O.x - this.los) * dirOf(this.off) > 0) { this.crossed = true; this.stats.runs[this.off]++; this.emit('scramble', { p: O }); }
    const d = dirOf(O.team); if (O.x * d >= GOAL) return this.dead('td', { p: O }); if (Math.abs(O.y) > WY || Math.abs(O.x) > END) return this.dead('out', { p: O }); this.tackles(O);
  }
  timers(P) { for (const k of ['down', 'juke', 'jcd', 'burst', 'bcd', 'dive', 'dcd', 'free', 'slow', 'throwT', 'catchT']) if (P[k] > 0) P[k] -= STEP; P.leap += STEP; }
  move(P) {
    const I = P.in, O = this.ball.own === P, L = this.L(P.team); let k = VM * (P.human ? 0.985 : L.speed) * (P.i > 3 ? 0.8 : 1); if (O) k *= P.i === 0 && !this.crossed ? 0.78 : 0.94; if (P.burst > 0) k *= 1.24; if (P.slow > 0) k *= 0.5; if (P.block) k *= 0.16; let x = I.x, y = I.y, a = ACC;
    if (P.down > 0) { x = y = 0; a = 12; } else if (P.dive > 0) { x = P.lx; y = P.ly; k = 11.5; a = 90; } else if (P.dcd > 1.1) k *= 0.3; if (P.juke > 0) { y = clamp(y * 0.3 + P.jy * 1.25, -1.3, 1.3); a = 60; }
    const m = Math.hypot(x, y); if (m > 1 && P.juke <= 0) { x /= m; y /= m; } const dx = x * k - P.vx, dy = y * k - P.vy, d = Math.hypot(dx, dy), s = Math.min(d, a * STEP); if (d > 0) { P.vx += dx / d * s; P.vy += dy / d * s; }
    P.x += P.vx * STEP; P.y += P.vy * STEP; if (m > 0.1 && P.dive <= 0) P.h = wrap(P.h + clamp(wrap(Math.atan2(y * (P.juke > 0 ? 0.3 : 1), x) - P.h), -10 * STEP, 10 * STEP)); if (!O) { P.x = clamp(P.x, -END - 1, END + 1); P.y = clamp(P.y, -WY - 1.2, WY + 1.2); }
  }
  bump() { const S = this.pl; for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) { const A = S[i], B = S[j], dx = B.x - A.x, dy = B.y - A.y; if (dx > 0.8 || dx < -0.8 || dy > 0.8 || dy < -0.8 || A.down > 0 || B.down > 0) continue; const d = Math.hypot(dx, dy) || 0.01, o = 0.8 - d; if (o > 0) { A.x -= dx / d * o / 2; A.y -= dy / d * o / 2; B.x += dx / d * o / 2; B.y += dy / d * o / 2; } } }
  // a blocker in front of a defender holds them up until they shed it
  blocks() {
    const O = this.ball.own, t = O ? O.team : this.off; for (const P of this.pl) if (P.block && (P.block.down > 0 || P.down > 0 || far(P, P.block) > 1.7)) { P.block = null; P.free = 0.7; }
    for (let i = 0; i < 6; i++) { const D = this.T(1 - t, i); if (D.block) { D.shed -= STEP * (D.human && (Math.hypot(D.in.x, D.in.y) > 0.3) ? 1.6 : 1); if (D.shed <= 0) { D.block.block = null; D.block.free = 0.9; D.block = null; D.free = 1.6; this.emit('shed', { p: D }); } continue; } if (D.down > 0 || D.free > 0 || D.dive > 0) continue;
      for (let j = 1; j < 6; j++) { const B = this.T(t, j); if (B === O || B.block || B.down > 0 || B.free > 0 || B.human || !this.crossed && j < 4 || far(B, D) > 1.15) continue; B.block = D; D.block = B; D.shed = this.shedTime(D.team, j > 3 ? (this.crossed ? 0.6 : 1) : 0.42); break; } }
  }
  tackles(O) {
    for (let i = 0; i < 6; i++) { const D = this.T(1 - O.team, i), d = far(D, O), reach = D.dive > 0 ? 1.3 : 0.95; if (D.down > 0 || D.block || d > reach || D.slow > 0) continue;
      if (O.juke > 0) { D.down = FELL; D.dive = 0; this.stats.jukes[O.team]++; this.emit('miss', { p: D, o: O }); continue; }
      const p = (D.human ? (D.dive > 0 ? 0.94 : 0.84) : this.L(D.team).tackle + (D.dive > 0 ? 0.06 : 0)) + O.hits * 0.25 - (O.catchT > 0 ? 0.1 : 0) + (O.i === 0 ? 0.2 : 0); if (this.rnd() < p) { D.lx = D.x; this.emit('tackle', { p: O, d: D, sack: O.i === 0 && O.team === this.off && !this.crossed }); O.vx = O.vx * 0.3 + D.vx * 0.35; O.vy = O.vy * 0.3 + D.vy * 0.35; O.down = D.down = 1.5; return this.dead('tackle', { p: O, d: D }); }
      O.hits++; O.slow = 0.35; D.down = FELL; this.emit('broken', { p: O, d: D });
    }
  }
  // ---------- the whistle: work out what the play did, show it, then set the next one up
  dead(why, o) {
    const b = this.ball, d = dirOf(this.off), P = o.p, team = b.own ? b.own.team : this.off, x = b.own ? clamp(b.own.x, -END, END) : this.los; this.phase = 'dead'; this.pt = 0; const R = this.result = Object.assign({ why, team, x, gain: 0, next: '', wait: 1.7 }, o); this.pick2 = !!this.pick; this.pick = null; for (const c of this.ctl) c.in.ap = false;
    if (why === 'td') { this.score[team] += 7; this.stats.tds[team]++; if (team === this.off) this.stats.yards[team] += this.toGoal; R.next = 'drive'; R.spot = null; R.wait = 3; R.gain = this.toGoal; this.emit('td', { t: team, p: P }); this.end(); return; }
    if (team !== this.off) { R.next = 'drive'; R.spot = Math.abs(x) > GOAL && x * dirOf(team) < 0 ? -dirOf(team) * 15 : x; R.wait = 2.2; this.emit('turn', { t: team }); this.end(); return; }
    if (why !== 'incomplete') { R.gain = (x - this.los) * d; this.stats.yards[team] += R.gain; if (this.thrown === false && P && P.i === 0 && !this.crossed) this.stats.sacks[1 - team]++; if (x * d <= -GOAL) { this.score[1 - team] += 2; R.next = 'drive'; R.spot = null; R.wait = 2.4; this.emit('safety', { t: 1 - team }); this.end(); return; } }
    const nx = why === 'incomplete' ? this.los : x; R.spot = nx; if ((this.line - nx) * d <= 0) { R.next = 'first'; this.stats.firsts[team]++; } else if (this.down >= 4) { R.next = 'drive'; R.wait = 2.2; this.emit('downs', { t: 1 - team }); this.end(); return; } else R.next = 'down'; this.emit('end', R);
  }
  // was that the last play? the side with the last drive does not need it when it is already ahead
  end() { const n = this.idx + 1, left = this.drives * 2 - n, s = this.score; this.done = left <= 0 && n % 2 === 0 && s[0] !== s[1] || left === 1 && s[(this.first + n) & 1] > s[(this.first + n + 1) & 1] || left < 0 && n % 2 === 1 && s[(this.first + n) & 1] > s[(this.first + n + 1) & 1]; }
  after() {
    const R = this.result, b = this.ball; for (const P of this.pl) { P.in.x = P.in.y = 0; if (R.why === 'td' && P.team === R.team && P !== R.p && P.i < 4) { const m = far(P, R.p); if (m > 1.8) { P.in.x = (R.p.x - P.x) / m * 0.8; P.in.y = (R.p.y - P.y) / m * 0.8; } } P.block = null; if (P.down > 0 && this.pt < R.wait - 0.5) P.down = Math.max(P.down, 0.2); this.timers(P); this.move(P); }
    if (b.loose) { const q = b.loose; q.vz -= G * STEP; b.x += q.vx * STEP; b.y += q.vy * STEP; b.z += q.vz * STEP; if (b.z < 0.15) { b.z = 0.15; q.vz *= -0.5; q.vx *= 0.7; q.vy *= 0.7; } } else if (b.own) { b.x = b.own.x + Math.cos(b.own.h) * 0.3; b.y = b.own.y + Math.sin(b.own.h) * 0.3; b.z = b.own.down > 0 ? 0.35 : 1.25; }
    if (this.pt < R.wait) return; b.loose = null; if (this.done) { this.phase = 'over'; this.winner = this.score[0] > this.score[1] ? 0 : 1; this.emit('over'); return; }
    if (R.next === 'drive') { this.idx++; this.startDrive(this.ot ? null : R.spot); return; }
    const d = dirOf(this.off); this.los = clamp(R.spot, -GOAL + 0.6, GOAL - 0.6); if (R.next === 'first') { this.down = 1; this.line = this.los + d * 10; if (this.line * d > GOAL) this.line = d * GOAL; } else this.down++; this.toCall();
  }
  // ---------- the field goal: stop the swinging needle near the middle. Further out the middle is narrower
  needle() { return Math.sin(Math.max(0, this.pt - 0.5) * (2.5 + this.kick.y * 0.035)); }
  width() { return clamp(0.62 - this.kick.y * 0.0125, 0.1, 0.5); }
  kickStep() {
    const K = this.kick, b = this.ball, d = dirOf(this.off), Q = this.T(this.off, 0); for (const P of this.pl) { this.timers(P); P.in.x = P.in.y = 0; this.move(P); }
    if (K.at < 0) { b.own = null; b.x = lerp(b.x, Q.x + d * 0.7, 0.1); b.y = lerp(b.y, Q.y, 0.1); b.z = 0.25; const c = this.person(this.off), I = c && c.in; if (c ? I.ap && this.pt > 0.55 || this.pt > 6 : this.pt > K.cpu) { K.at = this.pt; K.off = c ? (this.pt > 6 ? 1 : this.needle()) : this.rnd() < clamp(this.L(this.off).kick + (24 - K.y) * 0.02, 0.15, 0.98) ? (this.rnd() - 0.5) * this.width() * 1.6 : (this.rnd() < 0.5 ? -1 : 1) * (this.width() * 1.3 + this.rnd() * 0.4); K.good = Math.abs(K.off) <= this.width(); K.x0 = b.x; K.y0 = b.y; Q.throwT = 0.35; this.emit('kick'); } return; }
    const T = 1.5, u = (this.pt - K.at) / T, tx = d * (END + 5), side = K.off / this.width() * 1.9; if (u <= 1) { b.x = lerp(K.x0, tx, u); b.y = lerp(K.y0, side, u); b.z = 0.25 + 26 * u * (1 - u) + 1.5 * u; }
    if (u >= 0.86 && !K.told) { K.told = true; if (K.good) this.score[this.off] += 3; this.emit(K.good ? 'fg' : 'nofg', { t: this.off }); } if (u > 1.05) { this.phase = 'dead'; this.pt = 0; b.own = null; this.result = { why: 'kick', team: this.off, next: 'drive', spot: K.good ? null : clamp(this.los, -15, 15), wait: 1.4, x: this.los, gain: 0 }; this.end(); }
  }
  // ---------- the CPU
  brain(P) {
    const b = this.ball, O = b.own, A = b.air, I = P.in, L = this.L(P.team), d = dirOf(P.team), off = P.team === (O ? O.team : this.off); P.think -= STEP; const go = (x, y, k = 1) => { const dx = x - P.x, dy = y - P.y, m = Math.hypot(dx, dy); if (m < 0.2) { I.x = I.y = 0; } else { const q = Math.min(1, m / 1.2) * k; I.x = dx / m * q; I.y = dy / m * q; } }; if (P.down > 0) return;
    if (off) {
      if (O === P) { if (P.i === 0 && !this.crossed && !this.pick) return this.passer(P, L, go); return this.runner(P, L, d); }
      if (A && P === A.to) return go(A.x1, A.y1); if (P.i === 0 && !this.pick) { I.x = I.y = 0; return; }
      // a line player keeps between the nearest free rusher and the passer. Once someone runs with it, everyone blocks
      if (P.i > 3 || this.crossed || this.cur.run) { if (P.block) { go(P.block.x, P.block.y); return; } const C = O || this.T(this.off, 0); let q = null, bd = 1e9; for (let i = 0; i < 6; i++) { const D = this.T(1 - P.team, i); if (D.down > 0 || D.block) continue; const e = far(D, P) + far(D, C) * 0.6; if (e < bd) { bd = e; q = D; } } if (!q) return go(P.x + d * 4, P.y); const m = far(q, C) || 1, k = Math.min(1, m * 0.4); return go(q.x + (C.x - q.x) / m * k, q.y + (C.y - q.y) / m * k); }
      const r = this.cur.r[P.i]; if (!r) return go(P.x, P.y); if (P.wp < r.length) { const [x, y] = this.route(P, P.wp); if (Math.hypot(x - P.x, y - P.y) < 0.6) P.wp++; else { const m = Math.hypot(x - P.x, y - P.y); I.x = (x - P.x) / m * 0.95; I.y = (y - P.y) / m * 0.95; return; } } if (this.cur.stop[P.i]) { I.x = I.y = 0; P.h = Math.atan2(b.y - P.y, b.x - P.x); } else { I.x = d * 0.5; I.y = 0; if (P.x * d > END - 1.5) { I.x = 0; I.y = Math.sin(this.pt * 2 + P.i) * 0.6; } } return;
    }
    // defence. A carrier past the line (or a run, once it is read) is everyone's
    if (P.block && !(O && this.crossed)) return go(P.block.x - d * 0, P.block.y); const run = O && (this.crossed || this.pick); if (run) { P.seen += STEP; if (P.seen > L.react * (this.cur.run && !this.thrown ? 1.5 : 0.8) || P.i > 3) { const t = clamp(far(P, O) / 9, 0, 1.1), gd = dirOf(O.team), deep = P.i === 3 && far(P, O) > 6 ? 2.5 : 0; go(O.x + O.vx * t + gd * (0.3 + deep), O.y + O.vy * t * 0.9); if (far(P, O) < 2 && P.dcd <= 0 && this.rnd() < 1.1 * STEP) this.lunge(P, 0, 0, O); return; } }
    if (A) { P.seen += STEP; const m = Math.hypot(A.x1 - P.x, A.y1 - P.y); if (P.i < 4 && P.seen > L.react && m < 11) { if (m < 1.4 && A.T - A.t < 0.25) P.leap = Math.min(P.leap, L.rk ? 0.2 : 9); return go(A.x1, A.y1); } }
    const call = this.def, Q = this.T(this.off, 0), dl = dirOf(this.off); if (P.i > 3 || P.i === 0 && call === 2) return go(Q.x, Q.y);
    const k = 1 - Math.exp(-STEP / L.react), man = R => { P.sx += (R.x + R.vx * 0.18 - P.sx) * k; P.sy += (R.y + R.vy * 0.18 - P.sy) * k; const m = Math.abs(P.x - R.x); go(P.sx + dl * clamp(m * 0.35, 0.5, 2.2), P.sy * 0.94); };
    if (this.pt < STEP * 2) { P.sx = P.x; P.sy = P.y; } if (call !== 1 && (P.i === 1 || P.i === 2)) return man(this.T(this.off, P.i)); if (P.i === 0 && call === 0 || P.i === 3 && call === 2) return man(this.T(this.off, 3));
    // zones: a home spot, pulled towards the nearest receiver in it. The deep player never lets anyone behind
    const home = P.i === 3 ? [14, 0] : P.i === 0 ? [6, 0] : [8, P.i === 1 ? -8.5 : 8.5]; let hx = this.los + home[0] * dl, hy = home[1], bd = P.i === 3 ? 12 : 7.5, R = null; for (let i = 1; i < 4; i++) { const q = this.T(this.off, i), e = Math.hypot(q.x - hx, q.y - hy); if (e < bd) { bd = e; R = q; } }
    if (P.i === 3) { let mx = hx; for (let i = 1; i < 4; i++) mx = dl > 0 ? Math.max(mx, this.T(this.off, i).x + 1.5) : Math.min(mx, this.T(this.off, i).x - 1.5); hx = mx; if (R) hy = lerp(hy, R.y, 0.55); } else if (R) { hx = lerp(hx, R.x, 0.65); hy = lerp(hy, R.y, 0.65); } P.sx += (hx - P.sx) * k; P.sy += (hy - P.sy) * k; go(clamp(P.sx, -END + 1, END - 1), P.sy);
  }
  passer(P, L, go) {
    const d = dirOf(P.team), t = this.pt; let near = 9, D = null; for (let i = 0; i < 6; i++) { const q = this.T(1 - P.team, i), e = far(q, P); if (q.down <= 0 && !q.block && e < near) { near = e; D = q; } }
    if (this.cur.run) return go(P.x, P.y); go(this.los - d * 6.2, 0, 0.8); if (D && near < 3.5) { const s = P.y - D.y >= 0 ? 1 : -1; P.in.x = -d * 0.2; P.in.y = s * (Math.abs(P.y) > WY - 3 ? 0 : 0.9); }
    if (P.think > 0 || t < 0.65) return; P.think = L.think * (0.7 + this.rnd() * 0.6); let best = null, bs = -9, lob = false; const need = (this.line - this.los) * d;
    for (let i = 1; i < 4; i++) { const Q = this.T(P.team, i); for (let l = 0; l < 2; l++) { const p = this.lead(P, Q, l), o = Math.min(5, this.open(Q, l)) + (this.rnd() - 0.5) * L.err, g = (p[0] - this.los) * d; if (g < -1 && t < 2.5) continue; const s = o + clamp(g, -4, 18) * 0.07 + (g >= need ? 0.5 : 0) - (l ? 0.4 : 0); if (o > L.read - Math.max(0, t - 2) * 0.45 - (near < 3 ? 0.5 : 0) && s > bs) { bs = s; best = Q; lob = !!l; } } }
    if (best) return this.pass(P, best, lob); if (near < 1.9 && t > 1.6 && L.rk && this.rnd() < 0.5) return this.pass(P, this.T(P.team, P.y > 0 ? 2 : 1), true, true);
    if (t > 3.4 || near < 2.5 && t > 1.8) { P.in.x = d; P.in.y = P.y > 0 ? 0.5 : -0.5; P.think = 0.6; P.bolt = 1; }
  }
  // someone with the ball: try a few headings and take the one with the most room towards the goal
  runner(P, L, d) {
    if (P.think <= 0) {
      P.think = L.think * 0.5; let bs = -1e9; const sweep = this.cur.run && P.i === 3 && !this.pick && P.wp < this.cur.run.length - 1;
      if (sweep) { const p = this.cur.run[P.wp], x = this.los + p[0] * d, y = p[1] * this.flip * (this.play === 4 ? -0.4 : 1), m = Math.hypot(x - P.x, y - P.y); if (m < 1.2 || (P.x - x) * d > 0) P.wp++; else { P.ax = (x - P.x) / m; P.ay = (y - P.y) / m; } }
      for (let i = -4; i <= 4; i++) { const a = i * 0.32, ax = Math.cos(a) * d, ay = Math.sin(a); let s = Math.cos(a) * 1.3; for (let j = 0; j < 6; j++) { const D = this.T(1 - P.team, j); if (D.down > 0 || D.block) continue; for (const t of [0.35, 0.75]) { const e = Math.hypot(P.x + ax * VM * t - D.x - D.vx * t * 0.5, P.y + ay * VM * t - D.y - D.vy * t * 0.5); if (e < 3.2) s -= (3.2 - e) * (t < 0.5 ? 0.55 : 0.3); } } const ey = P.y + ay * 6; if (Math.abs(ey) > WY - 0.8) s -= (Math.abs(ey) - WY + 0.8) * 0.5; if (sweep) s += (ax * P.ax + ay * P.ay) * 1.6; if (s > bs) { bs = s; P.gx = ax; P.gy = ay; } }
      let n = 9; for (let j = 0; j < 6; j++) { const D = this.T(1 - P.team, j); if (D.down <= 0 && !D.block) n = Math.min(n, far(D, P)); } if (n < 1.9 && P.jcd <= 0 && this.rnd() < 0.1 + L.rk * 0.12) this.dodge(P, 0); if (n > 2 && P.bcd <= 0 && L.rk && this.rnd() < 0.25) { P.burst = BURST; P.bcd = 3.6; }
    } P.in.x = P.gx || d; P.in.y = P.gy || 0;
  }
}
