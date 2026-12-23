// sim.js: table, puck and mallet physics, the match rules and the CPU player
// Units are metres. x runs along the table and y across it. Side 0 defends the end at x = -HL, side 1 the end at x = +HL

const STEP = 1 / 240, SUB = 4, DT = STEP / SUB;   // four substeps keep a fast puck from passing through a fast mallet
const HL = 1.0, HW = 0.52;                        // half length and half width of the playing surface
const PR = 0.035, MR = 0.05, GW = 0.165, CR = 0.1; // puck and mallet radius, goal mouth half width, corner radius
const VMAX = 4, FRICTION = 0.18, MREST = 0.8, WREST = 0.88, FR_K = Math.exp(-FRICTION * STEP);
const M_PTR = 11, PTR_TAU = 0.012, M_KEY = 3.2, M_TAP = 1.1, RAMP = 0.24, PULL = 1.6, M_DASH = 5, DASH_T = 0.18; // mallet speed caps in m/s: pointer, keys (from M_TAP up to M_KEY in RAMP seconds, so a tap is a small step), a dash
const STUCK_V = 0.7, STUCK_T = 5;   // a puck slower than STUCK_V in one half for STUCK_T seconds goes to the other side
const COUNT_T = 3, GOAL_T = 1.6;
const GOAL_OPTS = [5, 7, 10];
const HOME_X = HL - 0.16;
// puck: the fastest the puck goes at this level, in m/s. The table is 2 m long and a person needs about half a second to see, choose and move, so this is what
// makes a level playable (shared/tests/play.js measures it). VMAX is the same for two people
// see: seconds until it notices that the puck has been touched. tempo: the shortest time from seeing to striking. speed, push: the hand's top speed and acceleration
// quick: how eagerly it goes to its place. out: how far in front of its goal it stands. err: metres off when it guards. wild: radians off when it strikes
// power: the speed it gives the puck, of the fastest there is. brave: up to which share of that it strikes a coming puck instead of stopping it. wit: aims past the other mallet, off the rails
// four keys cannot follow a puck as a mouse or a finger does, so against somebody on keys the CPU's hands are this much slower
const KEY_EASE = [1, 0.8, 0.9, 1];
const CPU_LEVELS = [
  { name: 'Easy', puck: 1.9, see: .38, tempo: .5, speed: 1.6, push: 14, quick: 6, out: 0.2, err: .17, wild: .27, power: .72, brave: .5, wit: 0 },
  { name: 'Medium', puck: 2.5, see: .32, tempo: .48, speed: 2, push: 24, quick: 8.5, out: 0.24, err: .195, wild: .36, power: 0.72, brave: 0.6, wit: 0.35 },
  { name: 'Hard', puck: 3.1, see: .27, tempo: .38, speed: 2.6, push: 38, quick: 11, out: 0.27, err: .17, wild: .3, power: 0.86, brave: 0.8, wit: 0.7 },
  { name: 'Expert', puck: 3.5, see: .22, tempo: .3, speed: 3.2, push: 60, quick: 14, out: 0.29, err: .155, wild: .26, power: 0.94, brave: 1, wit: 1 },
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
  constructor(side) { this.side = side; this.sx = side ? 1 : -1; this.cap = M_PTR; this.dash = 0; this.tau = 0; this.glide = false; this.home(); }
  home() { this.x = this.ox = this.tx = this.sx * HOME_X; this.y = this.oy = this.ty = 0; this.vx = this.vy = 0; this.dash = 0; }
  // the point this mallet heads for, kept inside its half
  aim(x, y) { inHalf(this.sx, x, y); this.tx = CX; this.ty = CY; }
  // glide: the target is where it is at the end of this step (the CPU). tau: it follows a hand that is this many seconds ahead, so it hits as hard as the hand
  // really moves, not as fast as the pointer's events jump
  move(dt) {
    let dx = this.tx - this.x, dy = this.ty - this.y;
    if (this.glide) { const k = dt / STEP; dx = clamp((this.tx - this.ox) * k, -0.02, 0.02); dy = clamp((this.ty - this.oy) * k, -0.02, 0.02); }
    else { if (this.tau) { const k = Math.min(1, dt / this.tau); dx *= k; dy *= k; } const d = Math.hypot(dx, dy), m = this.cap * dt; if (d > m) { dx *= m / d; dy *= m / d; } }
    this.x += dx; this.y += dy; this.vx = dx / dt; this.vy = dy / dt;
  }
}

// one match. o: {cpu: CPU level for side 1, or -1 for a second human, cpu0: CPU level for side 0 (watch mode and tests), or -1, goals: goals to win}
class Match {
  constructor(o) {
    this.cpu = o.cpu; this.goals = o.goals; this.vmax = o.cpu >= 0 ? CPU_LEVELS[o.cpu].puck : VMAX;
    this.m = [new Mallet(0), new Mallet(1)];
    this.p = { x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0, on: true };
    this.score = [0, 0]; this.phase = 'count'; this.pt = 0; this.t = 0; this.ev = [];
    this.stuck = 0; this.stuckSide = 0; this.win = -1; this.serve = o.first || 0;
    // stats for the result screen
    this.top = 0; this.last = -1; this.rally = 0; this.bestRally = 0; this.shots = [0, 0];
    this.cpu0 = o.cpu0 == null ? -1 : o.cpu0;
    this.ai = this.cpu >= 0 ? new Cpu(CPU_LEVELS[this.cpu], this.m[1]) : null;
    this.ai0 = this.cpu0 >= 0 ? new Cpu(CPU_LEVELS[this.cpu0], this.m[0]) : null;
    // the first serve, from the serving side's spot. A puck resting on the centre line would belong to nobody
    this.place(this.serve ? HL * 0.45 : -HL * 0.45, 0, true);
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
    if (this.ai0) this.ai0.update(this);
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
    if (sp < STUCK_V) {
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
    const v = this.vmax * Math.tanh(sp / this.vmax); if (sp > 1e-6) { p.vx *= v / sp; p.vy *= v / sp; } sp = v;   // harder is faster, but never past the cap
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

// ---------- the CPU, for either side: a hand with weight, eyes that are late, and one plan at a time
// It sees the puck's way ahead (Ghost, the real physics) but learns of a change only L.see seconds after it happened. From that it makes a plan and sticks to it:
//   ready    slides along in front of its goal, in line with the puck
//   guard    goes to where a shot will come through and stands there before it does
//   strike   swings back and through the puck so that both meet at one point, moving at the speed and angle that send the puck where it wants
// A strike is a curve (position and speed both given at the ends), standing is a spring, so speed never jumps and the hand moves as an arm does
const GDT = 1 / 120, GN = 200;
class Ghost {
  constructor() { this.q = { x: 0, y: 0, vx: 0, vy: 0, on: true }; this.x = new Float64Array(GN + 1); this.y = new Float64Array(GN + 1); this.vx = new Float64Array(GN + 1); this.vy = new Float64Array(GN + 1); this.n = 0; this.t = 0; this.ev = NOEV; }
  // where the puck goes from here if nobody touches it
  run(p) {
    const q = this.p = this.q; q.x = p.x; q.y = p.y; q.vx = p.vx; q.vy = p.vy; this.t = 0; this.n = 0; const k = Math.exp(-FRICTION * GDT);
    for (let i = 0; i <= GN; i++) { this.x[i] = q.x; this.y[i] = q.y; this.vx[i] = q.vx; this.vy[i] = q.vy; this.n = i; if (Math.abs(q.x) > HL && Math.abs(q.y) < GW) break; for (let j = 0; j < 2; j++) { q.x += q.vx * GDT / 2; q.y += q.vy * GDT / 2; Match.prototype.walls.call(this); } q.vx *= k; q.vy *= k; NOEV.length = 0; }
  }
  bounce(nx, ny, x, y) { Match.prototype.bounce.call(this, nx, ny, x, y); }
  at(t) { return clamp(Math.round((this.t + t) / GDT), 0, this.n); }
}
const NOEV = [];
class Cpu {
  constructor(L, m) {
    this.L = L; this.m = m; this.sx = m.sx; this.g = new Ghost(); this.late = 0; this.wait = 0; this.path = null; this.pt = 0; this.mode = 'ready'; this.off = 0; this.vx = this.vy = 0; this.fresh = true; this.hard = 1;
    this.tx = this.sx * HOME_X; this.ty = 0; this.ease = 1;
  }
  update(M) {
    const m = this.m, L = this.L, p = M.p, g = this.g; this.M = M; m.glide = true; this.ease = M.keys ? KEY_EASE[M.cpu] || 1 : 1;
    if (M.phase !== 'play' || !p.on) { this.path = null; this.mode = 'ready'; this.fresh = true; this.stand(this.sx * HOME_X, 0, 5); return; }
    if (this.fresh) { this.fresh = false; this.look(M); this.late = 0; this.wait = L.see + L.tempo * 0.5; this.path = null; }
    g.t += STEP; const i = g.at(0);
    // the puck is not where it was expected: somebody touched it. The eyes need a moment, meanwhile the hand carries on
    if (!this.late && (Math.hypot(g.x[i] - p.x, g.y[i] - p.y) > 0.02 || g.t > GN * GDT - 0.6)) this.late = this.path && this.pt > this.path.hit ? L.see * 0.4 : L.see * (0.85 + Math.random() * 0.3);
    if (this.late && (this.late -= STEP) <= 0) { this.late = 0; this.look(M); this.plan(M); }
    else if (!this.path && !this.late && (this.wait -= STEP) <= 0) this.plan(M);
    if (this.path) this.swing(); else this.hold(M);
  }
  // sees where the puck goes. A fast puck and one that comes off the rails is harder to judge, for everybody
  look(M) {
    const g = this.g, i = (g.run(M.p), 0); let turns = 0; for (let k = 1; k < g.n && g.x[k] * this.sx < HL - 0.2; k++) if (g.vy[k] * g.vy[k - 1] < 0) turns++;
    this.hard = 0.4 + Math.hypot(g.vx[i], g.vy[i]) / M.vmax * 0.8 + Math.min(2, turns) * 0.45; this.off = gauss() * this.L.err * this.hard;
  }
  // ---------- the choice, made when something has changed and every now and then
  plan(M) {
    this.wait = 0.1 + Math.random() * 0.06; const g = this.g, sx = this.sx, i = g.at(0), inn = g.x[i] * sx, vin = g.vx[i] * sx;
    if (this.path && this.pt < this.path.hit && this.late === 0 && this.path.sure) return;
    this.path = null; let into = -1; for (let k = i; k <= g.n; k += 4) if (g.x[k] * sx > 0) { into = k; break; }
    if (into < 0) { this.mode = 'ready'; return; }
    this.mode = vin > 0.25 ? 'guard' : 'ready';
    // a fast one is stopped, a slower one is struck. Braver hands strike more
    const sp = Math.hypot(g.vx[i], g.vy[i]) / M.vmax; if (vin > 0.3 && sp > this.L.brave * (0.8 + Math.random() * 0.4)) return;
    if (inn < -0.35 && vin < 0.5) return;
    this.strike(M);
  }
  // looks for a point on the puck's way where the hand can meet it with the speed and angle a shot needs
  strike(M) {
    const g = this.g, m = this.m, L = this.L, sx = this.sx, R = PR + MR, i0 = g.at(0), foe = M.m[m.side ? 0 : 1], cap = L.speed * this.ease; let best = null, bs = -1e9;
    const aims = Cpu.AIMS, wob = gauss() * L.wild * this.hard, slip = gauss() * L.wild * this.hard * 0.8;
    for (let T = L.tempo; T < 1.35; T += 0.06) {
      const k = g.at(T); if (k >= g.n) break; const qx = g.x[k], qy = g.y[k], vx = g.vx[k], vy = g.vy[k], deep = qx * sx; if (deep < 0.09 || deep > HL - PR + 0.001) continue;
      for (let a = 0; a < aims.length; a++) {
        // to the far goal, straight or off a rail, else simply away from here
        const A = aims[a]; let dx, dy, worth; if (A.goal) { dx = -sx * HL - qx; dy = A.y - qy; worth = A.bank ? 0.25 + L.wit * 0.5 : 1; const at = (sx * -0.7 - qx) / dx; if (at > 0) worth += L.wit * Math.min(0.5, Math.abs(foldOver(qy + dy * at) - foe.y)) * 1.6; } else { dx = -sx * Math.cos(A.y); dy = Math.sin(A.y); worth = -1 + Math.cos(A.y) * 0.4; if (qy * dy > 0 && Math.abs(qy) > YL - 0.03) worth += 0.2; }
        const d = Math.hypot(dx, dy); dx /= d; dy /= d; let nx, ny, vm; for (let pw = L.power * (A.goal ? 1 : 0.6); ; pw *= 0.75) {   // as hard as this hand can, with the cap on the puck's speed (tanh in collide) taken back out
          const S = M.vmax * Math.atanh(pw); nx = dx * S - vx; ny = dy * S - vy; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl; vm = vx * nx + vy * ny + nl / (1 + MREST); if (vm < cap || pw < 0.4) break;
        } if (vm > cap || vm < 0.15) continue;
        const cx = qx - nx * R, cy = qy - ny * R; inHalf(sx, cx, cy); if (Math.hypot(CX - cx, CY - cy) > 0.004) continue;
        for (let way = 0; way < 3; way++) {
          const P = this.curve(way, cx, cy, nx * vm, ny * vm, T, qx, qy, nx, ny); if (!P || P.top > cap * 1.15) continue; const near = this.clear(P, T); if (near < 0) continue;
          const s = worth - way * 0.25 - T * (0.55 - L.wit * 0.2) - (deep > 0.75 ? 0.25 : 0) - P.top / cap * 0.35 + (P.wind > 0.05 ? 0.12 : 0) + Math.random() * 0.22; if (s > bs) { bs = s; best = { P, T, nx, ny, vm, cx, cy }; }
        }
      }
    }
    if (!best) return; const c = Math.cos(wob), s = Math.sin(wob), nx = best.nx * c - best.ny * s, ny = best.nx * s + best.ny * c, cx = best.cx + (best.nx - nx) * R * 0.9 - best.ny * slip * R, cy = best.cy + (best.ny - ny) * R * 0.9 + best.nx * slip * R, P = best.P, z = P[P.length - 1]; z.x1 = cx; z.y1 = cy; z.vx1 = nx * best.vm; z.vy1 = ny * best.vm;
    // through the ball and back to a stop
    const f = 0.16; P.push({ t: f, x0: cx, y0: cy, vx0: z.vx1, vy0: z.vy1, x1: cx + z.vx1 * f * 0.42, y1: cy + z.vy1 * f * 0.42, vx1: 0, vy1: 0 }); this.path = { P, hit: best.T, end: best.T + f, sure: best.T < 0.4 }; this.pt = 0; this.mode = 'strike';
  }
  // the way to the meeting point: 0 in one swing, 1 and 2 first round one side of the puck
  curve(way, x, y, vx, vy, T, qx, qy, nx, ny) {
    const m = this.m, R = PR + MR; if (!way) return this.rate([{ t: T, x0: m.x, y0: m.y, vx0: this.vx, vy0: this.vy, x1: x, y1: y, vx1: vx, vy1: vy }]);
    if (T < 0.42) return null; const sg = way === 1 ? 1 : -1, bx = qx - nx * R * 1.9 - ny * sg * R * 1.7, by = qy - ny * R * 1.9 + nx * sg * R * 1.7; inHalf(this.sx, bx, by); const px = CX, py = CY, a = T * 0.56, b = T - a, wx = (x - m.x) / T * 0.55, wy = (y - m.y) / T * 0.55;
    return this.rate([{ t: a, x0: m.x, y0: m.y, vx0: this.vx, vy0: this.vy, x1: px, y1: py, vx1: wx, vy1: wy }, { t: b, x0: px, y0: py, vx0: wx, vy0: wy, x1: x, y1: y, vx1: vx, vy1: vy }]);
  }
  // how fast the hand would have to be, and how far it swings back
  rate(P) { let top = 0, wind = 0, ax = 0, ay = 0; for (const c of P) for (let i = 1; i <= 8; i++) { cubic(c, c.t * i / 8); const v = Math.hypot(CV, CW); if (v > top) top = v; const w = Math.hypot(CX, 0) * 0; wind = Math.max(wind, (CX - P[0].x0) * this.sx + w); inHalf2(this.sx); ax = Math.max(ax, CO); } P.top = top; P.wind = wind; return ax > 0.02 ? null : P; }
  // the hand may not brush the puck on the way there: the smallest gap, or -1
  clear(P, T) { const g = this.g, R = PR + MR + 0.012; let t = 0, k = 0, low = 9; for (let i = 0; i < 24; i++) { const at = T * (i + 1) / 25; while (k < P.length - 1 && at > t + P[k].t) t += P[k++].t; cubic(P[k], at - t); const j = g.at(at), d = Math.hypot(CX - g.x[j], CY - g.y[j]); if (d < low) low = d; if (d < R && at < T - 0.05) { const z = P[P.length - 1]; if ((CX - g.x[j]) * z.vx1 + (CY - g.y[j]) * z.vy1 > -0.9 * d * Math.hypot(z.vx1, z.vy1)) return -1; } } return low; }
  swing() { const Q = this.path; this.pt += STEP; let t = this.pt, k = 0; while (k < Q.P.length - 1 && t > Q.P[k].t) t -= Q.P[k++].t; const c = Q.P[k]; cubic(c, Math.min(t, c.t)); this.vx = CV; this.vy = CW; this.m.aim(CX, CY); if (this.pt >= Q.end) { this.path = null; this.mode = 'ready'; this.wait = 0.08; } }
  // ---------- standing: where to be when there is nothing to hit
  hold(M) {
    const g = this.g, m = this.m, L = this.L, sx = this.sx, i = g.at(0), R = PR + MR, x = g.x[i], y = g.y[i]; let tx, ty, w = L.quick;
    if (this.mode === 'guard') {
      // on the line between the middle of the goal and where the puck comes through, square to it
      const lx = HL - L.out; let k = i; while (k < g.n && g.x[k] * sx < lx) k++; let qy = g.y[k], qx = g.x[k]; if (g.x[k] * sx < lx - 0.02) { qx = g.x[i]; qy = g.y[i]; } this.spot(qx, qy + this.off, L.out); tx = CX; ty = CY; w *= 1.35;
    } else { this.spot(x, y + this.off * 0.4, L.out + clamp((-x * sx + 0.1) * 0.12, 0, 0.1)); tx = CX; ty = CY * 0.85; w *= 0.7; }
    // the puck has got behind: get out of its way and round it, never back through it
    const bx = (x - m.x) * sx; if (bx > -R * 0.2 && Math.hypot(x - m.x, y - m.y) < R * 2.4) { const s = m.y > y ? 1 : -1; tx = x - sx * R * 0.6; ty = y + s * R * 2.2; if (Math.abs(ty) > HW - MR) ty = y - s * R * 2.2; }
    this.stand(tx, ty, w);
  }
  // r metres out from the goal, towards x, y. Writes CX, CY
  spot(x, y, r) { const gx = this.sx * HL, dx = x - gx, d = Math.hypot(dx, y) || 1, k = Math.min(r, d * 0.55) / d; CX = gx + dx * k; CY = clamp(y * k * 1.15, -GW * 1.1, GW * 1.1); }
  // a hand drawn to a place: no overshoot, limited speed and limited push
  stand(x, y, w) {
    const m = this.m, cap = this.L.speed * this.ease, A = this.L.push; let ax = (x - m.x) * w * w - this.vx * 2 * w, ay = (y - m.y) * w * w - this.vy * 2 * w; const a = Math.hypot(ax, ay); if (a > A) { ax *= A / a; ay *= A / a; } this.vx += ax * STEP; this.vy += ay * STEP; const v = Math.hypot(this.vx, this.vy); if (v > cap) { this.vx *= cap / v; this.vy *= cap / v; }
    const nx = m.x + this.vx * STEP, ny = m.y + this.vy * STEP; m.aim(nx, ny); if (Math.abs(m.tx - nx) > 1e-6) this.vx = 0; if (Math.abs(m.ty - ny) > 1e-6) this.vy = 0;
  }
}
Cpu.AIMS = [{ goal: 1, y: 0 }, { goal: 1, y: GW * 0.55 }, { goal: 1, y: -GW * 0.55 }, { goal: 1, bank: 1, y: 2 * YL }, { goal: 1, bank: 1, y: -2 * YL }, ...[0, 0.5, -0.5, 1, -1, 1.45, -1.45].map(y => ({ goal: 0, y }))];
const foldOver = y => fold(y);
let CV = 0, CW = 0, CO = 0;
// a curve with given ends and end speeds at time t. Writes CX, CY and its speed CV, CW
function cubic(c, t) { const T = c.t, s = t / T, s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * T, d = 3 * s2 - 2 * s3, e = (s3 - s2) * T, A = (6 * s2 - 6 * s) / T, B = 3 * s2 - 4 * s + 1, E = 3 * s2 - 2 * s; CX = a * c.x0 + b * c.vx0 + d * c.x1 + e * c.vx1; CY = a * c.y0 + b * c.vy0 + d * c.y1 + e * c.vy1; CV = A * (c.x0 - c.x1) + B * c.vx0 + E * c.vx1; CW = A * (c.y0 - c.y1) + B * c.vy0 + E * c.vy1; }
// how far CX, CY lies outside the half
function inHalf2(sx) { const x = CX, y = CY; inHalf(sx, x, y); CO = Math.hypot(CX - x, CY - y); CX = x; CY = y; }
