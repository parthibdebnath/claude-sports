// volleyball/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// ---------- a person-like bot: it sees the ball late, runs with the keys, and presses with a timing error
module.exports = V => {
const { STEP } = V;
const bot = (o, seed) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; let mv = 0; const go2 = d => (mv = Math.abs(d) > (mv ? 0.28 : 0.5) ? Math.sign(d) : 0);   // a step starts when it is worth one and stops a little early
  let next = 0, tx = -5, go = 0, id = -1, off = 0, hold = -1, served = false; return M => {
  const c = M.ctl[0], P = c.cur, I = c.in, b = M.ball; I.mx = 0;
  if (M.phase !== 'serve') { served = false; if (I.a) { I.a = false; I.ar = true; hold = -1; } }
  if (M.phase === 'serve') { if (M.sv === P) { if (hold < 0 && !served && M.pt > 0.6) { hold = 0; I.ap = I.a = true; go = 0.2 + r() * o.power; } else if (hold >= 0) { hold += STEP; if (hold > go * 0.9) { I.a = false; I.ar = true; hold = -1; served = true; } } } return; }
  if (M.phase !== 'rally') return; const mine = M.plan[0] && M.plan[0].p === P;
  if (M.rallyTouches !== id) { id = M.rallyTouches; next = o.react * (0.7 + r() * 0.6); off = (r() - 0.5) * 2 * o.miss; go = (r() - 0.5) * 2 * o.timing; }
  next -= STEP; if (next > 0) { I.mx = go2(tx - P.x); return; }
  const n = M.lastTeam === 0 ? M.touches + 1 : 1, at = n === 3 ? V.SPIKE_Y : 1.4; let t = V.tDown(b, at); if (t === Infinity) t = V.tDown(b, 0.5); tx = mine && t < Infinity ? clampx(b.x + b.vx * t - 0.2) + off : -4.5; I.mx = go2(tx - P.x);
  const lead = n === 3 ? 0.5 : 0.15; if (mine && t < lead + go && !P.pressed) { I.ap = true; P.pressed = true; } if (!mine || t > 1) P.pressed = false; } };
const clampx = x => Math.max(-10, Math.min(-0.4, x));
const KINDS = { newcomer: { react: 0.4, miss: 0.7, timing: 0.22, power: 0.3 }, regular: { react: 0.27, miss: 0.4, timing: 0.13, power: 0.5 }, expert: { react: 0.18, miss: 0.2, timing: 0.06, power: 0.65 } };
return { bot, KINDS };
};
