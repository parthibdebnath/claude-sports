// world/src/fountain.js: the water of the plaza's fountain, in metres round the middle of its pool: x to the right, y back, z up. Every jet is a throw under gravity
// from a spout to the water it lands in, and its drops travel along that throw, so the water speeds up as it falls and never jumps. Fed only by the clock
const Fountain = (() => {
  const G = 9.8, POOL = { r: 3.7, z: 0.5 }, BOWL = { r: 1.55, z: 1.95 }, TOP = { r: 0.5, z: 3.1 };   // the three waters: how wide and how high
  // a jet: from (x0, y0, z0) to (x1, y1, z1) in t seconds, w wide, n drops on the way. at: where in its loop it starts
  const J = [], add = (kind, a, r0, z0, r1, z1, t, w, n) => J.push({ kind, a, x0: Math.cos(a) * r0, y0: Math.sin(a) * r0, z0, x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, z1, t, w, n, at: (J.length * 0.618) % 1 });
  for (let i = 0; i < 12; i++) add('rim', i * Math.PI / 6 + 0.26, 3.45, 0.62, 2.35, POOL.z, 0.98, 0.075, 4);   // from the pool's rim inwards
  for (let i = 0; i < 20; i++) add('fall', i * Math.PI / 10, 1.72, 2.02, 2.02, POOL.z, 0.56, 0.05 + 0.06 * (i * 0.618 % 1), 2 + i % 2);   // the bowl running over
  for (let i = 0; i < 9; i++) add('crown', i * Math.PI * 2 / 9, 0.12, 3.25, 1.02, BOWL.z, 0.95, 0.06, 4);   // the crown at the top
  // where a jet's water is after u (0 to 1) of its flight
  function pos(j, u, o) { o[0] = j.x0 + (j.x1 - j.x0) * u; o[1] = j.y0 + (j.y1 - j.y0) * u; o[2] = j.z0 + (j.z1 - j.z0) * u + 0.5 * G * j.t * j.t * u * (1 - u); return o; }
  const A = [0, 0, 0], B = [0, 0, 0];
  // what moves, each frame. at x, y, z on the stage. mat: the water of the jets
  function draw(S, mat, x, y, z, t) {
    for (const j of J) {
      if (j.kind !== 'fall') { const n = 7; pos(j, 0, A); for (let i = 1; i <= n; i++) { pos(j, i / n, B); S.limb(mat, x + A[0], y + A[1], z + A[2], j.w * 0.55, x + B[0], y + B[1], z + B[2], j.w * 0.5, '#e2f8ff'); A[0] = B[0]; A[1] = B[1]; A[2] = B[2]; } }
      for (let i = 0; i < j.n; i++) { const u = (t / j.t + j.at + (i + 0.3 * Math.sin((j.at + i) * 57)) / j.n + 1) % 1; pos(j, u, A); pos(j, Math.min(1, u + 0.07), B); S.limb(mat, x + A[0], y + A[1], z + A[2], j.w * 0.5, x + B[0], y + B[1], z + B[2], j.w * 0.85, '#ffffff'); }
      const u = (t * 0.8 + j.at) % 1; if (j.kind === 'rim') S.ring(x + j.x1, y + j.y1, z + j.z1 + 0.02, 0.1 + u * 0.6, 0.035, '#ffffff', 0.55 * (1 - u)); const q = (t * 1.9 + j.at * 3) % 1; S.spark(x + j.x1 + Math.sin(j.at * 91) * 0.25 * q, y + j.y1 + Math.cos(j.at * 71) * 0.25 * q, z + j.z1 + 0.05 + 1.2 * q * (1 - q), 0.13 * (1 - q) + 0.04, '#ffffff', 0.75 * (1 - q), false);
    }
    const top = 3.95 + 0.05 * Math.sin(t * 5.3) + 0.03 * Math.sin(t * 8.9); S.limb(mat, x, y, z + 3.1, 0.13, x, y, z + top, 0.07, '#ffffff');
  }
  return { jets: J, pos, draw, G, POOL, BOWL, TOP };
})();
