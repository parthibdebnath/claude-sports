// sim.js: ball physics, hole preparation, scoring and the CPU golfer
// Units are metres and seconds. x runs right, y runs down the page (screen style)

const STEP = 1 / 240;            // fixed physics step
const R = 0.17;                  // ball radius
const CUP = 0.32;                // cup radius
const VMAX = 10;                 // ball speed at full power (m/s)
const F0 = 0.9, K = 0.5;         // grass: constant deceleration (m/s^2) and drag (1/s)
const SAND_F0 = 4.5, SAND_K = 1.5;
const REST = 0.78;               // wall bounce
const VCAP = 3.0;                // a ball crossing the cup centre slower than this drops in (the limit falls toward the rim)
const PULL = 7;                  // pull toward the cup centre at the rim (m/s^2), curves slow near misses in
const STILL = 30;                // steps at rest before a shot is over
const MAXT = 30 * 240;           // a shot that is still moving after 30 s is stopped
const OVER = 6;                  // strokes over par at which the ball is picked up
const HOLE_COUNT = 9;

// ---------- zones: polygons for sand (1), water (2) and slopes (3)
function mkZone(kind, P, ax = 0, ay = 0) {
  const pts = new Float64Array(P.length * 2); let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  P.forEach((p, i) => { pts[2 * i] = p[0]; pts[2 * i + 1] = p[1]; minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
  return { kind, pts, n: P.length, minx, miny, maxx, maxy, ax, ay };
}
function inZone(z, x, y) {
  if (x < z.minx || x > z.maxx || y < z.miny || y > z.maxy) return false;
  let c = false; const p = z.pts;
  for (let i = 0, j = z.n - 1; i < z.n; j = i++) {
    const xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ---------- a hole ready for simulation: wall segments, zones and moving rectangles in flat typed arrays
function prepareHole(def, id) {
  const sg = [], gcd = (a, b) => b ? gcd(b, a % b) : a;
  const edges = P => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; sg.push([a[0], a[1], b[0], b[1], R]); } };
  edges(def.poly); for (const b of def.blocks || []) edges(b);
  for (const p of def.posts || []) sg.push([p[0], p[1], p[0], p[1], R + p[2]]);
  const ns = sg.length, seg = new Float64Array(ns * 5), bb = new Float64Array(ns * 4);
  sg.forEach((s, i) => {
    seg.set(s, i * 5); const r = s[4];
    bb[i * 4] = Math.min(s[0], s[2]) - r; bb[i * 4 + 1] = Math.min(s[1], s[3]) - r; bb[i * 4 + 2] = Math.max(s[0], s[2]) + r; bb[i * 4 + 3] = Math.max(s[1], s[3]) + r;
  });
  const terrain = [], water = [];
  for (const p of def.sand || []) terrain.push(mkZone(1, p));
  for (const s of def.slopes || []) terrain.push(mkZone(3, s.p, s.a[0], s.a[1]));
  for (const p of def.water || []) water.push(mkZone(2, p));
  // movers become rectangles (4 corners in local space) moved by pose()
  const rects = [];
  for (const m of def.movers || []) {
    if (m.k === 'spin') {
      for (let i = 0; i < m.arms; i++) rects.push({ slide: false, x0: m.c[0], y0: m.c[1], dx: 0, dy: 0, a0: (m.a0 || 0) + i * Math.PI / m.arms, w: TAU / m.per, per: m.per, ph: 0, lx: [-m.len / 2, m.len / 2, m.len / 2, -m.len / 2], ly: [-m.th / 2, -m.th / 2, m.th / 2, m.th / 2] });
    } else rects.push({ slide: true, x0: m.a[0], y0: m.a[1], dx: m.b[0] - m.a[0], dy: m.b[1] - m.a[1], a0: 0, w: 0, per: m.per, ph: m.ph || 0, lx: [-m.w / 2, m.w / 2, m.w / 2, -m.w / 2], ly: [-m.h / 2, -m.h / 2, m.h / 2, m.h / 2] });
  }
  // every mover repeats after `cycle` steps, so a CPU plan made for tick T is also right at T + cycle
  let cycle = 1; for (const r of rects) { const n = Math.round(r.per * 240); cycle = cycle / gcd(cycle, n) * n; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of def.poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return {
    id, def, name: def.name, par: def.par, tee: def.tee, cup: def.cup, cx: def.cup[0], cy: def.cup[1], bounds: [x0, y0, x1, y1],
    seg, bb, ns, terrain, water, rects, nr: rects.length, cycle, field: null,
    outer: mkZone(0, def.poly), blocks: (def.blocks || []).map(b => mkZone(0, b)), posts: def.posts || [], sandZ: terrain.filter(z => z.kind === 1),
  };
}
// corners and motion of every moving rectangle at a tick: 13 numbers each (4 corners, then vx, vy, spin rate, centre x, centre y)
function pose(h, tick, out) {
  const t = tick * STEP;
  for (let r = 0; r < h.nr; r++) {
    const m = h.rects[r], o = r * 13;
    let cx, cy, vx = 0, vy = 0, th = 0, w = 0;
    if (m.slide) {
      const q = TAU * (t / m.per + m.ph), s = 0.5 - 0.5 * Math.cos(q), ds = 0.5 * Math.sin(q) * TAU / m.per;
      cx = m.x0 + m.dx * s; cy = m.y0 + m.dy * s; vx = m.dx * ds; vy = m.dy * ds;
    } else { cx = m.x0; cy = m.y0; w = m.w; th = m.a0 + w * t; }
    const c = Math.cos(th), sn = Math.sin(th);
    for (let i = 0; i < 4; i++) { out[o + 2 * i] = cx + m.lx[i] * c - m.ly[i] * sn; out[o + 2 * i + 1] = cy + m.lx[i] * sn + m.ly[i] * c; }
    out[o + 8] = vx; out[o + 9] = vy; out[o + 10] = w; out[o + 11] = cx; out[o + 12] = cy;
  }
}
// is a point on the playable surface (inside the outline, outside blocks and posts)?
function onCourse(h, x, y) {
  if (!inZone(h.outer, x, y)) return false;
  for (const b of h.blocks) if (inZone(b, x, y)) return false;
  for (const p of h.posts) if (Math.hypot(x - p[0], y - p[1]) < p[2]) return false;
  return true;
}
function inWater(h, x, y) { for (let i = 0; i < h.water.length; i++) if (inZone(h.water[i], x, y)) return true; return false; }
function sandAt(h, x, y) { for (let i = 0; i < h.sandZ.length; i++) if (inZone(h.sandZ[i], x, y)) return true; return false; }

// ---------- the ball. One class is used for the real ball and for the CPU's trial shots
// state: 0 in play, 1 in the cup, 2 in the water. live: a shot is under way
class Ball {
  constructor(h) { this.h = h; this.mv = new Float64Array(Math.max(1, h.nr) * 13); this.reset(h.tee[0], h.tee[1], 0); }
  reset(x, y, tick) { this.x = this.px = x; this.y = this.py = y; this.vx = this.vy = 0; this.state = 0; this.live = false; this.still = 0; this.t = 0; this.tick = tick; this.hitV = 0; this.sandy = false; }
  // push the ball out of a wall segment (a point when a = b, a post when rad is larger) and bounce it. mvx..my describe a moving wall
  hit(ax, ay, bx, by, rad, mvx, mvy, w, mx, my) {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? ((this.x - ax) * ex + (this.y - ay) * ey) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + ex * t, qy = ay + ey * t;
    let dx = this.x - qx, dy = this.y - qy; const d2 = dx * dx + dy * dy;
    if (d2 >= rad * rad) return;
    const d = Math.sqrt(d2);
    if (d < 1e-6) {
      // the centre is on the wall: choose the side the ball came from
      const l = Math.sqrt(l2) || 1; dx = -ey / l; dy = ex / l;
      if (dx * (this.px - qx) + dy * (this.py - qy) < 0) { dx = -dx; dy = -dy; }
    } else { dx /= d; dy /= d; }
    this.x = qx + dx * rad; this.y = qy + dy * rad;
    const wvx = mvx - w * (qy - my), wvy = mvy + w * (qx - mx);
    const vn = (this.vx - wvx) * dx + (this.vy - wvy) * dy;
    if (vn < 0) {
      const e = vn < -0.5 ? 1 + REST : 1;
      this.vx -= e * vn * dx; this.vy -= e * vn * dy;
      if (-vn > this.hitV) this.hitV = -vn;
    }
  }
  step() {
    const h = this.h, tz = h.terrain;
    this.tick++; this.t++; this.px = this.x; this.py = this.y;
    let f0 = F0, k = K, ax = 0, ay = 0;
    for (let i = 0; i < tz.length; i++) {
      const z = tz[i];
      if (inZone(z, this.x, this.y)) { if (z.kind === 1) { f0 = SAND_F0; k = SAND_K; } else { ax += z.ax; ay += z.ay; } }
    }
    this.sandy = f0 === SAND_F0;
    let sp = Math.hypot(this.vx, this.vy);
    if (sp > 0) { const ns = Math.max(0, sp - (f0 + k * sp) * STEP), r = ns / sp; this.vx *= r; this.vy *= r; }
    this.vx += ax * STEP; this.vy += ay * STEP;
    sp = Math.hypot(this.vx, this.vy);
    // a slow ball on a slope gentler than friction stops dead, and any shot is cut off after 30 s
    if ((sp < 0.05 && Math.hypot(ax, ay) < f0 * 0.95) || this.t > MAXT) { this.vx = this.vy = 0; sp = 0; }
    this.x += this.vx * STEP; this.y += this.vy * STEP;
    if (h.nr) pose(h, this.tick, this.mv);
    const sg = h.seg, bb = h.bb, m = this.mv;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < h.ns; i++) {
        const o = i * 4; if (this.x < bb[o] || this.x > bb[o + 2] || this.y < bb[o + 1] || this.y > bb[o + 3]) continue;
        const q = i * 5; this.hit(sg[q], sg[q + 1], sg[q + 2], sg[q + 3], sg[q + 4], 0, 0, 0, 0, 0);
      }
      for (let r = 0; r < h.nr; r++) {
        const o = r * 13;
        for (let e = 0; e < 4; e++) { const e2 = (e + 1) & 3; this.hit(m[o + 2 * e], m[o + 2 * e + 1], m[o + 2 * e2], m[o + 2 * e2 + 1], R, m[o + 8], m[o + 9], m[o + 10], m[o + 11], m[o + 12]); }
      }
    }
    // the cup: slow enough drops in, otherwise the rim bends the path a little
    const dx = h.cx - this.x, dy = h.cy - this.y, d2 = dx * dx + dy * dy;
    if (d2 < CUP * CUP) {
      const d = Math.sqrt(d2), s = Math.hypot(this.vx, this.vy);
      if (s < VCAP * (1 - 0.6 * d / CUP)) { this.x = h.cx; this.y = h.cy; this.vx = this.vy = 0; this.state = 1; this.live = false; return; }
      if (d > 1e-6) { const g = PULL * (1 - d / CUP) * STEP; this.vx += dx / d * g; this.vy += dy / d * g; }
    }
    for (let i = 0; i < h.water.length; i++) if (inZone(h.water[i], this.x, this.y)) { this.vx = this.vy = 0; this.state = 2; this.live = false; return; }
    if (this.vx === 0 && this.vy === 0) this.still++; else this.still = 0;
    if (this.still >= STILL) this.live = false;
  }
}
// the one place a stroke is applied. A shot is a plain {angle, power}: angle in radians (0 = +x, y down), power 0..1
function applyShot(b, s) {
  const v = clamp(s.power, 0.03, 1) * VMAX;
  b.vx = Math.cos(s.angle) * v; b.vy = Math.sin(s.angle) * v;
  b.live = true; b.state = 0; b.still = 0; b.t = 0; b.hitV = 0;
}
// how far a ball rolls on plain grass at a launch speed (used by the aim preview)
const stopDist = v => v / K - F0 / (K * K) * Math.log(1 + K * v / F0);

// ---------- aim preview: a straight ray that bounces once off the outline. Ignores slopes, sand and movers
function rayWall(h, ox, oy, dx, dy, maxT, nrm) {
  let best = maxT; const sg = h.seg;
  for (let i = 0; i < h.ns; i++) {
    const q = i * 5; if (sg[q + 4] > R + 1e-6) continue; // posts are skipped
    const ax = sg[q], ay = sg[q + 1], ex = sg[q + 2] - ax, ey = sg[q + 3] - ay, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - ox) * ey - (ay - oy) * ex) / den, u = ((ax - ox) * dy - (ay - oy) * dx) / den;
    if (t < 1e-4 || u < 0 || u > 1) continue;
    const l = Math.hypot(ex, ey); let nx = -ey / l, ny = ex / l; if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
    const tt = Math.max(0, t - R / Math.max(0.15, -(nx * dx + ny * dy)));
    if (tt < best) { best = tt; nrm[0] = nx; nrm[1] = ny; }
  }
  return best;
}
const _nrm = [0, 0];
// fills out with 2 or 3 points [x, y, ...] and returns how many
function previewPath(h, x, y, ang, power, out) {
  const D = stopDist(clamp(power, 0.03, 1) * VMAX); let dx = Math.cos(ang), dy = Math.sin(ang);
  const t = rayWall(h, x, y, dx, dy, D, _nrm), hx = x + dx * t, hy = y + dy * t;
  out[0] = x; out[1] = y; out[2] = hx; out[3] = hy;
  if (t >= D) return 2;
  const dot = dx * _nrm[0] + dy * _nrm[1]; dx -= 2 * dot * _nrm[0]; dy -= 2 * dot * _nrm[1];
  const t2 = rayWall(h, hx, hy, dx, dy, (D - t) * 0.7, _nrm);
  out[4] = hx + dx * t2; out[5] = hy + dy * t2;
  return 3;
}

// ---------- path-distance field: how far each point of the course is from the cup by the way a ball can travel (water blocks, sand costs more)
const CELL = 0.2;
function fieldOf(h) {
  if (h.field) return h.field;
  const [x0, y0, x1, y1] = h.bounds, nx = Math.ceil((x1 - x0) / CELL) + 1, ny = Math.ceil((y1 - y0) / CELL) + 1;
  const cost = new Float32Array(nx * ny), d = new Float32Array(nx * ny).fill(1e9);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * CELL, y = y0 + j * CELL;
    cost[j * nx + i] = !onCourse(h, x, y) || inWater(h, x, y) ? 0 : sandAt(h, x, y) ? 1.8 : 1;
    const dc = Math.hypot(x - h.cx, y - h.cy); if (dc < CUP && cost[j * nx + i]) d[j * nx + i] = dc;
  }
  // spread out from the cup, cell by cell: a queue of the cells that got nearer (the sweeps over the whole grid this replaced froze the game for a second)
  const N = nx * ny, Q = new Int32Array(N + 1), inQ = new Uint8Array(N); let qh = 0, qt = 0;
  for (let p = 0; p < N; p++) if (d[p] < 1e9) { Q[qt++] = p; inQ[p] = 1; }
  while (qh !== qt) {
    const p = Q[qh]; if (++qh > N) qh = 0; inQ[p] = 0; const i = p % nx, j = (p - i) / nx, dp = d[p];
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
      const ii = i + di, jj = j + dj; if (!di && !dj || ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const q = jj * nx + ii, c = cost[q]; if (!c || di && dj && (!cost[j * nx + ii] || !cost[jj * nx + i])) continue; // no cutting a wall corner
      const v = Math.fround(dp + (di && dj ? 1.4142 : 1) * CELL * c); if (v < d[q]) { d[q] = v; if (!inQ[q]) { inQ[q] = 1; Q[qt] = q; if (++qt > N) qt = 0; } }
    }
  }
  return h.field = { x0, y0, nx, ny, d };
}
function fieldAt(h, x, y) {
  const F = h.field, gx = (x - F.x0) / CELL, gy = (y - F.y0) / CELL, i = Math.floor(gx), j = Math.floor(gy);
  let best = 1e9;
  for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
    const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= F.nx || jj >= F.ny) continue;
    const v = F.d[jj * F.nx + ii]; if (v < best) best = v;
  }
  return best;
}
// directions worth trying: straight at the cup, then toward points 2, 4 and 7 m along the best route (goes round corners)
function routeAngles(h, x, y) {
  const out = [Math.atan2(h.cy - y, h.cx - x)], marks = [2, 4, 7];
  let px = x, py = y, walked = 0, mi = 0;
  for (let n = 0; n < 60 && mi < marks.length; n++) {
    let best = fieldAt(h, px, py), bx = px, by = py;
    for (let k = 0; k < 16; k++) {
      const a = k * TAU / 16, qx = px + Math.cos(a) * 0.4, qy = py + Math.sin(a) * 0.4;
      if (!onCourse(h, qx, qy)) continue;
      const v = fieldAt(h, qx, qy); if (v < best) { best = v; bx = qx; by = qy; }
    }
    if (bx === px && by === py) break;
    walked += Math.hypot(bx - px, by - py); px = bx; py = by;
    if (walked >= marks[mi]) { out.push(Math.atan2(py - y, px - x)); mi++; }
  }
  return out;
}

// ---------- scoring
const strokeLimit = par => par + OVER;
function cardTotal(card) { let t = 0; for (const v of card) if (v != null) t += v; return t; }
function cardPar(card) { let t = 0; card.forEach((v, i) => { if (v != null) t += HOLES[i].par; }); return t; }
const relText = n => n === 0 ? 'E' : n > 0 ? '+' + n : '-' + (-n);
function holeResult(par, strokes, picked) {
  if (picked) return 'Picked up';
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  return d <= -3 ? 'Albatross!' : d === -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : '+' + d;
}

// ---------- the CPU golfer
// aim: standard deviation of the angle error (radians). pow: relative error of the power
const CPU_LEVELS = [
  { name: 'Easy', aim: 0.075, pow: 0.18 },
  { name: 'Medium', aim: 0.04, pow: 0.12 },
  { name: 'Hard', aim: 0.02, pow: 0.06 },
  { name: 'Expert', aim: 0.006, pow: 0.02 },
];
const POWERS = [0.1, 0.17, 0.25, 0.35, 0.47, 0.6, 0.78, 1.0];
const ROB = [[0.006, 0], [-0.006, 0], [0, 0.04], [0, -0.04]];
// Finds a shot by trying many on the real physics: a coarse grid of angles and powers, a finer grid round the best six, then a check
// that the shots which sink still sink when nudged. All levels plan alike, the level only decides how badly the plan is carried out
// A trial starts at `tick`, so a hole with moving parts is planned for the moment the shot will be struck
class Planner {
  constructor(h, x, y, tick) {
    this.h = h; this.x = x; this.y = y; this.tick = tick; this.b = new Ball(h); this.s = { angle: 0, power: 0 };
    fieldOf(h);
    const angs = routeAngles(h, x, y); for (let i = 0; i < 36; i++) angs.push(i * TAU / 36 - Math.PI);
    this.q = []; for (const a of angs) for (const p of POWERS) this.q.push(a, p);
    this.qi = 0; this.res = []; this.stage = 0; this.done = false; this.out = null; this.fin = null; this.tg = null;
  }
  // lower is better: -100 is in the cup, otherwise the path distance left (a water ball counts as going nowhere, plus a penalty)
  sim(a, p) {
    const b = this.b, h = this.h;
    b.reset(this.x, this.y, this.tick); this.s.angle = a; this.s.power = p; applyShot(b, this.s);
    while (b.live) b.step();
    if (b.state === 1) return -100;
    if (b.state === 2) return fieldAt(h, this.x, this.y) + 4;
    return fieldAt(h, b.x, b.y) + (sandAt(h, b.x, b.y) ? 1 : 0);
  }
  // works for about ms milliseconds, returns true when the plan is ready in this.out
  run(ms) {
    const end = performance.now() + ms;
    while (!this.done) {
      if (this.qi >= this.q.length) this.advance();
      else {
        const a = this.q[this.qi], p = this.q[this.qi + 1], sc = this.sim(a, p);
        if (this.stage === 2) { if (sc === -100) this.fin[this.tg[this.qi >> 1]].rob++; }
        else this.res.push({ a, p, sc, rob: 0 });
        this.qi += 2;
      }
      if (performance.now() > end) break;
    }
    return this.done;
  }
  advance() {
    const byScore = (u, v) => u.sc - v.sc;
    if (this.stage === 0) {
      this.res.sort(byScore); const top = this.res.slice(0, 6);
      this.res = []; this.q = []; this.qi = 0; this.stage = 1;
      for (const c of top) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) this.q.push(c.a + i * 0.0436, clamp(c.p * (1 + j * 0.04), 0.03, 1));
    } else if (this.stage === 1) {
      this.res.sort(byScore); this.fin = this.res.slice(0, 5);
      this.q = []; this.tg = []; this.qi = 0; this.stage = 2;
      this.fin.forEach((c, k) => { if (c.sc === -100) for (const [da, dp] of ROB) { this.q.push(c.a + da, clamp(c.p * (1 + dp), 0.03, 1)); this.tg.push(k); } });
    } else {
      let best = this.fin[0];
      for (const c of this.fin) if (c.sc === -100 && (best.sc !== -100 || c.rob > best.rob)) best = c;
      this.out = { angle: best.a, power: best.p }; this.done = true;
    }
  }
}
// the whole plan at once (tests, and the CPU in fast-forward). Plans are cached: the same lie at the same moment of the movers' cycle gives the same plan
const planCache = new Map();
function planNow(h, x, y, tick) {
  const key = h.id + ':' + Math.round(x * 1000) + ':' + Math.round(y * 1000) + ':' + (tick % h.cycle);
  let p = planCache.get(key);
  if (!p) { const pl = new Planner(h, x, y, tick); pl.run(Infinity); p = pl.out; planCache.set(key, p); }
  return p;
}
// carry out a plan with the level's errors
function cpuShot(level, plan) {
  const L = CPU_LEVELS[level];
  return { angle: plan.angle + clamp(gauss(), -2.5, 2.5) * L.aim, power: clamp(plan.power * (1 + clamp(gauss(), -2.5, 2.5) * L.pow), 0.03, 1) };
}
