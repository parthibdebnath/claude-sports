// sim.js: parallel slalom. Two skiers side by side on mirrored courses: carving, tucking, hard edges, jumps, gates, penalties, falls, and the CPU
// Metres and seconds, no DOM. d is the way down the hill, x across it (right is +), a the heading (0: straight down, + to the right)
const STEP = 1 / 120, LANE = 5.2, NET = 5.6, WIDE = 3.6, GRAV = 9.8, PEN = 1, START = 14;
// two courses. end: where the finish line is, always the same, so the gates are spread to fit. gap: metres between gates, off: how far they sit from the middle, vn, vt: top speed standing and tucked, turn: rad/s
const EVENTS = [{ name: 'Slalom', gates: 30, gap: 12.5, off: [1.1, 2.1], vn: 13, vt: 16.5, g: 5.2, turn: 2.7, jumps: 0, end: 414 }, { name: 'Giant slalom', gates: 26, gap: 19, off: [1.7, 3.1], vn: 17.5, vt: 22, g: 5.6, turn: 2.0, jumps: 3, end: 536 }];
// miss: chance of a bad gate. near: metres kept from the pole. err: how much that varies. tuck: how boldly it tucks. late: seconds behind the ideal line
const LEVELS = [{ name: 'Easy', pace: 1.06, help: 1, miss: 0.03, near: 1.5, err: 0.6, tuck: 0, late: 0.1, push: 0.1 }, { name: 'Medium', pace: 0.985, help: 0.35, miss: 0.022, near: 1.2, err: 0.45, tuck: 0.1, late: 0.03, push: 0.5 }, { name: 'Hard', pace: 0.955, help: 0, miss: 0.006, near: 0.7, err: 0.2, tuck: 0.36, late: 0, push: 0.9 }, { name: 'Expert', pace: 0.975, help: 0, miss: 0.004, near: 0.5, err: 0.12, tuck: 0.6, late: 0, push: 1 }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const blank = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false }), IDLE = blank();
class Skier {
  constructor(team) { this.team = team; this.in = blank(); this.human = false; this.lane = team; this.reset(); }
  // lane 0 is the left course
  reset() { this.cx = this.lane ? LANE : -LANE; this.x = this.cx; this.d = 0; this.a = 0; this.v = 0; this.w = 0; this.z = 0; this.vz = 0; this.air = false; this.st = 'gate'; this.t = 0; this.next = 0; this.pen = 0; this.time = 0; this.hot = 0; this.tuck = 0; this.edge = 0; this.got = 0; this.tight = 0; this.brain = null; }
  get total() { return this.time + this.pen; }
}
class Match {
  // o: { humans: [team, ...], level, levels, event, need: runs to win, seed }
  constructor(o) {
    this.o = o; this.level = o.level || 0; this.levels = o.levels || [this.level, this.level]; this.E = EVENTS[o.event || 0]; this.rnd = rng(o.seed || 1); this.ev = []; this.pl = [new Skier(0), new Skier(1)]; this.ctl = o.humans.map((team, i) => ({ n: i + 1, team, cur: this.pl[team], in: typeof newIn === 'function' ? newIn() : blank() })); for (const c of this.ctl) c.cur.human = true; this.score = [0, 0]; this.need = o.need || 1; this.t = 0; this.winner = -1; this.run = 0; this.best = [0, 0]; this.stats = { tight: [0, 0], miss: [0, 0] }; this.log = []; this.ready();
  }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  ready() { this.run++; this.course(); this.pl.forEach(P => { P.lane = (P.team + this.run + 1) % 2; P.reset(); }); this.clock = 0; this.lead = -1; this.go('ready'); }
  // the same gates for both lanes. s: which side of the middle the gate is on, and so the side to pass its pole
  course() { const E = this.E, r = this.rnd, G = this.gates = []; let s = r() < 0.5 ? -1 : 1, d = START + 12; for (let i = 0; i < E.gates; i++) { G.push({ d, x: s * lerp(E.off[0], E.off[1], r()), s, hit: [0, 0] }); d += E.gap * (0.9 + r() * 0.22); s = -s; } const k = (E.end - 6 - START - 12) / (d - START - 12); for (const q of G) q.d = START + 12 + (q.d - START - 12) * k; this.end = E.end; this.jumps = []; for (let i = 0; i < E.jumps; i++) { const j = Math.round((i + 1) * E.gates / (E.jumps + 1)); this.jumps.push((G[j].d + G[j + 1].d) / 2 - 2); } }
  tick() {
    this.t += STEP; this.pt += STEP; if (this.phase === 'over') return; if (this.phase === 'ready') { const c = Math.floor(this.pt / 0.7); if (c !== this.cn) { this.cn = c; if (c > 0 && c < 4) this.emit('count', { n: 4 - c }); } for (const c of this.ctl) c.cur.early = c.in.a; if (this.pt >= 2.8) { this.cn = -1; this.go('live'); this.emit('go'); for (const P of this.pl) { P.st = 'ski'; P.v = 3; P.pushed = false; } } return; }
    if (this.phase === 'live') this.clock += STEP; for (const P of this.pl) { const c = this.ctl.find(q => q.cur === P); if (c) Object.assign(P.in, P.st === 'done' ? IDLE : c.in); else if (P.st !== 'done') this.think(P); this.move(P, this.pl[1 - P.team]); }
    const [A, B] = this.pl, l = A.d > B.d + 0.8 ? 0 : B.d > A.d + 0.8 ? 1 : this.lead; if (l !== this.lead && this.phase === 'live') { this.lead = l; this.emit('lead', { t: l }); }
    if (this.phase === 'live') { const a = A.st === 'done', b = B.st === 'done'; if (a && b) this.settle(); else if (a || b) { const F = a ? A : B, O = a ? B : A; if (this.clock > F.total + 6 + F.pen && this.clock > F.time + 9) { O.time = this.clock + (this.end - O.d) / 10; O.st = 'done'; O.lost = true; this.settle(); } } } else if (this.phase === 'end' && this.pt > 3.2) { if (this.score[this.last] >= this.need) { this.winner = this.last; this.go('over'); this.emit('over', { t: this.winner }); } else { this.ready(); this.emit('next'); } }
  }
  settle() { const [A, B] = this.pl, w = A.total < B.total ? 0 : 1; this.score[w]++; this.last = w; for (const P of this.pl) if (!this.best[P.team] || P.total < this.best[P.team]) this.best[P.team] = P.total; this.log.push([A.total, B.total]); this.go('end'); this.emit('run', { t: w, by: Math.abs(A.total - B.total) }); }
  // ---------- one skier for one step
  move(P, O) {
    const I = P.in, E = this.E; P.t += STEP; P.hot = Math.max(0, P.hot - STEP); if (P.st === 'done') { P.v = Math.max(0, P.v - STEP * 7); P.a += (clamp(((P.cx > 0 ? 1.5 : -1.5) - P.x) * 0.4, -1, 1) - P.a) * STEP * 2.6; P.x += Math.sin(P.a) * P.v * STEP; P.d += Math.cos(P.a) * P.v * STEP; P.tuck = P.edge = 0; return; }
    P.time = this.clock; if (P.st === 'fall') { P.v *= Math.exp(-2.6 * STEP); P.d += P.v * STEP; P.x += (P.cx - P.x) * STEP * 1.2; P.a *= Math.exp(-4 * STEP); if (P.t > 1.35) { P.st = 'ski'; P.v = Math.max(P.v, 2.5); P.safe = 0.8; } this.pass(P); return; } P.safe = Math.max(0, (P.safe || 0) - STEP);
    if (!P.pushed && this.phase === 'live') { if (I.ap && this.clock < 0.45 && !P.early) { P.pushed = true; const q = 1 - this.clock / 0.45; P.v += 1.2 + q * 2.4; this.emit('push', { P, q }); } else if (this.clock > 0.45) P.pushed = true; }
    const tuck = I.a && !I.b && this.clock > 0.25, edge = I.b; P.tuck += ((tuck ? 1 : 0) - P.tuck) * Math.min(1, STEP * 9); P.edge += ((edge ? 1 : 0) - P.edge) * Math.min(1, STEP * 14); const s = clamp(I.x, -1, 1), R = E.turn * (1.12 - 0.3 * clamp(P.v / E.vn, 0, 1.3)) * (1 - 0.5 * P.tuck) * (1 + 0.75 * P.edge);
    if (P.air) { P.vz -= GRAV * STEP; P.z += P.vz * STEP; P.w *= Math.exp(-2 * STEP); if (P.z <= 0) { P.z = 0; P.air = false; P.v *= 0.985; this.emit('land', { P }); } } else { const G = this.gates[P.next], c = Math.abs(s) < 0.1 && this.ctl.length && this.ctl.some(q => q.cur === P), h = c ? LEVELS[this.level].help : 0; let to = 0; if (h && G) to = clamp(Math.atan2(P.cx + G.x + G.s * 1.3 - P.x, Math.max(5, G.d - P.d)), -0.7, 0.7) * h; const want = s * R - (Math.abs(s) < 0.1 ? (P.a - to) * (0.9 + h * 1.6) : 0); P.w += (want - P.w) * Math.min(1, STEP * 11); }
    P.a = clamp(P.a + P.w * STEP * (P.air ? 0.35 : 1), -1.25, 1.25); const top = lerp(E.vn, E.vt, P.tuck) * (this.ctl.some(q => q.cur === P) ? 1 : LEVELS[this.levels[P.team]].pace) * (I.y > 0.5 ? 0.6 : 1), skid = P.air ? 0 : Math.abs(P.w) * (0.045 + 0.2 * P.edge); P.v += (E.g * Math.cos(P.a) - E.g * (P.v / top) * (P.v / top) * (P.air ? 0.4 : 1) - skid * P.v) * STEP; if (I.y > 0.5) P.v -= STEP * 3; const gap = O.d - P.d; if (gap > 7 && this.ctl.length > 1) P.v += STEP * 0.35; P.v = Math.max(1, P.v);
    const d0 = P.d; P.x += Math.sin(P.a) * P.v * STEP; P.d += Math.cos(P.a) * P.v * STEP; for (const j of this.jumps) if (d0 < j && P.d >= j && !P.air) { P.air = true; P.vz = 1.6 + P.v * 0.14 - P.tuck * 1.5; P.z = 0.01; this.emit('jump', { P }); }
    this.pass(P); if (Math.abs(P.x - P.cx) > NET && !P.safe) { P.x = P.cx + Math.sign(P.x - P.cx) * NET; this.fall(P); } if (P.d >= this.end) { P.st = 'done'; P.t = 0; P.time = this.clock; this.emit('done', { P }); }
  }
  // through a gate, or not
  pass(P) {
    const G = this.gates[P.next]; if (!G || P.d < G.d) return; P.next++; const r = (P.x - P.cx - G.x) * G.s, side = P.lane; if (P.st === 'fall') { if (r < -0.2 || r > WIDE + 0.2) this.miss(P, G); return; }
    if (r < -0.16 || r > WIDE + 0.16) { this.miss(P, G); return; } P.got++; if (r > WIDE - 0.28) { G.hit[side] = -1; P.v *= 0.72; P.hot = 0; P.tight = 0; this.emit('clip', { P, G }); } else if (r < 0.62) { if (r < 0.34) G.hit[side] = 1; P.tight++; P.v = Math.min(this.E.vt * 1.05, P.v + 0.55 + Math.min(4, P.tight) * 0.08); P.hot = 0.8; this.stats.tight[P.team]++; this.emit('tight', { P, G, n: P.tight, touch: r < 0.34 }); } else { P.tight = 0; this.emit('gate', { P, G }); }
  }
  miss(P, G) { P.pen += PEN; P.tight = 0; this.stats.miss[P.team]++; this.emit('miss', { P, G }); }
  fall(P) { if (P.st === 'fall') return; P.st = 'fall'; P.t = 0; P.v *= 0.5; P.tight = 0; P.air = false; P.z = 0; this.emit('fall', { P }); }
  // ---------- the CPU: it follows a line through the gates (a little late and a little wide) with the stick
  think(P) {
    const V = LEVELS[this.levels[P.team]], I = P.in, r = this.rnd; I.y = 0; I.ap = false; const B = P.brain || (P.brain = { at: this.gates.map(G => { const e = V.near + (r() + r() - 1) * V.err; return G.x + G.s * (r() < V.miss ? (r() < 0.7 ? -0.5 : WIDE + 0.4) : Math.max(0.18, e)); }), go: r() < V.push ? 0.04 + r() * 0.2 : 9, tk: 0 });
    if (this.clock > B.go && !P.pushed) { I.ap = true; B.go = 9; } const L = P.v * 0.3, D = P.d + L - V.late * P.v, ah = Math.atan2(P.cx + line(this, B.at, D) - P.x, Math.max(1.5, D - P.d)), e = ah - P.a; I.x = clamp(e * 4.2 - P.w * 0.35, -1, 1); I.b = Math.abs(e) > 0.5 && P.v > 9; B.tk -= STEP; if (B.tk <= 0) { B.tk = 0.12; I.a = Math.abs(e) < 0.1 + V.tuck * 0.4 && r() < V.tuck + 0.35 && !I.b; } if (P.d > this.gates[this.gates.length - 1].d) { I.a = true; I.b = false; }
  }
}
// a smooth line through the points at (metres from the lane's middle) at way d
function line(M, at, d) { const G = M.gates, n = G.length; if (d <= G[0].d) return at[0] * clamp((d - 4) / (G[0].d - 4), 0, 1); for (let i = 1; i < n; i++) if (d < G[i].d) { const u = (d - G[i - 1].d) / (G[i].d - G[i - 1].d); return lerp(at[i - 1], at[i], (1 - Math.cos(u * Math.PI)) / 2); } return at[n - 1] * clamp(1 - (d - G[n - 1].d) / 15, 0, 1); }
