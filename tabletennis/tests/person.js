// tabletennis/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// person-like bots: they see the ball late, run to it with an error and press with a spread in time
module.exports = V => {
const { STEP, LEAD } = V;
const bot = (o, seed, n = 0) => { let s = seed, p = null, last = null; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73; return M => {
  const c = M.ctl[n], P = c.cur, I = c.in, b = M.ball; I.x = I.y = 0; if (M.phase === 'serve' && M.server === P.team) { if (!M.toss) { if (M.pt > 0.5) { I.ap = true; p = { sv: 0.8 + ga() * o.time * 0.7, x: (r() * 2 - 1) * o.aim }; } } else { I.x = p ? p.x : 0; if (p && M.toss.t >= p.sv) I.ap = true; } return; }
  if (M.phase !== 'rally' || b.last === P.team || !b.live || b.serve === 1) { last = null; I.x = Math.abs(P.x) > 0.15 ? -Math.sign(P.x) * 0.8 : 0; return; } if (last !== M.rally) { last = M.rally; p = { t: 0, lead: LEAD + 0.02 + ga() * o.time, ex: ga() * o.pos, x: (r() < 0.5 ? -1 : 1) * o.aim * r() * 1.2, alt: r() < (b.spin < 0 ? 0.4 : 0.12), done: false }; }
  p.t += STEP; if (p.t < o.react) return; const a = M.arrive(P); if (P.hit) { I.x = clampN(p.x); return; } const d = a.x + p.ex - P.x; if (Math.abs(d) > 0.28) I.x = Math.sign(d); if (a.t <= p.lead && !p.done) { p.done = true; I[p.alt && a.z < V.HIGH ? 'bp' : 'ap'] = true; } }; }, clampN = v => Math.max(-1, Math.min(1, v));
const KINDS = { newcomer: { time: 0.125, pos: 0.18, react: 0.32, aim: 0.4 }, regular: { time: 0.075, pos: 0.1, react: 0.24, aim: 0.7 }, expert: { time: 0.045, pos: 0.06, react: 0.18, aim: 0.95 } };
return { bot, KINDS };
};
