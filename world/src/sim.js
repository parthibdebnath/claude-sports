// world/src/sim.js: everything that moves: the walker, planned routes, guests, balls to kick, the dog and the gulls. No drawing
const WALK = 6.4, RUN = 10.4, BODY = 0.36;

// ---------- routes over the metre grid: a flood from the goal, then straight lines where nothing is in the way
const QU = new Int32Array(GW * GH), FROM = new Int32Array(GW * GH), N8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1];
const cellIx = (x, y) => clamp(Math.floor(y - Y0), 0, GH - 1) * GW + clamp(Math.floor(x - X0), 0, GW - 1);
function openNear(x, y, lim = 12) {   // the nearest open metre
  const c = cellIx(x, y), cx = c % GW, cy = c / GW | 0; if (OPEN[c]) return c; let b = -1, bd = 1e9;
  for (let j = -lim; j <= lim; j++) for (let i = -lim; i <= lim; i++) { const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= GW || Y >= GH || !OPEN[Y * GW + X]) continue; const d = i * i + j * j; if (d < bd) { bd = d; b = Y * GW + X; } } return b;
}
function seeLine(x0, y0, x1, y1) { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / 0.4); for (let i = 1; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (!OPEN[cellIx(x, y)]) return false; } return true; }
function route(x0, y0, x1, y1) {   // [[x, y]...] to walk, or null
  const a = openNear(x0, y0), b = openNear(x1, y1); if (a < 0 || b < 0) return null;
  FROM.fill(-1); FROM[b] = b; let h = 0, t = 0; QU[t++] = b;
  while (h < t && FROM[a] < 0) { const c = QU[h++], cx = c % GW, cy = c / GW | 0; for (let k = 0; k < 16; k += 2) { const X = cx + N8[k], Y = cy + N8[k + 1]; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue; const q = Y * GW + X; if (FROM[q] >= 0 || !OPEN[q]) continue; if (k > 6 && (!OPEN[cy * GW + X] || !OPEN[Y * GW + cx])) continue; FROM[q] = c; QU[t++] = q; } }
  if (FROM[a] < 0) return null; const P = []; for (let c = a; ; c = FROM[c]) { P.push([X0 + c % GW + 0.5, Y0 + (c / GW | 0) + 0.5]); if (c === b) break; }
  if (OPEN[cellIx(x1, y1)]) P.push([x1, y1]); const o = []; let i = 0, px = x0, py = y0;
  while (i < P.length) { let j = Math.min(P.length - 1, i + 60); while (j > i && !seeLine(px, py, P[j][0], P[j][1])) j -= Math.max(1, (j - i) >> 2); o.push(P[j]); px = P[j][0]; py = P[j][1]; i = j + 1; } return o;
}

// ---------- the street graph guests stroll along: a node every few metres, joined where streets meet. v: the node is a door
const NODES = [];
(() => {
  for (const s of PATHS) { let prev = -1, run = 99; const p = s.p; for (let i = 0; i < p.length; i += 2) { if (i) run += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (run < 5 && i < p.length - 2) continue; run = 0; const id = NODES.length; NODES.push({ x: p[i], y: p[i + 1], w: Math.max(0.4, s.w / 2 - 1.1), to: [], v: s.v && !i ? s.v : null, s }); if (prev >= 0) { NODES[id].to.push(prev); NODES[prev].to.push(id); } prev = id; } }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12, id = NODES.length; NODES.push({ x: PLAZA.x + Math.cos(a) * 8, y: PLAZA.y + Math.sin(a) * 8, w: 1.6, to: [], v: null, s: 0 }); if (i) { NODES[id].to.push(id - 1); NODES[id - 1].to.push(id); } if (i === 11) { NODES[id].to.push(id - 11); NODES[id - 11].to.push(id); } }
  for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) { const a = NODES[i], b = NODES[j]; if (a.s === b.s || a.v || b.v || a.to.includes(j)) continue; if (Math.hypot(a.x - b.x, a.y - b.y) < 5.2) { a.to.push(j); b.to.push(i); } }
})();

// ---------- the world's state. ev: things that happened this step, for sounds and effects: [kind, x, y, value]
const Sim = {
  t: 0, ev: [], p: { x: 110, y: 96, vx: 0, vy: 0, h: Math.PI / 2, z: 0, vz: 0, ph: 0, run: 0, wet: 0, step: 0 }, path: null, goal: null, auto: 0, guests: [], balls: [], dog: null, gulls: [], near: null, talk: null, found: new Set(), goals: 0, door: null, still: 0,
  init(seed = 7, crowd = 56) {
    let s = seed; const r = this.r = () => (s = s * 16807 % 2147483647) / 2147483647; this.guests = []; this.t = 0;
    for (let i = 0; i < crowd; i++) { let n = r() * NODES.length | 0; while (NODES[n].v) n = r() * NODES.length | 0; const N = NODES[n], o = (r() - 0.5) * 2, g = { x: N.x + o * N.w * 0.7, y: N.y + o * N.w * 0.7, n, from: n, o, sp: 1.2 + r() * 1.1, h: 0, ph: r() * 6, look: i % LOOKS, w: 0, in: 0, st: 0, tx: 0, ty: 0, say: -1, sq: 0, id: i }; this.aim(g); this.guests.push(g); }
    this.balls = BALLS_AT.map(([x, y, k]) => ({ x, y, k, hx: x, hy: y, z: 0, vx: 0, vy: 0, vz: 0, r: k === 3 ? 0.2 : k === 2 ? 0.34 : 0.22, a: 0, sea: 0 }));
    this.dog = { x: 104, y: 91, h: 0, ph: 0, st: 0, w: 2, tx: 104, ty: 91, pal: 0 };
    this.gulls = []; for (const [x, y, n] of [[46, 133.5, 4], [90, 142, 5], [132, 143, 4], [112, 157, 3], [214, 128, 3], [6, 118, 3]]) for (let i = 0; i < n; i++) { const X = x + (r() - 0.5) * 6, Y = y + (r() - 0.5) * 3.4; this.gulls.push({ x: X, y: Y, hx: X, hy: Y, z: 0, vx: 0, vy: 0, fly: 0, w: r() * 5, f: r() < 0.5 ? 1 : -1, ph: r() * 6 }); }
  },
  // puts the walker down: at a door (facing out) or at x, y
  place(x, y, h = Math.PI / 2) { const p = this.p; p.x = x; p.y = y; p.vx = p.vy = p.z = p.vz = 0; p.h = h; this.path = this.goal = null; this.near = null; this.still = 0; },
  atDoor(v) { this.place(v.gx, v.gy + v.out * 1.7, v.out * Math.PI / 2); },
  safe(x, y) { return typeof x === 'number' && typeof y === 'number' && x > X0 && y > Y0 && x < X1 && y < Y1 && !!OPEN[cellIx(x, y)]; },
  // walk to a point by itself; a place in the way of the click means its door
  walkTo(x, y, v) {
    if (v) { x = v.gx; y = v.gy + v.out * 1.1; } const q = route(this.p.x, this.p.y, x, y); this.path = q; this.goal = q ? { x: q[q.length - 1][0], y: q[q.length - 1][1], v } : null; this.auto = 0; return !!q;
  },
  aim(g) {   // a guest picks where to go next: on along the street, seldom back
    const N = NODES[g.n], o = N.to, r = this.r; let k = o[r() * o.length | 0]; if (o.length > 1 && k === g.from) k = o[(o.indexOf(k) + 1 + (r() * (o.length - 1) | 0)) % o.length];
    g.from = g.n; g.n = k; const M = NODES[k], dx = M.x - N.x, dy = M.y - N.y, l = Math.hypot(dx, dy) || 1, w = M.v ? 0 : g.o * M.w; g.tx = M.x - dy / l * w; g.ty = M.y + dx / l * w;
  },
  step(dt, inp) {
    this.t += dt; const p = this.p; let x = inp.x, y = inp.y, run = inp.run; const m0 = Math.hypot(x, y); if (m0 > 1) { x /= m0; y /= m0; }
    if (m0 > 0.05) { this.path = this.goal = null; }
    else if (this.path) {
      const q = this.path[0], dx = q[0] - p.x, dy = q[1] - p.y, l = Math.hypot(dx, dy), last = this.path.length === 1; this.auto += dt;
      if (l < (last ? 0.25 : 0.7)) { this.path.shift(); if (!this.path.length) { const v = this.goal && this.goal.v; this.path = null; this.ev.push(['there', p.x, p.y, v]); } }
      else { const k = last ? Math.min(1, l * 1.6) : 1; x = dx / l * k; y = dy / l * k; let far = l; for (let i = 1; i < this.path.length; i++) far += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]); run = far > 14; }
      if (this.auto > 0.6) { if (Math.hypot(p.x - (this.ax || 0), p.y - (this.ay || 0)) < 0.35) this.path = this.goal = null; this.ax = p.x; this.ay = p.y; this.auto = 0; }   // stuck behind something: give up
    }
    const sh = shore(p.x, p.y), wade = onPier(p.x, p.y) ? 0 : clamp((0.4 - sh) / 2, 0, 1), top = (run ? RUN : WALK) * (1 - wade * 0.55), e = 1 - Math.exp(-dt * (Math.hypot(x, y) > 0.05 ? 11 : 14));
    p.vx += (x * top - p.vx) * e; p.vy += (y * top - p.vy) * e; const sp = Math.hypot(p.vx, p.vy); p.wet = wade;
    if (sp > 0.3) {
      let d = Math.atan2(p.vy, p.vx) - p.h; d = Math.atan2(Math.sin(d), Math.cos(d)); p.h += d * Math.min(1, dt * 13);
      let nx = p.x + p.vx * dt, ny = p.y + p.vy * dt; if (!dry(nx, ny, 0.3)) { if (dry(nx, p.y, 0.3)) { ny = p.y; p.vy = 0; } else if (dry(p.x, ny, 0.3)) { nx = p.x; p.vx = 0; } else { nx = p.x; ny = p.y; p.vx = p.vy = 0; } }
      pushOut(nx, ny, BODY); pushOut(POS[0], POS[1], BODY); if (dry(POS[0], POS[1], 0)) { const mx = POS[0] - p.x, my = POS[1] - p.y; p.x = POS[0]; p.y = POS[1]; p.moved = Math.hypot(mx, my) / dt; }
      p.ph += Math.max(1.5, p.moved || sp) * dt * 1.55; p.step += (p.moved || sp) * dt; if (p.step > 2 && p.z <= 0) { p.step = 0; this.ev.push(['foot', p.x, p.y, sp > 8 ? 1 : 0]); }
      this.still = 0;
    } else { p.moved = 0; this.still += dt; }
    p.run += (clamp(sp / 6, 0, 1) - p.run) * Math.min(1, dt * 12);
    if (inp.hop && p.z <= 0) { p.vz = 4.4; p.z = 0.01; this.ev.push(['hop', p.x, p.y, 0]); this.still = 0; }
    if (p.z > 0) { p.vz -= 13 * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; this.ev.push(['land', p.x, p.y, wade]); } }
    this.people(dt); this.toys(dt); this.pets(dt); this.look();
    for (let i = 0; i < LOST.length; i++) if (!this.found.has(i) && Math.hypot(LOST[i][0] - p.x, LOST[i][1] - p.y) < 1) { this.found.add(i); this.ev.push(['found', LOST[i][0], LOST[i][1], i]); }
  },
  people(dt) {
    const p = this.p, r = this.r;
    for (const g of this.guests) {
      if (g.in > 0) { g.in -= dt; if (g.in <= 0) { pushOut(g.tx, g.ty, 0.3); g.x = POS[0]; g.y = POS[1]; this.aim(g); } continue; }   // inside, playing
      if (g.w > 0) { g.w -= dt; g.st += (0 - g.st) * Math.min(1, dt * 8); continue; }
      const dx = g.tx - g.x, dy = g.ty - g.y, l = Math.hypot(dx, dy);
      if (l < 0.6) { if (NODES[g.n].v) { if (NODES[g.n].v.id === 'hotel' || r() < 0.8) { g.in = 5 + r() * 14; g.tx = NODES[g.n].x; g.ty = NODES[g.n].y; continue; } } if (r() < 0.09) { g.w = 2 + r() * 5; g.h = r() * TAU; } this.aim(g); continue; }
      let vx = dx / l, vy = dy / l; const ex = g.x - p.x, ey = g.y - p.y, q = Math.hypot(ex, ey);
      if (q < 1.5) { const k = (1.5 - q) * 1.6, sd = ex * -vy + ey * vx >= 0 ? 1 : -1; vx += (ex / (q || 1)) * k * 0.6 - vy * sd * k * 0.7; vy += (ey / (q || 1)) * k * 0.6 + vx * sd * k * 0.7; }
      g.st += (1 - g.st) * Math.min(1, dt * 6); pushOut(g.x + vx * g.sp * g.st * dt, g.y + vy * g.sp * g.st * dt, 0.3); const mv = Math.hypot(POS[0] - g.x, POS[1] - g.y); g.sq = mv < g.sp * dt * 0.3 ? g.sq + dt : 0; g.x = POS[0]; g.y = POS[1]; g.h = Math.atan2(vy, vx); g.ph += mv; if (g.sq > 1) { g.sq = 0; g.tx = NODES[g.n].x; g.ty = NODES[g.n].y; g.o = 0; if (Math.hypot(g.tx - g.x, g.ty - g.y) > 9) this.aim(g); else g.n !== g.from && this.aim(g); }
    }
  },
  toys(dt) {
    const p = this.p, sp = Math.hypot(p.vx, p.vy);
    for (const b of this.balls) {
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
      if (d < BODY + b.r + 0.12 && b.z < 1.2 && p.z < 0.8 && sp > 0.5) { const k = 1.45 * sp + 1.5, ux = p.vx / sp * 0.7 + dx / (d || 1) * 0.3, uy = p.vy / sp * 0.7 + dy / (d || 1) * 0.3; b.vx = ux * k; b.vy = uy * k; b.vz = sp > 8 ? 3.6 : 1.5; this.ev.push(['kick', b.x, b.y, sp / RUN]); }
      const v = Math.hypot(b.vx, b.vy); if (v < 0.05 && b.z <= 0 && !b.sea) { b.vx = b.vy = 0; continue; }
      const ox = b.x, oy = b.y; let nx = b.x + b.vx * dt, ny = b.y + b.vy * dt; b.a += v * dt / b.r;
      if (b.z < 2.2 && pushOut(nx, ny, b.r)) { const ux = POS[0] - nx, uy = POS[1] - ny, l = Math.hypot(ux, uy); if (l > 1e-6) { const k = (b.vx * ux + b.vy * uy) / l / l; if (k < 0) { b.vx -= 1.6 * k * ux; b.vy -= 1.6 * k * uy; if (v > 2) this.ev.push(['bonk', nx, ny, v]); } } nx = POS[0]; ny = POS[1]; }
      b.x = nx; b.y = ny; b.vz -= 12 * dt; b.z += b.vz * dt; if (b.z < 0) { b.z = 0; b.vz = b.vz < -1.2 ? -b.vz * 0.55 : 0; }
      const f = Math.exp(-dt * (b.z > 0 ? 0.25 : b.y > 121 ? 2.2 : 1.1)); b.vx *= f; b.vy *= f;
      if (b.k === 0 && b.z < 1.5 && oy >= GOAL.y && ny < GOAL.y && Math.abs(nx - GOAL.x) < GOAL.w / 2 - 0.1) { this.goals++; this.ev.push(['goal', GOAL.x, GOAL.y, this.goals]); b.vx *= 0.15; b.vy *= 0.15; b.sea = 0.01; }
      if (shore(b.x, b.y) < -0.5 && !onPier(b.x, b.y)) { b.sea += dt; b.vx *= 0.96; b.vy *= 0.96; } else if (b.sea) b.sea += dt;
      if (b.sea > 3.2 || !(b.x > X0 && b.x < X1 && b.y > Y0 && b.y < Y1)) { b.x = b.hx; b.y = b.hy; b.z = 2.5; b.vx = b.vy = b.vz = 0; b.sea = 0; this.ev.push(['back', b.x, b.y, 0]); }   // lost at sea, or in the net: it comes home
    }
  },
  pets(dt) {
    const d = this.dog, p = this.p, q = Math.hypot(p.x - d.x, p.y - d.y); d.pal = Math.max(0, d.pal - dt);
    if (d.pal > 0) { if (q > 2.2) { d.tx = p.x - Math.cos(p.h) * 1.3; d.ty = p.y - Math.sin(p.h) * 1.3; d.w = 0; } else if (q < 1.8) d.w = 0.3; if (q > 40) { d.pal = 0; } }
    if (d.w > 0) { d.w -= dt; d.st += (0 - d.st) * Math.min(1, dt * 8); if (d.w <= 0 && !d.pal) { const a = this.r() * TAU, l = 5.5 + this.r() * 5; d.tx = PLAZA.x + Math.cos(a) * l; d.ty = PLAZA.y + Math.sin(a) * l; } }
    else { const dx = d.tx - d.x, dy = d.ty - d.y, l = Math.hypot(dx, dy); if (l < 0.5) d.w = d.pal ? 0.2 : 1 + this.r() * 5; else { const s = (d.pal ? clamp(q * 2.4, 3, 11) : 2.4) * dt; d.st += (1 - d.st) * Math.min(1, dt * 8); pushOut(d.x + dx / l * s, d.y + dy / l * s, 0.3); if (Math.hypot(POS[0] - d.x, POS[1] - d.y) < s * 0.3 && !d.pal) d.w = 1; d.x = POS[0]; d.y = POS[1]; d.h = Math.atan2(dy, dx); d.ph += s * 3.2; } }
    for (const g of this.gulls) {
      if (g.fly > 0) { g.fly -= dt; g.ph += dt * 16; if (g.fly > 5) { g.x += g.vx * dt; g.y += g.vy * dt; g.z += dt * 3.4; } else { const k = Math.min(1, dt * 1.4); g.x += (g.hx - g.x) * k; g.y += (g.hy - g.y) * k; g.z += (0 - g.z) * k; g.f = g.hx > g.x ? 1 : -1; if (g.fly <= 0) { g.z = 0; g.w = 1 + this.r() * 4; } } continue; }
      const q2 = Math.hypot(g.x - p.x, g.y - p.y); if (q2 < 3.6 && Math.hypot(p.vx, p.vy) > 1) { g.fly = 8 + this.r() * 3; const a = Math.atan2(g.y - p.y, g.x - p.x) + (this.r() - 0.5); g.vx = Math.cos(a) * 6; g.vy = Math.sin(a) * 4; g.f = g.vx > 0 ? 1 : -1; this.ev.push(['gull', g.x, g.y, 0]); continue; }
      g.w -= dt; if (g.w <= 0) { g.w = 1.5 + this.r() * 4; if (this.r() < 0.4) g.f = -g.f; g.peck = 0.5; } if (g.peck > 0) g.peck -= dt;
    }
  },
  // what the main button would do here: near = {k: 'door' | 'guest' | 'dog', v, d}
  look() {
    const p = this.p; let b = null, bd = 1e9;
    for (const v of PLACES) { const dx = p.x - v.gx, dy = (p.y - v.gy) * v.out; if (Math.abs(dx) < 1.9 && dy > -1 && dy < 2.5) { const d = Math.abs(dx) + Math.abs(dy) * 0.5; if (d < bd) { bd = d; b = { k: 'door', v }; } } }
    if (!b) { const D = this.dog; if (Math.hypot(D.x - p.x, D.y - p.y) < 1.6) b = { k: 'dog', v: D }; else { let gd = 1.9; for (const g of this.guests) { if (g.in > 0) continue; const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < gd) { gd = d; b = { k: 'guest', v: g }; } } } }
    const a = this.near; if (!(a && b && a.k === b.k && a.v === b.v)) this.near = b;
  },
};
const LOOKS = 12;   // how many different guests there are
