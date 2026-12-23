// icehockey/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// a person-like bot: it looks every so often, steers in eight directions, and picks simple plays
module.exports = V => {
const { STEP } = V;
const bot = (o, seed, who = 0) => { let s = seed, wait = 0, hold = 0, face = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return M => {
  const c = M.ctl[who], I = c.in, P = c.cur, p = M.puck, d = c.team ? -1 : 1; if (M.phase === 'face') { I.x = I.y = 0; if (M.pt < 0.05) face = M.drop + o.face * (0.7 + r() * 0.8) * (r() < o.early ? -0.5 : 1); if (M.pt >= face && face) { I.ap = true; face = 0; } return; } if (M.phase !== 'play') { I.b = false; return; }
  if (hold > 0) { hold -= STEP; if (hold <= 0 && I.b) { I.b = false; I.br = true; I.y = r() < 0.7 ? (M.gk(1 - c.team).y > 0 ? -1 : 1) : 0; wait = 0.12; return; } }
  wait -= STEP; if (wait > 0) return; wait = o.look * (0.7 + r() * 0.6); let x, y;
  if (p.own === P) { const gx = d * V.GX, D = Math.hypot(gx - P.x, P.y); let q = 9; for (const Q of M.sk) if (Q.team !== c.team && !Q.gk) q = Math.min(q, Math.hypot(Q.x - P.x, Q.y - P.y)); x = gx - d * 4 - P.x; y = P.y * -0.5; if ((P.x - gx) * d > -0.7 && Math.abs(P.y) < 2.2) { x = P.x * d > V.GX + 1.2 ? 0 : d; y = P.y > 0 ? 1 : -1; } if (D < o.range && !I.b && (gx - P.x) * d > 1) { I.b = I.bp = true; hold = 0.1 + r() * o.wind; } else if (q < 2 && !I.b && r() < o.pass) { I.ap = true; } }
  else if (p.own && p.own.team === c.team || p.to === P) { x = p.x - P.x; y = p.y - P.y; }
  else { x = p.x + p.vx * 0.3 - P.x; y = p.y + p.vy * 0.3 - P.y; const D = Math.hypot(x, y); if (D > 7 && r() < 0.4) I.ap = true; if (p.own && D < 2.2 && r() < o.check) I.bp = true; }
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI / 4; if (Math.hypot(x, y) < 0.3) I.x = I.y = 0; else { I.x = Math.cos(a); I.y = Math.sin(a); } }; };
const KINDS = { newcomer: { look: 0.42, range: 8, wind: 0.8, pass: 0.15, check: 0.15, face: 0.5, early: 0.2 }, regular: { look: 0.26, range: 9, wind: 0.5, pass: 0.4, check: 0.35, face: 0.34, early: 0.1 }, expert: { look: 0.15, range: 9, wind: 0.35, pass: 0.6, check: 0.5, face: 0.24, early: 0.03 } };
return { bot, KINDS };
};
