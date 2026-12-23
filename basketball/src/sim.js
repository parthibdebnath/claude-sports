// sim.js: three-a-side basketball: dribbling, passes, timed shots, dunks, blocks, steals, rebounds, the shot clock, and the CPU
// Metres and seconds, no DOM. x along the court (team 0 attacks +x), y down the screen, z up. The middle of the court is (0, 0)
const STEP = 1 / 120, N3 = 3, G = 9.8;
const LX = 13, LY = 7.2, HX = 11.6, RIM = 3.4, ARC = 6.4;     // half length, half width, where the hoops are, their height, the three-point radius
const VM = 7, ACC = 28, SHOTCLOCK = 15;
const RISE = 0.62, SWEET = 0.44;                         // a held shot goes up for RISE seconds, best let go at SWEET
const JUMP = 0.62, REACH = 2.5;
const dirOf = t => t ? -1 : 1, hoopX = t => dirOf(t) * HX;     // the hoop team t shoots at
// speed: share of top speed. react: seconds before a shot is contested. think: between looks. aim: how well shots are timed (0..1)
// help: defenders step across when a team-mate is beaten. steal: tries per second when close. block: chance to jump with a shot. gap: how far off they guard
const LEVELS = [
  { name: 'Easy', rk: 0, speed: 0.84, react: 0.4, think: 0.6, aim: 0.5, steal: 0.08, block: 0.2, gap: 1.9 },
  { name: 'Medium', rk: 1, speed: 0.91, react: 0.27, think: 0.42, aim: 0.66, steal: 0.2, block: 0.4, gap: 1.5 },
  { name: 'Hard', rk: 2, speed: 0.97, react: 0.18, think: 0.28, aim: 0.88, steal: 0.32, block: 0.58, gap: 1.2 },
  { name: 'Expert', rk: 3, speed: 1.05, react: 0.12, think: 0.2, aim: 1, steal: 0.45, block: 0.75, gap: 1.2, help: 1 },
  { name: 'Team', rk: 1, speed: 0.95, react: 0.22, think: 0.36, aim: 0.76, steal: 0.25, block: 0.5, gap: 1.3 },   // a person's team-mates
];
const SPOTS = [[1.2, -5.6], [1.2, 5.6], [6.6, -3.8], [6.6, 3.8], [7.6, 0], [2.4, -2.6], [2.4, 2.6]];   // places to wait: metres back from the hoop, across
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
class Player {
  constructor(team, i) { this.team = team; this.i = i; this.x = this.y = this.z = this.vx = this.vy = this.ox = this.oy = 0; this.h = team ? Math.PI : 0; this.in = { x: 0, y: 0 }; this.human = 0; this.reset(); }
  reset() { this.vx = this.vy = this.z = 0; this.air = -1; this.up = -1; this.dunk = 0; this.stun = this.scd = this.think = this.passT = this.reachT = this.wait = 0; this.spot = -1; this.spotT = 0; this.see = 0; this.pump = 0; }
  place(x, y) { this.x = this.ox = x; this.y = this.oy = y; this.reset(); }
}
class Match {
  // o: { humans: [team per person], level, time (seconds), seed, levels: [per team], assist }
  constructor(o) {
    this.level = o.level || 0; this.rnd = rng(o.seed || 1); this.ev = []; this.assist = o.assist !== false; this.levels = o.levels ? o.levels.slice() : [this.level, this.level]; if (!o.levels) for (const t of o.humans || []) this.levels[t] = 4;
    this.pl = []; for (let t = 0; t < 2; t++) for (let i = 0; i < N3; i++) this.pl.push(new Player(t, i));
    this.ball = { x: 0, y: 0, z: 1, ox: 0, oy: 0, oz: 1, vx: 0, vy: 0, vz: 0, own: null, fly: null, last: 0, spin: 0 };
    this.ctl = (o.humans || []).map((team, k) => ({ team, n: k + 1, cur: null, tgt: null, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }));
    this.score = [0, 0]; this.time = o.time || 120; this.clock = this.time; this.t = 0; this.pt = 0; this.winner = -1; this.ot = false; this.shot = SHOTCLOCK; this.stats = { shots: [0, 0], made: [0, 0], threes: [0, 0], dunks: [0, 0], blocks: [0, 0], steals: [0, 0], boards: [0, 0] }; this.tip();
  }
  L(t) { return LEVELS[this.levels[t]]; }
  T(t, i) { return this.pl[t * N3 + i]; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  take(c, P) { if (!P || P === c.cur || P.human) return; if (c.cur) c.cur.human = 0; c.cur = P; P.human = c.n; c.tgt = null; }
  near(t, x, y, all) { let b = null, bd = 1e9; for (let i = 0; i < N3; i++) { const P = this.T(t, i); if (P.human && !all) continue; const d = Math.hypot(P.x - x, P.y - y) + (P.stun > 0 ? 3 : 0); if (d < bd) { bd = d; b = P; } } return b; }
  // the opening: the ball goes up in the middle
  tip() { this.phase = 'tip'; this.pt = 0; for (const P of this.pl) { P.human = 0; const d = dirOf(P.team); P.place(P.i ? -d * 3.4 : -d * 0.8, P.i ? (P.i - 1.5) * 6 : 0); } const n = [0, 0]; for (const c of this.ctl) { c.cur = null; this.take(c, this.T(c.team, n[c.team]++)); } const B = this.ball; B.own = B.fly = null; B.x = B.y = B.ox = B.oy = 0; B.z = B.oz = 1.6; B.vx = B.vy = B.vz = 0; this.shot = SHOTCLOCK; this.off = -1; }
  give(P) {
    const B = this.ball, was = this.off; B.own = P; B.fly = null; B.last = P.team; if (was !== P.team) { this.shot = SHOTCLOCK; this.marks(P.team); } this.off = P.team; P.think = 0.25 + this.rnd() * 0.3; P.up = -1; P.wait = 0.08;
    if (!P.human) { let b = null; for (const c of this.ctl) if (c.team === P.team && (!b || c.cur === this.passer)) b = c; if (b) this.take(b, P); } this.passer = null; for (const c of this.ctl) { c.tgt = null; if (c.team !== P.team && far(c.cur, P) > 6) this.take(c, this.near(c.team, P.x, P.y)); }
  }
  marks(off) { this.mark = this.mark || []; const used = []; for (let i = 0; i < N3; i++) { const Q = this.T(off, i); let b = 0, bd = 1e9; for (let j = 0; j < N3; j++) { if (used[j]) continue; const e = far(this.T(1 - off, j), Q); if (e < bd) { bd = e; b = j; } } used[b] = true; this.mark[b] = Q; } }
  // ---------- chances
  three(P) { return Math.hypot(P.x - hoopX(P.team), P.y) > ARC; }
  // how closely a shot from P is contested, 0 (free) to 1
  contest(P) { let m = 0; for (let i = 0; i < N3; i++) { const E = this.T(1 - P.team, i), d = far(E, P); if (d > 2.2 || E.stun > 0) continue; const hx = hoopX(P.team) - P.x, side = ((E.x - P.x) * hx + (E.y - P.y) * -P.y) > -0.2 ? 1 : 0.5; m = Math.max(m, clamp((2.2 - d) / 1.5, 0, 1) * side * (E.z > 0.15 ? 1 : 0.6)); } return m; }
  odds(P, q) { const d = Math.hypot(P.x - hoopX(P.team), P.y), base = d < 1.8 ? 0.94 : d < ARC ? 0.86 - (d - 1.8) * 0.045 : 0.64 - (d - ARC) * 0.07; return clamp(base * (0.25 + 0.8 * q) * (1 - this.contest(P) * 0.52), 0.02, 0.97); }
  quality(t) { return clamp(1.12 - Math.abs(t - SWEET) / 0.2, 0, 1); }
  // ---------- shooting
  canDunk(P) { const dx = hoopX(P.team) - P.x, d = Math.hypot(dx, P.y), v = (P.vx * dx - P.vy * P.y) / (d || 1); return d < 3.7 && v > 2.4 && dx * dirOf(P.team) > -0.3; }
  startShot(P) { if (P.up >= 0 || P.dunk) return; if (this.canDunk(P)) { P.dunk = 0.001; P.dx0 = P.x; P.dy0 = P.y; P.cont = this.contest(P); this.emit('leap', { p: P }); return; } P.up = 0; P.air = 0; this.emit('rise', { p: P }); }
  release(P) {
    const q = this.quality(P.up), hx = hoopX(P.team), B = this.ball, d = Math.hypot(hx - P.x, P.y), pts = this.three(P) ? 3 : 2, soft = P.human && this.assist ? 0.5 + q * 0.5 : q; P.up = -1; P.passT = 0.35; this.stats.shots[P.team]++; const ok = this.rnd() < this.odds(P, soft); this.fire(P, hx, 0, d, ok, pts, q);
  }
  fire(P, hx, hy, d, ok, pts, q) { const B = this.ball, a = this.rnd() * TAU, r = ok ? 0 : 0.2 + this.rnd() * 0.12, x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r, T = 0.62 + d * 0.052; B.own = null; B.z = P.z + 2.35; B.vx = (x - B.x) / T; B.vy = (y - B.y) / T; B.vz = (RIM + 0.05 - B.z + G / 2 * T * T) / T; B.fly = { kind: 'shot', t: 0, T, ok, pts, by: P, team: P.team, x, y, tried: 0 }; B.last = P.team; this.emit('shot', { p: P, q, pts }); }
  dunkStep(P) {
    P.dunk += STEP; const u = Math.min(1, P.dunk / 0.42), hx = hoopX(P.team) - dirOf(P.team) * 0.55; P.x = lerp(P.dx0, hx, u); P.y = lerp(P.dy0, 0, u); P.z = Math.sin(Math.min(1, u * 0.62) * Math.PI) * 1.15; P.h = Math.atan2(-P.y, hoopX(P.team) - P.x); this.hold(P);
    for (let i = 0; i < N3; i++) { const E = this.T(1 - P.team, i); if (E.z > 0.25 && u > 0.35 && !E.dk && far(E, P) < 1.25) { E.dk = 1; if (this.rnd() < 0.3) return this.blocked(E, P); } }
    if (u >= 1) { P.dunk = 0; P.air = JUMP * 0.6; this.stats.shots[P.team]++; const B = this.ball; for (const E of this.pl) E.dk = 0; if (this.rnd() < 0.97 - P.cont * 0.3) { B.own = null; B.x = hoopX(P.team); B.y = 0; B.z = RIM; B.vx = B.vy = 0; B.vz = -6; this.stats.dunks[P.team]++; this.basket(P, 2, true); } else { B.own = null; B.fly = null; this.rebound(); this.emit('rim'); } }
  }
  blocked(E, P) { const B = this.ball, d = -dirOf(P.team); this.stats.blocks[E.team]++; P.dunk = 0; P.up = -1; P.air = JUMP * 0.6; B.own = B.fly = null; B.last = E.team; const a = (this.rnd() - 0.5) * 2; B.vx = d * Math.cos(a) * 5; B.vy = Math.sin(a) * 5; B.vz = 2; this.emit('block', { p: E, q: P }); }
  basket(P, pts, dunk) { const t = P.team; this.score[t] += pts; this.stats.made[t]++; if (pts === 3) this.stats.threes[t]++; this.phase = 'basket'; this.pt = 0; this.scorer = P; this.ball.fly = null; this.ball.own = null; this.goalT = t; this.emit('basket', { p: P, t, pts, dunk }); }
  rebound() { const B = this.ball, a = this.rnd() * TAU, s = 1.4 + this.rnd() * 2.6; B.vx = Math.cos(a) * s - Math.sign(B.x) * 1.4; B.vy = Math.sin(a) * s; B.vz = 1.5 + this.rnd() * 2; }
  // ---------- passing
  aim(P, x, y) { let b = null, bs = -1e9; const m = Math.hypot(x, y); for (let i = 0; i < N3; i++) { const Q = this.T(P.team, i); if (Q === P) continue; const dx = Q.x - P.x, dy = Q.y - P.y, d = Math.hypot(dx, dy) || 1, s = m > 0.25 ? (dx * x + dy * y) / (d * m) * 10 : this.room(P, Q); if (s > bs) { bs = s; b = Q; } } return b; }
  // metres between the nearest defender and the line of a pass, or Q at the end of it
  room(P, Q) { const dx = Q.x - P.x, dy = Q.y - P.y, d = Math.hypot(dx, dy) || 1; let m = 6; for (let i = 0; i < N3; i++) { const E = this.T(1 - P.team, i), u = clamp(((E.x - P.x) * dx + (E.y - P.y) * dy) / (d * d), 0.12, 1); m = Math.min(m, Math.hypot(P.x + dx * u - E.x, P.y + dy * u - E.y) + (u > 0.95 ? 0.3 : 0)); } return m; }
  pass(P, Q) { const B = this.ball, v = 13; let T = far(P, Q) / v, x = Q.x, y = Q.y; for (let i = 0; i < 2; i++) { x = clamp(Q.x + Q.vx * T * 0.8, -LX + 0.4, LX - 0.4); y = clamp(Q.y + Q.vy * T * 0.8, -LY + 0.4, LY - 0.4); T = Math.max(0.12, Math.hypot(x - P.x, y - P.y) / v); } B.own = null; B.fly = { kind: 'pass', t: 0, T, x0: B.x, y0: B.y, x, y, to: Q, by: P, team: P.team, tried: 0 }; P.passT = 0.25; P.h = Math.atan2(y - P.y, x - P.x); this.passer = P; this.emit('pass', { p: P }); }
  // ---------- people
  control(c) {
    const P = c.cur, I = c.in, B = this.ball; P.in.x = I.x; P.in.y = I.y; if (B.own === P) {
      // the aim stays for a moment after the stick is let go, so letting go and pressing together still passes where it pointed
      if (Math.hypot(I.x, I.y) > 0.25) c.keep = 0.2; else c.keep = Math.max(0, (c.keep || 0) - STEP); if (!c.tgt || c.keep === 0.2 || !c.keep) c.tgt = this.aim(P, I.x, I.y); if (P.dunk) return; if (P.up >= 0) { if (!I.a) this.release(P); return; } if (I.ap && P.wait <= 0) return this.startShot(P); if (I.bp && P.wait <= 0 && c.tgt) this.pass(P, c.tgt); return; }
    if (B.fly && B.fly.kind === 'pass' && B.fly.to === P && Math.hypot(I.x, I.y) < 0.2) this.run(P, B.fly.x, B.fly.y);
    if (B.own && B.own.team === c.team) { if (I.ap || I.bp) { const O = B.own; if (!O.human && O.up < 0 && !O.dunk) this.pass(O, P); } return; }   // call for it
    const O = B.own; if (I.ap) { if (O && far(P, O) > 3.2) this.take(c, this.near(c.team, O.x, O.y)); else if (!O && Math.hypot(P.x - B.x, P.y - B.y) > 5) this.take(c, this.near(c.team, B.x, B.y)); else this.leap(P); } if (I.bp) this.steal(P);
  }
  leap(P) { if (P.air < 0 && P.stun <= 0) { P.air = 0; P.dk = 0; this.emit('jump', { p: P }); } }
  steal(P) { const O = this.ball.own; if (P.scd > 0 || P.stun > 0 || P.air >= 0) return; P.scd = 0.9; P.reachT = 0.3; this.emit('reach', { p: P }); if (!O || O.team === P.team || far(P, O) > 1.5 || O.dunk || O.up >= 0) return; const front = Math.cos(wrap(Math.atan2(P.y - O.y, P.x - O.x) - O.h)), v = Math.hypot(O.vx, O.vy); if (this.rnd() < 0.2 + front * 0.14 + (v < 1 ? 0.08 : 0)) { this.stats.steals[P.team]++; O.stun = 0.35; this.emit('steal', { p: P }); this.give(P); } else P.stun = 0.45; }
  run(P, x, y, k = 1) { const dx = x - P.x, dy = y - P.y, m = Math.hypot(dx, dy); if (m < 0.12) { P.in.x = P.in.y = 0; } else { const q = Math.min(1, m / 0.6) * k; P.in.x = dx / m * q; P.in.y = dy / m * q; } }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; const B = this.ball; for (const P of this.pl) { P.ox = P.x; P.oy = P.y; } B.ox = B.x; B.oy = B.y; B.oz = B.z; if (this.phase === 'over') return;
    if (this.phase === 'tip') { for (const P of this.pl) { P.in.x = P.in.y = 0; this.body(P); } if (this.pt < 1) return; B.vz = 7.6; this.phase = 'live'; this.pt = 0; this.tipT = 0.55; for (let t = 0; t < 2; t++) this.T(t, 0).see = 0.25 + this.rnd() * 0.25; this.emit('tip'); return; }
    if (this.phase === 'basket') return this.after(); if (this.phase === 'inbound') return this.inbound();
    this.clock -= STEP; if (this.off >= 0 && B.own) { const s = Math.ceil(this.shot); this.shot -= STEP; if (Math.ceil(this.shot) < s && s <= 6) this.emit('clock', { n: s - 1 }); if (this.shot <= 0 && B.own.up < 0 && !B.own.dunk) { this.emit('late', { t: 1 - this.off }); return this.dead(1 - this.off, B.own.x, B.own.y); } }
    for (const c of this.ctl) this.control(c); for (const P of this.pl) { if (!P.human) this.brain(P); else if (this.phase !== 'live') break; this.body(P); if (this.phase !== 'live') return; } this.bump(); if (this.tipT > 0) this.tipT -= STEP;
    const O = B.own; if (O) this.hold(O); else if (B.fly) this.flight(); else this.loose(); if (this.phase !== 'live') return;
    if (this.clock <= 0 && !(B.fly && B.fly.kind === 'shot') && !(O && (O.dunk || O.up >= 0))) this.horn();
  }
  horn() { this.clock = 0; if (this.score[0] === this.score[1]) { this.ot = true; this.clock = 60; this.emit('ot'); return this.tip(); } this.phase = 'over'; this.winner = this.score[0] > this.score[1] ? 0 : 1; this.emit('over'); }
  hold(O) { const B = this.ball, up = O.up >= 0 || O.dunk, v = Math.hypot(O.vx, O.vy); B.x = O.x + Math.cos(O.h + (up ? 0 : 0.5)) * (up ? 0.22 : 0.5); B.y = O.y + Math.sin(O.h + (up ? 0 : 0.5)) * (up ? 0.22 : 0.5); if (up) { B.z = O.z + (O.dunk ? 2.6 : lerp(1.4, 2.35, Math.min(1, O.up / 0.3))); return; } const p = B.spin; B.spin += STEP * (v > 1 ? 2.3 : 1.7); B.z = 0.13 + Math.abs(Math.cos(B.spin * Math.PI)) * 0.95; if (Math.floor(B.spin + 0.5) > Math.floor(p + 0.5)) this.emit('bounce', { v: 0.5 }); }
  flight() {
    const B = this.ball, F = B.fly; F.t += STEP; if (F.kind === 'pass') {
      const u = Math.min(1, F.t / F.T); B.x = lerp(F.x0, F.x, u); B.y = lerp(F.y0, F.y, u); B.z = 1.35 + Math.sin(u * Math.PI) * 0.25; for (let i = 0; i < N3; i++) { const E = this.T(1 - F.team, i); if (F.tried >> i & 1 || E.stun > 0 || Math.hypot(E.x - B.x, E.y - B.y) > 0.62) continue; F.tried |= 1 << i; if (this.rnd() < (E.reachT > 0 ? 0.8 : 0.42)) { this.stats.steals[E.team]++; this.emit('steal', { p: E }); return this.give(E); } }
      if (Math.hypot(F.to.x - B.x, F.to.y - B.y) < 0.6 && F.t > 0.08) { this.emit('catch', { p: F.to }); return this.give(F.to); } if (u >= 1) { B.fly = null; B.vx = (F.x - F.x0) / F.T * 0.4; B.vy = (F.y - F.y0) / F.T * 0.4; B.vz = 0; } return; }
    if (F.t < 0.3) for (let i = 0; i < N3; i++) { const E = this.T(1 - F.team, i); if (E.z < 0.2 || F.tried >> i & 1 || Math.hypot(E.x - B.x, E.y - B.y) > 1.1 || B.z > E.z + 3.1) continue; F.tried |= 1 << i; if (this.rnd() < 0.36) return this.blocked(E, F.by); }
    B.vz -= G * STEP; B.x += B.vx * STEP; B.y += B.vy * STEP; B.z += B.vz * STEP; if (F.t >= F.T) { if (F.ok) { B.x = F.x; B.y = F.y; B.vx = B.vy = 0; B.vz = -3.5; this.basket(F.by, F.pts, false); } else { B.fly = null; this.rebound(); this.emit('rim'); } }
  }
  loose() {
    const B = this.ball; B.vz -= G * STEP; B.x += B.vx * STEP; B.y += B.vy * STEP; B.z += B.vz * STEP; if (B.z < 0.13 && B.vz < 0) { if (B.vz < -1) this.emit('bounce', { v: Math.min(1, -B.vz / 6) }); B.z = 0.13; B.vz *= -0.68; if (Math.abs(B.vz) < 0.7) B.vz = 0; B.vx *= 0.8; B.vy *= 0.8; }
    if (this.tipT > 0) return; let b = null, bd = 0.85; for (const P of this.pl) { if (P.stun > 0) continue; const d = Math.hypot(P.x - B.x, P.y - B.y) - (P.z > 0.1 ? 0.2 : 0); if (d < bd && B.z < P.z + REACH) { bd = d; b = P; } } if (b) { if (B.z > 1.2 || this.phase === 'live') this.stats.boards[b.team]++; this.emit('board', { p: b, high: b.z > 0.2 }); return this.give(b); }
    if (Math.abs(B.x) > LX + 0.3 || Math.abs(B.y) > LY + 0.3) { this.emit('out', { t: 1 - B.last }); this.dead(1 - B.last, B.x, B.y); }
  }
  // the ball goes to team t at (x, y): a player walks to it and play goes on
  dead(t, x, y) { const B = this.ball; B.own = B.fly = null; B.vx = B.vy = B.vz = 0; this.phase = 'inbound'; this.pt = 0; this.inT = t; this.ix = clamp(x, -LX + 0.6, LX - 0.6); this.iy = clamp(y, -LY + 0.4, LY - 0.4); for (const P of this.pl) { P.up = -1; P.dunk = 0; } this.taker = this.near(t, this.ix, this.iy, true); this.off = t; this.shot = SHOTCLOCK; this.marks(t); }
  inbound() {
    const B = this.ball, K = this.taker; for (const P of this.pl) { if (P === K) this.run(P, this.ix, this.iy); else if (P.team === this.inT) this.spots(P); else this.guard(P, this.L(P.team)); this.body(P); } this.bump(); const d = Math.hypot(K.x - this.ix, K.y - this.iy); B.x += (this.ix - B.x) * 0.1; B.y += (this.iy - B.y) * 0.1; B.z = Math.max(0.13, B.z - 5 * STEP); if (d < 0.5 && this.pt > 0.5 || this.pt > 5) { if (d > 1) { K.x = this.ix; K.y = this.iy; } this.off = -1; this.phase = 'live'; this.pt = 0; this.give(K); K.wait = 0.2; this.emit('in', { p: K }); } }
  after() { const B = this.ball; B.vz -= G * STEP; B.z += B.vz * STEP; if (B.z < 0.13) { B.z = 0.13; B.vz *= -0.6; } for (const P of this.pl) { if (P.team === this.goalT && P.dunk === 0) this.run(P, -dirOf(P.team) * (3 + P.i), (P.i - 1) * 3.6, this.pt > 0.7 ? 0.8 : 0); else P.in.x = P.in.y = 0; this.body(P); } this.bump(); if (this.pt > 1.2) { if (this.ot || this.clock <= 0) return this.horn(); this.dead(1 - this.goalT, dirOf(this.goalT) * (LX - 0.8), 1.2); } }
  body(P) {
    for (const k of ['stun', 'scd', 'passT', 'reachT', 'wait']) if (P[k] > 0) P[k] -= STEP; if (P.dunk) return this.dunkStep(P); if (P.up >= 0) { P.up += STEP; if (P.up >= RISE) this.release(P); } if (P.air >= 0) { P.air += STEP; const u = P.air / JUMP; P.z = u < 1 ? Math.sin(u * Math.PI) * 0.72 : 0; if (u >= 1) P.air = -1; } else P.z = 0;
    const O = this.ball.own === P, I = P.in; let x = I.x, y = I.y, k = VM * (P.human ? 1 : this.L(P.team).speed) * (O ? 0.93 : 1); if (P.stun > 0 || P.up >= 0) x = y = 0; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } const dx = x * k - P.vx, dy = y * k - P.vy, d = Math.hypot(dx, dy), s = Math.min(d, (P.air >= 0 ? 4 : ACC) * STEP); if (d > 0) { P.vx += dx / d * s; P.vy += dy / d * s; }
    P.x = clamp(P.x + P.vx * STEP, -LX + 0.25, LX - 0.25); P.y = clamp(P.y + P.vy * STEP, -LY + 0.25, LY - 0.25); const face = P.up >= 0 ? Math.atan2(-P.y, hoopX(P.team) - P.x) : m > 0.1 ? Math.atan2(y, x) : !O ? Math.atan2(this.ball.y - P.y, this.ball.x - P.x) : P.h; P.h = wrap(P.h + clamp(wrap(face - P.h), -12 * STEP, 12 * STEP));
  }
  bump() { const S = this.pl, O = this.ball.own; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const A = S[i], B = S[j]; if (A.dunk || B.dunk) continue; const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01, o = 0.78 - d; if (o <= 0) continue; const nx = dx / d, ny = dy / d; A.x -= nx * o * 0.5; A.y -= ny * o * 0.5; B.x += nx * o * 0.5; B.y += ny * o * 0.5; for (const [P, s] of [[A, 1], [B, -1]]) { const v = (P.vx * nx + P.vy * ny) * s; if (v > 0) { P.vx -= nx * v * s * (P === O ? 0.5 : 0.35); P.vy -= ny * v * s * (P === O ? 0.5 : 0.35); } } } }
  // ---------- the CPU
  brain(P) {
    const B = this.ball, L = this.L(P.team), O = B.own; if (P.stun > 0 || P.dunk) return; if (O === P) return this.carrier(P, L); if (!O && (!B.fly || B.fly.kind === 'shot')) return this.crash(P, L); if (B.fly && B.fly.to === P) return this.run(P, B.fly.x, B.fly.y);
    if (P.team === this.off) return this.spots(P); this.guard(P, L);
  }
  // a shot is up or the ball is loose: the nearest go for it, one stays back
  crash(P, L) { const B = this.ball, F = B.fly; let x = B.x + B.vx * 0.25, y = B.y + B.vy * 0.25; if (F) { x = hoopX(F.team) - dirOf(F.team) * 1.6; y = (P.i - 1) * 1.7; if (P.team === F.team && P === F.by) return this.run(P, P.x, P.y); } const n = this.near(P.team, x, y, true); if (P.see > 0) { P.see -= STEP; if (P.see <= 0) this.leap(P); } if (n === P || F) this.run(P, x, y); else if (P.team === this.off) this.spots(P); else this.guard(P, L); if (!F && P.air < 0 && this.tipT <= 0 && B.z > REACH - 0.2 && B.z < REACH + 0.8 && Math.hypot(P.x - B.x, P.y - B.y) < 1 && this.rnd() < 3 * STEP) this.leap(P); }
  carrier(P, L) {
    const hx = hoopX(P.team), d0 = dirOf(P.team), d = Math.hypot(hx - P.x, P.y); if (P.up >= 0) { if (P.up >= P.goal) this.release(P); P.in.x = P.in.y = 0; return; } P.think -= STEP; if (P.think <= 0) {
      P.think = L.think * (0.7 + this.rnd() * 0.6); const late = this.shot < 4 || this.clock < 3; if (d < ARC + 1.6 || late && d < 14) { const v = this.odds(P, L.aim) * (this.three(P) ? 3 : 2), want = late ? 0.1 : (1.26 - (SHOTCLOCK - this.shot) * 0.04 + this.rnd() * 0.15) * (0.5 + L.aim * 0.6); if (this.canDunk(P) && this.contest(P) < 0.75 || v > want) { P.goal = clamp(SWEET + (this.rnd() + this.rnd() - 1) * (1 - L.aim) * 0.42, 0.12, RISE); return this.startShot(P); } }
      let b = null, bs = 0.35 + this.rnd() * 0.4; for (let i = 0; i < N3; i++) { const Q = this.T(P.team, i); if (Q === P) continue; const r = this.room(P, Q); if (r < 0.95 || far(P, Q) > 11) continue; const s = (this.openAt(Q) - this.openAt(P)) * 0.4 + (d - Math.hypot(hx - Q.x, Q.y)) * 0.09; if (s > bs) { bs = s; b = Q; } } if (b && this.phase === 'live') return this.pass(P, b);
      // drive: the straight way in, or round whoever is in front of it
      let gx = hx - d0 * 0.4 - P.x, gy = -P.y; const m = Math.hypot(gx, gy) || 1; gx /= m; gy /= m; let turn = 0; for (let i = 0; i < N3; i++) { const E = this.T(1 - P.team, i), ex = E.x - P.x, ey = E.y - P.y, f = ex * gx + ey * gy, s = ex * -gy + ey * gx; if (f > 0 && f < 2.8 && Math.abs(s) < 1.1 && E.stun <= 0) turn = (s > 0 ? -1 : 1) * (0.7 + this.rnd() * 0.5); } if (Math.abs(P.y) > LY - 1.2 && turn * (gy > 0 ? 1 : -1) * d0 < 0) turn = -turn; const c = Math.cos(turn), n = Math.sin(turn); P.gx = gx * c - gy * n; P.gy = gx * n + gy * c; P.go = this.contest(P) > 0.75 && this.rnd() < 0.35 ? 0.2 : 1;
    } P.in.x = (P.gx || d0) * (P.go || 1); P.in.y = (P.gy || 0) * (P.go || 1);
  }
  // the driver has got past their marker: the nearest other defender to the hoop leaves their own player and steps across
  helps(P, O) { const hx = hoopX(O.team), d = Math.hypot(hx - O.x, O.y); if (d > 7.5) return false; for (let i = 0; i < N3; i++) { const E = this.T(P.team, i); if (this.mark[i] === O) { if (E.stun <= 0 && Math.hypot(hx - E.x, E.y) < d && far(E, O) < 1.8) return false; } else if (E !== P && far(E, O) < far(P, O)) return false; } return true; }
  openAt(Q) { let m = 4; for (let i = 0; i < N3; i++) m = Math.min(m, far(this.T(1 - Q.team, i), Q)); return m; }
  spots(P) { P.spotT -= STEP; const hx = hoopX(P.team), d = dirOf(P.team); if (P.spot < 0 || P.spotT <= 0) { let b = 0, bs = -1e9; for (let i = 0; i < SPOTS.length; i++) { const x = hx - d * SPOTS[i][0], y = SPOTS[i][1]; let s = this.rnd() * 2.4; for (const Q of this.pl) { if (Q === P) continue; const e = Math.hypot(Q.x - x, Q.y - y); if (Q.team === P.team) s -= Math.max(0, 4.5 - (Q.spot === i ? 0 : e)) * 0.9; else s -= Math.max(0, 2.5 - e) * 0.5; } if (s > bs) { bs = s; b = i; } } P.spot = b; P.spotT = 1.1 + this.rnd() * 1.8; } this.run(P, hx - d * SPOTS[P.spot][0], SPOTS[P.spot][1], 0.95); }
  guard(P, L) {
    const B = this.ball, Q = this.mark && this.mark[P.i]; if (!Q || Q.team === P.team) return this.run(P, P.x, P.y); if (L.help && B.own && B.own !== Q && this.helps(P, B.own)) { const O = B.own, bx = hoopX(O.team), k = Math.min(0.45, 1.1 / (far(P, O) + 0.1)); if ((O.up >= 0 || O.dunk) && far(P, O) < 1.9 && P.air < 0 && this.rnd() < 6 * STEP) this.leap(P); return this.run(P, O.x + (bx - O.x) * k, O.y - O.y * k); } const hx = hoopX(Q.team), dx = hx - Q.x, dy = -Q.y, m = Math.hypot(dx, dy) || 1, on = B.own === Q, g = on ? Math.min(L.gap + Math.max(0, m - 8) * 0.3, m * 0.6) : Math.min(1.4 + L.gap * 0.5, m * 0.5); let x = Q.x + dx / m * g + Q.vx * (0.25 - L.react * 0.6), y = Q.y + dy / m * g + Q.vy * (0.25 - L.react * 0.6); if (!on && B.own) { x += (B.x - x) * 0.15; y += (B.y - y) * 0.15; } if (P.human || this.phase !== 'live') return this.run(P, x, y);
    if (on && (Q.up >= 0 || Q.dunk) && far(P, Q) < 2.6) { P.see += STEP; if (P.see > L.react && P.see < 9) { P.see = 9; if (this.rnd() < L.block) this.leap(P); } return this.run(P, Q.x + dx / m * 0.7, Q.y + dy / m * 0.7); } P.see = 0; if (on && far(P, Q) < 1.4 && P.scd <= 0 && this.rnd() < L.steal * STEP) this.steal(P); this.run(P, x, y);
  }
}
