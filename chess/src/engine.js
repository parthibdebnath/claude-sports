// engine.js: the rules of chess and the CPU's search, in one self-contained function with no DOM and no globals,
// so the same code runs on the page (rules), in a Web Worker (the CPU thinking off the main thread) and in Node (tests)
// makeEngine() returns the API. The board is 0x88: square = rank * 16 + file, rank 0 is White's back rank, a1 = 0, h8 = 119
// Pieces: type 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king, plus 8 for Black. 0 is an empty square
function makeEngine() {
  'use strict';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
  const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8, F_PROMO = 16;
  // a move is one integer: from (7 bits), to (7 bits), promotion type (3 bits), flags (5 bits), captured piece (4 bits)
  const mv = (f, t, promo, flags, cap) => f | (t << 7) | (promo << 14) | (flags << 17) | (cap << 22);
  const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlags = m => (m >> 17) & 31, mCap = m => (m >> 22) & 15;
  const KN = [33, 31, 18, 14, -33, -31, -18, -14], KG = [1, -1, 16, -16, 17, 15, -17, -15], DIAG = [17, 15, -17, -15], ORTH = [1, -1, 16, -16];
  const sqName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  const sqOf = n => (n.charCodeAt(1) - 49) * 16 + (n.charCodeAt(0) - 97);
  const LETTER = ' pnbrqk';
  // castling rights lost when a piece leaves or a rook is taken on these squares: 1 White short, 2 White long, 4 Black short, 8 Black long
  const CASTLE_MASK = new Uint8Array(128).fill(15);
  CASTLE_MASK[4] = 15 & ~3; CASTLE_MASK[7] = 15 & ~1; CASTLE_MASK[0] = 15 & ~2; CASTLE_MASK[116] = 15 & ~12; CASTLE_MASK[119] = 15 & ~4; CASTLE_MASK[112] = 15 & ~8;

  // ---------- Zobrist keys: two 32-bit halves, so a position's key is (h1, h2). Fixed seed, the same in every copy of the engine
  let seed = 0x9e3779b9;
  const r32 = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed; };
  const Z1 = new Uint32Array(16 * 128), Z2 = new Uint32Array(16 * 128);
  for (let i = 0; i < Z1.length; i++) { Z1[i] = r32(); Z2[i] = r32(); }
  const ZS1 = r32(), ZS2 = r32(), ZC1 = new Uint32Array(16), ZC2 = new Uint32Array(16), ZE1 = new Uint32Array(8), ZE2 = new Uint32Array(8);
  for (let i = 0; i < 16; i++) { ZC1[i] = r32(); ZC2[i] = r32(); }
  for (let i = 0; i < 8; i++) { ZE1[i] = r32(); ZE2[i] = r32(); }

  // ---------- a position
  class Pos {
    constructor() {
      this.b = new Int8Array(128); this.side = 0; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
      this.k = [4, 116]; this.h1 = 0; this.h2 = 0;
      // undo stack and the key history for repetitions
      this.st = []; this.hist1 = []; this.hist2 = [];
    }
    rehash() {
      let a = 0, c = 0;
      for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) { a ^= Z1[this.b[s] * 128 + s]; c ^= Z2[this.b[s] * 128 + s]; }
      if (this.side) { a ^= ZS1; c ^= ZS2; }
      a ^= ZC1[this.castle]; c ^= ZC2[this.castle];
      if (this.ep >= 0) { a ^= ZE1[this.ep & 7]; c ^= ZE2[this.ep & 7]; }
      this.h1 = a >>> 0; this.h2 = c >>> 0;
    }
    // is square s attacked by colour by (0 White, 1 Black)?
    attacked(s, by) {
      const b = this.b, c = by ? BLACK : 0;
      // pawns attack diagonally forward, so look one rank back from s
      const pd = by ? 16 : -16;
      for (const d of [pd + 1, pd - 1]) { const t = s + d; if (!(t & 0x88) && b[t] === (c | P)) return true; }
      for (const d of KN) { const t = s + d; if (!(t & 0x88) && b[t] === (c | N)) return true; }
      for (const d of KG) { const t = s + d; if (!(t & 0x88) && b[t] === (c | K)) return true; }
      for (const d of DIAG) for (let t = s + d; !(t & 0x88); t += d) { const p = b[t]; if (p) { if (p === (c | B) || p === (c | Q)) return true; break; } }
      for (const d of ORTH) for (let t = s + d; !(t & 0x88); t += d) { const p = b[t]; if (p) { if (p === (c | R) || p === (c | Q)) return true; break; } }
      return false;
    }
    inCheck(side = this.side) { return this.attacked(this.k[side], side ^ 1); }
    // pseudo-legal moves into out (an array), captures only when caps. Returns out
    gen(out, caps) {
      const b = this.b, us = this.side, them = us ^ 1, uc = us ? BLACK : 0;
      const own = p => p && (p >> 3) === us, foe = p => p && (p >> 3) === them;
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = b[s]; if (!own(p)) continue;
        const t = p & 7;
        if (t === P) {
          const fw = us ? -16 : 16, r = s >> 4, last = us ? 1 : 6, start = us ? 6 : 1;
          const one = s + fw;
          if (!(one & 0x88) && !b[one]) {
            if (r === last) { for (const pr of [Q, N, R, B]) out.push(mv(s, one, pr, F_PROMO, 0)); }
            else if (!caps) {
              out.push(mv(s, one, 0, 0, 0));
              if (r === start && !b[one + fw]) out.push(mv(s, one + fw, 0, F_DOUBLE, 0));
            }
          }
          for (const d of [fw + 1, fw - 1]) {
            const to = s + d; if (to & 0x88) continue;
            if (foe(b[to])) {
              if (r === last) for (const pr of [Q, N, R, B]) out.push(mv(s, to, pr, F_PROMO | F_CAP, b[to]));
              else out.push(mv(s, to, 0, F_CAP, b[to]));
            } else if (to === this.ep) out.push(mv(s, to, 0, F_CAP | F_EP, them ? BLACK | P : P));
          }
        } else if (t === N || t === K) {
          for (const d of t === N ? KN : KG) {
            const to = s + d; if (to & 0x88) continue;
            const q = b[to];
            if (!q) { if (!caps) out.push(mv(s, to, 0, 0, 0)); } else if (foe(q)) out.push(mv(s, to, 0, F_CAP, q));
          }
          if (t === K && !caps) {
            // castling: the rights, empty squares between, and the king not passing through or out of check
            const home = us ? 116 : 4, rights = this.castle >> (us * 2);
            if (s === home && (rights & 3)) {
              if ((rights & 1) && !b[home + 1] && !b[home + 2] && b[home + 3] === (uc | R) && !this.attacked(home, them) && !this.attacked(home + 1, them) && !this.attacked(home + 2, them))
                out.push(mv(home, home + 2, 0, F_CASTLE, 0));
              if ((rights & 2) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (uc | R) && !this.attacked(home, them) && !this.attacked(home - 1, them) && !this.attacked(home - 2, them))
                out.push(mv(home, home - 2, 0, F_CASTLE, 0));
            }
          }
        } else {
          const dirs = t === B ? DIAG : t === R ? ORTH : KG;
          for (const d of dirs) for (let to = s + d; !(to & 0x88); to += d) {
            const q = b[to];
            if (!q) { if (!caps) out.push(mv(s, to, 0, 0, 0)); continue; }
            if (foe(q)) out.push(mv(s, to, 0, F_CAP, q));
            break;
          }
        }
      }
      return out;
    }
    // plays m. Returns false (and takes it back) when it leaves the mover's king in check
    make(m) {
      const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlags(m), us = this.side, p = b[f];
      this.st.push(this.castle, this.ep, this.half, this.h1, this.h2, m);
      this.hist1.push(this.h1); this.hist2.push(this.h2);
      let h1 = this.h1, h2 = this.h2;
      const zx = (pc, s) => { h1 ^= Z1[pc * 128 + s]; h2 ^= Z2[pc * 128 + s]; };
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
      h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
      if (fl & F_EP) { const cs = t + (us ? 16 : -16); zx(b[cs], cs); b[cs] = 0; }
      else if (b[t]) zx(b[t], t);
      zx(p, f); b[f] = 0;
      const np = fl & F_PROMO ? (p & BLACK) | mPromo(m) : p;
      b[t] = np; zx(np, t);
      if ((p & 7) === K) this.k[us] = t;
      if (fl & F_CASTLE) {
        const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, rk = b[rf];
        zx(rk, rf); b[rf] = 0; b[rt] = rk; zx(rk, rt);
      }
      this.castle &= CASTLE_MASK[f] & CASTLE_MASK[t];
      this.ep = fl & F_DOUBLE ? (f + t) >> 1 : -1;
      this.half = (p & 7) === P || (fl & F_CAP) ? 0 : this.half + 1;
      if (us) this.full++;
      this.side ^= 1; h1 ^= ZS1; h2 ^= ZS2;
      h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
      this.h1 = h1 >>> 0; this.h2 = h2 >>> 0;
      if (this.attacked(this.k[us], us ^ 1)) { this.unmake(); return false; }
      return true;
    }
    unmake() {
      const st = this.st, m = st.pop(), b = this.b;
      this.h2 = st.pop(); this.h1 = st.pop(); this.half = st.pop(); this.ep = st.pop(); this.castle = st.pop();
      this.hist1.pop(); this.hist2.pop();
      this.side ^= 1; const us = this.side;
      if (us) this.full--;
      const f = mFrom(m), t = mTo(m), fl = mFlags(m);
      let p = b[t]; if (fl & F_PROMO) p = (p & BLACK) | P;
      b[f] = p; b[t] = 0;
      if ((p & 7) === K) this.k[us] = f;
      if (fl & F_EP) b[t + (us ? 16 : -16)] = mCap(m);
      else if (fl & F_CAP) b[t] = mCap(m);
      if (fl & F_CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1; b[rf] = b[rt]; b[rt] = 0; }
    }
    // a pass, for null-move pruning in the search
    makeNull() {
      this.st.push(this.castle, this.ep, this.half, this.h1, this.h2, -1); this.hist1.push(this.h1); this.hist2.push(this.h2);
      let h1 = this.h1 ^ ZS1, h2 = this.h2 ^ ZS2;
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
      this.ep = -1; this.half++; this.side ^= 1; this.h1 = h1 >>> 0; this.h2 = h2 >>> 0;
    }
    unmakeNull() {
      const st = this.st; st.pop(); this.h2 = st.pop(); this.h1 = st.pop(); this.half = st.pop(); this.ep = st.pop(); this.castle = st.pop();
      this.hist1.pop(); this.hist2.pop(); this.side ^= 1;
    }
    legal() { const out = [], res = []; this.gen(out, false); for (const m of out) if (this.make(m)) { this.unmake(); res.push(m); } return res; }
    // how often this position has stood before with the same side to move, counting back to the last pawn move or capture
    reps() {
      let n = 0; const H1 = this.hist1, H2 = this.hist2, L = H1.length;
      for (let i = L - 2, k = 0; i >= 0 && k + 2 <= this.half; i -= 2, k += 2) if (H1[i] === this.h1 && H2[i] === this.h2) n++;
      return n;
    }
    // no side can mate: kings alone, a king and one minor piece, or bishops all on squares of one colour
    insufficient() {
      let minors = 0, bishopsColour = -1, mixed = false;
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) continue; const t = this.b[s] & 7;
        if (!t || t === K) continue;
        if (t === P || t === R || t === Q) return false;
        minors++;
        if (t === B) { const c = ((s >> 4) + (s & 7)) & 1; if (bishopsColour < 0) bishopsColour = c; else if (c !== bishopsColour) mixed = true; }
        else mixed = true;
      }
      if (minors <= 1) return true;
      return !mixed;
    }
    fen() {
      let s = '';
      for (let r = 7; r >= 0; r--) {
        let e = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.b[r * 16 + f];
          if (!p) { e++; continue; }
          if (e) { s += e; e = 0; }
          const l = LETTER[p & 7]; s += p & BLACK ? l : l.toUpperCase();
        }
        if (e) s += e; if (r) s += '/';
      }
      const c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
      return `${s} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
    }
  }
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  function fromFen(fen) {
    const p = new Pos(), [bd, side, cas, ep, half, full] = fen.trim().split(/\s+/);
    let r = 7, f = 0;
    for (const ch of bd) {
      if (ch === '/') { r--; f = 0; continue; }
      if (ch >= '1' && ch <= '8') { f += +ch; continue; }
      const t = LETTER.indexOf(ch.toLowerCase()), pc = t | (ch === ch.toLowerCase() ? BLACK : 0);
      p.b[r * 16 + f] = pc; if (t === K) p.k[pc & BLACK ? 1 : 0] = r * 16 + f; f++;
    }
    p.side = side === 'b' ? 1 : 0;
    p.castle = (cas || '-').split('').reduce((a, c) => a | ({ K: 1, Q: 2, k: 4, q: 8 }[c] || 0), 0);
    p.ep = ep && ep !== '-' ? sqOf(ep) : -1;
    p.half = +half || 0; p.full = +full || 1;
    p.rehash();
    return p;
  }
  function perft(p, d) {
    if (!d) return 1;
    const ms = p.gen([], false); let n = 0;
    for (const m of ms) if (p.make(m)) { n += d === 1 ? 1 : perft(p, d - 1); p.unmake(); }
    return n;
  }

  // ---------- notation
  const uci = m => sqName(mFrom(m)) + sqName(mTo(m)) + (mFlags(m) & F_PROMO ? LETTER[mPromo(m)] : '');
  function fromUci(p, s) { for (const m of p.legal()) if (uci(m) === s) return m; return 0; }
  // standard algebraic notation, with + for check and # for mate. legal: p's legal moves (passed in to save work)
  function san(p, m, legal = p.legal()) {
    const f = mFrom(m), t = mTo(m), fl = mFlags(m), pc = p.b[f] & 7;
    let s;
    if (fl & F_CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else {
      const cap = fl & F_CAP;
      if (pc === P) s = (cap ? 'abcdefgh'[f & 7] + 'x' : '') + sqName(t) + (fl & F_PROMO ? '=' + LETTER[mPromo(m)].toUpperCase() : '');
      else {
        // name the file, rank or both when another piece of the same kind could go to the same square
        let sameFile = false, sameRank = false, other = false;
        for (const o of legal) {
          if (o === m || mTo(o) !== t || mFrom(o) === f || (p.b[mFrom(o)] & 7) !== pc) continue;
          other = true; if ((mFrom(o) & 7) === (f & 7)) sameFile = true; if ((mFrom(o) >> 4) === (f >> 4)) sameRank = true;
        }
        const dis = !other ? '' : !sameFile ? 'abcdefgh'[f & 7] : !sameRank ? String((f >> 4) + 1) : sqName(f);
        s = LETTER[pc].toUpperCase() + dis + (cap ? 'x' : '') + sqName(t);
      }
    }
    p.make(m);
    if (p.inCheck()) s += p.legal().length ? '+' : '#';
    p.unmake();
    return s;
  }
  // where a game stands: 'play', or the way it ended. Draws by repetition and the fifty-move rule are automatic here
  function status(p) {
    const legal = p.legal();
    if (!legal.length) return p.inCheck() ? 'mate' : 'stalemate';
    if (p.half >= 100) return 'fifty';
    if (p.reps() >= 2) return 'repetition';
    if (p.insufficient()) return 'material';
    return 'play';
  }

  // ---------- evaluation: material and piece-square values, centipawns from the side to move. Tables are from White's side, a8 first
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  const PST_TXT = {
    1: `0 0 0 0 0 0 0 0|50 50 50 50 50 50 50 50|10 10 20 30 30 20 10 10|5 5 10 25 25 10 5 5|0 0 0 20 20 0 0 0|5 -5 -10 0 0 -10 -5 5|5 10 10 -20 -20 10 10 5|0 0 0 0 0 0 0 0`,
    2: `-50 -40 -30 -30 -30 -30 -40 -50|-40 -20 0 0 0 0 -20 -40|-30 0 10 15 15 10 0 -30|-30 5 15 20 20 15 5 -30|-30 0 15 20 20 15 0 -30|-30 5 10 15 15 10 5 -30|-40 -20 0 5 5 0 -20 -40|-50 -40 -30 -30 -30 -30 -40 -50`,
    3: `-20 -10 -10 -10 -10 -10 -10 -20|-10 0 0 0 0 0 0 -10|-10 0 5 10 10 5 0 -10|-10 5 5 10 10 5 5 -10|-10 0 10 10 10 10 0 -10|-10 10 10 10 10 10 10 -10|-10 5 0 0 0 0 5 -10|-20 -10 -10 -10 -10 -10 -10 -20`,
    4: `0 0 0 0 0 0 0 0|5 10 10 10 10 10 10 5|-5 0 0 0 0 0 0 -5|-5 0 0 0 0 0 0 -5|-5 0 0 0 0 0 0 -5|-5 0 0 0 0 0 0 -5|-5 0 0 0 0 0 0 -5|0 0 0 5 5 0 0 0`,
    5: `-20 -10 -10 -5 -5 -10 -10 -20|-10 0 0 0 0 0 0 -10|-10 0 5 5 5 5 0 -10|-5 0 5 5 5 5 0 -5|0 0 5 5 5 5 0 -5|-10 5 5 5 5 5 0 -10|-10 0 5 0 0 0 0 -10|-20 -10 -10 -5 -5 -10 -10 -20`,
    6: `-30 -40 -40 -50 -50 -40 -40 -30|-30 -40 -40 -50 -50 -40 -40 -30|-30 -40 -40 -50 -50 -40 -40 -30|-30 -40 -40 -50 -50 -40 -40 -30|-20 -30 -30 -40 -40 -30 -30 -20|-10 -20 -20 -20 -20 -20 -20 -10|20 20 0 0 0 0 20 20|20 30 10 0 0 10 30 20`,
    7: `-50 -40 -30 -20 -20 -30 -40 -50|-30 -20 -10 0 0 -10 -20 -30|-30 -10 20 30 30 20 -10 -30|-30 -10 30 40 40 30 -10 -30|-30 -10 30 40 40 30 -10 -30|-30 -10 20 30 30 20 -10 -30|-30 -30 0 0 0 0 -30 -30|-50 -30 -30 -30 -30 -30 -30 -50`,
  };
  // PST[t][colour][square]: the value for a piece of type t (7 is the king in the endgame) of that colour on that 0x88 square
  const PST = [];
  for (let t = 1; t <= 7; t++) {
    const rows = PST_TXT[t].split('|').map(r => r.trim().split(/\s+/).map(Number)), w = new Int16Array(128), bl = new Int16Array(128);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { w[r * 16 + f] = rows[7 - r][f]; bl[r * 16 + f] = rows[r][f]; }
    PST[t] = [w, bl];
  }
  const PHASE = [0, 0, 1, 1, 2, 4, 0];   // 24 at the start, 0 with only kings and pawns
  function evaluate(p) {
    const b = p.b; let mg = 0, eg = 0, phase = 0, bish0 = 0, bish1 = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const pc = b[s]; if (!pc) continue;
      const t = pc & 7, c = pc >> 3, sg = c ? -1 : 1;
      phase += PHASE[t];
      if (t === K) { mg += sg * PST[6][c][s]; eg += sg * PST[7][c][s]; continue; }
      const v = VAL[t] + PST[t][c][s]; mg += sg * v; eg += sg * v;
      if (t === B) { if (c) bish1++; else bish0++; }
      // passed pawns grow in the endgame: no enemy pawn ahead on this file or the next ones
      if (t === P) {
        const fw = c ? -16 : 16, enemy = c ? P : BLACK | P; let passed = true;
        for (let q = s + fw; !(q & 0x88) && passed; q += fw) for (const d of [-1, 0, 1]) { const x = q + d; if (!(x & 0x88) && b[x] === enemy) { passed = false; break; } }
        if (passed) { const adv = c ? 6 - (s >> 4) : (s >> 4) - 1; eg += sg * (10 + adv * adv * 4); mg += sg * adv * 3; }
      }
    }
    if (bish0 >= 2) { mg += 30; eg += 40; } if (bish1 >= 2) { mg -= 30; eg -= 40; }
    phase = Math.min(phase, 24);
    const sc = (mg * phase + eg * (24 - phase)) / 24;
    return (p.side ? -sc : sc) + 10;   // a small bonus for having the move
  }
  // material of each colour in pawns (for the captured pieces bar)
  function material(p) { const m = [0, 0]; for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.b[s]) m[p.b[s] >> 3] += [0, 1, 3, 3, 5, 9, 0][p.b[s] & 7]; return m; }

  // ---------- search: iterative deepening negamax with alpha-beta, a transposition table, quiescence on captures,
  // null-move pruning, late-move reductions, killer moves and a history table
  const MATE = 30000, INF = 32000, TT_N = 1 << 18, TT_MASK = TT_N - 1;
  const ttK1 = new Uint32Array(TT_N), ttK2 = new Uint32Array(TT_N), ttM = new Int32Array(TT_N), ttS = new Int16Array(TT_N), ttD = new Int8Array(TT_N), ttF = new Uint8Array(TT_N);
  const killers = new Int32Array(128 * 2), hist = new Int32Array(16 * 128);
  let nodes = 0, stopAt = 0, nodeCap = Infinity, stopped = false, now = () => Date.now();
  function ttStore(p, d, sc, fl, m, ply) {
    const i = p.h1 & TT_MASK;
    if (ttK1[i] === p.h1 && ttK2[i] === p.h2 && ttD[i] > d && ttM[i]) return;
    // mate scores are kept relative to this node
    if (sc > MATE - 200) sc += ply; else if (sc < -MATE + 200) sc -= ply;
    ttK1[i] = p.h1; ttK2[i] = p.h2; ttS[i] = sc; ttD[i] = d; ttF[i] = fl; ttM[i] = m;
  }
  const scoreMoves = (p, ms, tm, ply, sc) => {
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      if (m === tm) sc[i] = 1e7;
      else if (mFlags(m) & F_CAP) sc[i] = 1e6 + VAL[mCap(m) & 7] * 10 - VAL[p.b[mFrom(m)] & 7] / 10;
      else if (mFlags(m) & F_PROMO) sc[i] = 9e5 + mPromo(m);
      else if (m === killers[ply * 2]) sc[i] = 8e5; else if (m === killers[ply * 2 + 1]) sc[i] = 7e5;
      else sc[i] = hist[p.b[mFrom(m)] * 128 + mTo(m)];
    }
  };
  // selection sort step: brings the best remaining move to index i
  const pick = (ms, sc, i) => { let bi = i; for (let j = i + 1; j < ms.length; j++) if (sc[j] > sc[bi]) bi = j; if (bi !== i) { const t = ms[i]; ms[i] = ms[bi]; ms[bi] = t; const u = sc[i]; sc[i] = sc[bi]; sc[bi] = u; } };
  function checkTime() { if ((nodes & 1023) === 0 && (now() > stopAt || nodes > nodeCap)) stopped = true; }
  function quiesce(p, a, bt, ply) {
    nodes++; checkTime(); if (stopped) return 0;
    const stand = evaluate(p);
    if (stand >= bt) return stand;
    if (stand > a) a = stand;
    if (ply > 60) return stand;
    const ms = p.gen([], true), sc = new Array(ms.length); scoreMoves(p, ms, 0, Math.min(ply, 127), sc);
    for (let i = 0; i < ms.length; i++) {
      pick(ms, sc, i); const m = ms[i];
      // delta pruning: a capture that cannot lift the score to alpha even with a margin is skipped
      if (!(mFlags(m) & F_PROMO) && stand + VAL[mCap(m) & 7] + 200 < a) continue;
      if (!p.make(m)) continue;
      const s = -quiesce(p, -bt, -a, ply + 1); p.unmake();
      if (stopped) return 0;
      if (s >= bt) return s;
      if (s > a) a = s;
    }
    return a;
  }
  function search(p, d, a, bt, ply, nullOk) {
    if (ply && (p.half >= 100 || p.reps() >= 1 || p.insufficient())) return 0;
    const check = p.inCheck();
    if (check) d++;
    if (d <= 0) return quiesce(p, a, bt, ply);
    nodes++; checkTime(); if (stopped) return 0;
    const i = p.h1 & TT_MASK; let tm = 0;
    if (ttK1[i] === p.h1 && ttK2[i] === p.h2) {
      tm = ttM[i];
      if (ply && ttD[i] >= d) {
        let s = ttS[i]; if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
        if (ttF[i] === 0) return s; if (ttF[i] === 1 && s >= bt) return s; if (ttF[i] === 2 && s <= a) return s;
      }
    }
    // null move: if passing still fails high, this node is good enough. Not in check, not near zugzwang (pieces besides pawns)
    if (nullOk && !check && d >= 3 && ply && bt < MATE - 200) {
      let big = 0; for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.b[s] && (p.b[s] >> 3) === p.side && (p.b[s] & 7) > P && (p.b[s] & 7) < K) { big = 1; break; }
      if (big && evaluate(p) >= bt) {
        p.makeNull(); const s = -search(p, d - 3, -bt, -bt + 1, ply + 1, false); p.unmakeNull();
        if (stopped) return 0;
        if (s >= bt) return s;
      }
    }
    const ms = p.gen([], false), sc = new Array(ms.length); scoreMoves(p, ms, tm, Math.min(ply, 127), sc);
    let best = -INF, bm = 0, legal = 0; const a0 = a;
    for (let k = 0; k < ms.length; k++) {
      pick(ms, sc, k); const m = ms[k];
      if (!p.make(m)) continue;
      legal++;
      let s;
      const quiet = !(mFlags(m) & (F_CAP | F_PROMO));
      if (legal === 1) s = -search(p, d - 1, -bt, -a, ply + 1, true);
      else {
        // late quiet moves are searched shallower first, then again in full if they look good
        const red = quiet && !check && d >= 3 && legal > 3 && !p.inCheck() ? 1 + (legal > 8 ? 1 : 0) : 0;
        s = -search(p, d - 1 - red, -a - 1, -a, ply + 1, true);
        if (s > a && (red || s < bt)) s = -search(p, d - 1, -bt, -a, ply + 1, true);
      }
      p.unmake();
      if (stopped) return 0;
      if (s > best) { best = s; bm = m; }
      if (s > a) a = s;
      if (a >= bt) {
        if (quiet) { const kp = Math.min(ply, 127) * 2; if (killers[kp] !== m) { killers[kp + 1] = killers[kp]; killers[kp] = m; } hist[p.b[mFrom(m)] * 128 + mTo(m)] += d * d; }
        break;
      }
    }
    if (!legal) return check ? -MATE + ply : 0;
    ttStore(p, d, best, best >= bt ? 1 : best <= a0 ? 2 : 0, bm, ply);
    return best;
  }
  // the CPU's move. o: {depth, ms, nodes, noise (centipawns of random scatter on the root moves), seed}
  // Returns {move (uci), score, depth, nodes, pv}. With noise the root moves are scored at the last finished depth
  // with scatter added, so a weak level chooses among moves it judges close, and sometimes a worse one
  function think(fen, prev, o) {
    const p = fromFen(fen);
    // the keys of earlier positions, for repetitions: prev is a list of [h1, h2]
    if (prev) for (const [a, c] of prev) { p.hist1.push(a); p.hist2.push(c); }
    const legal = p.legal();
    if (!legal.length) return null;
    const t0 = now(); stopAt = t0 + (o.ms || 1e9); nodeCap = o.nodes || Infinity; stopped = false; nodes = 0;
    killers.fill(0); for (let i = 0; i < hist.length; i++) hist[i] >>= 2;
    let rs = o.seed >>> 0 || (Math.random() * 4294967296) >>> 0;
    const rand = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * v); };
    // root: with noise every legal move gets an exact score (a full window), so the scatter compares real values.
    // Without noise it is plain alpha-beta: a move that fails low only has an upper bound, so the best move is kept by index
    let scores = legal.map(() => 0), done = 0, bestScore = 0, bestI = 0;
    const maxD = o.depth || 64;
    for (let d = 1; d <= maxD; d++) {
      const cur = new Array(legal.length).fill(-INF);
      // the previous best first, so a depth cut short by the clock has looked at the most important line
      const order = legal.map((m, i) => i).sort((x, y) => scores[y] - scores[x]);
      let a = -INF, bi = order[0];
      for (const i of order) {
        p.make(legal[i]);
        const s = o.noise ? -search(p, d - 1, -INF, INF, 1, true) : -search(p, d - 1, -INF, -a, 1, true);
        p.unmake();
        if (stopped) break;
        cur[i] = s;
        if (s > a) { a = s; bi = i; }
      }
      if (stopped && d > 1) {
        // a better move found before the clock ran out still counts
        if (!o.noise && bi !== bestI && cur[bi] > bestScore) { bestI = bi; bestScore = cur[bi]; }
        break;
      }
      // fail-low moves sort after the best one next time
      for (let i = 0; i < legal.length; i++) scores[i] = i === bi ? a : cur[i] - 1;
      done = d; bestScore = a; bestI = bi;
      if (Math.abs(a) > MATE - 200) break;      // a forced mate was found
      if (now() - t0 > (o.ms || 1e9) * 0.55) break;   // the next depth would not finish in time
    }
    let bi = bestI;
    if (o.noise) {
      let bv = -Infinity;
      for (let i = 0; i < legal.length; i++) {
        const v = scores[i] + (Math.abs(scores[i]) < MATE - 200 ? gauss() * o.noise : 0) + rand() * 0.5;
        if (v > bv) { bv = v; bi = i; }
      }
    }
    return { move: uci(legal[bi]), score: scores[bi], best: bestScore, depth: done, nodes, ms: now() - t0 };
  }

  return {
    P, N, B, R, Q, K, BLACK, F_CAP, F_EP, F_CASTLE, F_DOUBLE, F_PROMO, START, LETTER, VAL,
    Pos, fromFen, perft, uci, fromUci, san, status, evaluate, material, think, sqName, sqOf, mFrom, mTo, mPromo, mFlags, mCap,
    setClock(f) { now = f; },
  };
}
