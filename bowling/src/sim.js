// sim.js: lane geometry, ball and pin physics, scoring and the CPU bowler
// Units are metres and seconds. x runs from the foul line (0) toward the pins, y across the lane (+ is right), z is up

const L = {
  len: 18.29,    // foul line to the head pin
  hw: 0.527,     // half the lane width
  gut: 0.235,    // gutter width
  oil: 11.5,     // end of the oil pattern: the ball skids before this and hooks after
  deck: 17.75,   // start of the pin deck
  pit: 19.45,    // pins and balls past this drop into the pit
  back: 20.3,    // back wall
  ballR: 0.108, ballM: 6.5,
  pinR: 0.06, pinH: 0.381, pinM: 1.55,
  startX: -0.35, // where the ball is released
};
const STEP = 1 / 240;
const HOOK = 1.05;      // lateral acceleration per unit of spin on the dry back end
const SPEED = [5.6, 3.6]; // release speed = SPEED[0] + power * SPEED[1]

// pin spots, numbered 1 to 10 as usual: 1 at the front, 7 back left, 10 back right
const SPOTS = [];
for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) SPOTS.push([L.len + r * 0.2639, (k * 2 - r) * 0.1524]);
// spots closer than 0.32 m are neighbours (used to call splits)
const NEAR = SPOTS.map((a, i) => SPOTS.map((b, j) => i !== j && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.32));

function speedFor(power) { return SPEED[0] + clamp(power, 0, 1) * SPEED[1]; }
function oilF(x) { return x < L.oil - 1 ? 0.12 : x > L.oil + 1 ? 1 : lerp(0.12, 1, (x - L.oil + 1) / 2); }

// ---------- one throw: the ball and the rack
class Lane {
  constructor() { this.pins = SPOTS.map((s, i) => ({ i, x: s[0], y: s[1], state: 'up', vx: 0, vy: 0, dx: 1, dy: 0, tilt: 0, tv: 0, om: 0, wob: 0, wobT: 0, fallP: 0, z: 0 })); this.ball = null; this.t = 0; this.events = []; }
  // standing: array of 10 booleans. Fallen pins are swept away
  rack(standing) {
    for (const p of this.pins) {
      const s = SPOTS[p.i];
      Object.assign(p, { x: s[0], y: s[1], vx: 0, vy: 0, tilt: 0, tv: 0, om: 0, wob: 0, wobT: 0, fallP: 0, z: 0, state: standing[p.i] ? 'up' : 'gone' });
    }
    this.ball = null; this.t = 0; this.settleT = 0;
  }
  standing() { return this.pins.map(p => p.state === 'up' || p.state === 'wobble'); }
  throwBall(y0, ang, spin, power) {
    const v = speedFor(power);
    this.ball = { x: L.startX, y: y0, z: L.ballR, vx: v * Math.cos(ang), vy: v * Math.sin(ang), spin, rot: 0, gutter: 0, hit: false, done: false, pz: 0, maxX: L.startX };
    this.t = 0; this.settleT = 0; this.firstHit = null;
  }
  // advance by one STEP. Returns true while anything is still moving
  step() {
    const dt = STEP, b = this.ball; this.t += dt;
    let moving = false;
    if (b && !b.done) { moving = true; this.ballStep(b, dt); }
    for (const p of this.pins) if (p.state !== 'up' && p.state !== 'gone') { this.pinStep(p, dt); moving = true; }
    if (b && !b.done && !b.gutter) for (const p of this.pins) if (p.state !== 'gone') this.ballPin(b, p);
    for (const a of this.pins) {
      if (a.state !== 'fall' && a.state !== 'down') continue;
      if (Math.abs(a.vx) + Math.abs(a.vy) + Math.abs(a.tv) < 0.02) continue;
      for (const c of this.pins) if (c !== a && c.state !== 'gone') this.pinPin(a, c);
    }
    return moving;
  }
  ballStep(b, dt) {
    const sp = Math.hypot(b.vx, b.vy);
    if (b.gutter) {
      // in the gutter: roll down the channel, no more pins
      const gy = b.gutter * (L.hw + L.gut * 0.5);
      b.y = lerp(b.y, gy, 1 - Math.exp(-dt * 18)); b.vy = 0; b.z = lerp(b.z, L.ballR - 0.07, 1 - Math.exp(-dt * 14));
      b.vx = Math.max(0, b.vx - 0.2 * dt);
    } else {
      const f = oilF(b.x);
      // the hook: sideways pull from the spin, strongest on the dry back end. Spin wears off after the first pin
      if (b.x < L.pit) b.vy += HOOK * b.spin * f * dt;
      const dec = (0.1 + 0.25 * f) * dt;
      if (sp > dec) { b.vx -= b.vx / sp * dec; b.vy -= b.vy / sp * dec; }
      if (Math.abs(b.y) > L.hw && b.x < L.pit) { b.gutter = Math.sign(b.y); if (!b.hit) this.events.push({ k: 'gutter' }); }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.rot += Math.hypot(b.vx, b.vy) * dt / L.ballR;
    b.maxX = Math.max(b.maxX, b.x);
    // past the deck the ball drops into the pit
    if (b.x > L.pit) b.z = Math.max(-0.3, b.z - b.vx * dt * 0.9);
    if (b.x > L.pit + 0.25 || b.vx < 0.05) { b.done = true; this.events.push({ k: 'pit' }); }
  }
  // a toppling pin is a rod pivoting on its base. Lying pins slide, spin and bounce off the kickbacks
  pinStep(p, dt) {
    if (p.state === 'wobble') {
      p.wobT -= dt; p.wob = Math.sin(p.wobT * 26) * 0.09 * Math.min(1, p.wobT * 2.5);
      if (p.wobT <= 0) { p.wob = 0; if (p.fallP) this.fall(p, p.dx * 0.3, p.dy * 0.3); else p.state = 'up'; }
      return;
    }
    if (p.state === 'fall') {
      p.tv += 38 * Math.sin(Math.max(p.tilt, 0.05)) * dt; p.tilt += p.tv * dt;
      if (p.tilt >= Math.PI / 2) { p.tilt = Math.PI / 2; p.state = 'down'; p.tv = 0; this.events.push({ k: 'clack', v: 1 }); }
    }
    const sp = Math.hypot(p.vx, p.vy), fr = (p.state === 'down' ? 2.2 : 1.2) * dt;
    if (sp > fr) { p.vx -= p.vx / sp * fr; p.vy -= p.vy / sp * fr; } else { p.vx = p.vy = 0; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.om) { const a = p.om * dt, c = Math.cos(a), s = Math.sin(a), dx = p.dx * c - p.dy * s; p.dy = p.dx * s + p.dy * c; p.dx = dx; p.om *= 1 - 1.5 * dt; }
    // kickbacks: the side walls of the pin deck
    const wall = L.hw + L.gut - 0.02;
    if (p.x > L.deck - 0.5 && Math.abs(p.y) > wall) { p.y = Math.sign(p.y) * wall; if (p.vy * p.y > 0) { p.vy *= -0.55; this.events.push({ k: 'clack', v: Math.abs(p.vy) }); } }
    if (p.x > L.pit) { p.state = 'gone'; }
  }
  fall(p, vx, vy) {
    const sp = Math.hypot(vx, vy);
    p.state = 'fall'; p.vx = vx * 0.9; p.vy = vy * 0.9;
    if (sp > 0.01) { p.dx = vx / sp; p.dy = vy / sp; } else { const a = rnd(0, TAU); p.dx = Math.cos(a); p.dy = Math.sin(a); }
    p.tilt = Math.max(p.tilt, 0.08); p.tv = 1.5 + sp * 2.2; p.om = rnd(-4, 4) * Math.min(1, sp);
  }
  // a standing pin takes a knock of speed dv: hard knocks topple it, soft ones make it wobble and maybe fall
  knock(p, dvx, dvy) {
    const dv = Math.hypot(dvx, dvy);
    if (p.state === 'wobble') { if (dv > 0.12) { p.fallP = 1; p.dx = dvx / dv; p.dy = dvy / dv; p.wobT = Math.min(p.wobT, 0.12); } return; }
    if (dv > 0.5) { this.fall(p, dvx, dvy); this.events.push({ k: 'pin', v: dv }); }
    else if (dv > 0.1) { p.state = 'wobble'; p.wobT = rnd(0.5, 0.95); p.fallP = Math.random() < (dv - 0.1) / 0.4 ? 1 : 0; p.dx = dvx / dv; p.dy = dvy / dv; this.events.push({ k: 'pin', v: dv * 0.5 }); }
  }
  // nearest point of a pin's body to (x, y): a circle when standing, a segment once it tips
  pinPoint(p, x, y) {
    if (p.state === 'up' || p.state === 'wobble') return [p.x, p.y, 0];
    const len = L.pinH * Math.sin(p.tilt) * 0.92, ex = p.dx * len, ey = p.dy * len;
    const t = clamp(((x - p.x) * ex + (y - p.y) * ey) / (len * len || 1), 0, 1);
    return [p.x + ex * t, p.y + ey * t, t];
  }
  ballPin(b, p) {
    const [cx, cy, t] = this.pinPoint(p, b.x, b.y);
    const dx = cx - b.x, dy = cy - b.y, d = Math.hypot(dx, dy), R = L.ballR + (p.state === 'up' || p.state === 'wobble' ? L.pinR : 0.045);
    if (d >= R || d < 1e-6) return;
    const nx = dx / d, ny = dy / d;
    const pvx = p.state === 'up' || p.state === 'wobble' ? 0 : p.vx, pvy = p.state === 'up' || p.state === 'wobble' ? 0 : p.vy;
    const vrel = (pvx - b.vx) * nx + (pvy - b.vy) * ny;
    if (vrel >= 0) return;
    const J = -(1 + 0.55) * vrel / (1 / L.ballM + 1 / L.pinM);
    b.vx -= J / L.ballM * nx; b.vy -= J / L.ballM * ny;
    if (!b.hit) { b.hit = true; this.firstHit = p.i; b.spin *= 0.5; }
    // pins fly off a little to the side of the line of centres, which spreads the action
    const side = (Math.random() - 0.5) * 0.25, kx = nx - ny * side, ky = ny + nx * side;
    const dvx = J / L.pinM * kx, dvy = J / L.pinM * ky;
    if (p.state === 'up' || p.state === 'wobble') this.knock(p, dvx, dvy);
    else { p.vx += dvx * 0.8; p.vy += dvy * 0.8; p.om += (Math.random() - 0.5) * 6; }
    // separate
    const push = R - d; b.x -= nx * push * 0.3; b.y -= ny * push * 0.3;
    if (p.state !== 'up' && p.state !== 'wobble') { p.x += nx * push * 0.7; p.y += ny * push * 0.7; }
  }
  // a moving (falling or lying) pin a meets pin c
  pinPin(a, c) {
    const cUp = c.state === 'up' || c.state === 'wobble';
    const [ax, ay, t] = this.pinPoint(a, c.x, c.y);
    let cx = c.x, cy = c.y;
    if (!cUp) { const q = this.pinPoint(c, ax, ay); cx = q[0]; cy = q[1]; }
    const dx = cx - ax, dy = cy - ay, d = Math.hypot(dx, dy), R = cUp ? 0.045 + L.pinR : 0.09;
    if (d >= R || d < 1e-6) return;
    const nx = dx / d, ny = dy / d;
    // speed of the contact point: the base slides and the body sweeps as it topples
    const sw = a.state === 'fall' ? t * L.pinH * Math.cos(a.tilt) * a.tv : 0;
    const avx = a.vx + a.dx * sw, avy = a.vy + a.dy * sw;
    const cvx = cUp ? 0 : c.vx, cvy = cUp ? 0 : c.vy;
    const vrel = (cvx - avx) * nx + (cvy - avy) * ny;
    if (vrel >= 0) return;
    const J = -(1 + 0.5) * vrel / 2;
    if (cUp) this.knock(c, J * nx * 1.1, J * ny * 1.1);
    else { c.vx += J * nx; c.vy += J * ny; this.events.push({ k: 'clack', v: J }); }
    a.vx -= J * nx * 0.7; a.vy -= J * ny * 0.7; if (a.state === 'fall') a.tv *= 0.85;
    if (!cUp) { const push = (R - d) * 0.5; c.x += nx * push; c.y += ny * push; a.x -= nx * push; a.y -= ny * push; }
  }
  // the throw is over when the ball has gone and every pin has stopped
  settled() {
    const b = this.ball; if (!b || !b.done) return false;
    for (const p of this.pins) {
      if (p.state === 'wobble' || p.state === 'fall') return false;
      if (p.state === 'down' && Math.hypot(p.vx, p.vy) > 0.03) return false;
    }
    return true;
  }
  // ball-only flight, for the CPU's aim and the aiming guide. Returns the path as [x, y] pairs
  static path(y0, ang, spin, power, toX = L.len, every = 24) {
    const v = speedFor(power); let x = L.startX, y = y0, vx = v * Math.cos(ang), vy = v * Math.sin(ang);
    const out = [[x, y]]; let i = 0, gut = false;
    while (x < toX && i < 240 * 8) {
      const f = oilF(x); vy += HOOK * spin * f * STEP;
      const sp = Math.hypot(vx, vy), dec = (0.1 + 0.25 * f) * STEP; vx -= vx / sp * dec; vy -= vy / sp * dec;
      x += vx * STEP; y += vy * STEP; i++;
      if (Math.abs(y) > L.hw) { gut = true; break; }
      if (i % every === 0) out.push([x, y]);
    }
    out.push([x, y]); out.gutter = gut; out.y = y;
    return out;
  }
}

// ---------- scoring
// rolls: pins knocked by each ball, in order. Returns per-frame marks and running totals (null until known)
function scoreCard(rolls) {
  const frames = []; let i = 0, total = 0;
  for (let f = 0; f < 10; f++) {
    const fr = { marks: [], total: null };
    if (i >= rolls.length) { frames.push(fr); continue; }
    if (f < 9) {
      if (rolls[i] === 10) {
        fr.marks = ['', 'X'];
        if (rolls.length > i + 2) { total += 10 + rolls[i + 1] + rolls[i + 2]; fr.total = total; }
        i += 1;
      } else {
        const a = rolls[i], b = rolls[i + 1];
        fr.marks = [a ? String(a) : '-'];
        if (b != null) {
          fr.marks.push(a + b === 10 ? '/' : b ? String(b) : '-');
          if (a + b === 10) { if (rolls.length > i + 2) { total += 10 + rolls[i + 2]; fr.total = total; } }
          else { total += a + b; fr.total = total; }
        }
        i += 2;
      }
    } else {
      const r = rolls.slice(i, i + 3);
      let prev = null, fresh = true;
      for (let k = 0; k < r.length; k++) {
        const v = r[k];
        if (fresh && v === 10) { fr.marks.push('X'); prev = null; fresh = true; }
        else if (!fresh && prev + v === 10) { fr.marks.push('/'); prev = null; fresh = true; }
        else { fr.marks.push(v ? String(v) : '-'); if (fresh) { prev = v; fresh = false; } else { prev = null; fresh = true; } }
      }
      const st = frameState(rolls);
      if (st.done) { total += r.reduce((s, v) => s + v, 0); fr.total = total; }
      i += r.length;
    }
    frames.push(fr);
  }
  return { frames, total };
}
// where a player is: frame 0-9, ball within the frame, whether the next ball gets a full rack, and done
function frameState(rolls) {
  let i = 0;
  for (let f = 0; f < 9; f++) {
    if (i >= rolls.length) return { frame: f, ball: 0, fresh: true, done: false };
    if (rolls[i] === 10) { i += 1; continue; }
    if (i + 1 >= rolls.length) return { frame: f, ball: 1, fresh: false, done: false };
    i += 2;
  }
  const r = rolls.slice(i);
  if (r.length === 0) return { frame: 9, ball: 0, fresh: true, done: false };
  if (r.length === 1) return { frame: 9, ball: 1, fresh: r[0] === 10, done: false };
  if (r.length === 2) {
    const bonus = r[0] === 10 || r[0] + r[1] === 10;
    if (!bonus) return { frame: 9, ball: 2, fresh: false, done: true };
    const fresh = (r[0] === 10 && r[1] === 10) || (r[0] !== 10 && r[0] + r[1] === 10);
    return { frame: 9, ball: 2, fresh, done: false };
  }
  return { frame: 9, ball: 3, fresh: false, done: true };
}
// split: the head pin is down and the standing pins fall into separate groups
function isSplit(standing) {
  if (standing[0]) return false;
  const up = standing.map((s, i) => s ? i : -1).filter(i => i >= 0);
  if (up.length < 2) return false;
  const seen = new Set([up[0]]), st = [up[0]];
  while (st.length) { const a = st.pop(); for (const b of up) if (!seen.has(b) && NEAR[a][b]) { seen.add(b); st.push(b); } }
  return seen.size < up.length;
}

// ---------- CPU bowler
const CPU_LEVELS = [
  { name: 'Easy', aim: 0.0145, pow: 0.2, spin: 0.25, hook: 0.25 },
  { name: 'Medium', aim: 0.0055, pow: 0.09, spin: 0.14, hook: 0.55 },
  { name: 'Hard', aim: 0.0009, pow: 0.018, spin: 0.025, hook: 0.8 },
  { name: 'Expert', aim: 0.0003, pow: 0.008, spin: 0.01, hook: 0.6, pocket: 0.08, look: 2 },   // look: tries out lines at a split in its head
];
// pick a line for the standing pins. Returns {y0, ang, spin, power} before the human-like error is added
let Head = null;
function cpuPlan(standing, level, hand, at) {
  const lv = CPU_LEVELS[level], full = standing.every(Boolean);
  const spin = full ? lv.hook * hand : lv.hook * hand * 0.4;
  let ty;
  if (full) ty = -Math.sign(spin || hand) * (lv.pocket || 0.065); // the pocket: just off the head pin, on the side the ball curves in from
  else {
    // spares: aim through the front-most standing pins, weighted toward the middle of the group
    let sx = 0, sy = 0, n = 0, front = 99;
    for (let i = 0; i < 10; i++) if (standing[i]) front = Math.min(front, SPOTS[i][0]);
    for (let i = 0; i < 10; i++) if (standing[i]) { const w = SPOTS[i][0] - front < 0.3 ? 2 : 1; sy += SPOTS[i][1] * w; n += w; }
    ty = n ? sy / n : 0;
  }
  if (at !== undefined) ty = at;
  const power = 0.72;
  // start across the lane from the target (cross-lane spares), and on the outside of the curve
  const y0 = clamp(-ty * 0.5 - spin * 0.35, -0.4, 0.4);
  // solve the angle so the ball arrives at ty: where it ends up (or gutters) grows with the angle, so bisect
  let lo = -0.09, hi = 0.09;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2, p = Lane.path(y0, m, spin, power, L.len, 9999); if (p.y > ty) hi = m; else lo = m; }
  const plan = { y0, ang: (lo + hi) / 2, spin, power }, left = standing.filter(Boolean).length; if (full || at !== undefined || !lv.look || left < 2) return plan;
  // two pins or more: past each side of every pin and through the middle, whichever leaves the least standing
  if (!Head) Head = new Lane(); let best = plan, bn = -1; const ys = [ty]; for (let i = 0; i < 10; i++) if (standing[i]) for (const o of [-0.09, 0.09]) { const y = SPOTS[i][1] + o; if (Math.abs(y) < 0.5 && ys.length < 9 && !ys.some(q => Math.abs(q - y) < 0.03)) ys.push(y); }
  for (const y of ys) {
    const q = y === ty ? plan : cpuPlan(standing, level, hand, y); let n = 0;
    for (let k = 0; k < lv.look; k++) { Head.rack(standing); Head.throwBall(q.y0, q.ang, q.spin, q.power); while (!Head.settled() && Head.t < 10) Head.step(); Head.events.length = 0; const d = left - Head.standing().filter(Boolean).length; n += d + (d === left ? 1 : 0); }
    if (n > bn) { bn = n; best = q; }
  }
  return best;
}
function cpuThrow(standing, level, hand) {
  const lv = CPU_LEVELS[level], pl = cpuPlan(standing, level, hand);
  return { y0: pl.y0, ang: pl.ang + gauss() * lv.aim, spin: clamp(pl.spin + gauss() * lv.spin * 0.5, -1, 1), power: clamp(pl.power + gauss() * lv.pow, 0.2, 1) };
}
