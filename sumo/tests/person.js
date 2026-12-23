// sumo/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// person-like bots: slower eyes than the CPU, shoving at a human rate, with a few habits
module.exports = V => {
const { STEP } = V;
const bot = (o, seed, n = 0) => { let s = seed, tap = 0, hold = 0, seen = '', see = 0, roll = 0, start = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return M => {
  const c = M.ctl[n], P = c.cur, I = c.in, O = M.pl[1 - P.team], dx = O.x - P.x, dy = O.y - P.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d; if (M.phase !== 'live') { I.x = I.y = 0; I.a = false; hold = 0; return; } if (M.clock < 0.02) { start = o.react * (0.8 + r() * 0.5); hold = 0; tap = 0; } if (M.clock < start) { I.x = I.y = 0; I.a = false; return; }
  if (O.st !== seen) { seen = O.st; see = 0; roll = r(); } see += STEP; tap -= STEP; if (hold > 0) { hold -= STEP; I.a = hold > 0; } else I.a = false; const lat = P.x * -ny + P.y * nx > 0 ? -1 : 1, edge = Math.hypot(P.x, P.y) > V.RING * 0.65 && P.x * nx + P.y * ny < 0; I.x = nx - ny * lat * (edge ? o.skill : 0) * 0.8; I.y = ny + nx * lat * (edge ? o.skill : 0) * 0.8;
  if (see > o.react && O.st === 'load' && O.ch > 0.3 && roll < o.skill * 0.6 && P.st === 'free' && P.cool <= 0) { I.x = -ny * lat; I.y = nx * lat; I.bp = true; I.a = false; hold = 0; roll = 2; return; }
  if (tap <= 0 && P.st === 'free' && P.cool <= 0 && hold <= 0) { if (d < V.REACH && (O.bal < V.THROW.at - 0.05 || O.st === 'stun') && r() < o.skill) { I.x = nx; I.y = ny; I.bp = true; tap = 0.4; } else if (d < V.REACH + 0.08 && P.sta > 0.14) { I.a = I.ap = true; hold = 0.075; tap = 1 / o.rate * (0.7 + r() * 0.6); } else if (d > 1.2 && r() < 0.012) { I.a = I.ap = true; hold = 0.3 + r() * 0.5; tap = 0.5; } } }; };
const KINDS = { newcomer: { react: 0.5, skill: 0.25, rate: 2.2 }, regular: { react: 0.33, skill: 0.65, rate: 3 }, expert: { react: 0.24, skill: 0.95, rate: 3.8 } };
return { bot, KINDS };
};
