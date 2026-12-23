// render.js: the arcade in 3D (shared/stage.js), the table and everything on it, and the few words over the picture
// The table's x, y become the stage's x, -y. The player stands at the end x = -HL and looks down the table. Two people sit left and right on a wide screen, near and far on a tall one

let cv, ctx, W = 0, H = 0, DPR = 1;
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and unproj() / dirToWorld()
const View = { rot: true, dirty: true, two: null, lean: 0, kick: 0, t: 0 };
const FONT = 'Rubik, system-ui, sans-serif';
const COL = ['#19d3ff', '#ff3d8b'], WARM = '#ffb347';
const FRAME = 0.075, FLOOR = -0.8;
const NUM = Array.from({ length: 11 }, (_, i) => String(i));
let S3 = null;   // meshes and materials, made once

function initView(c) { cv = c; ctx = cv.getContext('2d'); if (!Stage.open(cv)) return; build(); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Stage.resize(); View.two = null; View.dirty = true; }
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);

// ---------- where the camera stands
function camera(two) {
  View.rot = !two || H > W; const e = FRAME * 0.8, pts = [], top = two || H > W ? 62 : 74;
  for (const x of [-HL - e, HL + e]) for (const y of [-HW - e, HW + e]) for (const z of [0, 0.06]) pts.push([x, y, z]);
  if (!two) pts.push(H > W ? [HL + 0.3, 0, 0.42] : [HL + 0.3, 0, 0.8]); else if (H > W) pts.push([HL + 0.3, 0, 0.42]); else pts.push([0, HW + 0.24, 0.44]);
  const tall = H > W, pitch = two ? (tall ? 1.12 : 1.02) : tall ? 0.98 : 0.62;
  Stage.fit(pts, pitch, View.rot ? Math.PI / 2 : 0, tall ? 34 : 31, 14, two ? 8 : 6, 14, tall ? 30 : 12); View.eye = [...Stage.eye]; View.two = two; board();
}
function proj(x, y) { Stage.on(x, -y, 0.012); PX = SP.x; PY = SP.y; }
function unproj(sx, sy) { Stage.ground(sx, sy, 0.012); WX = GP.x; WY = -GP.y; }
// a direction on the screen (right, down) as a direction on the table
function dirToWorld(dx, dy) { if (View.rot) { WX = -dy; WY = dx; } else { WX = dx; WY = dy; } }

// ---------- building the place, once
function build() {
  const S = Stage, G = Geo, M = {}, m = {}, N = Art.noise(4), N2 = Art.noise(9);
  S.scene({
    box: [-2.6, -2.2, FLOOR, 3.4, 2.2, 1.7], sun: [-0.34, -0.3, 1], sunC: '#fff0dc', sunI: 2.5, soft: 2.4, sky: '#3a2a6a', hor: '#2c1a52', gnd: '#120a22', amb: 0.62, back: '#0b0618',
    boxes: [[[0.35, 0.1, 1], 0.75, 0.1, '#fff4e4', 2.6], [[-0.55, 0.1, 1], 0.75, 0.05, '#fff4e4', 1.8], [[1, 0.8, 0.45], 0.5, 0.25, COL[1], 1.2], [[0.9, -0.9, 0.4], 0.5, 0.25, COL[0], 1.2]],
    lamps: [[-1.5, 0, 0.55, 1.9, COL[0], 0.55], [1.6, 0, 0.55, 1.9, COL[1], 0.55], [2.9, 1.7, 0.9, 3, '#ff8a3a', 1.6], [2.9, -1.7, 0.9, 3, '#7a5bff', 2], [-0.2, 2.2, 0.7, 2.8, '#24e0b0', 1.3], [0.55, 0, 0.75, 1.5, '#ffe6cc', 0.75]],
    ao: 0.62, aoR: 0.16, aoH: 0.4, bloom: 0.14, vig: 0.5, sat: 1.12, con: 1.07, mirror: 0, fog: ['#0b0618', 3.5, 9],
  });
  // the playing surface: a polished white board with the print under the lacquer and a grid of air holes
  const px = 2048, py = Math.round(px * HW / HL), k = px / (2 * HL), hole = (g, f) => { for (let x = -HL + 0.04; x < HL; x += 0.0333) for (let y = -HW + 0.0367; y < HW; y += 0.0344) f((x + HL) * k, (y + HW) * k); };
  const surf = S.tex(px, py, (g, w, h) => {
    const c = (x, y) => [(x + HL) * k, (HW - y) * k], arc = (x, y, r, a = 0, b = TAU) => { g.beginPath(); g.arc(...c(x, y), r * k, a, b); }; g.fillStyle = '#f3f6fa'; g.fillRect(0, 0, w, h);
    // speed stripes in both colours, sweeping towards the middle
    for (let s = 0; s < 2; s++) { const d = s ? 1 : -1; for (let i = 0; i < 6; i++) { g.globalAlpha = 0.13 + i * 0.1; g.fillStyle = COL[s]; g.beginPath(); g.moveTo(...c(d * (0.3 + i * 0.125), HW)); g.bezierCurveTo(...c(d * (0.62 + i * 0.1), 0.2), ...c(d * (0.62 + i * 0.1), -0.2), ...c(d * (0.3 + i * 0.125), -HW)); g.lineTo(...c(d * HL, -HW)); g.lineTo(...c(d * HL, HW)); g.fill(); } g.globalAlpha = 1; }
    g.lineCap = 'butt'; const line = (col, wd) => { g.strokeStyle = col; g.lineWidth = wd * k; g.stroke(); };
    g.beginPath(); g.moveTo(...c(0, HW)); g.lineTo(...c(0, -HW)); line('#27204a', 0.012); for (const d of [-1, 1]) { g.beginPath(); g.moveTo(...c(d * 0.013, HW)); g.lineTo(...c(d * 0.013, -HW)); line(COL[d > 0 ? 1 : 0], 0.005); }
    arc(0, 0, 0.17); g.fillStyle = '#f3f6fa'; g.fill(); line('#27204a', 0.012); arc(0, 0, 0.148); line(WARM, 0.006);
    // a puck in flight, as the emblem
    g.save(); g.translate(...c(0, 0)); g.rotate(-Math.PI / 2); g.fillStyle = '#27204a'; g.beginPath(); g.arc(0, 0, 0.085 * k, 0, TAU); g.fill(); g.fillStyle = WARM; g.beginPath(); g.arc(0, -0.012 * k, 0.055 * k, 0, TAU); g.fill(); g.fillStyle = '#fff3d8'; g.beginPath(); g.arc(0, -0.012 * k, 0.036 * k, 0, TAU); g.fill(); for (let i = -1; i < 2; i++) { g.fillStyle = WARM; g.fillRect(i * 0.036 * k - 0.006 * k, 0.05 * k, 0.012 * k, (0.075 - Math.abs(i) * 0.02) * k); } g.restore();
    for (let s = 0; s < 2; s++) { const d = s ? 1 : -1, a = s ? Math.PI / 2 : -Math.PI / 2; arc(d * HL, 0, 0.27, a, a + Math.PI); g.fillStyle = '#ffffff66'; g.fill(); line('#ffffff', 0.014); arc(d * HL, 0, 0.27, a, a + Math.PI); line('#27204a', 0.004); for (const y of [-0.3, 0.3]) { arc(d * 0.5, y, 0.05); line('#ffffff', 0.009); arc(d * 0.5, y, 0.012); g.fillStyle = '#ffffff'; g.fill(); } }
    hole(g, (x, y) => { g.fillStyle = 'rgba(30,24,60,.62)'; g.beginPath(); g.arc(x, y, 0.0021 * k, 0, TAU); g.fill(); });
  }, (g, w, h) => { g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.05; for (let i = 0; i < 90; i++) { const a = Math.random() * TAU, x = Math.random() * w, y = Math.random() * h, l = 60 + Math.random() * 260; g.strokeStyle = i % 2 ? '#fff' : '#000'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 14, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }, { edge: 1 });
  m.surf = S.mat({ tex: surf, rough: 0.16, rv: 0.5, clear: 0.55, mirror: 0.85 });
  const path = G.rrect(2 * HL, 2 * HW, CR, 10), top = G.poly(path, 0); for (let i = 0; i < top.p.length / 3; i++) { top.u[i * 2] = top.p[i * 3] / (2 * HL) + 0.5; top.u[i * 2 + 1] = top.p[i * 3 + 1] / (2 * HW) + 0.5; } S.still(S.mesh(top), m.surf);
  // the rail runs round the table and opens at the two slots, where a bridge carries it on
  m.rail = S.mat({ col: '#15112c', rough: 0.32, clear: 1 }); m.body = S.mat({ col: '#1b1440', rough: 0.5, clear: 0.7 }); m.metal = S.mat({ col: '#d8dbe6', metal: 1, rough: 0.24 }); m.dark = S.mat({ col: '#07050f', rough: 0.9 }); m.white = S.mat({ col: '#f5f3ff', rough: 0.35, clear: 0.6 });
  const n = path.length / 2, half = d => d > 0 ? [[HL, GW], ...path.slice(0, n), [-HL, GW]] : [[-HL, -GW], ...path.slice(n), [HL, -GW]];
  const h = 0.042, prof = [[FRAME, -0.055], [FRAME, h - 0.02], [FRAME - 0.006, h - 0.006], [FRAME - 0.02, h], [0.012, h], [0.004, h - 0.003], [0, h - 0.01], [0, 0]], wrap = list => list.map(([a, b]) => [a, b]);
  for (const d of [1, -1]) S.still(S.mesh(G.sweep(half(d), wrap(prof), false)), m.rail);
  const bar = G.box(FRAME, 2 * GW + 0.004, 0.018, 0.004, 2); S.still(S.mesh(bar), m.rail, [[HL + FRAME / 2, 0, h - 0.009], [-HL - FRAME / 2, 0, h - 0.009]]);
  // light runs along the inside of the rail, each half in its player's colour
  m.led = [0, 1].map(s => S.mat({ col: COL[s], flat: 1, glow: 1.5, cast: 0 })); const cut = (d, s) => half(d).map(p => p.slice()).filter(p => (s ? p[0] >= 0 : p[0] <= 0)), led = [[0.001, h - 0.006], [-0.004, h - 0.009], [-0.004, h - 0.015], [0.001, h - 0.018]].map(([a, b]) => [a - 0.001, b]);
  for (let s = 0; s < 2; s++) for (const d of [1, -1]) { const p = cut(d, s), mid = [0, d * HW]; if (d > 0) s ? p.push(mid) : p.unshift(mid); else s ? p.unshift(mid) : p.push(mid); S.still(S.mesh(G.sweep(p, led, false)), m.led[s]); }
  // the slots: a dark drop with a lit lip
  S.still(S.mesh(G.box(FRAME + 0.002, 2 * GW, 0.12, 0)), m.dark, [[HL + FRAME / 2, 0, -0.062], [-HL - FRAME / 2, 0, -0.062]]); for (let s = 0; s < 2; s++) { const d = s ? 1 : -1; S.still(S.mesh(G.box(0.004, 2 * GW - 0.01, 0.005, 0)), m.led[s], [[d * (HL + 0.002), 0, h - 0.021]]); for (const y of [-GW, GW]) S.still(S.mesh(G.lathe([[0.011, 0], [0.011, h + 0.002], [0.008, h + 0.006], [0, h + 0.007]], 20)), m.metal, [[d * (HL + 0.004), y, 0]]); }
  // cabinet, corner caps, legs
  const out = G.rrect(2 * (HL + FRAME), 2 * (HW + FRAME), CR + FRAME, 10); S.still(S.mesh(G.sweep(out, [[-0.09, -0.32], [-0.02, -0.3], [0.002, -0.06], [0.006, -0.055], [0.006, -0.045], [0, -0.04]])), m.body); S.still(S.mesh(G.sweep(out, [[0.004, -0.062], [0.012, -0.056], [0.012, -0.05], [0.004, -0.044]])), m.metal);
  S.still(S.mesh(G.sweep(G.rrect(2 * (HL + FRAME) - 0.03, 2 * (HW + FRAME) - 0.03, CR + FRAME, 10), [[-0.055, -0.302], [-0.055, -0.29]])), S.mat({ col: '#ffffff', flat: 1, glow: 1.2, cast: 0 }));
  const leg = G.join([[G.box(0.16, 0.16, 0.5, 0.03), X.at(0, 0, -0.25).copy()], [G.box(0.22, 0.22, 0.05, 0.02), X.at(0, 0, -0.475).copy()]]); S.still(S.mesh(leg), m.body, [[0.75, 0.36, -0.3], [-0.75, 0.36, -0.3], [0.75, -0.36, -0.3], [-0.75, -0.36, -0.3]]);
  const screw = G.lathe([[0.0065, 0], [0.0065, 0.0015], [0.004, 0.003], [0, 0.003]], 12), L = []; for (const x of [-0.8, -0.4, 0.4, 0.8]) for (const y of [-1, 1]) L.push([x, y * (HW + FRAME * 0.55), h]); S.still(S.mesh(screw), m.metal, L);
  room(m, N, N2);
  // what moves: the puck and the two mallets
  M.puck = S.mesh(G.lathe([[0, 0.0015], [PR - 0.003, 0.0015], [PR, 0.004], [PR, 0.0115], [PR - 0.003, 0.0145], [PR * 0.76, 0.0145], [PR * 0.72, 0.012], [0, 0.012]], 48)); m.puck = S.mat({ col: '#ff9a1f', rough: 0.28, clear: 1, glow: 0.12 }); M.pucki = S.mesh(G.lathe([[PR * 0.5, 0.0123], [PR * 0.5, 0.0135], [PR * 0.36, 0.0135], [PR * 0.36, 0.0123]], 32)); m.puckw = S.mat({ col: '#fff3d8', rough: 0.3, clear: 1, glow: 0.2 });
  const R = MR; M.mallet = S.mesh(G.lathe([[R - 0.006, 0.0015], [R - 0.001, 0.003], [R, 0.008], [R, 0.017], [R - 0.002, 0.0215], [R - 0.007, 0.0235], [R * 0.8, 0.022], [R * 0.62, 0.0135], [R * 0.5, 0.0125], [R * 0.44, 0.016], [R * 0.36, 0.036], [R * 0.35, 0.044], [R * 0.4, 0.054], [R * 0.43, 0.061], [R * 0.41, 0.068], [R * 0.34, 0.0735], [R * 0.2, 0.077], [0, 0.078]], 56));
  M.felt = S.mesh(G.lathe([[R * 0.98, 0.0005], [R * 1.004, 0.004], [R * 1.004, 0.007]], 48)); m.mal = [0, 1].map(s => S.mat({ col: COL[s], rough: 0.22, clear: 1 })); m.felt = S.mat({ col: '#f4f1ff', rough: 0.9 });
  m.glowf = S.mat({ flat: 1, blend: 1, add: 1, cast: 0, kind: 4, glow: 0.3, pull: 0.01 }); M.q = Stage.QUAD(); S3 = { M, m };
}
// the arcade around the table
function room(m, N, N2) {
  const S = Stage, G = Geo;
  // carpet: dark, with neon squiggles, as arcades have
  const car = S.tex(1024, 1024, (g, w) => { const r = Art.rng(21); g.fillStyle = '#150d2c'; g.fillRect(0, 0, w, w); g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * w, q = 14 + r() * 26, t = i % 4, c = ['#8a2452', '#17627e', '#8a5a26', '#4a3098', '#1b7560'][r() * 5 | 0]; for (const ox of [0, -w, w]) for (const oy of [0, -w, w]) { if (x + ox < -60 || x + ox > w + 60 || y + oy < -60 || y + oy > w + 60) continue; g.save(); g.translate(x + ox, y + oy); g.rotate(i * 2.4); g.strokeStyle = g.fillStyle = c; g.lineWidth = 6; g.beginPath(); if (t === 0) g.arc(0, 0, q, 0, 3.6); else if (t === 1) { g.moveTo(-q * 1.5, 0); for (let k = 0; k < 4; k++) g.lineTo(-q * 1.5 + (k + 0.5) * q * 0.75, k % 2 ? q * 0.5 : -q * 0.5); } else if (t === 2) { g.moveTo(0, -q); g.lineTo(q, q * 0.8); g.lineTo(-q, q * 0.8); g.closePath(); } else { g.arc(0, 0, q * 0.35, 0, TAU); g.fill(); } g.stroke(); g.restore(); } } }, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); const r = Art.rng(3); for (let i = 0; i < 26000; i++) { const v = 70 + r() * 120 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * w, 2, 2); } });
  S.still(S.mesh(G.grid(14, 12, 14, 12)), S.mat({ tex: car, col: '#b4b4c4', rough: 0.95, bump: 0.006, tile: 9, tileY: 8, sheen: 0.4 }), [[1.5, 0, FLOOR]]);
  // a row of cabinets along the far wall and down both sides, each with its own screen
  const side = [[-0.36, 0], [0.36, 0], [0.36, 0.62], [0.2, 0.86], [0.12, 0.9], [-0.02, 1.32], [0.1, 1.46], [0.1, 1.72], [-0.36, 1.72]], cab = G.slab(side, 0.62, 0.012, -0.31), stand = X.at(0, 0, 0).rx(Math.PI / 2).copy(), body = S.mesh(G.move(cab, stand)), skins = ['#e2336f', '#1b7fd6', '#f08a24', '#6a3fd0', '#12a88a', '#d6b11c'];
  m.cab = S.mat({ col: '#ffffff', rough: 0.4, clear: 0.5 }); const scr = S.tex(1024, 256, (g, w, h) => { for (let i = 0; i < 4; i++) { g.save(); g.beginPath(); g.rect(i * 256, 0, 256, h); g.clip(); g.translate(i * 256, 0); screenArt(g, i, 256, h); g.restore(); } }); m.scr = S.mat({ tex: scr, flat: 1, glow: 0.7, cast: 0 });
  const mar = S.tex(1024, 128, (g, w, h) => { const T = ['STARLINE', 'BOP!', 'NITRO', 'MOON MAZE'], C = ['#ff3d8b', '#ffd23f', '#19d3ff', '#a06bff']; for (let i = 0; i < 4; i++) { g.fillStyle = Art.grad(g, 0, 0, 0, h, C[i], '#fff'); g.fillRect(i * 256, 0, 256, h); g.fillStyle = '#1a1030'; g.font = `italic 900 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T[i], i * 256 + 128, h / 2 + 4, 230); } }); m.mar = S.mat({ tex: mar, flat: 1, glow: 0.9, cast: 0 });
  const bodies = [], screens = [], signs = [], put = (x, y, a, i) => { bodies.push([x, y, FLOOR, 1, a, skins[i % 6]]); const at = (fx, z, rx, sx, sy) => X.at(x, y, FLOOR).rz(a).go(fx, 0, z).rz(Math.PI / 2).rx(rx).sc(sx, sy, 1).copy(); screens.push([at(0.055, 1.11, 1.26, 0.5, 0.36), null, 0, [(i % 4) / 4, 0, 0.25, 1]]); signs.push([at(0.104, 1.59, Math.PI / 2, 0.56, 0.2), null, 0, [(i * 3 % 4) / 4, 0, 0.25, 1]]); };
  for (let i = 0; i < 9; i++) put(3.35, (i - 4) * 0.74, Math.PI, i); for (let i = 0; i < 6; i++) { put(-0.9 + i * 0.74, 2.7, -Math.PI / 2, i + 2); put(-0.9 + i * 0.74, -2.7, Math.PI / 2, i + 4); }
  S.still(body, m.cab, bodies); const one = S.mesh(G.grid(1, 1)); S.still(one, m.scr, screens); S.still(one, m.mar, signs);
  // the wall behind them, and two neon signs on it
  S.still(S.mesh(G.box(0.1, 12, 4, 0)), S.mat({ col: '#1c1238', rough: 0.85 }), [[3.95, 0, FLOOR + 2]]);
  const tube = (pts, c, x, y, z, s) => S.still(S.mesh(G.tube(pts.map(([a, b]) => [0, -a * s, b * s]), 0.016, 8)), S.mat({ col: c, flat: 1, glow: 2.2, cast: 0 }), [[x, y, z]]), circ = (r, n = 40, a = 0, b = TAU) => Array.from({ length: n + 1 }, (_, i) => [Math.cos(a + (b - a) * i / n) * r, Math.sin(a + (b - a) * i / n) * r]);
  tube(circ(0.34), COL[1], 3.86, 1.5, 1.5, 1); tube(circ(0.24), WARM, 3.86, 1.5, 1.5, 1); for (const k of [-1, 0, 1]) tube([[0.45, k * 0.13], [1.1 - Math.abs(k) * 0.2, k * 0.13]], WARM, 3.86, 1.5, 1.5, 1);
  tube([[-0.5, 0.1], [-0.2, 0.45], [-0.05, 0.05], [0.25, 0.4], [0.05, -0.05], [0.5, -0.1]], COL[0], 3.86, -1.6, 1.5, 1.1);
  // the lamp that hangs over the table
  // the scoreboard stands on two arms behind the far end (or the far side for two)
  m.board = S.mat({ tex: S.tex(1024, 256, () => { }, null, { edge: 1, sharp: 1 }), flat: 1, glow: 0.35, cast: 0 }); m.frame = S.mat({ col: '#120d28', rough: 0.35, clear: 1 });
}
// four made-up attract screens for the cabinets
function screenArt(g, i, w, h) {
  const r = Art.rng(i * 7 + 3); g.fillStyle = ['#08061c', '#0c2a5a', '#12061c', '#04161a'][i]; g.fillRect(0, 0, w, h);
  if (i === 0) { for (let k = 0; k < 60; k++) { g.fillStyle = '#fff'; g.globalAlpha = r(); g.fillRect(r() * w, r() * h, 2, 2); } g.globalAlpha = 1; for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) { g.fillStyle = ['#ff5a92', '#ffd23f', '#6fe08a'][y]; g.fillRect(30 + x * 34, 40 + y * 30, 20, 14); g.fillRect(34 + x * 34, 54 + y * 30, 4, 6); g.fillRect(42 + x * 34, 54 + y * 30, 4, 6); } g.fillStyle = '#4ad9e8'; g.beginPath(); g.moveTo(128, 200); g.lineTo(148, 232); g.lineTo(108, 232); g.fill(); }
  if (i === 1) { g.fillStyle = '#7ad0ff'; g.fillRect(0, 0, w, 130); g.fillStyle = '#3aa84a'; g.fillRect(0, 130, w, h); g.fillStyle = '#44464f'; g.beginPath(); g.moveTo(118, 130); g.lineTo(138, 130); g.lineTo(250, h); g.lineTo(6, h); g.fill(); g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) g.fillRect(126 - k, 140 + k * k * 6, 4 + k * 2, 6 + k * 4); g.fillStyle = '#ff3d5a'; g.fillRect(92, 196, 72, 30); g.fillStyle = '#1a1030'; g.fillRect(104, 184, 48, 16); }
  if (i === 2) { g.strokeStyle = '#a06bff'; g.lineWidth = 6; for (let k = 0; k < 6; k++) g.strokeRect(14 + k * 20, 14 + k * 20, w - 28 - k * 40, h - 28 - k * 40); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(70, 128, 16, 0.6, 5.7); g.lineTo(70, 128); g.fill(); for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(104 + k * 22, 128, 4, 0, TAU); g.fill(); } }
  if (i === 3) { for (let k = 0; k < 40; k++) { g.fillStyle = ['#ff5a92', '#ffd23f', '#4ad9e8', '#6fe08a', '#a06bff'][r() * 5 | 0]; g.fillRect(48 + (r() * 8 | 0) * 20, h - 20 - (r() * 7 | 0) * 20, 18, 18); } g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(44, 10, 168, h - 14); }
}

// ---------- the scoreboard: a lamp panel, painted again only when something on it changes
const Board = { key: '', still: [] };
function board() {
  const S = Stage; if (!S3) return; Board.still.forEach(S.drop); const two = View.two && !(H > W), side = !two && !(H > W), G = Geo, BX = 0.62, BY = HW + 0.72, at = (z, f) => two ? X.at(0, HW + 0.2 + f, z).rx(1.15) : side ? X.at(BX, BY, z - 0.1).rz(-Math.PI / 2 + 0.42).rx(1.1) : X.at(HL + 0.26 + f, 0, z).rz(-Math.PI / 2).rx(1.15);
  Board.w = 0.94; Board.still = [S.still(Board.box = Board.box || S.mesh(G.box(1.0, 0.27, 0.04, 0.018)), S3.m.frame, [[at(0.27, 0.03).copy()]]), S.still(Board.face = Board.face || S.mesh(G.grid(0.95, 0.2375)), S3.m.board, [[at(0.27, 0.03).go(0, 0, 0.0215).copy()]]), S.still(Board.arm = Board.arm || S.mesh(G.box(0.03, 0.03, 0.34, 0.01)), S3.m.metal, two ? [[-0.36, HW + 0.22, 0.03], [0.36, HW + 0.22, 0.03]] : side ? [[BX + 0.03, BY, -0.2, [1.4, 1.4, 3.4]]] : [[HL + 0.28, -0.36, 0.03], [HL + 0.28, 0.36, 0.03]])]; Board.key = '';
}
function paintBoard(G) {
  const M = G.M, live = G.live, t = M.phase === 'goal' ? (M.pt * 6 | 0) % 2 : 0, key = [M.score[0], M.score[1], G.names[0], G.names[1], live, t, M.goals, M.phase === 'goal' ? M.serve : ''].join('|'); if (key === Board.key) return; Board.key = key;
  S3.m.board.tex.paint((g, w, h) => {
    g.fillStyle = '#07050f'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!live) { g.fillStyle = WARM; g.font = `italic 900 120px ${FONT}`; g.fillText('AIR HOCKEY', w / 2, h / 2 + 8, w - 80); }
    else {
      for (let s = 0; s < 2; s++) { const x = s ? w * 0.76 : w * 0.24, lit = M.phase !== 'goal' || M.serve === s || !t; g.globalAlpha = lit ? 1 : 0.15; g.fillStyle = COL[s]; g.font = `900 176px ${FONT}`; g.fillText(NUM[Math.min(10, M.score[s])], s ? w * 0.63 : w * 0.37, h / 2 + 12); g.font = `800 46px ${FONT}`; g.textAlign = s ? 'left' : 'right'; g.fillText(G.names[s].toUpperCase(), s ? w * 0.73 : w * 0.27, h / 2 - 30, w * 0.24); g.textAlign = 'center'; for (let i = 0; i < M.goals; i++) { const n = M.goals, px = s ? w * 0.735 + i * w * 0.23 / n : w * 0.265 - i * w * 0.23 / n; g.globalAlpha = (i < M.score[s] ? 1 : 0.2) * (lit ? 1 : 0.4); g.beginPath(); g.arc(px + (s ? 8 : -8), h / 2 + 38, 9, 0, TAU); g.fill(); } }
      g.globalAlpha = 1; g.fillStyle = WARM; g.fillRect(w / 2 - 4, h * 0.25, 8, h * 0.5);
    }
    // the lamps of the panel
    g.fillStyle = 'rgba(7,5,15,.55)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
  });
}

// ---------- the rival across the table: somebody else on every level, with a hand on the mallet
const Rival = {
  WHO: [{ look: { skin: '#f2c49b', hair: '#8a4a20', style: 'cap' }, kit: { shirt: '#ffd23f', shorts: '#2f5fa8', long: 1, trim: '#ff7a3a', cap: '#ff7a3a', shoe: '#fff' } }, { look: { skin: '#8d5a3a', hair: '#15121a', style: 'curls' }, kit: { shirt: '#3fae8a', shorts: '#2a2140', long: 1, pat: 'hoops', second: '#f7f3ea', shoe: '#fff' } }, { look: { skin: '#ffd9b8', hair: '#c8402a', style: 'pony', band: '#1b1440' }, kit: { shirt: '#7a3fd0', shorts: '#15112c', long: 1, trim: '#19d3ff', shoe: '#fff' } }, { look: { skin: '#5f3b28', hair: '#111018', style: 'crop', glasses: 1, beard: 1 }, kit: { shirt: '#14101f', shorts: '#14101f', long: 1, trim: '#ffc22e', sleeve: 1, num: 1, numCol: '#ffc22e', shoe: '#ffc22e' } }], f: null, lv: -1, pose: null, mood: 0,
  draw(G, a, dt) {
    const M = G.M; if (M.cpu < 0 || H > W && !View.title) return; if (this.lv !== M.cpu) { this.lv = M.cpu; const w = this.WHO[M.cpu]; this.f = Art.person(w.look, w.kit, 1); this.pose = Float32Array.from(Art.POSE.stand); }
    const f = this.f, m = M.m[1], hx = lerp(m.ox, m.x, a), hy = -lerp(m.oy, m.y, a), P = this.pose, won = M.phase === 'goal' || M.phase === 'over', up = won && M.serve === 0, k = f.J; f.h = Math.PI; f.z = FLOOR; f.x = HL + 0.36 + (hx - 0.84) * 0.12; f.y += ((hy * 0.45 - 0.14) - f.y) * Math.min(1, dt * 5); f.run = 0;
    P[0] = up ? -0.05 : 0.5 + (0.85 - hx) * 0.55; P[2] = -0.1; P[3] = 0.35; P[5] = -0.25; P[6] = 0.1; P[8] = -0.35; P[9] = up ? 2.7 : 0.05; P[10] = up ? 0.3 : 0.5; P[11] = up ? 2.9 : 0.75; P[12] = up ? 0 : 0.35; f.pose = P; f.ex = M.p.on ? M.p.x : -1; f.ey = M.p.on ? -M.p.y : 0; f.nod = up ? 0 : -0.35; f.mood = won ? (up ? 1 : 3) : M.ai && M.ai.mode === 'strike' ? 2 : 0; Art.solve(f, dt, 9); Cast.ready();
    // the right arm reaches for the mallet whatever the pose says: the elbow goes where both halves of the arm fit
    const sx = k[27], sy = k[28], sz = k[29], tx = hx + 0.012, ty = hy, tz = 0.085; let dx = tx - sx, dy = ty - sy, dz = tz - sz; const d = Math.hypot(dx, dy, dz), L = Math.max(0.3, d * 0.515), h = Math.sqrt(Math.max(0, L * L - d * d / 4)); dx /= d; dy /= d; dz /= d; let ex = 0.25, ey = 0.75, ez = -0.4; const q = ex * dx + ey * dy + ez * dz; ex -= dx * q; ey -= dy * q; ez -= dz * q; const n = Math.hypot(ex, ey, ez); k[30] = (sx + tx) / 2 + ex / n * h; k[31] = (sy + ty) / 2 + ey / n * h; k[32] = (sz + tz) / 2 + ez / n * h; k[33] = tx; k[34] = ty; k[35] = tz; Cast.draw(f);
  },
};

// ---------- effects: a fixed pool of sparks and a ring of recent puck positions (no allocation per frame)
const Fx = {
  N: 64, x: new Float32Array(64), y: new Float32Array(64), z: new Float32Array(64), vx: new Float32Array(64), vy: new Float32Array(64), vz: new Float32Array(64), life: new Float32Array(64), col: new Uint8Array(64), alive: 0, next: 0,
  T: 16, tr: new Float32Array(48), tn: 0, rings: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, t: 9, c: 0, r: 0 })), ri: 0,
  burst(x, y, n, c, sp) {
    if (!SETTINGS.fx) return; const q = this.rings[this.ri = (this.ri + 1) % 4]; q.x = x; q.y = y; q.t = 0; q.c = c; q.r = 0.03 + sp * 0.05;
    for (let i = 0; i < n; i++) { const j = this.next; this.next = (j + 1) % this.N; const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7); if (this.life[j] <= 0) this.alive++; this.x[j] = x; this.y[j] = y; this.z[j] = 0.02; this.vx[j] = Math.cos(a) * v; this.vy[j] = Math.sin(a) * v; this.vz[j] = 0.2 + Math.random() * sp * 0.7; this.life[j] = 0.3 + Math.random() * 0.35; this.col[j] = c; }
  },
  trail(x, y) { if (!SETTINGS.fx) return; const t = this.tr; if (this.tn === this.T) { t.copyWithin(0, 3); this.tn--; } const i = this.tn++ * 3; t[i] = x; t[i + 1] = -y; t[i + 2] = 0.006; },
  clearTrail() { this.tn = 0; }, clear() { this.life.fill(0); this.alive = 0; this.tn = 0; },
  update(dt) { for (const q of this.rings) q.t += dt; if (!this.alive) return; let n = 0; const k = Math.exp(-2.5 * dt); for (let i = 0; i < this.N; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; this.vz[i] -= 4 * dt; this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt; if (this.z[i] < 0.004) { this.z[i] = 0.004; this.vz[i] *= -0.4; } this.vx[i] *= k; this.vy[i] *= k; if (this.life[i] > 0) n++; } this.alive = n; },
  draw(v) {
    if (this.tn > 1) Stage.ribbon(this.tr, this.tn, PR * 0.9, '#ff9a3a', clamp(v / 2.6, 0, 0.8));
    for (let i = 0; i < this.N; i++) if (this.life[i] > 0) Stage.spark(this.x[i], -this.y[i], this.z[i], 0.009, this.col[i] < 2 ? COL[this.col[i]] : '#ffd08a', clamp(this.life[i] * 4, 0, 1) * 2);
    for (const q of this.rings) if (q.t < 0.35) Stage.ring(q.x, -q.y, 0.004, 0.03 + q.r * 5 * q.t, 0.008 * (1 - q.t / 0.35), q.c < 2 ? COL[q.c] : '#fff', 0.8 * (1 - q.t / 0.35));
  },
};

// ---------- one frame. G: Game from ui.js, a: how far between the last two steps
const DT0 = { was: 0 };
function drawScene(G, a) {
  const now = performance.now(), dt = Math.min(0.05, (now - DT0.was) / 1000); DT0.was = now; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); if (!S3 || !Stage.ready) return;
  const M = G.M, { M: g, m } = S3, two = G.live ? M.cpu < 0 : false, p = M.p, S = Stage; View.t += dt; const title = UI.screen === 'title'; if (View.two !== two || View.title !== title) { View.title = title; camera(two); } paintBoard(G);
  // the head follows the puck a little, and a goal shakes the table
  const lx = p.on ? p.y : 0; View.lean += (lx - View.lean) * Math.min(1, dt * 3); View.kick = Math.max(0, View.kick - dt * 2.5); const k = View.kick * View.kick * 0.012, e = View.eye, F = S.D; if (G.live) { const s = S.shift, c = View.fixed || (View.fixed = 0); const l = View.rot ? [0, -View.lean * 0.05] : [0, 0], ex = e[0] + Math.sin(View.t * 71) * k, ey = e[1] + l[1] + Math.cos(View.t * 63) * k; S.look(ex, ey, e[2], ex + F[0], ey + F[1], e[2] + F[2], S.fov, s[0], s[1]); }
  // the title looks along the table from a corner, low, drifting
  if (title) { const w = Math.sin(View.t * 0.11), tall = H > W; S.look(-1.75 + w * 0.12, -1.55 - w * 0.25, 0.98, 0.35, 0.02, 0.05, tall ? 62 : 40, tall ? 0.1 : 0.42, tall ? 0.35 : 0.06); }
  for (let s = 0; s < 2; s++) { const q = M.m[s], x = lerp(q.ox, q.x, a), y = -lerp(q.oy, q.y, a); S.put(g.mallet, m.mal[s], x, y, 0); S.put(g.felt, m.felt, x, y, 0); }
  if (p.on) { const x = lerp(p.ox, p.x, a), y = -lerp(p.oy, p.y, a); S.put(g.puck, m.puck, x, y, 0.001); S.put(g.pucki, m.puckw, x, y, 0.001); }
  Rival.draw(G, a, dt); Fx.draw(Math.hypot(p.vx, p.vy)); if (G.flash > 0) { const d = G.flashCol ? -1 : 1; S.spark(d * HL, 0, 0.03, 0.5 * G.flash + 0.1, COL[G.flashCol], G.flash * 1.5); }
  S.blur = UI.screen && UI.screen !== 'title' ? 0.85 : 0; S.draw(dt);
}

// ---------- words over the picture, in CSS pixels
function banner(text, sub, t, col) {
  setScreen(ctx); const f = Math.min(1, t * 7), s = 1 + (1 - f) * (1 - f) * 0.7, y = H * 0.44, z = Math.min(W * 0.17, H * 0.2, 150); ctx.save(); ctx.globalAlpha = f; ctx.translate(W / 2, y); ctx.scale(s, s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `italic 900 ${z}px ${FONT}`; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(11,6,24,.85)'; ctx.lineWidth = z * 0.16; ctx.strokeText(text, 0, 0, W * 0.94); ctx.fillStyle = col; ctx.fillText(text, 0, 0, W * 0.94);
  if (sub) { ctx.font = `800 ${Math.max(15, z * 0.2)}px ${FONT}`; ctx.lineWidth = z * 0.07; ctx.strokeText(sub, 0, z * 0.68, W * 0.9); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, z * 0.68, W * 0.9); } ctx.restore();
}
function pill(text, x, y, bg, fg) {
  setScreen(ctx); ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.min(W - 16, ctx.measureText(text).width + 28); ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = fg; ctx.fillText(text, x, y + 1, w - 20);
}
