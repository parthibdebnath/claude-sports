// discgolf/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys with a delay. V: the constants of sim.js
// aim: radians off the best line. let go: seconds early or late at the white mark
const KINDS = { newcomer: { aim: 0.05, late: 0.075 }, regular: { aim: 0.025, late: 0.045 }, expert: { aim: 0.01, late: 0.025 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, S = null, was = '', rest = 0, up = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  const f = (G, h) => { const P = G.players[0]; if (G.phase !== 'aim' || G.P !== P) { was = ''; up = 0; return null; } const k = G.hole + ':' + P.str; if (k !== was) { was = k; const p = V.planNow(G.h, P.x, P.y, 1); S = { a: p.angle + ga() * o.aim, p: Math.max(0.05, Math.min(1, p.power)), c: Math.round(p.curve * 4) / 4 }; rest = h.now + 0.8; up = 0; }
    if (up) { if (h.now < up) return { x: 0, y: 0, a: true }; up = 0; rest = h.now + 1; return { x: 0, y: 0 }; } if (h.now < rest) return null;
    const da = Math.atan2(Math.sin(S.a - G.ang), Math.cos(S.a - G.ang)), dp = S.p - G.pow, dc = S.c - G.curve; if (Math.abs(da) > 0.02) return { x: Math.sign(da), y: 0 }; if (Math.abs(dp) > 0.025) return { x: 0, y: -Math.sign(dp) }; if (Math.abs(dc) > 0.1) { G.bend(Math.sign(dc)); rest = h.now + 0.2; return null; }
    up = h.now + Math.max(0.17, G.pow * V.CHARGE_UP + ga() * o.late); return { x: 0, y: 0, a: true }; }; f.view = true; return f; } });
