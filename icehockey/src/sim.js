// sim.js: three-a-side ice hockey: the rink, the puck, skaters, keepers, checks, face-offs, periods, and the CPU. No DOM here
// Metres and seconds. x along the rink (team 0 attacks +x), y down the screen, z up. The centre dot is (0, 0)
const STEP = 1 / 120;
const HX = 23, HY = 11, CR = 6;               // half length, half width, corner radius (inside of the boards)
const GX = 19, GW = 1.15, GH = 1.25, GD = 1;  // goal line, half the mouth, crossbar height, depth of the net
const VMAX = 7.8, ACC = 15, GLIDE = 3.2;      // top speed, thrust, how fast a coasting skater slows (m/s²)
const REACH = 1.05, WIND = 0.75;              // stick reach to a loose puck, seconds to a full wind-up
const LUNGE = 0.26, LUNGE_V = 11.5, DOWN = 0.95, GOAL_T = 2.6, HORN_T = 2.4;
const dirOf = t => t ? -1 : 1;
// speed: share of top speed. think: seconds between decisions. err: shot and pass scatter. steal: how often a stick check works (per second)
// check: how keen to lunge. shoot: how readily it shoots. gk: the keeper's foot speed (m/s), gr: its reaction (s), glove: reach for a high or wide shot
const LEVELS = [
  { name: 'Easy', speed: 0.87, think: 0.3, err: 1.35, steal: 1.1, check: 0.25, shoot: 0.65, face: 0.42, gk: 2.6, gr: 0.24, glove: 0.4 },
  { name: 'Medium', speed: 0.95, think: 0.22, err: 0.95, steal: 1.35, check: 0.4, shoot: 0.75, face: 0.3, gk: 2.8, gr: 0.21, glove: 0.44 },
  { name: 'Hard', speed: 0.99, think: 0.15, err: 0.6, steal: 1.8, check: 0.4, shoot: 0.9, face: 0.22, gk: 3.3, gr: 0.17, glove: 0.54 },
  { name: 'Expert', speed: 1.02, think: 0.1, err: 0.42, steal: 2.3, check: 0.5, shoot: 1, face: 0.17, gk: 3.7, gr: 0.145, glove: 0.62 },
];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
// distance outside the boards (negative inside) with the outward normal in SD
const SD = { d: 0, nx: 0, ny: 0 };
function boards(x, y) {
  const qx = Math.abs(x) - (HX - CR), qy = Math.abs(y) - (HY - CR), sx = x < 0 ? -1 : 1, sy = y < 0 ? -1 : 1;
  if (qx > 0 && qy > 0) { const m = Math.hypot(qx, qy); SD.d = m - CR; SD.nx = qx / m * sx; SD.ny = qy / m * sy; }
  else if (qx > qy) { SD.d = qx - CR; SD.nx = sx; SD.ny = 0; } else { SD.d = qy - CR; SD.nx = 0; SD.ny = sy; }
  return SD;
}
class Skater {
  constructor(team, i) { this.team = team; this.i = i; this.gk = i === 3; this.x = this.y = this.vx = this.vy = 0; this.ox = this.oy = 0; this.h = team ? Math.PI : 0; this.in = { x: 0, y: 0 }; this.human = 0; this.reset(); }
  reset() { this.vx = this.vy = 0; this.down = this.lunge = this.cd = this.swing = this.hot = this.stop = 0; this.charge = -1; this.tied = 0; this.think = 0; this.tx = this.x; this.ty = this.y; this.want = ''; this.cover = 0; this.hitT = 9; this.saveT = 9; this.saveY = 0; this.lx = this.x; this.ly = this.y; }
  place(x, y) { this.x = this.ox = x; this.y = this.oy = y; this.h = this.team ? Math.PI : 0; this.reset(); }
}
class Match {
  // o: { humans: [team per person], level, periods, secs, seed, levels: [per team], assist }
  constructor(o) {
    this.level = o.level || 0; this.rnd = rng(o.seed || 1); this.ev = []; this.assist = o.assist !== false;
    this.levels = o.levels ? o.levels.slice() : [this.level, this.level]; if (!o.levels) for (const t of o.humans || []) this.levels[t] = 1;   // a person's team-mates and keeper are always League
    this.sk = []; for (let t = 0; t < 2; t++) for (let i = 0; i < 4; i++) this.sk.push(new Skater(t, i));
    this.puck = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: 0, own: null, last: null, prev: null, to: null, shot: null, t: 0 };
    this.ctl = (o.humans || []).map((team, k) => ({ team, n: k + 1, cur: null, in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } }));
    this.score = [0, 0]; this.periods = o.periods || 3; this.secs = o.secs || 60; this.period = 1; this.clock = this.secs; this.t = 0; this.pt = 0; this.winner = -1; this.ot = false;
    this.stats = { shots: [0, 0], saves: [0, 0], checks: [0, 0], passes: [0, 0], one: [0, 0] }; this.scorer = null; this.goals = [];
    this.faceoff();
  }
  L(t) { return LEVELS[this.levels[t]]; }
  gk(t) { return this.sk[t * 4 + 3]; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  // ---------- face-off: everyone set, a short wait, the drop, and the first good press wins it
  faceoff() {
    this.phase = 'face'; this.pt = 0; this.drop = 1.3 + this.rnd() * 1.1; this.faceAt = [Infinity, Infinity];
    for (const P of this.sk) { const d = -dirOf(P.team); if (P.gk) P.place(d * (GX - 0.7), 0); else if (P.i === 0) P.place(d * 0.95, 0); else P.place(d * 4.2, P.i === 1 ? -4 : 4); }
    const p = this.puck; p.x = p.y = p.ox = p.oy = 0; p.z = p.oz = 1.1; p.vx = p.vy = p.vz = 0; p.own = p.last = p.prev = p.to = p.shot = null;
    for (const P of this.sk) P.human = 0; for (const c of this.ctl) c.cur = null; for (const c of this.ctl) { const f = this.sk[c.team * 4]; this.take(c, f.human ? this.sk[c.team * 4 + 1] : f); }
    for (let t = 0; t < 2; t++) if (!this.sk[t * 4].human) this.faceAt[t] = this.drop + this.L(t).face * (0.75 + this.rnd() * 0.7);
  }
  faceStep() {
    const p = this.puck, open = this.pt >= this.drop; p.oz = p.z; p.z = open ? 0 : 1.1;
    for (const c of this.ctl) if (c.cur === this.sk[c.team * 4] && c.in.ap && this.faceAt[c.team] === Infinity) { if (open) this.faceAt[c.team] = this.pt; else { this.faceAt[c.team] = this.drop + 0.75; this.emit('early', { p: c.cur }); } }
    if (open && !this.dropped) { this.dropped = true; this.emit('drop'); }
    const w = Math.min(...this.faceAt); if (open && (this.pt >= w || this.pt > this.drop + 1.6)) {
      const t = this.faceAt[0] === this.faceAt[1] ? (this.rnd() < 0.5 ? 0 : 1) : this.faceAt[0] < this.faceAt[1] ? 0 : 1, m = this.sk[t * 4 + 1 + (this.rnd() < 0.5 ? 0 : 1)], c = this.sk[t * 4];
      this.dropped = false; this.phase = 'play'; c.swing = 0.25; this.emit('face', { t }); p.last = c; c.cd = 0.4; this.sk[(1 - t) * 4].cd = 0.6; this.send(c, m, 8);
    }
  }
  // ---------- people: which skater each one drives
  take(c, P) { if (!P || P === c.cur || P.gk || P.human) return; if (c.cur) { c.cur.human = 0; c.cur.charge = -1; } c.cur = P; P.human = c.n; P.charge = -1; }
  nearest(t, not, x = this.puck.x, y = this.puck.y) { let b = null, bd = 1e9; for (let i = 0; i < 3; i++) { const P = this.sk[t * 4 + i]; if (P === not || P.human || P.down > 0.3) continue; const d = Math.hypot(P.x - x, P.y - y); if (d < bd) { bd = d; b = P; } } return b; }
  // when a CPU team-mate gets the puck (or a pass is meant for one), the person whose skater is further from it takes over
  follow(P) { let c = null, d = -1; for (const q of this.ctl) if (q.team === P.team && q.cur !== P) { const e = Math.hypot(q.cur.x - P.x, q.cur.y - P.y); if (e > d && q.cur !== this.puck.own) { d = e; c = q; } } if (c && !P.human) this.take(c, P); }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; for (const P of this.sk) { P.ox = P.x; P.oy = P.y; } const p = this.puck; p.ox = p.x; p.oy = p.y; p.oz = p.z;
    if (this.phase === 'over') return;
    if (this.phase === 'face') { for (const P of this.sk) this.timers(P); this.faceStep(); return; }
    if (this.phase === 'goal' || this.phase === 'horn') {
      for (const P of this.sk) { this.timers(P); P.in.x = P.in.y = 0; if (this.phase === 'goal' && P.team === this.goalT && !P.gk && this.scorer && P !== this.scorer) { const a = Math.atan2(this.scorer.y - P.y, this.scorer.x - P.x); if (Math.hypot(this.scorer.x - P.x, this.scorer.y - P.y) > 1.6) { P.in.x = Math.cos(a) * 0.7; P.in.y = Math.sin(a) * 0.7; } } this.skate(P, P.in, 0.9); }
      this.bump(); this.puckStep(); if (this.pt > (this.phase === 'goal' ? GOAL_T : HORN_T)) this.next(); return;
    }
    this.clock -= STEP; if (this.clock <= 0) { this.clock = 0; if (!p.shot || p.own || this.pt > 1e6) return this.horn(); if ((this.late = (this.late || 0) + STEP) > 1.2) return this.horn(); }   // a shot on its way still counts
    for (const c of this.ctl) this.person(c);
    for (const P of this.sk) { this.timers(P); if (P.gk) this.keeper(P); else { if (!P.human) this.brain(P); this.skate(P, P.human ? this.ctl[P.human - 1].in : P.in, P.human ? 0.96 : this.L(P.team).speed); } }
    this.bump(); this.contest(); this.puckStep();
  }
  timers(P) { for (const k of ['down', 'lunge', 'cd', 'swing', 'tied', 'hot']) if (P[k] > 0) P[k] -= STEP; P.hitT += STEP; P.saveT += STEP; }
  horn() { this.late = 0; this.phase = 'horn'; this.pt = 0; this.emit('horn'); this.final = this.score[0] !== this.score[1] && (this.period >= this.periods); }
  next() {
    if (this.phase === 'goal') { if (this.ot || this.clock <= 0 && this.period >= this.periods && this.score[0] !== this.score[1]) return this.finish(); if (this.clock <= 0) return this.newPeriod(); return this.faceoff(); }
    if (this.final) return this.finish(); this.newPeriod();
  }
  newPeriod() { this.period++; if (this.period > this.periods) this.ot = true; this.clock = this.ot ? 5999 : this.secs; this.faceoff(); this.emit('period'); }
  finish() { this.phase = 'over'; this.winner = this.score[0] > this.score[1] ? 0 : 1; this.emit('over'); }
  // ---------- skating: thrust towards the stick, a slow glide without it, and boards that take the speed into them
  skate(P, I, k) {
    let mx = I.x, my = I.y, top = VMAX * k * (this.puck.own === P ? 0.93 : 1) * (P.charge >= 0 ? 0.62 : 1), acc = ACC;
    if (P.down > 0) { mx = my = 0; } if (P.lunge > 0) { mx = P.lx; my = P.ly; top = LUNGE_V; acc = 60; } else if (P.cd > 0.35 && !P.gk) top *= 0.55;
    const m = Math.hypot(mx, my), v = Math.hypot(P.vx, P.vy);
    if (m > 0.05) { const wx = mx * top, wy = my * top, dx = wx - P.vx, dy = wy - P.vy, d = Math.hypot(dx, dy), a = Math.min(d, acc * STEP); if (d > 0) { P.vx += dx / d * a; P.vy += dy / d * a; } const turn = wrap(Math.atan2(my, mx) - P.h); P.h = wrap(P.h + clamp(turn, -11 * STEP, 11 * STEP)); P.stop = v > 4.5 && (P.vx * mx + P.vy * my) / (v * m) < -0.3 ? 0.12 : Math.max(0, P.stop - STEP); }
    else { P.stop = Math.max(0, P.stop - STEP); if (v > 0) { const s = Math.max(0, v - (P.down > 0 ? 7 : GLIDE) * STEP) / v; P.vx *= s; P.vy *= s; } }
    P.x += P.vx * STEP; P.y += P.vy * STEP; const b = boards(P.x, P.y), r = 0.42;
    if (b.d > -r) { P.x -= b.nx * (b.d + r); P.y -= b.ny * (b.d + r); const n = P.vx * b.nx + P.vy * b.ny; if (n > 0) { if (n > 5) this.emit('thud', { k2: n / 9 }); P.vx -= n * 1.15 * b.nx; P.vy -= n * 1.15 * b.ny; } }
    // the nets are solid
    const s = P.x < 0 ? -1 : 1, ax = Math.abs(P.x), x0 = GX - 0.12 - 0.3, x1 = GX + GD + 0.3, y1 = GW + 0.32;
    if (!P.gk && ax > x0 && ax < x1 && Math.abs(P.y) < y1) { const l = ax - x0, q = x1 - ax, u = y1 - Math.abs(P.y), n = Math.min(l, q, u); if (n === u) { P.y = Math.sign(P.y || 1) * y1; P.vy = 0; } else { P.x = s * (n === l ? x0 : x1); P.vx = 0; } }
  }
  // skaters meeting: a lunge that lands knocks the other one down, anything else is a shove
  bump() {
    const S = this.sk; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const A = S[i], B = S[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01, hit = A.lunge > 0 !== B.lunge > 0 && A.team !== B.team, R = hit ? 1.05 : 0.8; if (d >= R) continue;
      const nx = dx / d, ny = dy / d;
      if (hit && !A.gk && !B.gk) { const K = A.lunge > 0 ? A : B, V = K === A ? B : A, s = K === A ? 1 : -1, v = (K.vx * nx + K.vy * ny) * s; if (V.down <= 0 && v > 2) { this.knock(K, V, nx * s, ny * s); continue; } }
      const o = 0.8 - d; if (o <= 0) continue; const wa = A.gk ? 0 : B.gk ? 1 : 0.5; A.x -= nx * o * wa; A.y -= ny * o * wa; B.x += nx * o * (1 - wa); B.y += ny * o * (1 - wa);
      const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny; if (rv < 0) { const q = rv * 0.6; if (!A.gk) { A.vx += nx * q * wa * 2; A.vy += ny * q * wa * 2; } if (!B.gk) { B.vx -= nx * q * (1 - wa) * 2; B.vy -= ny * q * (1 - wa) * 2; } }
    }
  }
  knock(K, V, nx, ny) {
    V.down = DOWN; V.lunge = 0; V.charge = -1; V.vx = V.vx * 0.3 + nx * 6; V.vy = V.vy * 0.3 + ny * 6; V.cd = DOWN + 0.2; K.vx *= 0.35; K.vy *= 0.35; K.lunge = 0; K.cd = 0.12; K.hitT = 0; this.stats.checks[K.team]++;
    const p = this.puck, had = p.own === V; if (had) this.loose(nx * 3 + (this.rnd() - 0.5) * 4, ny * 3 + (this.rnd() - 0.5) * 4); this.emit('check', { x: V.x, y: V.y, had, t: K.team });
  }
  // ---------- the puck changes hands
  loose(vx, vy, vz = 0) { const p = this.puck; if (p.own) { p.last = p.own; p.own.charge = -1; } p.own = null; p.vx = vx; p.vy = vy; p.vz = vz; p.to = null; p.shot = null; p.t = 0; }
  gain(P) {
    const p = this.puck, was = p.last, v = Math.hypot(p.vx, p.vy), pass = p.to && was && was.team === P.team;
    p.own = P; p.z = p.vz = 0; p.shot = null; p.t = 0; if (was !== P) p.prev = was; if (!P.gk) this.follow(P);
    // possession lost: the people on the other side get the skater nearest to it
    if (!was || was.team !== P.team) for (const c of this.ctl) if (c.team !== P.team && Math.hypot(c.cur.x - P.x, c.cur.y - P.y) > 5) this.take(c, this.nearest(c.team, c.cur, P.x, P.y));
    P.hot = pass && v > 6 ? 0.35 : 0; if (P.hot) P.think = 0; p.to = null; this.emit('gain', { p: P, pass });
  }
  contest() {
    const p = this.puck, O = p.own;
    if (!O) {
      if (p.z > 0.6) return; let b = null, bd = REACH;
      for (const P of this.sk) { if (P.gk || P.down > 0 || P.cd > 0 && p.last === P || P.cd > 0.3) continue; const d = Math.hypot(P.x + Math.cos(P.h) * 0.45 - p.x, P.y + Math.sin(P.h) * 0.45 - p.y) * (p.to === P ? 0.6 : 1); if (d < bd) { bd = d; b = P; } }
      if (!b) return; const v = Math.hypot(p.vx, p.vy);
      // a shot can be blocked by a skater in the way, not caught
      if (p.shot && v > 12) { if (p.last.team !== b.team && bd < 0.5 && this.rnd() < 0.5) { const a = this.rnd() * TAU; b.cd = 0.2; const k = p.last; this.loose(Math.cos(a) * 4, Math.sin(a) * 4); p.last = b; p.prev = k; this.emit('block', { p: b }); } return; }
      if (p.to && p.to !== b && p.last.team !== b.team && v > 9 && this.rnd() > 0.05) return;   // a crisp pass gets through more often than not (this is asked every step)
      this.gain(b); return;
    }
    if (O.gk) return;
    // stick checks: an opponent close to the puck pokes it loose sooner or later, sooner from in front
    for (const P of this.sk) { if (P.team === O.team || P.gk || P.down > 0 || P.cd > 0) continue; const d = Math.hypot(P.x + Math.cos(P.h) * 0.5 - p.x, P.y + Math.sin(P.h) * 0.5 - p.y); if (d < 0.95 && this.rnd() < (P.human ? 1.2 : this.L(P.team).steal) * STEP * (O.charge >= 0 ? 1.8 : 1)) { O.cd = 0.45; P.swing = 0.2; this.emit('poke', { p: P }); if (this.rnd() < 0.55) { this.loose(0, 0); p.x = P.x + Math.cos(P.h) * 0.6; p.y = P.y + Math.sin(P.h) * 0.6; this.gain(P); } else { const a = P.h + (this.rnd() - 0.5) * 2; this.loose(Math.cos(a) * 5, Math.sin(a) * 5); } return; } }
  }
  // a pass to Q, led to where they are going
  send(P, Q, v) {
    const p = this.puck, e = (P.human ? 0.5 : this.L(P.team).err) * 0.035; let t = Math.hypot(Q.x - p.x, Q.y - p.y) / v, x = Q.x, y = Q.y;
    for (let i = 0; i < 2; i++) { x = clamp(Q.x + Q.vx * t * 0.8, -HX + 1, HX - 1); y = clamp(Q.y + Q.vy * t * 0.8, -HY + 1, HY - 1); t = Math.hypot(x - p.x, y - p.y) / v; }
    const a = Math.atan2(y - p.y, x - p.x) + (this.rnd() + this.rnd() - 1) * e; this.loose(Math.cos(a) * v, Math.sin(a) * v); p.last = P; p.to = Q; P.cd = 0.25; P.swing = 0.22; this.stats.passes[P.team]++; this.emit('pass', { p: P }); if (!Q.gk) this.follow(Q);
  }
  // the team-mate a pass from P in direction (dx, dy) goes to, or the most open one with no direction
  target(P, dx, dy) {
    let b = null, bs = -1e9; const m = Math.hypot(dx, dy);
    for (let i = 0; i < 3; i++) { const Q = this.sk[P.team * 4 + i]; if (Q === P || Q.down > 0) continue; const x = Q.x - P.x, y = Q.y - P.y, d = Math.hypot(x, y) || 1, s = (m > 0.2 ? (x * dx + y * dy) / (d * m) * 12 : 0) + this.lane(P.x, P.y, Q.x, Q.y, P.team) * 2 + (Q.x - P.x) * dirOf(P.team) * 0.12 - Math.abs(d - 8) * 0.15; if (s > bs) { bs = s; b = Q; } }
    return b;
  }
  // how clear the ice is between two points (0 blocked to 1.5): the nearest opponent's distance from the line
  lane(x0, y0, x1, y1, t) { let c = 1.5; const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1; for (let i = 0; i < 3; i++) { const Q = this.sk[(1 - t) * 4 + i]; if (Q.down > 0) continue; const u = clamp(((Q.x - x0) * dx + (Q.y - y0) * dy) / l, 0, 1); if (u < 0.06) continue; c = Math.min(c, Math.hypot(Q.x - x0 - dx * u, Q.y - y0 - dy * u)); } return c; }
  // charge 0..1. ay: the corner asked for (-1 up the screen to 1 down). one: hit first time
  shoot(P, charge, ay, one) {
    const p = this.puck, d = dirOf(P.team), hum = P.human, L = this.L(P.team), r = () => this.rnd() + this.rnd() - 1, gx = d * GX, dist = Math.hypot(gx - p.x, p.y);
    // behind the goal line there is nothing to shoot at: throw it in front of the net
    if (p.x * d > GX - 0.3) { this.loose(-d * 7, -Math.sign(p.y) * 7); p.last = P; P.cd = 0.3; P.swing = 0.25; this.emit('shot', { p: P, k: 0.4 }); return; }
    const v = (17 + charge * 11) * (one ? 1.12 : 1), e = (hum ? 1.5 : L.err) * (0.018 + charge * 0.016) * (one ? 0.8 : 1);
    let ty = ay * (GW - 0.3); const tz = clamp(0.12 + charge * 0.75 + r() * 0.35, 0.03, 1.5); let a = Math.atan2(ty - p.y, gx - p.x) + r() * e * 2.2;
    if (hum && this.assist) { const y = p.y + Math.tan(a) * (gx - p.x); if (Math.abs(y) > GW - 0.1 && Math.abs(y) < GW + 1.5) a = Math.atan2(Math.sign(y) * (GW - 0.14) - p.y, gx - p.x); }
    const T = dist / v; this.loose(Math.cos(a) * v, Math.sin(a) * v, (tz + 4.9 * T * T) / T); p.z = 0.03; p.last = P; p.shot = { t: P.team, one, y0: p.y, k: this.gk(1 - P.team) }; P.cd = 0.3; P.swing = 0.32; P.charge = -1; P.hot = 0;
    this.stats.shots[P.team]++; if (one) this.stats.one[P.team]++; this.emit('shot', { p: P, k: 0.5 + charge * 0.5, one });
  }
  // ---------- a person's buttons
  person(c) {
    const P = c.cur, I = c.in, p = this.puck; if (P.down > 0) { P.charge = -1; return; }
    if (p.own === P) {
      if (I.ap && P.charge < 0) { const Q = this.target(P, I.x, I.y); if (Q) this.send(P, Q, 15); return; }
      // the puck arrives with the button already down: first time
      if (I.b && P.hot > 0 && P.charge < 0) { this.shoot(P, 0.8, this.corner(P, I.y), true); return; }
      if (I.bp || I.b && P.charge < 0) P.charge = 0; if (P.charge >= 0) { if (I.b) P.charge = Math.min(1, P.charge + STEP / WIND); else this.shoot(P, P.charge, this.corner(P, I.y), false); }
      return;
    }
    P.charge = -1; const mine = p.own && p.own.team === c.team || p.to && p.to === P;
    if (I.ap && !mine) this.take(c, this.nearest(c.team, P));
    if (I.bp && !mine && P.cd <= 0 && P.lunge <= 0) this.dive(P, I.x, I.y);
  }
  // no direction held: the far side of the net from the keeper
  corner(P, y) { if (Math.abs(y) > 0.35) return Math.sign(y); const k = this.gk(1 - P.team); return k.y > 0.05 ? -0.8 : k.y < -0.05 ? 0.8 : P.y > 0 ? -0.8 : 0.8; }
  dive(P, x, y) {
    const p = this.puck, O = p.own; let m = Math.hypot(x, y); if (m < 0.2) { x = Math.cos(P.h); y = Math.sin(P.h); m = 1; } x /= m; y /= m;
    // bent towards a carrier who is roughly there
    if (O && O.team !== P.team) { const dx = O.x + O.vx * 0.16 - P.x, dy = O.y + O.vy * 0.16 - P.y, d = Math.hypot(dx, dy) || 1; if (d < 4 && (dx * x + dy * y) / d > 0.6) { x = dx / d; y = dy / d; } }
    P.lx = x; P.ly = y; P.lunge = LUNGE; P.cd = LUNGE + 0.75; this.emit('lunge', { p: P });
  }
  // ---------- the puck: slides, flies, and comes back off the boards, the posts and the nets
  puckStep() {
    const p = this.puck, O = p.own; p.t += STEP;
    if (O) { const s = O.charge >= 0 ? -0.35 : 0.78, w = O.charge >= 0 ? 0.62 : 0.2, tx = O.x + Math.cos(O.h) * s - Math.sin(O.h) * w, ty = O.y + Math.sin(O.h) * s + Math.cos(O.h) * w, e = 1 - Math.exp(-22 * STEP); p.vx = O.vx; p.vy = O.vy; p.x += (tx - p.x) * e + O.vx * STEP; p.y += (ty - p.y) * e + O.vy * STEP; p.z = 0; const b = boards(p.x, p.y); if (b.d > -0.12) { p.x -= b.nx * (b.d + 0.12); p.y -= b.ny * (b.d + 0.12); } this.inNet(p); return; }
    const v = Math.hypot(p.vx, p.vy); if (p.z <= 0 && v > 0) { const s = Math.max(0, v - (0.5 + v * 0.32) * STEP) / v; p.vx *= s; p.vy *= s; } p.vz -= 9.8 * STEP; const x0 = p.x, y0 = p.y;
    p.x += p.vx * STEP; p.y += p.vy * STEP; p.z += p.vz * STEP; if (p.z <= 0) { p.z = 0; p.vz = p.vz < -1.5 ? -p.vz * 0.35 : 0; }
    const b = boards(p.x, p.y); if (b.d > -0.1) { p.x -= b.nx * (b.d + 0.1); p.y -= b.ny * (b.d + 0.1); const n = p.vx * b.nx + p.vy * b.ny; if (n > 0) { p.vx -= 1.68 * n * b.nx; p.vy -= 1.68 * n * b.ny; if (n > 2) this.emit('board', { k2: Math.min(1, n / 16), x: p.x, y: p.y }); p.shot = null; if (p.to && p.t > 0.3) p.to = null; } }
    const s = p.x < 0 ? -1 : 1, ax = Math.abs(p.x), bx = Math.abs(x0);
    // posts
    if (p.z < GH) for (const q of [-GW, GW]) { const dx = p.x - s * GX, dy = p.y - q, d = Math.hypot(dx, dy); if (d < 0.13) { const n = (p.vx * dx + p.vy * dy) / d; if (n < 0) { p.vx -= 1.6 * n * dx / d; p.vy -= 1.6 * n * dy / d; p.x = s * GX + dx / d * 0.13; p.y = q + dy / d * 0.13; this.emit('post', { x: p.x, y: p.y }); return; } } }
    if (this.phase === 'play') { this.save(p, x0, y0); if (p.own) return; }
    if (ax >= GX && bx < GX && Math.abs(p.y) < GW) { if (p.z > GH - 0.06 && p.z < GH + 0.08 && this.phase === 'play') { p.vx *= -0.5; p.x = s * (GX - 0.02); this.emit('post', { x: p.x, y: p.y }); return; } if (p.z < GH && this.phase === 'play') { this.goal(s > 0 ? 0 : 1); return; } }
    this.inNet(p, bx, y0);
  }
  // keep the puck out of the net from the sides and back (and in it after a goal)
  inNet(p, bx = 99, y0 = 9) {
    const s = p.x < 0 ? -1 : 1, ax = Math.abs(p.x); if (p.z > GH || ax < GX || ax > GX + GD || Math.abs(p.y) > GW) return;
    if (this.phase === 'goal') { if (ax > GX + GD - 0.15) { p.x = s * (GX + GD - 0.15); p.vx *= -0.15; } if (Math.abs(p.y) > GW - 0.12) { p.y = Math.sign(p.y) * (GW - 0.12); p.vy *= -0.2; } p.vx *= 0.97; p.vy *= 0.97; return; }
    if (bx > GX + GD) { p.x = s * (GX + GD + 0.02); p.vx = Math.abs(p.vx) * 0.4 * s; } else if (Math.abs(y0) > GW || p.own) { p.y = Math.sign(p.y) * (GW + 0.02); p.vy = Math.abs(p.vy) * 0.4 * Math.sign(p.y); }
    else if (this.phase === 'play') { p.z = GH + 0.01; p.vz = 1.6; p.vx = s * Math.max(2.5, Math.abs(p.vx) * 0.5); }   // down from above: it bounces off the roof of the net and away behind it
  }
  goal(t) {
    const p = this.puck; this.score[t]++; this.goalT = t; this.phase = 'goal'; this.pt = 0; let S = p.last; if (S && S.team !== t) S = p.prev && p.prev.team === t ? p.prev : null; this.scorer = S && !S.gk ? S : this.nearest(t, null) || this.sk[t * 4];
    const one = !!(p.shot && p.shot.one); this.goals.push({ t, i: this.scorer.i, period: this.period, clock: this.clock }); p.own = null; p.to = null; this.emit('goal', { t, one, own: !(S && S.team === t) });
  }
  // ---------- the keeper: slides across the crease with the puck, reacts to a shot after a moment, and stops what it can reach
  keeper(K) {
    const p = this.puck, d = -dirOf(K.team), L = this.L(K.team), gx = d * GX; K.think -= STEP;
    if (p.own === K) { K.cover += STEP; p.x = K.x - d * 0.35; p.y = K.y; const Q = this.open(K); if (K.cover > 0.85 && (Q && this.lane(K.x, K.y, Q.x, Q.y, K.team) > 1.2 || K.cover > 2)) { K.cover = 0; if (Q) this.send(K, Q, 13); else { this.loose(-d * 10, (this.rnd() < 0.5 ? -1 : 1) * 9); p.last = K; K.cd = 0.3; } } K.vx = K.vy = 0; return; }
    if (K.think <= 0) { K.think = L.gr * 0.5; K.seenX = p.x; K.seenY = p.y; }   // it sees the puck a little late
    let ty; const S = p.shot;
    if (S && S.k === K && p.vx * d > 0) { if (p.t < L.gr) ty = K.y; else { ty = p.y + p.vy * Math.max(0, (K.x - p.x) / p.vx); ty = clamp(ty, -GW - 0.1, GW + 0.1); } }
    else { const dx = K.seenX - gx, a = Math.atan2(K.seenY || 0, -dx * d || 0.01); ty = clamp(Math.sin(a) * 1.15, -0.95, 0.95); if (dx * d > 0) ty = Math.sign(K.seenY) * 0.95; }
    const tx = gx - d * (0.45 + 0.6 * (1 - Math.min(1, Math.abs(ty)))), v = L.gk * (S && S.k === K && p.t > L.gr ? 1.5 : 1); K.vy += clamp((clamp((ty - K.y) * 14, -v, v)) - K.vy, -30 * STEP, 30 * STEP); K.vx = clamp((tx - K.x) * 6, -2, 2); K.x += K.vx * STEP; K.y = clamp(K.y + K.vy * STEP, -GW, GW); K.h = Math.atan2(p.y - K.y, p.x - K.x);
    // a slow puck in the crease is covered
    if (!p.own && p.z < 0.4 && Math.hypot(p.x - K.x, p.y - K.y) < 0.85 && Math.hypot(p.vx, p.vy) < 7 && Math.abs(p.x) < GX) { p.own = K; p.to = p.shot = null; K.cover = 0; if (!p.last || p.last.team !== K.team) p.prev = p.last; K.saveT = 0; K.saveY = 0; this.emit('cover', { p: K }); }
  }
  open(K) { let b = null, s = -9; for (let i = 0; i < 3; i++) { const Q = this.sk[K.team * 4 + i]; if (Q.down > 0 || Q.x * -dirOf(K.team) > GX - 1.5) continue; const l = this.lane(K.x, K.y, Q.x, Q.y, K.team) - Math.abs(Math.hypot(Q.x - K.x, Q.y - K.y) - 8) * 0.05; if (l > s) { s = l; b = Q; } } return b; }
  save(p, x0, y0) {
    for (let t = 0; t < 2; t++) {
      const K = this.gk(t), d = -dirOf(t); if (p.vx * d <= 0 || p.own === K) continue; const f = K.x - d * 0.15; if ((x0 - f) * d > 0 || (p.x - f) * d < 0) continue;   // crossing the keeper's plane now
      const off = Math.abs(p.y - K.y), v = Math.hypot(p.vx, p.vy), L = this.L(t), body = p.z < 0.5 ? 0.62 : p.z < 1.1 ? 0.42 : 0.2;   // pads low, body, shoulders
      let stop = off < body && this.rnd() < 0.96; if (!stop && off < body + 0.5) stop = this.rnd() < L.glove * clamp(1.5 - v / 40, 0.4, 1) * (p.t < L.gr ? 0.25 : 1) * (1 - (off - body));   // a late glove or pad
      if (!stop) { if (p.shot) { K.saveT = 0; K.saveY = Math.sign(p.y - K.y); } continue; }
      const shot = p.shot, by = p.last; K.saveT = 0; K.saveY = off < 0.25 ? 0 : Math.sign(p.y - K.y); this.stats.saves[t] += shot ? 1 : 0; this.emit('save', { p: K, v, shot: !!shot });
      if (v < 13 || this.rnd() < 0.42) { p.own = K; p.to = p.shot = null; K.cover = 0; p.prev = by; p.z = 0; p.vx = p.vy = p.vz = 0; }
      else { const a = Math.atan2(p.y - K.y, 0.5) + (this.rnd() - 0.5) * 1.5, q = v * (0.2 + this.rnd() * 0.18); p.vx = -d * Math.cos(a) * q; p.vy = Math.sin(a) * q; p.vz = 1; p.x = f - d * 0.05; p.shot = p.to = null; p.t = 0; }
      return;
    }
  }
  // ---------- the CPU skater
  brain(P) {
    const p = this.puck, L = this.L(P.team), d = dirOf(P.team), I = P.in, r = this.rnd; P.think -= STEP; const O = p.own;
    if (P.charge >= 0) { P.charge += STEP / WIND; if (P.charge >= P.goal) this.shoot(P, Math.min(1, P.charge), this.pickCorner(P, L), false); return; }
    if (P.think <= 0) { P.think = L.think * (0.7 + r() * 0.6); this.decide(P, L, d, O); if (O !== p.own || P.charge >= 0) return; }
    let tx = P.tx, ty = P.ty, near = 0.35;
    if (P.want === 'puck' && !O) { const D = Math.hypot(p.x - P.x, p.y - P.y), k = clamp(D / 9, 0, 0.8); tx = clamp(p.x + p.vx * k, -HX + 0.6, HX - 0.6); ty = clamp(p.y + p.vy * k, -HY + 0.6, HY - 0.6); near = 0; }
    else if (P.want === 'press' && O) { const D = Math.hypot(O.x - P.x, O.y - P.y), k = clamp(D / 11, 0, 0.7), hx = -d * GX; tx = O.x + O.vx * k; ty = O.y + O.vy * k; const m = Math.hypot(hx - tx, ty) || 1; tx += (hx - tx) / m * Math.min(1.1, D * 0.25); ty += -ty / m * Math.min(1.1, D * 0.25); near = 0; }
    // round the net rather than through it
    const s = Math.sign(tx) || 1; if (Math.abs(tx) > GX - 0.6 && Math.abs(P.x) > GX - 2.5 && Math.sign(P.x) === s && Math.abs(P.y) < GW + 0.6 && (Math.abs(P.x) < GX) !== (Math.abs(tx) < GX)) { ty = (P.y >= 0 ? 1 : -1) * (GW + 1.1); if (Math.abs(P.x) < GX) tx = P.x; }
    const x = tx - P.x, y = ty - P.y, m = Math.hypot(x, y); if (m < near) { I.x = I.y = 0; } else { const k = P.want === 'puck' || P.want === 'press' || O === P ? 1 : clamp(m / 2.2, 0.25, 1); I.x = x / m * k; I.y = y / m * k; }
  }
  pickCorner(P, L) { return this.rnd() < 0.35 + (1.8 - L.err) * 0.4 ? this.corner(P, 0) : (this.rnd() - 0.5) * 2; }
  decide(P, L, d, O) {
    const p = this.puck, r = this.rnd, team = P.team, foe = (1 - team) * 4;
    if (O === P) {
      const gx = d * GX, D = Math.hypot(gx - P.x, P.y), front = (gx - P.x) * d; let near = 9, nq = null; for (let i = 0; i < 3; i++) { const Q = this.sk[foe + i]; if (Q.down > 0) continue; const e = Math.hypot(Q.x - P.x, Q.y - P.y); if (e < near) { near = e; nq = Q; } }
      const lane = this.lane(P.x, P.y, gx, 0, team);
      if (P.hot > 0 && D < 10 && front > 1.5 && r() < L.shoot + 0.15) { this.shoot(P, 0.6, this.pickCorner(P, L), true); return; }
      if (D < 9 && front > 1 && lane > 0.2 && r() < L.shoot * (D < 6.5 ? 2 : 0.7)) { P.charge = 0; P.goal = D < 4.5 ? 0.1 + r() * 0.15 : near < 1.6 ? 0.2 : 0.3 + r() * 0.4; return; }
      const Q = this.target(P, 0, 0); if (Q && this.lane(P.x, P.y, Q.x, Q.y, team) > 0.9 && (near < 1.9 && r() < 0.3 || (Q.x - P.x) * d > 5 && r() < 0.08 || Math.hypot(gx - Q.x, Q.y) < 7 && Math.abs(Q.y - P.y) > 4 && r() < L.shoot * 0.6)) { this.send(P, Q, 14 + r() * 2); return; }
      // carry it: at the slot, bending round whoever is in front, out from behind the net
      let tx = gx - d * 3.5, ty = clamp(P.y * 0.45, -3.5, 3.5); if (front < 0.8) { tx = gx - d * 2.5; ty = Math.sign(P.y || 1) * 4; }
      if (nq && (nq.x - P.x) * d > -0.4 && near < 2.6) { const side = P.y - nq.y >= 0 ? 1 : -1; ty = clamp(P.y + side * 3, -HY + 1.2, HY - 1.2); tx = P.x + d * 4; } P.tx = tx; P.ty = ty; P.want = 'carry'; return;
    }
    const ours = O && O.team === team || !O && p.to && p.to.team === team, order = this.rank(P);
    if (!O && p.to === P || !O && !(ours && p.to) && order === 0) { P.want = 'puck'; return; }
    if (ours) {
      const c = O || p.to, up = c.x * d; P.want = 'support';
      // ahead of the puck and across the ice from it, or a trailer in the high slot
      const first = this.first(P, c); if (first) { P.tx = d * clamp(up + 6, -4, GX - 3.4); P.ty = c.y > 0 ? -4.2 - r() * 1.6 : 4.2 + r() * 1.6; } else { P.tx = d * clamp(up - 4.5, -GX + 5, GX - 9); P.ty = clamp(-c.y * 0.3 + (r() - 0.5) * 4, -6, 6); } return;
    }
    if (O && O.gk) { P.want = 'back'; P.tx = -d * (P.i === 1 ? -4 : 2); P.ty = P.i === 1 ? 0 : P.i ? 4 : -4; return; }
    if (order === 0) { P.want = 'press'; if (O) { const D = Math.hypot(O.x - P.x, O.y - P.y); if (D < 2.5 && P.cd <= 0 && r() < L.check * 0.16) this.dive(P, O.x + O.vx * 0.15 - P.x, O.y + O.vy * 0.15 - P.y); } return; }
    // cover: the second one marks the most dangerous free opponent from the goal side, the last one minds the slot
    P.want = 'cover'; const hx = -d * GX; if (order === 1) { let q = null, bd = 1e9; for (let i = 0; i < 3; i++) { const Q = this.sk[foe + i]; if (Q === O) continue; const e = Math.hypot(Q.x - hx, Q.y); if (e < bd) { bd = e; q = Q; } } P.tx = lerp(q.x, hx, 0.16); P.ty = q.y * 0.84; } else { P.tx = lerp(hx, p.x, 0.32); P.ty = p.y * 0.35; }
  }
  // 0 for the team's CPU or human skater nearest the puck, then 1, 2. A person counts, so the CPU does not double up on them
  rank(P) { const p = this.puck, x = p.x + p.vx * 0.3, y = p.y + p.vy * 0.3, D = Q => Math.hypot(Q.x - x, Q.y - y) + (Q.down > 0 ? 9 : 0) + (Q.human ? 1.2 : 0), d = D(P); let n = 0; for (let i = 0; i < 3; i++) { const Q = this.sk[P.team * 4 + i]; if (Q !== P && (D(Q) < d || D(Q) === d && Q.i < P.i)) n++; } return n; }
  first(P, c) { for (let i = 0; i < 3; i++) { const Q = this.sk[P.team * 4 + i]; if (Q !== P && Q !== c) return P.x * dirOf(P.team) > Q.x * dirOf(P.team) || P.x === Q.x && P.i < Q.i; } return true; }
}
