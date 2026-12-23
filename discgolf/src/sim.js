// sim.js: disc flight, hole preparation, scoring and the CPU thrower
// Units are metres and seconds. x runs right, y runs down the page (screen style), z is up

const STEP = 1 / 240;            // fixed physics step
const DR = 0.105;                // disc radius
const VMIN = 6, VMAX = 28;       // launch speed of a drive at power 0 and 1 (m/s): a full drive comes to rest about 103 m out
const PV0 = 3.5, PV1 = 14;       // launch speed of a putt at power 0 and 1
const PUTT_R = 12;               // closer than this to the basket, a throw is a putt: low, flat and nearly straight
const GRAV = 9.81;
const KD = 0.008;                // quadratic air drag on the horizontal speed (1/m)
const VC = 17, LMAX = 0.95;      // lift carries LMAX of the weight at or above VC, and falls off with the square of the speed below it
const PUTT_LIFT = 0.85;          // a putt floats on a fixed share of its weight
const KZ = 0.8;                  // damping of the vertical speed (1/s)
const CT = 5;                    // turn: sideways push at full speed (m/s^2), shrinks with the square of the speed
const CF = 6, VF = 20;           // fade: the opposite push, growing as the disc slows below VF
const PUTT_CURVE = 0.15;         // share of the curve a putt keeps
const WK = 0.3;                  // wind drift: m/s^2 per m/s of wind while airborne
const SKID_F = 0.5, SKID_R = 0.3;// share of the horizontal speed kept at touchdown, fairway and rough
const FR_F = 7, FR_R = 13;       // sliding deceleration on the ground (m/s^2)
const BUSH_H = 1.3, TREE_H = 12;
const CATCH_R = 0.42;            // the basket's reach from the pole (chains plus the disc's radius)
const CZ0 = 0.5, CZ1 = 1.35;     // the catch band: heights between the tray and the top of the chains
const CATCH_V = 15;              // faster than this a putt bounces off the chains
const CATCH_VD = 9;              // a drive must have slowed to this to stay in: a fast drive into the chains spits out
const MAXT = 20 * 240;           // a throw still moving after 20 s is stopped
const OVER = 5;                  // throws over par at which a player picks up
const HOLE_COUNT = 9;
// event bits a throw sets for sounds (Disc.ev)
const EV_TREE = 1, EV_LAND = 2, EV_CHAINS = 4, EV_CLANK = 8;

// seeded random numbers (mulberry32): the scattered forest is the same on every device
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- zones: polygons with a bounding box
function mkZone(P) {
  const pts = new Float64Array(P.length * 2); let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  P.forEach((p, i) => { pts[2 * i] = p[0]; pts[2 * i + 1] = p[1]; minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
  return { pts, n: P.length, minx, miny, maxx, maxy };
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
const anyZone = (zs, x, y) => { for (let i = 0; i < zs.length; i++) if (inZone(zs[i], x, y)) return true; return false; };
const inWater = (h, x, y) => anyZone(h.water, x, y) && !anyZone(h.land, x, y);
const onFair = (h, x, y) => anyZone(h.fair, x, y);
const isOut = (h, x, y) => x < 0 || y < 0 || x > h.w || y > h.hgt || anyZone(h.ob, x, y);

// ---------- a hole ready for simulation. Obstacles are one flat array, 5 numbers each: x, y, radius, height, soft (1 for a bush)
function prepareHole(def, id) {
  const h = {
    id, def, name: def.name, par: def.par, tee: def.tee, bx: def.basket[0], by: def.basket[1], w: def.size[0], hgt: def.size[1],
    wx: def.wind[0], wy: def.wind[1], fair: (def.fair || []).map(mkZone), water: (def.water || []).map(mkZone),
    land: (def.land || []).map(mkZone), ob: (def.ob || []).map(mkZone), ox: null, no: 0, nTrees: 0,
  };
  const ob = [];
  for (const t of def.trees || []) ob.push([t[0], t[1], t[2], t[3] || TREE_H, 0]);
  const r = rng(id * 7919 + 101), clear = (x, y, rad) => {
    if (Math.hypot(x - h.tee[0], y - h.tee[1]) < 6 + rad || Math.hypot(x - h.bx, y - h.by) < 3 + rad) return false;
    if (inWater(h, x, y) || anyZone(h.ob, x, y)) return false;
    for (const o of ob) if (Math.hypot(x - o[0], y - o[1]) < (rad + o[2]) * 0.8) return false;
    return true;
  };
  for (const f of def.forest || []) {
    const z = mkZone(f.p); let placed = 0;
    for (let k = 0; k < f.n * 12 && placed < f.n; k++) {
      const x = z.minx + r() * (z.maxx - z.minx), y = z.miny + r() * (z.maxy - z.miny), rad = f.r[0] + r() * (f.r[1] - f.r[0]);
      if (!inZone(z, x, y) || !clear(x, y, rad)) continue;
      ob.push([x, y, rad, TREE_H, 0]); placed++;
    }
  }
  h.nTrees = ob.length;
  for (const b of def.bush || []) ob.push([b[0], b[1], b[2], BUSH_H, 1]);
  h.no = ob.length; h.ox = new Float64Array(ob.length * 5); ob.forEach((o, i) => h.ox.set(o, i * 5));
  return h;
}

// ---------- the disc. One class is used for the real disc and for the CPU's and the guide's trial throws
// state: 0 in play, 1 in the basket, 2 in the water, 3 out of bounds. live: a throw is under way. air: still flying
class Disc {
  constructor(h) { this.h = h; this.reset(h.tee[0], h.tee[1]); }
  reset(x, y) {
    this.x = this.px = x; this.y = this.py = y; this.z = 0; this.vx = this.vy = this.vz = 0; this.cv = 0;
    this.air = false; this.dead = false; this.putt = false; this.live = false; this.state = 0; this.t = 0; this.ev = 0; this.hitV = 0;
  }
  // push the disc out of a circle and bounce it off with restitution e, keeping share k of its speed
  bounce(cx, cy, rad, e, k) {
    let dx = this.x - cx, dy = this.y - cy, d = Math.hypot(dx, dy);
    if (d < 1e-6) { const v = Math.hypot(this.vx, this.vy) || 1; dx = -this.vx / v; dy = -this.vy / v; d = 1; }
    dx /= d; dy /= d; this.x = cx + dx * rad; this.y = cy + dy * rad;
    const vn = this.vx * dx + this.vy * dy;
    if (vn < 0) { this.vx -= (1 + e) * vn * dx; this.vy -= (1 + e) * vn * dy; if (-vn > this.hitV) this.hitV = -vn; }
    this.vx *= k; this.vy *= k;
  }
  // trees and bushes: a disc below an obstacle's height that enters its circle is knocked down
  obstacles() {
    const h = this.h, o = h.ox, z = this.z;
    for (let i = 0; i < h.no; i++) {
      const q = i * 5; if (z >= o[q + 3]) continue;
      const rad = o[q + 2] + DR, dx = this.x - o[q]; if (dx > rad || dx < -rad) continue;
      const dy = this.y - o[q + 1]; if (dy > rad || dy < -rad || dx * dx + dy * dy >= rad * rad) continue;
      if (o[q + 4]) this.bounce(o[q], o[q + 1], rad, 0.1, 0.25); else this.bounce(o[q], o[q + 1], rad, 0.3, 0.3);
      this.dead = true; if (this.vz > 0) this.vz = 0; this.ev |= EV_TREE;
    }
  }
  // true when the throw ended at the basket
  basket() {
    const h = this.h, dx = this.x - h.bx, dy = this.y - h.by;
    if (dx * dx + dy * dy >= CATCH_R * CATCH_R || this.z > CZ1 + 0.15) return false;
    if (this.z >= CZ0 && this.z <= CZ1 && Math.hypot(this.vx, this.vy) <= (this.putt ? CATCH_V : CATCH_VD)) {
      this.x = h.bx; this.y = h.by; this.z = 0.7; this.vx = this.vy = this.vz = 0; this.air = false;
      this.state = 1; this.live = false; this.ev |= EV_CHAINS; return true;
    }
    this.bounce(h.bx, h.by, CATCH_R, 0.3, 0.35); this.dead = true; if (this.vz > 0) this.vz = 0; this.ev |= EV_CLANK;
    return false;
  }
  // the end of a throw: decide where it lies
  rest() {
    const h = this.h; this.vx = this.vy = this.vz = 0; this.z = 0; this.air = false; this.live = false;
    if (isOut(h, this.x, this.y)) this.state = 3;
  }
  step() {
    const h = this.h; this.t++; this.px = this.x; this.py = this.y;
    if (this.t > MAXT) { this.rest(); return; }
    let v = Math.hypot(this.vx, this.vy);
    if (this.air) {
      if (v > 0) { const r = 1 / (1 + KD * v * STEP); this.vx *= r; this.vy *= r; v *= r; }
      const f = this.dead ? 0 : this.putt ? PUTT_LIFT : Math.min(LMAX, v * v / (VC * VC));
      this.vz += (-GRAV * (1 - f) - KZ * this.vz) * STEP;
      // curve turns the velocity without changing the speed. Positive is a right turn (clockwise on screen, since y runs down)
      if (!this.dead && this.cv !== 0 && v > 0.5) {
        const s = v / VMAX, a = this.cv * (CT * s * s - CF * Math.max(0, 1 - v / VF)), th = a / v * STEP, c = Math.cos(th), sn = Math.sin(th), vx = this.vx;
        this.vx = vx * c - this.vy * sn; this.vy = vx * sn + this.vy * c;
      }
      const wk = this.dead ? WK * 0.3 : WK; this.vx += h.wx * wk * STEP; this.vy += h.wy * wk * STEP;
      this.x += this.vx * STEP; this.y += this.vy * STEP; this.z += this.vz * STEP;
      if (h.no) this.obstacles();
      if (this.basket()) return;
      if (this.z <= 0) {
        this.z = 0; this.vz = 0; this.air = false; this.ev |= EV_LAND;
        if (inWater(h, this.x, this.y)) { this.vx = this.vy = 0; this.state = 2; this.live = false; return; }
        const k = this.dead ? 0.5 : onFair(h, this.x, this.y) ? SKID_F : SKID_R; this.vx *= k; this.vy *= k;
      }
    } else {
      const dec = (onFair(h, this.x, this.y) ? FR_F : FR_R) * STEP;
      if (v <= dec) { this.rest(); return; }
      const r = (v - dec) / v; this.vx *= r; this.vy *= r;
      this.x += this.vx * STEP; this.y += this.vy * STEP;
      if (h.no) this.obstacles();
      if (inWater(h, this.x, this.y)) { this.vx = this.vy = 0; this.state = 2; this.live = false; return; }
      const dx = this.x - h.bx, dy = this.y - h.by;
      // a disc sliding along the ground into the pole stops against it. It is not holed: only the chains catch, so a tap-in remains
      if (dx * dx + dy * dy < 0.15 * 0.15) { this.bounce(h.bx, h.by, 0.15, 0, 0); this.rest(); }
    }
  }
}
// the one place a throw is applied. A throw is a plain {angle, power, curve}: angle in radians (0 = +x, y down), power 0..1,
// curve -1..1 (negative bends left). Whether it is a putt depends only on the lie, so a remote device would agree
function applyThrow(d, s) {
  const h = d.h, putt = Math.hypot(h.bx - d.x, h.by - d.y) < PUTT_R, p = clamp(s.power, 0, 1);
  const v = putt ? PV0 + (PV1 - PV0) * p : VMIN + (VMAX - VMIN) * p;
  d.vx = Math.cos(s.angle) * v; d.vy = Math.sin(s.angle) * v;
  d.z = putt ? 1.0 : 1.3; d.vz = putt ? 0.35 : 1.5 + 2 * p;
  d.cv = clamp(s.curve, -1, 1) * (putt ? PUTT_CURVE : 1); d.putt = putt;
  d.air = true; d.dead = false; d.live = true; d.state = 0; d.t = 0; d.ev = 0; d.hitV = 0;
}
const isPutt = (h, x, y) => Math.hypot(h.bx - x, h.by - y) < PUTT_R;

// ---------- the guide: the flight in still air with this hole's wind, ignoring trees and the basket
// fills out with [x, y, z] every 6 steps up to touchdown and returns the number of points
const PV_MAX = 260;
const _open = { id: -1, def: null, tee: [0, 0], bx: 1e9, by: 1e9, w: 1e9, hgt: 1e9, wx: 0, wy: 0, fair: [], water: [], land: [], ob: [], ox: null, no: 0 };
let _pvDisc = null;
function previewPath(h, x, y, s, out) {
  _open.wx = h.wx; _open.wy = h.wy; _open.bx = h.bx; _open.by = h.by;
  if (!_pvDisc) _pvDisc = new Disc(_open);
  const d = _pvDisc; d.reset(x, y); applyThrow(d, s);
  // the basket must not catch the guide's disc, so the open hole's basket is moved away after applyThrow chose putt or drive
  _open.bx = 1e9; _open.by = 1e9;
  let n = 0;
  out[0] = d.x; out[1] = d.y; out[2] = d.z; n = 1;
  while (d.air && n < PV_MAX && d.t < MAXT) {
    d.step();
    if (d.t % 6 === 0 || !d.air) { out[n * 3] = d.x; out[n * 3 + 1] = d.y; out[n * 3 + 2] = d.z; n++; }
  }
  return n;
}

// ---------- power for a distance: tables of how far a throw goes on open fairway in still air, built once at load
// drive: where it comes to rest. putt: where it drops below the middle of the catch band
const POW_N = 41, DRIVE_D = new Float64Array(POW_N), PUTT_D = new Float64Array(POW_N);
(function powerTables() {
  const flat = { id: -1, tee: [0, 0], bx: 1e9, by: 1e9, w: 1e9, hgt: 1e9, wx: 0, wy: 0, fair: [{ pts: new Float64Array([-1e6, -1e6, 1e6, -1e6, 1e6, 1e6, -1e6, 1e6]), n: 4, minx: -1e6, miny: -1e6, maxx: 1e6, maxy: 1e6 }], water: [], land: [], ob: [], ox: null, no: 0 };
  const d = new Disc(flat);
  for (let i = 0; i < POW_N; i++) {
    const p = i / (POW_N - 1);
    flat.bx = 1e9; d.reset(0, 0); applyThrow(d, { angle: 0, power: p, curve: 0 });
    while (d.live) d.step();
    DRIVE_D[i] = d.x;
    // a putt needs the basket within PUTT_R when applyThrow looks, then it is moved out of the way
    flat.bx = 1; flat.by = 0; d.reset(0, 0); applyThrow(d, { angle: 0, power: p, curve: 0 }); flat.bx = 1e9;
    while (d.air && d.z > (CZ0 + CZ1) / 2) d.step();
    PUTT_D[i] = d.x;
  }
})();
// the power that carries a throw from this lie about dist metres in still air (1 when out of reach)
function powerFor(dist, putt) {
  const T = putt ? PUTT_D : DRIVE_D;
  if (dist <= T[0]) return 0;
  for (let i = 1; i < POW_N; i++) if (T[i] >= dist) { const a = T[i - 1], b = T[i]; return (i - 1 + (b > a ? (dist - a) / (b - a) : 0)) / (POW_N - 1); }
  return 1;
}

// ---------- scoring
const strokeLimit = par => par + OVER;
function cardTotal(card) { let t = 0; for (const v of card) if (v != null) t += v; return t; }
function cardPar(card) { let t = 0; card.forEach((v, i) => { if (v != null) t += HOLES[i].par; }); return t; }
const relText = n => n === 0 ? 'E' : n > 0 ? '+' + n : '-' + (-n);
function holeResult(par, throws) {
  if (throws === 1) return 'Ace!';
  const d = throws - par;
  return d <= -3 ? 'Albatross!' : d === -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : '+' + d;
}

// ---------- the CPU thrower
// aim: standard deviation of the angle error (radians). pow: relative error of the power. cur: error of the curve
const CPU_LEVELS = [
  { name: 'Easy', aim: 0.07, pow: 0.115, cur: 0.26 },
  { name: 'Medium', aim: 0.04, pow: 0.072, cur: 0.15 },
  { name: 'Hard', aim: 0.025, pow: 0.05, cur: 0.09 },
  { name: 'Expert', aim: 0.014, pow: 0.03, cur: 0.05 },
];
// does the straight line from (x, y) to the basket pass through a tree? Bushes are low enough to throw over
function lineBlocked(h, x, y) {
  const o = h.ox, ex = h.bx - x, ey = h.by - y, l2 = ex * ex + ey * ey;
  if (l2 < 1e-6) return false;
  for (let i = 0; i < h.nTrees; i++) {
    const q = i * 5, t = clamp(((o[q] - x) * ex + (o[q + 1] - y) * ey) / l2, 0, 1), dx = x + ex * t - o[q], dy = y + ey * t - o[q + 1];
    if (dx * dx + dy * dy < o[q + 2] * o[q + 2]) return true;
  }
  return false;
}
// expected throws still needed from a lie dist metres out (a rough model, only used to compare candidate throws)
const expect = d => 1 + (d <= PUTT_R ? 0.6 * (d / PUTT_R) * (d / PUTT_R) : 0.6 + (d - PUTT_R) / 55);
// Finds a throw by trying many on the real flight: a coarse grid of angles, curves and powers, a finer grid round the best five,
// then each of those five again with the level's own errors, so a shaky thrower prefers safe lines. Cost is throws to hole out
class Planner {
  constructor(h, x, y, level) {
    this.h = h; this.x = x; this.y = y; this.L = CPU_LEVELS[level]; this.d = new Disc(h); this.s = { angle: 0, power: 0, curve: 0 };
    const dist = Math.hypot(h.bx - x, h.by - y), putt = dist < PUTT_R, p0 = powerFor(dist, putt), base = Math.atan2(h.by - y, h.bx - x);
    this.putt = putt; this.lieCost = expect(dist);
    const angs = [];
    if (putt) for (let i = -6; i <= 6; i++) angs.push(base + i * 0.02);
    else {
      for (let i = -10; i <= 10; i++) angs.push(base + i * 0.1);
      // the tee pad's direction on a dogleg
      if (h.def.aim && x === h.tee[0] && y === h.tee[1]) { const a = Math.atan2(h.def.aim[1] - y, h.def.aim[0] - x); for (let i = -3; i <= 3; i++) angs.push(a + i * 0.08); }
    }
    const curves = putt ? [0] : [-1, -0.5, 0, 0.5, 1];
    const pows = putt ? [0.85, 0.92, 1, 1.08, 1.16, 1.25].map(k => clamp(p0 * k + 0.01, 0, 1)) : [...new Set([0.25, 0.5, 0.75, 0.9, 1, 1.1].map(k => clamp(p0 * k, 0.05, 1)).concat(1))];
    this.q = []; for (const a of angs) for (const c of curves) for (const p of pows) this.q.push(a, p, c);
    this.qi = 0; this.res = []; this.stage = 0; this.done = false; this.out = null; this.fin = null; this.sum = null; this.tg = null;
  }
  sim(a, p, c) {
    const d = this.d, h = this.h;
    d.reset(this.x, this.y); this.s.angle = a; this.s.power = p; this.s.curve = c; applyThrow(d, this.s);
    while (d.live) d.step();
    if (d.state === 1) return 1;
    if (d.state >= 2) return 2 + this.lieCost;
    return 1 + expect(Math.hypot(h.bx - d.x, h.by - d.y)) + (lineBlocked(h, d.x, d.y) ? 0.4 : 0);
  }
  // works for about ms milliseconds, returns true when the plan is ready in this.out
  run(ms) {
    const end = performance.now() + ms;
    while (!this.done) {
      if (this.qi >= this.q.length) this.advance();
      else {
        const a = this.q[this.qi], p = this.q[this.qi + 1], c = this.q[this.qi + 2], sc = this.sim(a, p, c);
        if (this.stage === 2) this.sum[this.tg[this.qi / 3]] += sc;
        else this.res.push({ a, p, c, sc });
        this.qi += 3;
      }
      if (performance.now() > end) break;
    }
    return this.done;
  }
  advance() {
    const byScore = (u, v) => u.sc - v.sc, L = this.L;
    if (this.stage === 0) {
      this.res.sort(byScore); const top = this.res.slice(0, 5);
      this.res = []; this.q = []; this.qi = 0; this.stage = 1;
      const da = this.putt ? 0.008 : 0.03, dc = this.putt ? 0 : 0.25;
      for (const t of top) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        if (!dc && k) continue;
        this.q.push(t.a + i * da, clamp(t.p * (1 + j * 0.05), 0, 1), clamp(t.c + k * dc, -1, 1));
      }
    } else if (this.stage === 1) {
      this.res.sort(byScore); this.fin = this.res.slice(0, 5); this.sum = this.fin.map(t => t.sc);
      this.q = []; this.tg = []; this.qi = 0; this.stage = 2;
      const ps = [[L.aim, 0, 0], [-L.aim, 0, 0], [0, L.pow, 0], [0, -L.pow, 0], [0, 0, L.cur], [0, 0, -L.cur]];
      this.fin.forEach((t, n) => { for (const [ea, ep, ec] of ps) { this.q.push(t.a + ea, clamp(t.p * (1 + ep), 0, 1), clamp(t.c + ec, -1, 1)); this.tg.push(n); } });
    } else {
      let bi = 0; for (let i = 1; i < this.fin.length; i++) if (this.sum[i] < this.sum[bi]) bi = i;
      const b = this.fin[bi]; this.out = { angle: b.a, power: b.p, curve: b.c }; this.done = true;
    }
  }
}
// the whole plan at once (tests, and the CPU in fast-forward)
function planNow(h, x, y, level) { const pl = new Planner(h, x, y, level); pl.run(Infinity); return pl.out; }
// carry out a plan with the level's errors
function cpuThrow(level, plan) {
  const L = CPU_LEVELS[level], g = () => clamp(gauss(), -2.5, 2.5);
  return { angle: plan.angle + g() * L.aim, power: clamp(plan.power * (1 + g() * L.pow), 0, 1), curve: clamp(plan.curve + g() * L.cur, -1, 1) };
}
