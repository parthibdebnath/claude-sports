// render.js: a sunny bowling hall from the late fifties on the 3D stage: seven maple lanes, a desert sunrise painted over the pins, a pinsetter that works, and neighbours who bowl too.
// The game's x runs down the lane and y to the right, so on the stage x is y and y is x. Lanes stand PITCH metres apart, ours in the middle
const FULL = SPOTS.map(() => true);
let cv, ctx, W = 0, H = 0, DPR = 1, S3 = null; const PITCH = 1.86, CREAM = '#fff1d6', INK = '#3a2418', CORAL = '#ff6a4a', TEAL = '#1f8f8a', MUST = '#f5b83a';
const View = { dirty: true };
function initView(c) { cv = c; ctx = cv.getContext('2d'); if (Stage.open(cv)) build(); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; if (Stage.ready) Stage.resize(); View.dirty = true; Eye.on = false; }
const Fx = Object.assign(puffs3(60, 0.02), { grav: 6 });
// ---------- the hall
function build() {
  const S = Stage, G = Geo, M = o => S.mat(o), put = Place.still, r = Art.rng(9), PI = Math.PI, box = (w, d, h, q = 0.02) => G.box(w, d, h, q), up = (x, y, z, a = 0) => X.at(x, y, z).rz(a).rx(PI / 2).copy(), LN = [-3, -2, -1, 0, 1, 2, 3].map(k => k * PITCH);
  S.scene({
    box: [-8, -9, -0.5, 8, 21, 4.4], sun: [-0.5, -0.42, 0.95], sunC: '#fff0d0', sunI: 2.5, soft: 2.4, sky: '#fff2dc', hor: '#ffe0b0', gnd: '#a86a3c', amb: 0.86, back: '#3a2418',
    boxes: [[[-1, 0, 0.42], 0.9, 0.3, '#e8f6ff', 4], [[0, 0.3, 1], 0.24, 1, '#fff4dc', 2.4], [[0.4, 1, 0.3], 0.6, 0.2, '#ffc890', 1.4], [[0, -1, 0.3], 0.9, 0.3, '#ffe0b8', 1]],
    lamps: [[0, 18.1, 0.62, 3.2, '#fff4e0', 3.4], [PITCH, 18.1, 0.62, 2.4, '#fff4e0', 1.4], [-PITCH, 18.1, 0.62, 2.4, '#fff4e0', 1.4], [0, 15.6, 3, 8, '#ffd8a0', 1.6], [-5, -4, 3, 8, '#ffd8a0', 1.2], [5, -4, 3, 8, '#ffd8a0', 1.2]],
    mirror: 0, ao: 0.85, aoR: 0.34, aoH: 0.9, bloom: 0.12, vig: 0.26, sat: 1.1, con: 1.06, exp: 0.98, fog: ['#ffe6c0', 30, 120], stars: 0,
  }); S.clouds = 0;
  const teal = M({ col: TEAL, rough: 0.3, clear: 0.7 }), coral = M({ col: CORAL, rough: 0.4, clear: 0.5 }), cream = M({ col: '#fff0d8', rough: 0.55 }), walnut = M({ col: '#8a5230', rough: 0.45, clear: 0.4 }), steel = M({ col: '#d8d4cc', metal: 1, rough: 0.25 }), dark = M({ col: '#241a1e', rough: 0.9 }), white = M({ col: '#f8f4ec', rough: 0.5 });
  // a lane of 39 boards, with arrows and dots, oiled like a mirror for the first two thirds
  const boards = (g, w, h, n, base) => { const q = Art.rng(4), bw = w / n; for (let i = 0; i < n; i++) { let y = -q() * h * 0.1; while (y < h) { const l = h * (0.08 + q() * 0.12); g.fillStyle = base[q() * base.length | 0]; g.fillRect(i * bw, y, bw + 1, l); g.fillStyle = 'rgba(90,40,10,.2)'; g.fillRect(i * bw, y, bw, 1.5); for (let k = 0; k < 5; k++) { g.fillStyle = q() < 0.5 ? 'rgba(120,60,20,.1)' : 'rgba(255,240,200,.12)'; g.fillRect(i * bw + q() * bw, y, 1 + q() * 2, l); } y += l; } g.fillStyle = 'rgba(80,36,10,.22)'; g.fillRect(i * bw, 0, 1.2, h); } };
  const lane = S.tex(512, 4096, (g, w, h) => {
    const X_ = y => (y / (L.hw * 2) + 0.5) * w, Y_ = x => h - x / 19.5 * h, px = h / 19.5; boards(g, w, h, 39, ['#eec184', '#e8b674', '#f3ca90', '#e4ae6c', '#edbd7e']); g.save(); g.beginPath(); g.rect(0, Y_(L.deck - 0.05), w, h); g.clip(); g.restore(); g.fillStyle = 'rgba(150,80,30,.16)'; g.fillRect(0, 0, w, h - (h - Y_(L.deck - 0.1)) + 0); g.fillStyle = 'rgba(150,80,30,.1)'; g.fillRect(0, Y_(4.7), w, h);
    g.fillStyle = '#5a2a1c'; g.fillRect(0, Y_(0.03), w, h); g.fillStyle = '#4a1c14'; for (let i = -3; i <= 3; i++) { const x = 4.85 - Math.abs(i) * 0.24, a = X_(i * 0.135), b = Y_(x), s = 0.04; g.beginPath(); g.moveTo(a, b - px * 0.3); g.lineTo(a + s * w / 1.054, b); g.lineTo(a, b - px * 0.035); g.lineTo(a - s * w / 1.054, b); g.fill(); }
    for (const i of [-4, -3, -2, 2, 3, 4]) { g.beginPath(); g.ellipse(X_(i * 0.108), Y_(2.1), 0.014 * w / 1.054, 0.02 * px, 0, 0, TAU); g.fill(); } for (const s of SPOTS) { g.fillStyle = 'rgba(70,40,30,.35)'; g.beginPath(); g.ellipse(X_(s[1]), Y_(s[0]), 0.03 * w / 1.054, 0.03 * px, 0, 0, TAU); g.fill(); }
  }, null, { edge: 1, sharp: 1 });
  put(G.move(G.grid(L.hw * 2, 19.5, 1, 24), X.at(0, 9.75, 0).copy()), M({ tex: lane, rough: 0.13, rv: 0.25, clear: 0.95, mirror: 0.42 }), LN.map(x => [x, 0, 0]));
  { const g = G.make(); for (let i = 0; i <= 10; i++) { const a = PI * i / 10; for (const y of [0, 19.5]) G.vert(g, Math.cos(a) * L.gut / 2, y, -Math.sin(a) * 0.1 + 0.004, 0, 0, 1, i / 10, y); } G.quads(g, 0, 1, 10); G.smooth(g); const l = []; for (const x of LN) for (const s of [-1, 1]) l.push([x + s * (L.hw + L.gut / 2), 0, 0]); put(g, M({ col: '#6b6a72', rough: 0.35, clear: 0.4, two: 1 }), l); }
  const dv = []; for (let i = 0; i <= 7; i++) dv.push([(i - 3.5) * PITCH, 8.55, -0.03]); put(box(PITCH - 1.054 - L.gut * 2, 17.1, 0.12, 0.03), walnut, dv); put(box(0.05, 17.1, 0.02, 0.008), M({ col: MUST, rough: 0.3, clear: 0.6 }), dv.map(q => [q[0], q[1], 0.035])); put(box(14, 24, 0.1, 0), dark, [[0, 8, -0.32]]);
  // the approach, its dots and the foul line; terrazzo behind it
  const ap = M({ rough: 0.2, rv: 0.4, clear: 0.8, mirror: 0.25, tex: S.tex(1024, 1024, (g, w, h) => boards(g, w, h, 40, ['#d89a5c', '#d29252', '#dea468', '#cc8b4c'])) }); ap.tile = 9; ap.tileY = 3; put(G.move(G.grid(16.4, 4.9, 8, 4), X.at(0, -2.45, 0).copy()), ap);
  { const l = Place.lines(0.004); for (const x of LN) for (const i of [-3, -2, -1, 0, 1, 2, 3]) for (const y of [-0.12, -3.6, -4.5]) l.disc(x + i * 0.135, y, 0.0125); l.done('#5a2a1c'); const f = Place.lines(0.005); for (const x of LN) f.line(x - 0.53, -0.012, x + 0.53, -0.012, 0.024); f.done('#2a1410'); }
  const tz = M({ rough: 0.16, clear: 0.7, mirror: 0.2, tex: S.tex(1024, 1024, (g, w) => { g.fillStyle = '#f0e2cc'; g.fillRect(0, 0, w, w); const q = Art.rng(3); for (let i = 0; i < 2600; i++) { g.save(); g.translate(q() * w, q() * w); g.rotate(q() * 6); g.fillStyle = ['#c86a48', '#2f8f88', '#e0a83a', '#fffaf0', '#6a4a3a', '#d8c4a4'][q() * 6 | 0]; const s = 2 + q() * 8; g.beginPath(); g.moveTo(-s, 0); g.lineTo(-s * 0.2, -s * 0.7); g.lineTo(s, -s * 0.1); g.lineTo(s * 0.3, s * 0.6); g.fill(); g.restore(); } }) }); tz.tile = 7; tz.tileY = 4; put(G.move(G.grid(16.4, 9.6, 6, 4), X.at(0, -9.7, 0).copy()), tz); put(box(16.4, 0.05, 0.02, 0), steel, [[0, -4.9, 0]]);
  // the pin decks: white side walls, a dark curtain, light from above
  const kb = []; for (const x of LN) for (const s of [-1, 1]) kb.push([x + s * (L.hw + L.gut + 0.05), 18.7, 0.3]); put(box(0.1, 3, 0.9, 0.02), white, kb); put(box(1.62, 0.1, 1, 0), M({ col: '#3a2c38', rough: 0.95, sheen: 0.4 }), LN.map(x => [x, 20.05, 0.35])); put(box(1.5, 0.5, 0.03, 0), M({ col: '#fff6e0', flat: 1, glow: 0.8, cast: 0 }), LN.map(x => [x, 17.42, 0.98]));
  // over them, a desert at sunrise from wall to wall
  const mural = S.tex(2048, 420, (g, w, h) => {
    const q = Art.rng(12), cx = w / 2, by = h * 1.02; g.fillStyle = '#ffd9a0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 44; i++) { const a = PI + i / 44 * PI, b = PI + (i + 0.5) / 44 * PI; g.fillStyle = i & 1 ? '#ffcf8a' : '#ffe6b8'; g.beginPath(); g.moveTo(cx, by); g.lineTo(cx + Math.cos(a) * w, by + Math.sin(a) * w); g.lineTo(cx + Math.cos(b) * w, by + Math.sin(b) * w); g.fill(); }
    for (const [R, c] of [[0.86, '#ffb35a'], [0.7, '#ff8f4a'], [0.53, '#ff6a4a'], [0.34, '#fff1d6']]) { g.fillStyle = c; g.beginPath(); g.arc(cx, by, h * R, PI, 0); g.fill(); }
    const hill = (c, y, a, f, p) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const d = Math.min(1, Math.abs(x - cx) / (w * 0.16)); g.lineTo(x, h * (1 - (y + a * Math.abs(Math.sin(x * f + p)) + a * 0.4 * Math.abs(Math.sin(x * f * 2.7 + p * 2))) * (0.25 + 0.75 * d))); } g.lineTo(w, h); g.fill(); }; hill('#e8a07a', 0.3, 0.34, 0.0062, 0.4); hill('#b8685a', 0.2, 0.28, 0.0085, 1.7); hill('#2f8f88', 0.12, 0.16, 0.012, 0.9); hill('#1c5f66', 0.05, 0.09, 0.02, 2.2);
    const palm = (x, s, l) => { g.strokeStyle = '#4a2a28'; g.lineWidth = 9 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + l * 10 * s, h - 110 * s, x + l * 34 * s, h - 215 * s); g.stroke(); const tx = x + l * 34 * s, ty = h - 215 * s; for (let i = 0; i < 9; i++) { const a = -PI * 1.12 + i * PI * 1.24 / 8; g.fillStyle = i & 1 ? '#1f7a70' : '#2f9a86'; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 60 * s, ty + Math.sin(a) * 74 * s, tx + Math.cos(a) * 104 * s, ty + Math.sin(a) * 52 * s + 34 * s); g.quadraticCurveTo(tx + Math.cos(a) * 52 * s, ty + Math.sin(a) * 40 * s + 8 * s, tx, ty + 6 * s); g.fill(); } };
    for (const [x, s, l] of [[0.05, 1.5, 1], [0.1, 1.15, -1], [0.27, 1.3, 1], [0.335, 0.95, -1], [0.67, 1.0, 1], [0.735, 1.35, -1], [0.9, 1.2, 1], [0.955, 1.5, -1]]) palm(x * w, s, l); const burst = (x, y, s, c) => { g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i * PI / 6, R = s * (i & 1 ? 0.55 : 1); g.lineWidth = s * 0.07; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, s * 0.09, 0, TAU); g.fill(); } }; for (const [x, y, s, c] of [[0.18, 0.24, 46, CORAL], [0.42, 0.17, 30, TEAL], [0.58, 0.2, 38, CORAL], [0.82, 0.22, 48, TEAL], [0.02, 0.16, 26, TEAL], [0.985, 0.18, 28, CORAL]]) burst(x * w, y * h, s, c);
  }, null, { edge: 1, sharp: 1 });
  put(box(16.2, 0.2, 2.72, 0.02), cream, [[0, 17.16, 2.1]]); put(box(1.3, 0.2, 0.9, 0), walnut, [[-7.45, 17.16, 0.36], [7.45, 17.16, 0.36]]); put(box(16.2, 0.12, 0.8, 0), cream, [[0, 17.2, 3.85]]); put(box(1.2, 17.2, 0.1, 0.02), walnut, [[-7.3, 8.6, -0.02], [7.3, 8.6, -0.02]]); put(G.grid(14.2, 2.36), M({ tex: mural, rough: 0.5, clear: 0.3, glow: 0.12, cast: 0 }), [[up(0, 17.05, 2.13)]]); put(box(16.2, 0.3, 0.09, 0.03), coral, [[0, 17.12, 0.78], [0, 17.12, 3.42]]);
  LN.forEach((x, i) => Place.decal((g, w, h) => { g.fillStyle = CREAM; g.beginPath(); g.arc(w / 2, h / 2, w * 0.48, 0, TAU); g.fill(); g.fillStyle = i === 3 ? CORAL : TEAL; g.beginPath(); g.arc(w / 2, h / 2, w * 0.41, 0, TAU); g.fill(); g.fillStyle = CREAM; g.font = `900 ${h * 0.6}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, w / 2, h * 0.53); }, 0.34, 0.34, { m: up(x, 16.99, 1.06), px: 128 }));
  const bl = []; for (let i = 0; i < 56; i++) bl.push([-7.15 + i * 0.26, 16.95, 3.42]); S3 = { bulbs: [0, 1].map(k => put(G.ball(8), M({ col: '#ffe8a8', flat: 1, glow: 0.9, cast: 0 }), bl.filter((_, i) => (i & 1) === k).map(q => [...q, 0.032]))) }; put(G.ball(8), M({ col: '#d8a860', rough: 0.3, cast: 0 }), bl.map(q => [q[0], q[1] + 0.012, q[2], 0.033]));
  // the walls: walnut slats, a high band of windows on the left with the morning in it, plants
  const sl = []; for (let y = -13.8; y < 17; y += 0.34) for (const s of [-1, 1]) sl.push([s * 7.9, y, s < 0 ? 1.15 : 1.9]); put(box(0.09, 0.17, 2.3, 0.02), walnut, sl.filter(q => q[0] < 0)); put(box(0.09, 0.17, 3.8, 0.02), walnut, sl.filter(q => q[0] > 0)); put(box(0.1, 32, 4.4, 0), M({ col: '#5a3424', rough: 0.8 }), [[8.05, 2, 2.1]]); put(box(0.1, 32, 2.4, 0), M({ col: '#5a3424', rough: 0.8 }), [[-8.05, 2, 1.15]]); put(box(0.3, 32, 0.1), cream, [[-7.95, 2, 2.36], [-7.95, 2, 3.78]]); const fr = []; for (let y = -13; y < 17; y += 1.55) fr.push([-7.95, y, 3.07]); put(box(0.12, 0.08, 1.4), cream, fr);
  put(G.grid(32, 1.5), M({ flat: 1, glow: 0.35, cast: 0, tex: S.tex(1024, 64, (g, w, h) => { g.fillStyle = Art.grad(g, 0, 0, 0, h, '#8ad4f0', '#c8ecf4', '#ffeccc'); g.fillRect(0, 0, w, h); const q = Art.rng(6); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(q() * w, h * (0.25 + q() * 0.3), 16 + q() * 30, 3 + q() * 5, 0, 0, TAU); g.fill(); } }, null, { edge: 1 }) }), [[up(-8.02, 2, 3.07, PI / 2)]]);
  // the ceiling: shallow waves of cream boards, with globes over the approach
  { const p = []; for (let i = 0; i <= 96; i++) { const y = -14 + i / 96 * 31.2; p.push([y, 4.05 + Math.abs(Math.sin(y * PI / 5.2)) * -0.34]); } const g = G.make(); p.forEach(([y, z], i) => { G.vert(g, 8.1, y, z, 0, 0, -1, 0, i / 6); G.vert(g, -8.1, y, z, 0, 0, -1, 1, i / 6); }); G.quads(g, 0, 1, 96); put(G.smooth(g), M({ col: '#fff0d4', rough: 0.7, two: 1, cast: 0, glow: 0.1 })); const f = []; for (let k = -2; k <= 3; k++) f.push([0, k * 5.2 + 0, 4.0]); put(box(16.2, 0.12, 0.1), walnut, f); }
  const gl = []; for (const y of [-3.4, -7.4]) for (let i = -3; i <= 3; i++) gl.push([i * PITCH + (y < -5 ? PITCH / 2 : 0), y, 2.95 + (i & 1) * 0.22, 0.17]); S3.globes = []; S3.globes.push(put(G.ball(20), M({ col: '#fff4d8', flat: 1, glow: 0.45, cast: 0 }), gl)); S3.globes.push(put(G.lathe([[0.007, 0], [0.007, 1.2]], 6), steel, gl.map(q => [q[0], q[1], q[2] + 0.16]))); S3.globes.push(put(G.lathe([[0.17, -0.02], [0.2, 0], [0.17, 0.02]], 24), M({ col: '#d8a040', metal: 1, rough: 0.25 }), gl.map(q => [q[0], q[1], q[2], 1])));
  // ball returns between the pairs, with balls on them
  const RX = [-1.5, 1.5].map(k => k * PITCH); put(G.join([[G.slab(G.rrect(0.56, 1.5, 0.27, 10), 0.36, 0.06, 0.12), X.at(0, 0, 0).copy()], [G.slab(G.rrect(0.42, 1.3, 0.2, 10), 0.14, 0.01, 0), X.at(0, 0, 0).copy()]]), teal, RX.map(x => [x, -3.15, 0])); put(G.tube(G.rrect(0.5, 1.4, 0.24, 10).map(p => [p[0], p[1], 0.51]), 0.022, 8, true), steel, RX.map(x => [x, -3.15, 0])); put(G.join([G.slab(G.rrect(0.5, 0.62, 0.24, 10), 0.5, 0.12, 0.1)]), coral, RX.map(x => [x, -2.2, 0]));
  const marble = c => ({ rough: 0.07, clear: 1 }), swirl = c => (g, w, h) => { const q = Art.rng(7); g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = q() * w, y = q() * h, l = 80 + q() * 240; g.strokeStyle = [Art.shade(c, 0.45), Art.shade(c, -0.35), '#ffffff', Art.shade(c, 0.2)][i & 3]; g.globalAlpha = i % 4 === 2 ? 0.35 : 0.5; g.lineWidth = 4 + q() * 26; g.lineCap = 'round'; for (const o of [0, w, -w]) { g.beginPath(); g.moveTo(x + o, y); g.bezierCurveTo(x + l * 0.3 + o, y - 60 + q() * 0, x + l * 0.6 + o, y + 60, x + l + o, y + 10); g.stroke(); } } g.globalAlpha = 1; g.fillStyle = '#1c1014'; for (const [u, v] of [[0.21, 0.42], [0.26, 0.42], [0.235, 0.54]]) { g.beginPath(); g.ellipse(u * w, v * h, w * 0.0135, h * 0.027, 0, 0, TAU); g.fill(); } };
  const BC = [...COLORS, '#e8643a', '#3a7ac8', '#c83a6a']; S3.balls = BC.map(c => ball3(L.ballR, marble(c), swirl(c))); const rk = []; RX.forEach((x, i) => { for (let j = 0; j < 5; j++) rk.push([x + (j & 1 ? 0.115 : -0.115), -3.66 + j * 0.23, 0.485 + L.ballR, i, j]); }); rk.forEach(q => put(G.ball(26), S3.balls[(q[3] * 3 + q[4]) % BC.length].mat, [[q[0], q[1], q[2], L.ballR, q[4] * 1.3]]));
  // seats and little tables behind the lanes
  const seat = G.join([[G.slab(G.rrect(1.5, 0.5, 0.2, 8), 0.12, 0.05, 0.36), X.at(0, 0, 0).copy()], [G.slab(G.rrect(1.5, 0.12, 0.05, 6), 0.5, 0.05, 0.42), X.at(0, -0.24, 0).copy()]]), legs = G.join([-0.6, 0.6].map(x => [G.lathe([[0.03, 0], [0.02, 0.38]], 10), X.at(x, 0, 0).copy()])), st = [], tb = []; for (const x of [-5.6, -3.7, 3.7, 5.6]) { st.push([x, -7, 0, 1, 0, x < -4 || x > 4.5 ? '#ffffff' : '#ffffff']); tb.push([x, -6, 0]); } put(seat, coral, st); put(legs, steel, st.map(q => q.slice(0, 3))); put(G.join([G.lathe([[0.2, 0], [0.18, 0.03], [0.025, 0.06], [0.025, 0.6]], 18), [G.lathe([[0.36, 0], [0.36, 0.035], [0, 0.035]], 28), X.at(0, 0, 0.6).copy()]]), teal, tb); const cup = []; for (const q of tb) for (const [a, b] of [[-0.12, 0.1], [0.14, -0.06]]) cup.push([q[0] + a, q[1] + b, 0.635]); put(G.join([[G.lathe([[0.034, 0], [0.045, 0.14], [0.047, 0.14]], 14), null, '#ffffff'], [G.lathe([[0.046, 0.14], [0.03, 0.185], [0, 0.19]], 14), null, '#ffc8c0']]), M({ rough: 0.3 }), cup);
  const pot = [[-7.2, -5.6], [7.2, -5.6], [-7.2, -10], [7.2, -10]]; put(G.lathe([[0.2, 0.12], [0.3, 0.55], [0.27, 0.55], [0, 0.5]], 24), cream, pot.map(q => [q[0], q[1], 0])); const leaf = []; pot.forEach(([x, y]) => { for (let i = 0; i < 16; i++) { const a = i * 2.4, t = 0.35 + (i % 4) * 0.22; leaf.push([X.at(x, y, 0.5).rz(a).rx(t).copy(), ['#4fa86a', '#3a8f5a', '#6ac07a'][i % 3]]); } }); put(G.move(G.slab([[0, 0], [0.09, 0.3], [0.13, 0.62], [0.08, 0.95], [0, 1.15], [-0.08, 0.95], [-0.13, 0.62], [-0.09, 0.3]], 0.012), X.at(0, 0, 0).rx(PI / 2 - 0.1).copy()), M({ rough: 0.5, sheen: 0.4, two: 1 }), leaf);
  // a pin: maple under white, two red bands at the neck
  const prof = [[0.026, 0], [0.029, 0.006], [0.036, 0.022], [0.0455, 0.05], [0.0535, 0.08], [0.0585, 0.105], [0.0605, 0.122], [0.0585, 0.145], [0.052, 0.172], [0.041, 0.203], [0.0305, 0.232], [0.0245, 0.254], [0.0232, 0.27], [0.0255, 0.292], [0.0297, 0.315], [0.0322, 0.336], [0.031, 0.354], [0.0245, 0.37], [0.012, 0.379], [0, 0.381]], bandP = (a, b) => { const q = [], at = z => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= z) { const u = (z - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]); return lerp(prof[i - 1][0], prof[i][0], u); } }; for (let i = 0; i <= 5; i++) { const z = lerp(a, b, i / 5); q.push([at(z) + 0.0007, z]); } return q; };
  Object.assign(S3, { pin: S.mesh(G.join([[G.lathe(prof, 30), null, '#fffaf2'], [G.lathe(bandP(0.232, 0.247), 30), null, '#e02a34'], [G.lathe(bandP(0.258, 0.273), 30), null, '#e02a34']])), pinM: M({ rough: 0.16, clear: 0.9 }), bar: S.mesh(G.join([box(1.5, 0.05, 0.34, 0.02), [box(1.5, 0.02, 0.07, 0.01), X.at(0, -0.03, 0.05).copy()]])), barM: coral, black: dark });
}
// ---------- pins, balls and the pinsetter of one lane. X0: where the lane stands. lift: how high the pinsetter holds the standing pins. bar: 0 hidden, 1 down; by: where it is
function drawLane(lane, X0, lift, bar, by) {
  for (const p of lane.pins) {
    if (p.state === 'gone') continue; const s = Math.sin(p.tilt), st = p.state === 'up' || p.state === 'wobble', z = p.z + (st ? lift : 0) + s * 0.052, a = Math.atan2(-p.dy, p.dx); let x = p.x; if (bar > 0.8 && !st && by > 17.7 && x < by + 0.1) x = by + 0.1; if (z > 1.1 || x > 19.95) continue;
    X.at(X0 + p.y, x, z).rz(a).rx(-(st ? p.wob : p.tilt)).rz(p.i); Stage.putX(S3.pin, S3.pinM);
  }
  if (bar > 0.02) Stage.put(S3.bar, S3.barM, X0, by, 0.95 - bar * 0.76);
}
// the pinsetter's timing after a ball has been scored (t: seconds since). fresh: nothing is left to pick up
const DK = { lift: 0, bar: 0, by: 17.55 }, ease3 = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
function deck(ph, t, second) {
  DK.lift = DK.bar = 0; DK.by = 17.55; if (ph === 'result') { DK.bar = ease3(0.1, 0.32, t) * (1 - ease3(1.2, 1.4, t)); DK.lift = ease3(0.3, 0.6, t); DK.by = 17.55 + ease3(0.6, 0.95, t) * 2 - ease3(1, 1.25, t) * 2; } else if (second) DK.lift = 1 - ease3(0.1, 0.8, t); return DK;
}
// ---------- the people. A bowler's walk is one number: 0 stands ready, 1 is at the line with the arm back; go counts the seconds since the arm came through
const LOOKS = [{ skin: '#e9b48a', hair: '#4a2818', style: 'short' }, { skin: '#a8673f', hair: '#1c1210', style: 'bun' }, { skin: '#f0c9a0', hair: '#c9853a', style: 'pony' }, { skin: '#7a4a2c', hair: '#141010', style: 'curls' }, { skin: '#f4d0b0', hair: '#e8e0d8', style: 'crop', glasses: true }, { skin: '#c98a5e', hair: '#241410', style: 'bob' }, { skin: '#8a5636', hair: '#181010', style: 'short', beard: true }, { skin: '#f0c4a0', hair: '#a8482a', style: 'long' }];
const BOWL = {
  hold: [0.16, 0, 0, 0.12, 0.1, -0.12, 0.05, 0.1, -0.14, 0.5, 0.05, 1.95, -0.55, 0.45, 0.02, 1.95, -0.12, 1, 0, 0], push: [0.24, 0, 0, 0.1, 0.1, -0.1, 0.05, 0.1, -0.1, 0.9, 0.1, 1.1, -0.2, 0.95, 0, 1.15, 0, 1, 0, 0],
  back: [0.72, 0, 0.1, 0.5, 0.1, -0.35, 0.1, 0.06, -0.55, 0.5, 0.95, 0.7, 0.8, -1.35, 0.02, -1.45, 0, 1, 0, 0], low: [0.92, 0.04, -0.05, 1.32, 0.06, -0.3, -0.72, -0.28, -1.4, 0.05, 1.1, -0.3, 0.9, 0.12, 0, 0.2, 0, 1, 0, 0], through: [0.78, 0.02, -0.18, 1.28, 0.06, -0.3, -0.72, -0.3, -1.4, -0.35, 1.0, -0.5, 0.8, 1.95, -0.1, 2.35, -0.1, 1, 0, 0],
  wait: [0.02, 0, 0, 0.05, 0.1, -0.04, 0, 0.1, -0.06, 0.45, 0.1, 1.5, -0.7, 0.4, 0.1, 1.55, -0.75, 1, 0, 0], clap: [0.02, 0, 0, 0.05, 0.12, -0.04, 0, 0.12, -0.06, 0.9, 0.05, 1.75, -0.35, 0.9, 0.05, 1.75, -0.35, 1, 0, 0],
};
const START = -3.15, LINE = -0.62, kitOf = (c, i) => ({ shirt: c, second: CREAM, trim: CREAM, arm: CREAM, pat: null, shorts: ['#3a4660', '#5a4030', '#2f4a4a', '#4a3a58'][i % 4], long: true, sock: '#fff', shoe: '#fff0d8' }), poseMix = new Float32Array(20);
const newBowler = (i, c, b) => { const f = Art.person(LOOKS[i % 8], kitOf(c, i), 1); f.hold = true; f.h = Math.PI / 2; f.ballN = b; f.tool3 = heldBall; f.pose = BOWL.hold; f.has = true; f.wx = START; return f; };
function heldBall(f) { if (!f.has) return; const J = f.J; S3.balls[f.ballN].draw(J[33], J[34] + 0.02, J[35] + (f.walk > 0.15 ? -0.05 : 0.07), 0); }
// line: where the ball will start. X0: the lane. walk 0..1, go: seconds since the swing came forward (-1: not yet)
function moveBowler(f, X0, line, walk, go, dt) {
  const y = lerp(START, LINE - 0.35, walk), tx = X0 + line - 0.24; f.walk = walk;
  if (go >= 0) { f.wx = Math.min(LINE, f.wx + (LINE - f.wx) * Math.min(1, dt * 9)); f.run = 0; f.pose = go < 0.13 ? BOWL.low : BOWL.through; f.mood = 2; }
  else { f.wx = y; f.run = walk > 0.02 && walk < 0.98 ? 0.5 : 0; const a = walk < 0.3 ? BOWL.hold : BOWL.push, b = walk < 0.3 ? BOWL.push : BOWL.back, k = walk < 0.3 ? walk / 0.3 : ease3(0.3, 0.95, walk); for (let i = 0; i < 20; i++) poseMix[i] = lerp(a[i], b[i], k); f.pose = f.pm || (f.pm = new Float32Array(20)); f.pm.set(poseMix); f.mood = walk > 0 ? 2 : 0; }
  f.y = f.wx; f.x += (tx - f.x) * (Math.abs(tx - f.x) > 1 ? 1 : Math.min(1, dt * 14)); f.ex = X0; f.ey = 18; Art.solve(f, dt, go >= 0 ? 17 : 13); Cast.draw(f);
}
// somebody on another lane, bowling for the fun of it
class Neighbour {
  constructor(k, i) { this.X = k * PITCH; this.i = i; this.f = newBowler(4 + i, ['#f2a03a', '#2f8f88', '#e8643a', '#5a78c8', CORAL][i % 5], 4 + i % 3); this.lane = new Lane(); this.lane.rack(FULL); this.ph = 'wait'; this.t = -i * 2.3 - 1; this.shot = cpuThrow(FULL, 1, -1); this.acc = 0; this.second = false; this.line = this.shot.y0; }
  step(dt) {
    const L_ = this.lane; this.t += dt; const go = p => { this.ph = p; this.t = 0; };
    if (this.ph === 'wait') { if (this.t > 1.6) go('walk'); } else if (this.ph === 'walk') { if (this.t > 1.15) go('swing'); } else if (this.ph === 'swing') { if (this.t > 0.17) { L_.throwBall(this.shot.y0, this.shot.ang, this.shot.spin, this.shot.power); go('roll'); } }
    else if (this.ph === 'roll') { this.acc = Math.min(this.acc + dt, 0.06); while (this.acc >= STEP) { this.acc -= STEP; L_.step(); } L_.events.length = 0; if (L_.settled() || this.t > 9) go('result'); }
    else if (this.ph === 'result' && this.t > 1.5) { const st = L_.standing(), all = !st.some(Boolean); this.second = !this.second && !all; L_.rack(this.second ? st : FULL); this.shot = cpuThrow(L_.standing(), 1, -1); this.f.wx = START; go('wait'); this.t = -1.5 - (this.i * 7 % 5) * 0.4; }
  }
  draw(dt) {
    this.step(dt); const f = this.f, ph = this.ph, walk = ph === 'walk' ? ease3(0, 1.15, this.t) : ph === 'wait' || ph === 'result' && this.t > 0.7 ? 0 : 1, go = ph === 'swing' ? this.t : ph === 'roll' ? this.t + 0.17 : ph === 'result' && this.t <= 0.7 ? 5 : -1; this.line += (this.shot.y0 - this.line) * Math.min(1, dt * 2); f.has = ph === 'wait' || ph === 'walk' || ph === 'swing';
    if (ph === 'result' && this.t > 0.7) { f.y += (START - f.y) * Math.min(1, dt * 3); f.run = 0.4; f.pose = BOWL.wait; Art.solve(f, dt, 10); Cast.draw(f); f.wx = f.y; } else moveBowler(f, this.X, this.line, walk, go, dt);
    const D = deck(ph, ph === 'result' ? this.t : this.t + 2, this.second && ph === 'wait'); drawLane(this.lane, this.X, D.lift, D.bar, D.by); const b = this.lane.ball; if (b && !b.done && ph === 'roll') S3.balls[f.ballN].draw(this.X + b.y, b.x, b.z, 0);
  }
}
let NB = null, HOST = null, PEOPLE = [];
// ---------- the camera
const Cam = { still: null };
function camera(G, dt, snap) {
  const tall = H > W, b = G.lane.ball, ph = G.phase, t = G.t * 0.07; Cam.sh = Cam.sh || 0; if (Cam.gid !== G.gid) { Cam.gid = G.gid; snap = true; }
  if (UI.screen === 'title' || !G.players.length) { Eye.shot({ x: tall ? 0 : -0.95, y: 0.4, z: 0.95, d: tall ? 8.8 : 7.2, pitch: 0.15 + 0.03 * Math.sin(t), yaw: 0.06 + 0.07 * Math.sin(t * 1.3), fov: tall ? 46 : 36, ease: 1.2, sx: 0, sy: tall ? 0.1 : 0 }, dt || 0.001, snap || Cam.title !== 1); Cam.title = 1; return; }
  if (Cam.title) { Cam.title = 0; snap = true; } for (const q of S3.globes) q.on = !tall;
  if (ph === 'roll' && b && b.x > 0.6) { const x = Math.min(b.x, 15.9), k = ease3(9, 15.5, x); Eye.shot({ x: lerp(b.y * 0.5, 0, k), y: lerp(x + 1.6, 18.05, k), z: lerp(0.35, 0.26, k), d: lerp(6.4, tall ? 7.2 : 4.7, k), pitch: lerp(0.2, 0.19, k), yaw: lerp(-0.05, 0, k), fov: tall ? 40 : 30, ease: 7, slow: 3.2 }, dt || 0.001, snap); return; }
  if (ph === 'settle' || ph === 'result' || ph === 'roll') { if (ph !== 'roll') { Eye.shot({ x: 0, y: 18.05, z: 0.26, d: tall ? 7.2 : 4.7 - Math.min(0.5, G.pt * 0.3), pitch: 0.19, yaw: 0, fov: tall ? 40 : 30, ease: 5, slow: 3 }, dt || 0.001, snap); return; } }
  Eye.shot({ x: 0.06, y: tall ? 1.2 : 2.6, z: tall ? 0.75 : 0.72, d: tall ? 9.8 : 9.4, pitch: tall ? 0.3 : 0.2, yaw: -0.07, fov: tall ? 42 : 29, ease: 3.4, slow: 3.4, sy: isTouch && !tall ? 0.06 : 0 }, dt || 0.001, snap);
}
// ---------- the picture
function drawHall(G, dt) {
  if (!Stage.ready) return; Cast.ready(); const lane = G.lane, P = G.P, ph = G.phase, live = !!G.players.length; if (!NB) NB = [-3, -2, 2, 3].map((k, i) => new Neighbour(k, i)); if (!live && !HOST) HOST = new Neighbour(0, 4);
  camera(G, dt); dt = Math.min(dt, 0.1); const pd = UI.paused ? 0 : dt; const party = live && ph === 'result' && G.msg && G.msg.big, fl = party ? Math.floor(G.pt * 9) & 1 : 2; S3.bulbs[0].on = fl !== 1; S3.bulbs[1].on = fl !== 0;
  if (!RACK) { RACK = new Lane(); RACK.rack(FULL); } for (const k of [-1, 1]) drawLane(RACK, k * PITCH, 0, 0, 0); for (const n of NB) n.draw(pd); if (!live) { HOST.draw(pd); return; }
  // our lane
  const second = P && !lane.pins.every(p => p.state === 'up') && (AIMING.has(ph) || ph === 'cpu'), D = deck(ph, G.pt + (ph === 'pos' || ph === 'cpu' ? 0 : ph === 'result' ? 0 : 9), second); drawLane(lane, 0, D.lift, D.bar, D.by); if (ph === 'sweep') { const u = G.pt; if (u < 0.3) Stage.put(S3.bar, S3.barM, 0, 17.55, 0.19 + u * 2.4); }
  const b = lane.ball, bi = P ? COLORS.indexOf(P.color) : 0; if (b && !b.done && ph === 'roll' && b.x < 19.9) { S3.balls[bi].draw(b.y, b.x, b.z, pd); if (b.x < 17.9) G.met = false; else if (!G.met && !b.gutter) { G.met = true; Fx.burst(18.1, b.y, 0.15, 14, 2.2, ['#fff3c4', '#ffd23f', '#ffffff'], 3, 0.5); if (Math.hypot(b.vx, b.vy) > 7) Cam.sh = 0.18; } }
  Fx.step(pd); for (const q of Fx.p) if (q.t < q.l) { const k = q.t / q.l; Stage.spark(q.y, q.x, q.z + 0.02, q.r * 0.012 * (1 + k), q.c, 1 - k, false); }
  // everybody in the game: the one whose turn it is, and the others watching from the side
  if (PEOPLE.length !== G.players.length || PEOPLE.gid !== G.gid) { PEOPLE = G.players.map((p, i) => { const f = newBowler(COLORS.indexOf(p.color), p.color, COLORS.indexOf(p.color)); f.x = -1.25 - i * 0.5; return f; }); PEOPLE.gid = G.gid; }
  let w = 0; PEOPLE.forEach((f, i) => {
    if (i === G.cur && ph !== 'over') {
      if (f.side) { f.side = false; f.x = P.y0 - 0.24; } const late = ph === 'roll' || ph === 'settle' || ph === 'result', walk = ph === 'power' ? (G.meterT > 0 ? ease3(-0.1, 0.8, G.meterT) : 0) : ph === 'cpu' ? ease3(0.95, 1.5, G.pt) : ph === 'throw' || late ? 1 : 0, go = ph === 'throw' ? (G.pt > G.slide - 0.16 ? G.pt - G.slide + 0.16 : -1) : late ? 5 : -1;
      if (late && Stage.eye[1] > 1) { f.wx = LINE; } if (ph === 'throw' && go < 0) { f.wx += (LINE - 0.35 - f.wx) * Math.min(1, pd * 8); } f.has = !late; if (late && Stage.eye[1] > 2) return; const keep = f.wx; moveBowler(f, 0, P.y0, walk, go, pd); if (ph === 'throw' && go < 0 && keep < f.wx - 0.6) f.wx = keep; return;
    }
    f.side = true; f.has = false; const j = w++, X1 = -1.45 - j * 0.62, Y1 = -3.7 - (j & 1) * 0.35; f.x = X1; f.y = Y1; f.run = 0; f.h = Math.PI / 2 - 0.35; f.ex = 0; f.ey = ph === 'roll' && b ? b.x : 2; const cheer = party || ph === 'over'; f.mood = cheer ? 1 : 0; f.pose = cheer ? (Math.sin(G.t * 17 + j) > 0 ? BOWL.clap : BOWL.wait) : BOWL.wait; Art.solve(f, pd, cheer ? 16 : 8); if (Stage.eye[1] < 1) Cast.draw(f);
  });
  // the guide lies on the boards in front of the bowler
  if (P && SETTINGS.guide && (AIMING.has(ph) || ph === 'cpu' && G.pt > 0.3)) { const g = G.gd; if (g.y0 !== P.y0 || g.ang !== P.ang || g.spin !== P.spin) { g.y0 = P.y0; g.ang = P.ang; g.spin = P.spin; g.path = Lane.path(P.y0, P.ang, P.spin, 0.75, L.len, 12); } drawGuide(g.path, P.color, SETTINGS.guide === 2 ? L.len : 6.2); }
}
let RACK = null;
// where the ball starts out: dots on the boards, the last one an arrowhead's ring
function drawGuide(path, col, upto) { for (let i = 1; i < path.length; i++) { const [x, y] = path[i]; if (x > upto) break; if (x < 0.1) continue; const r = 0.016 + x * 0.0011, a = 0.95 - x / upto * 0.35; Stage.ring(y, x, 0.007, r * 0.8, r * 1.6, INK, a * 0.5); Stage.ring(y, x, 0.009, r * 0.5, r, col, a); } }
// ---------- the words over it: cream cards with dark print
const cardBox = (g, x, y, w, h, q = 8, col = CREAM) => { g.fillStyle = 'rgba(58,28,16,.35)'; Art.rr(g, x, y + 3, w, h, q); g.fill(); g.fillStyle = col; Art.rr(g, x, y, w, h, q); g.fill(); };
function drawScoreboard(G) {
  const ps = G.players, n = ps.length, small = W < 720, rowH = small ? 26 : 32, top = 10, nameW = small ? 62 : 116, totW = small ? 38 : 58, room = W - 20 - (W < 900 ? 56 : 0), fw = Math.max(20, Math.min(46, (Math.min(room, 780) - nameW - totW) / 10)), w = nameW + fw * 10 + totW, x0 = W < 900 ? 10 + Math.max(0, (room - w) / 2) : (W - w) / 2, font = (z, b = 800) => `${b} ${z}px ${Art.FONT}`; ctx.textBaseline = 'middle'; cardBox(ctx, x0 - 5, top - 5, w + 10, n * (rowH + 3) + 7, 9);
  for (let r = 0; r < n; r++) {
    const p = ps[r], y = top + r * (rowH + 3), cur = r === G.cur && G.phase !== 'over'; ctx.fillStyle = p.color; Art.rr(ctx, x0, y, nameW - 4, rowH, 5); ctx.fill(); ctx.textAlign = 'left'; ctx.font = font(small ? 11 : 14); ctx.fillStyle = r === 2 ? INK : '#fff'; ctx.fillText(fit(p.name, nameW - 18), x0 + 9, y + rowH / 2 + 0.5); cardOf(p); const card = p.card, st = p.st; ctx.textAlign = 'center';
    for (let f = 0; f < 10; f++) {
      const fx = x0 + nameW + f * fw, fr = card.frames[f], now = cur && !st.done && st.frame === f; ctx.fillStyle = now ? MUST : f & 1 ? '#f7e2bc' : '#fbeacb'; ctx.fillRect(fx, y, fw, rowH); ctx.font = font(small ? 9 : 12); const slots = f === 9 ? 3 : 2;
      for (let s = 0; s < slots; s++) { const m = fr.marks[s]; if (m) { ctx.fillStyle = m === 'X' ? '#d8342a' : m === '/' ? '#14766f' : INK; ctx.fillText(m, fx + fw * (s + 0.5) / slots, y + rowH * 0.28); } } ctx.font = font(small ? 10 : 13, 900); ctx.fillStyle = INK; if (fr.total != null) ctx.fillText(String(fr.total), fx + fw / 2, y + rowH * 0.73);
    }
    ctx.fillStyle = INK; Art.rr(ctx, x0 + nameW + fw * 10 + 3, y, totW - 3, rowH, 5); ctx.fill(); ctx.fillStyle = CREAM; ctx.font = font(small ? 13 : 18, 900); ctx.fillText(p.tot, x0 + nameW + fw * 10 + totW / 2 + 1, y + rowH / 2 + 0.5);
  }
  return top + n * (rowH + 3) + 4;
}
// the scoreboard reads p.card, p.st and p.tot, rebuilt only when the bowler's rolls change (a guest gets a new array with each update)
function cardOf(p) {
  const r = p.rolls;
  if (p.cardOf === r && p.cardN === r.length) return;
  p.cardOf = r; p.cardN = r.length; p.card = scoreCard(r); p.st = frameState(r); p.tot = String(liveTotal(r));
}
function liveTotal(rolls) { const c = scoreCard(rolls); let t = 0; for (const f of c.frames) if (f.total != null) t = f.total; return t; }
function fit(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
// which pins are standing
function drawRackIcon(x, y, s, standing) {
  cardBox(ctx, x - s * 2.7, y - s * 2.3, s * 5.4, s * 4.5, 8);
  for (let i = 0; i < 10; i++) { const [px, py] = SPOTS[i], cx = x + py / 0.1524 * s * 0.55, cy = y + s * 1.35 - (px - L.len) / 0.2639 * s * 0.92; ctx.beginPath(); ctx.arc(cx, cy, s * 0.4, 0, TAU); if (standing[i]) { ctx.fillStyle = '#d8342a'; ctx.fill(); ctx.beginPath(); ctx.arc(cx, cy, s * 0.17, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); } else { ctx.fillStyle = 'rgba(58,36,24,.16)'; ctx.fill(); } }
}
// mid: a bar that grows both ways from its middle. sweet: the part of the swing that suits most balls
function meter(x, y, w, h, v, label, col, mid, sweet) {
  cardBox(ctx, x - 12, y - 25, w + 24, h + 37, 10); ctx.fillStyle = '#e6cfa4'; Art.rr(ctx, x, y, w, h, h / 2); ctx.fill(); if (sweet) { ctx.fillStyle = 'rgba(31,143,138,.45)'; ctx.fillRect(x + w * sweet[0], y, w * (sweet[1] - sweet[0]), h); } ctx.fillStyle = col;
  if (mid) { const c = x + w / 2, e = c + v * w / 2; Art.rr(ctx, Math.min(c, e), y, Math.abs(e - c) + 0.01, h, 2); ctx.fill(); ctx.fillStyle = INK; ctx.fillRect(c - 1, y - 2, 2, h + 4); ctx.beginPath(); ctx.arc(e, y + h / 2, h * 0.75, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke(); } else if (v > 0) { Art.rr(ctx, x, y, Math.max(h, w * v), h, h / 2); ctx.fill(); }
  ctx.fillStyle = INK; ctx.font = `800 13px ${Art.FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y - 12);
}
function banner(text, sub, t, col) { Art.banner(ctx, W, H, text, sub, t, col, 1, 0.36); }
function prompt(text) { Art.prompt(ctx, W, text, H - (isTouch ? 132 : 34)); }
// a short notice in the middle of the screen (online: someone joined, left or paused)
function notice(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H * 0.3;
  ctx.fillStyle = 'rgba(255,210,63,0.95)'; Art.rr(ctx, W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#1a1030'; ctx.fillText(text, W / 2, y);
}
// confetti for strikes and spares
const Confetti = {
  list: [],
  burst(n, cols) { if (this.list.length > 300) return; for (let i = 0; i < n; i++) this.list.push({ x: W / 2 + rnd(-60, 60), y: H * 0.42, vx: rnd(-420, 420), vy: rnd(-520, -120), r: rnd(3, 7), a: rnd(0, TAU), va: rnd(-8, 8), c: cols[i % cols.length], life: rnd(1.2, 2) }); },
  draw(dt) {
    for (const p of this.list) {
      p.vy += 700 * dt; p.vx *= 1 - 0.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.life -= dt;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore();
    }
    this.list = this.list.filter(p => p.life > 0 && p.y < H + 20);
  },
};
