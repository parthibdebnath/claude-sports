// sim.js: beach volleyball seen from the side. The ball, the net, four players, touches, serves, blocks, the rules and score,
// and the team brain that moves every player a person does not drive. No DOM here
// Metres and seconds. x runs along the court (net at 0, team 0 on the left, x < 0), y is height. side(t) is -1 for team 0, +1 for team 1

const STEP = 1 / 120;
const G = 8;                 // gravity, a little low so the ball hangs like a light beach ball
const NET_H = 2.3, COURT = 8, BALL_R = 0.13;
const SPEED = 5.4, ACC = 38, JV = 3.7;       // run speed (m/s), acceleration, jump take-off speed (about 0.85 m and 0.9 s in the air)
const READY_T = 0.42;        // a press of the hit button stays ready this long
const REACH = 0.95;          // horizontal reach to the ball for a touch (m)
const DIVE = 1.75, DIVE_HI = 1.0, DOWN_T = 0.75;   // a dive reaches this far for a ball this low, then the player is down on the sand
const LO = 0.2, HI = 2.35, HI_HARD = 1.75;   // a ground touch: ball height above the feet (a hard ball cannot be played overhead)
const SPK_LO = 1.85, SPK_HI = 3.0;   // a touch in the air
const BLOCK_LO = 1.9, BLOCK_HI = 2.85;
const SPIKE_Y = 3.05;        // the ball's height for a spike at the top of a jump
const SERVE_X = 8.9;
const POINT_T = 1.5, SET_T = 2.6;
const side = t => t ? 1 : -1;
// CPU levels. react: seconds between new reads of the ball. err: scale of touch errors. dig: share of hard hits it reaches in time.
// block: chance it jumps to block a spike it sees coming. smart: how well it picks spike spots and serve power. pace: how hard it spikes (m/s):
// at 15 a ball lands 0.35 s after the hit, faster than a person can react and run, so pace is what makes a level fair to defend
const LEVELS = [
  { name: 'Easy', react: 0.36, err: 2.9, dig: 0.17, block: 0.15, smart: 0.12, speed: 0.72, pace: 7 },
  { name: 'Medium', react: 0.22, err: 1.7, dig: 0.3, block: 0.4, smart: 0.4, speed: 0.84, pace: 9.5 },
  { name: 'Hard', react: 0.14, err: 1.45, dig: 0.37, block: 0.5, smart: 0.7, speed: 0.9, pace: 11 },
  { name: 'Expert', react: 0.09, err: 1.0, dig: 0.5, block: 0.68, smart: 0.88, speed: 0.97, pace: 12.4 },
];
const LENGTHS = [{ name: 'One set to 11', pts: 11, sets: 1 }, { name: 'One set to 15', pts: 15, sets: 1 }, { name: 'One set to 21', pts: 21, sets: 1 }, { name: 'Best of 3 sets', pts: 15, sets: 2 }];

// seeded random numbers (mulberry32): a seed replays the same match
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- ball flight with no drag, so every prediction is exact
// time until the ball's height is h on the way down (or Infinity)
function tDown(b, h) {
  const a = -G / 2, bq = b.vy, c = b.y - h, d = bq * bq - 4 * a * c;
  if (d < 0) return Infinity;
  const t = (-bq - Math.sqrt(d)) / (2 * a);
  return t >= 0 ? t : Infinity;
}
// launch velocity from (x, y) to land at (tx, ty) with the top of the arc at height apex (apex at least the higher end + 0.05)
function lob(x, y, tx, ty, apex, out) {
  apex = Math.max(apex, Math.max(y, ty) + 0.05);
  const vy = Math.sqrt(2 * G * (apex - y)), tUp = vy / G, tDn = Math.sqrt(2 * (apex - ty) / G);
  out.vx = (tx - x) / (tUp + tDn); out.vy = vy; return out;
}
// a hard, straight hit from (x, y) to (tx, 0) at speed s: the flight time is the straight distance over the speed
function drive(x, y, tx, ty, s, out) {
  const dx = tx - x, dy = ty - y, T = Math.max(0.15, Math.hypot(dx, dy) / s);
  out.vx = dx / T; out.vy = (dy + G * T * T / 2) / T; return out;
}
// the height of a flight from (x, y) with (vx, vy) where it crosses x = 0 (the net), or Infinity if it never does
function heightAtNet(x, y, vx, vy) { if (vx === 0 || x * vx >= 0) return Infinity; const t = -x / vx; return y + vy * t - G * t * t / 2; }

class Player {
  constructor(team, i, human) {
    this.team = team; this.i = i; this.human = human;   // human: 0 for the CPU, else the person's number (1 or 2)
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.ox = 0; this.oy = 0; this.face = -side(team);
    this.ready = 0; this.air = false; this.blocking = false; this.anim = 'idle'; this.at = 0; this.charge = -1;
    this.tx = 0; this.jumpAt = -1; this.wantReady = -1; this.mx = 0; this.down = 0;
    this.in = { mx: 0, a: false, ap: false, ar: false, b: false };   // a person's input this step: move, hit held / pressed / released, jump pressed
    this.auto = false;    // a person's touches are helped (assist)
  }
  place(x) { this.down = 0; this.x = this.ox = x; this.y = this.oy = 0; this.vx = this.vy = 0; this.air = false; this.blocking = false; this.ready = 0; this.anim = 'idle'; this.charge = -1; this.jumpAt = -1; this.tx = x; this.wantReady = -1; }
  jump(block) { if (this.air || this.down > 0) return false; this.vy = JV; this.air = true; this.blocking = !!block; this.anim = block ? 'block' : 'jump'; this.at = 0; return true; }
  // keep to your own half and the sand around the court
  step(dt, speed) {
    this.ox = this.x; this.oy = this.y;
    const s = side(this.team), lo = s < 0 ? -10.5 : 0.3, hi = s < 0 ? -0.3 : 10.5;
    const want = this.down > 0 ? 0 : clamp(this.mx, -1, 1) * SPEED * speed;
    if (this.down > 0) { this.down -= dt; if (this.down <= 0) { this.anim = 'idle'; this.at = 0.35; } }
    if (!this.air) { const d = want - this.vx, a = (this.down > 0 ? 9 : ACC) * dt; this.vx += clamp(d, -a, a); }
    this.x = clamp(this.x + this.vx * dt, lo, hi);
    if (this.x === lo || this.x === hi) this.vx = 0;
    if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; this.air = false; this.blocking = false; if (this.anim === 'jump' || this.anim === 'block' || this.anim === 'spike') this.anim = 'idle'; } }
    if (this.ready > 0) this.ready -= dt;
    this.at += dt;
    if (!this.air && this.at > 0.35 && this.anim !== 'idle' && this.anim !== 'serve' && this.anim !== 'dive') this.anim = Math.abs(this.vx) > 0.6 ? 'run' : 'idle';
    if (!this.air && this.anim === 'idle' && Math.abs(this.vx) > 0.6 && this.down <= 0) this.anim = 'run';
    if (Math.abs(this.vx) > 0.3) this.face = Math.sign(this.vx);
    else if (!this.air) this.face = -s;
  }
}

class Match {
  // o: {humans: [[team, slot]...] people and the player each drives (slot -1: the one the team picks), level, len (LENGTHS index), seed, sfx, assist}
  constructor(o) {
    this.level = o.level == null ? 1 : o.level; this.L = LEVELS[this.level]; this.len = LENGTHS[o.len == null ? 1 : o.len];
    this.rnd = rng(o.seed || 1); this.sfx = !!o.sfx; this.ev = [];
    this.levels = o.levels ? o.levels.slice() : [this.level, this.level];   // per team
    if (!o.levels) for (const [t] of o.humans || []) this.levels[t] = Math.max(1, this.level);   // a person's partner is never an Easy one
    this.p = [new Player(0, 0, 0), new Player(0, 1, 0), new Player(1, 0, 0), new Player(1, 1, 0)];
    this.ctl = [];   // per person: {team, fixed (a player) or null for auto}
    for (const [k, h] of (o.humans || []).entries()) {
      const team = h[0], slot = h[1];
      // in: the person's input, shared by whichever player they drive at the moment
      const c = { team, fixed: slot >= 0 ? this.p[team * 2 + slot] : null, cur: this.p[team * 2 + (slot >= 0 ? slot : 1)], n: k + 1, in: { mx: 0, a: false, ap: false, ar: false, b: false } };
      this.ctl.push(c); c.cur.in = c.in;
      if (slot >= 0) this.p[team * 2 + slot].human = k + 1;
    }
    this.assist = o.assist !== false;
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0, spin: 0, hard: false, live: false };
    this.score = [0, 0]; this.sets = [0, 0]; this.setNo = 1; this.serveTeam = this.rnd() < 0.5 ? 0 : 1; this.server = [0, 0];
    this.phase = 'serve'; this.pt = 0; this.t = 0; this.done = false; this.winner = -1;
    this.lastTeam = -1; this.lastP = null; this.touches = 0; this.lastKind = ''; this.rallyTouches = 0;
    this.plan = [null, null];    // per team: {p, kind} the player taking the next touch
    this.brainT = [0, 0];       // per team: time to the next fresh read of the ball
    this.pred = [{ x: 0, t: 0 }, { x: 0, t: 0 }];
    this.dig = [{ id: -1, miss: false, off: 0 }, { id: -1, miss: false, off: 0 }];   // per team: whether it reaches the current hard ball  // per team: the last read of where the ball comes down
    this.stats = { rallies: 0, touches: 0, kills: 0, aces: 0, blocks: 0, errors: 0, net: 0, out: 0, serveErr: 0, digs: 0 };
    this.newPoint();
  }
  get sv() { return this.p[this.serveTeam * 2 + this.server[this.serveTeam]]; }
  // everyone to their spots for a serve
  newPoint() {
    const st = this.serveTeam, s = side(st), rs = -s;
    for (const P of this.p) {
      const me = side(P.team);
      if (P === this.sv) P.place(s * SERVE_X);
      else if (P.team === st) P.place(me * 2.2);
      else P.place(me * (P.i === this.server[P.team] ? 5.4 : 2.6));
      P.face = -me;
    }
    this.sv.anim = 'serve'; this.sv.charge = -1;
    const b = this.ball; b.x = b.ox = this.sv.x - s * 0.35; b.y = b.oy = 1.2; b.vx = b.vy = 0; b.live = false; b.hard = false;
    this.phase = 'serve'; this.pt = 0; this.lastTeam = -1; this.lastP = null; this.touches = 0; this.plan = [null, null]; this.rallyTouches = 0;
    this.serveWait = 0.9 + this.rnd() * 0.8;
    for (const c of this.ctl) this.pickCtl(c);
  }
  // which player a person drives: their own (fixed), the server when serving, the team's planned toucher, else the one nearer the net
  pickCtl(c) {
    if (c.fixed) { c.cur = c.fixed; c.cur.in = c.in; return; }
    const a = this.p[c.team * 2], b = this.p[c.team * 2 + 1], pl = this.plan[c.team];
    let want = c.cur;
    if (this.phase === 'serve' && this.serveTeam === c.team) want = this.sv;
    // a hard ball gives no time to get used to another player, so control stays put and the partner digs what is nearer to them
    else if (pl && !(this.ball.hard && pl.n === 1)) want = pl.p;
    else if (this.phase === 'serve') want = Math.abs(a.x) > Math.abs(b.x) ? a : b;
    if (want !== c.cur) { if (c.cur) c.cur.human = 0; c.cur = want; }
    c.cur.human = c.n; c.cur.in = c.in;
    // the other one of the pair is the CPU's again
    for (const q of [a, b]) if (q !== c.cur && !this.ctl.some(o => o.cur === q || o.fixed === q)) q.human = 0;
  }
  emit(e) { if (this.sfx) this.ev.push(e); }
  // ---------- one step
  tick() {
    this.t += STEP; this.pt += STEP;
    const b = this.ball;
    if (this.phase === 'serve') { this.serveStep(); for (const P of this.p) { if (!P.human && P !== this.sv) this.idleMove(P); this.moveInput(P); P.step(STEP, this.speed(P)); } return; }
    if (this.phase === 'point' || this.phase === 'setend') {
      for (const P of this.p) { P.mx = 0; P.step(STEP, 1); }
      if (b.live) this.ballStep();
      if (this.pt > (this.phase === 'point' ? POINT_T : SET_T)) { if (this.done) this.phase = 'over'; else this.newPoint(); }
      return;
    }
    if (this.phase === 'over') return;
    // the rally
    for (let t = 0; t < 2; t++) this.brain(t);
    for (const P of this.p) { this.moveInput(P); P.step(STEP, this.speed(P)); }
    this.ballStep();
    if (this.phase === 'rally') for (const P of this.p) this.tryTouch(P);
  }
  // a long rally wears the CPU players down: after 24 touches they place the ball less and less well
  tired() { return 1 + Math.max(0, this.rallyTouches - 24) * 0.05; }
  speed(P) { return P.human ? 1 : LEVELS[this.levels[P.team]].speed; }
  // a person's movement, jump and hit button; a CPU player's are set by the brain
  moveInput(P) {
    if (!P.human) return;
    const I = P.in; P.mx = I.mx;
    if (I.ap) { P.ready = READY_T; }
    if (I.b && this.phase === 'rally') P.jump(Math.abs(P.x) < 1.6);
    // an attack for a person: the hit pressed on the ground near the net under a ball that will come down through spike height
    // schedules the jump so the hand meets the ball at the top of it (the press may come up to a second early)
    if (I.ap && !P.air && this.phase === 'rally' && this.spikeable(P)) {
      const ts = tDown(this.ball, SPIKE_Y), tj = JV / G;
      if (ts < tj + 1.1) P.jumpAt = Math.max(STEP / 2, ts - tj);
    }
    if (P.jumpAt > 0 && !P.air) { P.jumpAt -= STEP; if (P.jumpAt <= 0) { P.jump(false); P.jumpAt = -1; P.ready = JV / G + 0.15; } }
  }
  // a ball this player could spike: on their side, near the net, and coming down through spike height close to them
  spikeable(P) {
    const b = this.ball, s = side(P.team);
    // the third touch only: on the second a press sets (a second-ball attack needs a jump of your own)
    if (!b.live || b.x * s <= 0 || Math.abs(P.x) > 3.4 || !(this.lastTeam === P.team && this.touches === 2)) return false;
    const ts = tDown(b, SPIKE_Y); if (ts === Infinity) return false;
    const x = b.x + b.vx * ts;
    return x * s > 0 && Math.abs(x) < 3.2 && Math.abs(x - P.x) < 1.8;
  }
  // ---------- the serve
  serveStep() {
    const P = this.sv, b = this.ball, s = side(P.team);
    b.x = P.x - s * 0.35; b.y = 1.2 + Math.sin(this.pt * 3) * 0.05; b.vx = b.vy = 0;
    if (P.human) {
      const I = P.in;
      // hold the hit button to power up, let go to serve. Left and right aim short or deep
      if (I.ap) P.charge = 0;
      if (P.charge >= 0 && I.a) P.charge = Math.min(1, P.charge + STEP / 0.9);
      if (P.charge >= 0 && I.ar) this.serve(P.charge, -I.mx * s);
      return;
    }
    if (this.pt > this.serveWait) {
      const L = LEVELS[this.levels[P.team]], power = clamp(L.smart * 0.75 + (this.rnd() - 0.5) * 0.4, 0, 0.95);
      this.serve(power, (this.rnd() - 0.5) * 1.6);
    }
  }
  // power 0..1 (a high float serve to a flat hard one), aim -1 short to 1 deep
  serve(power, aim) {
    const P = this.sv, b = this.ball, s = side(P.team), L = LEVELS[this.levels[P.team]], r = this.rnd;
    const human = !!P.human, errK = human ? 0.6 : L.err * this.tired();
    b.x = P.x - s * 0.3; b.y = 2.75;
    const depth = clamp(4.8 + aim * 2.2, 2.4, 7.4) + (r() - 0.5) * (0.6 + power * 2.2) * errK;
    const tx = -s * depth, apex = lerp(6.2, 3.3, power) + (r() - 0.5) * 0.5 * errK;
    lob(b.x, b.y, tx, BALL_R, apex, b);
    // a hard serve flies flatter and can find the net
    if (power > 0.5 && r() < (power - 0.5) * 0.3 * errK) { if (r() < 0.5) b.vy *= 0.8; else lob(b.x, b.y, -s * (8.4 + r() * 1.5), BALL_R, apex, b); }
    b.live = true; b.hard = power > 0.75; b.spin = 8 + power * 10;
    P.anim = 'spike'; P.at = 0; P.charge = -1;
    if (P.human === 0) P.jump(false);
    this.phase = 'rally'; this.pt = 0; this.lastTeam = P.team; this.lastP = P; this.touches = 3; this.lastKind = 'serve'; this.rallyTouches = 0;
    this.emit({ k: 'serve', p: P, power });
    for (const c of this.ctl) this.pickCtl(c);
  }
  // ---------- the ball: gravity, the net, the sand
  ballStep() {
    const b = this.ball; b.ox = b.x; b.oy = b.y;
    b.vy -= G * STEP; const nx = b.x + b.vx * STEP, ny = b.y + b.vy * STEP;
    // the net: a vertical band from the sand to the tape. Crossing it below the tape, the ball falls back
    if (b.live && (b.x < 0) !== (nx < 0) || (b.live && Math.abs(nx) < BALL_R && ny < NET_H)) {
      if (ny < NET_H - BALL_R * 0.3) {
        b.vx = -b.vx * 0.25; b.x = Math.sign(b.x || -b.vx) * (BALL_R + 0.02); b.y = ny; b.hard = false;
        this.emit({ k: 'net' }); return;
      }
    }
    // the tape: a ball clipping it loses speed and may roll over or drop back
    const dx = nx, dy = ny - NET_H, d = Math.hypot(dx, dy);
    if (b.live && d < BALL_R + 0.03 && Math.abs(nx) < 0.3) {
      const nX = dx / (d || 1), nY = dy / (d || 1), vn = b.vx * nX + b.vy * nY;
      if (vn < 0) { b.vx -= 1.5 * vn * nX; b.vy -= 1.5 * vn * nY; b.vx *= 0.7; this.emit({ k: 'tape' }); }
    }
    b.x = nx; b.y = ny;
    // blocks
    if (b.live) for (const P of this.p) if (P.blocking && P.air) this.tryBlock(P);
    if (b.y <= BALL_R && b.live) { b.y = BALL_R; this.land(); }
    if (!b.live && b.y <= BALL_R) { b.y = BALL_R; b.vy = -b.vy * 0.25; b.vx *= 0.5; }
  }
  tryBlock(P) {
    const b = this.ball, s = side(P.team);
    if (Math.abs(P.x) > 1.2 || b.vx * s <= 0 || this.lastTeam === P.team) return;
    const h = b.y - P.y;
    if (h < BLOCK_LO || h > BLOCK_HI || b.x * s < -0.45 || b.x * s > Math.abs(P.x) + 0.35) return;
    // one chance per attack: the hitter may go round, over or off the hands
    if (P.blockId === this.rallyTouches) return; P.blockId = this.rallyTouches;
    if (this.rnd() > (P.human ? 0.55 : 0.45) * clamp(1.4 - Math.abs(P.vy) / 3, 0.3, 1)) return;
    // stuffed back into the attackers' court, or softened up into the blockers' own
    const up = this.rnd() < 0.3;
    if (up) { b.vx = s * 2 + (this.rnd() - 0.5); b.vy = 3.5; }
    else { b.vx = -s * (2.5 + Math.abs(b.vx) * 0.25); b.vy = -Math.abs(b.vy) * 0.3 - 1; }
    b.hard = false; this.lastTeam = P.team; this.lastP = P; this.touches = 1; this.lastKind = 'block';
    this.stats.blocks++; this.emit({ k: 'block', p: P });
    // the block counts as the first touch, as on the beach, and the blocker may play the next one too
    this.lastP = null;
  }
  // the ball reached the sand: in on a side wins it for the other team, out counts against whoever touched it last
  land() {
    const b = this.ball, inside = Math.abs(b.x) <= COURT + BALL_R * 0.5, onLeft = b.x < 0;
    b.live = false; b.vy = -b.vy * 0.25; b.vx *= 0.4;
    this.emit({ k: 'land', x: b.x });
    let win, why;
    if (inside) { win = onLeft ? 1 : 0; why = this.lastKind === 'serve' && this.lastTeam === win ? 'ace' : this.lastKind === 'spike' && this.lastTeam === win ? 'kill' : this.lastKind === 'block' && this.lastTeam === win ? 'stuff' : 'in'; }
    else { win = this.lastTeam < 0 ? (onLeft ? 1 : 0) : 1 - this.lastTeam; why = 'out'; }
    this.point(win, why);
  }
  point(win, why) {
    const s = this.stats; s.rallies++; this.ball.live = false;   // a fault ends the rally with the ball still in the air: it must not score again when it lands
    if (why === 'ace') s.aces++; else if (why === 'kill') s.kills++; else if (why === 'out') { s.out++; s.errors++; if (this.lastKind === 'serve') s.serveErr++; } else if (why === 'net' || why === 'four') s.errors++;
    this.score[win]++; this.lastWin = win; this.lastWhy = why;
    // side-out: the team that wins the rally serves, and a team takes turns between its two servers
    if (win !== this.serveTeam) { this.serveTeam = win; this.server[win] ^= 1; }
    this.phase = 'point'; this.pt = 0; this.plan = [null, null];
    const tgt = this.len.pts, a = this.score[win], o = this.score[1 - win];
    let setWon = a >= tgt && a - o >= 2;
    this.emit({ k: 'point', team: win, why });
    if (setWon) {
      this.sets[win]++;
      if (this.sets[win] >= this.len.sets) { this.done = true; this.winner = win; this.emit({ k: 'over', team: win }); this.phase = 'point'; }
      else { this.phase = 'setend'; this.emit({ k: 'set', team: win }); }
      this.lastSet = this.score.slice(); this.setNo++;
      if (!this.done) { this.score = [0, 0]; }
    }
  }
  // set or match point for a team, for the banner
  pointFor(t) {
    const tgt = this.len.pts, a = this.score[t], o = this.score[1 - t];
    if (!(a + 1 >= tgt && a + 1 - o >= 2)) return '';
    return this.sets[t] + 1 >= this.len.sets ? 'Match point' : 'Set point';
  }
  // ---------- touching the ball
  tryTouch(P) {
    const b = this.ball; if (!b.live) return;
    if (this.lastP === P) return;   // no one touches twice in a row
    const s = side(P.team), dx = b.x - P.x, h = b.y - P.y;
    if (Math.abs(dx) > DIVE) return;
    if (P.down > 0) return;
    const inAir = P.air && h >= SPK_LO && h <= SPK_HI, onGround = !P.air && h >= LO && h <= (b.hard ? HI_HARD : HI);
    // a dive: a low ball just out of reach, for a player who pressed (a person) or who is going for it (the CPU)
    if (!inAir && !onGround && !P.air && P.ready > 0 && h >= 0.08 && h <= DIVE_HI && Math.abs(dx) <= DIVE && b.vy < 0 && b.x * side(P.team) >= 0) {
      P.vx = Math.sign(dx) * 5.5; P.down = DOWN_T; this.touch(P, false, false, true); if (P.down > 0) { P.anim = 'dive'; P.face = Math.sign(dx) || P.face; } return;
    }
    if (Math.abs(dx) > REACH) return;
    if (!inAir && !onGround) return;
    // a ball on the far side of the net cannot be reached
    if (b.x * s < 0) return;
    // a person touches when ready, or with help when the ball would otherwise be lost; the CPU when its plan says so
    const wanted = P.ready > 0 || (P.human && this.assist && (h < 0.9 || (b.vy < 0 && h < 1.5)) && !P.air);
    if (!wanted) return;
    this.touch(P, inAir, P.ready > 0);
  }
  touch(P, inAir, clean, dive) {
    const b = this.ball, s = side(P.team), r = this.rnd, L = LEVELS[this.levels[P.team]];
    if (this.lastTeam !== P.team) this.touches = 0;
    this.touches++; this.rallyTouches++; this.stats.touches++;
    if (this.touches > 3) { this.point(1 - P.team, 'four'); return; }
    const inSpeed = Math.hypot(b.vx, b.vy), hard = b.hard;
    // the quality of the touch: the player's skill, the pace of the incoming ball, and how cleanly it was met
    let err = (P.human ? 0.7 : L.err * this.tired()) * (1 + Math.max(0, inSpeed - 8) / 9) * (clean ? 1 : 1.9) * (dive ? 1.3 : 1);
    if (hard && this.touches === 1) this.stats.digs++;
    const g = () => (r() + r() + r() - 1.5) * 1.2;
    let kind;
    const nearNet = Math.abs(P.x) < 3.4, high = b.y > NET_H + 0.35;
    if (inAir && high && nearNet) {
      // a spike: aimed deep or short by the stick (a person) or at the gap (the CPU)
      kind = 'spike';
      let depth;
      if (P.human) depth = 4.2 + (P.in.mx * -s) * 2.6;
      else depth = this.spikeSpot(P.team, L);
      depth = clamp(depth + g() * 0.6 * err, 0.8, 9.2);
      const miss = r() < 0.07 * err ? (r() < 0.55 ? 'long' : 'net') : '';
      if (miss === 'long') depth = 8.3 + r() * 1.5;
      const speed = (P.human ? 16 : L.pace) + r() * 2;
      drive(b.x, b.y, -s * depth, BALL_R, speed, b);
      // a spike from too low or too far must loop to clear the net
      const hn = heightAtNet(b.x, b.y, b.vx, b.vy);
      if (miss === 'net') { b.vy -= 3 + r() * 2; }
      else if (hn < NET_H + 0.15) { if (r() < 0.25 * err) { /* into the net */ } else lob(b.x, b.y, -s * depth, BALL_R, b.y + 0.4, b); }
      b.hard = true; b.spin = 14;
    } else if (this.touches >= 3) {
      // the last touch must go over: a high free ball to the deep part of the other court
      kind = 'free';
      const depth = clamp(5 + g() * 1.5 * err, 1, 9.5);
      lob(b.x, b.y, -s * depth, BALL_R, 5 + r(), b); b.hard = false; b.spin = 4;
      // from right under the tape only a steep ball clears it: higher and shorter until it does
      const nx = b.x - s * BALL_R; for (let k = 1; k < 12 && heightAtNet(nx, b.y, b.vx, b.vy) < NET_H + 0.3; k++) lob(b.x, b.y, -s * Math.max(0.5, depth * (1 - k * 0.08)), BALL_R, 5 + k * 0.2, b);
    } else if (this.touches === 1) {
      // the pass: up to the setting spot near the net
      kind = 'pass';
      // a shank: a hard ball off the arms flies anywhere, and usually loses the point. Likelier as a rally drags on
      if (r() < (hard ? 0.13 : 0.03) * err + Math.max(0, this.rallyTouches - 14) * 0.008) {
        const tx = r() < 0.6 ? s * (8.5 + r() * 3) : -s * (1 + r() * 9);
        lob(b.x, b.y, tx, BALL_R, 2.6 + r() * 2.5, b); kind = 'shank';
      } else lob(b.x, b.y, s * clamp(1.4 + g() * 0.9 * err, 0.4, 6), 2.2, 4.6 + g() * 0.5 * err, b);
      b.hard = false; b.spin = 3;
    } else {
      // the set: high and close to the net for the attacker
      kind = 'set';
      const tx = s * clamp(1.0 + g() * 0.55 * err, 0.3, 4), apex = 4.4 + g() * 0.35 * err;
      lob(b.x, b.y, tx, 2.9, apex, b); b.hard = false; b.spin = 2;
    }
    if (kind === 'shank') this.stats.shanks = (this.stats.shanks || 0) + 1;
    P.anim = kind === 'spike' ? 'spike' : kind === 'set' ? 'set' : 'bump'; P.at = 0; P.ready = 0; P.jumpAt = -1;
    this.lastTeam = P.team; this.lastP = P; this.lastKind = kind;
    this.emit({ k: 'touch', p: P, kind, n: this.touches });
    this.plan[P.team] = null; this.plan[1 - P.team] = null; this.brainT = [0, 0];
    for (const c of this.ctl) this.pickCtl(c);
  }
  // where the CPU spikes: away from the deep defender, shallow if they play deep
  spikeSpot(team, L) {
    const s = side(team), d1 = this.p[(1 - team) * 2], d2 = this.p[(1 - team) * 2 + 1], r = this.rnd;
    if (r() > L.smart) return 2 + r() * 5;
    const back = Math.max(Math.abs(d1.x), Math.abs(d2.x));
    return back > 5 ? 2.2 + r() * 1.2 : 6.2 + r();
  }
  // ---------- the team brain: who takes the next touch, where everyone stands, when to jump
  brain(t) {
    const b = this.ball, s = side(t), L = LEVELS[this.levels[t]], me = [this.p[t * 2], this.p[t * 2 + 1]];
    this.brainT[t] -= STEP;
    const comingOver = b.vx * s > 0 && b.x * s < 0, onOurs = b.x * s >= 0;
    if (this.brainT[t] <= 0) {
      this.brainT[t] = L.react * (0.8 + this.rnd() * 0.4);
      // a fresh read of the ball: where it comes down to touch height on our side
      const P = this.pred[t];
      const ourTurn = b.live && (onOurs || comingOver) && !(this.lastTeam === t && this.touches >= 3);
      if (ourTurn) {
        const nextN = this.lastTeam === t ? this.touches + 1 : 1;
        // the attack: hit the set at the top of a jump near the net
        const spike = nextN === 3 || (nextN === 2 && L.smart > 0.9 && this.rnd() < 0.08);
        const h = nextN === 1 ? 0.95 : nextN === 2 ? 2.0 : 1.2;
        let tt = tDown(b, h), x = b.x + b.vx * tt;
        if (spike) { const ts = tDown(b, 3.0); if (ts < Infinity && Math.abs(b.x + b.vx * ts) < 3.2) { tt = ts; x = b.x + b.vx * ts; } }
        // a ball that never comes down to touch height (it is already below it): play it where it is
        if (!(tt < Infinity)) { tt = 0; x = b.x; }
        P.x = x; P.t = tt; P.n = nextN; P.spike = spike && tDown(b, 3.0) < Infinity;
        // a hard hit: the defenders may simply not get there in time. Decided once per ball, so a fresh read cannot fix it
        if (b.hard && nextN === 1) {
          const D = this.dig[t];
          // long rallies wear the defence down, so they end (tired)
          if (D.id !== this.rallyTouches) { D.id = this.rallyTouches; const tired = clamp(1 - (this.rallyTouches - 12) * 0.02, 0.4, 1); D.miss = this.rnd() > tired * (this.lastKind === 'serve' ? 1 - (1 - L.dig) * 0.45 : L.dig); D.off = (this.rnd() < 0.5 ? -1 : 1) * (1.6 + this.rnd()); }
        }
        const pl = this.plan[t];
        // a CPU defender's read of a hard ball stands: a second look would correct a misread
        if (pl && b.hard && nextN === 1 && !pl.p.human) { pl.t = P.t; } else if (!pl || pl.n !== nextN || Math.abs(pl.x - P.x) > 0.6) {
          // whoever gets there first, never the player who touched last
          let best = null, bt = Infinity;
          for (const q of me) {
            if (this.lastP === q && this.lastTeam === t) continue;
            const tr = Math.abs(q.x - P.x) / SPEED + (q.human ? -0.05 : 0);
            if (tr < bt) { bt = tr; best = q; }
          }
          // the misread moves only a CPU defender: a person makes their own mistakes
          if (best && !best.human && b.hard && nextN === 1 && this.dig[t].miss) P.x += this.dig[t].off;
          this.plan[t] = best ? { p: best, x: P.x, t: P.t, n: nextN, spike: P.spike } : null;
          for (const c of this.ctl) if (c.team === t) this.pickCtl(c);
        } else { pl.x = P.x; pl.t = P.t; pl.spike = P.spike; }
      } else this.plan[t] = null;
    }
    const pl = this.plan[t];
    for (const q of me) {
      if (q.human) continue;
      q.mx = 0;
      if (pl && pl.p === q) {
        // the toucher: stand under the ball, a little behind it, and get ready as it arrives
        const off = pl.spike ? -s * 0.25 : -s * 0.15, tx = pl.x + off, dt = tDown(b, pl.n === 1 ? 0.95 : 2.0);
        if (pl.spike && !q.air) {
          const ts = tDown(b, 3.05), tJump = JV / G;
          q.mx = clamp((tx - q.x) * 3, -1, 1);
          if (ts < Infinity && ts <= tJump + 0.02 && Math.abs(tx - q.x) < 1.2) q.jump(false);
          if (ts < tJump + 0.6) q.ready = READY_T;
        } else {
          q.mx = clamp((tx - q.x) * 3, -1, 1);
          if (dt < 0.4 || b.vy < 0 && Math.abs(b.x - q.x) < 1.1 && b.y - q.y < 2.6) q.ready = READY_T;
          if (q.air) q.ready = READY_T;
        }
      } else if (pl) {
        // the partner: to the setting spot for the pass, out wide to approach for the attack
        const n = pl.n, tx = n === 1 ? s * 1.3 : n === 2 ? s * 3.2 : s * 4.5;
        q.mx = clamp((tx - q.x) * 2, -1, 1);
      } else this.defend(q, t, L);
    }
  }
  // without the ball: one at the net to block, one deep. Jump to block a spike that is coming
  defend(q, t, L) {
    const s = side(t), b = this.ball, mate = this.p[t * 2 + (1 - q.i)];
    const front = Math.abs(q.x) <= Math.abs(mate.x) || mate.human && !this.ctl.length;
    let tx = front ? s * 0.7 : s * 5.2;
    // the other team is about to attack: the blocker shadows the ball at the net and jumps on time
    const opp = 1 - t, attacking = this.lastTeam === opp && this.touches === 2 && b.x * s < 0 && Math.abs(b.x) < 3;
    if (front && attacking) {
      tx = s * 0.6;
      const ts = tDown(b, 3.0);
      if (!q.air && ts < 0.42 && ts > 0.28 && q.blockRoll !== this.rallyTouches) { q.blockRoll = this.rallyTouches; if (this.rnd() < L.block) q.jump(true); }
    }
    if (!front && attacking) tx = s * 4.6;
    q.mx = clamp((tx - q.x) * 2, -1, 1);
  }
  // a CPU idle walk to the serve spots
  idleMove(P) { P.mx = 0; }
}
