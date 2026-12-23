// sim.js: ball and shuttle flight, the shot solver, players, CPU, rules and scoring
// Coordinates in metres: x across the court (+ is screen right), y along it (net at 0, the near player on y < 0), z up

const STEP = 1 / 240;
const G = 9.81;
const SPORTS = {
  // sure: how fast and steady a CPU is here against what its level says, for each level.
  // k: air drag (a = -k |v| v). spinA: extra dip from full topspin. reach: racket reach from the body centre
  tennis: { id: 'tennis', name: 'Tennis', len: 23.77, hw: 4.115, dhw: 5.485, svc: 6.4, netC: 0.914, netP: 1.07, k: 0.0185, r: 0.034, spinA: 5, reach: 1.3, maxH: 2.85, speed: 6.4, acc: 30, bounce: true, sure: [1.2, 0.97, 0.84, 0.8] },
  badminton: { id: 'badminton', name: 'Badminton', len: 13.4, hw: 2.59, dhw: 3.05, svc: 1.98, netC: 1.524, netP: 1.55, k: 0.19, r: 0.04, spinA: 0, reach: 1.15, maxH: 3.0, speed: 5.0, acc: 34, bounce: false, sure: [1, 1.0, 1.45, 1.7] },
};
// tennis surfaces change the bounce: e is how much height survives, mu how much pace
const SURFACES = [
  { name: 'Hard court', e: 0.76, mu: 0.74, court: '#3a6fb5', out: '#3f8f5a', line: '#fff' },
  { name: 'Clay', e: 0.8, mu: 0.63, court: '#c8673a', out: '#b85a32', line: '#f6efe6' },
  { name: 'Grass', e: 0.64, mu: 0.86, court: '#5fae4c', out: '#4f9a40', line: '#fff' },
];
const TLEN = [{ name: 'Quick: first to 2 games', sets: 1, games: 2, quick: true }, { name: 'Short set: 4 games', sets: 1, games: 4 }, { name: 'Full set: 6 games', sets: 1, games: 6 }, { name: 'Best of 3 short sets', sets: 2, games: 4 }];
const BLEN = [{ name: 'One game to 11', pts: 11, cap: 15, games: 1 }, { name: 'Best of 3 to 11', pts: 11, cap: 15, games: 2 }, { name: 'One game to 21', pts: 21, cap: 30, games: 1 }, { name: 'Best of 3 to 21', pts: 21, cap: 30, games: 2 }];
// react: seconds before the CPU starts to move. speed: share of top speed. err: aim scatter in metres. wide: how near the lines it aims. away: how often
// it plays to the empty side. short: how much of the time it plays the short balls that make a person run
const CPU_LV = [{ name: 'Easy', react: 0.38, speed: 0.76, err: 1.3, pow: 0.22, wide: 0.55, away: 0.4, short: 0.35 }, { name: 'Medium', react: 0.2, speed: 0.92, err: 0.9, pow: 0.55, wide: 0.8, away: 0.62, short: 0.75 }, { name: 'Hard', react: 0.1, speed: 1.0, err: 0.7, pow: 0.6, wide: 0.95, away: 0.72, short: 1 }, { name: 'Expert', react: 0.05, speed: 1.0, err: 0.45, pow: 0.72, wide: 1, away: 0.84, short: 1 }];

const TIRE_FROM = 10, TIRE = 0.06;   // shots into a rally, and the extra scatter for each one after that

const netH = (S, x) => S.netC + (S.netP - S.netC) * Math.min(1, Math.abs(x) / (S.dhw + 0.6));

// ---------- one integration step, shared by the live ball, the CPU's prediction and the shot solver.
// ev (optional) collects 'net', 'bounce' and 'land' events
function flight(b, S, surf, ev) {
  const dt = STEP, sp = Math.hypot(b.vx, b.vy, b.vz), kd = S.k * sp;
  const dip = S.spinA * b.spin * Math.min(1, Math.hypot(b.vx, b.vy) / 25);
  b.vx -= kd * b.vx * dt; b.vy -= kd * b.vy * dt; b.vz -= (G + kd * b.vz + dip) * dt;
  if (b.roll) { const f = Math.max(0, 1 - 1.6 * dt); b.vx *= f; b.vy *= f; b.vz = 0; }
  const py = b.y, pz = b.z, px = b.x;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  // the net: a crossing below the tape bounces back, a clip of the tape can dribble over
  if (ev && (py < 0) !== (b.y < 0) && py !== 0) {
    const f = py / (py - b.y), xc = px + (b.x - px) * f, zc = pz + (b.z - pz) * f, h = netH(S, xc);
    if (Math.abs(xc) < S.dhw + 0.9 && zc - S.r < h) {
      if (S.bounce && zc + S.r > h - 0.02 && sp > 7 && Math.random() < 0.6) {
        b.vx *= 0.3; b.vy *= 0.25; b.vz = Math.abs(b.vz) * 0.2 + 1.2; b.z = h + S.r; ev.push({ k: 'net', cord: true });
      } else {
        b.y = Math.sign(py) * 0.06; b.vy = -b.vy * 0.12; b.vx *= 0.25; b.vz = Math.min(b.vz, 0) * 0.3; ev.push({ k: 'net' });
      }
    }
  }
  if (b.z <= S.r && b.vz <= 0) {
    b.z = S.r;
    if (!S.bounce) { if (ev) ev.push({ k: 'land', x: b.x, y: b.y }); b.vx = b.vy = b.vz = 0; b.dead = true; }
    else if (!b.roll) {
      if (ev) ev.push({ k: 'bounce', x: b.x, y: b.y, v: -b.vz });
      if (-b.vz > 0.9) { const m = surf.mu + b.spin * 0.06; b.vz = -b.vz * surf.e; b.vx *= m; b.vy *= m; b.spin *= 0.5; }
      else { b.vz = 0; b.roll = true; }
    }
  }
}

// fly a test ball with no net until it reaches the floor: where it lands along (ux, uy) and its height at the net
// This runs hundreds of times for every shot, at the very moment of the hit, so it is written out flat with steps three times as long. A straight line
// through the air has the same drag and dip as flight(), and the longer step moves the landing by a centimetre or two
const SF = { dist: 0, netZ: null, netX: 0 };
function simFlight(S, surf, x, y, z, ux, uy, v, ang, spin) {
  const dt = STEP * 3, k = S.k, r = S.r, dp = S.spinA * spin; let h = 0, zz = z, vh = Math.cos(ang) * v, vz = Math.sin(ang) * v; SF.netZ = null;
  const net = Math.abs(uy) > 1e-6 ? -y / uy : -1;   // how far along the line the net stands
  for (let i = 0; i < 540; i++) {
    // half a step ahead to see the drag there, then the whole step. ds: flight() moves the ball after it changes its speed, which adds half of its own step
    let kd = k * Math.sqrt(vh * vh + vz * vz); const u = vh - kd * vh * dt * 0.5, w = vz - (G + kd * vz) * dt * 0.5; kd = k * Math.sqrt(u * u + w * w);
    const a = -kd * u, b = -(G + kd * w + dp * Math.min(1, u / 25)), h0 = h, z0 = zz, ds = dt * (dt + STEP) * 0.5;
    h += vh * dt + a * ds; zz += vz * dt + b * ds; vh += a * dt; vz += b * dt;
    if (SF.netZ === null && net > 0 && h0 <= net && h > net) { const f = (net - h0) / (h - h0); SF.netZ = z0 + (zz - z0) * f; SF.netX = x + ux * net; }
    if (zz <= r) { h = h0 + (h - h0) * (z0 - r) / (z0 - zz || 1); break; }
  }
  SF.dist = h; return SF;
}

// find a launch that lands on (tx, ty): bisect the speed at a fixed angle, raise the angle until the
// net is cleared and the speed is in range. Returns the velocity
function solveShot(S, surf, from, tx, ty, ang0, spin, vmax, clear) {
  const dx = tx - from.x, dy = ty - from.y, D = Math.max(0.5, Math.hypot(dx, dy)), ux = dx / D, uy = dy / D;
  let ang = ang0, v = vmax;
  for (let it = 0; it < 24; it++) {
    const top = simFlight(S, surf, from.x, from.y, from.z, ux, uy, vmax, ang, spin);
    // out of range: flatter for a steep lob (with drag, distance peaks well under 45 degrees), steeper for a flat shot
    if (top.dist < D) { if (ang > 0.55) { ang -= 0.06; if (ang < 0.5) break; } else { ang += 0.05; if (ang > 0.6) break; } continue; }
    let lo = 1, hi = vmax;
    for (let k = 0; k < 13; k++) { const mid = (lo + hi) / 2; if (simFlight(S, surf, from.x, from.y, from.z, ux, uy, mid, ang, spin).dist < D) lo = mid; else hi = mid; }
    v = hi;
    const r = simFlight(S, surf, from.x, from.y, from.z, ux, uy, v, ang, spin);
    if (r.netZ !== null && r.netZ - netH(S, r.netX) < clear) { ang += 0.035; continue; }
    break;
  }
  return { vx: Math.cos(ang) * v * ux, vy: Math.cos(ang) * v * uy, vz: Math.sin(ang) * v, v, ang };
}

// ---------- scoring
class TennisScore {
  constructor(cfg) { this.cfg = cfg; this.pts = [0, 0]; this.games = [0, 0]; this.sets = [0, 0]; this.hist = []; this.tb = false; this.tbStart = 0; this.server = 0; this.done = false; this.winner = -1; }
  get total() { return this.pts[0] + this.pts[1]; }
  get deuceSide() { return this.total % 2 === 0; }
  gameWonBy(w, pts = this.pts) { const l = 1 - w; const win = this.tb ? 7 : 4; return pts[w] >= win && (pts[w] - pts[l] >= 2 || this.last(pts[w] - 1, pts[l])); }
  // a quick match has no endless deuces: at the second deuce (or 7-all in the tie-break) one point decides
  last(a, b) { return !!this.cfg.quick && a === b && a >= (this.tb ? 7 : 4); }
  setWonBy(w, games) { const l = 1 - w, N = this.cfg.games; return this.tb || (games[w] >= N && games[w] - games[l] >= 2); }
  // returns what happened: 'point', 'game', 'set' or 'match'
  point(w) {
    const l = 1 - w; this.pts[w]++;
    if (!this.gameWonBy(w)) { if (this.tb && this.total % 2 === 1) this.server = 1 - this.server; return 'point'; }
    const tbWas = this.tb; this.games[w]++; this.pts = [0, 0];
    this.server = tbWas ? 1 - this.tbStart : 1 - this.server;
    if (this.setWonBy(w, this.games)) {
      this.tb = false; this.hist.push(this.games.slice()); this.sets[w]++; this.games = [0, 0];
      if (this.sets[w] >= this.cfg.sets) { this.done = true; this.winner = w; return 'match'; }
      return 'set';
    }
    if (this.games[0] === this.cfg.games && this.games[1] === this.cfg.games) { this.tb = true; this.tbStart = this.server; }
    return 'game';
  }
  // the umpire's call, server's score first
  call(names) {
    const p = this.pts, s = this.server, r = 1 - s;
    if (this.last(p[0], p[1])) return 'Deciding point';
    if (this.tb) return `${p[s]}–${p[r]}`;
    if (p[0] >= 3 && p[1] >= 3) return p[0] === p[1] ? 'Deuce' : 'Advantage ' + names[p[0] > p[1] ? 0 : 1];
    const N = ['0', '15', '30', '40'];
    return p[s] === 0 && p[r] === 0 ? 'Love all' : p[s] === p[r] ? N[p[s]] + '-all' : `${N[p[s]]}–${N[p[r]]}`.replace(/^0–/, 'Love–').replace(/–0$/, '–love');
  }
  // 'match point', 'set point', 'break point' or '' for the player who could win with the next point
  pressure() {
    for (const w of [0, 1]) {
      const p = this.pts.slice(); p[w]++;
      if (!this.gameWonBy(w, p)) continue;
      const g = this.games.slice(); g[w]++;
      if (this.setWonBy(w, g)) return { w, text: this.sets[w] + 1 >= this.cfg.sets ? 'Match point' : 'Set point' };
      if (w !== this.server && !this.tb) return { w, text: 'Break point' };
    }
    return null;
  }
  boxes(i) { return [...this.hist.map(h => h[i]), ...(this.done ? [] : [this.games[i]])]; }
  pointLabel(i) { if (this.tb) return String(this.pts[i]); const p = this.pts, o = p[1 - i]; if (p[i] >= 3 && o >= 3) return p[i] > o ? 'AD' : '40'; return ['0', '15', '30', '40'][Math.min(3, p[i])]; }
}
class BadScore {
  constructor(cfg) { this.cfg = cfg; this.pts = [0, 0]; this.games = [0, 0]; this.hist = []; this.server = 0; this.done = false; this.winner = -1; this.tb = false; }
  get deuceSide() { return this.pts[this.server] % 2 === 0; }
  gameWonBy(w, pts = this.pts) { const l = 1 - w, P = this.cfg.pts; return pts[w] >= this.cfg.cap || (pts[w] >= P && pts[w] - pts[l] >= 2); }
  point(w) {
    this.pts[w]++; this.server = w;
    if (!this.gameWonBy(w)) return 'point';
    this.hist.push(this.pts.slice()); this.games[w]++; this.pts = [0, 0];
    if (this.games[w] >= this.cfg.games) { this.done = true; this.winner = w; return 'match'; }
    return 'game';
  }
  call() { const s = this.server; return this.pts[0] === this.pts[1] ? (this.pts[0] ? this.pts[0] + '-all' : 'Love all') : `${this.pts[s]}–${this.pts[1 - s]}`; }
  pressure() {
    for (const w of [0, 1]) { const p = this.pts.slice(); p[w]++; if (this.gameWonBy(w, p)) return { w, text: this.games[w] + 1 >= this.cfg.games ? 'Match point' : 'Game point' }; }
    return null;
  }
  boxes(i) { return this.hist.map(h => h[i]); }
  pointLabel(i) { return String(this.pts[i]); }
}

// ---------- a player. side -1 is the near end (bottom of the screen), +1 the far end
class Player {
  constructor(i, name, color, cpu, devs) {
    this.i = i; this.side = i ? 1 : -1; this.name = name; this.color = color; this.cpu = cpu; this.devs = devs || [];
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.px = 0; this.py = 0;
    this.ready = null; this.cool = 0; this.swing = 0; this.swingDir = 1; this.run = 0; this.ax = 0; this.fwd = 0;
    this.plan = null; this.planT = 0; this.net = false; this.wait = 0; this.mx = this.my = this.pace = 0;
  }
  // this frame's stick and buttons, from every device the player owns
  read() {
    let x = 0, y = 0, hit = false, lob = false;
    for (const d of this.devs) { x += d.x; y += d.y; hit = hit || d.pr('hit'); lob = lob || d.pr('lob'); }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, hit, lob };
  }
}

// ---------- the match
class Match {
  // opts: { sport: 'tennis'|'badminton', surf, len, players: [{name, color, cpu (-1 human), devs}] }
  constructor(opts) {
    this.S = SPORTS[opts.sport]; this.sport = opts.sport;
    this.surf = SURFACES[opts.surf || 0];
    this.score = this.S.bounce ? new TennisScore(TLEN[opts.len]) : new BadScore(BLEN[opts.len]);
    this.players = opts.players.map((p, i) => new Player(i, p.name, p.color, p.cpu, p.devs));
    this.ball = this.newBall();
    this.ev = []; this.fx = []; this.t = 0; this.pt = 0; this.acc = 0;
    this.second = false; this.msg = null; this.shots = 0; this.lastShot = null;
    this.stats = { rally: 0, longest: 0, aces: [0, 0], winners: [0, 0], dfs: [0, 0], pts: [0, 0] };
    this.fast = false; this.assist = !!opts.assist;
    this.score.server = Math.random() < 0.5 ? 0 : 1;
    this.go('intro'); this.place(true);
  }
  newBall() { return { x: 0, y: 0, z: -1, vx: 0, vy: 0, vz: 0, spin: 0, roll: false, dead: true, live: false, bounces: 0, lastSide: 0, serve: false, touchedNet: false, held: true, px: 0, py: 0, pz: -1 }; }
  go(ph) { this.phase = ph; this.pt = 0; }
  get server() { return this.players[this.score.server]; }
  get receiver() { return this.players[1 - this.score.server]; }
  get half() { return this.S.len / 2; }
  names() { return this.players.map(p => p.name); }

  // ---------- serve positions: right court when the server's count is even (tennis: points in the game)
  serveX(P) { const deuce = this.score.deuceSide; return -P.side * (deuce ? 1 : -1); }
  spots() {
    const S = this.S, h = this.half, s = this.server, r = this.receiver, sx = this.serveX(s);
    if (S.bounce) return [[s, sx * S.hw * 0.42, s.side * (h + 0.35)], [r, -sx * S.hw * 0.62, r.side * (h + 0.5)]];
    return [[s, sx * S.hw * 0.38, s.side * (S.svc + 0.7)], [r, -sx * S.hw * 0.42, r.side * (S.svc + 1.5)]];
  }
  place(now) {
    for (const [P, x, y] of this.spots()) {
      P.tx = x; P.ty = y; P.ready = null; P.plan = null; P.net = false; P.swing = 0;
      if (now) { P.x = P.px = x; P.y = P.py = y; P.vx = P.vy = 0; }
    }
    const b = this.ball = this.newBall();
    this.holdBall();
  }
  // the ball sits in the server's hand until the toss
  holdBall() { const P = this.server, b = this.ball; b.x = P.x + 0.25; b.y = P.y - P.side * 0.25; b.z = this.S.bounce ? 1.0 : 0.95; b.held = true; b.live = false; b.dead = false; b.px = b.x; b.py = b.y; b.pz = b.z; }

  // ---------- once per frame: read the humans' devices (controls are per frame, physics per step)
  control(dt) {
    for (const P of this.players) {
      if (P.cpu >= 0) { this.cpuThink(P, dt); continue; }
      const k = P.read(); P.ax = k.x; P.fwd = k.y * P.side; P.mx = k.x; P.my = -k.y;
      if (this.phase === 'serve' && P === this.server) { if (k.hit || k.lob) this.toss(P, k.lob ? 'lob' : 'hit'); }
      else if (this.phase === 'toss' && P === this.server && P.tossKind && this.S.bounce) { if (k.hit || k.lob) this.serveHit(P, false); }
      else if (this.phase === 'rally' && P.cool <= 0 && (k.hit || k.lob)) P.ready = { kind: k.lob ? 'lob' : 'hit', t: 0 };
    }
  }
  // ---------- fixed step
  update(dt) {
    this.control(dt);
    this.acc += dt; let n = 0;
    while (this.acc >= STEP && n < 60) { this.step(); this.acc -= STEP; n++; }
    if (this.acc > STEP * 8) this.acc = 0;
  }
  step() {
    const S = this.S, b = this.ball, dt = STEP;
    this.t += dt; this.pt += dt;
    for (const P of this.players) { P.px = P.x; P.py = P.y; }
    b.px = b.x; b.py = b.y; b.pz = b.z;
    const ph = this.phase;
    if (ph === 'intro') { this.walkIn(dt); if (this.pt > (this.fast ? 0.05 : this.again ? 0.3 : 1.1) && (this.fast || this.pt > 6 || this.players.every(P => Math.hypot(P.tx - P.x, P.ty - P.y) < 0.12))) { this.again = false; for (const P of this.players) { if (this.fast || this.pt > 6) { P.x = P.tx; P.y = P.ty; } P.vx = P.vy = 0; } this.holdBall(); this.go('serve'); } }
    else if (ph === 'serve') { this.moveAll(dt); this.holdBall(); }
    else if (ph === 'toss') {
      this.moveAll(dt); const P = this.server;
      b.vz -= G * dt; b.z += b.vz * dt; b.x = P.x + 0.25; b.y = P.y - P.side * 0.25;
      // the swing happens on a second press, or at the top of the toss for assisted humans and the CPU
      const auto = P.cpu >= 0 || this.assist || !S.bounce;
      if (auto && (!S.bounce || (b.vz <= P.tossAt))) this.serveHit(P, true);
      else if (b.z < 1.0 && b.vz < 0) { this.holdBall(); this.go('serve'); }
    } else if (ph === 'rally' || ph === 'dead') {
      this.moveAll(dt);
      if (!b.dead || S.bounce) { flight(b, S, this.surf, this.ev); }
      if (ph === 'rally') { for (const P of this.players) this.tryHit(P, dt); this.judge(); }
      else { this.ev.length = 0; if (this.pt > (this.fast ? 0.02 : 1.6)) this.after(); }
      // fence: a ball far outside the court is out of reach
      if (ph === 'rally' && this.phase === 'rally' && (Math.abs(b.y) > this.half + 7 || Math.abs(b.x) > S.dhw + 5)) this.decide(b.bounces ? b.lastSide : -b.lastSide, b.bounces ? 'Winner' : 'Out');
    } else if (ph === 'fault') { this.moveAll(dt); if (!b.dead) flight(b, S, this.surf, null); if (this.pt > (this.fast ? 0.02 : 1.1)) { this.msg = null; this.shots = 0; this.place(false); this.again = true; this.go('intro'); } }
    for (const P of this.players) { if (P.swing > 0) P.swing = Math.max(0, P.swing - dt * 3.2); if (P.cool > 0) P.cool -= dt; }
  }
  // back to the marks between points: an easy jog that slows down on the last steps
  walkIn(dt) { for (const P of this.players) { const dx = P.tx - P.x, dy = P.ty - P.y, d = Math.hypot(dx, dy), v = d < 0.03 ? 0 : Math.min(5.2, 0.5 + d * 2.6), ex = (d ? dx / d * v : 0) - P.vx, ey = (d ? dy / d * v : 0) - P.vy, l = Math.hypot(ex, ey), a = Math.min(l, 13 * dt); if (l) { P.vx += ex / l * a; P.vy += ey / l * a; } P.x += P.vx * dt; P.y += P.vy * dt; P.run += Math.hypot(P.vx, P.vy) * dt * 2.4; } this.holdBall(); }

  // ---------- movement for everyone: humans steer, the CPU heads for its plan
  moveAll(dt) {
    const S = this.S, h = this.half;
    for (const P of this.players) {
      let wx, wy, top = S.speed;
      if (P.cpu >= 0) {
        top *= Math.min(1, CPU_LV[P.cpu].speed * S.sure[P.cpu]);
        const dx = P.gx - P.x, dy = P.gy - P.y, d = Math.hypot(dx, dy);
        const v = d < 0.05 ? 0 : Math.min(top, d * 6, P.pace || top); wx = d ? dx / d * v : 0; wy = d ? dy / d * v : 0;
      } else { wx = P.mx * top; wy = P.my * top; }
      // swinging: the stick now aims the shot, so with assist on the feet go to the ball by themselves instead of walking off where the shot is aimed
      if (P.ready) {
        const b = this.ball, near = this.assist && P.cpu < 0 && this.phase === 'rally' && b.live && !b.dead && b.lastSide === -P.side;
        if (near) {
          if (!P.plan || this.t - P.planT > 0.12) { P.plan = this.findContact(P); P.planT = this.t; }
          top *= 0.72; const c = P.plan, dx = c ? c.x + (c.x >= P.x ? -0.45 : 0.45) - P.x : 0, dy = c ? c.y + P.side * 0.15 - P.y : 0, d = Math.hypot(dx, dy), v = d < 0.05 ? 0 : Math.min(top, d * 6); wx = d ? dx / d * v : 0; wy = d ? dy / d * v : 0;
        } else top *= 0.4;
      }
      // the server may only walk along the baseline before the serve
      if ((this.phase === 'serve' || this.phase === 'toss') && P === this.server) { wy = 0; if (this.phase === 'toss') wx = 0; }
      const l = Math.hypot(wx, wy); if (l > top) { wx *= top / l; wy *= top / l; }
      const a = S.acc * dt, ex = wx - P.vx, ey = wy - P.vy, el = Math.hypot(ex, ey);
      if (el > a) { P.vx += ex / el * a; P.vy += ey / el * a; } else { P.vx = wx; P.vy = wy; }
      P.x += P.vx * dt; P.y += P.vy * dt;
      P.x = clamp(P.x, -S.dhw - 2.5, S.dhw + 2.5);
      const ny = P.side * P.y; P.y = P.side * clamp(ny, 0.35, h + (S.bounce ? 5 : 1.6));
      if (this.phase === 'serve' && P === this.server) { const sx = this.serveX(P); P.x = sx * clamp(P.x * sx, 0.2, S.hw - 0.2); }
      P.run += Math.hypot(P.vx, P.vy) * dt * 2.4;
      if (P.ready) { P.ready.t += dt; if (P.ready.t > 1.6) { P.ready = null; P.swing = 1; P.swingDir = 1; P.cool = 0.25; } }
    }
  }

  // ---------- the serve
  toss(P, kind) {
    const b = this.ball; P.tossKind = kind; b.held = false;
    if (this.S.bounce) { b.vz = 5.4; Sfx.toss(); P.tossAt = P.cpu >= 0 ? rnd(-0.6, 0.3) : -0.1; }
    this.go('toss');
  }
  serveHit(P, auto) {
    const S = this.S, b = this.ball, h = this.half, o = -P.side, sx = this.serveX(P), safe = P.tossKind === 'lob';
    let q = 1, tx, ty, ang, spin, vmax, err;
    const lv = P.cpu >= 0 ? CPU_LV[P.cpu] : null;
    if (S.bounce) {
      if (b.z < 1.6) { this.holdBall(); this.go('serve'); return; }
      q = clamp(1 - Math.abs(b.z - 2.72) / 1.1, 0, 1);
      const aim = lv ? rnd(-1, 1) * lv.wide : P.ax;
      tx = -sx * clamp(S.hw * 0.5 - sx * aim * S.hw * 0.38, 0.25, S.hw - 0.3); ty = o * (S.svc - (safe ? 1.6 : 0.9));
      const pow = safe ? 0.25 : (lv ? lv.pow : (auto ? 0.55 : 0.6 + q * 0.4));
      ang = -0.02; spin = safe ? 0.8 : 0.25; vmax = 26 + pow * 20;
      err = (lv ? lv.err * 0.55 : 0.55) * (safe ? 0.45 : 0.75 + pow * 0.6) * (1.5 - 0.5 * q) * (lv && this.second ? 0.6 : 1);
    } else {
      // badminton: hit below the waist. A short serve skims the tape, a long one goes high to the back
      const aim = lv ? rnd(-1, 1) * lv.wide : P.ax;
      tx = -sx * clamp(S.hw * 0.42 - sx * aim * S.hw * 0.3, 0.2, S.hw - 0.25);
      if (safe) { ty = o * (h - 0.7); ang = 0.95; vmax = 34; spin = 0; }
      else { ty = o * (S.svc + 0.45); ang = 0.12; vmax = 18; spin = 0; }
      err = lv ? lv.err * 0.45 : 0.3;
    }
    tx += gauss() * err * 0.6; ty += gauss() * err;
    const sol = solveShot(S, this.surf, b, tx, ty, ang, spin, vmax, S.bounce ? 0.05 : safe ? 0.4 : 0.06);
    this.launch(P, sol, spin, true);
  }

  // ---------- rally hitting
  canHit(P) {
    const b = this.ball, S = this.S;
    if (!b.live || b.dead || b.lastSide === P.side || b.y * P.side < 0.05) return false;
    if (S.bounce && (b.bounces > 1 || (b.serve && b.bounces === 0))) return false;
    return b.z > 0.06 && b.z < S.maxH;
  }
  tryHit(P) {
    const b = this.ball, S = this.S;
    if (!this.canHit(P)) { if (P.ready && b.lastSide === P.side) P.ready = null; return; }
    const d = Math.hypot(b.x - P.x, b.y - P.y);
    if (d > S.reach) return;
    const dPrev = Math.hypot(b.px - P.px, b.py - P.py), nx = b.x + b.vx * STEP * 3, ny = b.y + b.vy * STEP * 3;
    const leaving = Math.hypot(nx - P.x, ny - P.y) > S.reach, low = b.z < 0.25 && b.vz < 0, sweet = d < 0.5 && (S.bounce ? b.z < 1.6 || b.bounces === 0 : true);
    if (!(sweet || leaving || low || dPrev < d)) return;
    if (P.ready) this.strike(P, P.ready.kind, Math.min(1, P.ready.t / 0.5), false, d);
    else if (P.cpu >= 0) this.strike(P, 'hit', 0.5, false, d);
    else if (this.assist) this.strike(P, 'hit', 0.2, true, d);
  }
  // pick a target for this shot from the stick (humans) or the CPU's choice, then solve and launch
  strike(P, btn, charge, auto, d) {
    const S = this.S, b = this.ball, h = this.half, o = -P.side, opp = this.players[1 - P.i], lv = P.cpu >= 0 ? CPU_LV[P.cpu] : null;
    const zq = S.bounce ? (b.z > 2 ? 0 : Math.abs(b.z - 1.0) / 1.6) : 0;
    const q = clamp(1 - clamp((d - 0.45) / (S.reach - 0.45), 0, 1) * 0.55 - zq * 0.45, 0, 1);
    let kind, ax = P.ax, fwd = P.fwd;
    if (lv) { const c = this.cpuChoose(P, opp); kind = c.kind; ax = c.ax; fwd = c.fwd; charge = c.pow; }
    else if (S.bounce) kind = btn === 'hit' ? (b.z > 2.0 && b.bounces === 0 ? 'smash' : 'drive') : fwd < -0.4 ? 'drop' : 'lob';
    else {
      const nearNet = Math.abs(b.y) < 2.6;
      if (btn === 'hit') kind = b.z > 2.0 ? 'smash' : b.z > 1.0 ? 'drive' : nearNet ? 'netshot' : 'lift';
      else kind = b.z > 1.6 ? (fwd < -0.4 ? 'drop' : 'clear') : (fwd < -0.4 || nearNet ? 'netshot' : 'lift');
    }
    const hw = S.hw, aimX = ax === 0 && !lv ? rnd(-0.3, 0.3) : ax;
    let tx = aimX * hw * 0.86, ty, ang, spin = 0, vmax, clear = 0.12;
    const T = S.bounce ? {
      drive: () => { ty = o * h * (0.74 + 0.17 * fwd); ang = lerp(0.2, 0.07, charge); spin = 0.7; vmax = 21 + charge * 13; clear = 0.18; },
      smash: () => { ty = o * h * (0.5 + 0.25 * fwd); ang = -0.14; vmax = 36 + charge * 8; clear = 0.08; },
      lob: () => { ty = o * h * 0.84; tx *= 0.7; ang = 0.82; spin = 0.4; vmax = 26; clear = 1.6; },
      drop: () => { ty = o * 2.6; tx *= 0.8; ang = 0.36; spin = -0.6; vmax = 15; clear = 0.22; },
    } : {
      smash: () => { ty = o * h * (0.55 + 0.25 * fwd); ang = -0.3; vmax = 32 + charge * 10; clear = 0.08; },
      drive: () => { ty = o * h * (0.62 + 0.2 * fwd); ang = 0.06; vmax = 20 + charge * 6; clear = 0.1; },
      clear: () => { ty = o * (h - 0.55); tx *= 0.75; ang = 0.9; vmax = 40; clear = 1.2; },
      drop: () => { ty = o * (S.svc + 0.3); tx *= 0.8; ang = 0.32; vmax = 16; clear = 0.1; },
      netshot: () => { ty = o * 1.1; tx *= 0.7; ang = 0.5; vmax = 9; clear = 0.05; },
      lift: () => { ty = o * (h - 0.8); tx *= 0.75; ang = 0.95; vmax = 36; clear = 1.0; },
    };
    T[kind]();
    tx = clamp(tx, -hw * 0.92, hw * 0.92);
    // scatter grows with a poor contact, power and auto swings
    // a long rally wears a CPU down: it places the ball less and less well, so no rally lasts for ever
    const tired = 1 + Math.max(0, this.shots - TIRE_FROM) * TIRE, base = lv ? lv.err / S.sure[P.cpu] * tired : 0.7, risk = kind === 'smash' || kind === 'drive' ? 0.7 + charge * 0.5 : 0.7;
    const err = base * risk * (1.5 - 0.7 * q) * (auto ? 1.5 : 1) * (S.bounce ? 1 : 1.15);
    tx += gauss() * err * 0.8; ty += gauss() * err;
    if (Math.abs(ty) < 0.4) ty = o * 0.4;
    const sol = solveShot(S, this.surf, b, tx, ty, ang, spin, vmax, clear);
    // a mistimed swing loses a little height, which can put it in the net
    if (q < 0.5 && kind !== 'lob' && kind !== 'clear' && kind !== 'lift') { const k = (0.5 - q) * 0.06 * (1 + Math.random()); sol.vz -= sol.v * k; }
    P.swingDir = b.x >= P.x ? 1 : -1; P.kind = kind;
    this.launch(P, sol, spin, false, kind);
  }
  launch(P, sol, spin, serve, kind = 'serve') {
    const b = this.ball;
    b.vx = sol.vx; b.vy = sol.vy; b.vz = sol.vz; b.spin = spin; b.roll = false; b.held = false;
    b.live = true; b.dead = false; b.bounces = 0; b.lastSide = P.side; b.serve = serve; b.touchedNet = false;
    P.ready = null; P.swing = 1; P.cool = 0.3; P.net = P.net && kind !== 'lob';
    this.shots++; this.lastShot = { P, kind, v: sol.v };
    this.fx.push({ k: 'hit', v: sol.v / 30, kind });
    for (const Q of this.players) Q.plan = null;
    this.opHitT = this.t;
    if (serve) this.go('rally');
  }

  // ---------- rules
  inCourt(x, y, side) { const S = this.S, r = S.r; return y * side > -r && Math.abs(y) <= this.half + r && Math.abs(x) <= S.hw + r; }
  inBox(x, y, side, sx) {
    const S = this.S, r = S.r, ay = y * side;
    if (x * sx < -r || Math.abs(x) > S.hw + r) return false;
    return S.bounce ? ay > -r && ay <= S.svc + r : ay >= S.svc - r && ay <= this.half + r;
  }
  judge() {
    const b = this.ball, S = this.S;
    for (const e of this.ev) {
      if (this.phase !== 'rally') break;
      if (e.k === 'net') { b.touchedNet = true; this.fx.push({ k: 'net' }); continue; }
      const side = e.y < 0 ? -1 : 1, hitter = b.lastSide, recv = -hitter;
      this.fx.push({ k: e.k, v: e.v || 0, x: e.x, y: e.y });
      if (e.k === 'bounce' && b.bounces >= 1) { this.decide(hitter, this.shots === 1 ? 'Ace' : 'Winner'); break; }
      if (side === hitter) { this.decide(recv, 'Net'); break; }
      if (b.serve) {
        const sx = -this.serveX(this.server);
        if (!this.inBox(e.x, e.y, side, sx)) { this.fault(this.outWord(e.x, e.y, true)); break; }
        if (S.bounce && b.touchedNet) { this.let(); break; }
      } else if (!this.inCourt(e.x, e.y, side)) { this.decide(recv, this.outWord(e.x, e.y)); break; }
      if (e.k === 'land') { this.decide(hitter, this.shots === 1 ? 'Ace' : 'Winner'); break; }
      b.bounces = 1; this.mark = { x: e.x, y: e.y, t: this.t };
    }
    this.ev.length = 0;
  }
  outWord(x, y, serve) { return Math.abs(x) > this.S.hw + this.S.r ? 'Wide' : serve || Math.abs(y) > this.half ? 'Long' : 'Out'; }
  fault(word) {
    this.mark = { x: this.ball.x, y: this.ball.y, t: this.t };
    if (!this.S.bounce || this.second) { this.second = false; this.stats.dfs[this.score.server]++; this.decide(-this.ball.lastSide, this.S.bounce ? 'Double fault' : 'Fault'); return; }
    this.second = true; this.msg = { text: 'Fault', sub: word, col: '#ffb14a' }; this.fx.push({ k: 'call' }); this.go('fault');
  }
  let() { this.msg = { text: 'Let', sub: 'Serve again', col: '#9fd3ff' }; this.fx.push({ k: 'call' }); this.go('fault'); }
  // winSide: the side (-1 or 1) of the player who wins the point
  decide(winSide, why) {
    const w = winSide < 0 ? 0 : 1, W = this.players[w], sc = this.score;
    this.second = false; this.ball.live = false;
    this.stats.rally = this.shots; this.stats.longest = Math.max(this.stats.longest, this.shots); this.stats.pts[w]++;
    if (why === 'Ace') this.stats.aces[w]++; else if (why === 'Winner') this.stats.winners[w]++;
    const res = sc.point(w);
    const callWord = why === 'Net' ? 'Into the net' : why === 'Out' || why === 'Long' || why === 'Wide' ? why + '!' : why;
    let text, sub, col = W.color, big = false;
    if (res === 'match') { text = 'Game, set and match'; sub = W.name; big = true; }
    else if (res === 'set') { text = 'Set ' + W.name; sub = callWord; big = true; }
    else if (res === 'game') { text = (this.S.bounce ? 'Game ' : 'Game to ') + W.name; sub = callWord; big = true; }
    else { text = this.S.bounce ? sc.call(this.names()) : sc.call(); sub = callWord; }
    this.msg = { text, sub, col, big, why }; this.result = res;
    this.fx.push({ k: 'point', big: res !== 'point', why, shots: this.shots, w });
    this.go('dead');
  }
  after() {
    this.msg = null; this.shots = 0;
    if (this.score.done) { this.go('over'); if (this.onOver) this.onOver(); return; }
    this.place(false); this.go('intro');
    const pr = this.score.pressure(); this.pressure = pr;
  }

  // ---------- CPU
  // predict the ball and pick the best contact point this player can reach
  findContact(P) {
    const S = this.S, src = this.ball, b = { x: src.x, y: src.y, z: src.z, vx: src.vx, vy: src.vy, vz: src.vz, spin: src.spin, roll: src.roll, dead: false };
    const ev = [], sp = S.speed * (P.cpu < 0 ? 0.85 : Math.min(1, CPU_LV[P.cpu].speed * S.sure[P.cpu])), atNet = Math.abs(P.y) < this.half * 0.5;
    let bounces = src.bounces, best = null, bestS = 1e9, last = null;
    for (let i = 1; i < 900; i++) {
      flight(b, S, this.surf, ev);
      if (ev.length) { for (const e of ev) { if (e.k === 'bounce') bounces++; if (e.k === 'net' && b.y * P.side < 0) return null; } ev.length = 0; }
      if (b.dead || bounces > 1) break;
      if (i % 3) continue;
      if (b.y * P.side < 0.3 || b.z > S.maxH - 0.15 || b.z < 0.15) continue;
      if (S.bounce && src.serve && bounces === 0) continue;
      const t = i * STEP, need = Math.max(0, Math.hypot(b.x - P.x, b.y - P.y) - S.reach * 0.55), can = sp * Math.max(0, t - 0.08);
      last = { x: b.x, y: b.y, z: b.z, t };
      if (need > can) continue;
      let sc;
      if (S.bounce) sc = bounces === 0 ? (atNet || b.z > 2.1 ? t * 0.4 : 3 + t) : Math.abs(b.z - 1.0) + t * 0.25;
      else sc = -b.z * 0.5 + t * 0.3;
      if (sc < bestS) { bestS = sc; best = { x: b.x, y: b.y, z: b.z, t }; }
    }
    return best || last;
  }
  cpuThink(P, dt) {
    const b = this.ball, S = this.S, h = this.half, lv = CPU_LV[P.cpu];
    P.mx = P.my = 0; P.pace = 0;
    if (this.phase === 'serve' && P === this.server) {
      P.gx = P.tx; P.gy = P.y; P.wait += dt;
      if (P.wait > (this.fast ? 0 : 0.9)) { P.wait = 0; this.toss(P, Math.random() < (this.second ? 0.75 : 0.15) ? 'lob' : 'hit'); }
      return;
    }
    if (this.phase === 'intro' || this.phase === 'toss' || this.phase === 'serve' || this.phase === 'fault') { P.gx = P.tx; P.gy = P.ty; if (this.phase !== 'intro') { P.gx = P.x; P.gy = P.y; } return; }
    const coming = b.live && b.lastSide === -P.side;
    if (coming) {
      if (this.t - this.opHitT < lv.react) return;   // it has not read the shot yet, so it carries on with what it was doing
      if (!P.plan || this.t - P.planT > 0.12) { P.plan = this.findContact(P); P.planT = this.t; }
      const c = P.plan;
      if (c) {
        // stand beside the ball's path, a forearm's length away
        // which side of the ball it takes is decided once, unless the ball turns out to be well past it
        if (P.handT !== this.opHitT || Math.abs(c.x - P.x) > 0.9) { P.handT = this.opHitT; P.hand = c.x >= P.x ? -1 : 1; }
        P.gx = c.x + P.hand * 0.45; P.gy = c.y + P.side * 0.15;
        // it runs as hard as the ball asks for: flat out for a wide one, a few steps for one that comes to it
        const left = c.t - (this.t - P.planT) - 0.22; P.pace = Math.max(1.3, Math.hypot(P.gx - P.x, P.gy - P.y) / Math.max(0.05, left) * 1.2);
      }
    } else {
      // recover: tennis to the baseline (or the net after an approach), badminton to the middle of the court
      const bx = b.live ? b.x * 0.3 : 0;
      P.gx = clamp(bx, -S.hw * 0.4, S.hw * 0.4);
      P.gy = P.side * (S.bounce ? (P.net ? 2.8 : h + 0.6) : h * 0.55);
    }
  }
  // the CPU's shot: where the opponent is decides it
  cpuChoose(P, opp) {
    const S = this.S, b = this.ball, h = this.half, lv = CPU_LV[P.cpu], r = Math.random();
    const away = opp.x > 0.4 ? -1 : opp.x < -0.4 ? 1 : (Math.random() < 0.5 ? -1 : 1);
    const sure = Math.max(1, S.sure[P.cpu]), hits = P.cpu > 1 && !S.bounce ? 1 : 0;   // a good badminton player hits down at anything high
    let ax = (Math.random() < Math.min(1, lv.away * sure) ? away : -away) * rnd(0.35, 0.95) * Math.min(1, lv.wide * sure), fwd = rnd(-0.2, 1), kind, pow = clamp(lv.pow + rnd(-0.2, 0.2), 0, 1);
    const oppNet = Math.abs(opp.y) < h * 0.5;
    if (S.bounce) {
      if (b.z > 2.0 && b.bounces === 0) kind = 'smash';
      else if (oppNet && r < 0.35) kind = 'lob';
      else if (!oppNet && r < (0.07 + P.cpu * 0.02) * lv.short) kind = 'drop';
      else kind = 'drive';
      if (kind === 'drive' && oppNet) { ax = away * rnd(0.6, 1); fwd = rnd(-0.6, 0.2); }
      // after a short ball the better CPUs come in to the net
      if (kind === 'drive' && P.cpu > 0 && Math.abs(b.y) < h * 0.55 && r < 0.45) P.net = true;
    } else {
      const deep = Math.abs(P.y) > h * 0.6, nearNet = Math.abs(b.y) < 2.6;
      if (b.z > 2.0) kind = !deep ? (r < 0.7 * lv.short + 0.2 * hits ? 'smash' : r < 0.7 ? 'clear' : 'drop') : r < 0.3 * lv.short + 0.25 * hits ? 'smash' : r < 1 - 0.25 * lv.short ? 'clear' : 'drop';
      else if (b.z > 1.0) kind = r < 0.5 ? 'drive' : r < 0.5 + 0.25 * lv.short ? 'drop' : 'clear';
      else kind = nearNet ? (r < 0.6 * lv.short ? 'netshot' : 'lift') : (r < 0.7 ? 'lift' : 'drive');
    }
    return { kind, ax, fwd, pow };
  }
}
