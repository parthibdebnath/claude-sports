// world/src/fountain.js: the water of the plaza's fountain, in the metres of its picture (Scene's FOUNT): x to the right, y down the screen, 0, 0 the
// middle of the pool. Every jet is a throw under gravity from a spout to the water it lands in, and its drops travel along that throw, so the water
// speeds up as it falls and never jumps. Fed only by the clock: the same second looks the same, and nothing is remembered between frames
const Fountain = (() => {
  // a jet: from (x0, y0) to (x1, y1), rising h above the straight line between them, t seconds in the air, w wide, n drops on the way. at: where in its loop it starts
  const J = [], add = (kind, a, x0, y0, x1, y1, h, t, w, n) => J.push({ kind, a, x0, y0, x1, y1, h, t, w, n, at: (J.length * 0.618) % 1 });
  // from the pool's rim inwards, not where the bowl would hide it. Then the bowl running over, all round its front. Then the crown at the top
  for (const d of [-26, 206, 6, 174, 34, 146, 62, 118, 90]) { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); add('rim', a, 3.3 * c, 0.16 + 2.08 * s, 2.45 * c, 0.2 + 1.5 * s, 1.15, 0.98, 0.075, 4); }
  for (let i = 0; i < 17; i++) { const a = (-14 + i * 13 + Math.sin(i * 5.3) * 4) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), y0 = -1.95 + 0.7 * s, y1 = 0.22 + 1.02 * s; add('fall', a, 1.72 * c, y0, 1.98 * c, y1, (y1 - y0) / 4, 0.66 + 0.04 * Math.sin(i * 2.4), 0.05 + 0.07 * (i * 0.618 % 1), 2 + i % 2); }
  for (let i = 0; i < 9; i++) { const a = (i + 0.25) * Math.PI * 2 / 9, c = Math.cos(a), s = Math.sin(a); add('crown', a, 0.16 * c, -3.12 + 0.05 * s, 1.12 * c, -1.94 + 0.38 * s, 1.12, 0.92, 0.08, 4); }
  const FALL = J.filter(j => j.kind === 'fall'), KINDS = ['rim', 'fall', 'crown']; J.sort((p, q) => p.y1 - q.y1);
  // where a jet's water is after u (0 to 1) of its flight
  function pos(j, u, t, o) { o[0] = j.x0 + (j.x1 - j.x0) * u; o[1] = j.y0 + (j.y1 - j.y0) * u - 4 * u * (1 - u) * j.h; return o; }
  const A = [0, 0], B = [0, 0], SEG = 9, TOP = -4.08, PALE = 'rgba(214,244,255,', DEEP = 'rgba(38,132,178,';
  // the clear water that is always in the same place: painted once, into the fountain's own picture
  function body(g) {
    g.lineCap = g.lineJoin = 'round'; g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; for (const j of FALL) { g.beginPath(); g.ellipse(j.x1, j.y1 + 0.03, 0.22, 0.1, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
    // the overflow is one thin sheet, brighter where it leaves the rim and torn at the foot
    const F = FALL, n = F.length, h = g.createLinearGradient(0, -1.4, 0, 1.1); h.addColorStop(0, PALE + '.62)'); h.addColorStop(0.45, PALE + '.32)'); h.addColorStop(1, PALE + '.12)'); g.fillStyle = h; g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(F[i].x0, F[i].y0) : g.moveTo(F[i].x0, F[i].y0);
    for (let i = n - 1; i >= 0; i--) { const j = F[i], q = F[i - 1] || j; g.lineTo(j.x1, j.y1 - 0.1 - 0.16 * (1 + Math.sin(i * 2.7))); g.lineTo((j.x1 + q.x1) / 2, (j.y1 + q.y1) / 2 - 0.02); } g.fill();
    for (const [col, al, wide] of [[DEEP, 0.34, 0.075], [PALE, 0.62, 0]]) for (const j of J) { const fall = j.kind === 'fall'; if (fall && wide) continue; g.strokeStyle = col + (fall ? 0.3 : al) + ')'; g.lineWidth = (fall ? 0.1 : j.w) + wide; g.beginPath(); for (let i = 0; i <= SEG; i++) { pos(j, i / SEG, 0, A); i ? g.lineTo(A[0], A[1]) : g.moveTo(A[0], A[1]); } g.stroke(); }
    for (const [c, w] of [[DEEP + '.3)', 0.2], [PALE + '.85)', 0.13]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-w * 0.8, -3.08); g.quadraticCurveTo(-w * 0.55, -3.6, -w * 1.25, TOP); g.quadraticCurveTo(0, TOP - w * 1.5, w * 1.25, TOP); g.quadraticCurveTo(w * 0.55, -3.6, w * 0.8, -3.08); g.fill(); }
  }
  // a streak from A to B, w wide, as four corners of the path that is being made
  function streak(g, w) { const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, x = -dy / l * w / 2, y = dx / l * w / 2; g.moveTo(A[0] + x, A[1] + y); g.lineTo(B[0] + x * 0.4, B[1] + y * 0.4); g.lineTo(B[0] - x * 0.4, B[1] - y * 0.4); g.lineTo(A[0] - x, A[1] - y); }
  // what moves, every frame: g is scaled to metres with 0, 0 in the middle of the pool. night: 0 day, 1 sunset, 2 night. Few paths and small ones: without a
  // graphics card the first version, with a stroke for every ring and jet, cost more than the rest of the island
  function draw(g, t, night) {
    g.fillStyle = g.strokeStyle = ['#ffffff', '#fff1dc', '#d8ecff'][night];
    // rings where the jets come down, in two strengths: young and old
    for (let old = 0; old < 2; old++) { g.globalAlpha = old ? 0.22 : 0.5; g.lineWidth = old ? 0.03 : 0.045; g.beginPath(); for (const j of J) { if (j.kind !== 'rim') continue; const u = (t * 0.8 + j.at) % 1; if (u > 0.5 !== !!old) continue; const r = 0.1 + u * 0.55; g.moveTo(j.x1 + r, j.y1 + 0.03); g.ellipse(j.x1, j.y1 + 0.03, r, r * 0.55, 0, 0, TAU); } g.stroke(); }
    // the drops show which way the water goes: a streak each, longer the faster it falls
    g.globalAlpha = 0.92; g.beginPath(); for (const j of J) for (let i = 0; i < j.n; i++) { const u = (t / j.t + j.at + (i + 0.3 * Math.sin((j.at + i) * 57)) / j.n + 1) % 1; pos(j, u, t, A); pos(j, Math.min(1, u + 0.04 + 0.07 * ((j.at * 7 + i * 0.4) % 1)), t, B); streak(g, i & 1 ? 0.085 : 0.055); }
    // the head of the column rises and falls with the pump. Each splash throws a drop up out of its ring
    const top = TOP - 0.05 - 0.05 * Math.sin(t * 5.3) - 0.03 * Math.sin(t * 8.9); g.moveTo(-0.05, -3.1); g.lineTo(-0.07, top); g.lineTo(0, top - 0.13); g.lineTo(0.07, top); g.lineTo(0.05, -3.1);
    for (const j of J) { const c = j.kind === 'crown', u = (t * 1.9 + j.at * 3) % 1, x = j.x1 + Math.sin(j.at * 91) * (c ? 0.14 : 0.3) * u, y = j.y1 - 4 * u * (1 - u) * (c ? 0.12 : 0.28), r = 0.045 * (1 - u * 0.5); g.moveTo(x - r, y); g.lineTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); }
    g.fill(); g.globalAlpha = 1;
  }
  return { jets: J, pos, body, draw };
})();
