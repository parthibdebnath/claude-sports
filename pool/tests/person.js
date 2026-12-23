// pool/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// a person-like bot: picks an easy-looking shot, aims it by eye with an error, and lets go near the power it wants
module.exports = V => {
const bot = (o, seed) => { let s = seed, aim = null, target = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73; return M => {
  if (!M.human() || !M.ctl.length) return; const I = M.ctl[0].in; if (M.phase === 'place') { I.ap = true; aim = null; return; } if (M.phase !== 'aim') { I.a = false; aim = null; return; } if (M.pt < 0.2) return;
  if (!aim) { const c = M.shots(M.T, M.turn).slice(0, 4), q = c[Math.min(c.length - 1, r() < o.pick ? 0 : 1)]; aim = M.first ? { a: 0, p: 0.95 } : q ? { a: q.a + ga() * o.aim, p: Math.min(0.95, M.need(q) * (1.15 + ga() * o.pow)) } : { a: M.a + ga() * 0.02, p: 0.45 }; M.a = aim.a; I.a = I.ap = true; return; } if (M.pow >= aim.p || M.charge > 1.1) I.a = false; }; };
const KINDS = { newcomer: { aim: 0.019, pow: 0.2, pick: 0.6 }, regular: { aim: 0.0085, pow: 0.12, pick: 0.8 }, expert: { aim: 0.0035, pow: 0.07, pick: 0.95 } };
return { bot, KINDS };
};
