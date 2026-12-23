// dodgeball/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// person-like bots: slower eyes than the CPU, one job at a time. The team-mates are CPU players of the same level as the rivals
module.exports = V => {
const { STEP } = V;
const bot = (o, seed, n = 0) => { let s = seed, ball = -1, plan = 0, wait = 0, tx = 0, ty = 0, t = 0, hold = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, seen = {}; return M => {
  const c = M.ctl[n], P = c.cur, I = c.in; I.x = I.y = 0; if (P.out) { I.a = false; return; } t -= STEP;
  for (const b of M.balls) if (b.live === 1 - P.team && (P.x - b.x) * b.vx > 0) { if (seen[b.i] !== b.id) { seen[b.i] = b.id; b.seenAt = M.t; b.plan = r() < o.skill ? (r() < o.catch && !P.ball ? 2 : 1) : 0; b.slip = (r() - 0.5) * o.slip; } const q = (P.x - b.x) / b.vx, y = b.y + b.vy * q - P.y; if (b.plan && M.t - b.seenAt > o.react && Math.abs(y) < 0.7) { if (b.plan === 1 && q < 0.27 + b.slip) { I.y = y > 0 ? -1 : 1; if (Math.abs(P.y + I.y) > V.HW) I.y *= -1; I.bp = true; I.a = false; b.plan = 0; return; } if (b.plan === 2 && q < 0.18 + b.slip) { I.ap = true; b.plan = 0; return; } } }
  if (P.st === 'wind') { I.a = P.wind < hold; const T = c.tgt; if (T) { const d = Math.hypot(T.x - P.x, T.y - P.y); I.x = (T.x - P.x) / d; I.y = (T.y - P.y) / d; } return; } I.a = false;
  if (P.ball) { if (ball !== P.held && P.held < 0.05) { wait = o.wait * (0.6 + r() * 0.8); hold = 0.4 + r() * 0.6; } wait -= STEP; if (wait <= 0) { I.a = I.ap = true; return; } if (P.x < -3 || P.x > 3) I.x = P.team ? -1 : 1; return; }
  let best = null, v = 6; for (const b of M.balls) if (!b.own && b.live < 0 && b.x * P.sd > -0.3) { const d = Math.hypot(b.x - P.x, b.y - P.y); if (d < v) { v = d; best = b; } } if (best) { tx = best.x; ty = best.y; } else if (t <= 0) { t = 0.8; tx = P.sd * (4 + r() * 2); ty = (r() - 0.5) * 5; } const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy); if (d > 0.15) { I.x = dx / d; I.y = dy / d; } }; };
const KINDS = { newcomer: { react: 0.4, skill: 0.3, catch: 0.15, slip: 0.22, wait: 1.3 }, regular: { react: 0.29, skill: 0.62, catch: 0.3, slip: 0.12, wait: 0.7 }, expert: { react: 0.22, skill: 0.9, catch: 0.45, slip: 0.06, wait: 0.4 } };
return { bot, KINDS };
};
