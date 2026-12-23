// sevens-rush/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay. V: the constants of sim.js
// range: metres from the goal it shoots at. share: how often it passes when somebody is close. look: seconds between two thoughts
const KINDS = { newcomer: { hunt: 0.5, range: 15, share: 0.3, look: 0.35, wind: 0.3 }, regular: { hunt: 0.75, range: 14, share: 0.55, look: 0.24, wind: 0.24 }, expert: { hunt: 0.9, range: 13, share: 0.7, look: 0.16, wind: 0.2 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, next = 0, I = { x: 0, y: 0 }, hold = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  const f = (m, h) => {
    const c = m.ctrls[0], P = c && c.player, b = m.ball; if (!P) return { x: 0, y: 0 }; if (hold) { if (h.now < hold) return { ...I, b: true }; hold = 0; return { x: I.x, y: I.y }; } if (h.now < next) return { ...I, ap: false, bp: false }; next = h.now + o.look * (0.7 + r() * 0.6); I = { x: 0, y: 0 };
    if (m.phase === 'set' || m.phase === 'so') { if (r() < 0.6) I.ap = true; I.x = P.team.dir; return I; } const d = P.team.dir, gx = d * V.P.HL; let near = 9; for (const q of P.team.opp.players) near = Math.min(near, Math.hypot(q.x - P.x, q.y - P.y));
    const to = (x, y) => { I.x = Math.abs(x) > 0.5 ? Math.sign(x) : 0; I.y = Math.abs(y) > 0.5 ? Math.sign(y) : 0; if (I.x && I.y) { if (Math.abs(x) > Math.abs(y) * 2.4) I.y = 0; else if (Math.abs(y) > Math.abs(x) * 2.4) I.x = 0; } };
    if (b.owner === P) { const D = Math.hypot(gx - P.x, P.y); to(gx - P.x, D < 25 ? -P.y : 0); if (D < o.range) { I.y = r() < 0.5 ? -1 : 1; I.b = true; hold = h.now + o.wind * (0.6 + r() * 0.7); } else if (near < 2.5 && r() < o.share) I.ap = true; } else if (b.owner && b.owner.team === P.team) { to(d, 0); }
    else { if (r() < o.hunt) I.a = true; to(b.x + (b.vx || 0) * 0.3 - P.x, b.y + (b.vy || 0) * 0.3 - P.y); if (b.owner && Math.hypot(b.x - P.x, b.y - P.y) < 1.5 && r() < 0.5) I.ap = true; if (!b.owner && Math.hypot(b.x - P.x, b.y - P.y) > 14 && r() < 0.4) I.swit = true; } if ((I.x || I.y) && !(b.owner === P && Math.hypot(gx - P.x, P.y) < 18)) I.s = b.owner !== P || near > 3; return I;
  }; f.view = true; return f; } });
