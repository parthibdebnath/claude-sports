// skiing/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// They look at the line through the gates every `look` seconds, decide how far to turn, and hold the key for as long as they think that takes: late by their
// reaction, a bit too long or too short (`feel`), and now and then on the wrong side of a pole (`bad`). near, err: metres from the pole they aim at
module.exports = V => {
const { STEP } = V;
const bot = (o, seed, n = 0) => { let s = seed, G = null, at = null, go = 0, off = false, t = 0, next = 0, P0 = null, plan = [], tuck = false; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return M => {
  const c = M.ctl[n], P = c.cur, I = c.in; if (G !== M.gates) { G = M.gates; at = G.map(g => g.x + g.s * (r() < o.bad ? -0.5 : Math.max(0.2, o.near + (r() + r() - 1) * o.err))); go = o.react * 0.6 + r() * 0.3; plan = []; next = t = 0; } if (M.phase !== 'live' || P.st === 'done') { I.x = 0; I.a = I.b = false; return; }
  t += STEP; if (M.clock < go) off = false; else if (!off) { off = true; I.ap = I.a = true; }
  const late = o.react * 0.45; if (t >= next) { const L = P.v * (o.ahead + late), e = Math.atan2(P.cx + V.line(M, at, P.d + L) - P.x, L) - P.a - P.w * 0.08; next = t + o.look; tuck = Math.abs(e) < o.tuck; if (Math.abs(e) > o.dead) { const hard = o.edge && Math.abs(e) > 0.55, d = Math.abs(e) / (hard ? 3.2 : 2.1) * (1 + (r() - 0.5) * o.feel); plan.push([t + late, t + late + d, Math.sign(e), hard]); next = Math.max(next, t + d + 0.05); } }
  while (plan.length && plan[0][1] <= t) plan.shift(); const k = plan[0] && plan[0][0] <= t ? plan[0] : null; I.x = k ? k[2] : 0; I.b = !!(k && k[3]); if (M.clock > go + 0.1) I.a = tuck && !plan.length || P.next >= G.length; }; };
const KINDS = { newcomer: { react: 0.4, look: 0.3, ahead: 0.36, near: 1.35, err: 0.9, bad: 0.05, dead: 0.12, feel: 0.7, tuck: 0, edge: false }, regular: { react: 0.28, look: 0.2, ahead: 0.34, near: 1.05, err: 0.5, bad: 0.02, dead: 0.09, feel: 0.45, tuck: 0.12, edge: true }, expert: { react: 0.2, look: 0.14, ahead: 0.32, near: 0.75, err: 0.28, bad: 0.006, dead: 0.06, feel: 0.25, tuck: 0.2, edge: true } };
return { bot, KINDS };
};
