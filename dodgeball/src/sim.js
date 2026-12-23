// sim.js: dodgeball, four a side with four balls. Running, picking up, winding up and throwing, dodge rolls, catches, outs and returns, and the CPU
// Metres and seconds, no DOM. x along the court (team 0 on the left), y down the screen, z up. The middle line is x = 0
const STEP = 1 / 120, HL = 7.4, HW = 3.8, SIDE = 4, BALLS = 4, BR = 0.17, G = 9.8, LATE = 60;
const RUN = 4.7, ACC = 26, BODY = 0.36, TALL = 1.72, LOW = 0.72, WIND = 0.65, DODGE = { t: 0.42, v: 6.4, cool: 0.45 }, CATCH = { t: 0.36, rest: 0.26 }, HOLD = 6;
// react s. dodge, catch: chance to try. err: aim (metres at 8 m). wait: seconds with the ball before winding up. pace: running. lead: how well it aims ahead
const LEVELS = [{ name: 'Easy', react: 0.35, dodge: 0.52, catch: 0.1, err: 1.12, wait: 2.6, pace: 0.86, ball: 0.62, lead: 0.3 }, { name: 'Medium', react: 0.25, dodge: 0.66, catch: 0.16, err: 0.84, wait: 1.75, pace: 0.95, ball: 0.8, lead: 0.65 }, { name: 'Hard', react: 0.21, dodge: 0.71, catch: 0.19, err: 0.7, wait: 1.45, pace: 1, ball: 0.95, lead: 0.9 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false }), dist = (A, B) => Math.hypot(A.x - B.x, A.y - B.y);
class Player {
  constructor(team, i) { this.team = team; this.i = i; this.sd = team ? 1 : -1; this.in = blank(); this.human = false; this.reset(); }
  reset() { this.x = this.sd * (HL - 0.5); this.y = (this.i - 1.5) * 1.75; this.z = 0; this.vx = this.vy = 0; this.h = this.team ? Math.PI : 0; this.out = false; this.st = 'free'; this.t = 0; this.cool = 0; this.wind = 0; this.ball = null; this.held = 0; this.safe = 0; this.dx = this.dy = 0; this.bench = 0; this.legs = 1; this.brain = { t: 0, x: this.x, y: this.y, wait: 0, tgt: null, w: 0, see: new Int32Array(BALLS).fill(-1), act: new Int8Array(BALLS), at: new Float32Array(BALLS) }; }
  place(x, y) { this.x = x; this.y = y; this.vx = this.vy = 0; }
  go(st) { this.st = st; this.t = 0; }
}
class Match {
  // o: { humans: [[team, slot], ...], level, levels, need: rounds to win, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.rnd = rng(o.seed || 1); this.ev = []; this.pl = []; for (let t = 0; t < 2; t++) for (let i = 0; i < SIDE; i++) this.pl.push(new Player(t, i)); this.balls = Array.from({ length: BALLS }, (_, i) => ({ i, x: 0, y: 0, z: BR, vx: 0, vy: 0, vz: 0, own: null, live: -1, by: null, id: 0, spin: 0, pow: 0, curve: 0 }));
    this.ctl = o.humans.map(([team, slot], i) => ({ n: i + 1, team, cur: this.pl[team * SIDE + slot], tgt: null, in: typeof newIn === 'function' ? newIn() : blank() })); for (const c of this.ctl) c.cur.human = true; this.score = [0, 0]; this.need = o.need || 2; this.t = 0; this.winner = -1; this.round = 0; this.throws = 0; this.stats = { hits: [0, 0], catches: [0, 0], dodges: [0, 0] }; this.ready();
  }
  T(t, i) { return this.pl[t * SIDE + i]; }
  left(t) { let n = 0; for (let i = 0; i < SIDE; i++) if (!this.T(t, i).out) n++; return n; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  get fast() { return LEVELS[Math.max(...this.levels)].ball; }   // every ball's speed at this level, a person's own too
  ready() { this.round++; this.clock = 0; for (const P of this.pl) { P.reset(); P.legs = 0.95 + this.rnd() * 0.08; } this.balls.forEach((b, i) => { b.x = 0; b.y = (i - 1.5) * 1.75; b.z = BR; b.vx = b.vy = b.vz = 0; b.own = b.by = null; b.live = -1; b.wait = 0; }); for (const c of this.ctl) c.tgt = null; this.off = 1.7; this.go('ready'); }
  tick() {
    this.t += STEP; this.pt += STEP; if (this.phase === 'over') return; if (this.phase === 'ready') { if (this.pt >= this.off) { this.go('live'); this.emit('go'); } return; } const live = this.phase === 'live'; if (live) this.clock += STEP;
    for (const c of this.ctl) { if (c.cur.out && live) this.swap(c); if (!c.cur.out) Object.assign(c.cur.in, live ? c.in : IDLE); }
    for (const P of this.pl) { if (P.out) { this.walk(P); continue; } if (!P.human) { if (live && !this.off0) this.think(P); else Object.assign(P.in, IDLE); } this.act(P); } for (const b of this.balls) this.fly(b); for (const c of this.ctl) this.mark(c);
    if (live) { const a = this.left(0), b = this.left(1); if (!a || !b) this.end(a ? 0 : 1); else if (this.clock > LATE && a !== b) this.end(a > b ? 0 : 1, true); } else if (this.phase === 'end' && this.pt > 2.6) { if (this.score[this.last] >= this.need) { this.winner = this.last; this.go('over'); this.emit('over', { t: this.winner }); } else { this.ready(); this.emit('next'); } }
  }
  end(t, time) { this.score[t]++; this.last = t; this.go('end'); this.emit('round', { t, time: !!time, clean: this.left(t) === SIDE }); for (const b of this.balls) b.live = -1; }
  // a person whose player is out takes over a team-mate, the one with a ball or closest to the line first
  swap(c) { let best = null, v = 1e9; for (let i = 0; i < SIDE; i++) { const P = this.T(c.team, i); if (P.out || P.human) continue; const q = Math.abs(P.x) - (P.ball ? 20 : 0); if (q < v) { v = q; best = P; } } if (best) { c.cur.human = false; c.cur = best; best.human = true; if (best.st === 'wind') best.go('free'); c.tgt = null; this.emit('swap', { c }); } }
  // whom a person would hit: the rival closest to where they point, or simply the closest
  mark(c) { const P = c.cur; if (P.out || !P.ball) { c.tgt = null; return; } const I = c.in, m = Math.hypot(I.x, I.y), wise = m > 0.35 && (P.st === 'wind' || !c.tgt); if (c.tgt && !c.tgt.out && !wise) return; let best = null, v = 1e9; for (let i = 0; i < SIDE; i++) { const O = this.T(1 - P.team, i); if (O.out) continue; const dx = O.x - P.x, dy = O.y - P.y, d = Math.hypot(dx, dy), q = wise ? 1 - (dx * I.x + dy * I.y) / d / m + d * 0.01 : d; if (q < v) { v = q; best = O; } } c.tgt = best; }
  // ---------- what a player does with the stick and buttons
  act(P) {
    const I = P.in, m = Math.hypot(I.x, I.y); P.t += STEP; P.cool = Math.max(0, P.cool - STEP); P.safe = Math.max(0, P.safe - STEP); let top = RUN * (P.human ? 1 : LEVELS[this.levels[P.team]].pace * P.legs) * (P.ball ? 0.93 : 1), wx = I.x, wy = I.y;
    if (P.st === 'free') { if (I.bp && P.cool <= 0) { P.dx = m > 0.2 ? I.x / m : 0; P.dy = m > 0.2 ? I.y / m : P.y > 0 ? -1 : 1; P.go('dodge'); this.emit('dodge', { P }); } else if (P.ball && (I.ap || I.a && P.held > 0.2 && P.human)) { P.go('wind'); P.wind = 0; } else if (!P.ball && I.ap) { P.go('catch'); this.emit('reach', { P }); } }
    if (P.st === 'wind') { P.wind = Math.min(1, P.wind + STEP / WIND); top *= 0.35; if (I.bp) { P.go('free'); P.wind = 0; } else if (!I.a) this.release(P); } else if (P.st === 'dodge') { if (P.t >= DODGE.t) { P.go('free'); P.cool = DODGE.cool; } } else if (P.st === 'catch') { top *= 0.3; if (P.t > CATCH.t + CATCH.rest) P.go('free'); } else if (P.st === 'throw' && P.t > 0.24) P.go('free');
    if (P.st === 'dodge') { const v = DODGE.v * (1 - P.t / DODGE.t * 0.45); P.vx = P.dx * v; P.vy = P.dy * v; } else { const ex = wx * top - P.vx, ey = wy * top - P.vy, e = Math.hypot(ex, ey), a = ACC * STEP; if (e > a) { P.vx += ex / e * a; P.vy += ey / e * a; } else { P.vx = wx * top; P.vy = wy * top; } }
    P.x += P.vx * STEP; P.y += P.vy * STEP; const s = P.sd, lo = 0.28; if (P.x * s < lo) { P.x = lo * s; if (P.vx * s < 0) P.vx = 0; } if (P.x * s > HL) { P.x = HL * s; P.vx = 0; } if (Math.abs(P.y) > HW) { P.y = clamp(P.y, -HW, HW); P.vy = 0; } let a = (P.vx * P.vx + P.vy * P.vy > 1 && !P.ball && P.st === 'free' && !this.threat(P) ? Math.atan2(P.vy, P.vx) : P.st === 'dodge' ? Math.atan2(P.dy, P.dx) : P.team ? Math.PI : 0) - P.h; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; P.h += a * Math.min(1, STEP * 12);
    if (P.ball) { const b = P.ball; b.x = P.x; b.y = P.y; b.z = 1; P.held += STEP; if (P.held > HOLD + 2 && this.phase === 'live') { this.drop(P); b.vx = -P.sd * 3.5; b.wait = 0.8; this.emit('slow', { P }); } } else if (P.st === 'free' && this.phase === 'live') for (const b of this.balls) if (!b.own && b.live < 0 && b.wait <= 0 && b.z < 1 && Math.hypot(b.x - P.x, b.y - P.y) < 0.62) { this.take(P, b); break; }
    // team-mates keep off each other's toes
    for (const Q of this.pl) if (Q !== P && Q.team === P.team && !Q.out) { const dx = P.x - Q.x, dy = P.y - Q.y, d = Math.hypot(dx, dy); if (d < 0.6 && d > 0.001) { P.x += dx / d * (0.6 - d) * 0.1; P.y += dy / d * (0.6 - d) * 0.1; } }
  }
  threat(P) { for (const b of this.balls) if (b.live === 1 - P.team && (P.x - b.x) * b.vx > 0) return true; return false; }
  take(P, b) { b.own = P; b.live = -1; b.by = null; b.vx = b.vy = b.vz = 0; P.ball = b; P.held = 0; P.brain.wait = LEVELS[this.levels[P.team]].wait * (0.5 + this.rnd()); this.emit('take', { P }); }
  drop(P) { const b = P.ball; if (!b) return; P.ball = null; b.own = null; b.live = -1; b.z = 1; b.vx = P.vx * 0.4; b.vy = P.vy * 0.4 + (this.rnd() - 0.5); b.vz = 1; }
  release(P) { const c = this.ctl.find(q => q.cur === P), T = c ? c.tgt : P.brain.tgt; this.toss(P, T && !T.out ? T : null, P.wind, c ? 0.12 : LEVELS[this.levels[P.team]].err, c ? 0.7 : LEVELS[this.levels[P.team]].lead); }
  toss(P, T, pow, err, lead) {
    const b = P.ball; if (!b) { P.go('free'); return; } P.ball = null; b.own = null; b.by = P; b.live = P.team; b.id = ++this.throws; b.pow = pow; P.go('throw'); const v = (9.5 + pow * 7 + Math.min(4, this.clock / 20)) * this.fast, r = () => (this.rnd() + this.rnd() - 1); b.x = P.x - P.sd * 0.35; b.y = P.y; b.z = 1.5; const tx0 = T ? T.x : P.x - P.sd * 9, ty0 = T ? T.y : P.y, d0 = Math.hypot(tx0 - b.x, ty0 - b.y), t0 = d0 / v, e = err * d0 / 8, tx = tx0 + (T ? T.vx * t0 * lead * 0.6 : 0), ty = clamp(ty0 + (T ? T.vy * t0 * lead : 0) + r() * e, -HW - 0.6, HW + 0.6), dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1, t = d / v; b.vx = dx / d * v; b.vy = dy / d * v; b.vz = (1.08 + r() * e * 0.35 - b.z) / t + G * this.fast * this.fast * t / 2; P.h = Math.atan2(dy, dx); this.emit('throw', { P, pow, T });
  }
  // ---------- a ball: flight, hits, catches, bounces off the floor and the boards round the court
  fly(b) {
    if (b.own) return; b.wait -= STEP; b.vz -= G * (b.live >= 0 ? this.fast * this.fast : 1) * STEP;   // a slower throw falls slower too: the same path, so a duck still clears it
     b.x += b.vx * STEP; b.y += b.vy * STEP; b.z += b.vz * STEP; const v = Math.hypot(b.vx, b.vy); b.spin += v * STEP / BR; const X = HL + 0.9, Y = HW + 0.75; if (Math.abs(b.x) > X) { b.x = Math.sign(b.x) * X; b.vx *= -0.5; b.vy *= 0.8; b.live = -1; if (v > 2) this.emit('wall', { b, v }); } if (Math.abs(b.y) > Y) { b.y = Math.sign(b.y) * Y; b.vy *= -0.5; b.live = -1; if (v > 2) this.emit('wall', { b, v }); }
    if (b.z < BR) { b.z = BR; b.live = -1; if (b.vz < -1) { this.emit('bounce', { b, v: -b.vz }); b.vz *= -0.55; b.vx *= 0.8; b.vy *= 0.8; } else { b.vz = 0; const f = Math.exp(-0.9 * STEP); b.vx *= f; b.vy *= f; if (Math.abs(b.y) > HW - 0.1) b.vy -= Math.sign(b.y) * STEP * 3; if (Math.abs(b.x) > HL - 0.1) b.vx -= Math.sign(b.x) * STEP * 3; } }
    if (b.live < 0 || this.phase !== 'live') return; for (const P of this.pl) { if (P.out || P.team === b.live || P.safe > 0) continue; const d = Math.hypot(P.x - b.x, P.y - b.y), grab = P.st === 'catch' && P.t < CATCH.t - b.pow * 0.1; if (d > BODY + BR + (grab ? 0.14 : 0) || b.z > (P.st === 'dodge' ? LOW : TALL) + BR) { if (P.st === 'dodge' && d < 0.95 / this.fast && b.id !== P.near) { P.near = b.id; this.stats.dodges[P.team]++; this.emit('near', { P }); } continue; } if (grab) this.caught(P, b); else this.hit(P, b); return; }
  }
  hit(P, b) { const by = b.by; b.live = -1; this.stats.hits[by.team]++; this.emit('hit', { P, by, b, x: b.x, y: b.y, z: b.z, pow: b.pow }); const kx = Math.sign(b.vx); b.vx *= -0.28; b.vy = b.vy * 0.3 + (this.rnd() - 0.5) * 3; b.vz = 2.4; this.leave(P, kx); }
  caught(P, b) { const by = b.by; this.stats.catches[P.team]++; b.live = -1; this.take(P, b); P.go('free'); this.emit('caught', { P, by, x: P.x, y: P.y }); if (!by.out) this.leave(by, 0); let q = null; for (let i = 0; i < SIDE; i++) { const O = this.T(P.team, i); if (O.out && O.st !== 'down' && (!q || O.bench < q.bench)) q = O; } if (q) { q.out = false; q.place(q.sd * (HL - 1), -HW); q.safe = 1; q.go('free'); q.cool = 0; this.emit('back', { P: q }); } }
  leave(P, k) { this.drop(P); P.out = true; P.go('down'); P.kick = k; P.vx = k * 2.4; P.vy = 0; P.wind = 0; P.bench = ++this.throws; this.emit('out', { P }); }
  // out: a tumble, then a walk to the bench at the far side
  walk(P) { P.t += STEP; if (P.st === 'down') { P.vx *= Math.exp(-4 * STEP); P.x += P.vx * STEP; if (P.t > 0.95) P.go('walk'); return; } let r = 0; for (let i = 0; i < SIDE; i++) { const O = this.T(P.team, i); if (O !== P && O.out && O.bench < P.bench) r++; } const tx = P.sd * (1.5 + r * 0.95), ty = -HW - 1.35, dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy); if (d > 0.08) { P.vx = dx / d * 3.4; P.vy = dy / d * 3.4; P.x += P.vx * STEP; P.y += P.vy * STEP; P.h = Math.atan2(dy, dx); } else { P.vx = P.vy = 0; P.h = Math.PI / 2; P.st = 'bench'; } }
  // ---------- the CPU: see a ball coming (after its reaction time) and dodge or catch it, fetch balls, wind up and throw
  think(P) {
    const V = LEVELS[this.levels[P.team]], I = P.in, B = P.brain, r = this.rnd; I.ap = I.bp = false; B.t -= STEP; for (const b of this.balls) {
      if (b.live !== 1 - P.team || (P.x - b.x) * b.vx <= 0) continue; if (B.see[b.i] !== b.id) { B.see[b.i] = b.id; B.at[b.i] = this.t; const q = r(); B.act[b.i] = q < V.catch && !P.ball ? 2 : q < V.catch + V.dodge ? 1 : 0; } if (!B.act[b.i] || this.t - B.at[b.i] < V.react) continue; const t = (P.x - b.x) / b.vx, y = b.y + b.vy * t - P.y; if (t > 0.42 || Math.abs(y) > 0.75) continue; if (B.act[b.i] === 1 && P.cool <= 0 && (P.st === 'free' || P.st === 'wind') && t < 0.3) { I.x = 0; I.y = Math.abs(y) < 0.05 ? (P.y > 0 ? -1 : 1) : -Math.sign(y); if (Math.abs(P.y + I.y) > HW) I.y *= -1; if (P.st === 'wind') P.go('free'); I.a = false; I.bp = true; B.act[b.i] = 0; return; } if (B.act[b.i] === 2 && t < 0.17 + r() * 0.06 && P.st === 'free') { I.x = I.y = 0; I.ap = true; B.act[b.i] = 0; return; } }
    if (P.st === 'wind') { I.a = P.wind < B.w; I.x = 0; I.y = Math.sin(this.t * 3 + P.i) * 0.5; if (!B.tgt || B.tgt.out) B.tgt = this.pick(P); return; } I.a = false;
    if (P.ball) { B.wait -= STEP; if (B.wait <= 0 && P.st === 'free' && Math.abs(P.x) < 4.6) { B.tgt = this.pick(P); if (B.tgt) { B.w = 0.25 + r() * 0.75; I.a = I.ap = true; return; } } if (B.t <= 0) { B.t = 0.5 + r() * 0.6; B.x = P.sd * (1.2 + r() * 2.4); B.y = clamp(P.y + (r() - 0.5) * 3.6, -HW + 0.5, HW - 0.5); } } else {
      // the closest free ball nobody nearer is after
      let best = null, v = 7; for (const b of this.balls) { if (b.own || b.live >= 0 || b.x * P.sd < -0.35) continue; const d = Math.hypot(b.x - P.x, b.y - P.y); let near = true; for (let i = 0; i < SIDE; i++) { const Q = this.T(P.team, i); if (Q !== P && !Q.out && !Q.ball && !Q.human && Math.hypot(b.x - Q.x, b.y - Q.y) < d - 0.01) near = false; } if (near && d < v) { v = d; best = b; } } if (best) { B.x = best.x + best.vx * 0.25; B.y = best.y + best.vy * 0.25; B.t = 0.05; } else if (B.t <= 0) { B.t = 0.45 + r() * 0.8; B.x = P.sd * (3.6 + r() * 3); B.y = clamp((P.i - 1.5) * 1.8 + (r() - 0.5) * 2.4, -HW + 0.4, HW - 0.4); } }
    const dx = B.x - P.x, dy = B.y - P.y, d = Math.hypot(dx, dy); if (d < 0.12) I.x = I.y = 0; else { const k = Math.min(1, d * 2.5) / d; I.x = dx * k; I.y = dy * k; }
  }
  pick(P) { let best = null, v = 1e9; for (let i = 0; i < SIDE; i++) { const O = this.T(1 - P.team, i); if (O.out || O.safe > 0) continue; const q = dist(P, O) + this.rnd() * 5 + (O.ball ? 1 : 0); if (q < v) { v = q; best = O; } } return best; }
}
const IDLE = blank();
