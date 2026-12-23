// sim.js: table tennis. The ball's flight, the timing of a swing, spin, the serve, the rules and the CPU
// Metres and seconds, no DOM. x across the table, y along it (the near player at y < 0), z up from the floor. Side s: -1 near, 1 far
const STEP = 1 / 120, HL = 1.37, HW = 0.7625, TOP = 0.76, NET = TOP + 0.1525, BR = 0.024;
const GR = 6.2, UP = 0.86;                                   // gravity is lighter than life so that rallies can be read. Bounce off the table
const OWN = 0.06;   // the most a person's steady offset may be, in seconds
const LEAD = 0.13, EARLY = 0.17, LATE = 0.085, WHIFF = 0.5;   // a swing is best LEAD s before the ball arrives. How fast quality falls off, and when a swing is just air
const REACH = 0.62, HIGH = TOP + 0.37;                      // arm and bat, and how high a ball must be to smash it
const KIND = { drive: { t: 0.56, spin: 1 }, chop: { t: 0.82, spin: -1 }, smash: { t: 0.28, spin: 0.4 } };
// pace: of every rally at this level. grow: how much a long rally speeds up. speed m/s, time: spread of the CPU's swing timing, aim: how well it goes for the corners, react s, slip: how often it loses the ball
const LEVELS = [{ name: 'Easy', pace: 0.74, grow: 0.3, speed: 1.05, time: 0.125, aim: 0.4, react: 0.3, smash: 0.08, slip: 0.05, chop: 0.2 }, { name: 'Medium', pace: 0.88, grow: 0.65, speed: 1.4, time: 0.066, aim: 0.7, react: 0.2, smash: 0.75, slip: 0.05, chop: 0.28 }, { name: 'Hard', pace: 1.02, grow: 1, speed: 1.75, time: 0.033, aim: 0.88, react: 0.16, smash: 1, slip: 0.05, chop: 0.24 }, { name: 'Expert', pace: 1.1, grow: 1.3, speed: 1.9, time: 0.027, aim: 0.96, react: 0.14, smash: 1, slip: 0.045, chop: 0.24 }];
const SPEED = 1.75, ACC = 13, YMIN = HL + 0.2, YMAX = HL + 1.5, YHOME = HL + 0.5;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
class Player {
  constructor(team) { this.team = team; this.i = 0; this.s = team ? 1 : -1; this.x = 0; this.y = this.s * YHOME; this.vx = this.vy = 0; this.hit = null; this.cool = 0; this.swing = 0; this.side = 1; this.kind = 'drive'; this.gx = 0; this.gy = YHOME; this.plan = null; }
  place(x, y) { this.x = x; this.y = y; this.vx = this.vy = 0; }
}
class Match {
  // o: { humans: [team, ...], level, levels, games: games to win, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; { const V = LEVELS[Math.max(this.levels[0], this.levels[1])]; this.pace = V.pace; this.grow = V.grow; } this.rnd = rng(o.seed || 1); this.pl = [new Player(0), new Player(1)]; this.ev = []; this.t = 0; this.pt = 0; this.phase = 'intro'; for (const P of this.pl) P.form = 0.75 + this.rnd() * 0.5; this.need = o.games || 1;
    this.ctl = o.humans.map((team, i) => ({ n: i + 1, team, cur: this.pl[team], in: typeof newIn === 'function' ? newIn() : { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false } })); this.score = [0, 0]; this.games = [0, 0]; this.hist = []; this.first = this.rnd() < 0.5 ? 0 : 1; this.winner = -1; this.rally = 0; this.stats = { longest: 0, smashes: [0, 0], perfect: [0, 0], pts: [0, 0] };
    this.ball = { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, g: GR, spin: 0, last: 0, n: 0, live: false, serve: 0, roll: 0 }; this.arr = { t: 9, x: 0, y: 0, z: 0, short: false }; this.why = '';
  }
  gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  human(P) { return this.ctl.find(c => c.cur === P); }
  // two serves each, one each from 10–10. first: who served first in this game
  get server() { const n = this.score[0] + this.score[1], d = this.score[0] >= 10 && this.score[1] >= 10; return (this.first + (d ? n : n >> 1)) % 2; }
  point() { const w = this.score, a = this.pressure(); return a; }
  // the team one point from the game (or match), or -1
  pressure() { for (const t of [0, 1]) if (this.score[t] >= 10 && this.score[t] > this.score[1 - t]) return t; return -1; }
  startPoint() { const P = this.pl[this.server], b = this.ball; b.live = false; b.n = 0; b.serve = 0; b.spin = 0; b.roll = 0; b.vx = b.vy = b.vz = 0; this.rally = 0; this.toss = null; for (const Q of this.pl) { Q.hit = null; Q.plan = null; Q.gx = 0; Q.gy = YHOME; } this.wait = 0.5 + this.rnd() * 0.5; this.hold(P); this.go('serve'); }
  hold(P) { const b = this.ball; b.x = P.x - P.s * -0.16 * 1; b.y = P.y - P.s * 0.34; b.z = 1.02; }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; if (this.phase === 'over') return; const b = this.ball;
    if (this.phase === 'intro') { if (this.pt > 1) this.startPoint(); this.move(); return; }
    for (const P of this.pl) { P.cool = Math.max(0, P.cool - STEP); P.swing = Math.max(0, P.swing - STEP); }
    this.move();
    if (this.phase === 'serve') { this.serve(); return; }
    this.fly(); if (this.phase === 'rally') { for (const P of this.pl) this.strike(P); return; }
    if (this.phase === 'point' && this.pt > 1.25) { if (this.gameWon()) return; this.startPoint(); }
    if (this.phase === 'game' && this.pt > 2.6) { this.score = [0, 0]; this.first = 1 - this.first; this.startPoint(); }
  }
  // ---------- running. People steer; once they have pressed, the feet go to the ball and the stick aims
  move() {
    const b = this.ball; for (const P of this.pl) {
      const c = this.human(P), V = LEVELS[this.levels[P.team]]; let wx = 0, wy = 0, top = SPEED;
      if (c) { const I = c.in; if (P.hit) { wx = clamp((P.hit.x - P.x) * 9, -1, 1) * 0.75; } else { wx = I.x; wy = -I.y; } if (this.phase === 'serve' && P.team === this.server) { wy = 0; if (this.toss) wx = 0; } }
      else { top = V.speed; this.think(P, V); const dx = P.gx - P.x, dy = P.gy * P.s - P.y; wx = clamp(dx * 7, -1, 1); wy = clamp(dy * 6, -1, 1); }
      wx *= top; wy *= top * 0.95; const a = ACC * STEP; P.vx += clamp(wx - P.vx, -a, a); P.vy += clamp(wy - P.vy, -a, a); P.x = clamp(P.x + P.vx * STEP, -1.7, 1.7); const y = clamp(P.y * P.s + P.vy * P.s * STEP, YMIN, YMAX); if (y === YMIN || y === YMAX) P.vy = 0; P.y = y * P.s;
    }
  }
  // ---------- where and when the ball gets to player P: {t, x, y, z}. short: it would bounce twice first, so P has to lunge
  arrive(P, o = this.arr) {
    const b = this.ball, s = P.s, py = P.y - s * 0.3; o.t = 9; o.short = false; if (!b.live || b.last === P.team || b.n > 1) return o; let t0 = 0, x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
    if (b.n === 0) { const h = z - TOP - BR, d = vz * vz + 2 * b.g * h; if (d < 0) return o; t0 = (vz + Math.sqrt(d)) / b.g; x += vx * t0; y += vy * t0; if (y * s < 0 || Math.abs(y) > HL || Math.abs(x) > HW) { o.out = true; } else o.out = false; const k = this.kick(b.spin); vz = (b.g * t0 - vz) * UP * k[1]; vx *= k[0]; vy *= k[0]; z = TOP + BR; }
    if (vy * s <= 0.05) return o; let t = (py - y) / vy; const g = b.g, t2 = (vz + Math.sqrt(Math.max(0, vz * vz + 2 * g * Math.max(0, z - TOP - BR)))) / g; if (Math.abs(y + vy * t2) < HL && t > t2 * 0.8) { t = t2 * 0.62; o.short = true; } o.t = t0 + t; o.x = x + vx * t; o.y = y + vy * t; o.z = z + vz * t - g * t * t / 2; return o;
  }
  // topspin kicks on, backspin sits up: [pace kept, height kept]
  kick(spin) { return spin > 0 ? [0.92 + spin * 0.12, 1 - spin * 0.04] : [0.92 + spin * 0.2, 1 + spin * -0.02]; }
  // ---------- the swing. alt: a chop. It is booked for the moment the ball arrives
  press(P, alt) {
    if (P.hit || P.cool > 0) return; const a = this.arrive(P); if (this.ball.last === P.team || !this.ball.live) { P.cool = 0.25; return; }
    if (a.t > WHIFF + 0.25) return; if (a.t > WHIFF) { P.cool = 0.32; P.swing = 0.3; P.kind = alt ? 'chop' : 'drive'; this.emit('air', { P }); return; }
    // a person's screen and keys are always late by about the same: their steady offset (own) is learnt and taken off
    let e = a.t - LEAD; if (this.human(P)) { const o = P.own || 0; P.own = clamp(o + (clamp(e, -0.12, 0.12) - o) * 0.12, -OWN, OWN); e -= o; }
    P.hit = { t: Math.max(0.02, a.t), e, x: a.x, alt }; P.side = a.x >= P.x - 0.06 ? 1 : -1; P.kind = alt ? 'chop' : a.z > HIGH ? 'smash' : 'drive'; P.swing = P.hit.t + 0.26; this.emit('swing', { P });
  }
  strike(P) {
    const H = P.hit, b = this.ball; const c = this.human(P); if (c && (c.in.ap || c.in.bp)) this.press(P, c.in.bp && !c.in.ap); if (!H) return; if (!b.live || b.last === P.team) { P.hit = null; return; } H.t -= STEP; if (H.t > 0 || b.n < 1) { if (H.t < -0.3) P.hit = null; return; }
    P.hit = null; const d = Math.hypot(b.x - P.x, Math.max(0, Math.abs(b.y - P.y) - 0.62)); if (d > REACH) { P.cool = 0.3; this.emit('air', { P }); return; } const A = c ? { x: c.in.x, y: -c.in.y * -P.s } : P.plan || { x: 0, y: 0 }, w = this.window(b.vy), tim = Math.exp(-((H.e / (H.e > 0 ? EARLY : LATE) / w) ** 2)), far = clamp((d - 0.3) / (REACH - 0.3), 0, 1); this.send(P, H.alt, A, tim, far, H.e);
  }
  // a fast ball leaves less room for a mistimed swing
  window(v) { return clamp(1.45 - Math.abs(v) * 0.14, 0.15, 1.05); }
  // hit the ball: q is how clean. A clean ball goes low and fast where it was aimed, a poor one floats, sprays or finds the net
  send(P, alt, A, tim, far, e) {
    const b = this.ball, high = b.z > HIGH, kind = alt ? 'chop' : high ? 'smash' : 'drive', K = KIND[kind], hard = kind === 'drive' && b.spin < 0 ? 0.24 * -b.spin : kind === 'chop' && b.spin > 0 ? 0.06 : 0, q = clamp(tim * (1 - far * 0.55) - hard * (1 - tim * 0.6), 0, 1), s = -P.s, m = 1 - q;
    // aim: neutral goes to the middle, the stick to the sides. A drop is a chop aimed short
    let tx = A.x * (kind === 'smash' ? 0.6 : 0.63) + this.gauss() * ((kind === 'smash' ? 0.075 : 0.055) + m * m * 0.3) + clamp(e, -0.12, 0.2) * m * -0.9 * P.s, ty = (kind === 'chop' ? 0.88 + A.y * 0.42 : 0.98 + A.y * 0.2) + Math.abs(this.gauss()) * m * m * 0.34 + this.gauss() * (0.03 + m * m * 0.2);
    const T = (K.t * (1 - 0.2 * clamp(q * 3 - 2, 0, 1)) + m * (kind === 'smash' ? 0.12 : 0.36) + (kind === 'chop' && A.y < -0.4 ? 0.04 : 0)) / this.pace / (1 + Math.min(1.3, Math.max(0, this.rally - 3) * 0.066) * this.grow), dip = this.rnd() < clamp((0.42 - q) * 0.9, 0, 0.5) * (kind === 'chop' ? 0.4 : 1); P.swing = 0.26; P.cool = 0.12; this.rally++; this.stats.longest = Math.max(this.stats.longest, this.rally); if (q > 0.88 && e != null) this.stats.perfect[P.team]++; if (kind === 'smash') this.stats.smashes[P.team]++;
    this.launch(P, tx, s * ty, T, K.spin * (0.45 + q * 0.55), dip, 0.03 + m * 0.05); P.kind = kind; this.emit('hit', { P, kind, q, v: Math.hypot(b.vx, b.vy), x: b.x, y: b.y, z: b.z });
  }
  // the velocity that lands on (tx, ty) after T seconds, slowed down until it clears the net. dip: it does not
  launch(P, tx, ty, T, spin, dip, over) {
    const b = this.ball, g = GR * (1 + spin * 0.16); for (let i = 0; i < 30; i++) { const vy = (ty - b.y) / T, vz = (TOP + BR - b.z + g * T * T / 2) / T, tn = -b.y / vy; b.vx = (tx - b.x) / T; b.vy = vy; b.vz = vz; if (tn <= 0 || b.z + vz * tn - g * tn * tn / 2 > NET + BR + over) break; T += 0.025; } if (dip) { const tn = Math.abs(b.y / b.vy); b.vz = (NET - 0.06 - b.z + g * tn * tn / 2) / tn; } b.g = g; b.spin = spin; b.last = P.team; b.n = 0; b.live = true; b.serve = 0; for (const Q of this.pl) Q.plan = null;
  }
  // ---------- the ball
  fly() {
    const b = this.ball; if (b.roll) { b.roll -= STEP; b.x += b.vx * STEP; b.y += b.vy * STEP; b.vx *= 0.985; b.vy *= 0.985; return; } const y0 = b.y; b.vz -= b.g * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP; b.z += b.vz * STEP;
    if (y0 * b.y <= 0 && y0 !== b.y && Math.abs(b.x) < HW + 0.15 && b.z < NET + BR * 0.6 && b.z > TOP) { if (b.z > NET - 0.012 && b.vz < 0.6) { b.vz = 0.75; b.vy *= 0.55; b.vx *= 0.6; this.emit('cord', { x: b.x }); } else { b.y = -Math.sign(b.vy) * 0.03; b.vy *= -0.12; b.vx *= 0.3; b.net = true; this.emit('net', { x: b.x, z: b.z }); } }
    if (b.vz < 0 && b.z < TOP + BR && b.z > TOP - 0.06 && Math.abs(b.x) < HW + BR && Math.abs(b.y) < HL + BR) { const v = -b.vz, side = b.y < 0 ? 0 : 1; b.z = TOP + BR; const k = this.kick(b.spin); b.vz = v * UP * k[1]; b.vx *= k[0]; b.vy *= k[0]; if (v < 0.35) b.vz = 0; this.emit('bounce', { x: b.x, y: b.y, v, spin: b.spin, side }); this.landed(side); return; }
    if (b.z < BR && b.vz < 0) { b.vz *= -0.7; b.vx *= 0.7; b.vy *= 0.7; b.z = BR; if (b.vz > 0.3) this.emit('floor', { x: b.x, y: b.y }); if (this.phase === 'rally') this.lost(b.n === 1 ? 1 - b.last : b.last, b.n === 1 ? 'miss' : b.net ? 'net' : 'out'); }
  }
  landed(side) {
    const b = this.ball; if (this.phase !== 'rally') return; if (b.serve === 1) { b.serve = 2; this.kickServe(); return; } if (side === b.last) { this.lost(b.last, b.net ? 'net' : 'own'); return; } b.n++; if (b.n > 1) this.lost(1 - b.last, 'miss');
  }
  // team t loses the rally
  lost(t, why) {
    if (this.phase !== 'rally') return; const w = 1 - t; this.score[w]++; this.stats.pts[w]++; this.why = why; this.ball.live = false; this.ball.net = false; for (const P of this.pl) P.hit = null; this.lastW = w; this.emit('point', { t: w, why, n: this.rally }); this.go('point');
  }
  gameWon() { for (const t of [0, 1]) if (this.score[t] >= 11 && this.score[t] - this.score[1 - t] >= 2) { this.games[t]++; this.hist.push(this.score.slice()); if (this.games[t] >= this.need) { this.winner = t; this.go('over'); this.emit('over', { t }); } else { this.go('game'); this.emit('game', { t }); } return true; } return false; }
  // ---------- the serve: press to toss, press again as it comes down. It bounces once on each side
  serve() {
    const P = this.pl[this.server], b = this.ball, c = this.human(P); if (!this.toss) { this.hold(P); let go = false, alt = false; if (c) { if (this.pt > 0.15 && (c.in.ap || c.in.bp)) { go = true; alt = c.in.bp && !c.in.ap; c.in.ap = c.in.bp = false; } } else if (this.pt > this.wait) { go = true; alt = this.rnd() < 0.35; } if (go) { this.toss = { t: 0, alt, at: c ? 0 : 0.8 + this.gauss() * LEVELS[this.levels[P.team]].time * 0.45, ax: (this.rnd() * 2 - 1) * LEVELS[this.levels[P.team]].aim }; b.vz = 2.45; this.emit('toss'); } return; }
    const Q = this.toss; Q.t += STEP; b.vz -= GR * STEP; b.z += b.vz * STEP; const best = 0.8, hit = c ? Q.t > 0.35 && (c.in.ap || c.in.bp) : Q.t >= Q.at; if (hit) { const e = Q.t - best, q = Math.exp(-((e / 0.17) ** 2)); if (c && c.in.bp && !c.in.ap) Q.alt = true; this.serveHit(P, q, c ? c.in.x : Q.ax, c ? c.in.y * P.s : this.rnd() - 0.5, Q.alt); } else if (b.z < 0.85) { this.toss = null; this.emit('again'); this.pt = 0; }
  }
  serveHit(P, q, ax, ay, alt) {
    const b = this.ball, s = -P.s; b.live = true; b.last = P.team; b.n = 0; b.net = false; b.serve = 1; b.g = GR; b.spin = alt ? -0.8 * q : 0.7 * q; const T = 0.2 / this.pace, ty = P.s * 0.95; b.vx = (P.x * 0.5 - b.x) / T; b.vy = (ty - b.y) / T; b.vz = (TOP + BR - b.z + b.g * T * T / 2) / T; this.sv = { x: clamp(ax * 0.6 + this.gauss() * (0.05 + (1 - q) * 0.1), -0.72, 0.72), y: s * clamp(0.9 + ay * 0.3 + this.gauss() * 0.04, 0.35, 1.3), t: ((alt ? 0.74 : 0.6) + (1 - q) * 0.3) / this.pace }; this.toss = null; P.swing = 0.26; P.kind = alt ? 'chop' : 'drive'; P.side = 1; this.rally = 1; this.go('rally'); for (const R of this.pl) R.plan = null; this.emit('hit', { P, kind: 'serve', q, v: 5, x: b.x, y: b.y, z: b.z });
  }
  kickServe() { const b = this.ball, V = this.sv, sp = b.spin, P = this.pl[b.last]; this.launch(P, V.x, V.y, V.t, sp, false, 0.03); }
  // ---------- the CPU: run to where the ball will be, then swing with a shaky sense of time
  think(P, V) {
    const b = this.ball; if (this.phase !== 'rally' || b.last === P.team || !b.live || b.serve === 1) { P.gx = clamp(this.pl[1 - P.team].x * -0.12, -0.3, 0.3); P.gy = YHOME; return; }
    if (!P.plan) { const r = this.rnd, O = this.pl[1 - P.team]; P.plan = { t: 0, lead: Math.max(0.015, LEAD + (r() < V.slip ? 0.2 + r() * 0.14 : this.gauss() * V.time * P.form)), ex: this.gauss() * 0.08 * (1.4 - V.aim), x: 0, y: 0, alt: false, go: false }; const away = O.x > 0.12 ? -1 : O.x < -0.12 ? 1 : r() < 0.5 ? -1 : 1; P.plan.x = clamp((r() < V.aim ? away : -away * r()) * (0.35 + 0.65 * V.aim * r()) * 1.05, -1, 1); P.plan.y = (r() - 0.35) * V.aim; P.plan.alt = b.spin < -0.2 ? r() < 0.45 : r() < V.chop; if (P.plan.alt && r() < V.aim * 0.35) P.plan.y = -1; P.plan.sm = r() < V.smash; }
    const p = P.plan; p.t += STEP; if (p.t < V.react) return; const a = this.arrive(P); if (a.t > 8) return; const off = a.x > P.x ? 0.24 : -0.24; if (Math.abs(a.x + p.ex - P.x) > 0.3) P.gx = a.x + p.ex - off; else P.gx = P.x; P.gy = a.short ? YMIN : a.z > HIGH ? YHOME + 0.1 : YHOME;
    if (a.z > HIGH) p.alt = !p.sm;   // a high ball is smashed, or chopped back by somebody who does not dare
     if (!P.hit && !p.go && !a.out && a.t <= p.lead) { p.go = true; this.press(P, p.alt); if (P.hit) P.hit.e = a.t - LEAD; }
  }
}
