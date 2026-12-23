// sim.js: sumo. Two wrestlers in a ring: walking, shoves, charges, sidesteps, throws, balance and breath, and a CPU that plays through the same buttons
// Metres and seconds, no DOM. The ring is a circle round (0, 0). y runs down the screen
const STEP = 1 / 120, RING = 2.35, BODY = 0.5, REACH = 1.24;
const WALK = 2.0, ACC = 15, DRAG = 6.5;
const SHOVE = { t: 0.13, v: 2.6, push: 3.7, bal: 0.062, sta: 0.12, cool: 0.24 }, CHARGE = { min: 0.22, full: 0.75, t: 0.36, v: 5.4, push: 7.4, bal: 0.2, sta: 0.24 }, STEPS = { t: 0.25, v: 4.9, sta: 0.2, cool: 0.55 }, THROW = { t: 0.34, at: 0.32, sta: 0.2 };
// react s. dodge, throw, charge: how often it takes the chance. wit: how well it keeps off the edge. press: shoves per second. power: of a shove. esc: sidesteps per second at the edge
const TAP = 0.06;   // a shove goes off when the button comes up: a CPU's tap lasts as long as a person's, or it would always land first
const LEVELS = [{ name: 'Easy', react: 0.42, dodge: 0.12, throw: 0.3, charge: 0.25, wit: 0.35, press: 1.95, power: 0.88 }, { name: 'Medium', react: 0.27, dodge: 0.38, throw: 0.65, charge: 0.45, wit: 0.7, press: 3, power: 1.02 }, { name: 'Hard', react: 0.17, dodge: 0.7, throw: 0.95, charge: 0.55, wit: 1, press: 4, power: 1.12 }, { name: 'Expert', react: 0.12, dodge: 0.85, throw: 1, charge: 0.35, wit: 1, press: 5, power: 1.5, esc: 4 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false });
class Wrestler {
  constructor(team) { this.team = team; this.i = 0; this.in = blank(); this.reset(); }
  reset() { this.x = this.team ? 0.85 : -0.85; this.y = 0; this.vx = this.vy = 0; this.h = this.team ? Math.PI : 0; this.bal = 1; this.sta = 1; this.st = 'free'; this.t = 0; this.cool = 0; this.ch = 0; this.dx = this.dy = 0; this.pow = 0; this.kx = this.ky = 0; this.landed = false; this.hurt = 0; this.brain = null; this.quick = 0; }
  place(x, y) { this.x = x; this.y = y; this.vx = this.vy = 0; }
  go(st) { this.st = st; this.t = 0; }
}
class Match {
  // o: { humans: [team, ...], level, levels, need: bouts to win, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.rnd = rng(o.seed || 1); this.ev = []; this.pl = [new Wrestler(0), new Wrestler(1)]; this.ctl = o.humans.map((team, i) => ({ n: i + 1, team, cur: this.pl[team], in: typeof newIn === 'function' ? newIn() : blank() })); this.score = [0, 0]; this.need = o.need || 3; this.t = 0; this.winner = -1; this.ways = [{}, {}]; this.last = 0; this.how = ''; this.ready();
  }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  ready() { for (const P of this.pl) P.reset(); this.clock = 0; this.off = 1.5 + this.rnd() * 0.8; this.go('ready'); }
  human(P) { return this.ctl.find(c => c.cur === P); }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP; if (this.phase === 'over') return; const [A, B] = this.pl;
    if (this.phase === 'ready') { if (this.pt >= this.off) { this.go('live'); this.emit('go'); for (const P of this.pl) P.quick = 0.3; } return; }
    if (this.phase === 'fell') { for (const P of this.pl) { P.t += STEP; const f = Math.exp(-5 * STEP); P.vx *= f; P.vy *= f; P.x += P.vx * STEP; P.y += P.vy * STEP; } if (this.pt > 2.3) { if (this.score[this.last] >= this.need) { this.winner = this.last; this.go('over'); this.emit('over', { t: this.winner }); } else { this.ready(); this.emit('next'); } } return; }
    this.clock += STEP; for (const P of this.pl) { const c = this.human(P), O = this.pl[1 - P.team]; if (c) Object.assign(P.in, c.in); else if (!this.off0) this.think(P, O); else Object.assign(P.in, blank()); }
    for (const P of this.pl) this.act(P, this.pl[1 - P.team]); this.bodies(A, B); for (const P of this.pl) if (this.phase === 'live' && Math.hypot(P.x, P.y) > RING) { this.lose(P, this.pl[1 - P.team].landedAt > this.t - 1.2 ? 'charge' : 'out'); }
  }
  // ---------- what a wrestler does with the buttons
  act(P, O) {
    const I = P.in, dx = O.x - P.x, dy = O.y - P.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d; P.t += STEP; P.cool = Math.max(0, P.cool - STEP); P.hurt = Math.max(0, P.hurt - STEP); P.quick = Math.max(0, P.quick - STEP); let wx = 0, wy = 0, top = WALK * (0.55 + 0.45 * P.sta);
    if (P.st === 'free' || P.st === 'load') { let a = Math.atan2(ny, nx) - P.h; while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; P.h += a * Math.min(1, STEP * 11); }
    if (P.st === 'free') {
      wx = I.x; wy = I.y; if (I.ap && P.cool <= 0) { P.go('load'); P.ch = 0; } else if (I.bp && P.cool <= 0) { const lat = I.x * -ny + I.y * nx; if (d < REACH && Math.abs(lat) < 0.45) this.grab(P); else this.dodge(P, nx, ny, lat); } if (P.st === 'free') { P.sta = Math.min(1, P.sta + STEP * 0.3); if (P.hurt <= 0) P.bal = Math.min(1, P.bal + STEP * 0.17 * Math.max(0, 1 - this.clock / 40)); }
    } else if (P.st === 'load') {
      wx = I.x * 0.3; wy = I.y * 0.3; P.ch += STEP; if (I.bp) { P.go('free'); P.cool = 0.1; } else if (!I.a) { const full = P.ch >= CHARGE.min, u = clamp((P.ch - CHARGE.min) / (CHARGE.full - CHARGE.min), 0, 1), fire = P.quick > 0 && P.ch < 0.3; let ax = nx, ay = ny; if (I.x || I.y) { const m = Math.hypot(I.x, I.y), dot = (I.x * nx + I.y * ny) / m; if (dot > 0.2) { ax = nx * 0.8 + I.x / m * 0.2; ay = ny * 0.8 + I.y / m * 0.2; } } P.dx = ax; P.dy = ay; P.landed = false; if (full || fire) { P.pow = fire ? 0.75 : 0.45 + u * 0.55; P.go('charge'); P.sta = Math.max(0, P.sta - CHARGE.sta * P.pow); this.emit('charge', { P }); } else { P.go('shove'); P.sta = Math.max(0, P.sta - SHOVE.sta); this.emit('shove', { P }); } }
    } else if (P.st === 'shove' || P.st === 'charge') {
      const K = P.st === 'shove' ? SHOVE : CHARGE, v = K.v * (P.st === 'charge' ? 0.7 + 0.3 * P.pow : 1); if (!P.landed) { const e = Math.min(1, STEP * (P.st === 'charge' ? 26 : 60)); P.vx += (P.dx * v - P.vx) * e; P.vy += (P.dy * v - P.vy) * e; } if (!P.landed && d < BODY * 2 + 0.12 && O.st !== 'step') this.hit(P, O, K, nx, ny); if (P.t >= K.t) { if (!P.landed && P.st === 'charge') { P.go('stun'); P.len = 0.62; P.bal = Math.max(0.1, P.bal - 0.24); this.emit('miss', { P }); } else { P.cool = K.cool || 0.35; P.go('free'); } }
    } else if (P.st === 'step') { if (P.t < STEPS.t) { P.vx += (P.dx * STEPS.v - P.vx) * STEP * 55; P.vy += (P.dy * STEPS.v - P.vy) * STEP * 55; } else { P.go('free'); P.cool = 0.12; P.vx *= 0.3; P.vy *= 0.3; }
    } else if (P.st === 'stun') { if (P.t > P.len) P.go('free');
    } else if (P.st === 'throw') { if (P.t >= THROW.t) { const good = d < REACH + 0.12 && O.st !== 'step' && (O.bal < THROW.at || O.st === 'stun'); if (good) { this.emit('slam', { P }); O.vx = -ny * 1.8 * (P.team ? 1 : -1); O.vy = nx * 1.8 * (P.team ? 1 : -1); this.lose(O, 'throw'); } else { P.go('stun'); P.len = 0.42; P.bal = Math.max(0.05, P.bal - 0.2); if (d < REACH + 0.12) O.bal = Math.max(0.05, O.bal - 0.1); this.emit('slip', { P }); } } }
    // feet: steer towards the wanted speed. A push from outside fades by itself
    if (P.st === 'free' || P.st === 'load' || P.st === 'stun' || P.st === 'throw') { const v = Math.hypot(P.vx, P.vy), tx = wx * top, ty = wy * top; if (v > WALK * 1.05) { const f = Math.exp(-DRAG * STEP); P.vx = P.vx * f + tx * (1 - f) * 0.6; P.vy = P.vy * f + ty * (1 - f) * 0.6; } else { const ex = tx - P.vx, ey = ty - P.vy, e = Math.hypot(ex, ey), a = (P.hurt > 0.3 ? ACC * 0.45 : ACC) * STEP; if (e > a) { P.vx += ex / e * a; P.vy += ey / e * a; } else { P.vx = tx; P.vy = ty; } } } { const q = 1 - Math.exp(-22 * STEP), a = P.kx * q, b = P.ky * q; P.kx -= a; P.ky -= b; P.vx += a; P.vy += b; } P.x += P.vx * STEP; P.y += P.vy * STEP;   // a blow drives a heavy body off over a tenth of a second
  }
  dodge(P, nx, ny, lat) { const s = lat ? Math.sign(lat) : P.x * -ny + P.y * nx > 0 ? -1 : 1, I = P.in, f = (I.x * nx + I.y * ny) * 0.5; if (P.sta < 0.12) { P.cool = 0.2; return; } P.dx = -ny * s + nx * f; P.dy = nx * s + ny * f; const m = Math.hypot(P.dx, P.dy); P.dx /= m; P.dy /= m; P.sta = Math.max(0, P.sta - STEPS.sta); P.go('step'); P.cool = STEPS.cool; this.emit('step', { P }); }
  grab(P) { P.sta = Math.max(0, P.sta - THROW.sta); P.vx = P.vy = 0; P.go('throw'); this.emit('grab', { P }); }
  // a shove or a charge lands. Leaning in softens it, being tired or out of balance makes it worse
  hit(P, O, K, nx, ny) {
    P.landed = true; const hv = this.human(P) ? 1 : LEVELS[this.levels[P.team]].power, big = P.st === 'charge', lean = O.st === 'free' || O.st === 'load' ? clamp(-(O.in.x * nx + O.in.y * ny), 0, 1) : 0, late = 1 + Math.min(3, this.clock / 35), clash = O.st === 'charge' && !O.landed; if (O.st === 'shove') O.landed = true; let q = (big ? P.pow : 1) * hv * (0.45 + 0.55 * P.sta) * (1 - lean * 0.32) * (1.3 - 0.3 * O.bal) * late * (O.st === 'stun' ? 1.3 : 1) * (O.x * nx + O.y * ny > RING * 0.6 ? 1.12 : 1);
    if (clash) { const r = (O.st === 'charge' ? CHARGE.push * O.pow : SHOVE.push) * (0.45 + 0.55 * O.sta), m = K.push * (big ? P.pow : 1) * (0.45 + 0.55 * P.sta); O.landed = true; const w = (m - r) * 0.8, bx = nx * w, by = ny * w; O.vx = bx + nx * 0.5; O.vy = by + ny * 0.5; P.vx = bx - nx * 0.5; P.vy = by - ny * 0.5; O.bal = Math.max(0.05, O.bal - K.bal * 0.5); P.bal = Math.max(0.05, P.bal - K.bal * 0.5); this.emit('clash', { P, x: (P.x + O.x) / 2, y: (P.y + O.y) / 2, big }); return; }
    O.vx *= 0.3; O.vy *= 0.3; O.kx += nx * K.push * q; O.ky += ny * K.push * q; P.vx *= 0.35; P.vy *= 0.35; O.hurt = 0.7; if (O.st === 'throw' || O.st === 'load') { if (O.st === 'throw') O.bal -= 0.12; O.go('free'); O.cool = 0.12; } const was = O.bal; O.bal -= K.bal * q; if (big) P.landedAt = this.t; this.emit('hit', { P, O, big, q, x: (P.x + O.x) / 2, y: (P.y + O.y) / 2 }); if (O.bal <= 0) { if (was < 0.12 || big) this.lose(O, 'down'); else O.bal = 0.02; }
  }
  // two heavy bodies: they cannot overlap, and the one who leans harder walks the other back
  bodies(A, B) {
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01, o = BODY * 2 - d; if (o <= 0 || A.st === 'step' || B.st === 'step') return; const nx = dx / d, ny = dy / d; A.x -= nx * o / 2; A.y -= ny * o / 2; B.x += nx * o / 2; B.y += ny * o / 2;
    const a = A.vx * nx + A.vy * ny, b = -(B.vx * nx + B.vy * ny); if (a + b <= 0) return; const fa = this.lean(A, nx, ny), fb = this.lean(B, -nx, -ny), w = (fa - fb) * 0.95, av = (a - b) / 2 * 0.5 + w * 0.5; A.vx += nx * (av - a); A.vy += ny * (av - a); B.vx += nx * (av + b); B.vy += ny * (av + b); if (fa || fb) { A.sta = Math.max(0, A.sta - STEP * 0.2 * fa); B.sta = Math.max(0, B.sta - STEP * 0.2 * fb); }
  }
  lean(P, nx, ny) { return P.st !== 'free' && P.st !== 'load' ? 0 : clamp(P.in.x * nx + P.in.y * ny, 0, 1) * (0.4 + 0.6 * P.sta) * (0.6 + 0.4 * P.bal); }
  lose(P, how) { if (this.phase !== 'live') return; const w = 1 - P.team; this.score[w]++; this.last = w; this.how = how; this.ways[w][how] = (this.ways[w][how] || 0) + 1; P.go(how === 'out' || how === 'charge' ? 'outside' : 'fall'); this.pl[w].go('won'); this.go('fell'); this.emit('fell', { t: w, how, P }); }
  // ---------- the CPU, through the same stick and buttons as a person's. It has a plan for a second or so at a time, and leans into each change
  //   size: circles just out of reach. go: walks in. press: a volley of shoves. lean: pushes with the body. back: gives ground to breathe. bait: stands and waits for a charge
  think(P, O) {
    const V = LEVELS[this.levels[P.team]], I = P.in, r = this.rnd, B = P.brain || (P.brain = { plan: 'size', t: 0.1 + r() * 0.4 + V.react * 0.5, n: 0, side: r() < 0.5 ? -1 : 1, hold: 0, seen: '', see: 0, roll: 0, tap: 0, x: 0, y: 0, go: r() * 0.2 + V.react * 0.6 }); I.ap = I.bp = I.ar = I.br = false; const dx = O.x - P.x, dy = O.y - P.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d, rr = Math.hypot(P.x, P.y), or = Math.hypot(O.x, O.y); if (this.clock < B.go) { I.x = I.y = 0; I.a = false; return; }
    if (O.st !== B.seen) { B.seen = O.st; B.see = 0; B.roll = r(); } B.see += STEP; B.t -= STEP; B.tap -= STEP; if (B.hold > 0) { B.hold -= STEP; I.a = true; if (B.hold <= 0) I.a = false; } else I.a = false; const saw = B.see > V.react * 0.75, free = P.st === 'free' && P.cool <= 0, in_ = d < REACH, edge = rr > RING * 0.6 && P.x * nx + P.y * ny < 0, away = P.x * -ny + P.y * nx > 0 ? -1 : 1;
    // a charge is coming: step aside
    if (saw && (O.st === 'charge' || O.st === 'load' && O.ch > 0.32) && d < 2.1 && free && B.roll < V.dodge + (B.plan === 'bait' ? 0.2 : 0)) { I.a = false; B.hold = 0; I.x = B.x = -ny * away; I.y = B.y = nx * away; I.bp = true; B.roll = 2; this.plan(B, 'press', 0.9); return; }
    if (free && in_ && (O.bal < THROW.at - 0.04 || O.st === 'stun' && saw) && B.tap <= 0) { B.tap = 0.3; if (r() < V.throw) { I.x = nx; I.y = ny; I.bp = true; return; } }
    if (edge && in_ && free && B.tap <= 0 && r() < V.wit * STEP * (V.esc || 1.6)) { I.x = B.x = -ny * away; I.y = B.y = nx * away; I.bp = true; B.tap = 0.3; return; }
    // the plan
    if (O.st === 'stun' && saw && B.plan !== 'press') this.plan(B, 'press', 1); if (B.plan === 'press' && (P.sta < 0.13 + 0.05 * V.wit || B.n <= 0)) this.plan(B, in_ ? P.sta < 0.22 && O.st !== 'stun' && !edge && r() < V.wit ? 'back' : 'lean' : 'size', 0.12 + r() * 0.25);
    if (B.t <= 0) { const q = r(); if (B.plan === 'size') this.plan(B, q < 0.12 + V.wit * 0.12 && d > 1.3 ? 'bait' : 'go', 1); else if (B.plan === 'bait' || B.plan === 'back') this.plan(B, 'go', 1); else if (B.plan === 'lean') this.plan(B, P.sta > 0.16 ? 'press' : in_ && r() < 0.6 ? 'lean' : 'back', 1.2 + r()); else this.plan(B, in_ ? 'press' : 'size', 0.2 + r() * 0.4); } if (B.plan === 'go' && d < REACH + 0.04) this.plan(B, 'press', 2.4);
    let f = 1, s = 0; const p = B.plan; if (p === 'size') { f = clamp((d - 1.5) * 1.6, -0.45, 0.7); s = 0.55 * B.side; } else if (p === 'bait') { f = clamp((d - 1.65) * 2, -0.4, 0.4); s = 0.2 * B.side; } else if (p === 'back') { f = d < 1.9 && rr < RING * 0.55 ? -0.7 : 0.05; s = 0.45 * B.side; } else if (p === 'lean') f = 1; else f = 1;
    // near the straw it works its way round instead of standing there to be pushed out
    if (edge && V.wit > 0) { s = away * 0.85 * V.wit; f = Math.max(f, 0.45); } if (O.st === 'load' && saw && p !== 'press') f *= 0.2; let gx = nx * f - ny * s, gy = ny * f + nx * s; const m = Math.hypot(gx, gy); if (m > 1) { gx /= m; gy /= m; } const e = STEP * (P.hurt > 0.4 ? 5 : 9); B.x += (gx - B.x) * e; B.y += (gy - B.y) * e; I.x = B.x; I.y = B.y;
    if (free && B.tap <= 0 && B.hold <= 0) { if (p === 'press' && d < REACH + 0.1) { B.tap = (0.6 + r() * 0.8) / V.press; B.n--; I.a = I.ap = true; B.hold = TAP; } else if ((p === 'go' || p === 'size') && d > 1.15 && d < 2.4 && r() < V.charge * STEP * 5) { I.a = I.ap = true; B.hold = 0.28 + r() * 0.5; B.tap = 0.5; } else if (in_ && or > RING * 0.6 && p !== 'back' && r() < V.charge * STEP * 2.4) { I.a = I.ap = true; B.hold = 0.24 + r() * 0.2; B.tap = 0.4; } }
  }
  plan(B, p, t) { B.plan = p; B.t = t; if (p === 'press') B.n = 3 + (this.rnd() * 5 | 0); if (p === 'size' || p === 'back') B.side = this.rnd() < 0.75 ? B.side : -B.side; }
}
