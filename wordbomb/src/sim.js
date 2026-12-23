// sim.js: the word list, the bomb, the rules and the CPU players. No DOM
const STEP = 1 / 60, LETTERS = 'abcdefghijklmnopqrstuvwxyz', LONG = 8, MAXW = 15;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// raw deflate, from base64 to a string of one-byte characters (RFC 1951; the packer never writes stored blocks)
function inflate(b64) {
  const src = atob(b64); let out = new Uint8Array(1 << 19), o = 0, pos = 0, bit = 0, buf = 0; const bits = n => { while (bit < n) { buf |= src.charCodeAt(pos++) << bit; bit += 8; } const v = buf & ((1 << n) - 1); buf >>>= n; bit -= n; return v; };
  const tree = len => { const c = new Uint16Array(16), o = new Uint16Array(16), s = new Uint16Array(len.length); for (const l of len) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) o[i] = o[i - 1] + c[i - 1]; len.forEach((l, i) => { if (l) s[o[l]++] = i; }); return { c, s }; }, sym = t => { let code = 0, first = 0, at = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = t.c[l]; if (code - n < first) return t.s[at + code - first]; at += n; first = (first + n) << 1; code <<= 1; } throw new Error('bad word list'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (let last = 0; !last;) { last = bits(1); const type = bits(2); let L, D; if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0); for (let i = 0; i < nc; i++) cl[ORDER[i]] = bits(3); const C = tree(cl), a = []; while (a.length < nl + nd) { const s = sym(C); if (s < 16) a.push(s); else { const v = s === 16 ? a[a.length - 1] : 0; for (let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); r--;) a.push(v); } } L = tree(a.slice(0, nl)); D = tree(a.slice(nl)); } else if (type === 1) { L = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); D = tree(new Array(30).fill(5)); } else throw new Error('bad word list');
    for (;;) { const s = sym(L); if (o > out.length - 300) { const b = new Uint8Array(out.length * 2); b.set(out); out = b; } if (s < 256) out[o++] = s; else if (s === 256) break; else { const n = LB[s - 257] + bits(LX[s - 257]), d = sym(D), q = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1); for (let i = 0; i < n; i++, o++) out[o] = out[o - q]; } } }
  return out.subarray(0, o);
}
// the list as one long string, '\nword\nword\n': 0.8 MB instead of several for 79,000 small strings. common: an array
const Words = {
  all: '', common: [], n: 0,
  init() {
    if (this.n) return; const b = inflate(PACKED), to = new Uint8Array(b.length * 4), com = []; let o = 0, at = 0, w0 = 0; to[o++] = 10;   // at: where the word before starts
    for (let i = 0; i < b.length;) { const c = b[i++], big = c >= 65, keep = c - (big ? 65 : 48); w0 = o; for (let j = 0; j < keep; j++) to[o++] = to[at + j]; while (i < b.length && b[i] >= 97) to[o++] = b[i++]; if (big) com.push(w0, o); to[o++] = 10; at = w0; this.n++; }
    this.all = new TextDecoder('latin1').decode(to.subarray(0, o)); for (let i = 0; i < com.length; i += 2) this.common.push(this.all.slice(com[i], com[i + 1]));
  },
  has(w) { return this.all.includes('\n' + w + '\n'); },
  holding(s) { return this.common.filter(w => w.includes(s)); },
};
// fuse: seconds at the start and at the least, drop: how much shorter per word, hard: how soon the harder letter groups come. For the CPU: find: seconds to
// think of a word (about), know: share of the common words it knows, type: letters a second
const LEVELS = [{ name: 'Easy', fuse: 14, least: 6, drop: 0.28, hard: 0.014, find: 7.4, know: 0.17, type: 3 }, { name: 'Medium', fuse: 12, least: 5.5, drop: 0.26, hard: 0.03, find: 5.6, know: 0.4, type: 4.5 }, { name: 'Hard', fuse: 10, least: 4.5, drop: 0.24, hard: 0.06, find: 3.8, know: 0.7, type: 7 }, { name: 'Expert', fuse: 8.5, least: 4, drop: 0.24, hard: 0.09, find: 3.0, know: 0.85, type: 9 }];
const LIVES = 3, GAP = 0.55, WHY = { short: 'Three letters or more', miss: 'Needs the letters', used: 'Already used', no: 'Not in the word list' };
class Match {
  // o: { people: how many humans, players: how many in all, level, lives, seed, ai: numbers for each CPU (or one for all) }
  constructor(o) {
    Words.init(); this.level = o.level || 0; this.L = LEVELS[this.level]; this.rnd = rng(o.seed || 1); this.people = o.people || 0; this.ev = []; this.t = 0; this.lives = o.lives || LIVES; const n = Math.max(2, o.players || 4); this.pl = Array.from({ length: n }, (_, i) => ({ i, human: i < this.people, ai: o.ai ? o.ai[i] || null : null, lives: this.lives, words: 0, letters: 0, best: '', last: '', lastT: 9, seed: this.rnd() * 1e6 | 0 }));
    this.ctl = this.people ? [{ n: 1, team: 0, in: typeof newIn === 'function' ? newIn() : {} }] : []; this.used = new Set(); this.seen = []; this.turn = this.rnd() * n | 0; if (this.people === 1) this.turn = 0; this.from = this.turn; this.passes = 0; this.buf = ''; this.why = ''; this.whyT = 9; this.hot = false; this.winner = -1; this.fuse = this.left = this.L.fuse; this.draw(); this.go('ready');
  }
  get P() { return this.pl[this.turn]; }
  get human() { return this.phase === 'turn' && this.P.human; }
  get score() { return this.pl.map(p => p.words); }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; }
  // a new letter group: harder ones grow likelier as the bomb goes round
  draw() { const h = this.passes * this.L.hard, r = this.rnd(), g = r < clamp(h * 0.55 - 0.1, 0, 0.55) ? 2 : r < clamp(0.12 + h * 1.4, 0, 0.8) + this.level * 0.08 ? 1 : 0, list = GRADES[g].split(' '); do this.pair = list[this.rnd() * list.length | 0]; while (this.seen.includes(this.pair)); this.grade = g; this.seen.push(this.pair); if (this.seen.length > 30) this.seen.shift(); }
  begin() { const L = this.L; this.fuse = Math.max(L.least, L.fuse - this.passes * L.drop) * (this.hot ? 0.8 : 1); this.wasHot = this.hot; this.hot = false; this.left = this.fuse; this.buf = ''; this.why = ''; this.go('turn'); this.beat = 0; if (!this.P.human) this.plan(); this.emit('turn', { i: this.turn }); }
  after(i) { do i = (i + 1) % this.pl.length; while (!this.pl[i].lives); return i; }
  tick() {
    this.t += STEP; this.pt += STEP; this.whyT += STEP; for (const p of this.pl) p.lastT += STEP; const ph = this.phase;
    if (ph === 'ready') { if (this.pt > 1.4) this.begin(); } else if (ph === 'pass') { if (this.pt > (this.people > 1 && this.P.human ? 1.1 : GAP)) this.begin(); }
    else if (ph === 'turn') { if (!this.P.human) this.think(); if (this.phase !== 'turn') return; this.left -= STEP; this.beat -= STEP; if (this.beat <= 0) { const q = this.left / this.fuse; this.beat = q < 0.2 ? 0.16 : q < 0.45 ? 0.32 : 0.64; this.emit('tick', { q }); } if (this.left <= 0) this.boom(); }
    else if (ph === 'boom') { if (this.pt > (this.P.human ? 2.6 : 1.9)) { const alive = this.pl.filter(p => p.lives); if (alive.length === 1 || this.people && !alive.some(p => p.human)) { this.place = alive.length + 1; this.winner = alive.reduce((a, b) => b.lives > a.lives ? b : a).i;   // with no person left in, the match ends there
           this.go('end'); this.emit('win', { i: this.winner }); return; } this.from = this.turn; this.turn = this.after(this.turn); this.draw(); this.go('pass'); this.emit('pass', { from: this.from, to: this.turn, boom: true }); } }
    else if (ph === 'end' && this.pt > 2.4) this.go('over');
  }
  boom() { const P = this.P; P.lives--; this.hint = this.example(); this.go('boom'); this.emit('boom', { i: this.turn, out: !P.lives, hint: this.hint }); }
  // a common word that would have done, not too long
  example() { const l = Words.holding(this.pair).filter(w => !this.used.has(w)), s = l.filter(w => w.length > 3 && w.length < 9), q = s.length ? s : l; return q.length ? q[this.rnd() * q.length | 0] : ''; }
  // ---------- typing
  key(c) { if (this.phase !== 'turn' || this.buf.length >= MAXW) return; this.buf += c; this.why = ''; this.emit('key', { c }); }
  back() { if (this.phase !== 'turn' || !this.buf) return; this.buf = this.buf.slice(0, -1); this.emit('back'); }
  check(w) { return w.length < 3 ? 'short' : !w.includes(this.pair) ? 'miss' : this.used.has(w) ? 'used' : Words.has(w) ? '' : 'no'; }
  enter() {
    if (this.phase !== 'turn' || !this.buf) return; const w = this.buf, why = this.check(w), P = this.P; if (why) { this.why = why; this.whyT = 0; this.bad = w; this.buf = ''; this.emit('bad', { why }); return; }
    this.used.add(w); P.words++; P.letters += w.length; P.last = w; P.lastT = 0; if (w.length > P.best.length) P.best = w; this.passes++; this.hot = w.length >= LONG; const spare = this.left / this.fuse; this.from = this.turn; this.turn = this.after(this.turn); this.emit('word', { i: P.i, w, hot: this.hot, spare }); this.draw(); this.buf = ''; this.go('pass'); this.emit('pass', { from: this.from, to: this.turn });
  }
  // ---------- the CPU: it knows some of the common words (its own share of them), needs longer when few fit, and types letter by letter
  plan() { const P = this.P, A = P.ai || this.L, fit = Words.holding(this.pair).filter(w => { if (this.used.has(w) || w.length > 11) return false; let h = P.seed; for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619) >>> 0; return (h >>> 8) % 1000 < A.know * 1000; }), n = fit.length; this.idea = n ? fit[this.rnd() * n | 0] : ''; const r = this.rnd(); this.find = 0.5 + A.find * (0.35 - Math.log(1 - r * 0.985)) * 3.2 / (2 + Math.sqrt(n)); this.next = 0; }
  think() { if (!this.idea || this.fuse - this.left < this.find) return; const A = this.P.ai || this.L; this.next -= STEP; if (this.next > 0) return; if (this.buf.length < this.idea.length) { this.key(this.idea[this.buf.length]); this.next = (0.6 + this.rnd() * 0.8) / A.type; if (this.buf.length === this.idea.length) this.next += 0.12; } else this.enter(); }
}
