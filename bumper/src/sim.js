// sim.js: bumper car physics, the round platform that shrinks, rounds and matches, and the CPU drivers
// Metres and seconds. x runs right and y runs down the screen, like the canvas. The platform centre is (0, 0) and a heading of 0 points along +x

const STEP = 1 / 120;
const COUNT = 3;          // seconds of countdown before each round
const NCARS = 4;
const R0 = 16;            // platform radius at the start of a round
const SHRINK_T = 30;      // seconds into a round before the edge starts to move in
const END_T = 2.6;        // seconds between the last fall and the next round
const FALL_T = 0.9;       // seconds a falling car takes to vanish
const CREDIT_T = 4;       // a hit up to this many seconds before a fall counts as the knock-off
// len, wid: body size. r, off: the two collision circles (radius, distance from the centre along the heading)
// vmax and acc: the motor. turn: steering rate in rad/s. grip: sideways deceleration in m/s^2. roll: coasting deceleration
// boostV: speed added by a boost, boostMax: the speed limit while it lasts (boostT s), boostCD: seconds before the next one
// rest: restitution of the rubber bumpers. stun: seconds of low grip after a hard hit, so a struck car slides
const CAR = { len: 2.5, wid: 1.7, r: 0.85, off: 0.42, vmax: 9, acc: 13, turn: 4.4, grip: 26, roll: 4, boostV: 6.5, boostMax: 15, boostT: 0.45, boostCD: 2.6, rest: 0.75, stun: 0.6, spin: 0.8 };
// CPU levels. react: seconds between decisions. err: aiming error in radians (standard deviation). edge: metres of margin kept from the rim
// plan: one of them is the champion (the last seat, with a crown and the full top speed), who looks this many seconds ahead, trying ways to go on the real physics (try_). dodge: chance of stepping out of the way of a charge. boost: chance of boosting when lined up at a decision. spd: share of the top speed it drives at
const LEVELS = [
  { name: 'Easy', react: 0.7, err: 0.5, edge: 1.2, boost: 0.07, spd: 0.67, dodge: 0 },
  { name: 'Medium', react: 0.35, err: 0.22, edge: 2.4, boost: 0.35, spd: 0.86, dodge: 0.1 },
  { name: 'Hard', react: 0.16, err: 0.09, edge: 3.4, boost: 0.7, spd: 0.96, dodge: 0.35 },
  { name: 'Expert', react: 0.16, err: 0.09, edge: 3.4, boost: 0.7, spd: 0.96, dodge: 0.35, plan: 0.6 },
];
const NAMES = ['Sparky', 'Volt', 'Fizz', 'Ziggy'];   // CPU drivers by slot
const COLORS = ['#ff3b6b', '#2ec5ff', '#ffd23f', '#7cf25a'];
const ROUND_OPTS = [2, 3];   // round wins needed: best of 3, best of 5

// ---------- the car
class Car {
  // human: 0 for a CPU car, otherwise the player number (1 or 2)
  constructor(i, name, human) {
    this.i = i; this.name = name; this.color = COLORS[i]; this.human = human; this.spd = 1;
    this.in = { x: 0, y: 0, b: false };   // the wanted direction (world axes, length 0..1) and the boost button
    this.x = this.y = this.a = this.vx = this.vy = this.w = this.ox = this.oy = this.oa = 0;
    this.speed = this.fwd = this.th = 0; this.bPrev = false; this.boostT = 0; this.cd = 0; this.stunT = 0; this.boosted = false;
    this.alive = true; this.fallT = 0; this.by = null; this.byT = 0;
    this.wins = 0; this.kos = 0; this.falls = 0;
    // CPU state: target car, seconds left on it, seconds to the next decision, aiming error, the point it drives at, a boost to press
    this.tgt = null; this.tgtT = 0; this.think = 0; this.aimErr = 0; this.wantX = 0; this.wantY = 0; this.wantB = false;
    this.px = this.py = this.pa = 0;   // the pose drawn this frame (render.js)
  }
  place(x, y, a) {
    this.x = this.ox = x; this.y = this.oy = y; this.a = this.oa = a; this.vx = this.vy = this.w = 0; this.speed = this.fwd = this.th = 0;
    this.alive = true; this.fallT = 0; this.by = null; this.byT = 0; this.boostT = this.cd = this.stunT = 0; this.bPrev = false; this.boosted = false;
    this.in.x = this.in.y = 0; this.in.b = false; this.tgt = null; this.tgtT = this.think = 0; this.wantX = this.wantY = 0; this.wantB = false; this.dodgeT = this.think0 = this.sawT = this.dx = this.dy = 0;
  }
  // one physics step. The car turns toward the wanted direction and drives forward when it faces it
  // The tyres scrub off sideways speed up to the grip limit, much less while stunned, so a hard hit makes it slide
  step(dt) {
    this.ox = this.x; this.oy = this.y; this.oa = this.a;
    if (!this.alive) {
      // falling: it drifts on and slows while render.js shrinks and fades it
      this.fallT += dt; this.x += this.vx * dt; this.y += this.vy * dt; this.vx -= this.vx * 2 * dt; this.vy -= this.vy * 2 * dt; this.a = wrapPI(this.a + this.w * dt);
      return;
    }
    const I = this.in, mag = Math.min(1, Math.hypot(I.x, I.y));
    if (mag > 0.15) { const d = wrapPI(Math.atan2(I.y, I.x) - this.a), rate = CAR.turn * dt; this.a += clamp(d, -rate, rate); }
    // spin from a hit, fading out
    this.a = wrapPI(this.a + this.w * dt); this.w -= this.w * Math.min(1, 5 * dt);
    const hx = Math.cos(this.a), hy = Math.sin(this.a), nx = -hy, ny = hx;
    let fwd = this.vx * hx + this.vy * hy, lat = this.vx * nx + this.vy * ny;
    // throttle grows as the car comes round to face the wanted direction
    const th = mag > 0.15 ? mag * clamp(((I.x * hx + I.y * hy) / mag) * 1.25, 0, 1) : 0; this.th = th;
    const vm = this.boostT > 0 ? CAR.boostMax : CAR.vmax * this.spd;
    if (th > 0.05) { if (fwd < vm) fwd += CAR.acc * th * (1 - Math.max(0, fwd) / vm) * dt; }
    else fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), CAR.roll * dt);
    if (fwd > vm) fwd -= (fwd - vm) * Math.min(1, 2.5 * dt);
    if (I.b && !this.bPrev && this.cd <= 0) { this.boostT = CAR.boostT; this.cd = CAR.boostCD; fwd = Math.max(fwd, 0) + CAR.boostV; this.boosted = true; }
    this.bPrev = I.b;
    if (this.boostT > 0) this.boostT -= dt;
    if (this.cd > 0) this.cd -= dt;
    const g = (this.stunT > 0 ? 0.22 : 1) * CAR.grip * dt; lat -= clamp(lat, -g, g);
    if (this.stunT > 0) this.stunT -= dt;
    this.vx = fwd * hx + lat * nx; this.vy = fwd * hy + lat * ny;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.fwd = fwd; this.speed = Math.hypot(this.vx, this.vy);
  }
}

// a car meeting another nose first is heavier (rubber bumper and the driver's push). A car hit on its side or tail is lighter,
// because its wheels roll or slide that way. f: 1 nose first, 0 side on, -1 tail first
const hitMass = f => f >= 0 ? 0.8 + 0.55 * f : 0.8 + 0.1 * f;

// ---------- a match: four cars, rounds until one car has `need` round wins
class Match {
  // o: { humans (0, 1 or 2), level (CPU level index), need (round wins to take the match), seed, sfx (queue events for sound and effects), count (false skips countdowns) }
  constructor(o) {
    this.humans = o.humans || 0; this.level = o.level == null ? 1 : o.level; this.need = o.need || 2; this.rnd = rng(o.seed || 1);
    this.sfx = !!o.sfx; this.noCount = o.count === false;
    this.st = new Stepper(STEP, 8); this.ev = []; this.round = 0; this.phase = 'count'; this.t = 0; this.pt = 0; this.R = R0;
    this.done = false; this.winner = null; this.roundWinner = null; this.shrinking = false;
    this.cars = [];
    for (let i = 0; i < NCARS; i++) {
      const h = i < this.humans ? i + 1 : 0, c = new Car(i, h ? (this.humans > 1 ? 'Player ' + h : 'You') : NAMES[i], h);
      c.spd = h ? 1 : LEVELS[this.level].spd; c.champ = !h && i === NCARS - 1 && !!LEVELS[this.level].plan; if (c.champ) c.spd = 1; this.cars.push(c);
    }
    this.newRound();
  }
  newRound() {
    this.round++; this.R = R0; this.phase = this.noCount ? 'play' : 'count'; this.t = this.noCount ? 0 : -COUNT; this.pt = 0; this.roundWinner = null; this.shrinking = false;
    // the cars start on a ring 9 m out, facing the middle. The spots rotate each round
    for (const c of this.cars) { const a = ((c.i + this.round - 1) % NCARS) * TAU / NCARS + TAU / 8; c.place(Math.cos(a) * 9, Math.sin(a) * 9, wrapPI(a + Math.PI)); }
  }
  update(dt) { this.st.run(dt, () => { this.tick(); }); }
  // test helper: run simulated seconds, or until the match is over
  advance(sec) { for (let k = Math.round(sec / STEP); k-- > 0 && !this.done;) this.tick(); }
  aliveCount() { let n = 0; for (const c of this.cars) if (c.alive) n++; return n; }
  tick() {
    const cars = this.cars;
    if (this.phase === 'over') return;
    if (this.phase === 'count') {
      this.t += STEP;
      if (this.t >= 0) { this.t = 0; this.phase = 'play'; if (this.sfx) this.ev.push({ k: 'go' }); }
      return;
    }
    if (this.phase === 'end') {
      // the round is decided: everyone coasts to a stop, and a car that rolls off now only falls for show
      this.pt += STEP;
      for (const c of cars) { c.in.x = c.in.y = 0; c.in.b = false; if (c.alive || c.fallT < FALL_T) c.step(STEP); }
      this.collide();
      for (const c of cars) if (c.alive && c.x * c.x + c.y * c.y > this.R * this.R) { c.alive = false; c.fallT = 0; }
      if (this.pt >= END_T) {
        const w = this.roundWinner;
        if (w && w.wins >= this.need) { this.phase = 'over'; this.done = true; this.winner = w; if (this.sfx) this.ev.push({ k: 'over', car: w }); }
        else this.newRound();
      }
      return;
    }
    this.t += STEP;
    if (this.t > SHRINK_T) {
      if (!this.shrinking) { this.shrinking = true; if (this.sfx) this.ev.push({ k: 'shrink' }); }
      this.R = Math.max(0, this.R - (0.3 + 0.025 * (this.t - SHRINK_T)) * STEP);
    }
    for (const c of cars) if (c.alive && !c.human) this.drive(c);
    for (const c of cars) {
      if (c.alive || c.fallT < FALL_T) c.step(STEP);
      if (c.boosted) { c.boosted = false; if (this.sfx) this.ev.push({ k: 'boost', car: c }); }
    }
    this.collide();
    // a car whose centre is past the rim falls. The last car to hit it gets the knock-off
    const R2 = this.R * this.R;
    for (const c of cars) {
      if (!c.alive || c.x * c.x + c.y * c.y <= R2) continue;
      c.alive = false; c.fallT = 0; c.falls++;
      const by = c.by && c.by !== c && this.t - c.byT < CREDIT_T ? c.by : null;
      if (by) by.kos++;
      if (this.sfx) this.ev.push({ k: 'fall', car: c, by });
    }
    const n = this.aliveCount();
    if (n <= 1) {
      let last = null; for (const c of cars) if (c.alive) last = c;
      this.phase = 'end'; this.pt = 0; this.roundWinner = last;
      if (last) last.wins++;
      if (this.sfx) this.ev.push({ k: 'round', car: last });
    }
  }
  // each car is two circles. Of the four circle pairs between two cars the deepest one makes the contact, so a hit gives one impulse
  collide() {
    const cars = this.cars, R2 = CAR.r * 2, off = CAR.off;
    for (let i = 0; i < NCARS; i++) {
      const A = cars[i]; if (!A.alive) continue;
      const ah = Math.cos(A.a), av = Math.sin(A.a);
      for (let j = i + 1; j < NCARS; j++) {
        const B = cars[j]; if (!B.alive) continue;
        if ((B.x - A.x) ** 2 + (B.y - A.y) ** 2 > 9) continue;
        const bh = Math.cos(B.a), bv = Math.sin(B.a);
        let pen = 0, nx = 0, ny = 0, sa = 0, sb = 0;
        for (let oa = -1; oa <= 1; oa += 2) for (let ob = -1; ob <= 1; ob += 2) {
          const dx = B.x + bh * ob * off - A.x - ah * oa * off, dy = B.y + bv * ob * off - A.y - av * oa * off, dd = Math.hypot(dx, dy);
          if (R2 - dd > pen) { pen = R2 - dd; nx = dd > 1e-6 ? dx / dd : ah; ny = dd > 1e-6 ? dy / dd : av; sa = oa; sb = ob; }
        }
        if (pen <= 0) continue;
        const ma = hitMass(ah * nx + av * ny), mb = hitMass(-(bh * nx + bv * ny)), ia = 1 / ma, ib = 1 / mb, s = pen / (ia + ib);
        A.x -= nx * s * ia; A.y -= ny * s * ia; B.x += nx * s * ib; B.y += ny * s * ib;
        const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel >= 0) continue;
        const jn = -(1 + CAR.rest) * rel / (ia + ib), dva = jn * ia, dvb = jn * ib;
        A.vx -= dva * nx; A.vy -= dva * ny; B.vx += dvb * nx; B.vy += dvb * ny;
        // an impulse off the centre line spins the car: torque is the cross product of the contact point and the impulse
        const cax = ah * sa * off + nx * CAR.r, cay = av * sa * off + ny * CAR.r, cbx = bh * sb * off - nx * CAR.r, cby = bv * sb * off - ny * CAR.r;
        A.w = clamp(A.w - (cax * ny - cay * nx) * dva * CAR.spin, -8, 8);
        B.w = clamp(B.w + (cbx * ny - cby * nx) * dvb * CAR.spin, -8, 8);
        if (dva > 2.5) A.stunT = Math.max(A.stunT, CAR.stun * Math.min(1, dva / 8));
        if (dvb > 2.5) B.stunT = Math.max(B.stunT, CAR.stun * Math.min(1, dvb / 8));
        // credit for a later fall goes to the car that shoved this one
        if (dvb > 1.5) { B.by = A; B.byT = this.t; }
        if (dva > 1.5) { A.by = B; A.byT = this.t; }
        if (this.sfx && -rel > 1.5) this.ev.push({ k: 'bump', v: -rel, x: A.x + cax, y: A.y + cay, a: A, b: B });
      }
    }
  }
  // the CPU driver. Every `react` seconds it picks a target and a point to drive at, with an aiming error
  // Every step it checks the rim and turns for the middle when it would run off
  drive(c) {
    const lv = LEVELS[this.level], I = c.in, R = this.R, r = this.rnd;
    c.think -= STEP; c.tgtT -= STEP;
    if (c.think <= 0) {
      c.think = c.think0 = lv.react * (0.7 + 0.6 * r());
      c.aimErr = c.aimErr * 0.75 + gaussOf(r) * lv.err * 0.66;   // it wanders, so the car weaves a little and never twitches
      // target: close, near the rim, or leading the match. Keep the same one for a while
      if (!c.tgt || !c.tgt.alive || c.tgtT <= 0) {
        let best = Infinity, top = 0; c.tgt = null;
        for (const q of this.cars) if (q.wins > top) top = q.wins;
        for (const q of this.cars) {
          if (q === c || !q.alive) continue;
          const sc = Math.hypot(q.x - c.x, q.y - c.y) - 6 * Math.hypot(q.x, q.y) / Math.max(R, 1) - (top && q.wins === top ? 3 : 0) + r() * 3;
          if (sc < best) { best = sc; c.tgt = q; }
        }
        c.tgtT = 1.5 + r() * 1.5;
      }
      const T = c.tgt;
      if (T) {
        const dx = T.x - c.x, dy = T.y - c.y, dist = Math.hypot(dx, dy), lead = clamp(dist / (c.speed + 5), 0, 1.2);
        const tx = T.x + T.vx * lead, ty = T.y + T.vy * lead, tr = Math.hypot(tx, ty);
        // hit it from the middle side, so the shove points at the rim
        const ux = tr > 0.5 ? tx / tr : dx / Math.max(dist, 0.01), uy = tr > 0.5 ? ty / tr : dy / Math.max(dist, 0.01);
        const back = dist > 5 ? Math.min(3.5, dist * 0.35) : -1;
        let ax = tx - ux * back, ay = ty - uy * back;
        const am = Math.hypot(ax, ay), lim = Math.max(R - 1.5, 0.5);
        if (am > lim) { ax *= lim / am; ay *= lim / am; }
        // the aiming error turns the line from the car to the aim point
        const ex = ax - c.x, ey = ay - c.y, ce = Math.cos(c.aimErr), se = Math.sin(c.aimErr);
        c.wantX = c.x + ex * ce - ey * se; c.wantY = c.y + ex * se + ey * ce;
        // boost when lined up, in range, and not pointed off the platform
        const hx = Math.cos(c.a), hy = Math.sin(c.a), lined = (dx * hx + dy * hy) / Math.max(dist, 0.01) > 0.98;
        const fx = c.x + hx * Math.min(dist, 6), fy = c.y + hy * Math.min(dist, 6);
        c.wantB = lined && dist > 2.5 && dist < 8 && c.cd <= 0 && fx * fx + fy * fy < (R - 1) * (R - 1) && r() < lv.boost;
      } else { c.wantX = 0; c.wantY = 0; c.wantB = false; }
    }
    // somebody charging at it: seen at a decision, stepped aside from until they are past. Better drivers notice more often
    if (c.dodgeT > 0) c.dodgeT -= STEP;
    if (c.think > lv.react * 0.3 && c.dodgeT <= 0 && c.sawT !== c.think0) {
      c.sawT = c.think0;
      for (const q of this.cars) {
        if (q === c || !q.alive || q.speed < 7) continue; const dx = c.x - q.x, dy = c.y - q.y, d = Math.hypot(dx, dy), v = ((q.vx - c.vx) * dx + (q.vy - c.vy) * dy) / Math.max(d, 0.01), miss = Math.abs(q.vx * dy - q.vy * dx) / q.speed;
        if (d > 7 || v < 5 || d / v > 0.8 || miss > 2 || Math.hypot(c.x, c.y) < R * 0.3) continue;
        if (r() < lv.dodge) { const s = c.x * -q.vy + c.y * q.vx < 0 ? 1 : -1; c.dodgeT = 0.45; c.dx = -q.vy / q.speed * s; c.dy = q.vx / q.speed * s; }   // across its path, on the side of the middle
        break;
      }
    }
    let wx = c.wantX - c.x, wy = c.wantY - c.y; if (c.dodgeT > 0) { wx = c.dx; wy = c.dy; }
    // the rim: if the spot 0.5 s ahead is inside the margin and the car is moving outward, head for the middle
    // A target right in front is ignored here, because the hit will stop the car, unless the rim is very close
    const d = Math.hypot(c.x, c.y), lx = c.x + c.vx * 0.5, ly = c.y + c.vy * 0.5, vr = (c.x * c.vx + c.y * c.vy) / Math.max(d, 0.01);
    const T = c.tgt, hx = Math.cos(c.a), hy = Math.sin(c.a);
    let blocked = false;
    if (T && T.alive) { const tdx = T.x - c.x, tdy = T.y - c.y, td = Math.hypot(tdx, tdy); blocked = td < 3.2 && tdx * hx + tdy * hy > 0.7 * td; }
    const margin = Math.max(R - lv.edge, 0);
    if ((Math.hypot(lx, ly) > margin && vr > 0 && (!blocked || d > R - 1.2)) || d > margin + 0.5 * lv.edge) { wx = -c.x; wy = -c.y; c.wantB = false; }
    if (lv.plan && c.champ) { if (c.planT <= 0 || c.planT == null) { c.planT = 0.36; this.try_(c, lv, wx, wy); } c.planT -= STEP; wx = c.px_; wy = c.py_; c.wantB = c.pb_; c.pb_ = false; }
    const m = Math.hypot(wx, wy);
    if (m > 0.01) { I.x = wx / m; I.y = wy / m; } else { I.x = I.y = 0; }
    I.b = c.wantB; c.wantB = false;
  }
  // looks a second ahead: the car tries its own idea, the way it is going now and seven others, with and without a boost, while the rest hold their line,
  // and takes the one that leaves the others nearest the rim and itself furthest from it
  try_(c, lv, wx, wy) {
    const W_ = this.shadow || (this.shadow = { cars: this.cars.map(q => new Car(q.i, '', 0)), sfx: false, t: 0, collide: this.collide }), H = 1 / 40, n = Math.round(lv.plan / H), R = Math.max(0.5, this.R - (this.shrinking ? 0.5 : 0)), a0 = Math.atan2(wy, wx); let best = -1e9;
    for (let k = 0; k < 18; k++) {
      const boost = k & 1, j = k >> 1; if (boost && c.cd > 0) continue; const a = j === 0 ? a0 : j === 1 ? Math.atan2(c.in.y, c.in.x) : a0 + (j - 1) * TAU / 8;
      for (let i = 0; i < NCARS; i++) { const p = W_.cars[i], q = this.cars[i]; p.x = q.x; p.y = q.y; p.a = q.a; p.vx = q.vx; p.vy = q.vy; p.w = q.w; p.boostT = q.boostT; p.cd = q.cd; p.stunT = q.stunT; p.bPrev = true; p.spd = q.spd; p.alive = q.alive; p.fallT = 9; p.speed = q.speed; p.fwd = q.fwd; p.by = null; p.in.x = q.in.x; p.in.y = q.in.y; p.in.b = false; }
      const me = W_.cars[c.i]; me.in.x = Math.cos(a); me.in.y = Math.sin(a); me.in.b = !!boost; me.bPrev = !boost; let v = j === 1 ? 0.12 : j ? 0 : 0.06; if (boost) v -= 0.25;
      for (let t = 0; t < n; t++) { for (const p of W_.cars) if (p.alive) p.step(H); W_.collide(); for (const p of W_.cars) if (p.alive && p.x * p.x + p.y * p.y > R * R) { p.alive = false; v += p === me ? -8 : p.by === me ? 3.2 : 0.6; } if (!me.alive) break; }
      for (const p of W_.cars) { if (!p.alive) continue; const d = Math.hypot(p.x, p.y), out = clamp((d + (p.x * p.vx + p.y * p.vy) / Math.max(d, 0.1) * 0.25) / R, 0, 1.2) ** 3; v += p === me ? -1.5 * out : (p.by === me ? 1.1 : 0.35) * out; }
      if (v > best) { best = v; c.px_ = Math.cos(a); c.py_ = Math.sin(a); c.pb_ = !!boost; }
    }
  }
  // final standings: round wins, then knock-offs, then fewest falls
  standings() { return this.cars.slice().sort((a, b) => b.wins - a.wins || b.kos - a.kos || a.falls - b.falls); }
}
