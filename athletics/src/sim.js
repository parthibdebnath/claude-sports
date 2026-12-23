// sim.js: an athletics meeting. Four athletes side by side in every event: sprint, hurdles, long jump and javelin, then points and medals
// Metres and seconds, no DOM. x is the way down the track. Races run from 0 to len, run-ups end at the line x = 0
const STEP = 1 / 120, GRAV = 9.8, SIDE = 4, TRIES = 3, POINTS = [5, 3, 2, 1];
const EVENTS = [
  { k: 'sprint', name: '100 m sprint', race: true, len: 100, from: 0 }, { k: 'hurdles', name: '110 m hurdles', race: true, len: 110, from: 0, first: 13.7, gap: 9.14, n: 10 },
  { k: 'long', name: 'Long jump', race: false, from: -36, lo: 12, rate: 95, hi: 72, best: 44 }, { k: 'javelin', name: 'Javelin', race: false, from: -32, lo: 10, rate: 85, hi: 66, best: 40 },
];
// beat: seconds of error (standard deviation) when stepping on the beat, skip: missed beats, jump: metres of error at a hurdle or the line, ang: degrees of error, react: to the gun
const OWN = 0.06, GRACE = 0.3;   // the most a person's steady offset from the beat may be (seconds), and how far over the line their take-off still counts (metres)
const LEVELS = [{ name: 'Easy', beat: 0.128, skip: 0.15, jump: 0.95, ang: 16, react: 0.42 }, { name: 'Medium', beat: 0.078, skip: 0.05, jump: 0.5, ang: 9, react: 0.28 }, { name: 'Hard', beat: 0.0465, skip: 0.017, jump: 0.3, ang: 5.5, react: 0.21 }, { name: 'Expert', beat: 0.039, skip: 0.01, jump: 0.24, ang: 4.3, react: 0.18 }];
const HOP = 0.44, RISE = 0.82, CLEAR = 0.46;   // a hurdle jump: seconds in the air, height, and the height the feet need over the bar
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false }), rad = Math.PI / 180;
// the beat gets quicker with the legs
const period = v => 0.6 - 0.19 * clamp(v / 10.5, 0, 1);
class Runner {
  constructor(team) { this.team = team; this.in = blank(); this.human = false; this.off = 1; this.reset(0); }
  // st: wait, run, air (over a hurdle or in the long jump), trip, throw, land, done. form 0..1: how well it runs. ph: 0..1 through the beat, n: beats so far
  reset(x) { this.x = x; this.v = 0; this.z = 0; this.st = 'wait'; this.t = 0; this.form = 0.35; this.ph = 0; this.n = 0; this.seen = 0; this.hits = 0; this.q = 0; this.qt = 9; this.dip = 0; this.dipped = false; this.early = false; this.hold = 0; this.time = 0; this.mark = 0; this.foul = false; this.next = 0; this.R = 0; this.T = 0; this.fly = null; this.brain = null; this.left = 0; this.dist = 0; }
  get per() { return period(this.v); }
}
class Match {
  // o: { humans: [team, ...], level, levels, event: 0 all four or 1 to 4, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [0, 1, 2, 3].map(() => this.level); this.rnd = rng(o.seed || 1); this.ev = []; this.pl = [0, 1, 2, 3].map(i => new Runner(i)); this.ctl = o.humans.map((team, i) => ({ n: i + 1, team, cur: this.pl[team], in: typeof newIn === 'function' ? newIn() : blank() })); for (const c of this.ctl) c.cur.human = true;
    // the CPU athletes of a level are not all as good: the last is the weakest
    let u = 0; for (const P of this.pl) if (!P.human) P.off = [1, 1.15, 1.4, 1.6][u++]; this.own = [0, 0, 0, 0]; this.order = o.event ? [o.event - 1] : [0, 1, 2, 3]; this.score = [0, 0, 0, 0]; this.medals = this.pl.map(() => [0, 0, 0]); this.res = []; this.t = 0; this.at = 0; this.winner = -1; this.stats = this.pl.map(() => ({ perfect: 0, beats: 0 })); this.begin();
  }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  begin() { this.E = EVENTS[this.order[this.at]]; this.tryN = 0; this.best = [0, 0, 0, 0]; this.marks = [[], [], [], []]; this.emit('event', { E: this.E }); this.line(); }
  // everyone to the start
  line() { const E = this.E; this.tryN++; this.clock = 0; this.over = 0; this.wait = 1.3 + this.rnd() * 1.5; for (const P of this.pl) { P.reset(E.from); P.next = 0; } this.bars = E.n ? this.pl.map(() => Array.from({ length: E.n }, (_, i) => ({ x: E.first + i * E.gap, hit: 0 }))) : null; this.go('ready'); }
  input(P) { return this.ctl.find(c => c.cur === P)?.in; }
  tick() {
    this.t += STEP; this.pt += STEP; const E = this.E;
    if (this.phase === 'ready') { if (this.pt >= (this.tryN === 1 ? 2.2 : 1)) { this.go('set'); this.emit(E.race ? 'set' : 'ready'); } }
    else if (this.phase === 'set') { if (E.race) for (const c of this.ctl) if (c.in.ap && !c.cur.early) { c.cur.early = true; this.emit('early', { P: c.cur }); } if (this.pt >= (E.race ? this.wait : 0.5)) { this.go('live'); this.emit('gun', { race: E.race }); } }
    else if (this.phase === 'live') { this.clock += STEP; for (const P of this.pl) this.move(P); this.check(); }
    else if (this.phase === 'end') for (const P of this.pl) { P.t += STEP; if (P.st === 'done') { P.v = Math.max(0, P.v - STEP * (P.x > this.E.len + 5 ? 7 : 3)); P.x += P.v * STEP; } }
    if (this.phase === 'end' && this.pt > (this.last ? 4.2 : E.race ? 3.4 : 2.1)) this.next();
  }
  move(P) {
    const E = this.E, I = this.input(P) || this.think(P); P.t += STEP; P.qt += STEP; if (P.dip > 0) P.dip -= STEP;
    if (P.st === 'wait') { const r = this.clock, late = P.early ? 0.5 : 0; if (r >= late && (I.ap && r > 0.01 || r > 0.62)) { const q = E.race && !P.early ? clamp(1 - (r - 0.13) / 0.42, 0, 1) : 0.3; P.v = 2.6 + 2.4 * q; P.form = 0.3 + 0.25 * q; P.st = 'run'; P.t = 0; this.emit('off', { P, q, r }); } return; }
    if (P.st === 'done') { P.v = Math.max(0, P.v - STEP * (P.x > E.len + 6 ? 9 : 4)); P.x += P.v * STEP; return; } if (P.st === 'land') { return; }
    if (P.st === 'trip') { P.v += (3.2 - P.v) * STEP * 5; P.x += P.v * STEP; if (P.t > 0.55) { P.st = 'run'; P.t = 0; P.ph = 0.4; } }
    else if (P.st === 'air') { P.x += (E.race ? P.v : P.R / P.T) * STEP; const u = P.t / P.T; P.z = Math.max(0, 4 * P.top * u * (1 - u)); if (u >= 1) { P.z = 0; P.t = 0; if (E.race) { P.st = 'run'; P.ph = 0.45; P.seen = P.n; this.emit('step', { P }); } else { P.st = 'land'; P.mark = Math.max(0, P.x); this.emit('sand', { P }); } return; } }
    else if (P.st === 'throw') { P.v = Math.max(0, P.v - STEP * 24); P.x = Math.min(-0.15, P.x + P.v * STEP); const F = P.fly; F.t += STEP; const u = Math.min(1, F.t / F.T); F.x = F.x0 + (F.R - F.x0) * u; F.z = 1.9 * (1 - u) + 4 * F.top * u * (1 - u); if (u >= 1) { P.st = 'land'; P.t = 0; P.mark = Math.max(0, F.R); this.emit('stick', { P }); } return; }
    else {   // running
      const top = 6.4 + 4.1 * P.form; P.v += (top - P.v) * STEP * 1.15; P.x += P.v * STEP; P.ph += STEP / P.per; if (P.ph >= 1) { P.ph -= 1; P.n++; this.stats[P.team].beats++; this.emit('beat', { P }); }
      if (P.seen < P.n && P.ph > 0.42) { P.seen = P.n; this.judge(P, 0); }
      if (I.ap && !P.hold) this.tap(P);
      if (E.race) this.leap(P, I); else this.runup(P, I);
    }
    if (this.bars && P.st !== 'done') { const b = this.bars[P.team][P.next]; if (b && P.x >= b.x) { P.next++; if (P.st === 'air' && P.z >= CLEAR) { const c = P.z / P.top; if (c > 0.86) { P.form = Math.min(1, P.form + 0.06); this.emit('clean', { P, b }); } } else { b.hit = 1; const bad = P.st !== 'air'; P.v *= bad ? 0.5 : 0.78; P.form = Math.max(0.1, P.form - (bad ? 0.3 : 0.15)); if (bad) { P.st = 'trip'; P.t = 0; P.z = 0; } this.emit('hit', { P, b, bad }); } } }
    if (E.race && P.x + (P.dip > 0 ? 0.42 * Math.min(1, (0.3 - P.dip) * 9) : 0) >= E.len) { P.time = this.clock; P.mark = P.time; P.st = 'done'; P.t = 0; P.z = 0; this.over++; this.emit('home', { P, place: this.over }); }
  }
  // a step: how close to the beat (seconds) decides what it is worth
  // A person's screen, keys and ears are all a little late, always by about the same: their steady offset (own) is learnt and taken off
  tap(P) { const late = P.ph < 0.5, id = late ? P.n : P.n + 1, d = (late ? P.ph : P.ph - 1) * P.per, e = Math.abs(P.human ? d - this.own[P.team] : d); if (P.human) this.own[P.team] = clamp(this.own[P.team] + (d - this.own[P.team]) * 0.12, -OWN, OWN); if (id <= P.seen && !(late && P.n === 0)) { P.form = Math.max(0, P.form - 0.09); P.hits = 0; P.q = -1; P.qt = 0; this.emit('tap', { P, q: -1 }); return; } if (id === 0) return; P.seen = id; this.judge(P, e < 0.05 ? 3 : e < 0.095 ? 2 : 1); }
  // 3 perfect, 2 good, 1 off the beat, 0 missed
  judge(P, q) { P.form = clamp(P.form + (q === 3 ? 0.11 + Math.min(5, P.hits) * 0.008 : q === 2 ? 0.055 : q === 1 ? -0.012 : -0.1), 0, q === 3 ? 1 : 0.94); P.hits = q === 3 ? P.hits + 1 : q === 2 ? P.hits : 0; P.q = q; P.qt = 0; if (q === 3) this.stats[P.team].perfect++; if (q || P.human) this.emit('tap', { P, q }); }
  leap(P, I) {
    const E = this.E; if (!I.bp) return; if (E.n && P.next < E.n) { P.st = 'air'; P.t = 0; P.T = HOP; P.top = RISE; this.emit('leap', { P }); return; }
    // the dip: a third of a second of reach, then it costs speed
    if (!P.dipped && P.x > E.len - 14) { P.dipped = true; P.dip = 0.3; P.v *= 0.93; P.form *= 0.6; this.emit('dip', { P }); }
  }
  // holding the button tips the angle up, letting go takes off. The front foot must be behind the line
  runup(P, I) {
    const E = this.E; if (I.b && (P.hold || I.bp) && P.x > -14) { if (!P.hold) this.emit('plant', { P }); P.hold += STEP; } const ang = this.angle(P); if (P.x > (P.human ? GRACE : 0)) { P.foul = true; P.st = 'land'; P.t = 0; P.v = 0; P.mark = 0; this.emit('foul', { P }); return; } if (!P.hold || (I.b && ang < E.hi)) return;
    const s = Math.sin(2 * (ang + (45 - E.best)) * rad), v = P.v, m = clamp(-P.x, 0, 9); P.ang = ang; P.short = m; P.t = 0; P.hold = 0;
    if (E.k === 'long') { P.R = Math.max(0.8, v * v / GRAV * 0.86 * s); P.T = Math.max(0.35, 1.35 * v * Math.sin(ang * rad) / GRAV); P.top = 0.55 * v * v * Math.sin(ang * rad) ** 2 / (2 * GRAV) + 0.15; P.st = 'air'; this.emit('jump', { P }); }
    else { const R = P.x + Math.max(4, v * v * 0.94 * s); P.st = 'throw'; P.fly = { t: 0, x0: P.x, x: P.x, z: 1.9, R, T: 0.9 + R / 48, top: Math.max(0.6, (R - P.x) * Math.tan(ang * rad) * 0.06) }; this.emit('throw', { P }); }
  }
  angle(P) { const E = this.E; return Math.min(E.hi, E.lo + P.hold * E.rate); }
  check() {
    const E = this.E, all = this.pl.every(P => P.st === 'done' || P.st === 'land'), H = this.ctl.length ? this.ctl.map(c => c.cur) : this.pl, home = H.every(P => P.st === 'done'); this.left = home ? (this.left || 0) + STEP : 0;
    if (E.race) { if (!all && !(this.left > 2.2) && this.clock < 40) return; for (const P of this.pl) if (P.st !== 'done') { P.mark = P.time = this.clock + (E.len - P.x) / Math.max(5, P.v); } this.best = this.pl.map(P => P.time); return this.close(); }
    if (!all || this.pl.some(P => P.t < 0.5)) return; for (const P of this.pl) { this.marks[P.team].push(P.foul ? -1 : P.mark); this.best[P.team] = Math.max(this.best[P.team], P.mark); } this.tryN >= TRIES ? this.close() : (this.last = false, this.go('end'), this.emit('tried'));
  }
  // places, points, medals
  close() { const E = this.E, B = this.best, rank = [0, 1, 2, 3].sort((a, b) => E.race ? B[a] - B[b] : B[b] - B[a]); this.rank = rank; this.last = true; rank.forEach((t, i) => { if (!E.race && !B[t]) return; this.score[t] += POINTS[i]; if (i < 3) this.medals[t][i]++; }); this.res.push({ E, best: B.slice(), rank }); this.go('end'); this.emit('result', { rank, E }); }
  // the table so far: points, then golds, then the latest event
  table() { const L = this.res.length ? this.res[this.res.length - 1].rank : [0, 1, 2, 3]; return [0, 1, 2, 3].sort((a, b) => this.score[b] - this.score[a] || this.medals[b][0] - this.medals[a][0] || L.indexOf(a) - L.indexOf(b)); }
  next() { if (!this.last) return this.line(); if (++this.at < this.order.length) { this.last = false; return this.begin(); } this.winner = this.table()[0]; this.go('over'); this.emit('over'); }
  // ---------- the CPU
  norm() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  think(P) {
    const L = this.levels[P.team], S = typeof L === 'object' ? L : LEVELS[L], I = P.in, E = this.E, B = P.brain || (P.brain = { n: 0, at: S.react * (0.75 + 0.5 * this.rnd()) * (P.human ? 1 : 1), go: 0, err: this.norm() * S.jump * P.off, ang: E.best + this.norm() * S.ang * P.off, line: Math.max(-0.12, 0.25 + S.jump * 0.55 + this.norm() * S.jump * 0.62 * P.off) }); I.ap = I.bp = I.br = false;
    if (P.st === 'wait') { if (this.clock >= B.at) I.ap = true; return I; } if (P.st !== 'run') { I.b = false; return I; }
    // one step per beat, planned a little ahead
    if (B.n < P.n || (B.n === P.n && (B.done || B.skip || P.ph > 0.4))) { B.n = P.n + 1; B.off = this.norm() * S.beat * P.off; B.skip = this.rnd() < S.skip * P.off; B.done = false; } { const t = (B.n - P.n - P.ph) * P.per + B.off; if (!B.done && !B.skip && t <= 0) { B.done = true; I.ap = true; } }
    if (E.race) { const b = this.bars && this.bars[P.team][P.next]; if (b) { if (b.x - P.x <= P.v * HOP * 0.5 + B.err) { I.bp = true; B.err = this.norm() * S.jump * P.off; } } else if (E.len - P.x < 1.2 + Math.abs(B.err) * 2 && !P.dipped) I.bp = true; }
    else { const need = (B.ang - E.lo) / E.rate; if (P.hold) I.b = P.hold < need; else if (-P.x - B.line <= P.v * need) I.b = I.bp = true; } return I;
  }
}
