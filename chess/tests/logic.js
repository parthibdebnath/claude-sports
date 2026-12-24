// chess/tests/logic.js: the engine on its own in Node (no browser): move generation against known perft counts, make and unmake
// over random games, FEN, notation, the ways a game ends, the search finding mates and material, and the four CPU levels
// against each other and a random mover
// Run from chess/: node tests/logic.js [games per pairing, default 8]. Expect "logic ok". Takes about a minute
const fs = require('fs'), path = require('path'), vm = require('vm');
const N = +process.argv[2] || 8;
const engine = () => { const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';this.E = makeEngine();', c); return c.E; };
const E = engine(), E2 = engine(), fails = [];   // two players need an engine each, or one reads what the other has worked out
const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } };
const play = (p, list) => { for (const u of list) { const m = E.fromUci(p, u); if (!m) throw new Error('illegal ' + u + ' in ' + p.fen()); p.make(m); } return p; };
const at = (fen, list = []) => play(E.fromFen(fen), list);

// ---------- move generation: perft counts from the chess programming community's standard positions
const PERFT = [
  [E.START, [20, 400, 8902, 197281, 4865609]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];
let t0 = Date.now();
for (const [f, ns] of PERFT) {
  const p = E.fromFen(f);
  ns.forEach((n, i) => { const got = E.perft(p, i + 1); ok(got === n, `perft ${i + 1} of ${f}: ${got}, expected ${n}`); });
  ok(p.fen() === f, 'FEN reads and writes back the same: ' + f);
}
console.log('perft', Date.now() - t0, 'ms');

// ---------- make and unmake over random games: the position, its key and the king squares always come back
{
  let bad = 0, r = 12345; const rnd = n => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  for (let g = 0; g < 60; g++) {
    const p = E.fromFen(E.START);
    for (let ply = 0; ply < 160; ply++) {
      const legal = p.legal(); if (!legal.length || E.status(p) !== 'play') break;
      const before = p.fen(), h1 = p.h1, h2 = p.h2;
      for (const m of legal) {
        if (!p.make(m)) { bad++; continue; }
        const k1 = p.h1, k2 = p.h2; p.rehash(); if (p.h1 !== k1 || p.h2 !== k2) bad++;
        if (p.b[p.k[0]] !== E.K || p.b[p.k[1]] !== (E.K | E.BLACK)) bad++;
        p.unmake();
        if (p.fen() !== before || p.h1 !== h1 || p.h2 !== h2) bad++;
      }
      p.make(legal[rnd(legal.length)]);
    }
  }
  ok(!bad, 'make and unmake keep the position, the key and the kings over 60 random games: ' + bad + ' faults');
}

// ---------- notation
{
  const sanOf = (fen, u, list = []) => { const p = at(fen, list), m = E.fromUci(p, u); return E.san(p, m); };
  ok(sanOf(E.START, 'g1f3') === 'Nf3' && sanOf(E.START, 'e2e4') === 'e4', 'plain moves: Nf3, e4');
  ok(sanOf('4k3/8/8/8/8/8/8/1N1K1N2 w - - 0 1', 'b1d2') === 'Nbd2', 'a file to tell two knights apart: Nbd2');
  ok(sanOf('4k3/8/8/8/8/1N6/8/1N1K4 w - - 0 1', 'b1d2') === 'N1d2', 'a rank when they share the file: N1d2');
  ok(sanOf('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1') === 'O-O' && sanOf('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1') === 'O-O-O', 'castling: O-O and O-O-O');
  ok(sanOf('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7b8q') === 'b8=Q+', 'promotion with check: b8=Q+');
  ok(sanOf('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6') === 'exd6', 'en passant: exd6');
  ok(sanOf(E.START, 'd8h4', ['f2f3', 'e7e5', 'g2g4']) === 'Qh4#', 'mate: Qh4#');
  ok(E.uci(E.fromUci(E.fromFen('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1'), 'b7b8n')) === 'b7b8n', 'UCI with an under-promotion');
}

// ---------- special moves and their rules
{
  // castling is not allowed out of, through or into check, nor after the rook has gone
  const castles = f => E.fromFen(f).legal().filter(m => E.mFlags(m) & E.F_CASTLE).map(E.uci).sort().join();
  ok(castles('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1') === 'e1c1,e1g1', 'both castles when free');
  ok(castles('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1') === '', 'no castling without the rights');
  ok(castles('4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1') === 'e1c1', 'no short castle through an attacked square');
  ok(castles('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1') === '', 'no castling out of check');
  ok(castles('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'.replace('R3K2R', 'RN2K2R')) === 'e1g1', 'no long castle with a piece in the way');
  const p = at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['a1a8']); ok(!(p.castle & 8) && !(p.castle & 2), 'taking a rook on its square ends that castle for both');
  // en passant only right after the double step, and not when it would expose the king
  const ep = at(E.START, ['e2e4', 'a7a6', 'e4e5', 'd7d5']); ok(!!E.fromUci(ep, 'e5d6'), 'en passant right after the double step');
  const late2 = at(E.START, ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'a2a3', 'a6a5']); ok(!E.fromUci(late2, 'e5d6'), 'no en passant a move later');
  ok(!E.fromUci(E.fromFen('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1'), 'e5d6'), 'no en passant that leaves the king in check along the rank');
  // the four promotions are all offered
  ok(E.fromFen('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1').legal().filter(m => E.mFrom(m) === E.sqOf('b7')).length === 4, 'a pawn on the seventh has four promotions');
}

// ---------- how games end
{
  ok(E.status(at(E.START, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])) === 'mate', 'mate');
  ok(E.status(E.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')) === 'stalemate', 'stalemate');
  ok(E.status(E.fromFen('7k/8/8/8/8/8/5Q2/6K1 b - - 0 1')) === 'play', 'not stalemate when a king move is free');
  ok(E.status(E.fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')) === 'material', 'two kings cannot mate');
  ok(E.status(E.fromFen('4k3/8/8/8/8/8/8/4KN2 w - - 0 1')) === 'material', 'king and knight cannot mate');
  ok(E.status(E.fromFen('4k3/8/7B/8/8/8/8/2B1K3 w - - 0 1')) === 'material', 'bishops all on one colour cannot mate');
  ok(E.status(E.fromFen('4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1')) === 'play', 'bishops on both colours can');
  ok(E.status(E.fromFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1')) === 'play', 'a pawn can still make a queen');
  ok(E.status(E.fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 99 80')) === 'play' && E.status(at('4k3/8/8/8/8/8/8/R3K3 w - - 99 80', ['a1a2'])) === 'fifty', 'the fifty-move rule');
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  const p = at(E.START, shuffle); ok(E.status(p) === 'play', 'twice is not a draw yet');
  play(p, shuffle); ok(E.status(p) === 'repetition', 'the third time the same position stands is a draw');
}

// ---------- the search
{
  const T = (fen, o, list = []) => E.think(at(fen, list).fen(), null, o);
  let r = T('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { depth: 3 });
  ok(r.move === 'h5f7', 'finds mate in one: ' + r.move);
  r = T('6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', { depth: 3 }); ok(r.move === 'b1b8', 'finds a back-rank mate: ' + r.move);
  r = T('r5k1/5ppp/8/8/8/8/1Q3PPP/1R4K1 w - - 0 1', { depth: 4 }); ok(r.move === 'b2b8' || r.move === 'b1b8' ? r.score > 29000 : false, 'mate in two through a sacrifice on b8: ' + r.move + ' ' + r.score);
  r = T('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', { depth: 1 }); ok(r.move === 'd1d5', 'takes a hanging queen even at depth one: ' + r.move);
  r = T('4k3/8/8/8/8/2n5/8/3QK3 w - - 0 1', { depth: 3 }); ok(r.move !== 'd1d3' && r.move !== 'd1c2' && r.move !== 'd1e2', 'Medium depth does not walk the queen onto a defended square: ' + r.move);
  const t = Date.now(); r = T(E.START, { ms: 400 }); const el = Date.now() - t;
  ok(el < 700 && r.depth >= 4, `a timed search stops in time (${el} ms) and reaches depth ${r.depth}`);
  ok(['e2e4', 'd2d4', 'g1f3', 'b1c3', 'c2c4', 'e2e3', 'd2d3'].includes(r.move), 'a sensible first move: ' + r.move);
  // every level returns a legal move from a messy middlegame
  const mid = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8';
  for (const o of [{ depth: 1, noise: 150 }, { depth: 3, noise: 25 }, { ms: 300 }]) { const q = E.think(mid, null, o); ok(!!E.fromUci(E.fromFen(mid), q.move), 'a legal move with ' + JSON.stringify(o)); }
}

// ---------- the levels, CPU against CPU. Hard gets a node budget instead of a clock so the test is the same on any machine
{
  const LV = { random: { depth: 1, noise: 5000 }, Easy: { depth: 1, noise: 150 }, Medium: { depth: 3, noise: 25 }, Hard: { nodes: 60000 }, quick: { nodes: 12000 }, long: { nodes: 45000 } };   // Expert is Hard with nearly four times the thinking, shown here on a small scale (0.85 over 64 games)
  // every pair of games starts from the same six random moves, once with each colour
  function game(wo, bo, seed, we, be) {
    const p = E.fromFen(E.START); let st = 'play', r = ((seed >> 1) * 7919 + 17) >>> 0; const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
    for (let i = 0; i < 6; i++) { const l = p.legal(); p.make(l[Math.floor(rnd() * l.length)]); }
    for (let ply = 0; ply < 200; ply++) {
      st = E.status(p); if (st !== 'play') break;
      const o = Object.assign({ seed: seed * 1000 + ply + 1 }, p.side ? bo : wo);
      const q = (p.side ? be : we).think(p.fen(), p.hist1.map((h, i) => [h, p.hist2[i]]), o); p.make(E.fromUci(p, q.move));
    }
    if (st === 'mate') return p.side ? 1 : -1;
    if (st === 'play') { const m = E.material(p); return m[0] - m[1] >= 5 ? 1 : m[1] - m[0] >= 5 ? -1 : 0; }   // a long game is judged on material
    return 0;
  }
  const score = (a, b, n) => { let s = 0; for (let g = 0; g < n; g++) s += g % 2 ? -game(LV[b], LV[a], g, E2, E) : game(LV[a], LV[b], g, E, E2); return (s + n) / 2 / n; };
  t0 = Date.now();
  const s1 = score('Easy', 'random', N), s2 = score('Medium', 'Easy', N), s3 = score('Hard', 'Medium', Math.max(4, N / 2)), s4 = score('long', 'quick', Math.max(8, N));
  console.log(`level scores (1 = every game won): Easy v random ${s1.toFixed(2)}, Medium v Easy ${s2.toFixed(2)}, Hard v Medium ${s3.toFixed(2)}, four times the thinking ${s4.toFixed(2)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  ok(s1 >= 0.7, 'Easy beats a random mover');
  ok(s2 >= 0.75, 'Medium beats Easy');
  ok(s3 >= 0.65, 'Hard beats Medium');
  ok(s4 >= 0.6, 'Expert: four times the thinking scores more');
}

console.log(fails.length ? `logic FAILED (${fails.length})` : 'logic ok');
process.exit(fails.length ? 1 : 0);
