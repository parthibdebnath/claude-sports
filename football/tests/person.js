// football/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play with the stick and the two buttons
// Used by logic.js here (many quick matches) and by shared/tests/play.js (real keys on the real page). V: the constants of sim.js
// a person-like bot: calls plays roughly by the distance, looks every so often, throws at the open one, steers in eight directions
module.exports = V => {
const { STEP } = V;
const bot = (o, seed, who = 0) => { let s = seed, wait = 0, hold = 0, need = 0, tap = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, steer = (I, x, y) => { if (Math.hypot(x, y) < 0.3) { I.x = I.y = 0; return; } const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI / 4; I.x = Math.cos(a); I.y = Math.sin(a); }; return M => {
  const c = M.ctl[who], I = c.in, P = c.cur, b = M.ball, d = c.team ? -1 : 1, off = c.team === M.off;
  if (M.phase === 'call') { I.a = false; I.x = I.y = 0; hold = 0; tap -= STEP; if (tap > 0) I.x = 1; wait -= STEP; if (wait > 0) return; wait = 0.3; if (M.pt < 0.5) { need = off ? (M.down === 4 && M.plays() === 6 && r() < 0.7 ? 5 : (r() * 5) | 0) : (r() * 3) | 0; return; } if (c.sel !== need) { tap = 0.08; wait = 0.2; } else I.ap = true; return; }
  if (M.phase === 'set') { I.x = I.y = 0; if (off && M.pt > 1.3 && r() < STEP * 3) I.ap = true; return; }
  if (M.phase === 'kick') { if (off && M.kick.at < 0 && M.pt > 0.8 && Math.abs(M.needle() + (r() - 0.5) * o.kick) < 0.08 && r() < 0.3) I.ap = true; return; } if (M.phase !== 'live') { I.a = false; return; }
  if (hold > 0) { hold -= STEP; if (hold <= 0) { I.a = false; I.ar = true; } return; } wait -= STEP; if (wait > 0) return; wait = o.look * (0.7 + r() * 0.6);
  if (b.own === P) { let n = 9, D = null; for (const q of M.pl) if (q.team !== c.team && q.down <= 0 && !q.block) { const e = Math.hypot(q.x - P.x, q.y - P.y); if (e < n) { n = e; D = q; } }
    if (P.i === 0 && off && !M.crossed && !M.cur.run) { steer(I, -d * 0.4, D && n < 4 ? Math.sign(P.y - D.y || 1) : 0); if (M.pt < o.first) return; const q = M.open(M.T(c.team, c.tgt), false); if (q > o.read || n < 2.2 || M.pt > 4) { I.a = I.ap = true; hold = r() < o.lob ? 0.35 : 0.08; } else I.bp = true; return; }
    let y = 0; if (D && n < 4.5 && (D.x - P.x) * d > -0.5) y = Math.sign(P.y - D.y || 1) * 0.8; if (Math.abs(P.y + y * 3) > V.WY) y = 0; steer(I, d, y); if (n < 1.9 && r() < o.juke) I.bp = true; if (r() < 0.3) I.ap = true; return; }
  if (b.air) { if (b.air.to === P) { I.x = I.y = 0; if (b.air.T - b.air.t < 0.4 && r() < 0.5) I.bp = true; } else steer(I, b.air.x1 - P.x, b.air.y1 - P.y); return; }
  const O = b.own; if (O && O.team !== c.team) { const e = Math.hypot(O.x - P.x, O.y - P.y); steer(I, O.x + O.vx * e * 0.08 - P.x, O.y + O.vy * e * 0.08 - P.y); if (!M.crossed && M.pt < 2 && r() < 0.6) { steer(I, 0, M.T(M.off, 3).y - P.y); } if (e > 8 && M.crossed && r() < 0.4) I.ap = true; if (e < 2.4 && r() < o.dive) I.bp = true; } else I.x = I.y = 0; }; };
const KINDS = { newcomer: { look: 0.42, first: 1.3, read: 1.2, lob: 0.3, juke: 0.12, dive: 0.2, kick: 0.6 }, regular: { look: 0.27, first: 1, read: 1.9, lob: 0.25, juke: 0.35, dive: 0.4, kick: 0.35 }, expert: { look: 0.16, first: 0.8, read: 2.3, lob: 0.2, juke: 0.55, dive: 0.55, kick: 0.2 } };
return { bot, KINDS };
};
