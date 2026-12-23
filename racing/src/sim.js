// sim.js: tracks (closed splines), car physics, walls, lap counting by checkpoints, CPU drivers and the Race
// Metres and seconds: x runs right and y runs down the screen, like the canvas, and a heading of 0 points along +x
// A track point's normal is (-ty, tx), the right-hand side of the driver, and lateral offset d is positive along it

const STEP = 1 / 120;
const COUNT = 3;            // seconds of countdown
const NCARS = 6;
const G0 = 9.81;
const CAR = { wb: 2.6, len: 4.4, wid: 2.0, r: 1.05, off: 1.0, vmax: 62, acc: 26, brk: 38, vrev: 12, racc: 10 };
// road, kerb, run-off: grip multiplier, engine power, extra linear drag
const SURF = [{ grip: 1.45, pow: 1, drag: 0 }, { grip: 1.3, pow: 1, drag: 0.05 }, { grip: 0.62, pow: 0.55, drag: 0.55 }];
// CPU levels: spd scales the speed the driver asks for, err is the standard deviation of its sideways wobble in metres
const LEVELS = [{ name: 'Easy', spd: 0.80, err: 1.6 }, { name: 'Medium', spd: 0.885, err: 0.9 }, { name: 'Hard', spd: 0.95, err: 0.3 }, { name: 'Expert', spd: 1, err: 0.14 }];
const NAMES = ['Nova', 'Vega', 'Rook', 'Dash', 'Kestrel', 'Mako'];   // CPU drivers. People are "You", "Player 1" and "Player 2", or their online names
const COLORS = ['#ff4f5e', '#3fb6ff', '#ffd23f', '#6ee37a', '#ff8a3d', '#c58bff'];

// Track definitions: control points of a closed Catmull-Rom spline, half the road width, and the look of the scenery
const TRACKS = [
  {
    id: 'harbour', name: 'Harbour Loop', sub: 'Wide and fast, with a long seaside sweep', half: 8,
    ctrl: [[0, 0], [90, -6], [180, -8], [255, 15], [300, 68], [285, 128], [225, 150], [165, 128], [112, 139], [75, 180], [15, 195], [-52, 172], [-82, 112], [-68, 45]],
    theme: { out: '#3d7d4c', grass: '#67a854', road: '#57515f', dust: '#cfe8c0', wallA: '#cfd3da', wallB: '#d8262f', feature: 'water', scenery: ['round', 'round', 'pine', 'hut', 'round', 'blossom'] },
  },
  {
    id: 'pine', name: 'Pine Ridge', sub: 'Tight and twisty through the pines', half: 7,
    ctrl: [[0, 0], [90, -19], [172, -52], [248, -38], [278, 22], [225, 71], [158, 68], [128, 120], [172, 172], [240, 188], [262, 240], [202, 285], [105, 270], [38, 232], [-38, 240], [-112, 202], [-131, 128], [-82, 60]],
    theme: { out: '#2a5e48', grass: '#549457', road: '#504b5a', dust: '#b9d6a8', wallA: '#cfd3da', wallB: '#e0912a', feature: 'water', scenery: ['pine', 'pine', 'pine', 'pine', 'autumn', 'rock', 'hut'] },
  },
  {
    id: 'mesa', name: 'Mesa Run', sub: 'A long desert straight and hot corners', half: 7.5,
    ctrl: [[0, 0], [120, -8], [240, -8], [338, 22], [390, 90], [368, 165], [312, 210], [250, 215], [215, 262], [155, 300], [55, 280], [-8, 225], [-82, 214], [-150, 161], [-150, 75], [-90, 22]],
    theme: { out: '#c07a48', grass: '#e3b076', road: '#63565e', dust: '#e9c993', wallA: '#efe1c3', wallB: '#c4552b', feature: 'mesa', scenery: ['cactus', 'rock', 'rock', 'cactus'] },
  },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}
const wrapHalf = (x, L) => mod(x + L / 2, L) - L / 2;
const maxSteer = (v, grip) => Math.min(0.5, 1.3 * G0 * grip * CAR.wb / Math.max(v * v, 1));

// ---------- track: the centreline resampled every ~4 m, with walls at a fixed distance from it
class Track {
  constructor(def) {
    this.def = def; this.id = def.id; this.name = def.name; this.half = def.half; this.kerb = 1.1; this.K = 16; this.art = null; this.mini = null; this.line = null;
    const c = def.ctrl, k = c.length, dense = [];
    for (let i = 0; i < k; i++) for (let j = 0; j < 40; j++) dense.push(catmull(c[(i + k - 1) % k], c[i], c[(i + 1) % k], c[(i + 2) % k], j / 40));
    const dn = dense.length, cum = new Float64Array(dn + 1);
    for (let i = 0; i < dn; i++) { const a = dense[i], b = dense[(i + 1) % dn]; cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const L = cum[dn], n = Math.round(L / 4), px = new Float64Array(n), py = new Float64Array(n);
    for (let i = 0, j = 0; i < n; i++) {
      const t = i * L / n; while (cum[j + 1] < t) j++;
      const f = (t - cum[j]) / (cum[j + 1] - cum[j]), a = dense[j], b = dense[(j + 1) % dn];
      px[i] = a[0] + (b[0] - a[0]) * f; py[i] = a[1] + (b[1] - a[1]) * f;
    }
    const tx = new Float64Array(n), ty = new Float64Array(n), nx = new Float64Array(n), ny = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n, dx = px[b] - px[a], dy = py[b] - py[a], l = Math.hypot(dx, dy);
      tx[i] = dx / l; ty[i] = dy / l; nx[i] = -ty[i]; ny[i] = tx[i];
    }
    Object.assign(this, { n, L, ds: L / n, px, py, tx, ty, nx, ny });
    // tightest corner radius (heading change over three points), and the closest two parts of the track that are far apart along it
    const ang = new Float64Array(n); let kmax = 0;
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; ang[i] = wrapPI(Math.atan2(ty[b], tx[b]) - Math.atan2(ty[a], tx[a])) / 2; }
    for (let i = 0; i < n; i++) kmax = Math.max(kmax, Math.abs(ang[(i + n - 1) % n] + ang[i] + ang[(i + 1) % n]) / (3 * this.ds));
    let gap = 1e9; const far = Math.ceil(90 / this.ds);
    for (let i = 0; i < n; i++) for (let j = i + far; j <= Math.min(n - 1, n - far + i); j++) { const d = Math.hypot(px[i] - px[j], py[i] - py[j]); if (d < gap) gap = d; }
    this.minR = 1 / Math.max(kmax, 1e-6); this.gap = gap;
    // the walls sit 4 m of grass beyond the kerb, or closer where the track is tight, so the offset curves never fold over
    this.wallD = Math.min(this.half + this.kerb + 4, this.minR - 5, gap / 2 - 2);
    this.minX = Math.min(...px); this.maxX = Math.max(...px); this.minY = Math.min(...py); this.maxY = Math.max(...py);
    // checkpoints: index 0 is the start/finish line at s = 0
    this.segLen = L / this.K; this.cpS = Array.from({ length: this.K }, (_, i) => i * this.segLen);
  }
  // nearest point on the centreline, searched from a hint index so it costs a few dozen tests. Fills o:
  // i segment index, s distance along the track, d signed lateral offset, tx/ty tangent, cx/cy the point
  near(x, y, hint, W, o) {
    const n = this.n, px = this.px, py = this.py; let best = 1e18, bi = 0, bt = 0;
    for (let k = -W; k <= W; k++) {
      const i = (hint + k + n) % n, j = i + 1 === n ? 0 : i + 1, ax = px[i], ay = py[i], ex = px[j] - ax, ey = py[j] - ay;
      let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t - x, qy = ay + ey * t - y, dd = qx * qx + qy * qy;
      if (dd < best) { best = dd; bi = i; bt = t; }
    }
    // a car that lost its hint (placed far away) gets a search of the whole loop
    const lim = this.wallD + 12;
    if (best > lim * lim && W < n >> 1) return this.near(x, y, hint, n >> 1, o);
    const j = bi + 1 === n ? 0 : bi + 1, ex = px[j] - px[bi], ey = py[j] - py[bi], l = Math.hypot(ex, ey), cx = px[bi] + ex * bt, cy = py[bi] + ey * bt;
    o.i = bi; o.s = (bi + bt) * this.ds; o.tx = ex / l; o.ty = ey / l; o.cx = cx; o.cy = cy;
    o.d = ((x - cx) * -o.ty + (y - cy) * o.tx >= 0 ? 1 : -1) * Math.sqrt(best);
    return o;
  }
  // a spot s metres along the track and lat metres to its right
  at(s, lat) {
    const i = mod(Math.round(s / this.ds), this.n);
    return { i, x: this.px[i] + this.nx[i] * lat, y: this.py[i] + this.ny[i] * lat, a: Math.atan2(this.ty[i], this.tx[i]), s: i * this.ds };
  }
  // the racing line and the speed the CPU wants along it, built once per track
  getLine() { return this.line || (this.line = buildLine(this)); }
}
const TRACK_CACHE = [];
function getTrack(i) { return TRACK_CACHE[i] || (TRACK_CACHE[i] = new Track(TRACKS[i])); }

// Racing line: relax each point toward the straight line between its neighbours (the shortest path inside the road),
// smooth it a little, then ask for the speed its curvature allows and propagate braking and acceleration limits around the loop
function buildLine(T) {
  const m = T.n, mo = T.half - 2.4, o = new Float64Array(m), { px, py, nx, ny } = T;
  for (let it = 0; it < 500; it++) for (let i = 0; i < m; i++) {
    const a = (i + m - 1) % m, b = (i + 1) % m;
    const v = ((px[a] + nx[a] * o[a] + px[b] + nx[b] * o[b]) / 2 - px[i]) * nx[i] + ((py[a] + ny[a] * o[a] + py[b] + ny[b] * o[b]) / 2 - py[i]) * ny[i];
    o[i] = clamp(o[i] + (v - o[i]) * 0.6, -mo, mo);
  }
  for (let it = 0; it < 12; it++) { const q = o.slice(); for (let i = 0; i < m; i++) o[i] = 0.25 * q[(i + m - 1) % m] + 0.5 * q[i] + 0.25 * q[(i + 1) % m]; }
  const lx = new Float64Array(m), ly = new Float64Array(m);
  for (let i = 0; i < m; i++) { lx[i] = px[i] + nx[i] * o[i]; ly[i] = py[i] + ny[i] * o[i]; }
  const kap = new Float64Array(m), K = 2;
  for (let i = 0; i < m; i++) {
    const a = (i + m - K) % m, c = (i + K) % m;
    const t0 = Math.atan2(ly[i] - ly[a], lx[i] - lx[a]), t1 = Math.atan2(ly[c] - ly[i], lx[c] - lx[i]);
    kap[i] = Math.abs(wrapPI(t1 - t0)) / ((Math.hypot(lx[i] - lx[a], ly[i] - ly[a]) + Math.hypot(lx[c] - lx[i], ly[c] - ly[i])) / 2);
  }
  const ks = new Float64Array(m); for (let i = 0; i < m; i++) ks[i] = (kap[(i + m - 1) % m] + kap[i] + kap[(i + 1) % m]) / 3;
  const gc = 0.85 * G0 * SURF[0].grip, vt = new Float64Array(m);
  for (let i = 0; i < m; i++) vt[i] = Math.min(52, Math.sqrt(gc / Math.max(ks[i], 1e-4)));
  for (let rep = 0; rep < 3; rep++) {
    for (let q = 2 * m - 1; q >= 0; q--) { const i = q % m, j = (i + 1) % m; vt[i] = Math.min(vt[i], Math.sqrt(vt[j] * vt[j] + 2 * 17 * T.ds)); }
    for (let q = 0; q < 2 * m; q++) { const i = q % m, j = (i + 1) % m; vt[j] = Math.min(vt[j], Math.sqrt(vt[i] * vt[i] + 2 * 12 * T.ds)); }
  }
  return { off: o, lx, ly, vt };
}

// ---------- checkpoints: a lap counts only when every checkpoint is passed in order, forward, so cutting or reversing gains nothing
// c.cpn counts checkpoints passed (0 = the start line has not been crossed yet). Returns 0 nothing, 1 checkpoint, 2 lap completed, 3 start line crossed
function cpAdvance(c, s, T) {
  const L = T.L, ds = wrapHalf(s - c.sPrev, L); let ev = 0;
  if (ds > 0) {
    const next = c.cpn % T.K, a = mod(T.cpS[next] - c.sPrev, L);
    if (a <= ds) { ev = next === 0 ? (c.cpn > 0 ? 2 : 3) : 1; c.cpn++; }
  }
  c.sPrev = s; return ev;
}
const lapsDone = (c, T) => c.cpn >= 1 ? Math.floor((c.cpn - 1) / T.K) : 0;
// total distance for ordering cars: checkpoints passed plus the distance beyond the last one. Negative on the grid
function progOf(c, T) {
  const last = mod(c.cpn - 1, T.K);
  return (c.cpn - 1) * T.segLen + clamp(wrapHalf(c.s - T.cpS[last], T.L), -T.segLen, T.segLen);
}

// ---------- the car
class Car {
  constructor(name, color, human) {
    // local: a person drives it from this device (its sounds and banners play here). rid: the online guest who drives it
    // hitMax: the hardest wall or car hit since the host last sent it to that guest
    this.name = name; this.color = color; this.human = !!human; this.auto = false; this.local = !!human; this.rid = ''; this.hitMax = 0;
    this.x = this.y = this.a = this.vx = this.vy = this.steer = this.ox = this.oy = this.oa = 0;
    this.hint = 0; this.in = { st: 0, th: 0, br: 0 }; this.q = { i: 0, s: 0, d: 0, tx: 1, ty: 0, cx: 0, cy: 0 };
    this.d = 0; this.s = 0; this.surf = 0; this.slip = 0; this.fwd = 0; this.speed = 0; this.wall = 0; this.hitV = 0; this.touched = false;
    this.cpn = 0; this.sPrev = 0; this.lapStart = 0; this.laps = []; this.best = Infinity; this.fin = 0; this.prog = 0; this.place = 0; this.slot = 0;
    this.stuckT = 0; this.wrongT = 0; this.resets = 0; this.offT = 0; this.offMax = 0; this.skill = 1; this.err = 0; this.av = 0; this.sk = null;
  }
  // put the car on the track, s metres along and lat metres to its right, at rest and pointing along the track
  putAt(T, s, lat) {
    const p = T.at(s, lat);
    this.x = this.ox = p.x; this.y = this.oy = p.y; this.a = this.oa = p.a; this.vx = this.vy = 0; this.steer = 0; this.fwd = this.speed = 0;
    this.hint = p.i; this.sPrev = this.s = p.s; this.d = lat; this.stuckT = this.wrongT = 0; this.sk = null;
  }
  // one physics step. Heading turns with speed and steering, the tyres pull the car's sideways speed to zero up to a grip limit,
  // so past the limit the car slides (understeer on the brakes, oversteer on the throttle) and a yaw correction stops it spinning
  step(T, dt) {
    const q = this.q, I = this.in;
    this.ox = this.x; this.oy = this.y; this.oa = this.a;
    T.near(this.x, this.y, this.hint, 10, q); this.hint = q.i;
    const ad = Math.abs(q.d), su = ad <= T.half ? 0 : ad <= T.half + T.kerb ? 1 : 2, S = SURF[su]; this.surf = su;
    const st = clamp(I.st, -1, 1), th = clamp(I.th, 0, 1), br = clamp(I.br, 0, 1);
    const rate = (Math.abs(st) < Math.abs(this.steer) ? 9 : 5) * dt;
    this.steer += clamp(st - this.steer, -rate, rate);
    let hx = Math.cos(this.a), hy = Math.sin(this.a), nx = -hy, ny = hx;
    let fwd = this.vx * hx + this.vy * hy, lat = this.vx * nx + this.vy * ny;
    const G = G0 * S.grip * (1 - 0.3 * br) * (1 - 0.2 * th * Math.abs(this.steer));
    let w = fwd * Math.tan(this.steer * maxSteer(fwd, S.grip)) / CAR.wb;
    if (fwd > 2) w += 2.8 * Math.atan2(lat, fwd);
    this.a = wrapPI(this.a + clamp(w, -3.2, 3.2) * dt);
    hx = Math.cos(this.a); hy = Math.sin(this.a); nx = -hy; ny = hx;
    fwd = this.vx * hx + this.vy * hy; lat = this.vx * nx + this.vy * ny;
    this.slip = Math.abs(lat);
    if (th > 0) { if (fwd >= -0.5) fwd += CAR.acc * th * S.pow * Math.max(0, 1 - fwd / CAR.vmax) * dt; else fwd += CAR.brk * dt; }
    else if (br > 0) {
      if (fwd > 0.5) fwd -= Math.min(fwd, CAR.brk * br * Math.min(1, S.grip / 1.45) * dt);
      else fwd = Math.max(-CAR.vrev, fwd - CAR.racc * br * dt);
    }
    fwd -= fwd * (0.05 + S.drag + 0.0007 * Math.abs(fwd)) * dt;
    const m = G * dt; lat -= clamp(lat, -m, m);
    this.vx = fwd * hx + lat * nx; this.vy = fwd * hy + lat * ny;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.fwd = fwd; this.speed = Math.hypot(this.vx, this.vy);
    this.wall = 0; this.bound(T);
  }
  // keep both ends of the car inside the walls: push it back and remove the velocity going into the wall, with a little scrape drag
  bound(T) {
    const q = this.q;
    for (let k = 0; k < 2; k++) {
      const o = k ? -CAR.off : CAR.off;
      T.near(this.x + Math.cos(this.a) * o, this.y + Math.sin(this.a) * o, this.hint, 6, q);
      const pen = Math.abs(q.d) + CAR.r - T.wallD;
      if (pen > 0) {
        const sg = q.d > 0 ? 1 : -1, ox = -q.ty * sg, oy = q.tx * sg;
        this.x -= ox * pen; this.y -= oy * pen;
        const vn = this.vx * ox + this.vy * oy;
        if (vn > 0) { this.vx -= 1.3 * vn * ox; this.vy -= 1.3 * vn * oy; if (vn > this.hitV) this.hitV = vn; }
        this.vx *= 0.994; this.vy *= 0.994; this.wall = 1;
      }
    }
  }
  // refresh where the car is on the track (after all pushes this tick)
  refresh(T) { const q = this.q; T.near(this.x, this.y, this.hint, 10, q); this.hint = q.i; this.s = q.s; this.d = q.d; this.speed = Math.hypot(this.vx, this.vy); }
}

// ---------- a race: six cars, a countdown, laps, positions and the CPU drivers
// grid slots of the people, in car order: the first starts fourth, the second third, then sixth and fifth
const HUMAN_SLOTS = [3, 2, 5, 4];
class Race {
  // o: { laps, level (CPU level index), humans (people drive the first this many cars, 0 to 4), names (their names),
  //      human (older form of humans: 1), seed, count (false skips the countdown), sfx (queue sound events) }
  constructor(T, o) {
    this.T = T; this.laps = o.laps || 3; this.level = o.level == null ? 1 : o.level; this.sfx = !!o.sfx; this.rnd = rng(o.seed || 1);
    this.t = o.count === false ? 0 : -COUNT; this.phase = this.t < 0 ? 'count' : 'race'; this.st = new Stepper(STEP, 8); this.done = false; this.ev = [];
    // human: the first person's car. humans: every car a person started with. lead: the leading person still racing (CPU catch-up)
    this.human = null; this.humans = []; this.lead = null;
    const nh = clamp(o.humans != null ? o.humans : o.human ? 1 : 0, 0, HUMAN_SLOTS.length);
    const r = this.rnd, slots = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    for (let k = 0; k < nh; k++) slots.splice(slots.indexOf(HUMAN_SLOTS[k]), 1);
    this.cars = [];
    for (let k = 0; k < NCARS; k++) {
      const human = k < nh, name = human ? (o.names && o.names[k]) || (k ? 'Player ' + (k + 1) : 'You') : NAMES[k], c = new Car(name, COLORS[k], human);
      c.slot = human ? HUMAN_SLOTS[k] : slots.pop(); c.skill = 1 + (r() - 0.5) * 0.03;
      const row = c.slot >> 1, col = c.slot & 1;
      c.putAt(T, T.L - 7 - row * 9 - col * 4.5, col ? 3.2 : -3.2);
      c.refresh(T); c.sPrev = c.s; c.prog = progOf(c, T);
      if (human) this.humans.push(c);
      this.cars.push(c);
    }
    this.human = this.humans[0] || null;
    this.order = this.cars.slice(); this.rank();
    T.getLine();
  }
  update(dt) { this.st.run(dt, () => { this.tick(); }); }
  // test helper: run simulated seconds, or until the race is over
  advance(sec) { for (let k = Math.round(sec / STEP); k-- > 0 && !this.done;) this.tick(); }
  tick() {
    const T = this.T, cars = this.cars;
    if (this.t < 0) { this.t += STEP; if (this.t >= 0) { this.t = 0; this.phase = 'race'; if (this.sfx) this.ev.push({ k: 'go' }); } return; }
    this.t += STEP;
    for (const c of cars) {
      if (!c.human || c.auto || c.fin) this.drive(c, c.fin ? 0.5 : 1);
      c.step(T, STEP);
    }
    this.carcar();
    for (const c of cars) {
      if (c.touched) { c.touched = false; c.bound(T); }
      c.refresh(T);
      if (c.surf === 2) { c.offT += STEP; if (c.offT > c.offMax) c.offMax = c.offT; } else c.offT = 0;
      if (c.hitV > 2) { if (c.hitV > c.hitMax) c.hitMax = c.hitV; if (this.sfx && c.local) this.ev.push({ k: 'wall', v: c.hitV }); }
      c.hitV = 0;
      const e = cpAdvance(c, c.s, T);
      if (e === 2) {
        const lt = this.t - c.lapStart; c.lapStart = this.t; c.laps.push(lt); const nb = lt < c.best; if (nb) c.best = lt;
        const fin = lapsDone(c, T) >= this.laps && !c.fin;
        if (fin) c.fin = this.t;
        if (this.sfx) this.ev.push({ k: fin ? 'finish' : 'lap', car: c, time: lt, best: nb });
      }
      this.stuck(c);
    }
    this.rank();
    // over when every car has finished, or 10 s after the last person still driving finished
    if (!this.done) {
      let all = true, people = 0, open = 0, last = 0;
      for (const c of cars) { if (!c.fin) all = false; if (c.human) { people++; if (c.fin) last = Math.max(last, c.fin); else open++; } }
      if (all || (people && !open && this.t - last > 10) || this.t > 1500) { this.done = true; this.phase = 'over'; }
    }
  }
  // cars are two circles each. Overlaps are pushed apart equally and the closing speed is bounced (restitution 0.35)
  carcar() {
    const cars = this.cars, R2 = CAR.r * 2;
    for (let i = 0; i < NCARS; i++) {
      const A = cars[i], ah = Math.cos(A.a), av = Math.sin(A.a);
      for (let j = i + 1; j < NCARS; j++) {
        const B = cars[j]; if ((A.x - B.x) ** 2 + (A.y - B.y) ** 2 > 36) continue;
        const bh = Math.cos(B.a), bv = Math.sin(B.a);
        for (let oa = -1; oa <= 1; oa += 2) for (let ob = -1; ob <= 1; ob += 2) {
          const dx = B.x + bh * ob * CAR.off - A.x - ah * oa * CAR.off, dy = B.y + bv * ob * CAR.off - A.y - av * oa * CAR.off, dd = Math.hypot(dx, dy);
          if (dd >= R2) continue;
          const nx = dd > 1e-6 ? dx / dd : 1, ny = dd > 1e-6 ? dy / dd : 0, pen = R2 - dd;
          A.x -= nx * pen / 2; A.y -= ny * pen / 2; B.x += nx * pen / 2; B.y += ny * pen / 2; A.touched = B.touched = true;
          const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
          if (rel < 0) {
            const jv = -1.35 * rel / 2; A.vx -= jv * nx; A.vy -= jv * ny; B.vx += jv * nx; B.vy += jv * ny;
            if (rel < -2) {
              if (-rel > A.hitMax) A.hitMax = -rel;
              if (-rel > B.hitMax) B.hitMax = -rel;
              if (this.sfx && (A.local || B.local)) this.ev.push({ k: 'bump', v: -rel });
            }
          }
        }
      }
    }
  }
  // a car that sits still on the grass, against a wall or facing backwards is put back on the road. CPU cars also reset when facing the wrong way for long
  stuck(c) {
    const q = c.q, cosd = Math.cos(c.a) * q.tx + Math.sin(c.a) * q.ty;
    if (c.speed < 2 && (c.surf === 2 || c.wall || cosd < 0)) c.stuckT += STEP; else c.stuckT = Math.max(0, c.stuckT - STEP * 2);
    if (!c.human && cosd < -0.2) c.wrongT += STEP; else c.wrongT = 0;
    if (c.stuckT > (c.human ? 3 : 2) || c.wrongT > 4) this.reset(c);
  }
  reset(c) {
    c.resets++; c.putAt(this.T, c.s - 4, 0); c.refresh(this.T); c.sPrev = c.s;
    if (this.sfx) this.ev.push({ k: 'reset', car: c });
  }
  rank() {
    const T = this.T, o = this.order;
    for (const c of this.cars) c.prog = progOf(c, T);
    o.sort((a, b) => a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.prog - a.prog);
    for (let i = 0; i < o.length; i++) o[i].place = i + 1;
    this.lead = null;
    for (const c of o) if (c.human && !c.fin) { this.lead = c; break; }
  }
  // the CPU driver. Pure pursuit toward a point on the racing line, speed from the line's speed plan scaled by the level
  drive(c, k) {
    const T = this.T, ln = T.line, lv = LEVELS[this.level], n = T.n, I = c.in, r = this.rnd;
    const hx = Math.cos(c.a), hy = Math.sin(c.a), nx = -hy, ny = hx, fwd = c.vx * hx + c.vy * hy;
    // other cars close ahead and beside: move over, and lift if one is slower and close
    let tgt = 0, slow = -1;
    for (const q of this.cars) {
      if (q === c) continue;
      const rx = q.x - c.x, ry = q.y - c.y, ah = rx * hx + ry * hy;
      if (ah > -2.5 && ah < 16) {
        const la = rx * nx + ry * ny;
        if (Math.abs(la) < 2.9) {
          const sg = Math.abs(la) > 0.3 ? (la > 0 ? 1 : -1) : (c.d > 0 ? 1 : -1);
          tgt = -sg * 3.2;
          if (ah > 0 && ah < 7 && Math.abs(la) < 1.8) slow = q.speed + 1.5;
        }
      }
    }
    c.av += clamp(tgt - c.av, -4 * STEP, 4 * STEP);
    c.err += (-c.err / 2) * STEP + lv.err * Math.sqrt(STEP) * gaussOf(r);
    const i = c.hint, j = (i + Math.floor((5 + 0.32 * Math.max(fwd, 0)) / T.ds) + 1) % n;
    const lim = T.half - 1.5, off = clamp(c.err + c.av, -lim - ln.off[j], lim - ln.off[j]);
    const tx = ln.lx[j] + T.nx[j] * off, ty = ln.ly[j] + T.ny[j] * off;
    const ang = wrapPI(Math.atan2(ty - c.y, tx - c.x) - c.a), ld = Math.hypot(tx - c.x, ty - c.y);
    const dsr = Math.atan(CAR.wb * 2 * Math.sin(ang) / Math.max(ld, 3));
    let st = clamp(dsr / maxSteer(Math.max(fwd, 0), SURF[0].grip), -1, 1);
    // catch-up against the leading person still racing: up to 2.5% faster when far behind, slower when far ahead
    let cu = 1; const h = this.lead; if (h) cu += clamp((h.prog - c.prog) / 200, -1, 1) * 0.025;
    let tv = Math.min(ln.vt[(i + 2) % n], ln.vt[(i + 4) % n], ln.vt[j]) * lv.spd * c.skill * k * cu;
    if (Math.abs(c.d) > T.half + T.kerb) tv = Math.min(tv, 18);
    if (slow >= 0) tv = Math.min(tv, slow);
    // facing away from the road: turn round slowly
    if (Math.abs(ang) > 1.9) { st = ang > 0 ? 1 : -1; tv = Math.min(tv, 9); }
    const dv = tv - fwd;
    I.st = st; I.th = dv > 0 ? Math.min(1, dv / 3) : 0; I.br = dv < -1.5 ? Math.min(1, -dv / 8) : 0;
  }
  // finishing order: finished cars by time, then the rest by distance
  results() {
    const first = this.order[0], out = [];
    for (const c of this.order) out.push({ car: c, place: c.place, time: c.fin, gap: c.fin && first.fin ? c.fin - first.fin : 0 });
    return out;
  }
}
