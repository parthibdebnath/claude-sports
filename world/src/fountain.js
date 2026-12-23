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
  // the breeze pushes the high water a little, the pump breathes
  const breeze = t => Math.sin(t * 0.43) * 0.09 + Math.sin(t * 1.1) * 0.03, pump = t => 1 + Math.sin(t * 1.3) * 0.035 + Math.sin(t * 2.17) * 0.02;
  // where a jet's water is after u (0 to 1) of its flight
  function pos(j, u, t, o) { const q = 4 * u * (1 - u), k = j.kind === 'fall' ? 1 : pump(t); o[0] = j.x0 + (j.x1 - j.x0) * u + q * breeze(t) * (j.kind === 'fall' ? 0.25 : 1); o[1] = j.y0 + (j.y1 - j.y0) * u - q * j.h * k; return o; }
  const A = [0, 0], SEG = 7;
  // g is scaled to metres with 0, 0 in the middle of the pool. night: 0 day, 1 sunset, 2 night
  function draw(g, t, night) {
    const lit = ['#ffffff', '#fff1dc', '#d8ecff'][night], body = ['rgba(214,244,255,', 'rgba(255,226,206,', 'rgba(150,196,255,'][night], deep = ['rgba(38,132,178,', 'rgba(120,86,150,', 'rgba(24,60,140,'][night]; g.lineCap = g.lineJoin = 'round';
    // the pool: slow light on the water, and rings where the jets come down
    g.save(); g.beginPath(); g.ellipse(0, 0.16, 3.68, 2.34, 0, 0, TAU); g.clip(); g.strokeStyle = lit; g.lineWidth = 0.05;
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + Math.sin(t * 0.3 + i) * 0.12, r = 2.2 + (i * 0.618 % 1) * 1.2, x = Math.cos(a) * r, y = 0.2 + Math.sin(a) * r * 0.62, w = 0.24 + 0.12 * Math.sin(t * 0.9 + i * 1.7); if (y < 0.3 && Math.abs(x) < 1.7) continue; g.globalAlpha = 0.28 + 0.2 * Math.sin(t * 1.3 + i * 2.1); g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + 0.07 * Math.sin(t * 1.1 + i), x + w, y); g.stroke(); }
    for (const j of J) if (j.kind !== 'crown') for (let i = 0; i < 2; i++) { const u = (t * 0.62 + j.at + i * 0.5) % 1, r = 0.1 + u * 0.62; g.globalAlpha = (1 - u) * (1 - u) * 0.75 * Math.min(1, u * 8); g.lineWidth = 0.05 * (1 - u) + 0.015; g.beginPath(); g.ellipse(j.x1, j.y1 + 0.03, r, r * 0.55, 0, 0, TAU); g.stroke(); }
    // foam under the overflow
    g.globalAlpha = 0.5; g.fillStyle = lit; for (const j of J) if (j.kind === 'fall') { const w = 0.2 + 0.05 * Math.sin(t * 5 + j.at * 40); g.beginPath(); g.ellipse(j.x1, j.y1 + 0.03, w, w * 0.45, 0, 0, TAU); g.fill(); } g.restore();
    // the bowl's own rings
    g.strokeStyle = lit; for (let i = 0; i < 3; i++) { const u = (t * 0.7 + i / 3) % 1; g.globalAlpha = (1 - u) * 0.6; g.lineWidth = 0.035; g.beginPath(); g.ellipse(0, -1.95, 0.45 + u * 0.95, 0.16 + u * 0.34, 0, 0, TAU); g.stroke(); }
    // the overflow is one thin sheet, brighter where it leaves the rim and torn at the foot
    { const F = FALL, n = F.length, h = g.createLinearGradient(0, -1.4, 0, 1.1); h.addColorStop(0, body + '.62)'); h.addColorStop(0.45, body + '.3)'); h.addColorStop(1, body + '.1)'); g.globalAlpha = 1; g.fillStyle = h; g.beginPath(); for (let i = 0; i < n; i++) { const x = F[i].x0, y = F[i].y0; i ? g.lineTo(x, y) : g.moveTo(x, y); } for (let i = n - 1; i >= 0; i--) { const j = F[i]; g.lineTo(j.x1 + Math.sin(t * 3 + i * 2) * 0.03, j.y1 - 0.1 - 0.16 * (1 + Math.sin(t * 4.1 + i * 2.7))); g.lineTo((j.x1 + (F[i - 1] || j).x1) / 2, (j.y1 + (F[i - 1] || j).y1) / 2 - 0.02); } g.fill(); }
    // the running water: a darker edge, a clear body, then the drops that show which way it goes
    for (const [col, al, wide] of [[deep, 0.34, 0.075], [body, 0.62, 0]]) for (const kind of KINDS) { if (kind === 'fall' && wide) continue; g.globalAlpha = 1; g.strokeStyle = col + (kind === 'fall' ? 0.3 : al) + ')'; g.beginPath(); let w = 0; for (const j of J) if (j.kind === kind) { w = Math.max(w, kind === 'fall' ? 0.1 : j.w); pos(j, 0, t, A); g.moveTo(A[0], A[1]); for (let i = 1; i <= SEG; i++) { pos(j, i / SEG, t, A); g.lineTo(A[0], A[1]); } } g.lineWidth = w + wide; g.stroke(); }
    // a drop is a streak, longer the faster it goes
    g.strokeStyle = lit; for (let wide = 0; wide < 2; wide++) { g.lineWidth = wide ? 0.08 : 0.045; g.globalAlpha = wide ? 0.75 : 0.95; g.beginPath(); for (const j of J) for (let i = 0; i < j.n; i++) { if ((i & 1) !== wide) continue; const u = (t / j.t + j.at + (i + 0.3 * Math.sin((j.at + i) * 57)) / j.n + 1) % 1, v = Math.min(1, u + 0.03 + 0.07 * ((j.at * 7 + i * 0.4) % 1)); pos(j, u, t, A); g.moveTo(A[0], A[1]); pos(j, v, t, A); g.lineTo(A[0], A[1]); } g.stroke(); }
    // the column in the middle: it rises, slows, and turns over into the crown
    const top = -3.1 - 0.98 * pump(t), lean = breeze(t) * 0.8; g.globalAlpha = 1; for (const [c, w] of [[deep + '.3)', 0.2], [body + '.85)', 0.13], [lit, 0.055]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-w * 0.8, -3.08); g.quadraticCurveTo(-w * 0.55, -3.6, lean - w * 1.25, top); g.quadraticCurveTo(lean, top - w * 1.5, lean + w * 1.25, top); g.quadraticCurveTo(w * 0.55, -3.6, w * 0.8, -3.08); g.fill(); }
    // spray: each splash throws a few drops up out of its ring
    g.fillStyle = lit; for (const j of J) for (let i = 0; i < 2; i++) { const u = (t * 1.9 + j.at * 3 + i * 0.5) % 1, sd = Math.sin((j.at + i) * 91) * (j.kind === 'crown' ? 0.12 : 0.26), y = j.y1 - 4 * u * (1 - u) * (j.kind === 'crown' ? 0.12 : 0.24); g.globalAlpha = 1 - u * 0.7; g.beginPath(); g.arc(j.x1 + sd * u, y, 0.035 * (1 - u * 0.4), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }
  return { jets: J, pos, draw };
})();
