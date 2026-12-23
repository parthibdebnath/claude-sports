// render.js: a painted court by the sea in the last of the sun, on the 3D stage. Palms, a chain fence, two banks of friends watching, and the beach behind. Stage y is minus the game's y
const Fx = Object.assign(puffs3(110, 0.026), { grav: 6 });
let S3 = null;
function buildScene() {
  const G = Geo, S = Stage, put = Place.still, M = o => S.mat(o), T = TEAMS, PI = Math.PI;
  S.scene({
    box: [-LX - 9, -LY - 7, 0, LX + 9, LY + 11, 7], sun: [-0.82, 0.3, 0.5], sunC: '#ffc07a', sunI: 4.2, soft: 1.5, sky: '#5a7fd8', hor: '#ffc9a0', gnd: '#b07a5a', amb: 0.95,
    boxes: [[[-0.82, 0.3, 0.42], 0.35, 0.35, '#ffd9a0', 6]], ao: 0.6, aoR: 0.45, aoH: 1.5, bloom: 0.12, vig: 0.26, sat: 1.14, con: 1.06, tint: [1.03, 1, 0.97], fog: ['#ffd2b0', 40, 260],
  });
  S.clouds = 0.5;
  // sand all round, then the asphalt slab with its painted sweep of colour
  Place.floor('sand', 150, 60, { y: 8, z: -0.12, col: '#fff0d8' }); const slab = G.rrect(LX * 2 + 7, LY * 2 + 5.4, 0.8, 6); put(G.slab(slab, 0.12, 0.03, -0.12), Place.floorMat('concrete', { col: '#d8c8c4' }));
  const acr = c => Place.floorMat('concrete', { col: c, rough: 0.5, bump: 0.002, cast: 0, tile: 1 / 4, clear: 0.12 }), coral = acr('#f58e6c'), teal = acr('#2aa7b8'), navy = acr('#2a3f8f'), sunny = acr('#ffc850'), blush = acr('#ffa98a'), cream = M({ col: '#fff8ea', rough: 0.55, cast: 0 });
  let L = Place.lines(0.003); L.box(-LX - 2.6, -LY - 1.9, LX + 2.6, LY + 1.9); L.done(navy); L = Place.lines(0.006); L.box(-LX, -LY, LX, LY); L.done(coral);
  // waves of the tide run in from the right, a sun rises on the left
  const wave = (k, z, m) => { const p = []; for (let i = 0; i <= 40; i++) { const y = -LY + i / 40 * LY * 2; p.push([k + 1.1 * Math.sin(y * 0.75 + k) + 0.35 * Math.sin(y * 1.9), y]); } p.push([LX, LY], [LX, -LY]); const q = Place.lines(z); q.poly(p.reverse()); q.done(m); }; wave(2.4, 0.009, sunny); wave(3.1, 0.011, teal); wave(6.2, 0.013, navy); wave(7.2, 0.015, teal);
  L = Place.lines(0.009); L.disc(-LX, 0, 9.2, -PI / 2, PI / 2); L.done(blush); L = Place.lines(0.011); L.disc(-LX, 0, 7.9, -PI / 2, PI / 2); L.done(sunny); L = Place.lines(0.013); L.disc(-LX, 0, 6.6, -PI / 2, PI / 2); L.done(coral);
  const W1 = Place.lines(0.019), lw = 0.075; L = Place.lines(0.016); L.box(LX - 5.4, -2.3, LX, 2.3); L.done(sunny); L = Place.lines(0.016); L.box(-LX, -2.3, -LX + 5.4, 2.3); L.done(navy);
  W1.rect(-LX, -LY, LX, LY, lw * 1.4); W1.line(0, -LY, 0, LY, lw); W1.ring(0, 0, 2.2, lw); for (const s of [-1, 1]) { const hx = s * HX, fx = s * (LX - 5.4), a = s > 0 ? PI / 2 : -PI / 2; W1.rect(Math.min(s * LX, fx), -2.3, Math.max(s * LX, fx), 2.3, lw); W1.arc(fx, 0, 1.7, a, a + PI, lw); W1.arc(hx, 0, 1.1, a, a + PI, lw); W1.arc(hx, 0, ARC, a, a + PI, lw); for (const v of [-1, 1]) W1.line(hx, v * ARC, s * LX, v * ARC, lw); } W1.done(cream);
  Place.decal((g, w, h) => { g.translate(w / 2, h / 2); g.fillStyle = '#fff8ea'; g.beginPath(); g.arc(0, -h * 0.02, h * 0.24, PI, 0); g.fill(); g.lineWidth = h * 0.035; g.strokeStyle = '#fff8ea'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = PI + (i + 0.5) / 7 * PI; g.beginPath(); g.moveTo(Math.cos(a) * h * 0.3, Math.sin(a) * h * 0.3 - h * 0.02); g.lineTo(Math.cos(a) * h * 0.4, Math.sin(a) * h * 0.4 - h * 0.02); g.stroke(); } for (let j = 0; j < 3; j++) { g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo((i / 12 - 1) * h * (0.4 - j * 0.07), h * (0.07 + j * 0.09) + Math.sin(i * 0.9) * h * 0.018); g.stroke(); } }, 4, 4, { z: 0.022, px: 512 });
  Place.decal('SUNSETS', 6, 1.1, { x: -7, y: -LY - 0.95, z: 0.01, col: '#ffe27a' }); Place.decal('TIDES', 4.4, 1.1, { x: 7.6, y: -LY - 0.95, z: 0.01, col: '#aee6f4' });
  // a chain fence on posts along the far side and the ends
  const chain = M({ tex: S.tex(128, 128, (g, w) => { g.strokeStyle = '#f0f2f8'; g.lineWidth = 7; g.beginPath(); for (const [a, b, c, d] of [[0, 64, 64, 0], [64, 0, 128, 64], [128, 64, 64, 128], [64, 128, 0, 64]]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); }, null, { clear: 1 }), blend: 1, cast: 0, two: 1, rough: 0.5, metal: 0.4 }), steel = M({ col: '#e8ecf4', metal: 0.75, rough: 0.35 });
  const fy = LY + 7.2, fx = LX + 5.6, fence = (x0, y0, x1, y1, h) => { const l = Math.hypot(x1 - x0, y1 - y0), g = G.make(), n = Math.round(l / 3); [[x0, y0, 0], [x1, y1, 0], [x1, y1, h], [x0, y0, h]].forEach((p, i) => G.vert(g, ...p, 0, -1, 0, i % 3 ? l * 3.4 : 0, i > 1 ? h * 3.4 : 0)); g.i.push(0, 1, 2, 0, 2, 3); G.smooth(g); put(g, chain); const t = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; t.push(G.tube([[x, y, -0.1], [x, y, h + 0.06]], 0.045, 8)); } t.push(G.tube([[x0, y0, h], [x1, y1, h]], 0.035, 8)); put(G.join(t), steel); }; fence(-fx, fy, fx, fy, 3.4); fence(-fx, -1, -fx, fy, 3.4); fence(fx, -1, fx, fy, 3.4);
  // two banks of steps with friends on them, and the score between
  for (const s of [-1, 1]) Place.bowl([[s > 0 ? 11.6 : -3.2, LY + 2.5], [s > 0 ? 3.2 : -11.6, LY + 2.5]], { rows: 5, z0: 0.35, rise: 0.42, run: 0.78, back: 0.1, col: s < 0 ? '#e0684a' : '#2b8f9e', seat: 0, wall: 0, fill: 0.8, gap: 0.7, cols: s < 0 ? ['#ff6a3d', '#ffe27a', '#f7f3ea', '#ffb08a', '#8a2432'] : ['#2f7fe0', '#f4f1ff', '#8fd8ea', '#1d2f7a', '#f7f3ea'], seed: s + 8 });
  S3 = { ball: ball3(0.2, { rough: 0.62, bump: 0.004, rv: 0.2 }, (g, w, h) => { g.fillStyle = '#e0702a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a1416'; g.lineWidth = 11; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); for (const u of [0, 0.5, 1]) { g.moveTo(w * u, 0); g.lineTo(w * u, h); } g.stroke(); for (const u of [0.25, 0.75]) { g.beginPath(); g.ellipse(w * u, h / 2, w * 0.13, h * 0.36, 0, 0, TAU); g.stroke(); } }, (g, w, h) => { const r = Art.rng(3); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 22000; i++) { const v = r() < 0.5 ? 60 : 200; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(r() * w, r() * h, 2.4, 2.4); } }), tr: trail3(12), scr: Place.screen(3.5, 1.75, 768, { glow: 0.12 }), rim: M({ col: '#ff4a22', rough: 0.35, metal: 0.3, clear: 0.6 }), cord: M({ col: '#ffffff', rough: 0.8 }), rimG: S.mesh(G.tube(Array.from({ length: 40 }, (_, i) => [Math.cos(i / 40 * TAU) * 0.42, Math.sin(i / 40 * TAU) * 0.42, 0]), 0.032, 8, true)) };
  S3.scr.show([X.at(0, LY + 3.31, 2.45).rx(PI / 2).copy()]); const wood = M({ col: '#7a4a32', rough: 0.8 }); put(G.box(3.8, 0.12, 2.05, 0.05), wood, [[0, LY + 3.4, 2.45]]); put(G.box(0.14, 0.14, 1.5, 0.02), wood, [[-1.5, LY + 3.42, 0.72], [1.5, LY + 3.42, 0.72]]);
  // the hoops: a pole with padding, an arm, a glass board
  const pole = M({ col: '#26346e', rough: 0.35, clear: 0.7 }), pad = M({ col: '#ffc23f', rough: 0.7 }), glass = M({ col: '#d8f0ff', rough: 0.05, blend: 1, cast: 0, two: 1, spec: 1.6 }), frame = M({ col: '#ffffff', rough: 0.3, clear: 0.6 });
  for (const s of [-1, 1]) { const px = s * (LX + 1.15), bx = s * (HX + 0.62); put(G.tube([[px, 0, 0], [px, 0, 2.6], [px - s * 0.25, 0, 3.3], [bx + s * 0.1, 0, RIM + 0.35]], 0.13, 14), pole); put(G.lathe([[0.27, 0], [0.27, 1.75], [0.22, 1.82], [0, 1.82]], 24), pad, [[px, 0, 0]]); put(G.box(0.9, 0.9, 0.1, 0.03), pole, [[px, 0, 0.05]]); put(G.box(0.03, 1.9, 1.3, 0.01, 1), glass, [[X.at(bx, 0, RIM + 0.35).copy(), '#eaf6ff', -0.62]]); const sq = (hw, z0, z1, w, m, dx) => put(G.tube([[bx + dx, -hw, z0], [bx + dx, hw, z0], [bx + dx, hw, z1], [bx + dx, -hw, z1]], w, 8, true), m); sq(0.95, RIM - 0.3, RIM + 1, 0.045, frame, 0); sq(0.32, RIM + 0.04, RIM + 0.5, 0.025, S3.rim, -s * 0.02); put(G.box(0.24, 0.16, 0.06, 0.01), S3.rim, [[s * (HX + 0.5), 0, RIM]]); }
  // palms, grass tufts, the sea and the far shore
  Place.trees([[-16.5, 13.5, 1.35, 0.4], [-9.4, 15.6, 1.6, 2.6], [-1.6, 16.8, 1.45, 1.2], [6.4, 15.4, 1.7, 0.2], [13.2, 16.4, 1.4, 3], [19.6, 12.6, 1.55, 2.2], [-22, 8, 1.5, 0.9], [23.4, 5.6, 1.4, 3.6], [-27, 15, 1.6, 0], [29, 14, 1.7, 2]], 'palm', { z: -0.1 });
  Place.bushes([[-19.2, 9.6, 1], [-18.4, 3.2, 0.8], [19.8, 1.6, 0.9], [20.6, 9, 1.1], [-13, 17.6, 1.2], [3, 18.6, 1.1], [10.4, 18.2, 0.9]], { cols: ['#7da04a', '#8fb256', '#6a8e44'], z: -0.1 }); Place.rocks([[-20.6, 6.4, 0.7], [21.8, 7.4, 0.9], [15.6, 19, 1.1], [-5.4, 19.6, 0.8]], { col: '#c9a890', z: -0.1 });
  put(G.grid(700, 300, 1, 1), M({ col: '#2f86b8', rough: 0.12, water: 1, clear: 1, cast: 0 }), [[0, 186, -0.3]]); Place.hills(190, 300, 34, '#8a6f9a', { seed: 7, a0: 0.4, a1: 2.6, z: -1 });
  // a bench each, a bag, bottles
  for (const s of [-1, 1]) { put(G.join([G.box(3.4, 0.42, 0.07, 0.02), [G.box(0.08, 0.4, 0.42, 0.01), X.at(-1.4, 0, -0.23).copy()], [G.box(0.08, 0.4, 0.42, 0.01), X.at(1.4, 0, -0.23).copy()]]), wood, [[s * 13.4, LY + 2.4, 0.46]]); put(G.box(0.7, 0.36, 0.34, 0.12), M({ col: s > 0 ? T[1].dark : T[0].dark, rough: 0.8 }), [[s * 12.6, LY + 2.3, 0.16, 1, 0.3]]); put(G.lathe([[0.045, 0], [0.045, 0.17], [0.02, 0.21], [0.02, 0.24], [0, 0.24]], 12), M({ col: '#8fe0ff', rough: 0.15, clear: 1 }), [[s * 13.7, LY + 2.35, 0.5], [s * 13.95, LY + 2.45, 0.5]]); }
}

// ---------- players
const FACES = [['curls', 3, 2, 1], ['short', 0, 1, 0], ['pony', 2, 0, 0], ['bald', 3, 0, 1], ['bun', 1, 3, 0], ['short', 4, 2, 1]], NUMS = ['23', '4', '11', '34', '8', '15'];
const FIG = FACES.map(([style, s, h, band], i) => { const T = TEAMS[i / 3 | 0], f = Art.person({ skin: Art.SKIN[s], hair: Art.HAIR[h], style, band: band ? T.trim : undefined }, { shirt: T.col, arm: 0, bare3: 1, shorts: T.col, sock: '#fff8ea', shoe: i < 3 ? '#fff4e0' : '#ffd23f', short: 0.92, trim: T.trim, num: NUMS[i], numCol: '#fff', second: T.dark, pat: i < 3 ? '' : 'sash', sleeve: 0.12 }, 1.4); f.lo = 74; return f; });
const pose = new Float32Array(20), setPose = (...a) => { for (let i = 0; i < 20; i++) pose[i] = a[i] || 0; }, put = a => { for (let i = 0; i < 20; i++) pose[i] = a[i]; };
function posePlayer(M, P, f, dt, a) {
  const v = Math.hypot(P.vx, P.vy), B = M.ball, O = B.own === P; let rate = 16; f.phase += v * dt * 1.5; f.run = P.z > 0.02 ? 0 : clamp((v - 0.5) / 3, 0, 1); f.hold = 0; f.x = lerp(P.ox, P.x, a); f.y = -lerp(P.oy, P.y, a); f.h = -P.h; f.z = P.z;
  if (P.dunk) { const u = P.dunk / 0.42; setPose(0.1, 0, 0.3, 1.1, 0.15, -0.6, -0.3, 0.2, -1.2, 1.6, 0.6, 1.9, 0.4, u > 0.85 ? 1.9 : 2.7, 0.15, u > 0.85 ? 1.6 : 3, 0, 0, 0, 0); rate = 24; f.run = 0; }
  else if (P.up >= 0) { const u = P.up / RISE; setPose(0, 0, 0, u < 0.2 ? 0.7 : 0.1, 0.1, u < 0.2 ? -0.7 : -0.3, u < 0.2 ? 0.6 : 0, 0.1, u < 0.2 ? -0.8 : -0.4, 1.6 + u, 0.1, 2.7, 0, 1.5 + u, 0.05, 2.9, 0, 0, 0, 0); rate = 20; f.run = 0; }
  else if (P.passT > 0 && !O) { const s = P.z > 0.05; setPose(0.1, 0, 0, 0.2, 0.15, -0.2, -0.1, 0.15, -0.3, s ? 2.3 : 1.5, 0.1, s ? 2.4 : 1.55, 0, s ? 2.6 : 1.5, 0.05, s ? 2 : 1.55, 0, 0, 0, 0); f.hold = 1; rate = 26; }
  else if (P.z > 0.05) { setPose(0, 0, 0, 0.3, 0.2, -0.6, -0.1, 0.2, -0.7, 2.9, 0.2, 3, 0.1, 2.9, 0.2, 3, 0.1, 0, 0, 0); rate = 22; }
  else if (M.phase === 'basket' && P.team === M.goalT && M.pt < 0.9 || M.phase === 'over' && P.team === M.winner) { put(Art.POSE.cheer); f.hold = 1; f.run *= 0.4; }
  else if (M.phase === 'over' || M.phase === 'basket' && f.run < 0.2) put(Art.POSE.sad);
  else if (P.reachT > 0) { setPose(0.6, 0, 0.3, 0.7, 0.3, -0.3, -0.2, 0.3, -0.7, 0.7, 0.6, 0.9, 0.3, 1.5, 0.1, 1.5, 0, 0, 0, 0); f.hold = 1; rate = 26; }
  else if (O) { const b = clamp((B.z - 0.2) / 0.9, 0, 1); setPose(0.35, 0, 0, 0.6, 0.25, -0.35, 0.45, 0.25, -0.5, 0.7, 0.7, 1.3, 0.3, 0.35 + b * 0.35, 0.3, 0.75 + b * 0.75, 0.1, 0, 0, 0); f.hold = 1; rate = 24; }
  else if (P.team !== M.off && B.own && far(P, B) < 5) { const q = Math.sin(M.t * 5 + P.i * 2) * 0.2; setPose(0.35, 0, 0, 0.7, 0.4, -0.35, 0.7, 0.4, -0.35, 1, 1 + q, 1.6, 0.8, 1, 1 - q, 1.6, 0.8, 0, 0, 0); f.hold = 1; }
  else setPose(0.25, 0, 0, 0.4, 0.2, -0.25, 0.3, 0.2, -0.3, 0.7, 0.3, 1.5, 0, 0.7, 0.3, 1.5, 0, 0, 0, 0);
  f.mood = M.phase === 'over' || M.phase === 'basket' && M.pt < 1.2 ? (P.team === (M.phase === 'over' ? M.winner : M.goalT) ? 1 : 3) : P.up >= 0 || P.dunk || P.z > 0.05 ? 2 : 0; f.ex = B.x; f.ey = -B.y; f.pose = pose; Art.solve(f, dt, rate);
}
// ---------- the hoops: rim and net move, the rest stands
let netT = [9, 9], rimT = [9, 9];
function drawHoop(s) {
  const q = s > 0 ? 0 : 1, t = rimT[q], dip = t < 0.6 ? Math.sin(t * 26) * 0.11 * (1 - t / 0.6) : 0, n = netT[q], u = n < 0.8 ? 1 - n / 0.8 : 0, sw = Math.sin(n * 18) * u * 0.14, len = 0.62 + Math.sin(n * 13) * u * 0.3, x = s * HX, z = RIM + dip * 0.6, S = Stage; X.at(x, 0, z).ry(-dip * s * 1.4); S.putX(S3.rimG, S3.rim);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) for (const e of [0.5, -0.5]) { const r0 = 0.41 - 0.17 * Math.sqrt(j / 4) + (u && j < 3 ? Math.sin(n * 20 - j) * u * 0.05 : 0), r1 = 0.41 - 0.17 * Math.sqrt((j + 1) / 4), a = (i + j * 0.5) / 10 * TAU, b = (i + j * 0.5 + e) / 10 * TAU, k0 = j / 4, k1 = (j + 1) / 4; S.cord(S3.cord, 0.0095, x + Math.cos(a) * r0 + sw * k0 * k0, Math.sin(a) * r0, z - 0.02 - len * k0, x + Math.cos(b) * r1 + sw * k1 * k1, Math.sin(b) * r1, z - 0.02 - len * k1); }
}
// ---------- the frame
function camera(M, dt, snap, x) {
  const tall = H > W, w = tall ? 11.5 : 21, pitch = tall ? 0.72 : 0.42, fov = 28, d = Math.max(Eye.dist(w, 11, pitch, fov), 16), lim = Math.max(0, LX + 1 - w * 0.42), hot = M.phase === 'basket' || M.pl.some(P => P.dunk > 0); if (hot && snap) snap = true;
  if (UI.screen === 'title') { const t = Eye.t * 0.12; Eye.shot({ x: 7.2, y: 1, z: 2.1, d: 12.5, pitch: 0.06 + 0.02 * Math.sin(t), yaw: 0.62 + 0.12 * Math.sin(t * 0.8), fov: 42, ease: 1, sx: tall ? 0 : 0.3, sy: -0.05 }, dt || 0.001, snap); return; }
  const lead = M.off >= 0 && M.phase === 'live' ? dirOf(M.off) * 1.6 : 0; Eye.shot({ x: clamp(x + lead, -lim, lim), y: 0.6, z: 1.3, d: hot ? d * 0.82 : d, pitch, yaw: clamp((x + lead) * 0.012, -0.13, 0.13), fov, ease: 3, slow: 2, sy: tall ? 0.06 : -0.03 }, dt, snap);
}
function drawScene(G, dt) {
  const M = G.m || G.demo, a = G.m && M.phase === 'over' ? 0 : G.st.alpha, B = M.ball, S = Stage, x = lerp(B.ox, B.x, a), y = -lerp(B.oy, B.y, a), z = lerp(B.oz, B.z, a), F = B.fly; camera(M, dt, G.fresh, x); G.fresh = false; for (const q of [0, 1]) { netT[q] += dt; rimT[q] += dt; }
  S.cheer = M.phase === 'basket' ? 1 : Math.max(0, S.cheer - (dt || 0) * 0.7);
  for (let i = 0; i < 6; i++) { const P = M.pl[i], f = FIG[i]; posePlayer(M, P, f, dt || (G.first ? 1 : 0), a); Cast.draw(f); } G.first = false; underfoot(M, a);
  for (const c of M.ctl) if (c.cur && B.own === c.cur && c.tgt && c.cur.up < 0 && !c.cur.dunk) { S.ring(c.tgt.x, -c.tgt.y, 0.025, 0.55, 0.05, '#ffffff', 0.9); S.ring(c.tgt.x, -c.tgt.y, 0.025, 0.4, 0.03, PCOL[c.n - 1], 0.9); }
  S3.ball.draw(x, y, z, dt, !!F, -1.4); if (dt) F && F.kind === 'shot' ? S3.tr.add(x, y, z) : S3.tr.cut(); S3.tr.draw(0.2, '#ffd27a', 0.7); drawHoop(1); drawHoop(-1); Fx.draw3();
  const n = Math.max(0, Math.ceil(M.shot)); S3.scr.paint([M.score, G.m ? clockOf(M) : '', G.m ? n : 0, M.phase === 'basket'].join(), (g, w, h) => {
    g.fillStyle = '#16243f'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; const box = (x, y, bw, bh, s, c, z) => { g.fillStyle = '#0c1526'; g.beginPath(); g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 14); g.fill(); g.fillStyle = c; g.font = `900 ${z}px ${Art.FONT}`; g.fillText(s, x, y + z * 0.05); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - bw / 2, y - 2, bw, 4); };
    if (!G.m) { g.fillStyle = '#ffe27a'; g.font = `italic 900 ${h * 0.24}px ${Art.FONT}`; g.fillText('BASKETBALL', w / 2, h * 0.36, w * 0.9); g.fillStyle = '#fff8ea'; g.font = `700 ${h * 0.13}px ${Art.FONT}`; g.fillText('THREE ON THREE', w / 2, h * 0.66); return; }
    for (const t of [0, 1]) { g.fillStyle = [TEAMS[0].col, '#63b2ff'][t]; g.font = `800 ${h * 0.13}px ${Art.FONT}`; g.fillText(G.names[t].toUpperCase(), w * (t ? 0.77 : 0.23), h * 0.13, w * 0.4); box(w * (t ? 0.77 : 0.23), h * 0.46, w * 0.36, h * 0.46, M.score[t], '#fff8ea', h * 0.42); } box(w / 2, h * 0.85, w * 0.34, h * 0.22, clockOf(M), '#ffe27a', h * 0.18);
  });
}
const clockOf = M => { const s = Math.ceil(Math.max(0, M.clock)); if (s !== clockN) { clockN = s; clockS = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); } return clockS; };
let clockN = -1, clockS = '';
const SHOTS = Array.from({ length: 20 }, (_, i) => 'SHOT ' + i);
function hud(G) {
  const M = G.m, a = G.st.alpha, two = M.ctl.length > 1, k = Cam.k; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue; const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a); proj(x, y, P.z + 2.95); marker(c, PT[0], PT[1], M.t, two);
    // the shot meter beside the shooter: the green part is the moment to let go
    if (P.up >= 0) { const h = Math.max(56, k * 1.9), w = Math.max(9, k * 0.24); proj(x, y, 1.6); const X = PT[0] + Math.max(26, k * 0.8) * (P.team ? 1 : -1) - w / 2, Y = PT[1] - h / 2; Art.plate(ctx, X - 4, Y - 4, w + 8, h + 8, '', 6); const at = t => Y + h * (1 - t / RISE); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(X, Y, w, h); ctx.fillStyle = '#ffd23f'; ctx.fillRect(X, at(SWEET + 0.13), w, at(SWEET - 0.13) - at(SWEET + 0.13)); ctx.fillStyle = '#5de05a'; ctx.fillRect(X, at(SWEET + 0.05), w, at(SWEET - 0.05) - at(SWEET + 0.05)); const q = at(Math.min(RISE, P.up)); ctx.fillStyle = Art.OUT; ctx.fillRect(X - 6, q - 3.5, w + 12, 7); ctx.fillStyle = '#fff'; ctx.fillRect(X - 5, q - 2, w + 10, 4); }
  }
  clockOf(M);
  const n = Math.max(0, Math.ceil(M.shot)), y = scoreboard(G.names, [TEAMS[0].col, TEAMS[1].col], M.score, clockS, M.phase === 'live' ? M.off : -1, M.phase === 'live' && M.ball.own && n < 11 ? SHOTS[n] : M.ot ? 'OVERTIME' : 'SHOT CLOCK 15');
  if (M.phase === 'live' && M.ball.own && M.shot < 5.5) Art.txt(ctx, NUM[n], W / 2, y + 30, 34, '#ff5a5a', 'center', true, 900);
  if (G.banner) Art.banner(ctx, W, H, G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 4, 0, 1)); else if (G.help && M.shot > 5.5) Art.prompt(ctx, W, G.help, y + 26);
}
