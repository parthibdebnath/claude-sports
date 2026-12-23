// sim.js: buggies and a giant ball on a walled pitch. Metres: x along the pitch (team 0 attacks +x), y down the screen, z up. No DOM
const STEP = 1 / 120, HX = 28, HY = 17, CR = 7, GW = 6.2, GH = 6.4, GD = 5, BR = 1.75, G = 15;
const CAR = { hl: 2.0, hw: 1.15, h: 1.5, v: 15, boost: 24, acc: 19, jump: 7.2 };
const PADS = [[-20, -12], [-20, 12], [20, -12], [20, 12], [0, -14], [0, 14], [-10, 0], [10, 0]], FULL = 4;   // the first four fill the tank, the rest a third
const GOAL_T = 3.2, READY = 2.6;
// see: seconds between looks, err: metres off the aim point, lead: how well it reads the ball, use: how freely it boosts, top: its best speed,
// read: sees where the ball will really go, bounces and all
const LEVELS = [{ name: 'Easy', see: 0.42, err: 2.2, lead: 0.35, use: 0.12, jump: 0.15, top: 0.72 }, { name: 'Medium', see: 0.24, err: 1.1, lead: 0.75, use: 0.5, jump: 0.5, top: 0.87 }, { name: 'Hard', see: 0.12, err: 0.4, lead: 1, use: 0.95, jump: 0.9, top: 1 }, { name: 'Expert', see: 0.1, err: 0.25, lead: 1, use: 0.85, jump: 0.9, top: 1, read: 1 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false }), wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
// how far a circle of radius r at (x, y) is into the wall: N.d over 0, N.x, N.y the way back in. The goal mouths are open below the bar
const N = { d: 0, x: 0, y: 0 }, MT = { x: 0, y: 0 };
function walls(x, y, r, z) {
  const ax = Math.abs(x), ay = Math.abs(y), sx = x > 0 ? 1 : -1, sy = y > 0 ? 1 : -1; N.d = 0;
  if (ax > HX - r && ay < GW && z < GH) { // in the mouth: side nets and the back net
    if (ax > HX && ay > GW - r) { N.d = ay - (GW - r); N.x = 0; N.y = -sy; } if (ax > HX + GD - r && ax - (HX + GD - r) > N.d) { N.d = ax - (HX + GD - r); N.x = -sx; N.y = 0; } if (ax < HX) { const dx = HX - ax, dy = GW - ay, m = Math.hypot(dx, dy); if (m < r) { N.d = r - m; N.x = -sx * dx / m; N.y = -sy * dy / m; } } return N;
  }
  const cx = ax - (HX - CR), cy = ay - (HY - CR); if (cx > 0 && cy > 0) { const m = Math.hypot(cx, cy); if (m > CR - r) { N.d = m - (CR - r); N.x = -sx * cx / m; N.y = -sy * cy / m; } return N; }
  if (ax - (HX - r) > ay - (HY - r)) { if (ax > HX - r) { N.d = ax - (HX - r); N.x = -sx; N.y = 0; } } else if (ay > HY - r) { N.d = ay - (HY - r); N.x = 0; N.y = -sy; } return N;
}
class Car {
  constructor(i, team, n) { this.i = i; this.team = team; this.n = n; this.in = blank(); this.human = false; this.brain = null; this.vx = this.vy = this.vz = 0; this.place(0, 0, 0); }
  place(x, y, a) { this.x = this.ox = x; this.y = this.oy = y; this.a = this.oa = a; this.vx = this.vy = this.vz = this.z = this.oz = 0; this.w = 0; this.fuel = 0.4; this.on = false; this.flip = 0; this.steer = 0; this.dazed = 0; this.hitT = 0; this.skid = 0; this.v = 0; }
}
class Match {
  // o: { humans: [team, ...], level, levels: [team 0, team 1], size: cars a side, secs, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.rnd = rng(o.seed || 1); this.ev = []; this.size = o.size || 2; this.secs = o.secs || 120; this.clock = this.secs; this.cars = []; for (let t = 0; t < 2; t++) for (let n = 0; n < this.size; n++) this.cars.push(new Car(this.cars.length, t, n));
    const used = [0, 0]; this.ctl = (o.humans || []).map((team, i) => { const cur = this.cars[team * this.size + used[team]++ % this.size]; cur.human = true; return { n: i + 1, team, cur, in: typeof newIn === 'function' ? newIn() : blank() }; });
    this.ball = { x: 0, y: 0, z: BR, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: BR, last: null, prev: null, hot: 0, at: 0, pop: 0, shot: -1 }; this.pads = PADS.map(([x, y], i) => ({ x, y, big: i < FULL, t: 0 })); this.score = [0, 0]; this.stats = { shots: [0, 0], saves: [0, 0], touch: [0, 0] }; this.goals = this.cars.map(() => 0); this.t = 0; this.ot = false; this.winner = -1; this.scorer = null; this.goalT = 0; this.kick();
  }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  kick() {
    const B = this.ball; Object.assign(B, { x: 0, y: 0, z: BR, vx: 0, vy: 0, vz: 0, ox: 0, oy: 0, oz: BR, last: null, prev: null, hot: 0 }); const flip = this.rnd() < 0.5 ? 1 : -1, P = this.size === 1 ? [[-16, 0]] : this.size === 2 ? [[-15, -5 * flip], [-22, 3 * flip]] : [[-15, -6 * flip], [-15, 6 * flip], [-23, 0]];
    for (const c of this.cars) { const s = c.team ? -1 : 1, p = P[(c.n + (this.size > 1 && this.score[0] + this.score[1] & 1 ? 1 : 0)) % P.length], x = p[0] * s, y = p[1] * s; c.place(x, y, Math.atan2(-y, -x)); c.brain = null; } for (const p of this.pads) p.t = 0; this.n = 4; this.go('ready'); this.emit('kick');
  }
  input(c) { const k = this.ctl.find(k => k.cur === c); return k && k.in; }
  tick() {
    this.t += STEP; this.pt += STEP; const B = this.ball; B.ox = B.x; B.oy = B.y; B.oz = B.z; for (const c of this.cars) { c.ox = c.x; c.oy = c.y; c.oz = c.z; c.oa = c.a; } if (this.phase === 'over') return;
    if (this.phase === 'ready') { const n = Math.ceil((READY - this.pt) / 0.75); if (n !== this.n && n > 0 && n < 4) { this.n = n; this.emit('count', { n }); } if (this.pt >= READY) { this.go('play'); this.emit('go'); } return; }
    for (const c of this.cars) this.drive(c); for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) this.ram(this.cars[i], this.cars[j]); this.roll(B); for (const c of this.cars) this.touch(c, B); for (const p of this.pads) if (p.t > 0) p.t -= STEP;
    if (this.phase === 'goal') { if (this.pt > GOAL_T) { if (this.ot || this.clock <= 0) this.end(); else this.kick(); } return; } if (this.phase === 'horn') { if (this.pt > 1.8) { if (this.score[0] !== this.score[1]) this.end(); else { this.ot = true; this.t0 = this.t; this.kick(); this.emit('ot'); } } return; }
    if (!this.ot) { const a = this.clock; this.clock = Math.max(0, a - STEP); if (Math.ceil(a) !== Math.ceil(this.clock) && this.clock <= 10 && this.clock > 0) this.emit('tick'); if (this.clock <= 0 && (B.z < BR + 0.1 || this.clock0 && this.t - this.clock0 > 4)) { this.go('horn'); this.emit('horn'); return; } if (this.clock <= 0 && !this.clock0) this.clock0 = this.t; } else if (this.t - this.t0 > 120) { this.score[B.x > 0 ? 0 : 1]++; this.end(); return; }
    if (Math.abs(B.x) > HX + BR * 0.6 && Math.abs(B.y) < GW) this.goal(B.x > 0 ? 0 : 1);
  }
  end() { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.go('over'); this.emit('over'); }
  goal(t) { const B = this.ball, by = B.last && B.last.team === t ? B.last : B.prev && B.prev.team === t ? B.prev : null; this.score[t]++; this.goalT = t; this.scorer = by; if (by) this.goals[by.i]++; this.emit('goal', { t, by, own: !by, v: Math.hypot(B.vx, B.vy), x: B.x, y: B.y, z: B.z }); this.go('goal'); for (const c of this.cars) { const dx = c.x - B.x, dy = c.y - B.y, m = Math.hypot(dx, dy) || 1; if (m < 13) { const p = (13 - m) * 1.3; c.vx += dx / m * p; c.vy += dy / m * p; c.vz = p * 0.55; c.z = Math.max(c.z, 0.02); c.w = (c.i & 1 ? 5 : -5); } } B.vx *= 0.2; B.vy *= 0.2; }
  drive(c) {
    let I = this.input(c) || (this.phase === 'play' ? this.think(c) : c.in); if (this.phase !== 'play') { I = c.in; I.x = I.y = 0; I.a = I.bp = false; } const air = c.z > 0.01, mag = Math.min(1, Math.hypot(I.x, I.y)), hx = Math.cos(c.a), hy = Math.sin(c.a); let f = c.vx * hx + c.vy * hy, s = -c.vx * hy + c.vy * hx; c.hitT = Math.max(0, c.hitT - STEP); if (c.dazed > 0) c.dazed -= STEP; c.flip = Math.max(0, c.flip - STEP * 1.9);
    // the stick points where to go. Sharp turns are quick at low speed and slide at high speed
    let want = 0; if (mag > 0.15 && c.dazed <= 0) { const d = wrap(Math.atan2(I.y, I.x) - c.a), sp = Math.abs(f), max = air ? 2.4 : 5.2 - 1.9 * clamp(sp / CAR.boost, 0, 1); want = clamp(d * 9, -max, max); if (!air && sp < 3) want *= 0.45 + 0.55 * sp / 3; c.thr = Math.abs(d) > 2 && f > 5 ? -0.6 : mag * (1 - 0.35 * clamp(Math.abs(d) - 0.5, 0, 1)); } else c.thr = 0;
    c.w += (want - c.w) * STEP * (air ? 5 : c.dazed > 0 ? 1.5 : 14); c.a = wrap(c.a + c.w * STEP); c.steer += (clamp(want / 4, -1, 1) - c.steer) * STEP * 14;
    const on = I.a && c.fuel > 0 && c.dazed <= 0; if (on) { if (!c.on) this.emit('boost', { c }); c.fuel = Math.max(0, c.fuel - STEP * 0.42); } c.on = on; const top = CAR.v * (c.lim || 1);
    if (!air || on) { const t = on ? CAR.boost : top; if (on) { if (f < t) f += 26 * STEP; } else if (c.thr) { if (c.thr < 0) f -= 30 * STEP; else if (f < t * c.thr) f = Math.min(t * c.thr, f + CAR.acc * STEP); } }
    if (!air) { if (!on && (f > top || !c.thr)) f -= f * STEP * (f > top ? 1.1 : 1.7); s *= 1 - STEP * (c.dazed > 0 ? 1.5 : on ? 5 : 7.5); } c.skid = air ? 0 : Math.abs(s); c.vx = f * hx - s * hy; c.vy = f * hy + s * hx; c.v = f;
    if (I.bp && !air && c.dazed <= 0) { c.vz = CAR.jump; c.z = 0.02; c.flip = 1; const m = mag > 0.15 ? 3.4 : 0; c.vx += I.x * m; c.vy += I.y * m; this.emit('jump', { c }); }
    if (c.z > 0 || c.vz > 0) { c.vz -= G * STEP; c.z += c.vz * STEP; if (c.z <= 0) { c.z = 0; if (c.vz < -4) this.emit('land', { c }); c.vz = 0; } } c.x += c.vx * STEP; c.y += c.vy * STEP; const w = walls(c.x, c.y, 1.55, c.z); if (w.d > 0) { c.x += w.x * w.d; c.y += w.y * w.d; const v = c.vx * w.x + c.vy * w.y; if (v < 0) { c.vx -= w.x * v * 1.35; c.vy -= w.y * v * 1.35; if (v < -6) this.emit('wall', { c, v: -v }); } }
    for (const p of this.pads) if (p.t <= 0 && c.fuel < 0.98 && c.z < 1 && Math.hypot(p.x - c.x, p.y - c.y) < 2) { p.t = p.big ? 9 : 5; c.fuel = Math.min(1, c.fuel + (p.big ? 1 : 0.34)); this.emit('pad', { c, p }); }
  }
  // two cars: round bumpers, and a fast hit from behind or the side spins the other one
  ram(a, b) { const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy), R = 3.1; if (m > R || m < 1e-6 || Math.abs(a.z - b.z) > CAR.h) return; const nx = dx / m, ny = dy / m, o = (R - m) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny, r = va - vb; if (r <= 0) return; a.vx -= nx * r * 0.8; a.vy -= ny * r * 0.8; b.vx += nx * r * 0.8; b.vy += ny * r * 0.8; if (r > 14 && a.team !== b.team) { const q = va > -vb ? b : a, p = q === b ? a : b; q.dazed = 0.7; q.w = (nx * p.vy - ny * p.vx > 0 ? 1 : -1) * 9; q.vz = 3.5; q.z = 0.02; this.emit('ram', { a: p, b: q, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); } else if (r > 4) this.emit('bump', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: r }); }
  roll(B) {
    B.vz -= G * STEP; B.x += B.vx * STEP; B.y += B.vy * STEP; B.z += B.vz * STEP; if (B.z < BR) { B.z = BR; if (B.vz < -2.2) { this.emit('bounce', { v: -B.vz }); B.vz *= -0.66; } else B.vz = 0; } const d = 1 - STEP * (B.z < BR + 0.05 ? 0.25 : 0.12); B.vx *= d; B.vy *= d; const m = Math.hypot(B.vx, B.vy); if (m > 38) { B.vx *= 38 / m; B.vy *= 38 / m; } B.hot = Math.max(0, B.hot - STEP);
    // the bar: a ball at its height comes back off it
    if (Math.abs(B.x) > HX - BR && Math.abs(B.y) < GW && B.z + BR > GH && B.z - BR < GH + 0.3) { const s = B.x > 0 ? 1 : -1, dx = Math.max(0, HX - Math.abs(B.x)), dz = B.z - GH; if (Math.abs(B.x) < HX + 0.5 && Math.hypot(dx, dz) < BR) { if (B.vx * s > 0) { this.emit('post', { x: B.x, y: B.y, z: GH }); B.vx *= dz > 0 ? -0.6 : 0.8; } B.vz += (dz > 0 ? 3 : -3); if (dz > 0) B.x = s * Math.min(Math.abs(B.x), HX - BR * 0.5); else B.z = Math.min(B.z, GH - BR); } else if (Math.abs(B.x) >= HX + 0.5) { B.z = Math.min(B.z, GH - BR * 0.9); B.vz = Math.min(0, B.vz); } }
    const w = walls(B.x, B.y, BR, B.z - BR * 0.3); if (w.d > 0) { B.x += w.x * w.d; B.y += w.y * w.d; const v = B.vx * w.x + B.vy * w.y; if (v < 0) { const e = Math.abs(B.x) > HX ? 1.15 : 1.72; B.vx -= w.x * v * e; B.vy -= w.y * v * e; if (v < -4) this.emit('board', { v: -v, x: B.x - w.x * BR, y: B.y - w.y * BR, z: B.z }); } }
  }
  // a car against the ball: the nearest point of its box pushes along the line to the middle of the ball
  touch(c, B) {
    const hx = Math.cos(c.a), hy = Math.sin(c.a), dx = B.x - c.x, dy = B.y - c.y, u = clamp(dx * hx + dy * hy, -CAR.hl, CAR.hl), v = clamp(-dx * hy + dy * hx, -CAR.hw, CAR.hw), zz = clamp(B.z, c.z + 0.3, c.z + CAR.h), px = c.x + hx * u - hy * v, py = c.y + hy * u + hx * v; let nx = B.x - px, ny = B.y - py, nz = (B.z - zz) * 0.75; const m = Math.hypot(nx, ny, nz); if (m > BR) return; if (m < 1e-4) { nx = hx; ny = hy; nz = 0; } else { nx /= m; ny /= m; nz /= m; } const o = BR - m; B.x += nx * o; B.y += ny * o; B.z = Math.max(BR, B.z + nz * o);
    const wx = c.vx - hy * v * 0 - c.w * (py - c.y), wy = c.vy + c.w * (px - c.x); let r = (wx - B.vx) * nx + (wy - B.vy) * ny + (c.vz - B.vz) * nz; if (r <= 0) return; r = Math.min(r, 32); const jump = c.flip > 0.25 && c.z > 0.05, k = r * (1.42 + (jump ? 0.3 : 0)); // the push leans towards the way the car drives, so that a shot goes where it was aimed
    const sp = Math.hypot(c.vx, c.vy) || 1, l = 0.8 * clamp(sp / 10, 0, 1), flat = Math.hypot(nx, ny); let qx = nx + c.vx / sp * l, qy = ny + c.vy / sp * l; const qm = Math.hypot(qx, qy) || 1; qx *= flat / qm; qy *= flat / qm; const bt = B.vx * -qy + B.vy * qx; B.vx += qx * k + qy * bt * 0.45; B.vy += qy * k - qx * bt * 0.45; B.vz += nz * k + Math.min(7, r * (jump ? 0.42 : 0.16)); c.vx -= nx * r * 0.22; c.vy -= ny * r * 0.22;
    B.vz = Math.min(B.vz, 11.5);
    // squeezed between two rivals, the ball pops up and out to a side
    if (B.at && B.last && B.last.team !== c.team && this.t - B.at < 0.3 && this.t > B.pop) { B.pop = this.t + 0.8; const q = B.y > 6 ? -1 : B.y < -6 ? 1 : this.rnd() < 0.5 ? 1 : -1; B.vy += q * (7 + this.rnd() * 5); B.vx += (this.rnd() - 0.5) * 12; B.vz = Math.max(B.vz, 5 + this.rnd() * 3); this.emit('pop'); }
    if (c.hitT <= 0 || r > 6) { const sv = Math.hypot(B.vx, B.vy); if (B.last !== c) { B.prev = B.last; B.last = c; } B.at = this.t; this.stats.touch[c.team]++; const s = c.team ? -1 : 1; if (r > 3) { const shot = this.aimed(B, s), was = B.shot; if (shot && B.shot !== c.team) { if (Math.abs(B.x) + Math.abs(B.y) > 3) this.stats.shots[c.team]++; } else if (was === 1 - c.team && !this.aimed(B, -s)) { this.stats.saves[c.team]++; this.emit('save', { c }); } B.shot = shot ? c.team : -1; this.emit('hit', { c, v: r, x: px, y: py, z: zz, jump }); if (sv > 22) B.hot = 1; } } c.hitT = 0.15;
  }
  // is the ball on its way into the goal at s * HX?
  aimed(B, s) { if (B.vx * s < 5) return false; const t = (s * HX - B.x) / B.vx; return t > 0 && t < 2.6 && Math.abs(B.y + B.vy * t) < GW; }
  // where the ball will be over the next 2.4 s, every tenth: places, and the end (own: -1 or 1) whose goal it rolls into. Worked out once a tick at most
  path() {
    if (this.pathT === this.t) return this.pathP; const B = this.ball, P = this.pathP = this.pathP || { n: 24, x: new Float64Array(24), y: new Float64Array(24), z: new Float64Array(24), own: 0, ownY: 0 }, h = 0.05; this.pathT = this.t; P.own = 0; let x = B.x, y = B.y, z = B.z, vx = B.vx, vy = B.vy, vz = B.vz;
    for (let i = 0; i < P.n * 2; i++) { vz -= G * h; x += vx * h; y += vy * h; z += vz * h; if (z < BR) { z = BR; vz = vz < -2.2 ? vz * -0.66 : 0; } const d = 1 - h * 0.2; vx *= d; vy *= d; if (Math.abs(x) > HX && Math.abs(y) < GW && z < GH && !P.own) { P.own = x > 0 ? 1 : -1; P.ownY = y; } const w = walls(x, y, BR, z); if (w.d > 0) { x += w.x * w.d; y += w.y * w.d; const v = vx * w.x + vy * w.y; if (v < 0) { vx -= w.x * v * 1.72; vy -= w.y * v * 1.72; } } if (i & 1) { P.x[i >> 1] = x; P.y[i >> 1] = y; P.z[i >> 1] = z; } }
    return P;
  }
  // the first place on that path the car can be at in time, low enough to hit
  meet(c, P, s) { const v = Math.max(11, Math.hypot(c.vx, c.vy)) * 0.62 + (c.fuel > 0.15 ? CAR.boost : CAR.v) * 0.38; for (let i = 0; i < P.n; i++) { if (P.z[i] > 3.4) continue; const dx = P.x[i] - s * 1.6 - c.x, dy = P.y[i] - c.y, d = Math.max(0, Math.hypot(dx, dy) - 1.6), turn = Math.abs(wrap(Math.atan2(dy, dx) - c.a)); if (d / v + turn * 0.22 <= (i + 1) * 0.1) return MT.x = P.x[i], MT.y = P.y[i], MT; } return null; }
  norm() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  // ---------- the CPU. The car best placed goes for the ball, the others cover the goal and fetch boost
  think(c) {
    const Z0 = this.levels[c.team], L = typeof Z0 === 'object' ? Z0 : LEVELS[Z0], I = c.in, B = this.ball, s = c.team ? -1 : 1, b = c.brain || (c.brain = { t: this.rnd() * L.see, x: 0, y: 0, e: 0, ey: 0, j: false, use: false, role: 0, st: 0, rev: 0 }); I.ap = I.bp = I.br = I.ar = false; c.lim = c.human ? 1 : L.top; b.t -= STEP;
    if (b.t <= 0) {
      b.t = L.see * (0.7 + this.rnd() * 0.6); if (this.rnd() < 0.35) { b.e = this.norm() * L.err; b.ey = this.norm() * L.err; b.use = this.rnd() < L.use; b.j = this.rnd() < L.jump; }
      const cost = q => { const d = Math.hypot(B.x - q.x, B.y - q.y); return d + ((B.x - q.x) * s < 0 ? 9 : 0) - (q === c && !b.role ? 2.5 : 0); }, mine = cost(c); let r = 0; for (const q of this.cars) if (q !== c && q.team === c.team) { if (q.human ? cost(q) < mine - 1 : cost(q) < mine) r++; } b.role = r;
      // where the ball will be when the car gets there
      const sp = Math.max(9, Math.hypot(c.vx, c.vy)); let t = Math.hypot(B.x - c.x, B.y - c.y) / (sp + 3); t = Math.min(t, 1.6) * L.lead; let bx = clamp(B.x + B.vx * t * 0.85, -HX + BR, HX - BR), by = B.y + B.vy * t * 0.85; if (Math.abs(by) > HY - BR) by = Math.sign(by) * (2 * (HY - BR) - Math.abs(by)); by = clamp(by, -HY + BR, HY - BR); let save = false;
      if (L.read) { const P = this.path(), q = this.meet(c, P, s); if (q) { bx = q.x; by = q.y; } if (P.own === -s && (r || (B.x - c.x) * s < 0)) { save = true; b.x = -s * (HX - 1.6); b.y = clamp(P.ownY, -GW + 1, GW - 1); b.use = true; } }
      if (save) { /* already on its way to the line */ } else
      if (!r) { const gx = s * (HX + 2), gy = clamp(b.ey * 1.2, -GW, GW) * 0.8; let ax = gx - bx, ay = gy - by, m = Math.hypot(ax, ay) || 1; ax /= m; ay /= m; if ((B.x - c.x) * s < -0.5) { // on the wrong side: round the ball, on the side away from the middle of the goal
          const side = c.y > by ? 1 : -1; b.x = bx - s * 6; b.y = clamp(by + side * 5, -HY + 2, HY - 2); if (Math.abs(b.y - by) < 3.4) b.y = by - side * 5; } else { const dx = bx - c.x, dy = by - c.y, d = Math.hypot(dx, dy), off = d > 4 ? Math.min(d * 0.45, 7) : 0.6; b.x = bx - ax * (off + 0.4) + b.e * 0.35; b.y = by - ay * (off + 0.4) + b.e * 0.35; if (d < 6) { b.x = bx - ax * 0.4; b.y = by - ay * 1.5 + b.e * 0.55; } } }
      else { const p = c.fuel < 0.35 && Math.abs(B.x + s * HX) > 22 ? this.pads.reduce((a, q) => q.t <= 0 && q.x * s < 6 && (!a || Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y)) ? q : a, null) : null; if (p) { b.x = p.x; b.y = p.y; } else if (r === 1) { const k = this.size > 2 ? 0.5 : 0.42; b.x = lerp(-s * (HX - 1), bx, k); b.y = lerp(0, by, k); } else { b.x = -s * (HX - 3); b.y = by * 0.3; } }
    }
    let dx = b.x - c.x, dy = b.y - c.y; const d = Math.hypot(dx, dy) || 1, hold = b.role && d < 2.5 ? 0 : b.role ? clamp(d / 7, 0.3, 1) : 1; // stuck against a wall: back towards the middle
    if (hold && Math.hypot(c.vx, c.vy) < 1.6) b.st += STEP; else b.st = Math.max(0, b.st - STEP * 2); if (b.st > 0.7) { b.rev = 0.6; b.st = 0; } if (b.rev > 0) { b.rev -= STEP; dx = -c.x; dy = -c.y; } const m = Math.hypot(dx, dy) || 1; I.x = dx / m * hold; I.y = dy / m * hold; const face = Math.abs(wrap(Math.atan2(dy, dx) - c.a));
    I.a = b.use && face < 0.35 && c.fuel > 0.05 && !(b.role && d < 9) && (d > 7 || !b.role && Math.hypot(B.x - c.x, B.y - c.y) < 8 && (B.x - c.x) * s > 0); const bd = Math.hypot(B.x - c.x, B.y - c.y); if (b.j && !b.role && c.z <= 0 && face < 0.5 && (B.x - c.x) * s > 0.5 && bd < 5.2 && (B.z > 2.6 && B.z < 5.4 || bd < 4.4 && c.v > 11)) { I.bp = true; b.j = false; } return I;
  }
}
