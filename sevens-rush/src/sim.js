// ============================================================
//  SEVENS RUSH — simulation: ball, players, AI, keepers, rules
// ============================================================
const DIFF = {
  dec: [0.72, 0.48, 0.3, 0.18],
  err: [0.12, 0.08, 0.036, 0.012],
  spd: [0.82, 0.89, 0.96, 1.04],
  aggr: [0.45, 0.75, 1.05, 1.35],
  keep: [-0.22, -0.09, 0, 0.05],
  react: [0.1, 0.05, 0.02, 0],
  vision: [0.2, 0.55, 0.85, 1],
  rob: [0.45, 0.6, 0.8, 1],   // a CPU player's chance to take the ball off a person, against its chance against another CPU player
};
const REST = 0.7; // seconds without a touch of the controls after which a person's player defends by itself, until the next touch (assist)
// game seconds of added time per stoppage. Real referees add roughly 30 s per
// substitution or booking and about a minute per goal or treated injury
const ADD_T = { base: 25, foul: 15, yellow: 25, red: 45, pen: 40, goal: 45, offside: 8, injury: [55, 95] };
const OFF_TOL = 0.3; // metres past the line before a player counts as offside
const ST_CODE = { run: 0, slide: 1, getup: 2, fallen: 3, stumble: 4, tackle: 5, dive: 6, down: 7, hold: 8, celebrate: 9, gone: 10, throw: 11, walk: 12, bicycle: 13 };
const ST_NAME = Object.keys(ST_CODE);

class Ball {
  constructor() { this.place(0, 0); this.rot = 0; }
  place(x, y, z = 0) {
    this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = 0; this.spin = 0;
    this.owner = null; this.held = null; this.passTarget = null; this.kind = ''; this.kickT = 9;
    this.px = x; this.py = y; this.pz = z; this.last = this.last || null;
  }
  get speed() { return Math.sqrt(this.vx * this.vx + this.vy * this.vy); }
}

class Player {
  constructor(team, idx, ros, slot) {
    this.team = team; this.idx = idx; this.gk = idx === 0; this.ros = ros;
    this.name = ros.name; this.num = ros.num; this.slot = slot;
    const r = team.def.r, v = ros.v;
    const st = (b, vv) => clamp((b + (vv - 0.5) * 16) / 100, 0.4, 0.99);
    this.pace = st(r[0], v[0]); this.shoot = st(r[1], v[1]); this.passS = st(r[2], v[2]);
    this.defS = st(r[3], v[3]); this.keep = st(r[4], v[4]);
    if (slot && slot[2] === 'F') this.shoot = Math.min(0.99, this.shoot + 0.06);
    if (slot && slot[2] === 'D') this.defS = Math.min(0.99, this.defS + 0.06);
    this.ctrlS = (this.passS * 0.6 + this.pace * 0.4);
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.px = 0; this.py = 0; this.z = 0; this.vz = 0;
    this.face = 0; this.state = 'run'; this.st = 0; this.anim = Math.random() * 6;
    this.noTouch = 0; this.tackleCD = 0; this.stamina = 1; this.sprinting = false;
    this.tx = 0; this.ty = 0; this.urg = 0; this.dvx = 0; this.dvy = 0; this.want = null;
    this.ctrl = null; this.dec = 0; this.buf = null; this.charge = 0; this.chargeK = '';
    this.kickT = 0; this.yellow = 0; this.off = false; this.gone = false; this.diveDir = 0;
    this.icpt = 9; this.ix = 0; this.iy = 0; this.slideBall = false; this.slideHit = false;
    this.react = 0; this.mark = null; this.lookX = 0; this.lookY = 0; this.holdZ = 1.15; this.holdT = 0;
    this.supT = 0; this.supX = 0; this.supY = 0; this.runT = 0; this.pts = 0;
  }
  get active() { return !this.off; }
  get canAct() { return this.state === 'run' || this.state === 'tackle'; }
}

class Team {
  constructor(side, ti, dir) {
    this.side = side; this.ti = ti; this.def = TEAMS[ti]; this.dir = dir;
    this.kit = this.def.kit; this.pat = this.def.pat; this.score = 0; this.players = []; this.humans = [];
    this.form = FORMATIONS[this.def.form];
    this.sty = STYLES[this.def.style] || STYLES.balanced;
    this.stats = { shots: 0, onT: 0, poss: 0, fouls: 0, yel: 0, red: 0, corners: 0, saves: 0 };
    this.opp = null; this.chaser = null; this.chaser2 = null; this.presser = null; this.cover = null;
  }
  get name() { return this.def.name; }
  get gkp() { return this.players[0]; }
  get level() { return this.lvl != null ? this.lvl : this.humans.length ? 2 : SETTINGS.difficulty; }
}

class Match {
  constructor(o) {
    this.mode = o.mode || 'exhibition';
    this.polls = o.polls !== false;
    this.onEnd = o.onEnd || null;
    this.needWinner = !!o.needWinner;
    this.ball = new Ball();
    const t0 = new Team(0, o.home, 1), t1 = new Team(1, o.away, -1);
    t0.opp = t1; t1.opp = t0; this.teams = [t0, t1];
    if (o.forms) this.teams.forEach((t, i) => { if (FORMATIONS[o.forms[i]]) t.form = FORMATIONS[o.forms[i]]; });
    if (colorDist(t0.kit[0], t1.kit[0]) < 120 || colorDist(t0.kit[2], t1.kit[0]) < 60 && colorDist(t0.kit[0], t1.kit[0]) < 160) { t1.kit = t1.def.alt; t1.pat = t1.def.altPat; }
    const GKC = ['#ffcf33', '#2ec27e', '#ff7a1a', '#e83e8c', '#3d7bff', '#9ad0ff', '#c6ff3a', '#b388ff', '#ffffff'];
    const okGk = (c, others) => others.every(o => colorDist(c, o) > 130);
    t0.gkCol = okGk(t0.def.gk, [t0.kit[0], t1.kit[0]]) ? t0.def.gk : GKC.find(c => okGk(c, [t0.kit[0], t1.kit[0]]));
    t1.gkCol = okGk(t1.def.gk, [t0.kit[0], t1.kit[0], t0.gkCol]) ? t1.def.gk : GKC.find(c => okGk(c, [t0.kit[0], t1.kit[0], t0.gkCol]));
    for (const t of this.teams) {
      t.gkCol = t.gkCol || t.def.gk;
      const ros = ROSTERS[t.ti];
      t.players.push(new Player(t, 0, ros[0], [0.02, 0, 'G']));
      t.form.slots.forEach((s, i) => t.players.push(new Player(t, i + 1, ros[i + 1], s)));
    }
    this.players = [...t0.players, ...t1.players];
    if (this.mode === 'training') for (const p of t1.players) if (!p.gk) { p.off = true; p.gone = true; p.x = p.px = 999; }
    // humans
    this.ctrls = []; this.ndevs = []; this.nctl = 0;
    (o.ctrls || []).forEach(c => this.addCtrl(c.side, c.dev, c.nid));
    this.ref = { x: 0, y: -8, px: 0, py: -8, vx: 0, vy: 0, face: 0, anim: 0, card: null, cardT: 0 };
    this.halfLen = (o.minutes || SETTINGS.minutes) * 30;
    this.clock = 0; this.half = 1; this.time = 0; this.pt = 0; this.phase = 'set';
    // added time, in game seconds, for the current half: a small base plus every stoppage
    // addedMin is what the board shows once regulation time is up (0 = not shown yet)
    this.added = ADD_T.base; this.addedMin = 0;
    // offside: offs lists the players caught offside by the last kick, until a new
    // phase of play. restart marks the first kick of a set piece (some are exempt)
    this.offOn = this.mode !== 'training' && this.mode !== 'shootout' && (o.offside != null ? !!o.offside : !!SETTINGS.offside);
    this.offs = null; this.restart = null; this.offLine = null;
    this.banner = null; this.toast = null; this.shake = 0; this.flash = 0;
    this.nets = [{ a: 0, v: 0, y: 0, z: 1 }, { a: 0, v: 0, y: 0, z: 1 }];
    this.parts = []; for (let i = 0; i < 260; i++) this.parts.push({ life: 0 });
    this.weather = o.weather || (SETTINGS.weather ? WX[SETTINGS.weather - 1] : WX[Math.floor(Math.random() * 4)]);
    this.fa = FRIC_A * (this.weather === 'rain' ? 0.72 : this.weather === 'snow' ? 1.45 : 1); this.fb = FRIC_B * (this.weather === 'rain' ? 0.8 : this.weather === 'snow' ? 1.25 : 1);
    this.rest = this.weather === 'snow' ? 0.34 : this.weather === 'rain' ? 0.44 : 0.52;
    // footing: players speed up, stop and turn less sharply on a wet or snowy pitch
    this.grip = this.weather === 'snow' ? 0.72 : this.weather === 'rain' ? 0.84 : 1;
    this.goals = []; this.strict = rnd(0.7, 1.1); this.possTeam = t0; this.tick_ = 0;
    this.path = new Float32Array(41 * 3); this.excite = 0; this.crowdT = 0;
    this.rec = new ReplayBuf(this.players.length);
    this.firstKick = Math.random() < 0.5 ? 0 : 1;
    this.dbg = { pass: 0, passOk: 0, steal: 0, slide: 0 }; this.lastPass = null;
    this.pending = null; this.set = null; this.so = null; this.paused = false; this.result = null;
    for (const p of this.players) { const sp = this.shapePos(p, false, 0, 0); p.x = p.px = sp[0]; p.y = p.py = sp[1]; p.face = p.team.dir > 0 ? 0 : Math.PI; }
    if (this.mode === 'shootout') { this.startShootout(); }
    else if (this.mode === 'training') { this.trainRestart(); this.say('Training', 'Score as many as you can · pause to finish', '#ffd23f', 2.4, true); }
    else {
      this.startSet('kickoff', this.teams[this.firstKick], 0, 0);
      if (this.mode !== 'demo') { const wl = { day: 'Sunny afternoon', night: 'Under the floodlights', rain: 'Pouring rain', snow: 'Snow on the pitch' }[this.weather]; this.say(t0.def.name + '  v  ' + t1.def.name, wl + ' · ' + (o.minutes || SETTINGS.minutes) + ' minute match', '#ffd23f', 2.4, true); }
    }
  }

  // adds a human controller. nid numbers it (online guests mirror the host's numbers, so a late joiner
  // or a dropped controller never shifts the others). Online guests' controllers live outside Devices,
  // so menus never read them: the match polls them itself (ndevs)
  addCtrl(side, dev, nid) {
    const t = this.teams[side], i = nid != null ? nid : this.nctl, cols = ['#27e0ff', '#ffd23f', '#ff5fa2', '#8dff5a'];
    const ctl = { dev, team: t, player: null, col: cols[i % 4], label: 'P' + (i + 1), nid: i, after: null, swT: 0, idle: 0 };
    this.nctl = Math.max(this.nctl, i + 1);
    t.humans.push(ctl); this.ctrls.push(ctl);
    if (dev.type === 'net') this.ndevs.push(dev);
    return ctl;
  }

  // ---------------------------------------------------------- helpers
  maxSpeed(p) {
    let s = p.gk ? 5.9 : 5.5 + p.pace * 1.6;
    if (!p.ctrl) s *= DIFF.spd[p.team.level];
    if (this.ball.owner === p) s *= 0.9;
    if (p.sprinting && p.stamina > 0.02) s *= 1 + 0.3 * clamp(p.stamina * 1.6, 0.35, 1);
    return s;
  }
  ownGoalX(t) { return -t.dir * P.HL; }
  inBox(x, y, gx) { return Math.abs(x - gx) < P.BOXD && Math.abs(y) < P.BOXW / 2 && Math.sign(x) === Math.sign(gx); }
  oppsOf(p) { return p.team.opp.players; }
  say(text, sub, col, dur = 1.6, big = false) { this.banner = { text, sub, col: col || '#fff', t: 0, dur, big }; }
  burst(x, y, z, n, col, spd = 3, up = 2, size = 0.06, life = 0.6) {
    for (let i = 0, k = 0; i < this.parts.length && k < n; i++) {
      const q = this.parts[i]; if (q.life > 0) continue; k++;
      const a = Math.random() * TAU, s = Math.random() * spd;
      q.x = x; q.y = y; q.z = z; q.vx = Math.cos(a) * s; q.vy = Math.sin(a) * s; q.vz = Math.random() * up;
      q.life = q.max = life * rnd(0.6, 1.2); q.col = col; q.size = size; q.conf = false;
    }
  }
  confetti(x, y) {
    const cols = ['#ffd23f', '#ff5a4e', '#27e0ff', '#ffffff', '#8dff5a', '#ff5fa2'];
    for (let i = 0, k = 0; i < this.parts.length && k < 120; i++) {
      const q = this.parts[i]; if (q.life > 0) continue; k++;
      q.x = x + rnd(-6, 6); q.y = y + rnd(-10, 10); q.z = rnd(6, 14); q.vx = rnd(-1, 1); q.vy = rnd(-1, 1); q.vz = rnd(-1, 0.5);
      q.life = q.max = rnd(2.5, 4); q.col = cols[i % cols.length]; q.size = 0.12; q.conf = true; q.ph = Math.random() * 6;
    }
  }

  // ---------------------------------------------------------- set pieces
  startSet(type, team, x, y) {
    const b = this.ball;
    b.place(x, y, type === 'throw' ? 2.05 : 0);
    this.set = { type, team, x, y, taker: null, ready: false, t: 0, aiT: rnd(0.45, 0.85), aimX: 0, aimY: 0, idle: 0 };
    this.offs = null; this.restart = type;
    this.phase = 'set'; this.pt = 0;
    for (const p of this.players) { if (p.off) continue; if (p.state !== 'run') { p.state = 'run'; p.z = 0; } p.buf = null; p.charge = 0; p.sprinting = false; p.hurtT = 0; }
    const outfield = team.players.filter(p => !p.gk && !p.off);
    let taker;
    if (type === 'goalkick') taker = team.gkp;
    else if (type === 'pen') taker = (this.so ? this.so.taker : outfield.slice().sort((a, c) => c.shoot - a.shoot)[0]);
    else if (type === 'corner') taker = outfield.filter(p => p.slot[2] === 'M').sort((a, c) => dist(a.x, a.y, x, y) - dist(c.x, c.y, x, y))[0] || outfield[0];
    else if (type === 'kickoff') taker = outfield.slice().sort((a, c) => c.slot[0] - a.slot[0])[0];
    else if (type === 'free' && dist(x, y, team.dir * P.HL, 0) < 30) taker = outfield.slice().sort((a, c) => (c.shoot - a.shoot) * 20 - dist(c.x, c.y, x, y) * 0.05 + dist(a.x, a.y, x, y) * 0.05)[0];
    else taker = outfield.slice().sort((a, c) => dist(a.x, a.y, x, y) - dist(c.x, c.y, x, y))[0];
    this.set.taker = taker;
    this.arrange();
    // controllers: attacking humans take the taker
    for (const c of this.ctrls) {
      if (c.team === team) { if (c === team.humans[0] || !team.humans[0].player || team.humans[0].player === taker) { if (!(taker.gk)) this.switchTo(c, taker); else this.switchTo(c, this.bestSwitch(c, null)); } }
      else this.switchTo(c, this.bestSwitch(c, null));
      c.after = null;
    }
    const names = { kickoff: 'Kick-off', throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', free: 'Free kick', pen: 'Penalty!' };
    if (type !== 'kickoff' && !this.so) this.toast = { text: names[type], sub: team.def.name, t: 0, dur: 1.8, col: team.kit[0] };
    if (type === 'corner') team.stats.corners++;
  }
  arrange() {
    const s = this.set, b = this.ball, T = s.team;
    for (const p of this.players) {
      if (p.off) continue;
      const t = p.team, d = t.dir, att = t === T;
      let pos;
      if (p.gk) {
        const gx = this.ownGoalX(t);
        pos = [gx + d * 1.2, clamp(b.y * 0.12, -1.5, 1.5)];
        if (s.type === 'pen' && !att) pos = [gx + d * 0.15, 0];
        if (this.so && att) pos = [gx + d * 3, -P.HW + 3];
      } else if (s.type === 'kickoff') {
        pos = this.shapePos(p, false, 0, 0);
        pos[0] = d > 0 ? Math.min(pos[0], -1.2) : Math.max(pos[0], 1.2);
        if (!att && dist(pos[0], pos[1], 0, 0) < P.CR + 0.6) { const a = Math.atan2(pos[1], pos[0]); pos = [Math.cos(a) * (P.CR + 0.8), Math.sin(a) * (P.CR + 0.8)]; }
        if (att && p.slot[2] === 'F' && p !== s.taker) pos = [-d * 0.6, 2.4];
      } else if (s.type === 'pen') {
        const ex = -this.ownGoalX(T.opp) * -1; // goal attacked by T
        const gx = T.dir * P.HL, lineX = gx - T.dir * (P.BOXD + 1.6);
        if (this.so) pos = [rnd(-3, 3), rnd(-4, 4) + (t === T ? 3 : -3)];
        else pos = [lineX - T.dir * rnd(0, 3), clamp(p.y, -P.BOXW / 2 + 1, P.BOXW / 2 - 1)];
      } else if (s.type === 'corner') {
        const gx = T.dir * P.HL, cy = Math.sign(s.y) || 1;
        const r = p.slot[2], fx = (v) => gx - T.dir * v;
        if (att) {
          const spots = { F: [fx(6.5), 0.5 * cy], M: [fx(9 + p.idx), -cy * (1.5 + p.idx * 0.8)], D: [fx(22), p.slot[1] * 8] };
          pos = spots[r] || [fx(10), 0];
          if (p.slot[2] === 'M' && p.slot[1] * cy > 0.3) pos = [fx(5), cy * (P.HW - 6)];
          if (r === 'D' && p.slot[1] * cy < 0 && T.form.slots.filter(q => q[2] === 'D').length < 3) pos = [fx(12), -cy * 2];
        } else {
          const spots = { D: [fx(3.5), p.slot[1] * 3], M: [fx(7 + (p.idx % 3) * 2), (p.idx % 3 - 1) * 4], F: [fx(24), 0] };
          pos = spots[r] || [fx(6), 0];
        }
      } else {
        pos = this.shapePos(p, att, b.x, b.y);
      }
      // keep opponents back from the ball
      if (!att && s.type !== 'kickoff') {
        const md = s.type === 'throw' ? 2.5 : 8.2, dd = dist(pos[0], pos[1], b.x, b.y);
        if (dd < md && !(s.type === 'pen')) { const a = dd > 0.01 ? Math.atan2(pos[1] - b.y, pos[0] - b.x) : Math.atan2(-b.y, this.ownGoalX(t) - b.x); pos = [b.x + Math.cos(a) * md, b.y + Math.sin(a) * md]; }
      }
      p.tx = clamp(pos[0], -P.HL - 1, P.HL + 1); p.ty = clamp(pos[1], -P.HW + 0.6, P.HW - 0.6);
    }
    // free-kick wall
    if (s.type === 'free') {
      const D = T.opp, gx = T.dir * P.HL, dg = dist(b.x, b.y, gx, 0);
      if (dg < 30) {
        const n = dg < 22 ? 3 : 2, ux = (gx - b.x) / dg, uy = -b.y / dg;
        const ws = D.players.filter(p => !p.gk && !p.off).sort((a, c) => dist(a.tx, a.ty, b.x, b.y) - dist(c.tx, c.ty, b.x, b.y)).slice(0, n);
        ws.forEach((p, i) => { const o = (i - (n - 1) / 2) * 0.72 + 0.35; p.tx = b.x + ux * 8.2 - uy * o; p.ty = b.y + uy * 8.2 + ux * o; p.wall = true; });
      }
      // attackers line up onside, level with the second-last defender
      if (this.offOn) {
        const d = T.dir; let l1 = -1e9, l2 = -1e9;
        for (const q of T.opp.players) { if (q.off) continue; const v = q.tx * d; if (v > l1) { l2 = l1; l1 = v; } else if (v > l2) l2 = v; }
        const lim = Math.max(l2, 0, b.x * d) - 0.8;
        for (const q of T.players) if (!q.off && !q.gk && q.tx * d > lim) q.tx = lim * d;
      }
    }
    const tk = s.taker;
    if (s.type === 'throw') { tk.tx = b.x; tk.ty = b.y - Math.sign(b.y) * 0.25; }
    else if (s.type === 'corner') { tk.tx = b.x - Math.sign(b.x) * 0.7; tk.ty = b.y - Math.sign(b.y) * 0.7; }
    else if (s.type === 'goalkick') { tk.tx = b.x - T.dir * 0.8; tk.ty = b.y; }
    else if (s.type === 'pen') { tk.tx = b.x - T.dir * 1.6; tk.ty = b.y + 0.4; }
    else { const gx = T.dir * P.HL; const a = Math.atan2(-b.y, gx - b.x); tk.tx = b.x - Math.cos(a) * 0.7; tk.ty = b.y - Math.sin(a) * 0.7; }
  }
  setUpdate(dt) {
    const s = this.set, b = this.ball, tk = s.taker;
    s.t += dt;
    if (!s.ready) {
      let far = 0;
      for (const p of this.players) {
        if (p.off) continue;
        const d = dist(p.x, p.y, p.tx, p.ty);
        if (d > 0.5) far++;
        this.seek(p, p.tx, p.ty, 1.2); p.sprinting = d > 4;
        p.lookX = b.x; p.lookY = b.y;
      }
      const tkd = dist(tk.x, tk.y, tk.tx, tk.ty);
      if (far === 0 || (s.t > 0.9 && tkd < 0.6) || s.t > 1.7 || (s.type === 'kickoff' && s.t > 1.2)) {
        const hard = s.type === 'kickoff' || s.type === 'pen' || s.type === 'corner';
        for (const p of this.players) { if (p.off) continue; if ((p === tk || p.wall || hard) && dist(p.x, p.y, p.tx, p.ty) > 0.4) { p.x = p.px = p.tx; p.y = p.py = p.ty; } p.sprinting = false; }
        s.ready = true; s.t = 0;
        if (s.type !== 'kickoff' && s.type !== 'pen') Sfx.whistle(1);
        if (s.type === 'pen' || s.type === 'kickoff') Sfx.whistle(1);
        if (s.type === 'throw') { tk.state = 'throw'; b.held = tk; tk.holdZ = 2.05; }
        if (s.type === 'goalkick') { }
        const gx = s.team.dir * P.HL;
        tk.face = Math.atan2(-b.y * 0.3 - b.y * (s.type === 'corner' ? 0.7 : 0), gx - b.x);
        if (s.type === 'throw') tk.face = Math.atan2(-Math.sign(b.y), s.team.dir * 0.6);
        if (s.type === 'goalkick') tk.face = s.team.dir > 0 ? 0 : Math.PI;
      }
      return;
    }
    // ready: taker stands at ball, others free
    tk.x = tk.tx; tk.y = tk.ty; tk.vx = tk.vy = 0; tk.dvx = tk.dvy = 0;
    if (b.held !== tk) { b.x = s.x; b.y = s.y; b.z = 0; b.vx = b.vy = b.vz = 0; }
    const c = this.setCtrl();
    for (const p of this.players) {
      if (p.off || p === tk) continue;
      if (p.ctrl && !(p.ctrl === c && c.player !== tk)) this.humanMove(p, p.ctrl, dt, true);
      else if (p.ctrl) { this.seek(p, p.tx, p.ty, 0.7); p.lookX = b.x; p.lookY = b.y; }
      else if (p.gk && s.type === 'pen' && p.team !== s.team) { p.vx = p.vy = 0; p.face = p.team.dir > 0 ? 0 : Math.PI; }
      else { const d = dist(p.x, p.y, p.tx, p.ty); this.seek(p, p.tx, p.ty, 0.7); p.lookX = b.x; p.lookY = b.y; }
      // keep distance
      if (p.team !== s.team && s.type !== 'pen') {
        const md = s.type === 'throw' ? 2 : s.type === 'kickoff' ? 0 : 8.0;
        const d = dist(p.x, p.y, b.x, b.y);
        if (d < md) { const k = (md - d) / Math.max(d, 0.01); p.x += (p.x - b.x) * k * 0.2; p.y += (p.y - b.y) * k * 0.2; }
      }
      if (s.type === 'kickoff') { const d = p.team.dir; if (d * p.x > -0.3) p.x = -d * 0.3; if (p.team !== s.team && dist(p.x, p.y, 0, 0) < P.CR) { const a = Math.atan2(p.y, p.x); p.x = Math.cos(a) * P.CR; p.y = Math.sin(a) * P.CR; } }
      if (s.type === 'pen' && !p.gk && !(this.so)) { const lineX = s.team.dir * (P.HL - P.BOXD - 1); if (s.team.dir * (p.x - lineX) > 0) p.x = lineX; }
    }
    // taker: the aim lives in tk.face, and tk.want pins it. Without that, move()
    // turned the standing taker back to its stale seek direction every tick, which
    // locked the arrow, the aim and the kick to one line (the "static arrow" bug)
    if (c) {
      const d = c.dev;
      if (Math.abs(d.s.x) + Math.abs(d.s.y) > 0.3) { const want = Math.atan2(d.s.y, d.s.x); tk.face = angNorm(tk.face + clamp(angNorm(want - tk.face), -3.2 * dt, 3.2 * dt)); s.idle = 0; }
      else s.idle += dt;
      tk.want = tk.face;
      const ax = Math.cos(tk.face), ay = Math.sin(tk.face);
      if (s.type === 'pen') { this.penHuman(tk, c, dt); return; }
      if (d.pr('pass')) return this.takeSet('pass', ax, ay, 0.5);
      if (d.pr('thru')) return this.takeSet('thru', ax, ay, 0.5);
      for (const k of ['shoot', 'lob']) {
        if (d.pr(k)) { tk.chargeK = k; tk.charge = 0.05; }
        if (tk.chargeK === k) {
          if (d.s[k]) tk.charge = Math.min(1, tk.charge + dt / 0.55);
          if (d.rl(k) || (tk.charge >= 1 && d.hold[k] > 0.7)) { const ch = tk.charge; tk.chargeK = ''; tk.charge = 0; return this.takeSet(k, ax, ay, ch, d.s.sprint); }
        }
      }
      if (s.idle > 9 && !d.s.shoot && !d.s.lob) this.aiTakeSet();
    } else {
      tk.want = tk.face;
      s.aiT -= dt;
      if (s.aiT <= 0) this.aiTakeSet();
    }
  }
  // the human who aims this set piece: the taker's controller, or for a goal kick
  // (keepers are never human-controlled) the team's first human
  setCtrl() {
    const s = this.set;
    if (!s || !s.taker) return null;
    if (s.taker.ctrl) return s.taker.ctrl;
    if (s.type === 'goalkick' && s.taker.gk && s.team.humans.length) return s.team.humans[0];
    return null;
  }
  // deterministic plan for a set piece (where the ball goes and to whom). takeSet
  // executes it and the renderer previews it, so the arrow shows the real target
  // modes: pass, lob, drive, shot, throw
  setPlan(kind, ax, ay, pw) {
    const s = this.set, tk = s.taker, b = this.ball, T = s.team, gx = T.dir * P.HL;
    const inPitch = (x, y) => [clamp(x, -P.HL + 0.6, P.HL - 0.6), clamp(y, -P.HW + 0.6, P.HW - 0.6)];
    const mate = (x, y, r) => { let q = null, bd = r; for (const p of T.players) { if (p === tk || p.off || p.gk) continue; const d = dist(p.x, p.y, x, y); if (d < bd) { bd = d; q = p; } } return q; };
    if (s.type === 'throw') {
      const long = kind === 'lob' || kind === 'shoot';
      const q = this.pickReceiver(tk, ax, ay, long ? 'lob' : 'ground');
      let tx, ty;
      if (q) { tx = q.x + q.vx * 0.6; ty = q.y + q.vy * 0.6; } else { const d = long ? 12 + pw * 12 : 8; tx = b.x + ax * d; ty = b.y + ay * d; }
      const d = dist(b.x, b.y, tx, ty), md = long ? 24 : 15;
      if (d > md) { tx = b.x + (tx - b.x) * md / d; ty = b.y + (ty - b.y) * md / d; }
      return { mode: 'throw', long, tx, ty, q };
    }
    if (kind === 'pass' || kind === 'thru') {
      let q = this.pickReceiver(tk, ax, ay, 'ground');
      if (!q) { let bs = 1e9; for (const r of T.players) { if (r === tk || r.off || r.gk) continue; const dx = r.x - tk.x, dy = r.y - tk.y, d = Math.hypot(dx, dy); const sc = d - (dx * ax + dy * ay) / (d || 1) * 8; if (sc < bs) { bs = sc; q = r; } } }
      if (q) return { mode: 'pass', tx: q.x, ty: q.y, q };
      const [tx, ty] = inPitch(b.x + ax * 12, b.y + ay * 12);
      return { mode: 'pass', tx, ty, q: null };
    }
    // a shot from a free kick or kick-off: aim where the arrow crosses the goal line
    if (kind === 'shoot' && (s.type === 'free' || s.type === 'kickoff') && ax * T.dir > 0.15) {
      const yAt = b.y + ay / ax * (gx - b.x);
      return { mode: 'shot', tx: gx, ty: clamp(yAt, -P.HW, P.HW) };
    }
    // lofted or driven ball: the landing spot is along the arrow, further with power
    const drive = kind === 'shoot';
    const reach = s.type === 'goalkick' ? 14 + pw * 34 : drive ? 10 + pw * 22 : 8 + pw * 26;
    const [tx, ty] = inPitch(b.x + ax * reach, b.y + ay * reach);
    return { mode: drive ? 'drive' : 'lob', tx, ty, q: mate(tx, ty, 5) };
  }
  takeSet(kind, ax, ay, pw, low) {
    const s = this.set, tk = s.taker, b = this.ball;
    if (s.type === 'pen') return;
    const c = this.setCtrl();
    const pl = this.setPlan(kind, ax, ay, pw);
    this.phase = 'play'; this.pt = 0;
    for (const p of this.players) p.wall = false;
    tk.state = 'run'; tk.want = null;
    if (s.type === 'goalkick') { this.ballSrc = 'keeper'; tk.noTouch = 0.5; }
    if (pl.mode === 'throw') {
      b.held = null; b.z = 2.05;
      const d = dist(b.x, b.y, pl.tx, pl.ty);
      const vz = pl.long ? 3.6 : 2.2, T = (vz + Math.sqrt(vz * vz + 2 * GRAV * (2.05 - 0.3))) / GRAV;
      const vh = d * AIR_K / (1 - Math.exp(-AIR_K * T));
      const a = Math.atan2(pl.ty - b.y, pl.tx - b.x) + gauss() * 0.03;
      this.kick(tk, Math.cos(a) * vh, Math.sin(a) * vh, vz, { kind: 'throw', target: pl.q, pw: 0.3 });
    }
    else if (pl.mode === 'pass') { if (pl.q) this.doPassTo(tk, pl.q, kind === 'thru' ? 'through' : 'ground'); else this.doPass(tk, ax, ay, 'ground'); }
    else if (pl.mode === 'shot') this.doShot(tk, ax, ay, pw, { low, set: true, aimY: pl.ty });
    else {
      const d = dist(b.x, b.y, pl.tx, pl.ty);
      const vz = pl.mode === 'drive' ? clamp(2.6 + d * 0.06, 3, 4.6) : clamp(4.8 + d * 0.15, 5, 11.5) * (low ? 0.6 : 1);
      this.lobTo(tk, pl.tx, pl.ty, vz, pl.q, 0);
    }
    // a keeper's kick has no controller of its own: hand the human the receiver
    if (c && !tk.ctrl && pl.q && !pl.q.gk) this.switchTo(c, pl.q);
  }
  aiTakeSet() {
    const s = this.set, tk = s.taker, b = this.ball, T = s.team, gx = T.dir * P.HL, lvl = T.level;
    if (s.type === 'pen') { const side = Math.random() < 0.15 ? 0 : (Math.random() < 0.5 ? -1 : 1); this.penShot(tk, side * rnd(0.55, 0.95), rnd(0.55, 0.85), Math.random() < 0.5); return; }
    if (s.type === 'kickoff') { const q = T.players.filter(p => p !== tk && !p.gk && !p.off).sort((a, c) => dist(a.x, a.y, 0, 0) - dist(c.x, c.y, 0, 0))[0]; this.phase = 'play'; tk.state = 'run'; this.doPassTo(tk, q, 'ground'); return; }
    if (s.type === 'corner') {
      this.phase = 'play'; tk.state = 'run';
      if (Math.random() < 0.15) { const q = T.players.filter(p => p !== tk && !p.off && !p.gk).sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))[0]; return this.doPassTo(tk, q, 'ground'); }
      const ins = T.players.filter(p => !p.off && !p.gk && p !== tk && Math.abs(p.x - gx) < 12 && Math.abs(p.y) < 9);
      const q = ins.length ? ins[Math.floor(Math.random() * ins.length)] : null;
      const tx = q ? q.x : gx - T.dir * rnd(5, 8), ty = q ? q.y : rnd(-3, 3);
      return this.lobTo(tk, tx, ty, rnd(6.5, 8.5), q, Math.sign(b.y) * -T.dir * rnd(0.4, 1.0) * (Math.random() < 0.5 ? 1 : -1));
    }
    if (s.type === 'free') {
      const dg = dist(b.x, b.y, gx, 0);
      this.phase = 'play'; tk.state = 'run';
      if (dg < 27 && Math.abs(b.y) < 14) {
        const k = T.opp.gkp, aimY = (k.y > b.y * 0.1 ? -1 : 1) * rnd(2.0, 2.9);
        const ax = gx - b.x, ay = aimY - b.y, l = Math.hypot(ax, ay);
        this.doShot(tk, ax / l, ay / l, rnd(0.55, 0.8), { set: true, aimY, tz: rnd(1.5, 2.1), spin: -Math.sign(aimY - b.y * 0.4) * T.dir * 0 + (aimY > b.y ? -1 : 1) * rnd(0.5, 1.1) * Math.sign(gx - b.x) });
        return;
      }
    }
    if (s.type === 'goalkick') { this.phase = 'play'; tk.state = 'run'; return this.keeperDistribute(tk, Math.random() < 0.35); }
    // generic: best pass
    this.phase = 'play'; tk.state = 'run';
    const opt = this.bestPass(tk, true);
    if (opt.q) { if (s.type === 'throw') { const a = Math.atan2(opt.q.y - b.y, opt.q.x - b.x); this.takeSet(opt.kind === 'lob' ? 'lob' : 'pass', Math.cos(a), Math.sin(a), 0.5); } else if (opt.kind === 'lob') this.lobTo(tk, opt.q.x + opt.q.vx * 0.8, opt.q.y + opt.q.vy * 0.8, null, opt.q); else this.doPassTo(tk, opt.q, opt.kind); }
    else { const a = Math.atan2(-b.y * 0.5, T.dir * 20); if (s.type === 'throw') this.takeSet('lob', Math.cos(a), Math.sin(a), 0.6); else this.doLob(tk, Math.cos(a), Math.sin(a), 0.7, {}); }
  }

  // ---------------------------------------------------------- penalties
  penHuman(tk, c, dt) {
    const d = c.dev;
    if (d.pr('shoot') || d.pr('pass') || d.pr('lob')) { tk.chargeK = 'pen'; tk.charge = 0.05; }
    if (tk.chargeK === 'pen') {
      if (d.s.shoot || d.s.pass || d.s.lob) tk.charge = Math.min(1, tk.charge + dt / 0.6);
      if (d.rl('shoot') || d.rl('pass') || d.rl('lob') || (tk.charge >= 1 && (d.hold.shoot > 0.8 || d.hold.pass > 0.8))) {
        const side = clamp(d.s.y * this.set.team.dir, -1, 1); // relative to shooter: up/down on screen
        const ch = tk.charge; tk.chargeK = ''; tk.charge = 0;
        this.penShot(tk, clamp(d.s.y, -1, 1), ch, d.s.sprint || d.s.x * this.set.team.dir < -0.5);
      }
    }
  }
  penShot(tk, side, pw, low) {
    const b = this.ball, T = tk.team, gx = T.dir * P.HL;
    this.phase = 'play'; this.pt = 0; tk.state = 'run';
    const aimY = side * (P.GW / 2 - 0.35);
    const ax = gx - b.x, ay = aimY - b.y, l = Math.hypot(ax, ay);
    const tz = low ? 0.25 : 0.4 + pw * 1.5 + Math.max(0, pw - 0.85) * 5;
    this.doShot(tk, ax / l, ay / l, pw, { pen: true, aimY, tz });
    // keeper reaction
    const k = T.opp.gkp, kc = T.opp.humans[0];
    let dir = 0, hi = false;
    const yg = this.ball.y + this.ball.vy * ((gx - this.ball.x) / this.ball.vx);
    if (kc) { const iy = kc.dev.s.y; dir = Math.abs(iy) > 0.3 ? Math.sign(iy) : 0; hi = kc.dev.s.lob || kc.dev.s.thru; }
    else {
      const read = 0.42 + k.keep * 0.25 + DIFF.keep[T.opp.level];
      const actual = Math.abs(yg) < 0.9 ? 0 : Math.sign(yg);
      if (Math.random() < read) dir = actual; else { const o = [-1, 0, 1].filter(v => v !== actual); dir = o[Math.floor(Math.random() * o.length)]; }
      hi = Math.random() < 0.3;
    }
    if (dir !== 0) { k.state = 'dive'; k.st = 0; k.diveDir = dir; k.vy = dir * (6.2 + k.keep * 2.2); k.vx = T.dir * 0.4; k.vz = hi ? 3.6 : 1.6; k.react = 0; }
    else { k.vz = hi ? 3.2 : 0; }
  }
  startShootout() {
    this.so = { k: [[], []], turn: this.firstKick, n: [0, 0], wait: 0, kicking: false, done: false };
    this.phase = 'so'; this.pt = 0;
    this.say('Penalty shoot-out', '', '#ffd23f', 2.2, true);
    this.soNext();
  }
  soNext() {
    const so = this.so, T = this.teams[so.turn];
    T.dir = 1; T.opp.dir = -1;
    const order = T.players.filter(p => !p.gk && !p.off).sort((a, c) => c.shoot - a.shoot);
    so.taker = order[so.n[so.turn] % order.length];
    so.kicking = true; so.res = null;
    for (const p of this.players) { p.state = 'run'; p.z = 0; }
    this.startSet('pen', T, P.HL - P.PEN, 0);
    for (const c of this.ctrls) { if (c.team === T) this.switchTo(c, so.taker); }
  }
  soResolve(goal) {
    const so = this.so; if (so.res !== null) return;
    so.res = goal ? 1 : 0; so.k[so.turn].push(so.res); so.n[so.turn]++; so.wait = 1.8;
    if (!goal) { this.say('Saved!', '', '#ff5a4e', 1.4); Sfx.ooh(); }
  }
  soCheck() {
    const so = this.so, a = so.k[0].reduce((s, v) => s + v, 0), b = so.k[1].reduce((s, v) => s + v, 0);
    const na = so.k[0].length, nb = so.k[1].length;
    if (na <= 5 && nb <= 5 && !(na === 5 && nb === 5)) {
      if (a + (5 - na) < b || b + (5 - nb) < a) return true;
      return false;
    }
    return na === nb && a !== b;
  }

  // ---------------------------------------------------------- kicks
  kick(p, vx, vy, vz, o) {
    const b = this.ball;
    // offside is judged at the moment a team-mate plays the ball. Throw-ins, goal kicks
    // and corners are exempt
    const rs = this.restart; this.restart = null;
    this.offs = this.offOn && !this.so && rs !== 'throw' && rs !== 'goalkick' && rs !== 'corner' ? this.offsideSnap(p) : null;
    b.owner = null; b.held = null; b.vx = vx; b.vy = vy; b.vz = vz; b.spin = o.spin || 0;
    b.last = p; b.lastTeam = p.team; b.passTarget = o.target || null; b.kind = o.kind; b.kickT = 0; b.kicker = p;
    b.hot = (o.kind === 'shot' || o.kind === 'header') && (o.pw || 0) > 0.82;
    if (b.z < 0.02 && vz > 0) b.z = 0.02;
    p.noTouch = o.kind === 'shot' || o.kind === 'lob' ? 0.3 : 0.22; p.kickT = 0.3; p.buf = null; p.charge = 0; p.chargeK = '';
    const pw = o.pw != null ? o.pw : Math.min(1, Math.hypot(vx, vy) / 28);
    if (o.kind === 'throw') Sfx.thud(); else Sfx.kick(pw);
    if (b.z < 0.4) this.burst(b.x, b.y, 0.05, 3 + pw * 6, this.weather === 'snow' ? '#ffffff' : this.weather === 'rain' ? '#bcd6ff' : '#5fa04a', 2 + pw * 3, 2, 0.05, 0.45);
    if (pw > 0.75 && o.kind === 'shot') this.shake = Math.max(this.shake, 0.18);
    // human: switch to receiver, aftertouch
    const c = p.ctrl;
    if (c) {
      rumble(c.dev, 50 + pw * 90, pw * 0.8, 0.25 + pw * 0.3);
      const l = Math.hypot(vx, vy) || 1;
      c.after = (o.kind === 'shot' || o.kind === 'lob' || o.kind === 'cross') ? { t: 0.5, ux: vx / l, uy: vy / l, kind: o.kind } : null;
      if (o.target && !o.target.ctrl && !o.target.gk) this.switchTo(c, o.target);
    }
    if (o.target && o.target.team === p.team) { o.target.buf = null; }
    this.dbg['k_' + o.kind] = (this.dbg['k_' + o.kind] || 0) + 1; if (this.ballSrc) { this.dbg['s_' + this.ballSrc] = (this.dbg['s_' + this.ballSrc] || 0) + 1; this.ballSrc = null; }
    if (o.kind === 'pass') { this.dbg.pass++; this.lastPass = p.team; this.lastPasser = p; } else this.lastPass = null;
  }
  passSpeed(d, v1) {
    const c = this.fa / this.fb; let lo = v1, hi = 40;
    for (let i = 0; i < 24; i++) {
      const v0 = (lo + hi) / 2, t = Math.log((v0 + c) / (v1 + c)) / this.fb, x = (v0 - v1) / this.fb - c * t;
      if (x < d) lo = v0; else hi = v0;
    }
    return (lo + hi) / 2;
  }
  pressureOn(p) { let m = 99; for (const q of this.oppsOf(p)) { if (q.off) continue; const d = dist(p.x, p.y, q.x, q.y); if (d < m) m = d; } return m; }
  pickReceiver(p, ax, ay, kind) {
    let best = null, bs = 1e9;
    for (const q of p.team.players) {
      if (q === p || q.off) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d < 2.2 || d > (kind === 'lob' ? 48 : 38)) continue;
      if (q.gk && (kind !== 'ground' || d > 22)) continue;
      const cs = (dx * ax + dy * ay) / d; if (cs < (kind === 'lob' ? 0.72 : 0.62)) continue;
      const ang = Math.acos(clamp(cs, -1, 1));
      let sc = ang * 2.4 + d * (kind === 'lob' ? 0.004 : 0.028) + (q.gk ? 1.5 : 0);
      if (kind !== 'lob') for (const r of this.oppsOf(p)) { if (r.off) continue; if (segDist(r.x, r.y, p.x, p.y, q.x, q.y) < 1.1) { sc += 0.35; break; } }
      if (sc < bs) { bs = sc; best = q; }
    }
    return best;
  }
  doPass(p, ax, ay, kind) {
    const q = this.pickReceiver(p, ax, ay, kind === 'through' ? 'ground' : kind);
    if (q) return this.doPassTo(p, q, kind, true);
    const b = this.ball, d = kind === 'through' ? 16 : 12;
    let tx = clamp(b.x + ax * d, -P.HL + 0.5, P.HL - 0.5), ty = clamp(b.y + ay * d, -P.HW + 0.5, P.HW - 0.5);
    const dd = dist(b.x, b.y, tx, ty), v0 = clamp(this.passSpeed(dd, 3), 7, 26);
    const a = Math.atan2(ty - b.y, tx - b.x) + gauss() * (0.02 + (1 - p.passS) * 0.04);
    this.kick(p, Math.cos(a) * v0, Math.sin(a) * v0, 0, { kind: 'pass', pw: v0 / 28 });
  }
  doPassTo(p, q, kind, human) {
    const b = this.ball, T = p.team;
    if (!q) return;
    let tx = q.x, ty = q.y, arrive = 4.5, v0 = 12;
    for (let i = 0; i < 3; i++) {
      const d = dist(b.x, b.y, tx, ty); v0 = this.passSpeed(d, arrive);
      const tt = d / ((v0 + arrive) / 2);
      tx = q.x + q.vx * tt * 0.85; ty = q.y + q.vy * tt * 0.85;
      if (kind === 'through') {
        const rx = q.vx * T.dir > 1 ? q.vx : T.dir * 6, ry = q.vy;
        const rl = Math.hypot(rx, ry) || 1; const lead = 5 + Math.min(4, dist(b.x, b.y, q.x, q.y) * 0.12);
        tx = q.x + rx / rl * lead; ty = q.y + ry / rl * lead * 0.6; arrive = 2.2;
      }
    }
    tx = clamp(tx, -P.HL + 0.6, P.HL - 0.6); ty = clamp(ty, -P.HW + 0.6, P.HW - 0.6);
    const d = dist(b.x, b.y, tx, ty);
    v0 = clamp(this.passSpeed(d, arrive), 6.5, 27);
    const pres = this.pressureOn(p) < 1.6 ? 0.03 : 0;
    const err = 0.012 + (1 - p.passS) * 0.045 + pres + (p.ctrl ? 0 : DIFF.err[T.level] * 0.5) + (p.firstTime ? 0.02 : 0);
    const a = Math.atan2(ty - b.y, tx - b.x) + gauss() * err;
    this.kick(p, Math.cos(a) * v0 * rnd(0.97, 1.03), Math.sin(a) * v0 * rnd(0.97, 1.03), 0, { kind: 'pass', target: q, pw: v0 / 28 });
  }
  lobTo(p, tx, ty, vz, q, spin = 0) {
    const b = this.ball;
    const d = dist(b.x, b.y, tx, ty);
    if (vz == null) vz = clamp(4.8 + d * 0.15, 5, 11.5);
    const z0 = b.z;
    const T = (vz + Math.sqrt(vz * vz + 2 * GRAV * z0)) / GRAV;
    const vh = d * AIR_K / (1 - Math.exp(-AIR_K * T));
    const err = 0.015 + (1 - p.passS) * 0.045 + (p.ctrl ? 0 : DIFF.err[p.team.level] * 0.5);
    const a = Math.atan2(ty - b.y, tx - b.x) + gauss() * err;
    // compensate curl: aim slightly against spin
    const comp = spin * 3.2 * T * T * 0.5 * 0.5 / Math.max(d, 1);
    const ca = a - comp;
    this.kick(p, Math.cos(ca) * vh * rnd(0.96, 1.04), Math.sin(ca) * vh * rnd(0.96, 1.04), vz * rnd(0.97, 1.03), { kind: 'lob', target: q, spin, pw: 0.5 + vz / 22 });
  }
  doLob(p, ax, ay, pw, o = {}) {
    const b = this.ball, T = p.team, X = b.x * T.dir, gx = T.dir * P.HL;
    const crossing = X > P.HL - 21 && Math.abs(b.y) > 7 && ax * T.dir > -0.3;
    let tx, ty, q = null, vz;
    if (crossing) {
      // cross into box: aim with input
      const cx = gx - T.dir * (5.5 + pw * 4), cy = clamp(-Math.sign(b.y) * 1 + ay * 4.5, -6, 6);
      let best = 9; for (const r of T.players) { if (r === p || r.off || r.gk) continue; const d = dist(r.x, r.y, cx, cy); if (d < best) { best = d; q = r; } }
      tx = q ? lerp(cx, q.x, 0.5) : cx; ty = q ? lerp(cy, q.y, 0.5) : cy;
      vz = o.low ? 2.6 : 6.2 + pw * 2;
    } else {
      q = this.pickReceiver(p, ax, ay, 'lob');
      if (q && dist(q.x, q.y, b.x, b.y) > 8) { tx = q.x + q.vx * 1.2; ty = q.y + q.vy * 1.2; vz = clamp(4.8 + dist(b.x, b.y, tx, ty) * 0.14, 5, 11) * (0.85 + pw * 0.3); }
      else { q = null; const d = 9 + pw * 30; tx = b.x + ax * d; ty = b.y + ay * d; vz = 5 + pw * 5.5; }
      if (o.low) vz *= 0.5;
    }
    this.lobTo(p, tx, ty, vz, q, 0);
    if (p.ctrl && p.ctrl.after) p.ctrl.after.kind = 'lob';
  }
  doShot(p, ax, ay, pw, o = {}) {
    const b = this.ball, T = p.team, gx = T.dir * P.HL;
    { const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; }
    const tgx = gx - b.x, tgy = -b.y, tgd = Math.hypot(tgx, tgy) || 1;
    const toward = (ax * tgx + ay * tgy) / tgd;
    let tx, ty, tz;
    if (toward > 0.2 || !p.ctrl || o.pen || o.set) {
      let aimY = o.aimY;
      if (aimY == null) {
        if (p.ctrl && Math.abs(ay) > 0.22) aimY = clamp(ay * 1.35, -1, 1) * (P.GW / 2 - 0.35);
        else { const k = T.opp.gkp; aimY = (k.y > b.y * 0.15 ? -1 : 1) * rnd(0.6, 2.6); if (!p.ctrl) aimY = (k.y > 0 ? -1 : 1) * rnd(1.4, 2.9); }
      }
      tx = gx + T.dir * 0.3; ty = aimY;
      tz = o.tz != null ? o.tz : o.low ? 0.15 + pw * 0.25 : 0.3 + pw * 1.35 + Math.max(0, pw - 0.84) * 6;
      if (o.header) tz = 0.3 + pw * 1.2;
    } else { tx = b.x + ax * 35; ty = b.y + ay * 35; tz = 2.5; }
    let vh = (15 + pw * 14 + p.shoot * 4.5);
    if (o.header) vh *= 0.6; if (o.volley) vh *= 1.06; if (o.pen) vh = 19 + pw * 7;
    const pres = this.pressureOn(p) < 1.5 ? 1 : 0;
    const sig = 0.014 + (1 - p.shoot) * 0.045 + pw * pw * 0.028 + (o.firstTime ? 0.018 : 0) + (o.volley ? 0.035 : 0) + (o.header ? 0.028 : 0) + pres * 0.025 + (p.ctrl ? 0 : DIFF.err[T.level]) + (o.pen ? -0.01 : 0);
    const d = dist(b.x, b.y, tx, ty);
    const a = Math.atan2(ty - b.y, tx - b.x) + gauss() * sig;
    const r = Math.min(0.9, d * AIR_K / vh);
    const Tt = -Math.log(1 - r) / AIR_K;
    let vz = (tz - b.z + 0.5 * GRAV * Tt * Tt) / Tt + gauss() * sig * 7;
    if (o.low && !o.header) vz = Math.min(vz, 1.2);
    this.kick(p, Math.cos(a) * vh, Math.sin(a) * vh, vz, { kind: o.header ? 'header' : 'shot', spin: o.spin != null ? o.spin : (p.ctrl ? 0 : gauss() * 0.25), pw });
    this.ball.kind = 'shot';
    if (o.header) p.z = Math.max(p.z, 0.25);
    T.stats.shots++;
    // on target?
    const tl = (gx - b.x) / (this.ball.vx || 1e-6);
    if (tl > 0) { const yg = b.y + this.ball.vy * tl, zg = b.z + vz * tl - 0.5 * GRAV * tl * tl; if (Math.abs(yg) < P.GW / 2 && zg < P.GH) T.stats.onT++; }
    this.excite = Math.max(this.excite, 0.6);
  }
  // aerial / first-time contact
  firstTime(p, k, ch) {
    const b = this.ball, T = p.team, gx = T.dir * P.HL;
    const c = p.ctrl, d = c ? c.dev : null;
    let ax = d && (Math.abs(d.s.x) + Math.abs(d.s.y) > 0.2) ? d.s.x : Math.cos(p.face), ay = d && (Math.abs(d.s.x) + Math.abs(d.s.y) > 0.2) ? d.s.y : Math.sin(p.face);
    const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
    p.firstTime = true;
    if (k === 'shoot') {
      const behindGoal = ((gx - p.x) * Math.cos(p.face) + (-p.y) * Math.sin(p.face)) < -1;
      if (b.z > 1.25 && b.z < 2.5 && behindGoal && dist(p.x, p.y, gx, 0) < 22) {
        // bicycle kick
        p.state = 'bicycle'; p.st = 0; p.vz = 3; p.z = 0.1;
        const tx = gx, ty = rnd(-2.4, 2.4);
        const a = Math.atan2(ty - b.y, tx - b.x) + gauss() * (0.06 + (1 - p.shoot) * 0.05);
        const vh = 18 + p.shoot * 6;
        this.kick(p, Math.cos(a) * vh, Math.sin(a) * vh, rnd(-1, 2.5), { kind: 'shot', pw: 0.9 });
        this.ball.kind = 'shot'; T.stats.shots++; this.say('Bicycle kick!', '', '#ffd23f', 1.2);
      } else if (b.z > 1.2) {
        const tg = { aimY: d && Math.abs(ay) > 0.25 ? ay * 2.6 : undefined };
        this.doShot(p, (gx - b.x), -b.y, Math.max(ch, 0.5), { header: true, firstTime: true, aimY: tg.aimY });
      } else this.doShot(p, ax, ay, Math.max(ch, 0.45), { volley: b.z > 0.35, firstTime: true, low: d && d.s.sprint });
    } else if (k === 'pass' || k === 'thru') this.doPass(p, ax, ay, k === 'thru' ? 'through' : 'ground');
    else if (k === 'lob') this.doLob(p, ax, ay, Math.max(ch, 0.4), { low: d && d.s.sprint });
    p.firstTime = false;
  }
  autoHeader(p) {
    this.ballSrc = 'hdr_' + (this.ball.kind || 'x');
    const b = this.ball, T = p.team, gx = T.dir * P.HL, X = p.x * T.dir;
    p.z = Math.max(p.z, 0.3);
    if (X > P.HL - 15 && Math.abs(p.y) < 12 && !p.ctrl) { this.doShot(p, gx - b.x, -b.y, rnd(0.5, 0.9), { header: true }); return; }
    if (p.ctrl) {
      const d = p.ctrl.dev; let ax = d.s.x, ay = d.s.y;
      if (Math.abs(ax) + Math.abs(ay) < 0.2) { ax = T.dir; ay = -p.y * 0.03; }
      const l = Math.hypot(ax, ay); ax /= l; ay /= l;
      this.kick(p, ax * 11, ay * 11, 2.5, { kind: 'header', pw: 0.4 }); return;
    }
    // defensive header: flatter and longer, toward the wing, so it does not hang up for another header
    if (X < -6) { this.kick(p, T.dir * 12.5, Math.sign(p.y || 1) * 7.5, 3.4, { kind: 'header', pw: 0.5 }); return; }
    const opt = this.bestPass(p, false);
    if (opt.q && dist(p.x, p.y, opt.q.x, opt.q.y) < 18) { const a = Math.atan2(opt.q.y - b.y, opt.q.x - b.x); const dd = dist(b.x, b.y, opt.q.x, opt.q.y); this.kick(p, Math.cos(a) * (4 + dd * 0.55), Math.sin(a) * (4 + dd * 0.55), 1.0, { kind: 'header', target: opt.q, pw: 0.4 }); }
    else this.kick(p, T.dir * 9, -p.y * 0.1, 1.5, { kind: 'header', pw: 0.4 });
  }

  // ---------------------------------------------------------- controllers
  bestSwitch(c, exclude) {
    let best = null, bt = 1e9;
    for (const p of c.team.players) {
      if (p.gk || p.off || p === exclude || (p.ctrl && p.ctrl !== c)) continue;
      const t = p.icpt + (p.state === 'run' ? 0 : 0.6);
      if (t < bt) { bt = t; best = p; }
    }
    return best;
  }
  switchTo(c, p) {
    if (!p || c.player === p) return;
    if (p.ctrl && p.ctrl !== c) return;
    if (c.player) { c.player.ctrl = null; c.player.charge = 0; c.player.chargeK = ''; c.player.sprinting = false; }
    c.player = p; p.ctrl = c; c.swT = 0;
  }
  updateControllers(dt) {
    const b = this.ball;
    for (const c of this.ctrls) {
      c.swT += dt;
      if (!c.player || c.player.off || c.player.gk) { const p = this.bestSwitch(c, null); if (c.player && c.player.gk) { c.player.ctrl = null; c.player = null; } this.switchTo(c, p); }
      if (this.phase === 'set') continue;
      const t = c.team, me = c.player;
      if (b.owner && b.owner.team === t && b.owner !== me && !b.owner.gk && !b.owner.ctrl) {
        // the human closest to the ball carrier takes him
        const others = t.humans.filter(h => h !== c && h.player);
        if (!others.some(h => dist(h.player.x, h.player.y, b.x, b.y) < dist(me.x, me.y, b.x, b.y))) this.switchTo(c, b.owner);
      }
      if (c.dev.pr('swit') && b.owner !== me) { const p = this.bestSwitch(c, me); this.switchTo(c, p); continue; }
      const defending = !b.owner || b.owner.team !== t;
      const incomingMine = b.passTarget && b.passTarget.team === t && !b.owner;
      if (SETTINGS.autoSwitch && defending && !incomingMine && c.swT > 0.25 && me && me.chargeK === '' && me.state === 'run' && !me.buf) {
        const p = this.bestSwitch(c, null);
        if (p && p !== me && p.icpt < me.icpt - 0.45 - (b.owner ? 0 : 0.2)) this.switchTo(c, p);
      }
      // aftertouch
      if (c.after) {
        c.after.t -= dt;
        if (c.after.t <= 0 || b.owner || b.held || b.last !== me && b.kicker !== me) c.after = null;
        else {
          const ix = c.dev.s.x, iy = c.dev.s.y, a = c.after;
          const perp = ix * -a.uy + iy * a.ux, along = ix * a.ux + iy * a.uy;
          b.spin = clamp(b.spin + perp * 5.5 * dt, -1.8, 1.8);
          if (b.z > 0.15 && a.kind === 'shot') b.vz += -along * 4.5 * dt;
          if (b.z > 0.15 && a.kind === 'lob') { const k = 1 + along * 0.5 * dt; b.vx *= k; b.vy *= k; }
        }
      }
    }
  }

  // ---------------------------------------------------------- movement
  seek(p, tx, ty, urg) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const ms = this.maxSpeed(p) * Math.min(urg, 1.0);
    if (d < 0.12) { p.dvx = 0; p.dvy = 0; return; }
    const s = Math.min(ms, d * 3.2);
    p.dvx = dx / d * s; p.dvy = dy / d * s; p.want = Math.atan2(dy, dx);
  }
  humanMove(p, c, dt, setMode) {
    const d = c.dev, b = this.ball;
    let ix = d.s.x, iy = d.s.y;
    const has = b.owner === p;
    if (!has && SETTINGS.assist && (ix || iy) && !setMode && !(b.owner && b.owner.team === p.team)) {
      let ux = p.ix - p.x, uy = p.iy - p.y; const ul = Math.hypot(ux, uy);
      if (ul > 0.5) {
        ux /= ul; uy /= ul; const m = Math.hypot(ix, iy); const dot = (ix * ux + iy * uy) / m;
        if (SETTINGS.assist === 2 ? dot > -0.2 : dot > 0.55) { const k = SETTINGS.assist === 2 ? 0.75 : 0.55; ix = lerp(ix / m, ux, k) * m; iy = lerp(iy / m, uy, k) * m; const nl = Math.hypot(ix, iy) || 1; ix = ix / nl * m; iy = iy / nl * m; }
      }
    }
    if (!has && !setMode && d.s.pass && d.hold.pass > 0.16 && !(b.owner && b.owner.team === p.team) && !b.held) {
      const gx = this.ownGoalX(p.team), tx = b.owner ? b.x + (gx - b.x) * 0.04 : p.ix, ty = b.owner ? b.y * 0.98 : p.iy;
      const ux = tx - p.x, uy = ty - p.y, ul = Math.hypot(ux, uy);
      if (ul > 0.35) { ix = ux / ul; iy = uy / ul; } else { ix = 0; iy = 0; }
    }
    const mag = Math.min(1, Math.hypot(ix, iy));
    p.sprinting = !!d.s.sprint && mag > 0.1;
    const ms = this.maxSpeed(p);
    p.dvx = ix * ms; p.dvy = iy * ms;
    p.want = mag > 0.15 ? Math.atan2(iy, ix) : null;
    if (mag < 0.15) { p.lookX = b.x; p.lookY = b.y; }
  }
  // nobody at the controls for a moment, and the ball is not at this player's feet: play on with the team instead of standing still
  resting(p, c, dt) {
    const s = c.dev.s; if (Math.abs(s.x) + Math.abs(s.y) > 0.15 || s.pass || s.shoot || s.lob || s.thru || s.sprint || this.ball.owner === p || p.chargeK) c.idle = 0; else c.idle += dt;
    return !!SETTINGS.assist && c.idle > REST;
  }
  humanThink(p, c, dt) {
    const d = c.dev, b = this.ball, T = p.team;
    this.humanMove(p, c, dt, false);
    if (p.state !== 'run') return;
    const mag = Math.hypot(d.s.x, d.s.y);
    const ax = mag > 0.2 ? d.s.x / mag : Math.cos(p.face), ay = mag > 0.2 ? d.s.y / mag : Math.sin(p.face);
    const has = b.owner === p;
    if (has) {
      if (d.pr('pass')) { this.doPass(p, ax, ay, 'ground'); return; }
      if (d.pr('thru')) { this.doPass(p, ax, ay, 'through'); return; }
      for (const k of ['shoot', 'lob']) {
        if (d.pr(k)) { p.chargeK = k; p.charge = 0.05; }
        if (p.chargeK === k) {
          if (d.s[k]) p.charge = Math.min(1, p.charge + dt / 0.5);
          if (d.rl(k) || (p.charge >= 1 && d.hold[k] > 0.62)) {
            const ch = p.charge; p.chargeK = ''; p.charge = 0;
            if (k === 'shoot') this.doShot(p, ax, ay, ch, { low: !!d.s.sprint && ch < 0.95 ? d.s.sprint : false });
            else this.doLob(p, ax, ay, ch, { low: !!d.s.sprint });
            return;
          }
        }
      }
      return;
    }
    // without the ball
    if (p.chargeK && p.buf) { if (d.s[p.chargeK === 'thru' ? 'thru' : p.chargeK]) p.charge = Math.min(1, p.charge + dt / 0.5); }
    const near = dist(p.x, p.y, b.x, b.y);
    const incoming = !b.owner && !b.held && (p.icpt < 0.7 || b.passTarget === p || (b.z > 0.6 && near < 3.5));
    const oppHas = b.owner && b.owner.team !== T;
    for (const k of ['shoot', 'pass', 'lob', 'thru']) {
      if (!d.pr(k)) continue;
      if (b.held && b.held.team === T && b.held.gk) { this.keeperDistribute(b.held, k === 'lob', ax, ay); return; }
      if (incoming) { p.buf = { k, t: 0.55 }; p.chargeK = k; p.charge = 0.3; return; }
      if (k === 'shoot' && (oppHas || (!b.owner && near < 6))) { this.startSlide(p); return; }
      if (k === 'pass' && near < 2.3 && (oppHas || !b.owner)) { this.startTackle(p); return; }
    }
  }
  startSlide(p) {
    if (p.state !== 'run' || p.tackleCD > 0) return;
    const b = this.ball; let a = p.want != null ? p.want : p.face;
    if (!p.ctrl) a = Math.atan2(b.y + b.vy * 0.25 - p.y, b.x + b.vx * 0.25 - p.x);
    p.face = a; p.state = 'slide'; p.st = 0; p.slideBall = false; p.slideHit = false;
    const sp = Math.max(Math.hypot(p.vx, p.vy), 4) + 5.2;
    p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.tackleCD = 1.1;
    this.burst(p.x, p.y, 0.05, 8, (this.weather === 'snow' ? '#ffffff' : this.weather === 'rain' ? '#bcd6ff' : '#6db352'), 2.5, 1.5, 0.05, 0.6);
  }
  startTackle(p) {
    if (p.state !== 'run' || p.tackleCD > 0) return;
    const b = this.ball; const a = Math.atan2(b.y - p.y, b.x - p.x);
    p.face = a; p.state = 'tackle'; p.st = 0; p.tackleCD = 0.55;
    const sp = Math.min(Math.hypot(p.vx, p.vy) + 2.4, 9.5); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
  }

  // ---------------------------------------------------------- AI
  shapePos(p, attacking, bx, by) {
    const t = p.team, d = t.dir, s = p.slot;
    const BX = bx * d;
    if (p.gk) return [this.ownGoalX(t) + d * 1.2, 0];
    const sl = t.sty.line;
    let line = attacking ? clamp(BX * 0.6 + 5 + sl * 0.5, -P.HL + 12, P.HL - 14) : clamp(BX * 0.6 - 5 + sl, -P.HL + 9, P.HL - 18);
    let X = line + (s[0] - 0.45) * (attacking ? 34 : 24);
    if (s[2] === 'D') X = Math.min(X, attacking ? BX + 4 : BX - 2);
    if (s[2] === 'F' && !attacking) X = Math.max(X, -6);
    X = clamp(X, -P.HL + 3, P.HL - 4);
    const Y = s[1] * P.HW * (attacking ? 0.78 : 0.55) + by * (attacking ? 0.22 : 0.4);
    return [X * d, clamp(Y, -P.HW + 1.5, P.HW - 1.5)];
  }
  updateRoles() {
    const b = this.ball;
    for (const t of this.teams) {
      let c1 = null, c2 = null;
      for (const p of t.players) { if (p.gk || p.off || (!p.ctrl && this.isOffside(p))) continue; if (!c1 || p.icpt < c1.icpt) { c2 = c1; c1 = p; } else if (!c2 || p.icpt < c2.icpt) c2 = p; }
      t.chaser = c1; t.chaser2 = c2;
      t.presser = null; t.cover = null;
      if (b.owner && b.owner.team !== t) {
        const o = b.owner; let a = null, a2 = null, da = 1e9, da2 = 1e9;
        for (const p of t.players) { if (p.gk || p.off || p.ctrl) continue; const d = dist(p.x, p.y, o.x, o.y) + Math.max(0, (p.x - o.x) * t.dir) * 0.6; if (d < da) { a2 = a; da2 = da; a = p; da = d; } else if (d < da2) { a2 = p; da2 = d; } }
        const hum = t.humans.some(h => h.player && dist(h.player.x, h.player.y, o.x, o.y) < 3);
        t.presser = hum && da > 6 ? null : a; t.cover = hum ? a : a2;
      }
      // marking assignment when defending
      if (this.possTeam !== t) {
        const att = t.opp.players.filter(q => !q.off && !q.gk && q !== b.owner);
        const used = new Set();
        const defs = t.players.filter(p => !p.gk && !p.off && p !== t.presser && p !== t.cover && !p.ctrl);
        for (const p of defs) {
          const sp = this.shapePos(p, false, b.x, b.y); let best = null, bd = 10;
          for (const q of att) { if (used.has(q)) continue; const d = dist(sp[0], sp[1], q.x, q.y); if (d < bd) { bd = d; best = q; } }
          p.mark = best; if (best) used.add(best);
        }
      } else for (const p of t.players) p.mark = null;
    }
    // possession
    if (b.owner) this.possTeam = b.owner.team;
    else if (b.held) this.possTeam = b.held.team;
    else {
      const [a, c] = this.teams; const ia = a.chaser ? Math.min(a.chaser.icpt, a.gkp.icpt + (this.inBox(b.x, b.y, this.ownGoalX(a)) ? 0 : 9)) : 9, ic = c.chaser ? Math.min(c.chaser.icpt, c.gkp.icpt + (this.inBox(b.x, b.y, this.ownGoalX(c)) ? 0 : 9)) : 9;
      if (b.passTarget && b.speed > 3) this.possTeam = b.passTarget.team;
      else if (ia < ic - 0.25) this.possTeam = a; else if (ic < ia - 0.25) this.possTeam = c;
    }
  }
  predict() {
    const b = this.ball, A = this.path;
    if (b.owner || b.held) {
      const o = b.owner || b.held;
      for (let i = 0; i <= 40; i++) { const t = i * 0.075, k = Math.min(t, 0.6); A[i * 3] = b.x + o.vx * k; A[i * 3 + 1] = b.y + o.vy * k; A[i * 3 + 2] = b.z; }
      return;
    }
    let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz, spin = b.spin; const h = 0.075;
    for (let i = 0; i <= 40; i++) {
      A[i * 3] = x; A[i * 3 + 1] = y; A[i * 3 + 2] = z;
      const sp = Math.hypot(vx, vy);
      if (z > 0.001 || vz > 0) { vz -= GRAV * h; const k = 1 - AIR_K * h; vx *= k; vy *= k; }
      else if (sp > 0) { const ns = Math.max(0, sp - (this.fa + this.fb * sp) * h); vx *= ns / sp; vy *= ns / sp; }
      if (sp > 2 && Math.abs(spin) > 0.02) { const ux = -vy / sp, uy = vx / sp; vx += ux * spin * 3.2 * h; vy += uy * spin * 3.2 * h; spin *= 1 - 0.6 * h; }
      x += vx * h; y += vy * h; z += vz * h;
      if (z < 0) { z = 0; vz = vz < -1.5 ? -vz * 0.52 : 0; }
    }
  }
  intercepts() {
    const A = this.path, b = this.ball;
    for (const p of this.players) {
      if (p.off) { p.icpt = 99; continue; }
      const ms = this.maxSpeed(p) * (p.ctrl ? 1 : 1);
      let found = false;
      const delay = p.state === 'run' ? 0.12 : p.state === 'tackle' ? 0.2 : 0.7;
      for (let i = 0; i <= 40; i++) {
        const t = i * 0.075, x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2];
        if (z > (p.gk ? 2.4 : 1.8)) continue;
        const d = Math.max(0, dist(p.x, p.y, x, y) - 0.55);
        if (d / ms + delay <= t || d === 0) { p.icpt = t; p.ix = x; p.iy = y; found = true; break; }
      }
      if (!found) { const x = A[120], y = A[121]; p.icpt = 3 + dist(p.x, p.y, x, y) / ms; p.ix = x; p.iy = y; }
      if (b.owner === p) { p.icpt = 0; p.ix = b.x; p.iy = b.y; }
    }
  }
  aiThink(p, dt) {
    const b = this.ball, t = p.team, d = t.dir;
    p.sprinting = false; p.want = null;
    if (p.state !== 'run') return;
    p.lookX = b.x; p.lookY = b.y;
    if (b.owner === p) return this.carrierAI(p, dt);
    const lvl = t.level;
    if (b.held) { const sp = this.shapePos(p, b.held.team === t, b.x * 0.6, 0); this.seek(p, sp[0], sp[1], 0.6); return; }
    // incoming pass
    if (b.passTarget === p && !b.owner) {
      this.seek(p, p.ix, p.iy, 1.0); p.sprinting = p.icpt > 0.6 && dist(p.x, p.y, p.ix, p.iy) > 3;
      // first-time finish on crosses
      if (b.z > 0.5 && Math.abs(p.x - d * P.HL) < 16 && Math.abs(p.y) < 11 && !p.buf) p.buf = { k: 'shoot', t: 1.2, ai: true };
      return;
    }
    // caught offside: step back onside and leave the ball to a team-mate
    if (!b.owner && this.isOffside(p)) { this.seek(p, (this.offsideLine(t) - 1.5) * d, p.y, 0.7); return; }
    if (!b.owner) {
      const myT = p.icpt, oppC = t.opp.chaser ? t.opp.chaser.icpt : 9;
      const hum = t.chaser && t.chaser.ctrl;
      if (p === t.chaser || (hum && p === t.chaser2 && myT < t.chaser.icpt + 0.7) || (p === t.chaser2 && myT < oppC + 0.1 && dist(p.x, p.y, b.x, b.y) < 10)) {
        this.seek(p, p.ix, p.iy, 1.0); p.sprinting = myT > 0.5;
        if (b.z > 0.5 && b.z < 2.4 && Math.abs(p.x - d * P.HL) < 15 && Math.abs(p.y) < 11 && !p.buf && b.lastTeam === t) p.buf = { k: 'shoot', t: 0.8, ai: true };
        // slide to win a loose ball race
        if (oppC < myT && myT < 0.9 && dist(p.x, p.y, b.x, b.y) < 3.0 && Math.random() < dt * 0.3 * DIFF.aggr[lvl]) this.startSlide(p);
        return;
      }
    }
    const attacking = this.possTeam === t;
    if (b.owner && b.owner.team !== t) return this.defendAI(p, dt);
    if (attacking) return this.supportAI(p, dt);
    const sp = this.shapePos(p, false, b.x, b.y);
    this.seek(p, sp[0], sp[1], 0.8);
  }
  defendAI(p, dt) {
    const b = this.ball, t = p.team, d = t.dir, o = b.owner, gx = this.ownGoalX(t), lvl = t.level;
    if (p === t.presser) {
      const gdx = gx - o.x, gdy = -o.y * 0.6, gd = Math.hypot(gdx, gdy) || 1;
      const dd = dist(p.x, p.y, o.x, o.y);
      const so = clamp(dd * 0.25, 0.6, 1.8);
      this.seek(p, o.x + gdx / gd * so + o.vx * 0.3, o.y + gdy / gd * so + o.vy * 0.3, 1.0);
      p.sprinting = dd > 3.5 && p.stamina > 0.25;
      const db = dist(p.x, p.y, b.x, b.y);
      if (db < 1.35 && p.tackleCD <= 0 && Math.random() < dt * 2.6 * DIFF.aggr[lvl] * t.sty.press) this.startTackle(p);
      else if (db > 1.6 && db < 3.0 && p.tackleCD <= 0) {
        const front = ((p.x - o.x) * Math.cos(o.face) + (p.y - o.y) * Math.sin(o.face)) > 0.3;
        const deep = this.inBox(o.x, o.y, gx);
        const toward = (o.vx * (p.x - o.x) + o.vy * (p.y - o.y)) > 0;
        if (front && toward && !deep && db < 2.5 && Math.random() < dt * 0.22 * DIFF.aggr[lvl]) this.startSlide(p);
      }
      return;
    }
    if (p === t.cover) {
      const gdx = gx - o.x, gdy = -o.y, gd = Math.hypot(gdx, gdy) || 1;
      const k = Math.min(6, gd * 0.4);
      this.seek(p, o.x + gdx / gd * k, o.y + gdy / gd * k, 0.95); p.sprinting = dist(p.x, p.y, p.tx, p.ty) > 6;
      return;
    }
    const sp = this.shapePos(p, false, b.x, b.y);
    if (p.mark && !p.mark.off) {
      const m = p.mark, mdx = gx - m.x, mdy = -m.y, md = Math.hypot(mdx, mdy) || 1;
      const tight = clamp(1 - (md - 8) / 30, 0.15, 1);
      const mx = m.x + mdx / md * 1.6 + m.vx * 0.2, my = m.y + mdy / md * 1.6 + m.vy * 0.2;
      this.seek(p, lerp(sp[0], mx, tight), lerp(sp[1], my, tight), 0.95);
      p.sprinting = dist(p.x, p.y, mx, my) > 7;
    } else this.seek(p, sp[0], sp[1], 0.85);
  }
  supportAI(p, dt) {
    const b = this.ball, t = p.team, d = t.dir, o = b.owner || b.passTarget;
    let sp = this.shapePos(p, true, b.x, b.y);
    const X = p.x * d, BX = b.x * d;
    if (o && o !== p) {
      // runs in behind
      p.runT -= dt;
      if ((p.slot[2] === 'F' || (p.slot[2] === 'M' && p.idx % 2)) && BX > -10) {
                let deep = -P.HL; for (const q of t.opp.players) { if (q.gk || q.off) continue; deep = Math.max(deep, q.x * d); }
        if (p.runT < 0) { p.runT = rnd(2, 4); p.runOn = Math.random() < 0.55 + DIFF.vision[t.level] * 0.2; }
        if (p.runOn) sp = [clamp(Math.max(deep + 2.5, sp[0] * d), -P.HL, P.HL - 7) * d, sp[1]];
      }
      // nearest teammate offers a short option
      const near = t.players.filter(q => !q.off && !q.gk && q !== o).sort((a, c) => dist(a.x, a.y, o.x, o.y) - dist(c.x, c.y, o.x, o.y));
      if (near[0] === p && o === b.owner) {
        p.supT -= dt;
        if (p.supT <= 0) {
          p.supT = 0.5; let best = -1;
          for (const ang of [-1.0, -0.5, 0.5, 1.0, -2.0, 2.0, 0]) {
            const a = (d > 0 ? 0 : Math.PI) + ang, r = 8;
            const cx = clamp(o.x + Math.cos(a) * r, -P.HL + 2, P.HL - 2), cy = clamp(o.y + Math.sin(a) * r, -P.HW + 1.5, P.HW - 1.5);
            let open = 99; for (const q of t.opp.players) { if (q.off) continue; open = Math.min(open, dist(q.x, q.y, cx, cy), segDist(q.x, q.y, o.x, o.y, cx, cy) * 1.5); }
            const v = Math.min(open, 6) + (cx * d - o.x * d) * 0.08;
            if (v > best) { best = v; p.supX = cx; p.supY = cy; }
          }
        }
        sp = [p.supX, p.supY];
      }
    }
    // hold the run on the last defender until the ball is played
    if (this.offOn && b.owner && b.owner.team === t) { const lim = Math.max(this.offsideLine(t), BX) - 0.2; if (sp[0] * d > lim) sp = [lim * d, sp[1]]; }
    this.seek(p, sp[0], sp[1], 0.95);
    p.sprinting = dist(p.x, p.y, sp[0], sp[1]) > 8 && p.stamina > 0.5;
  }
  bestPass(p, setPiece) {
    const b = this.ball, t = p.team, d = t.dir, X = p.x * d, lvl = t.level;
    let bestQ = null, bestV = -1e9, bestKind = 'ground';
    const offX = this.offOn ? Math.max(this.offsideLine(t), b.x * d) + OFF_TOL : 1e9;
    for (const q of t.players) {
      if (q === p || q.off || q.x * d > offX) continue;
      const qd = dist(p.x, p.y, q.x, q.y);
      if (qd < 4 || qd > 38) continue;
      if (q.gk && (qd > 22 || X > -10)) continue;
      const qX = q.x * d;
      let open = 99;
      for (const r of t.opp.players) { if (r.off) continue; const od = dist(r.x, r.y, q.x, q.y); if (od < open) open = od; }
      const tx = q.x + q.vx * 0.5, ty = q.y + q.vy * 0.5;
      const lane = this.laneSafe(p.team, b.x, b.y, tx, ty);
      let v = (qX - X) * 0.035 + clamp(open, 0, 8) * 0.06 - qd * 0.006 + (qX > P.HL - 14 && Math.abs(q.y) < 12 ? 0.22 : 0) - (q.gk ? 0.3 : 0) + lane * 0.15;
      let kind = 'ground';
      if (lane < 0) { if (qd > 14 && open > 4.5 && qX > X + 4 && Math.random() < 0.5) { kind = 'lob'; v -= 0.3; } else continue; }
      if (kind === 'ground' && qX > X + 3 && q.vx * d > 3 && open > 2.5 && Math.random() < DIFF.vision[lvl] + t.sty.direct) { kind = 'through'; v += 0.14 + t.sty.direct * 0.3; }
      v += t.sty.pass;
      if (v > bestV) { bestV = v; bestQ = q; bestKind = kind; }
    }
    return { q: bestQ, v: bestV, kind: bestKind };
  }
  // margin (s) by which the ball beats every opponent to the passing lane; negative = interceptable
  laneSafe(t, ax, ay, bx, by) {
    const d = dist(ax, ay, bx, by); if (d < 0.5) return 1;
    const v0 = clamp(this.passSpeed(d, 4.5), 6.5, 27), avg = (v0 + 4.5) / 2;
    let worst = 2;
    const dx = (bx - ax) / d, dy = (by - ay) / d;
    for (const r of t.opp.players) {
      if (r.off) continue;
      let s = (r.x - ax) * dx + (r.y - ay) * dy; s = clamp(s, 0, d);
      const cx = ax + dx * s, cy = ay + dy * s;
      const dd = dist(r.x, r.y, cx, cy);
      const tb = s / avg, tr = dd < 1.0 ? -1 : (dd - 0.65) / (r.gk ? 5 : 6.8) + 0.25;
      const m = tr - tb; if (m < worst) worst = m;
    }
    return worst;
  }
  carrierAI(p, dt) {
    const b = this.ball, t = p.team, d = t.dir, lvl = t.level;
    const gx = d * P.HL, X = p.x * d;
    // pressure & steering
    let near = 99, nearFront = 99, rx = 0, ry = 0;
    for (const q of t.opp.players) {
      if (q.off) continue;
      const dx = p.x - q.x, dy = p.y - q.y, dd = Math.hypot(dx, dy);
      if (dd < near) near = dd;
      const ahead = (q.x - p.x) * d > -0.5;
      if (ahead && dd < nearFront) nearFront = dd;
      if (dd < 7 && dd > 0.01) { const w = (ahead ? 1.4 : 0.5) / (dd * dd); rx += dx / dd * w; ry += dy / dd * w; }
    }
    let gdx = gx - p.x, gdy = (-p.y) * (X > P.HL - 22 ? 1 : 0.35); const gl = Math.hypot(gdx, gdy) || 1;
    let mx = gdx / gl + rx * 3, my = gdy / gl + ry * 3;
    if (Math.abs(p.y) > P.HW - 3) my -= Math.sign(p.y) * 1.2;
    if (Math.abs(p.x) > P.HL - 2) mx -= Math.sign(p.x) * 1.2;
    if (mx * d < 0.2) mx = 0.2 * d;
    const ml = Math.hypot(mx, my) || 1;
    const ms = this.maxSpeed(p);
    p.dvx = mx / ml * ms; p.dvy = my / ml * ms; p.want = Math.atan2(my, mx);
    p.sprinting = nearFront > 5.5 && p.stamina > 0.35 && X < P.HL - 10;
    p.dec -= dt;
    if (p.dec > 0) return;
    p.dec = DIFF.dec[lvl] * rnd(0.8, 1.3);
    // options
    const dGoal = dist(p.x, p.y, gx, 0);
    let shootV = -9;
    const rng = 28 + t.sty.range;
    if (dGoal < rng && X < P.HL + 0.5) {
      const angOK = 1 - clamp(Math.abs(p.y) / (Math.abs(gx - p.x) + 2), 0, 1.2) * 0.75;
      let block = 0; for (const q of t.opp.players) { if (q.off || q.gk) continue; if ((q.x - p.x) * d > 0 && segDist(q.x, q.y, p.x, p.y, gx, 0) < 1.0) block++; }
      shootV = (1 - dGoal / rng) * 1.6 * angOK - block * 0.2 + (dGoal < 14 ? 0.35 : 0) + (p.shoot - 0.72) * 0.5;
    }
    const pass = this.bestPass(p, false);
    let dribV = 0.3 + t.sty.dribble + clamp(nearFront, 0, 10) * 0.035 - (near < 1.8 ? 0.35 : 0) - (X < -P.HL + 18 && near < 3 ? 0.3 : 0);
    let crossV = -9, inBoxN = 0;
    if (X > P.HL - 19 && Math.abs(p.y) > 8) { for (const q of t.players) if (!q.off && !q.gk && q !== p && Math.abs(q.x - gx) < 13 && Math.abs(q.y) < 10) inBoxN++; crossV = 0.25 + inBoxN * 0.17 + (near < 2.5 ? 0.15 : 0) + (Math.abs(p.y) > 13 ? 0.1 : 0); }
    let clearV = (X < -P.HL + 15 && near < 2.2) ? 0.75 : -9;
    const noise = (3 - lvl) * 0.06 + 0.05;
    const opts = [['shoot', shootV + gauss() * noise], ['pass', pass.v + 0.05 + gauss() * noise], ['dribble', dribV + gauss() * noise], ['cross', crossV + gauss() * noise], ['clear', clearV]];
    opts.sort((a, c) => c[1] - a[1]);
    const ch = opts[0][0];
    this.ballSrc = ch;
    if (ch === 'shoot') {
      const k = t.opp.gkp; const aimY = (k.y > 0 ? -1 : 1) * rnd(1.2, 2.9) * (Math.random() < 0.15 ? -1 : 1);
      const ax = gx - p.x, ay = aimY - p.y, l = Math.hypot(ax, ay);
      this.doShot(p, ax / l, ay / l, clamp(rnd(0.5, 0.9) + (dGoal - 14) * 0.012, 0.4, 0.95), { aimY, low: Math.random() < 0.35 });
    } else if (ch === 'pass' && pass.q) {
      if (pass.kind === 'lob') this.lobTo(p, pass.q.x + pass.q.vx * 1.1, pass.q.y + pass.q.vy * 1.1, null, pass.q);
      else this.doPassTo(p, pass.q, pass.kind);
    } else if (ch === 'cross') {
      const offX = this.offOn ? Math.max(this.offsideLine(t), b.x * d) + OFF_TOL : 1e9;
      let q = null, bd = 99; for (const r of t.players) { if (r === p || r.off || r.gk || r.x * d > offX) continue; const dd = dist(r.x, r.y, gx - d * 6, 0); if (dd < bd && Math.abs(r.x - gx) < 14) { bd = dd; q = r; } }
      const tx = q ? q.x + q.vx * 0.9 : gx - d * rnd(5, 8), ty = q ? q.y + q.vy * 0.9 : rnd(-3, 3);
      const low = Math.random() < 0.3;
      this.lobTo(p, tx, ty, low ? 3 : rnd(6, 8), q, (Math.random() - 0.5) * 1.2);
    } else if (ch === 'clear') {
      const fw = t.players.filter(q => !q.off && !q.gk && q !== p).sort((a, c) => c.x * d - a.x * d)[0];
      const tx = fw ? fw.x : d * 5, ty = fw ? fw.y : rnd(-10, 10);
      this.lobTo(p, tx, ty, rnd(8, 10.5), fw);
    } else p.dec *= 0.6;
  }

  // ---------------------------------------------------------- keepers
  keeperThink(k, dt) {
    const t = k.team, d = t.dir, b = this.ball, gx = this.ownGoalX(t), lvl = t.level;
    k.sprinting = false;
    if (k.state === 'hold') {
      k.holdT -= dt;
      const tx = gx + d * clamp(Math.abs(k.x - gx), 2, 6), ty = clamp(k.y, -8, 8);
      this.seek(k, tx, ty, 0.35);
      const hum = t.humans.length > 0;
      if (k.holdT <= 0 && (!hum || k.holdT < -1.4)) this.keeperDistribute(k, Math.random() < 0.22);
      return;
    }
    if (k.state !== 'run') return;
    if (this.phase === 'set') return;
    k.lookX = b.x; k.lookY = b.y;
    // owning the ball at feet (outside box etc.)
    if (b.owner === k) {
      if (this.inBox(b.x, b.y, gx)) { b.owner = null; b.held = k; k.state = 'hold'; k.holdT = rnd(0.8, 1.4); return; }
      k.dec -= dt; if (k.dec <= 0) { k.dec = 0.3; const opt = this.bestPass(k, false); if (opt.q && opt.v > 0.2) this.doPassTo(k, opt.q, 'ground'); else this.lobTo(k, d * 6, rnd(-12, 12), 10, null); }
      this.seek(k, k.x + d, k.y, 0.5); return;
    }
    // shot threat
    if (!b.owner && !b.held) {
      const vT = -b.vx * d;
      if (vT > 4.5 && b.lastTeam !== t) {
        const tk = (k.x - b.x) / b.vx;
        if (tk > 0 && tk < 1.5) {
          const yk = b.y + b.vy * tk, zk = Math.max(0, b.z + b.vz * tk - (b.z > 0.01 || b.vz > 0 ? 0.5 * GRAV * tk * tk : 0));
          const tg = (gx - b.x) / b.vx, yg = b.y + b.vy * tg, zg = b.z + b.vz * tg - 0.5 * GRAV * tg * tg;
          const onT = Math.abs(yg) < P.GW / 2 + 0.5 && zg < P.GH + 0.4;
          if (onT || Math.abs(yk - k.y) < 1.3) {
            k.react += dt;
            const need = 0.2 - k.keep * 0.12 + DIFF.react[lvl];
            if (k.react >= need) {
              const off = yk - k.y;
              const canRun = Math.abs(off) < 0.5 + this.maxSpeed(k) * tk * 0.75 && zk < 1.9;
              if (canRun || (Math.abs(off) < 0.6 && zk < 2.1) || tk > 0.42) { this.seek(k, k.x, clamp(yk, -P.GW / 2 - 0.3, P.GW / 2 + 0.3), 1.2); k.sprinting = true; return; }
              k.state = 'dive'; k.st = 0; k.diveDir = Math.sign(off) || 1;
              const req = (Math.abs(off) - 0.4) / Math.max(tk, 0.12);
              k.vy = k.diveDir * Math.min(req, 5.2 + k.keep * 4.2); k.vx = 0;
              k.vz = clamp((zk - 0.7) * 2.6, 0.4, 4.6);
              return;
            }
            this.seek(k, k.x, k.y, 0); return;
          }
        }
      } else k.react = 0;
    }
    // rush out 1v1
    const o = b.owner;
    if (o && o.team !== t) {
      const dg = dist(o.x, o.y, gx, 0);
      if (dg < 17 && this.inBox(o.x, o.y, gx)) {
        let cover = false; for (const q of t.players) { if (q.gk || q.off) continue; if ((q.x - o.x) * -d > 0 && Math.abs(q.y - o.y) < 2.5 && (q.x - gx) * d < (o.x - gx) * d) cover = true; }
        if (!cover) { this.seek(k, b.x + (gx - b.x) * 0.1, b.y * 0.95, 1.2); k.sprinting = true; if (dist(k.x, k.y, b.x, b.y) < 1.7 && k.tackleCD <= 0) { k.state = 'dive'; k.st = 0; k.diveDir = Math.sign(b.y - k.y) || 1; k.vy = (b.y - k.y) * 3; k.vx = (b.x - k.x) * 3.5; k.vz = 0.3; k.tackleCD = 1.5; } return; }
      }
    }
    // collect loose ball in the box
    if (!b.owner && !b.held && this.inBox(p_x(k, b), b.y, gx)) {
      const oppT = t.opp.chaser ? t.opp.chaser.icpt : 9;
      if (k.icpt < oppT + 0.15 && b.z < 2.2 && this.inBox(k.ix, k.iy, gx)) { this.seek(k, k.ix, k.iy, 1.2); k.sprinting = true; return; }
    }
    // positioning
    const dxg = b.x - gx, dball = Math.hypot(dxg, b.y);
    const f = clamp(1 - Math.abs(dxg) / 35, 0, 1);
    let depth = clamp(0.6 + dball * 0.055, 0.6, 2.6) * clamp(Math.abs(dxg) / 6, 0.35, 1);
    if (this.possTeam === t && dball > 32) depth = Math.min(depth + 3, P.BOXD - 3);
    const ty = clamp(b.y * (0.1 + f * 0.25), -(P.GW / 2 - 0.4), P.GW / 2 - 0.4);
    this.seek(k, gx + d * depth, ty, 0.9);
  }
  keeperDistribute(k, long, ax, ay) {
    this.ballSrc = 'keeper';
    const b = this.ball, t = k.team, d = t.dir;
    b.held = null; b.z = Math.max(b.z, 0.3); k.state = 'run'; k.noTouch = 0.5;
    if (ax != null) {
      if (long) return this.doLob(k, ax, ay, 0.85, {});
      const q = this.pickReceiver(k, ax, ay, 'ground');
      if (q) return this.throwTo(k, q);
      return this.doLob(k, ax, ay, 0.5, {});
    }
    if (!long) {
      let best = null, bv = 2.8;
      for (const q of t.players) { if (q.gk || q.off) continue; const qd = dist(k.x, k.y, q.x, q.y); if (qd > 28) continue; let open = 99; for (const r of t.opp.players) { if (r.off) continue; open = Math.min(open, dist(r.x, r.y, q.x, q.y), segDist(r.x, r.y, k.x, k.y, q.x, q.y) * 1.6); } if (open > bv) { bv = open; best = q; } }
      if (best) return this.throwTo(k, best);
    }
    const fw = t.players.filter(q => !q.off && !q.gk).sort((a, c) => c.x * d - a.x * d);
    const q = fw[Math.floor(Math.random() * Math.min(3, fw.length))];
    this.lobTo(k, q ? q.x + q.vx : d * 4, q ? q.y : rnd(-10, 10), rnd(9.5, 11.5), q);
  }
  throwTo(k, q) {
    const b = this.ball; b.z = 1.2;
    const dd = dist(b.x, b.y, q.x, q.y), T = dd / 13; const vz = (0.25 - 1.2 + 0.5 * GRAV * T * T) / T;
    const a = Math.atan2(q.y + q.vy * T - b.y, q.x + q.vx * T - b.x);
    this.kick(k, Math.cos(a) * 13, Math.sin(a) * 13, vz, { kind: 'throw', target: q, pw: 0.3 });
  }
  keeperTouch(k) {
    const b = this.ball, t = k.team, gx = this.ownGoalX(t);
    if (b.held || k.off || k.noTouch > 0) return false;
    if (!(k.state === 'run' || k.state === 'dive')) return false;
    if (!this.inBox(b.x, b.y, gx) || !this.inBox(k.x, k.y, gx)) return false;
    let dd, reach;
    if (k.state === 'dive') {
      const bz = k.z + 0.45;
      const sd = segDist(b.y, b.z, k.y - k.diveDir * 0.35, bz, k.y + k.diveDir * 1.3, bz + 0.15);
      dd = Math.sqrt(sd * sd + (b.x - k.x) * (b.x - k.x) * 0.7); reach = 0.45;
    } else {
      const dz = b.z < 2.3 ? 0 : b.z - 2.3;
      dd = Math.sqrt((b.x - k.x) ** 2 + (b.y - k.y) ** 2 + dz * dz); reach = 0.6;
    }
    if (dd > reach + BALL_R) return false;
    if (b.owner && b.owner !== k) {
      if (b.owner.team === t) return false;
      if (Math.random() < 0.35 + k.keep * 0.5) { const o = b.owner; o.noTouch = 0.5; this.grab(k); o.state = 'stumble'; o.st = 0; return true; }
      k.noTouch = 0.5; return false;
    }
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    const isShot = b.kind === 'shot' || b.kind === 'header';
    if (!isShot) {
      if (sp < 16 || Math.random() < 0.7) { this.grab(k); return true; }
    }
    const stretch = k.state === 'dive' ? clamp(Math.abs(b.y - k.y) / 1.6, 0, 1) : 0;
    let ps = 0.76 + k.keep * 0.18 - stretch * 0.36 - Math.max(0, sp - 17) * 0.025 + (k.team.humans.length ? 0 : DIFF.keep[t.level]);
    if (!isShot) ps = 0.99;
    if (Math.random() > ps) { k.noTouch = 0.4; return false; }
    if (isShot) { t.stats.saves++; k.pts += 1.2; if (k.state === 'dive' && sp > 17 && this.phase === 'play' && !this.so) this.toast = { text: ['What a save!', 'Brilliant stop!', 'Fingertip save!'][Math.floor(Math.random() * 3)], sub: k.name, t: 0, dur: 1.6, col: k.team.gkCol }; }
    const catchSp = 10 + k.keep * 9 - stretch * 6;
    if (sp < catchSp && Math.random() < 0.85) { this.grab(k); if (isShot) this.excite = 0.7; return true; }
    // parry
    const away = t.dir;
    b.vx = -b.vx * rnd(0.18, 0.4); if (b.vx * away < 1) b.vx = away * rnd(1.5, 4);
    b.vy = (k.state === 'dive' ? k.diveDir : Math.sign(b.y - k.y) || 1) * rnd(2.5, 7) + b.vy * 0.2;
    b.vz = rnd(1.5, 4.5);
    if (b.z > 1.7 && Math.random() < 0.55) { b.vz = rnd(4.5, 6); b.vx = -away * rnd(2, 4); }
    b.spin = 0; b.last = k; b.lastTeam = t; b.kind = 'parry'; b.passTarget = null; k.noTouch = 0.45;
    Sfx.catch_(); this.shake = Math.max(this.shake, 0.12); Sfx.ooh();
    this.burst(b.x, b.y, b.z, 6, '#ffffff', 2, 1, 0.04, 0.4);
    return true;
  }
  grab(k) {
    const b = this.ball;
    if (this.lastPass) { this.dbg.gk = (this.dbg.gk || 0) + 1; this.lastPass = null; }
    b.held = k; b.owner = null; b.passTarget = null; b.last = k; b.lastTeam = k.team; b.kind = ''; b.spin = 0; this.offs = null;
    k.state = k.state === 'dive' ? 'dive' : 'hold'; k.holdT = rnd(1.0, 1.8); k.grabbed = true;
    if (k.state === 'dive') { k.holdAfter = true; }
    Sfx.catch_();
  }

  // ---------------------------------------------------------- fouls
  foul(p, q, kind) {
    if (this.phase !== 'play' || this.so) return;
    if (Math.random() > clamp(0.82 * this.strict, 0.5, 0.98)) return; // play on
    const t = p.team, gx = this.ownGoalX(t);
    t.stats.fouls++;
    const behind = ((p.x - q.x) * Math.cos(q.face) + (p.y - q.y) * Math.sin(q.face)) < -0.2;
    let lastMan = dist(q.x, q.y, gx, 0) < 30 && (q === this.ball.owner || dist(q.x, q.y, this.ball.x, this.ball.y) < 2.5);
    if (lastMan) for (const r of t.players) { if (r === p || r.gk || r.off) continue; if (dist(r.x, r.y, gx, 0) < dist(q.x, q.y, gx, 0) - 1) { lastMan = false; break; } }
    let card = null;
    if (lastMan && Math.random() < 0.4 * this.strict) card = 'red';
    else if ((behind || kind === 'slide') && Math.random() < (behind ? 0.45 : 0.12) * this.strict) card = 'yellow';
    if (card === 'yellow') { p.yellow++; t.stats.yel++; if (p.yellow >= 2) card = 'red2'; }
    if (card === 'red' || card === 'red2') { t.stats.red++; }
    const inBox = this.inBox(q.x, q.y, gx);
    this.addTime(ADD_T.foul + (card === 'yellow' ? ADD_T.yellow : card ? ADD_T.red : 0) + (inBox ? ADD_T.pen : 0));
    // a hard or late challenge can leave the fouled player down for treatment
    if ((card || kind === 'slide') && !q.off && Math.random() < (card ? 0.45 : 0.2)) {
      q.state = 'fallen'; q.st = 0; q.vx *= 0.3; q.vy *= 0.3; q.hurtT = rnd(2.2, 3.4);
      this.addTime(rnd(ADD_T.injury[0], ADD_T.injury[1]));
      this.toast = { text: 'Injury', sub: q.name + ' is down', t: 0, dur: 2.2, col: q.team.kit[0] };
    }
    Sfx.whistle(1);
    this.phase = 'stop'; this.pt = 0;
    const fx = clamp(q.x, -P.HL + 1, P.HL - 1), fy = clamp(q.y, -P.HW + 1, P.HW - 1);
    this.pending = inBox ? { type: 'pen', team: t.opp, x: t.opp.dir * (P.HL - P.PEN), y: 0 } : { type: 'free', team: t.opp, x: fx, y: fy };
    this.say(inBox ? 'Penalty!' : 'Foul', p.name, inBox ? '#ff5a4e' : '#fff', 1.3);
    if (card) {
      this.ref.card = card === 'yellow' ? 'Y' : 'R'; this.ref.cardT = 2.4; this.ref.cardP = p;
      setTimeout(() => { if (this.phase === 'stop' || this.phase === 'set') { this.say(card === 'yellow' ? 'Yellow card' : card === 'red2' ? 'Second yellow — off!' : 'Red card!', p.name + ' (' + t.def.short + ')', card === 'yellow' ? '#ffd23f' : '#ff3b30', 1.8); Sfx.card(); } }, 900);
      if (card !== 'yellow') { p.off = true; p.state = 'walk'; if (p.ctrl) { const c = p.ctrl; p.ctrl = null; c.player = null; } }
    }
    this.excite = Math.max(this.excite, 0.4);
  }

  // ---------------------------------------------------------- main tick
  tick() {
    const dt = STEP, b = this.ball;
    this.time += dt; this.pt += dt; this.tick_++;
    if (this.offLine && (this.offLine.t += dt) > 4) this.offLine = null;
    if (this.polls) { for (const d of Devices) d.poll(PADS, dt); for (const d of this.ndevs) d.poll(PADS, dt); }
    if (this.polls && Devices.some(d => d.pr('start'))) this.wantPause = true;
    if (this.phase === 'replay') return;
    for (const p of this.players) { p.px = p.x; p.py = p.y; }
    b.px = b.x; b.py = b.y; b.pz = b.z;
    const r = this.ref; r.px = r.x; r.py = r.y;
    if (this.tick_ % 2 === 0) this.predict();
    if (this.tick_ % 3 === 0) this.intercepts();
    if (this.tick_ % 12 === 0) this.updateRoles();
    this.updateControllers(dt);
    const ph = this.phase;
    // thinking
    if (ph === 'play') {
      for (const p of this.players) {
        if (p.off) { this.walkOff(p); continue; }
        if (p.gk && !p.ctrl) this.keeperThink(p, dt);
        else if (p.ctrl) { if (this.resting(p, p.ctrl, dt)) this.aiThink(p, dt); else this.humanThink(p, p.ctrl, dt); }
        else this.aiThink(p, dt);
      }
    } else if (ph === 'set') {
      this.setUpdate(dt);
      for (const p of this.players) if (p.off) this.walkOff(p);
    } else if (ph === 'stop' || ph === 'half' || ph === 'end' || ph === 'so') {
      for (const p of this.players) {
        if (p.off) { this.walkOff(p); continue; }
        if (p.state !== 'run') continue;
        const sp = this.shapePos(p, this.possTeam === p.team, b.x, b.y);
        this.seek(p, sp[0], sp[1], 0.45); p.sprinting = false; p.lookX = b.x; p.lookY = b.y;
      }
      if (ph === 'stop' && this.pt > 0.8 && this.pending && (this.pt > 6 || !this.players.some(p => p.hurtT > 0))) { const q = this.pending; this.pending = null; this.startSet(q.type, q.team, q.x, q.y); }
      if (ph === 'half' && this.pt > 3.2) this.secondHalf();
      if (ph === 'end' && this.pt > 3.0 && !this.result) this.finish();
      if (ph === 'so') this.soUpdate(dt);
    } else if (ph === 'goal') this.celebrate(dt);
    // move
    for (const p of this.players) if (!p.gone) this.move(p, dt);
    this.collide();
    this.ballUpdate(dt);
    if (this.phase === 'play') this.rules();
    this.updateRef(dt);
    if (this.phase === 'play' && this.possTeam) this.possTeam.stats.poss += dt;
    this.clockUpdate(dt);
    this.fxUpdate(dt);
    if (this.tick_ % 2 === 0) this.rec.record(this);
  }
  walkOff(p) {
    if (p.gone) return;
    const ty = p.y > 0 ? P.HW + 3 : -P.HW - 3;
    p.state = 'run'; this.seek(p, p.x, ty, 0.35);
    if (Math.abs(p.y) > P.HW + 2.5) { p.gone = true; p.x = p.px = 999; }
  }
  move(p, dt) {
    if (p.noTouch > 0) p.noTouch -= dt;
    if (p.tackleCD > 0) p.tackleCD -= dt;
    if (p.kickT > 0) p.kickT -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (p.buf) { p.buf.t -= dt; if (p.buf.t <= 0) { p.buf = null; if (p.chargeK && this.ball.owner !== p) { p.chargeK = ''; p.charge = 0; } } }
    p.st += dt;
    const s = p.state;
    if (s === 'run' || s === 'throw') {
      if (s === 'throw') { p.vx = p.vy = 0; return; }
      const ax = p.dvx - p.vx, ay = p.dvy - p.vy, al = Math.hypot(ax, ay);
      const acc = (p.ctrl ? 34 : 26) * this.grip * dt;
      if (al > acc) { p.vx += ax / al * acc; p.vy += ay / al * acc; } else { p.vx = p.dvx; p.vy = p.dvy; }
      const sp = Math.hypot(p.vx, p.vy);
      // facing
      let want = p.want;
      if (want == null) want = sp > 0.8 ? Math.atan2(p.vy, p.vx) : Math.atan2(p.lookY - p.y, p.lookX - p.x);
      const tr = (this.ball.owner === p ? 11 : 15) * dt;
      p.face = angNorm(p.face + clamp(angNorm(want - p.face), -tr, tr));
      if (p.sprinting && sp > 2) p.stamina = Math.max(0, p.stamina - 0.26 * dt); else p.stamina = Math.min(1, p.stamina + 0.11 * dt);
      p.anim += sp * dt * 2.1;
      if (p.sprinting && sp > 6.2 && Math.random() < dt * 7) this.burst(p.x - p.vx * 0.05, p.y - p.vy * 0.05, 0.03, 2, this.weather === 'snow' ? '#ffffff' : this.weather === 'rain' ? '#bcd6ff' : '#4f8f3e', 1.2, 1.2, 0.045, 0.35);
      if (p.z > 0 || p.vz) { p.vz -= GRAV * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
    } else if (s === 'slide') {
      const sp = Math.hypot(p.vx, p.vy), ns = Math.max(0, sp - (this.weather === 'rain' ? 8.5 : this.weather === 'snow' ? 14 : 12) * dt);
      if (sp > 0) { p.vx *= ns / sp; p.vy *= ns / sp; }
      this.slideContact(p);
      if (p.st > 0.6) { p.state = 'getup'; p.st = 0; p.vx *= 0.3; p.vy *= 0.3; }
    } else if (s === 'tackle') {
      this.tackleContact(p);
      if (p.st > 0.26) { p.state = 'run'; p.st = 0; }
    } else if (s === 'dive') {
      p.vz -= GRAV * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vz = 0; }
      const k = Math.max(0, 1 - 2.2 * dt); p.vy *= k; p.vx *= k;
      if (p.st > 0.65 && p.z <= 0) { p.state = 'down'; p.st = 0; }
    } else if (s === 'bicycle') {
      p.vz -= GRAV * dt; p.z += p.vz * dt; p.vx *= 0.9; p.vy *= 0.9;
      if (p.z <= 0 && p.st > 0.2) { p.z = 0; p.state = 'getup'; p.st = 0; }
    } else {
      // getup, fallen, stumble, down, hold, celebrate, walk
      const fr = s === 'celebrate' && p.pose === 'knee' ? 3.2 : s === 'hold' || s === 'celebrate' || s === 'walk' ? 0 : 18;
      if (fr) { const sp = Math.hypot(p.vx, p.vy), ns = Math.max(0, sp - fr * dt); if (sp > 0) { p.vx *= ns / sp; p.vy *= ns / sp; } }
      else {
        const ax = p.dvx - p.vx, ay = p.dvy - p.vy, al = Math.hypot(ax, ay), acc = 20 * dt;
        if (al > acc) { p.vx += ax / al * acc; p.vy += ay / al * acc; } else { p.vx = p.dvx; p.vy = p.dvy; }
        const sp = Math.hypot(p.vx, p.vy); if (sp > 0.6) p.face = angNorm(p.face + clamp(angNorm(Math.atan2(p.vy, p.vx) - p.face), -8 * dt, 8 * dt));
        p.anim += sp * dt * 2.1;
      }
      if (p.z > 0 || p.vz > 0) { p.vz -= GRAV * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
      const dur = { getup: 0.5, fallen: 1.2, stumble: 0.38, down: 0.55 }[s];
      if (dur && p.st > dur && !(p.hurtT > 0)) {
        if (s === 'down' && this.ball.held === p) { p.state = 'hold'; p.st = 0; }
        else { p.state = 'run'; p.st = 0; }
      }
    }
    if (p.state === 'dive' || p.state === 'down') { if (this.ball.held === p && p.state === 'down' && p.st > 0.4) { p.state = 'hold'; p.st = 0; } }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!p.off) { p.x = clamp(p.x, -P.HL - 2.5, P.HL + 2.5); p.y = clamp(p.y, -P.HW - 2, P.HW + 2); }
  }
  slideContact(p) {
    const b = this.ball;
    const fx = p.x + Math.cos(p.face) * 0.6, fy = p.y + Math.sin(p.face) * 0.6;
    if (!p.slideBall && !b.held && b.z < 0.55 && dist(fx, fy, b.x, b.y) < 0.75) {
      const o = b.owner;
      if (!(o && o.team === p.team)) {
        const ok = !o || Math.random() < 0.7 + (p.defS - o.ctrlS) * 0.5;
        if (ok && !o && this.offsideTouch(p)) return;
        if (ok) {
          p.slideBall = true; if (o) p.pts += 0.6;
          const T = p.team, gx = T.dir * P.HL;
          if (o) { o.noTouch = 0.35; b.owner = null; }
          if (p.ctrl && p.buf && p.buf.k === 'shoot' || (dist(p.x, p.y, gx, 0) < 14 && (b.kind === 'lob' || b.kind === 'pass') && b.lastTeam === T)) {
            this.doShot(p, gx - b.x, -b.y, 0.75, { low: true, firstTime: true });
            this.say('Sliding finish!', '', '#ffd23f', 1);
          } else {
            const sp = Math.hypot(p.vx, p.vy);
            this.kick(p, Math.cos(p.face) * (5 + sp * 0.6) + gauss(), Math.sin(p.face) * (5 + sp * 0.6) + gauss(), 0.5, { kind: 'tackle', pw: 0.5 });
            p.noTouch = 0.6;
          }
          Sfx.thud(); this.burst(b.x, b.y, 0.05, 10, (this.weather === 'snow' ? '#ffffff' : this.weather === 'rain' ? '#bcd6ff' : '#6db352'), 3, 2, 0.05, 0.6);
        } else p.slideBall = 'miss';
      }
    }
    if (p.slideHit) return;
    for (const q of this.oppsOf(p)) {
      if (q.off || q.state === 'fallen' || q.state === 'hold' || q.gk && q.state === 'dive') continue;
      if (dist(p.x, p.y, q.x, q.y) < 0.8) {
        p.slideHit = true;
        const hadBall = b.owner === q || dist(q.x, q.y, b.x, b.y) < 1.5;
        q.state = 'fallen'; q.st = 0; q.vx = p.vx * 0.3; q.vy = p.vy * 0.3; if (b.owner === q) b.owner = null;
        Sfx.thud(); this.burst(q.x, q.y, 0.1, 8, (this.weather === 'snow' ? '#ffffff' : this.weather === 'rain' ? '#bcd6ff' : '#6db352'), 2, 2, 0.05, 0.5);
        if (p.slideBall !== true && hadBall) this.foul(p, q, 'slide');
        else if (p.slideBall === true && Math.random() < 0.12) this.foul(p, q, 'late');
        break;
      }
    }
  }
  tackleContact(p) {
    const b = this.ball, o = b.owner;
    if (!o || o.team === p.team || p.tackleDone) { p.tackleDone = false; return; }
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < 0.95 + BALL_R && b.z < 0.6) {
      const behind = ((p.x - o.x) * Math.cos(o.face) + (p.y - o.y) * Math.sin(o.face)) < -0.15;
      let ch = 0.6 + (p.defS - o.ctrlS) * 0.6 + (o.sprinting ? 0.12 : 0) + (p.ctrl ? 0.05 : DIFF.aggr[p.team.level] * 0.05);
      if (behind) ch *= 0.45;
      if (o.ctrl && !p.ctrl) ch *= DIFF.rob[p.team.level];
      p.state = 'run'; p.st = 0;
      if (Math.random() < ch) {
        o.noTouch = 0.35; b.owner = null; p.pts += 0.5;
        if (Math.random() < 0.4 && p.noTouch <= 0) { b.owner = p; b.last = p; b.lastTeam = p.team; b.passTarget = null; b.kind = ''; }
        else { const a = Math.atan2(b.y - p.y, b.x - p.x) + gauss() * 0.5; const s = rnd(3.5, 6.5); b.vx = Math.cos(a) * s + o.vx * 0.3; b.vy = Math.sin(a) * s + o.vy * 0.3; b.last = p; b.lastTeam = p.team; b.passTarget = null; b.kind = 'tackle'; p.noTouch = 0.12; }
        Sfx.thud();
      } else {
        p.state = 'stumble'; p.st = 0;
        if (behind && Math.random() < 0.25 && dist(p.x, p.y, o.x, o.y) < 0.9) { o.state = 'fallen'; o.st = 0; this.foul(p, o, 'trip'); }
      }
    }
  }
  collide() {
    const ps = this.players, n = ps.length;
    for (let i = 0; i < n; i++) {
      const a = ps[i]; if (a.gone) continue;
      for (let j = i + 1; j < n; j++) {
        const c = ps[j]; if (c.gone) continue;
        const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > 0.5 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), ov = 0.7 - d; if (ov <= 0) continue;
        if (a.state === 'slide' || c.state === 'slide' || a.state === 'fallen' || c.state === 'fallen' || a.state === 'down' || c.state === 'down' || a.state === 'dive' || c.state === 'dive') continue;
        const nx = dx / d, ny = dy / d;
        const ma = this.ball.owner === a ? 0.35 : 0.5, mc = this.ball.owner === c ? 0.35 : 0.5;
        const wa = ma / (ma + mc), wc = 1 - wa;
        a.x -= nx * ov * wa; a.y -= ny * ov * wa; c.x += nx * ov * wc; c.y += ny * ov * wc;
      }
    }
  }
  ballUpdate(dt) {
    const b = this.ball;
    b.kickT += dt;
    if (b.passTarget && (b.kickT > 3.5 || b.speed < 1)) b.passTarget = null;
    if (b.held) {
      const h = b.held;
      b.x = h.x + Math.cos(h.face) * 0.3; b.y = h.y + Math.sin(h.face) * 0.3; b.z = h.state === 'down' || h.state === 'dive' ? h.z + 0.35 : h.holdZ;
      b.vx = h.vx; b.vy = h.vy; b.vz = 0;
      return;
    }
    // dribble
    if (b.owner) {
      const o = b.owner;
      if (o.state !== 'run' || o.off || dist(o.x, o.y, b.x, b.y) > 1.6 || b.z > 1.1 || this.phase !== 'play' && this.phase !== 'set') b.owner = null;
      else {
        const fx = Math.cos(o.face), fy = Math.sin(o.face);
        const sp = Math.hypot(o.vx, o.vy);
        const touch = sp > 2.2 ? 0.17 * Math.max(0, Math.sin(o.anim * 0.5)) : 0;
        const lead = 0.48 + (o.sprinting ? 0.38 : 0) + sp * 0.022 + touch;
        const tx = o.x + fx * lead, ty = o.y + fy * lead;
        const k = 1 - Math.exp(-16 * dt);
        b.vx += (o.vx + (tx - b.x) * 8 - b.vx) * k; b.vy += (o.vy + (ty - b.y) * 8 - b.vy) * k;
        b.vz = 0; b.z = Math.max(0, b.z - 2 * dt); b.spin = 0;
      }
    }
    this.integrateBall(dt);
    if (this.phase === 'play') this.touches(dt);
  }
  integrateBall(dt) {
    const b = this.ball;
    const ox = b.x, oy = b.y, oz = b.z;
    const sp = Math.hypot(b.vx, b.vy);
    if (b.z > 0.001 || b.vz > 0) { b.vz -= GRAV * dt; const k = 1 - AIR_K * dt; b.vx *= k; b.vy *= k; }
    else if (sp > 0 && !b.owner) { const ns = Math.max(0, sp - (this.fa + this.fb * sp) * dt); b.vx *= ns / sp; b.vy *= ns / sp; }
    if (sp > 2 && Math.abs(b.spin) > 0.01) { const ux = -b.vy / sp, uy = b.vx / sp; b.vx += ux * b.spin * 3.2 * dt; b.vy += uy * b.spin * 3.2 * dt; }
    b.spin *= 1 - 0.6 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.z < 0) {
      b.z = 0;
      if (b.vz < -1.6) { const imp = -b.vz; b.vz = imp * this.rest; if (imp > 3 && this.weather !== 'day' && this.weather !== 'night') this.burst(b.x, b.y, 0.05, 6, this.weather === 'snow' ? '#ffffff' : '#bcd6ff', 2, 2.5, 0.05, 0.5); b.vx *= 0.87; b.vy *= 0.87; b.spin *= 0.5; if (imp > 4) Sfx.bounce(imp / 12); } else b.vz = 0;
    }
    b.rot += Math.hypot(b.vx, b.vy) * dt / BALL_R;
    // goal frames
    for (const s of [-1, 1]) {
      const gx = s * P.HL;
      if (Math.abs(b.x - gx) > 2.5) continue;
      for (const py of [-P.GW / 2, P.GW / 2]) {
        if (b.z > P.GH + BALL_R) continue;
        const dx = b.x - gx, dy = b.y - py, d = Math.hypot(dx, dy), R = 0.07 + BALL_R;
        if (d < R && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.65 * vn * nx; b.vy -= 1.65 * vn * ny; this.postHit(-vn); } b.x = gx + nx * R; b.y = py + ny * R; }
      }
      if (Math.abs(b.y) < P.GW / 2) {
        const dx = b.x - gx, dz = b.z - P.GH, d = Math.hypot(dx, dz), R = 0.07 + BALL_R;
        if (d < R && d > 0) { const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vz -= 1.6 * vn * nz; this.postHit(-vn); } b.x = gx + nx * R; b.z = P.GH + nz * R; }
      }
      // net volume
      const inside = s * b.x > P.HL && Math.abs(b.y) < P.GW / 2 && b.z < P.GH;
      const was = s * ox > P.HL && Math.abs(oy) < P.GW / 2 && oz < P.GH;
      if (inside && !was && s * ox > P.HL + 0.05) {
        // hit outside of the net
        b.x = ox; b.y = oy; b.z = Math.max(oz, 0); b.vx *= -0.25; b.vy *= -0.25; b.vz *= 0.3;
      } else if (inside) {
        const back = P.HL + P.GD - BALL_R;
        if (s * b.x > back) { b.x = s * back; if (s * b.vx > 0) { this.netHit(s, b.y, b.z, Math.abs(b.vx)); b.vx *= -0.1; b.vy *= 0.5; b.vz *= 0.5; } }
        const sy = P.GW / 2 - BALL_R;
        if (Math.abs(b.y) > sy) { b.y = Math.sign(b.y) * sy; if (b.vy * Math.sign(b.y) > 0) { b.vy *= -0.15; b.vx *= 0.6; this.netHit(s, b.y, b.z, Math.abs(b.vy) * 0.6); } }
        const roof = P.GH - 0.25 - BALL_R - (s * b.x - P.HL) * 0.25;
        if (b.z > roof && s * b.x > P.HL + 0.15) { b.z = roof; if (b.vz > 0) b.vz *= -0.2; }
      } else if (was && !inside && s * b.x > P.HL) {
        // stay inside the goal
        b.x = ox; b.y = oy; b.z = oz; b.vx *= -0.2; b.vy *= -0.2;
      }
    }
    // boards around the pitch
    const bx = P.HL + 4.2, by = P.HW + 3.0, bn = -P.HW - 2.6;
    if (Math.abs(b.x) > bx && b.z < 1) { b.x = Math.sign(b.x) * bx; b.vx *= -0.35; }
    if (b.y > by && b.z < 1) { b.y = by; b.vy *= -0.35; }
    if (b.y < bn && b.z < 1) { b.y = bn; b.vy *= -0.35; }
    b.x = clamp(b.x, -P.HL - 8, P.HL + 8); b.y = clamp(b.y, -P.HW - 8, P.HW + 6);
  }
  postHit(v) {
    if (v < 1.5) return;
    Sfx.post(); this.shake = Math.max(this.shake, 0.25); this.excite = Math.max(this.excite, 0.8);
    for (const c of this.ctrls) rumble(c.dev, 140, 0.5, 0.6);
    if (this.phase === 'play') { Sfx.ooh(); if (v > 6) this.toast = { text: 'Off the woodwork!', t: 0, dur: 1.3, col: '#fff' }; }
  }
  netHit(s, y, z, v) {
    const n = this.nets[s > 0 ? 1 : 0];
    n.y = y; n.z = z; n.v += Math.min(v, 30) * 0.06; Sfx.net();
  }
  touches(dt) {
    const b = this.ball;
    if (b.held) return;
    // keepers first
    for (const t of this.teams) { const k = t.gkp; if (!k.off && this.keeperTouch(k)) return; }
    // nearest players
    let list = this._near || (this._near = []); list.length = 0;
    for (const p of this.players) { if (p.off || p.gone) continue; const d = dist(p.x, p.y, b.x, b.y); if (d < 1.4) { p._d = d; list.push(p); } }
    if (!list.length) return;
    list.sort((a, c) => a._d - c._d);
    for (const p of list) {
      if (p === b.owner) continue;
      if (b.owner) {
        if (p.team === b.owner.team || p.state === 'slide' || p.state === 'tackle') continue;
        if (p.tackleCD > 0 || p.noTouch > 0 || !p.canAct || b.z > 0.6) continue;
        if (p._d < 0.45 + BALL_R) {
          const o = b.owner; p.tackleCD = 0.5;
          const behind = ((p.x - o.x) * Math.cos(o.face) + (p.y - o.y) * Math.sin(o.face)) < -0.1;
          let ch = 0.4 + (p.defS - o.ctrlS) * 0.6 + (o.sprinting ? 0.15 : 0) - (behind ? 0.25 : 0) + (p.ctrl ? 0 : (DIFF.aggr[p.team.level] - 1) * 0.15);
          if (o.ctrl && !p.ctrl) ch *= DIFF.rob[p.team.level];
          if (Math.random() < ch) {
            o.noTouch = 0.3; b.owner = null;
            const a = Math.atan2(b.y - p.y, b.x - p.x) + gauss() * 0.4, s = rnd(3, 5.5);
            b.vx = Math.cos(a) * s + o.vx * 0.35; b.vy = Math.sin(a) * s + o.vy * 0.35; b.last = p; b.lastTeam = p.team; b.passTarget = null; b.kind = 'tackle';
            p.noTouch = 0.1; Sfx.kick(0.2);
          }
        }
        continue;
      }
      if (p.state === 'slide') continue; // handled in slideContact
      if (p.noTouch > 0) continue;
      if (p.gk && this.inBox(b.x, b.y, this.ownGoalX(p.team)) && this.inBox(p.x, p.y, this.ownGoalX(p.team))) continue;
      const rvx = b.vx - p.vx, rvy = b.vy - p.vy, rel = Math.hypot(rvx, rvy);
      if (!p.canAct) {
        if (p._d < 0.35 + BALL_R && b.z < 1.0) { if (this.offsideTouch(p)) return; this.deflect(p, 0.35); }
        continue;
      }
      if (b.z < 0.75 && p._d < 0.62) {
        if (this.offsideTouch(p)) return;
        if (p.buf) { const k = p.buf.k, ch = p.charge || 0.5; p.buf = null; p.chargeK = ''; this.firstTime(p, k, ch); return; }
        const cmax = 12 + p.ctrlS * 10 + (b.passTarget === p ? 4 : 0) + (p.gk ? 2 : 0);
        if (rel < cmax) { this.gain(p); return; }
        this.deflect(p, 0.5); return;
      }
      if (b.z >= 0.75 && b.z < 2.6 && p._d < 0.8) {
        const jump = b.z > 1.85;
        if (p.buf) {
          if (this.offsideTouch(p)) return; if (jump) p.vz = 3.2; const k = p.buf.k, ch = p.charge || 0.6; p.buf = null; p.chargeK = ''; this.firstTime(p, k, ch); return; }
        // chest control. A dropping ball from a team-mate (a throw, a lofted pass) is easier to bring down
        const take = b.z < (b.lastTeam === p.team && b.vz < 0 && !p.ctrl ? 2.15 : 1.95) && rel < 15.5 && b.vz < 4 && !(p.ctrl === null && b.lastTeam !== p.team && this.inBox(b.x, b.y, this.ownGoalX(p.team)) && Math.random() < 0.5);
        if (take) { if (this.offsideTouch(p)) return; this.gain(p); b.z = 0.45; b.vz = 0; b.vx = p.vx + (b.vx - p.vx) * 0.15; b.vy = p.vy + (b.vy - p.vy) * 0.15; return; }
        if (b.z > 1.25 && b.z < 2.5) {
          if (!p.ctrl && b.lastTeam === p.team && b.vz < 0 && !this.inBox(b.x, b.y, p.team.dir * P.HL)) continue; // let a team-mate's ball drop
          if (this.offsideTouch(p)) return;
          if (jump) p.vz = 3.2; this.autoHeader(p); return;
        }
        if (this.offsideTouch(p)) return;
        this.deflect(p, 0.4); return;
      }
    }
  }
  gain(p) {
    const b = this.ball;
    const prevTeam = b.lastTeam;
    if (this.lastPass) { if (this.lastPass === p.team) { this.dbg.passOk++; if (this.lastPasser) this.lastPasser.pts += 0.15; } else this.dbg.lost = (this.dbg.lost || 0) + 1; this.lastPass = null; }
    b.owner = p; b.last = p; b.lastTeam = p.team; b.passTarget = null; b.kind = ''; b.spin = 0; b.hot = false; this.offs = null;
    p.dec = rnd(0.12, 0.35) + (p.ctrl ? 0 : DIFF.dec[p.team.level] * 0.5);
    if (prevTeam && prevTeam !== p.team) this.excite = Math.max(this.excite, 0.25);
    Sfx.kick(0.12);
  }
  deflect(p, e) {
    const b = this.ball;
    if (this.lastPass) { const k = this.lastPass === p.team ? 'defOwn' : 'defOpp'; this.dbg[k] = (this.dbg[k] || 0) + 1; if (b.passTarget === p) this.dbg.defTarget = (this.dbg.defTarget || 0) + 1; this.lastPass = null; }
    const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
    const rvx = b.vx - p.vx, rvy = b.vy - p.vy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
    b.vx = b.vx * 0.6 + gauss() * 1.2; b.vy = b.vy * 0.6 + gauss() * 1.2; b.vz = Math.abs(b.vz) * 0.4 + rnd(0, 1.5);
    b.last = p; b.lastTeam = p.team; b.passTarget = null; b.kind = 'deflect'; b.spin = 0;
    // a touch by an onside team-mate starts a new phase. An opponent's deflection does not
    if (this.offs && this.offs.team === p.team) this.offs = this.offsideSnap(p);
    p.noTouch = 0.18; Sfx.kick(0.25);
  }

  // ---------------------------------------------------------- offside
  // the line, in attacking units (x * dir), that team T's players must not be past
  // when a team-mate plays the ball: the second-last opponent, never inside T's half
  offsideLine(T) {
    const d = T.dir; let l1 = -1e9, l2 = -1e9;
    for (const r of T.opp.players) { if (r.off) continue; const v = r.x * d; if (v > l1) { l2 = l1; l1 = v; } else if (v > l2) l2 = v; }
    return Math.max(l2, 0);
  }
  // who is offside as p plays the ball. Level counts as onside, and OFF_TOL gives the
  // attacker the benefit of the doubt
  offsideSnap(p) {
    const T = p.team, d = T.dir, line = Math.max(this.offsideLine(T), this.ball.x * d);
    let list = null;
    let at = null;
    for (const r of T.players) { if (r === p || r.off || r.gk || r.x * d <= line + OFF_TOL) continue; (list || (list = [])).push(r); (at || (at = [])).push([r.x, r.y]); }
    return list ? { team: T, list, at, x: line * d } : null;
  }
  isOffside(p) { return !!this.offs && this.offs.team === p.team && this.offs.list.includes(p); }
  // p is about to touch the ball: if p was offside when it was played, blow up
  offsideTouch(p) {
    if (!this.isOffside(p) || this.phase !== 'play') return false;
    const T = p.team, b = this.ball;
    T.stats.offs = (T.stats.offs || 0) + 1;
    Sfx.whistle(1);
    this.phase = 'stop'; this.pt = 0; b.owner = null; b.passTarget = null;
    this.pending = { type: 'free', team: T.opp, x: clamp(p.x, -P.HL + 1, P.HL - 1), y: clamp(p.y, -P.HW + 1, P.HW - 1) };
    this.say('Offside', p.name, '#ffd23f', 1.4);
    const at = this.offs.at[this.offs.list.indexOf(p)];
    this.offLine = { x: this.offs.x, px: at[0], py: at[1], t: 0 };
    this.offs = null;
    this.addTime(ADD_T.offside);
    for (const c of this.ctrls) c.after = null;
    return true;
  }

  // ---------------------------------------------------------- rules
  rules() {
    const b = this.ball;
    if (this.lastPass && (Math.abs(b.x) > P.HL || Math.abs(b.y) > P.HW)) { this.dbg.out = (this.dbg.out || 0) + 1; this.lastPass = null; }
    if (this.so && this.so.res === null) {
      const out = Math.abs(b.y) > P.HW || (Math.abs(b.x) > P.HL + BALL_R && !(Math.abs(b.y) < P.GW / 2 && b.z < P.GH));
      const back = this.pt > 0.7 && b.vx < 0.5 && !(Math.abs(b.x) > P.HL);
      if (b.held || out || back || this.pt > 3) { this.soResolve(false); this.phase = 'so'; this.pt = 0; return; }
    }
    if (this.mode === 'training' && b.held && b.held.team === this.teams[1] && !this.pending) { this.phase = 'stop'; this.pt = 0; const t = this.teams[0]; this.pending = { type: 'free', team: t, x: t.dir * (P.HL - rnd(17, 26)), y: rnd(-12, 12) }; return; }
    if (b.held) return;
    const ax = Math.abs(b.x), ay = Math.abs(b.y);
    if (this.mode === 'training' && (ay > P.HW + BALL_R || (ax > P.HL + BALL_R && !(Math.abs(b.y) < P.GW / 2 && b.z < P.GH)))) { Sfx.whistle(1); this.phase = 'stop'; this.pt = 0; const t = this.teams[0]; this.pending = { type: 'free', team: t, x: t.dir * (P.HL - rnd(17, 26)), y: rnd(-12, 12) }; return; }
    if (ax > P.HL + BALL_R && Math.abs(b.y) < P.GW / 2 && b.z < P.GH) {
      const s = Math.sign(b.x); const scorer = this.teams.find(t => t.dir === s);
      return this.goal(scorer);
    }
    if (ax > P.HL + BALL_R) {
      const s = Math.sign(b.x), def = this.teams.find(t => t.dir === -s), att = def.opp;
      if (this.so) return;
      Sfx.whistle(1); this.phase = 'stop'; this.pt = 0;
      if (Math.abs(b.y) < P.GW / 2 + 2.5 && b.lastTeam === att) Sfx.ooh();
      if (b.lastTeam === def) this.pending = { type: 'corner', team: att, x: s * (P.HL - 0.4), y: Math.sign(b.y || 1) * (P.HW - 0.4) };
      else this.pending = { type: 'goalkick', team: def, x: s * (P.HL - 5), y: 0 };
      return;
    }
    if (ay > P.HW + BALL_R) {
      if (this.so) return;
      Sfx.whistle(1); this.phase = 'stop'; this.pt = 0;
      const t = b.lastTeam ? b.lastTeam.opp : this.teams[0];
      this.pending = { type: 'throw', team: t, x: clamp(b.x, -P.HL + 1, P.HL - 1), y: Math.sign(b.y) * (P.HW + 0.1) };
    }
  }
  goal(t) {
    const b = this.ball;
    if (this.so) { this.soResolve(true); this.phase = 'so'; this.pt = 0; this.say('Goal!', '', t.kit[0], 1.3); Sfx.roar(1, 1100); setTimeout(() => Sfx.roar(0), 1500); this.netFx(t); return; }
    t.score++;
    const sc = b.last && b.last.team === t ? b.last : null;
    const og = !sc && b.last;
    const minute = this.minute();
    this.addTime(ADD_T.goal);
    this.slowmo = 0.9;
    this.goals.push({ side: t.side, name: sc ? sc.name : (og ? og.name + ' (og)' : '—'), min: minute });
    this.phase = 'goal'; this.pt = 0; this.scorer = sc; this.scoringTeam = t;
    if (sc) sc.pts += 4;
    if (sc) sc.celeb = ['jump', 'knee', 'plane', 'knee', 'plane'][Math.floor(Math.random() * 5)];
    for (const c of this.ctrls) rumble(c.dev, c.team === t ? 450 : 250, c.team === t ? 0.9 : 0.3, 0.6);
    this.say('GOAL!', (sc ? sc.name : og ? og.name + ' (own goal)' : '') + '  ' + minute + "'", t.kit[0], 2.6, true);
    this.netFx(t);
    Sfx.roar(1, 1150); Sfx.whistle(1);
    setTimeout(() => Sfx.roar(0.25, 800), 2600);
    this.confetti(t.dir * P.HL * 0.6, 0);
    this.excite = 1;
    for (const c of this.ctrls) c.after = null;
  }
  netFx(t) { this.shake = Math.max(this.shake, 0.35); this.flash = 1; }
  celebrate(dt) {
    const t = this.scoringTeam, sc = this.scorer || t.players.find(p => !p.off && !p.gk);
    const cx = t.dir * (P.HL - 6), cy = (sc.y > 0 ? 1 : -1) * (P.HW - 5);
    for (const p of this.players) {
      if (p.off) { this.walkOff(p); continue; }
      if (p.state !== 'run' && p.state !== 'celebrate') continue;
      p.sprinting = false;
      if (p === sc) {
        const cel = sc.celeb || 'jump';
        if (cel === 'plane') { const a = this.pt * 1.9; this.seek(p, cx + Math.cos(a) * 3.2, cy + Math.sin(a) * 2.4, 1); p.pose = 'plane'; p.want = null; }
        else if (cel === 'knee') { if (p.state === 'run') { p.sprinting = true; this.seek(p, cx, cy, 1); if ((dist(p.x, p.y, cx, cy) < 8 && this.pt > 0.7) || this.pt > 1.8) { p.state = 'celebrate'; p.st = 0; p.pose = 'knee'; } } }
        else { this.seek(p, cx, cy, 1); if (dist(p.x, p.y, cx, cy) < 1.5) { p.state = 'celebrate'; p.dvx = p.dvy = 0; } else p.want = null; }
      }
      else if (p.team === t && !p.gk) { this.seek(p, sc.x - Math.cos(p.idx) * 1.6, sc.y - Math.sin(p.idx) * 1.6, 1); if (this.pt > 1.5 && dist(p.x, p.y, sc.x, sc.y) < 3) p.state = 'celebrate'; p.lookX = sc.x; p.lookY = sc.y; }
      else { const sp = this.shapePos(p, false, 0, 0); this.seek(p, sp[0], sp[1], 0.3); }
      if (p.state === 'celebrate') { p.dvx = p.dvy = 0; if (p.pose === 'knee') { } else { p.vx *= 0.9; p.vy *= 0.9; if (Math.random() < dt * 2 && p.z <= 0) p.vz = 2.4; } }
    }
    if (this.pt > 3.4) {
      for (const p of this.players) { p.pose = null; if (p.state === 'celebrate') { p.state = 'run'; p.z = 0; p.vz = 0; } }
      if (SETTINGS.replays && this.rec.count > 60) this.startReplay();
      else this.afterGoal();
    }
  }
  startManualReplay() {
    if (this.rec.count < 90 || this.phase === 'replay') return false;
    const snapP = this.players.map(p => ({ x: p.x, y: p.y, z: p.z, px: p.px, py: p.py, face: p.face, state: p.state, anim: p.anim, diveDir: p.diveDir, kickT: p.kickT, vx: p.vx, vy: p.vy }));
    this.snap = { p: snapP, b: Object.assign({}, this.ball), r: Object.assign({}, this.ref), phase: this.phase, banner: this.banner };
    this.phase = 'replay'; this.rp = { t: 0, n: Math.min(this.rec.count, this.rec.N), manual: true }; this.banner = null;
    return true;
  }
  startReplay() { this.phase = 'replay'; this.rp = { t: 0, n: Math.min(this.rec.count, this.rec.N) }; this.banner = null; }
  replayStep(dt) {
    const r = this.rp; r.t += dt * 60 * 0.55;
    const start = r.n - Math.min(r.n, 330);
    const f = start + r.t;
    if (f >= r.n - 1 - 100 * 0) { }
    if (f >= r.n - 1) { this.endReplay(); return; }
    this.rec.apply(this, f);
    if (this.polls) for (const d of Devices) d.poll(PADS, dt);
    if (this.polls && Devices.some(d => d.pr('pass') || d.pr('shoot') || d.pr('ok') || d.pr('start'))) this.endReplay();
  }
  endReplay() {
    if (this.rp && this.rp.manual && this.snap) { const s = this.snap; this.players.forEach((p, i) => Object.assign(p, s.p[i])); Object.assign(this.ball, s.b); Object.assign(this.ref, s.r); this.phase = s.phase; this.banner = s.banner; this.rp = null; this.snap = null; return; }
    this.rp = null; for (const p of this.players) { p.state = p.off ? 'run' : 'run'; p.z = 0; p.vz = 0; } this.afterGoal(); }
  afterGoal() {
    this.phase = 'set';
    for (const p of this.players) { p.state = 'run'; p.z = 0; p.vz = 0; }
    this.ball.held = null;
    if (this.timed() && this.clock >= this.halfEnd()) { this.whistleEnd(); return; }
    if (this.mode === 'training') return this.trainRestart();
    this.startSet('kickoff', this.scoringTeam.opp, 0, 0);
  }
  // ---------------------------------------------------------- clock and added time
  // the clock runs in real seconds: halfLen of them make 45 game minutes
  timed() { return !this.so && this.mode !== 'shootout' && this.mode !== 'training'; }
  gameSec(c) { return c / this.halfLen * 2700; }
  addTime(sec) { if (this.timed() && this.phase !== 'half' && this.phase !== 'end') this.added += sec; }
  halfEnd() { return this.halfLen * this.half + Math.max(this.addedMin * 60, this.added, 60) * this.halfLen / 2700; }
  // minute label for goals: 1..45, then 45+1.., 46..90, then 90+1..
  minute() {
    const lim = this.halfLen * this.half, base = this.half === 1 ? 45 : 90;
    if (this.clock >= lim) return base + '+' + (Math.floor(this.gameSec(this.clock - lim) / 60) + 1);
    return Math.max(1, Math.min(base, Math.floor(this.gameSec(this.clock) / 60) + 1));
  }
  trainRestart() { const t = this.teams[0]; this.startSet('free', t, t.dir * (P.HL - rnd(17, 26)), rnd(-12, 12)); }
  clockText() {
    if (this.mode === 'training') return 'TRAINING';
    if (this.so) return 'PENS';
    const lim = this.halfLen * this.half, over = this.clock >= lim;
    const g = this.gameSec(over ? this.clock - lim : this.clock), m = Math.floor(g / 60), s = Math.floor(g % 60);
    if (over) return (this.half === 1 ? 45 : 90) + '+' + m + ':' + String(s).padStart(2, '0');
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  clockUpdate(dt) {
    if (!this.timed()) return;
    const ph = this.phase;
    if (ph === 'play' || ph === 'stop' || (ph === 'set' && this.set && this.set.type !== 'kickoff')) this.clock += dt;
    const lim = this.halfLen * this.half;
    if (this.clock < lim) return;
    // regulation is up: the fourth official shows the board once
    if (!this.addedMin && (ph === 'play' || ph === 'stop' || ph === 'set')) {
      this.addedMin = clamp(Math.round(this.added / 60), 1, 9);
      this.toast = { text: '+' + this.addedMin, sub: 'Added time', t: 0, dur: 2.4, col: '#8dff5a' };
      this.excite = Math.max(this.excite, 0.3);
    }
    const end = this.halfEnd();
    if (this.clock >= end) {
      if (ph === 'play') {
        // let a live attack finish, briefly
        const b = this.ball, danger = (Math.abs(b.x) > P.HL - 20) && this.clock < end + 7;
        if (danger) return;
        this.whistleEnd();
      } else if (ph === 'set' && this.set && this.set.type !== 'pen' && !this.set.ready) { this.whistleEnd(); }
    }
  }
  whistleEnd() {
    if (this.phase === 'half' || this.phase === 'end') return;
    this.pending = null; this.ball.owner = null;
    if (this.half === 1) { this.phase = 'half'; this.pt = 0; Sfx.whistle(2, true); const [a, c] = this.teams, tp = a.stats.poss + c.stats.poss || 1; this.say('Half time', `${a.def.short} ${a.score} – ${c.score} ${c.def.short}   ·   shots ${a.stats.shots}–${c.stats.shots}   ·   possession ${Math.round(a.stats.poss / tp * 100)}%–${Math.round(c.stats.poss / tp * 100)}%`, '#fff', 3, true); }
    else { this.phase = 'end'; this.pt = 0; Sfx.whistle(3, true); this.say('Full time', this.teams[0].def.short + ' ' + this.teams[0].score + ' – ' + this.teams[1].score + ' ' + this.teams[1].def.short, '#fff', 3.4, true); }
    for (const c of this.ctrls) c.after = null;
  }
  secondHalf() {
    this.half = 2; this.clock = this.halfLen; this.added = ADD_T.base; this.addedMin = 0;
    for (const t of this.teams) t.dir *= -1;
    for (const p of this.players) { if (p.off) continue; p.state = 'run'; const sp = this.shapePos(p, false, 0, 0); p.x = p.px = sp[0] * 0.6; p.y = p.py = sp[1]; }
    this.startSet('kickoff', this.teams[1 - this.firstKick], 0, 0);
  }
  finish() {
    const [a, c] = this.teams;
    if (this.needWinner && a.score === c.score && !this.so) { this.startShootout(); return; }
    let pens = null;
    if (this.so) pens = [this.so.k[0].reduce((s, v) => s + v, 0), this.so.k[1].reduce((s, v) => s + v, 0)];
    const winner = a.score > c.score ? 0 : c.score > a.score ? 1 : pens ? (pens[0] > pens[1] ? 0 : 1) : -1;
    let potm = null, best = -1; for (const p of this.players) { const v = p.pts + (p.team.side === winner ? 0.8 : 0); if (v > best) { best = v; potm = p; } }
    this.result = { score: [a.score, c.score], pens, winner, potm };
    if (this.onEnd) this.onEnd(this.result, this);
  }
  soUpdate(dt) {
    const so = this.so, b = this.ball;
    if (so.res === null && this.phase === 'so') return;
    so.wait -= dt;
    if (so.wait <= 0) {
      if (this.soCheck()) { this.phase = 'end'; this.pt = 0; Sfx.whistle(3, true); const w = so.k[0].reduce((s, v) => s + v, 0) > so.k[1].reduce((s, v) => s + v, 0) ? 0 : 1; this.say(this.teams[w].def.name + ' win!', 'on penalties', this.teams[w].kit[0], 3.4, true); return; }
      so.turn = 1 - so.turn; this.soNext();
    }
  }
  updateRef(dt) {
    const r = this.ref, b = this.ball;
    let tx = b.x - 7 * Math.sign(b.x || 1) * 0.6, ty = b.y + (b.y > 0 ? -7 : 7);
    tx = clamp(tx, -P.HL + 6, P.HL - 6); ty = clamp(ty, -P.HW + 2, P.HW - 2);
    if (r.cardT > 0 && r.cardP) { tx = r.cardP.x + 1.4; ty = r.cardP.y + 0.3; r.cardT -= dt; }
    const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy);
    const s = Math.min(6.5, d * 1.2);
    const dvx = d > 0.3 ? dx / d * s : 0, dvy = d > 0.3 ? dy / d * s : 0;
    r.vx += (dvx - r.vx) * Math.min(1, 6 * dt); r.vy += (dvy - r.vy) * Math.min(1, 6 * dt);
    r.x += r.vx * dt; r.y += r.vy * dt;
    const sp = Math.hypot(r.vx, r.vy); r.anim += sp * dt * 2.1;
    r.face = sp > 0.6 ? Math.atan2(r.vy, r.vx) : Math.atan2(b.y - r.y, b.x - r.x);
    if (r.cardT <= 0) r.card = null;
  }
  fxUpdate(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2);
    for (const n of this.nets) { n.v += (-n.a * 120 - n.v * 9) * dt; n.a += n.v * dt; }
    for (const q of this.parts) {
      if (q.life <= 0) continue;
      q.life -= dt;
      if (q.conf) { q.vz = Math.max(q.vz - 3 * dt, -1.6); q.ph += dt * 8; q.vx += Math.sin(q.ph) * dt; }
      else q.vz -= 14 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.z < 0) { q.z = 0; q.vz = 0; q.vx *= 0.5; q.vy *= 0.5; }
    }
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    if (this.toast) { this.toast.t += dt; if (this.toast.t > this.toast.dur) this.toast = null; }
    // crowd
    const b = this.ball, near = 1 - clamp((P.HL - Math.abs(b.x)) / 30, 0, 1);
    this.excite = Math.max(0, this.excite - dt * 0.25);
    this.crowdT -= dt;
    this.chantT = (this.chantT == null ? rnd(8, 14) : this.chantT) - dt;
    if (this.chantT <= 0) { this.chantT = rnd(16, 32); if (this.phase === 'play' && this.excite < 0.35) Sfx.chant(); }
    if (this.crowdT <= 0) { this.crowdT = 0.25; if (this.phase !== 'goal') Sfx.crowd(near * 0.6 + this.excite * 0.8); }
  }
}
function p_x(k, b) { return b.x; }

// ---------------------------------------------------------- replay buffer
class ReplayBuf {
  constructor(n) { this.N = 420; this.n = n; this.S = 4 + n * 8 + 3; this.buf = new Float32Array(this.N * this.S); this.head = 0; this.count = 0; }
  record(m) {
    const o = this.head * this.S, B = this.buf, b = m.ball;
    B[o] = b.x; B[o + 1] = b.y; B[o + 2] = b.z; B[o + 3] = b.rot;
    let i = o + 4;
    for (const p of m.players) { B[i] = p.x; B[i + 1] = p.y; B[i + 2] = p.z; B[i + 3] = p.face; B[i + 4] = p.gone ? 10 : ST_CODE[p.state] || 0; B[i + 5] = p.anim; B[i + 6] = p.diveDir; B[i + 7] = p.kickT; i += 8; }
    B[i] = m.ref.x; B[i + 1] = m.ref.y; B[i + 2] = m.ref.anim;
    this.head = (this.head + 1) % this.N; this.count++;
  }
  apply(m, f) {
    const n = Math.min(this.count, this.N);
    const base = (this.head - n + this.N * 4) % this.N;
    const f0 = Math.floor(f), a = f - f0;
    const i0 = ((base + f0) % this.N) * this.S, i1 = ((base + Math.min(f0 + 1, n - 1)) % this.N) * this.S, B = this.buf;
    const L = (k) => B[i0 + k] + (B[i1 + k] - B[i0 + k]) * a;
    const b = m.ball;
    b.x = b.px = L(0); b.y = b.py = L(1); b.z = b.pz = L(2); b.rot = B[i0 + 3]; b.held = null; b.owner = null;
    let k = 4;
    for (const p of m.players) {
      p.x = p.px = L(k); p.y = p.py = L(k + 1); p.z = L(k + 2);
      let fa = B[i0 + k + 3], fb = B[i1 + k + 3]; p.face = fa + angNorm(fb - fa) * a;
      const sc = B[i0 + k + 4]; p.state = ST_NAME[sc] || 'run'; p.rgone = sc === 10;
      p.anim = L(k + 5); p.diveDir = B[i0 + k + 6]; p.kickT = B[i0 + k + 7];
      const vx = (B[i1 + k] - B[i0 + k]) * 60, vy = (B[i1 + k + 1] - B[i0 + k + 1]) * 60; p.vx = vx; p.vy = vy;
      k += 8;
    }
    m.ref.x = m.ref.px = L(k); m.ref.y = m.ref.py = L(k + 1); m.ref.anim = L(k + 2);
  }
}
