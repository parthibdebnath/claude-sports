// curling/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// person-like bots: a sensible stone from a few ideas, then a shaky broom, a shaky hand on the weight and rough sweeping
module.exports = V => {
const bot = (o, seed) => { let s = seed, aim = null, look = 0, sw = false; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73; return M => {
  const I = M.ctl[0].in; if (!M.human()) { I.a = false; aim = null; return; } if (M.phase === 'aim') { if (M.charge < 0) { I.a = false; if (M.pt < 0.3) return; const t = M.turn; let b = null, v = -1e9; for (const q of M.list(t, o.look).slice(0, o.look)) { const z = M.try(q, t); if (z > v) { v = z; b = q; } } aim = { p: Math.max(0.05, Math.min(0.99, b.p + ga() * o.pow - (b.p < 0.6 ? 0.02 : 0))) }; M.w = b.w; M.b = b.b + ga() * o.aim; I.a = I.ap = true; look = 0; } else if (M.pow >= aim.p) I.a = false; return; }
  if (M.phase === 'run') { if (M.pt > look) { look = M.pt + o.slow; const t = M.turn, a = M.value(M.ahead(false), t), b = M.value(M.ahead(true), t); sw = b > a + 0.05 && r() < o.sweep; } I.a = sw; } else I.a = false; }; };
const KINDS = { newcomer: { aim: 0.17, pow: 0.05, look: 8, sweep: 0.4, slow: 0.8 }, regular: { aim: 0.09, pow: 0.028, look: 14, sweep: 0.75, slow: 0.5 }, expert: { aim: 0.05, pow: 0.016, look: 24, sweep: 0.95, slow: 0.35 } };
return { bot, KINDS };
};
