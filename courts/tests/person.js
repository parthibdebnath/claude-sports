// courts/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay. V: the constants of sim.js
const KINDS = { newcomer: { react: 0.4, pos: 0.45, early: 0.18, miss: 0.2, aim: 0.5 }, regular: { react: 0.28, pos: 0.25, early: 0.1, miss: 0.07, aim: 0.8 }, expert: { react: 0.2, pos: 0.12, early: 0.05, miss: 0.02, aim: 1 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, ball = 0, p = null, wait = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  const f = (M, h) => {
    const P = M.players[0], b = M.ball, I = { x: 0, y: 0, ap: false }; if (M.phase === 'serve' && M.server === P) { wait += 1 / 60; if (wait > 0.9) { wait = 0; I.ap = true; } return I; } if (M.phase !== 'rally') { p = null; return I; }
    const coming = b.live && !b.dead && b.lastSide === -P.side; let gx = 0, gy = P.side * (M.S.bounce ? M.half + 0.6 : M.half * 0.55); if (coming) { if (!p || p.n !== M.opHitT) p = { n: M.opHitT, at: h.now, ex: ga() * o.pos, ey: ga() * o.pos, lead: 0.3 + ga() * o.early, skip: r() < o.miss, ax: (r() < 0.5 ? -1 : 1) * o.aim, look: -1 }; if (h.now - p.at < o.react) return I; if (h.now - p.look > 0.2) { p.look = h.now; P.cpu = 0; p.c = M.findContact(P); P.cpu = -1; }
      const c = p.c; if (c) { const left = c.t - (h.now - p.look); gx = c.x + (c.x >= P.x ? -0.45 : 0.45) + p.ex; gy = c.y + P.side * 0.15 + p.ey; if (left < p.lead && !p.done && !p.skip && Math.hypot(c.x - P.x, c.y - P.y) < 1.9) { p.done = true; I.ap = true; } if (p.done) { I.x = p.ax; return I; } } }
    const dx = gx - P.x, dy = gy - P.y; if (Math.abs(dx) > 0.3) I.x = Math.sign(dx); if (Math.abs(dy) > 0.45) I.y = -Math.sign(dy); return I;
  }; f.view = true; return f; } });
