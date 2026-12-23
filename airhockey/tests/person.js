// airhockey/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay. V: the constants of sim.js
// eyes: seconds behind the table. hand: the mouse's top speed in m/s on the table. err: metres off. dare: how often it hits a moving puck
const KINDS = { newcomer: { eyes: 0.3, hand: 3, err: 0.07, dare: 0.45 }, regular: { eyes: 0.23, hand: 4.2, err: 0.045, dare: 0.65 }, expert: { eyes: 0.18, hand: 5.5, err: 0.025, dare: 0.8 } };
module.exports = V => ({ KINDS, bot: (o, seed) => { let s = seed, X = -0.8, Y = 0, seen = [], next = 0, ey = 0, go = 0, aim = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ga = () => (r() + r() + r() + r() - 2) * 1.73;
  // the real table on the screen: the mouse goes where the game's own projection says
  const f = (M, h) => {
    const p = M.p; seen.push([h.now, p.x, p.y, p.vx, p.vy]); while (seen.length > 1 && seen[1][0] <= h.now - o.eyes) seen.shift(); const [at, px, py, vx, vy] = seen[0], late = Math.max(0, h.now - at); if (h.now > next) { next = h.now + 0.3 + r() * 0.3; ey = ga() * o.err; go = r() < o.dare; aim = ga() * o.err * 3; }
    let tx = -0.78, ty = py * 0.3; const fold = V.fold, m = M.m[0], v = Math.hypot(vx, vy), x = px + vx * late * 0.8, y = fold(py + vy * late * 0.8); if (M.phase !== 'play') { tx = -0.78; ty = 0; }
    else if (vx < -0.5 && x > tx) { const t = (x - tx) / -vx; ty = Math.max(-0.2, Math.min(0.2, fold(y + vy * t) + ey)); }   // stand in its way
    else if (x < -0.05 && (v < 1.2 || go && vx > -0.5 && v < 2.5)) { let dx = 1 - x, dy = aim - y; const d = Math.hypot(dx, dy); dx /= d; dy /= d; const back = (m.x - x) * dx + (m.y - y) * dy, side = Math.abs(-(m.x - x) * dy + (m.y - y) * dx); if (back < -0.05 && side < 0.06) { tx = x + dx * 0.2; ty = y + dy * 0.2; } else { tx = x - dx * 0.17; ty = y - dy * 0.17 + ey * 0.3; } }   // get behind it, then through it
    if (o.keys) { const kx = tx - m.x, ky = ty - m.y; const a = Math.abs(kx) < 0.06 ? 0 : Math.sign(kx), b = Math.abs(ky) < 0.13 ? 0 : Math.sign(ky); return V.View.rot ? { x: b, y: -a } : { x: a, y: b }; } const dx = tx - X, dy = ty - Y, d = Math.hypot(dx, dy), q = Math.min(d, o.hand / 60 * Math.min(1, 0.25 + d * 3)); if (d > 0.004) { X += dx / d * q; Y += dy / d * q; } V.proj(X, Y); h.mouse('pointermove', V.PX, V.PY); return { x: 0, y: 0, moved: 1 };
  }; f.view = true; return f; } });
