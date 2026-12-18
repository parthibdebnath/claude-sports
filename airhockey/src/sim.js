// sim.js: table, puck and mallet physics, the match rules and the CPU player
// Units are metres. x runs along the table and y across it. Side 0 defends the end at x = -HL, side 1 the end at x = +HL

const STEP = 1 / 240, SUB = 4, DT = STEP / SUB;   // four substeps keep a 10 m/s puck from passing through a fast mallet
const HL = 1.0, HW = 0.52;                        // half length and half width of the playing surface
const PR = 0.035, MR = 0.055, GW = 0.13, CR = 0.1; // puck and mallet radius, goal mouth half width, corner radius
const VMAX = 10, FRICTION = 0.18, MREST = 0.8, WREST = 0.88, FR_K = Math.exp(-FRICTION * STEP);
const M_PTR = 11, M_KEY = 4.2, M_DASH = 8, DASH_T = 0.18; // mallet speed caps in m/s: pointer, keys, a dash
const STUCK_V = 1, STUCK_T = 5;   // a puck slower than STUCK_V in one half for STUCK_T seconds goes to the other side
const COUNT_T = 3, GOAL_T = 1.6;
const GOAL_OPTS = [5, 7, 10];
const HOME_X = HL - 0.16;
// think: seconds between decisions (its reaction time), speed: mallet cap, err: aim and position error in metres,
// aggr: the chance it attacks a fast puck rather than guards, and the chance of a bank shot
const CPU_LEVELS = [
  { name: 'Rookie', think: 0.22, speed: 3.2, err: 0.11, aggr: 0.35 },
  { name: 'League', think: 0.12, speed: 5, err: 0.055, aggr: 0.6 },
  { name: 'Pro', think: 0.06, speed: 7.5, err: 0.025, aggr: 0.85 },
];

// the y a puck reaches after bouncing between the side rails (no corners)
const YL = HW - PR;
function fold(y) { const m = (((y + YL) % (4 * YL)) + 4 * YL) % (4 * YL); return m < 2 * YL ? m - YL : 3 * YL - m; }

// keeps a mallet centre inside its own half, rounded corners included. Writes CX, CY
let CX = 0, CY = 0;
function inHalf(sx, x, y) {
  const x0 = sx < 0 ? -HL + MR : MR, x1 = sx < 0 ? -MR : HL - MR;
  x = clamp(x, x0, x1); y = clamp(y, -HW + MR, HW - MR);
  const ex = HL - CR, ey = HW - CR;
  if (Math.abs(x) > ex && Math.abs(y) > ey) {
    const cx = Math.sign(x) * ex, cy = Math.sign(y) * ey, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), lim = CR - MR;
    if (d > lim) { x = cx + dx / d * lim; y = cy + dy / d * lim; }
  }
  CX = x; CY = y;
}

class Mallet {
  constructor(side) { this.side = side; this.sx = side ? 1 : -1; this.cap = M_PTR; this.dash = 0; this.home(); }
  home() { this.x = this.ox = this.tx = this.sx * HOME_X; this.y = this.oy = this.ty = 0; this.vx = this.vy = 0; this.dash = 0; }
  // the point this mallet heads for, kept inside its half
  aim(x, y) { inHalf(this.sx, x, y); this.tx = CX; this.ty = CY; }
  move(dt) {
    let dx = this.tx - this.x, dy = this.ty - this.y; const d = Math.hypot(dx, dy), m = this.cap * dt;
    if (d > m) { dx *= m / d; dy *= m / d; }
    this.x += dx; this.y += dy; this.vx = dx / dt; this.vy = dy / dt;
  }
}

// one match. o: {cpu: CPU level index, or -1 for two humans, goals: goals to win}
class Match {
  constructor(o) {
    this.cpu = o.cpu; this.goals = o.goals;
    this.m = [new Mallet(0), new Mallet(1)];
    this.p = { x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0, on: true };
    this.score = [0, 0]; this.phase = 'count'; this.pt = 0; this.t = 0; this.ev = [];
    this.stuck = 0; this.stuckSide = 0; this.win = -1; this.serve = 0;
    // stats for the result screen
    this.top = 0; this.last = -1; this.rally = 0; this.bestRally = 0; this.shots = [0, 0];
    this.ai = this.cpu >= 0 ? new Cpu(CPU_LEVELS[this.cpu], this.m[1]) : null;
  }
  // puts the puck at rest at x, y. home also sends both mallets back to their goals
  place(x, y, home) {
    const p = this.p; p.x = p.ox = x; p.y = p.oy = y; p.vx = p.vy = 0; p.on = true; this.stuck = 0; this.last = -1; this.rally = 0;
    if (home) for (const m of this.m) m.home();
  }
  step() {
    const p = this.p, ph = this.phase;
    this.t += STEP; this.pt += STEP;
    for (const m of this.m) { m.ox = m.x; m.oy = m.y; if (m.dash > 0) m.dash -= STEP; }
    p.ox = p.x; p.oy = p.y;
    if (this.ai) this.ai.update(this);
    if (ph === 'over') return;
    // the puck waits during the countdown and is in the net during a goal, while the mallets still move
    if (ph !== 'play') {
      for (let i = 0; i < SUB; i++) for (const m of this.m) m.move(DT);
      if (ph === 'count' && this.pt >= COUNT_T) { this.phase = 'play'; this.pt = 0; this.ev.push({ k: 'go' }); }
      else if (ph === 'goal' && this.pt >= GOAL_T) {
        if (this.win >= 0) { this.phase = 'over'; this.pt = 0; this.ev.push({ k: 'over', side: this.win }); return; }
        // the side that conceded serves from its own half
        this.place(this.serve ? HL * 0.45 : -HL * 0.45, 0, true); this.phase = 'play'; this.pt = 0;
      }
      return;
    }
    for (let i = 0; i < SUB; i++) {
      for (const m of this.m) m.move(DT);
      p.x += p.vx * DT; p.y += p.vy * DT;
      for (const m of this.m) this.collide(m);
      this.walls();
      for (const m of this.m) this.unpin(m);
      if (Math.abs(p.x) > HL && Math.abs(p.y) < GW) { this.goal(p.x > 0 ? 0 : 1); return; }
    }
    p.vx *= FR_K; p.vy *= FR_K;
    // a slow puck left in one half is handed over, so nobody can stall
    const sp = Math.hypot(p.vx, p.vy), half = p.x < 0 ? 0 : 1;
    if (sp < STUCK_V && Math.abs(p.x) > PR + MR) {
      if (half !== this.stuckSide) { this.stuck = 0; this.stuckSide = half; }
      this.stuck += STEP;
      if (this.stuck >= STUCK_T) { const to = 1 - half; this.place(to ? HL * 0.45 : -HL * 0.45, 0, false); this.ev.push({ k: 'hand', side: to }); }
    } else this.stuck = 0;
  }
  collide(m) {
    const p = this.p, R = PR + MR; let dx = p.x - m.x, dy = p.y - m.y; const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    let d = Math.sqrt(d2);
    if (d < 1e-9) { dx = -m.sx; dy = 0; d = 1; }
    const nx = dx / d, ny = dy / d;
    p.x = m.x + nx * R; p.y = m.y + ny * R;
    const vn = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny;
    if (vn >= 0) return;
    p.vx -= (1 + MREST) * vn * nx; p.vy -= (1 + MREST) * vn * ny;
    let sp = Math.hypot(p.vx, p.vy);
    if (sp > VMAX) { p.vx *= VMAX / sp; p.vy *= VMAX / sp; sp = VMAX; }
    if (sp > this.top) this.top = sp;
    if (this.last !== m.side) { if (this.last >= 0) this.rally++; this.last = m.side; if (this.rally > this.bestRally) this.bestRally = this.rally; }
    if (-vn > 2) this.shots[m.side]++;
    if (-vn > 0.3) this.ev.push({ k: 'hit', v: -vn, side: m.side, x: p.x, y: p.y });
  }
  // side rails, rounded corners, end rails and the two posts of each goal mouth
  walls() {
    const p = this.p, ax = Math.abs(p.x), ay = Math.abs(p.y), ex = HL - CR, ey = HW - CR;
    if (ax > ex && ay > ey) {
      const cx = Math.sign(p.x) * ex, cy = Math.sign(p.y) * ey, dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy), lim = CR - PR;
      if (d > lim) this.bounce(dx / d, dy / d, cx + dx / d * lim, cy + dy / d * lim);
      return;
    }
    if (p.y > YL) this.bounce(0, 1, p.x, YL);
    else if (p.y < -YL) this.bounce(0, -1, p.x, -YL);
    if (ax <= HL - PR) return;
    const sx = Math.sign(p.x);
    if (Math.abs(p.y) >= GW) { this.bounce(sx, 0, sx * (HL - PR), p.y); return; }
    // inside the mouth: the posts are points at the ends of the slot
    const qy = (p.y < 0 ? -1 : 1) * GW, dx = p.x - sx * HL, dy = p.y - qy, d = Math.hypot(dx, dy);
    if (d < PR && d > 1e-9) this.bounce(-dx / d, -dy / d, sx * HL + dx / d * PR, qy + dy / d * PR);
  }
  // n points out of the table (into the rail). Moves the puck to x, y and reflects the speed going into the rail
  bounce(nx, ny, x, y) {
    const p = this.p; p.x = x; p.y = y;
    const vn = p.vx * nx + p.vy * ny;
    if (vn <= 0) return;
    p.vx -= (1 + WREST) * vn * nx; p.vy -= (1 + WREST) * vn * ny;
    if (vn > 0.4) this.ev.push({ k: 'wall', v: vn, x, y });
  }
  // a mallet that pins the puck against a rail is pushed back instead
  unpin(m) {
    const p = this.p, R = PR + MR, dx = p.x - m.x, dy = p.y - m.y, d2 = dx * dx + dy * dy;
    if (d2 >= R * R || d2 < 1e-12) return;
    const d = Math.sqrt(d2); inHalf(m.sx, p.x - dx / d * R, p.y - dy / d * R); m.x = CX; m.y = CY;
  }
  goal(side) {
    const p = this.p; p.on = false; p.vx = p.vy = 0;
    this.score[side]++; this.serve = 1 - side; this.phase = 'goal'; this.pt = 0; this.stuck = 0;
    if (this.score[side] >= this.goals) this.win = side;
    this.ev.push({ k: 'goal', side, x: p.x, y: p.y });
  }
}

// ---------- the CPU (always side 1). It decides every L.think seconds and steers towards that decision every step
class Cpu {
  constructor(L, m) { this.L = L; this.m = m; this.tt = 0; this.mode = 'home'; this.aimY = 0; this.off = 0; this.hit = false; }
  update(M) {
    const m = this.m, L = this.L, p = M.p;
    m.cap = L.speed * (this.hit ? 1.3 : 1);
    if (M.phase !== 'play' || !p.on) { m.aim(HOME_X, 0); this.hit = false; this.tt = 0; return; }
    this.tt -= STEP;
    if (this.tt <= 0) { this.tt = L.think * (0.7 + Math.random() * 0.6); this.think(M); }
    this.steer(M);
  }
  think(M) {
    const p = M.p, L = this.L, mine = p.x > 0, coming = p.vx > 0.3, fast = Math.hypot(p.vx, p.vy) > 2.5;
    if (!mine) this.mode = coming ? 'guard' : 'home';
    else if (fast && coming && Math.random() > L.aggr * 0.6) this.mode = 'guard';
    else this.mode = 'attack';
    // a bank shot aims at the goal's mirror image beyond a side rail, so one bounce takes it to the goal
    this.aimY = (Math.random() < 0.3 * L.aggr ? (Math.random() < 0.5 ? -2 : 2) * YL : 0) + gauss() * L.err;
    this.off = gauss() * L.err;
  }
  steer(M) {
    const p = M.p, m = this.m, R = PR + MR;
    this.hit = false;
    if (this.mode === 'home') { m.aim(HOME_X, p.y * 0.35 + this.off); return; }
    if (this.mode === 'guard') {
      const lx = HL - 0.2;
      if (p.vx > 0.05 && p.x < lx) { const t = (lx - p.x) / p.vx; m.aim(lx, clamp(fold(p.y + p.vy * t), -GW * 1.6, GW * 1.6) + this.off); }
      else m.aim(HOME_X, p.y * 0.5);
      return;
    }
    // attack: get behind the puck on the line to the aim point, then drive through it
    const t = clamp(Math.hypot(m.x - p.x, m.y - p.y) / (this.L.speed * 1.2), 0, 0.5);
    const px = clamp(p.x + p.vx * t, PR, HL - PR), py = fold(p.y + p.vy * t);
    let dx = -HL - px, dy = this.aimY - py; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
    const rel = (m.x - px) * dx + (m.y - py) * dy, lat = (m.x - px) * -dy + (m.y - py) * dx;
    if (rel > -R * 0.6 || Math.abs(lat) > R * 0.8) {
      // not lined up yet. From in front of the puck, swing round its side rather than through it
      const side = rel > 0 ? (lat < 0 ? -1 : 1) * R * 1.2 : 0;
      m.aim(px - dx * (R + 0.05) - dy * side, py - dy * (R + 0.05) + dx * side);
    } else { this.hit = true; m.aim(px + dx * 0.25, py + dy * 0.25); }
  }
}
