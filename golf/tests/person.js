// golf/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys with a delay. V: the constants of sim.js
// aim: radians off the best line, pow: how far off the power they judge, in shares of it
const KINDS = { newcomer: { aim: 0.07, pow: 0.16 }, regular: { aim: 0.03, pow: 0.09 }, expert: { aim: 0.012, pow: 0.04 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, S = null, was = '', rest = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  const f = (G, h) => { const P = G.players[0]; if (G.phase !== 'aim' || G.P !== P) { was = ''; return null; } const k = G.hole + ':' + P.str; if (k !== was) { was = k; const p = V.planNow(G.h, P.x, P.y, G.ball.tick + 240); S = { a: p.angle + ga() * o.aim, p: Math.max(0.05, Math.min(1, p.power * (1 + ga() * o.pow))) }; rest = h.now + 0.8; } if (h.now < rest) return null;
    const da = Math.atan2(Math.sin(S.a - G.ang), Math.cos(S.a - G.ang)), dp = S.p - G.pow; if (Math.abs(da) > 0.02) return { x: Math.sign(da), y: 0 }; if (Math.abs(dp) > 0.025) return { x: 0, y: -Math.sign(dp) }; rest = h.now + 1.5; return { x: 0, y: 0, ap: true }; }; f.view = true; return f; } });
