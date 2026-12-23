// racing/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay. V: the constants of sim.js
// brave: share of the speed a corner allows. look: seconds looked ahead. dead: radians of error before a key is pressed
const KINDS = { newcomer: { brave: 0.8, look: 0.62, dead: 0.09, slip: 0.05 }, regular: { brave: 0.9, look: 0.6, dead: 0.06, slip: 0.02 }, expert: { brave: 0.97, look: 0.55, dead: 0.04, slip: 0.005 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, next = 0, I = { x: 0, y: 0 }, off = 0, hard = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  const f = (M, h) => {
    const c = M.human, T = M.T, L = T.line, n = T.n, v = Math.max(0, c.fwd); if (h.now < next) return I; next = h.now + 0.1; if (r() < 0.06) off = ga() * 1.2; if (r() < o.slip) hard = h.now + 0.35; const j = (c.hint + Math.floor((6 + v * o.look) / T.ds)) % n, w = Math.atan2(L.ly[j] + T.ny[j] * off - c.y, L.lx[j] + T.nx[j] * off - c.x) - c.a, e = Math.atan2(Math.sin(w), Math.cos(w)); let top = 1e9; for (let k = 2; k < (4 + v * 0.55) / T.ds; k++) top = Math.min(top, L.vt[(c.hint + k) % n]); top *= o.brave; I = { x: Math.abs(e) < o.dead + Math.abs(c.steer) * 0.06 ? 0 : Math.sign(e), y: h.now < hard || v < top ? -1 : v > top * 1.12 ? 1 : 0 }; return I;
  }; f.view = true; return f; } });
