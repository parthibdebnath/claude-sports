// render.js: a palm house on a bright morning, on the 3D stage: a marble table, a carved chess set, and the CPU player on the other side of it, who moves the pieces by hand
// Board places are in squares of Q metres round the middle of the board, x to the right and y away from White. View.ang turns the board on the table (0, or half a turn for Black)
// SETTINGS.view 1 looks straight down and shows the flat lichess set instead, on the 2D canvas over the same board

let cv, ctx, W = 0, H = 0, DPR = 1, S3 = null;
const FONT = 'Rubik, system-ui, sans-serif', INK = '#17352a', CREAM = '#fff6e2', LEAF = '#1f5a43', BRASS = '#e2b04a', ROSE = '#e2557a';
const THEMES = [
  { name: 'Walnut', light: '#dfb780', dark: '#8a5230', frame: '#5a3420', grain: 1 },
  { name: 'Club green', light: '#e2d9b4', dark: '#4f7f4c', frame: '#4a3020', grain: 0.5 },
  { name: 'Slate', light: '#c4ccd6', dark: '#5f7089', frame: '#2c3440', grain: 0.25 },
];
const Q = 0.07, TZ = 0.74, TOP = TZ + 0.034, SEAT = 0.62, TALL = [0, 0.74, 0.98, 1.08, 0.86, 1.22, 1.32], SIDE_W = '#fff1d4', SIDE_B = '#3a2932';
// L: the layout. q: the size of a square in the middle of the board on screen, bx, by, S: about where the board is. land: landscape with a side panel.
// cards: the two player cards [bottom, top]. list: the move list box (landscape only). tools: where the Undo and Hint buttons go. pad: the margins the board must fit into
const L = { bx: 0, by: 0, S: 0, q: 50, land: true, cards: [null, null], list: null, tools: { x: 0, y: 0 }, pad: [0, 0, 0, 0], cam: null };
const View = { dirty: true, flip: false, ang: 0, shot: '', up: 0, upSq: -1 }, Cam = { sh: 0 };

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); if (Stage.open(cv)) build(); resize(); addEventListener('resize', resize); loadPieces();
  if (document.fonts) document.fonts.ready.then(() => { if (S3) S3.boardT.paint(); View.dirty = true; Loop.poke(); });
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; if (Stage.ready) Stage.resize(); layout(); Eye.on = false; View.dirty = true; }
const flat = () => SETTINGS.view === 1;
function layout() {
  const compact = Math.min(W, H) < 520, pad = compact ? 8 : 16, cardH = compact ? 50 : 62, toolsH = 48;
  L.land = W > H * 1.15;
  if (L.land) {
    const w = clamp(W * 0.25, 200, 320), px = W - w - pad, py = Math.max(60, pad);
    L.cards[1] = { x: px, y: py, w, h: cardH }; L.cards[0] = { x: px, y: H - pad - toolsH - 8 - cardH, w, h: cardH };
    L.list = { x: px, y: py + cardH + 10, w, h: Math.max(0, L.cards[0].y - 10 - (py + cardH + 10)) }; L.tools = { x: px, y: H - pad - toolsH + 4, w };
    L.pad = [pad, flat() ? pad : compact ? 6 : 14, w + 2 * pad, compact ? 6 : 14];
  } else {
    const w = Math.min(W - 2 * pad, 520), x = (W - w) / 2;
    L.cards[1] = { x, y: 58, w, h: cardH }; L.tools = { x, y: H - pad - toolsH + 2, w }; L.cards[0] = { x, y: H - pad - toolsH - 8 - cardH, w, h: cardH }; L.list = null;
    L.pad = [pad, 58 + cardH + 10, pad, H - L.cards[0].y + 12];
  }
  if (!Stage.ready) return;
  // the board, the tallest pieces on its far side, in a wide window the taken pieces beside it, on a tall one the opponent
  const e = 4.42 * Q, x = L.land && W / H > 1.45 && !flat() ? 6.2 * Q : e, pts = [[-e, -e, TZ], [e, -e, TZ], [-e, e, TZ], [e, e, TZ]];
  if (!flat()) { for (const s of [-1, 1]) pts.push([s * 3.5 * Q, 3.5 * Q, TOP + 1.3 * Q]); pts.push([-x, 0, TZ], [x, 0, TZ]); if (!L.land) pts.push([0, SEAT, 1.36]); }
  const pitch = flat() ? 1.5 : L.land ? 0.88 : 0.86, fov = flat() ? 22 : 27, at = [0, L.land || flat() ? 0 : 0.12, TZ], d = Stage.fit(pts, pitch, 0, fov, ...L.pad, at);
  L.cam = { x: 0, y: at[1], z: TZ, d, pitch, yaw: 0, fov, sx: Stage.shift[0], sy: Stage.shift[1] };
  if (Eye.on) camera(Game, 0); measure();
}
function measure() { Stage.on(0, 0, TOP); L.q = SP.k * Q; Stage.on(-4 * Q, 0, TOP); L.bx = SP.x; Stage.on(4 * Q, 0, TOP); L.S = SP.x - L.bx; Stage.on(0, 4 * Q, TOP); L.by = SP.y; }
// where a square is on the table (metres): BX, BY. a: how far the board is turned
let BX = 0, BY = 0; const turn = () => View.flip ? Math.PI : 0;
function spot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); BX = (x * c - y * s) * Q; BY = (x * s + y * c) * Q; }
const place = (s, a = View.ang) => spot((s & 7) - 3.5, (s >> 4) - 3.5, a);
// the screen position (CSS px) of a square: SX + q / 2 and SY + q / 2 are its middle
let SX = 0, SY = 0;
function sqXY(s) { place(s, turn()); Stage.on(BX, BY, TOP); SX = SP.x - L.q / 2; SY = SP.y - L.q / 2; }
// the square under a point, -1 off the board. A piece stands in front of the squares behind it, so a press on its head means that piece,
// unless the square behind is where the piece in hand can go. floor: only the squares count (a piece being put down)
function sqAt(x, y, floor) {
  Stage.ground(x, y, TOP); const a = -turn(), gx = (GP.x * Math.cos(a) - GP.y * Math.sin(a)) / Q + 4, gy = (GP.x * Math.sin(a) + GP.y * Math.cos(a)) / Q + 4, f = Math.floor(gx), r = Math.floor(gy), g = f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 16 + f;
  if (floor || flat()) return g; const p = Game.pos, goal = s => Game.sel >= 0 && Game.targets.some(m => Eng.mTo(m) === s); let hit = -1, near = 0;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; } const pc = p.b[s]; if (!pc) continue; place(s, turn()); Stage.on(BX, BY, TOP); const x0 = SP.x, y0 = SP.y, k = SP.k; Stage.on(BX, BY, TOP + TALL[pc & 7] * Q * 0.78); const dx = SP.x - x0, dy = SP.y - y0, t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if (Math.hypot(x - x0 - dx * t, y - y0 - dy * t) < k * Q * (0.32 - 0.12 * t) && k > near) { near = k; hit = s; }
  }
  if (hit >= 0 && goal(hit)) return hit; if (g >= 0 && p.b[g] && (p.b[g] >> 3) === p.side && Math.hypot(gx - f - 0.5, gy - r - 0.5) < 0.24) return g;   // right on the foot of a piece
  if (g >= 0 && goal(g)) return g; return hit >= 0 && (p.b[hit] >> 3) === p.side ? hit : g;
}

// ---------- the palm house
function build() {
  const S = Stage, G = Geo, M = o => S.mat(o), put = Place.still, r = Art.rng(21), PI = Math.PI, box = (w, d, h, q = 0.01) => G.box(w, d, h, q), up = (x, y, z, a = 0) => X.at(x, y, z).rz(a).rx(PI / 2).copy();
  S.scene({
    box: [-3.4, -2.6, -0.2, 3.4, 4.8, 3.2], sun: [-0.52, 0.42, 0.9], sunC: '#fff0cc', sunI: 2.7, soft: 1.5, sky: '#eef4ff', hor: '#fff2dc', gnd: '#a89070', amb: 0.72, back: '#dff0e4',
    boxes: [[[-0.4, 0.7, 0.7], 0.5, 0.5, '#ffffff', 4.5], [[0.8, 0.3, 0.6], 0.4, 0.5, '#e8f8ff', 2.6], [[0, -0.6, 0.9], 0.6, 0.3, '#fff6e0', 1.6], [[-1, 0, 0.3], 0.5, 0.3, '#d8f0c8', 1.4]],
    lamps: [], ao: 0.8, aoR: 0.12, aoH: 0.5, bloom: 0.1, vig: 0.2, sat: 1.1, con: 1.05, exp: 0.98, fog: ['#e6f4e4', 9, 40], stars: 0,
  }); S.clouds = 0.25;
  const iron = M({ col: '#f4f6ee', rough: 0.4, clear: 0.4 }), green = M({ col: '#1f5a43', rough: 0.35, clear: 0.6 }), brass = M({ col: '#e0b050', metal: 1, rough: 0.24 }), terra = M({ col: '#c9704a', rough: 0.8 }), soil = M({ col: '#3a261c', rough: 1 });
  // tiles with a star in each, cream, green and rust
  const tile = M({ rough: 0.32, clear: 0.35, tex: S.tex(1024, 1024, (g, w) => {
    const n = 4, q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.save(); g.translate((i + 0.5) * q, (j + 0.5) * q); g.fillStyle = Art.mix('#ead9b8', '#e2cfaa', r()); g.fillRect(-q / 2, -q / 2, q, q);
      for (let k = 0; k < 4; k++) { g.rotate(PI / 2); g.fillStyle = '#8fae94'; g.beginPath(); g.moveTo(-q / 2, -q / 2); g.lineTo(-q * 0.18, -q / 2); g.quadraticCurveTo(-q * 0.2, -q * 0.2, -q / 2, -q * 0.18); g.fill(); g.fillStyle = '#c98f6c'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(q * 0.09, -q * 0.16, 0, -q * 0.36); g.quadraticCurveTo(-q * 0.09, -q * 0.16, 0, 0); g.fill(); }
      g.rotate(PI / 4); for (let k = 0; k < 4; k++) { g.rotate(PI / 2); g.fillStyle = '#d9b878'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(q * 0.05, -q * 0.12, 0, -q * 0.25); g.quadraticCurveTo(-q * 0.05, -q * 0.12, 0, 0); g.fill(); }
      g.fillStyle = '#f2e8d0'; g.beginPath(); g.arc(0, 0, q * 0.045, 0, TAU); g.fill(); g.restore(); g.strokeStyle = 'rgba(70,60,40,.5)'; g.lineWidth = 3; g.strokeRect(i * q, j * q, q, q);
    }
  }) }); tile.tile = tile.tileY = 6; put(G.move(G.grid(10, 10, 6, 6), X.at(0, 1, 0).copy()), tile);
  // glass walls on a low brick wall: white iron, round heads. Outside, a park in the sun
  const out = S.tex(2048, 700, (g, w, h) => {
    g.fillStyle = Art.grad(g, 0, 0, 0, h, '#9fdcf4', '#e2f6f2', '#fff8dc'); g.fillRect(0, 0, w, h); const q = Art.rng(8);
    for (let i = 0; i < 9; i++) { const x = q() * w, y = h * (0.1 + q() * 0.25); g.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(x + (k - 3) * 40, y + q() * 14, 50, 20 + q() * 16, 0, 0, TAU); g.fill(); } }
    for (const [c, y, s] of [['#cfe6cc', 0.7, 44], ['#a9d3a4', 0.77, 52], ['#7fba82', 0.85, 58], ['#5ba068', 0.94, 50]]) { g.fillStyle = c; for (let x = -60; x < w + 60; x += s * 0.7) { g.beginPath(); g.arc(x, h * y + q() * 46, s * (0.7 + q() * 0.6), 0, TAU); g.fill(); } g.fillRect(0, h * y + 40, w, h); }
  }, null, { edge: 1 });
  const outM = M({ flat: 1, glow: 0.3, cast: 0, tex: out }); put(G.grid(18, 6), outM, [[up(0, 6.4, 2.6)], [up(-7.4, 1, 2.6, PI / 2)], [up(7.4, 1, 2.6, -PI / 2)]]);
  const bars = [], sills = [], heads = [], BR = 4.6, arch = G.tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * PI) * 0.6, 0, Math.sin(i / 12 * PI) * 0.6]), 0.022, 6);
  for (let i = -4; i <= 4; i++) { bars.push([i * 1.2, BR, 1.85]); if (i < 4) heads.push([i * 1.2 + 0.6, BR, 2.35]); } for (const s of [-1, 1]) for (let j = 0; j <= 6; j++) { bars.push([s * 4.8, BR - j * 1.2, 1.85]); if (j < 6) heads.push([s * 4.8, BR - j * 1.2 - 0.6, 2.35, 1, PI / 2]); }
  put(box(0.055, 0.055, 2.7), iron, bars); put(arch, iron, heads); const thin = []; for (let i = -4; i < 4; i++) for (const o of [0.4, 0.8]) thin.push([i * 1.2 + o, BR, 1.55]); for (const s of [-1, 1]) for (let j = 0; j < 6; j++) for (const o of [0.4, 0.8]) thin.push([s * 4.8, BR - j * 1.2 - o, 1.55]); put(box(0.018, 0.018, 2), iron, thin);
  for (const z of [1.15, 1.75, 2.35, 3.2]) { put(box(9.6, 0.03, z > 3 ? 0.12 : 0.025), iron, [[0, BR, z]]); put(box(0.03, 7.4, z > 3 ? 0.12 : 0.025), iron, [[-4.8, 1, z], [4.8, 1, z]]); }
  const brick = M({ rough: 0.85, bump: 0.004, tex: S.tex(512, 256, (g, w, h) => { g.fillStyle = '#d8c8b0'; g.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 8; i++) { g.fillStyle = Art.mix('#b8603f', '#d58a60', r()); g.fillRect(i * 64 + (j & 1) * 32 + 2, j * 32 + 2, 60, 28); } }) }); put(G.grid(9.6, 0.55), Object.assign(brick, { tile: 8, tileY: 1 }), [[up(0, BR - 0.09, 0.27)]]); put(G.grid(7.4, 0.55), brick, [[up(-4.7, 1, 0.27, PI / 2)], [up(4.7, 1, 0.27, -PI / 2)]]); put(box(9.7, 0.26, 0.06, 0.02), M({ col: '#f0e6d4', rough: 0.5 }), [[0, BR - 0.04, 0.57]]); put(box(0.26, 7.4, 0.06, 0.02), M({ col: '#f0e6d4', rough: 0.5 }), [[-4.75, 1, 0.57], [4.75, 1, 0.57]]);
  const rib = G.tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * PI) * 4.8, 0, Math.sin(i / 24 * PI) * 2]), 0.035, 6); put(rib, iron, [0, 1, 2, 3, 4].map(j => [0, BR - j * 1.2, 3.2])); put(box(0.03, 7.4, 0.03), iron, [0.5, 1, 1.5, 2.1, 2.64].map(a => [Math.cos(a) * 4.8, 1, 3.2 + Math.sin(a) * 2]));
  // leaves. frond: a palm's, blade: a banana's
  const V3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], frond = (n, droop) => { const g = G.make(), at = t => [0, t * (1 - droop * 0.32 * t), 0.42 * Math.sin(t * 1.9) - droop * t * t * 0.62]; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = 0.16 + 0.84 * i / n, P = at(t), l = 0.44 * Math.sin(PI * (0.14 + 0.8 * t)) + 0.05, w = 0.022, a = 0.5 + 0.35 * (1 - t), D = [s * Math.sin(a + 0.35), Math.cos(a + 0.35), -0.3], o = g.p.length / 3, mid = V3(P, D, l * 0.45), tip = V3(P, D, l); tip[2] -= l * 0.25; mid[2] += 0.02; for (const [q, k] of [[P, 0.3], [mid, 1], [tip, 0]]) for (const e of [-1, 1]) G.vert(g, q[0], q[1] + e * w * k, q[2] + (e > 0 ? 0.008 * k : 0), -s * 0.25, 0.1, 0.95, 0.5, 0.5); G.quads(g, o, 1, 2); } return G.join([[g, null, '#ffffff'], [G.tube(Array.from({ length: 10 }, (_, i) => at(i / 9)), u => 0.013 * (1.1 - u), 6), null, '#b8c878']]); };
  const blade = (() => { const g = G.make(), n = 14; for (let j = 0; j <= n; j++) for (let i = 0; i <= 4; i++) { const t = j / n, w = 0.17 * Math.pow(Math.sin(PI * Math.min(0.98, 0.06 + t * 0.94)), 0.6) * (1 - 0.1 * Math.sin(t * 40)), u = (i - 2) / 2, y = t * (1 - 0.3 * t), z = 0.55 * Math.sin(t * 2) - t * t * 0.5 + Math.abs(u) * w * 0.35; G.vert(g, u * w, y, z, -u * 0.4, 0, 1, i / 4, t); g.c.splice(g.c.length - 3, 3, ...(i === 2 ? [1.5, 1.5, 1.1] : [1, 1, 1])); } G.quads(g, 0, 4, n); return G.smooth(g); })();
  const leafM = M({ rough: 0.42, sheen: 0.5, two: 1, sway: 0.012 }), F1 = [], F2 = [], F3 = [], greens = ['#4fa35c', '#3a8c50', '#68b85e', '#2f7a4c'];
  const palm = (x, y, z, s, n) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), t = i / n; (t < 0.55 ? F1 : F2).push([X.at(x, y, z).rz(a).rx(0.95 - t * 1.05).sc(s * (0.85 + r() * 0.3)).copy(), greens[r() * 4 | 0]]); } }, banana = (x, y, z, s, n) => { for (let i = 0; i < n; i++) F3.push([X.at(x, y, z).rz(i * 2.4 + r()).rx(0.75 - (i / n) * 0.9).sc(s * (0.8 + r() * 0.4)).copy(), greens[r() * 4 | 0]]); };
  const trunk = [], pots = [], POT = G.lathe([[0.17, 0], [0.26, 0.4], [0.3, 0.4], [0.3, 0.47], [0.26, 0.47], [0.25, 0.42]], 28);
  for (const [x, y, s, h] of [[-2.35, 2.9, 1.5, 1.25], [2.5, 3.2, 1.6, 1.45], [-3.9, 0.7, 1.4, 1.1], [3.95, 0.9, 1.4, 1.3], [0.75, 4.0, 1.1, 0.9]]) { pots.push([x, y, 0, s > 1.2 ? 1.25 : 1]); trunk.push([x, y, 0.42, [1, 1, h]]); palm(x, y, 0.42 + h, s, 17); }
  for (const [x, y, s] of [[-1.35, 3.75, 1.25], [3.6, 3.9, 1.5], [-3.7, 3.8, 1.5], [1.75, 2.1, 0.75], [-1.75, 1.75, 0.7], [-3.6, 2.2, 1.1], [3.7, 2.4, 1.1]]) { pots.push([x, y, 0, s > 1 ? 1 : 0.72]); banana(x, y, s > 1 ? 0.4 : 0.3, s, s > 1 ? 13 : 11); }
  put(POT, terra, pots.filter((_, i) => i % 3 !== 1)); put(POT, M({ col: '#f2ead8', rough: 0.3, clear: 0.7 }), pots.filter((_, i) => i % 3 === 1)); put(G.disc(0.25, 20), soil, pots.map(q => [q[0], q[1], 0.43 * q[3], q[3]])); put(G.lathe([[0.075, 0], [0.055, 0.5], [0.06, 0.9], [0.09, 1.02]], 12), M({ col: '#8a6a4a', rough: 0.9 }), trunk);
  put(frond(17, 1.25), leafM, F1); put(frond(17, 0.6), leafM, F2); put(blade, leafM, F3);
  // baskets hanging from the ribs, with flowers falling out of them, and a pink climber along the back
  const fl = [], vines = [], bas = [[-1.7, 2.2, 2.35], [1.55, 2.6, 2.45], [-3.4, 1.4, 2.5], [3.3, 1.2, 2.5]]; put(G.lathe([[0, -0.16], [0.12, -0.13], [0.19, 0], [0.17, 0]], 20), M({ col: '#a87a4a', rough: 0.9 }), bas); put(box(0.008, 0.008, 1.6, 0), iron, bas.map(q => [q[0], q[1], q[2] + 0.8]));
  for (const [x, y, z] of bas) for (let i = 0; i < 80; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.24, k = r(); fl.push([x + Math.cos(a) * d, y + Math.sin(a) * d, z + 0.08 - (d > 0.17 ? k * 0.34 : -0.06 * r()), 0.018 + r() * 0.018, 0, i % 3 ? ['#4f9a58', '#6cb860'][i & 1] : ['#ff8ab0', '#ffd46a', '#ffffff'][r() * 3 | 0]]); }
  for (let i = 0; i < 640; i++) { const u = r(), x = -4.6 + u * 9.2, y = BR - 0.05 - r() * 0.2, dr = Math.pow(r(), 2) * (0.35 + 0.5 * Math.abs(Math.sin(x * 1.7 + 1))); vines.push([x, y, 3.24 - dr, 0.03 + r() * 0.035, 0, i % 5 < 2 ? ['#3f8a50', '#5aa85a'][i & 1] : ['#e8508a', '#f07aa8', '#d83a78'][r() * 3 | 0]]); } put(G.ball(6), M({ rough: 0.7, sheen: 0.4 }), fl.concat(vines));
  // the table: marble with a brass edge on green iron
  const marble = M({ rough: 0.14, clear: 0.6, tex: S.tex(1024, 1024, (g, w, h) => { g.fillStyle = '#4f8570'; g.fillRect(0, 0, w, h); const q = Art.rng(5); for (let i = 0; i < 90; i++) { const x = q() * w, y = q() * h, R_ = 40 + q() * 130, s = g.createRadialGradient(x, y, 0, x, y, R_), c = i & 1 ? '30,72,58' : '120,170,146'; s.addColorStop(0, `rgba(${c},.4)`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.fillRect(x - R_, y - R_, R_ * 2, R_ * 2); } for (let i = 0; i < 34; i++) { let x = q() * w, y = q() * h, a = 0.7 + q() * 0.5; g.strokeStyle = `rgba(${i % 4 ? '222,240,226' : '20,54,42'},${0.12 + q() * 0.3})`; g.lineWidth = 1 + q() * 5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (q() - 0.5) * 0.8; x += Math.cos(a) * 40; y += Math.sin(a) * 40; g.lineTo(x, y); } g.stroke(); } }) });
  const tableO = G.rrect(1.36, 0.94, 0.2, 10); { const o = 0.5 / 0.7, g = G.move(G.slab(tableO.map(p => [p[0] + o, p[1] + o]), 0.03, 0.006, TZ - 0.03), X.at(-o, -o, 0).copy()); marble.tile = marble.tileY = 0.7; put(g, marble); } put(G.sweep(tableO, [[-0.004, TZ - 0.036], [0.008, TZ - 0.03], [0.008, TZ - 0.006], [-0.002, TZ - 0.002]]), brass);
  put(box(1.0, 0.6, 0.03), green, [[0, 0, TZ - 0.06]]); put(G.join([G.lathe([[0.05, 0.1], [0.035, 0.3], [0.05, 0.42], [0.03, 0.5], [0.06, 0.68]], 16), ...[0, 1, 2, 3].map(k => [G.tube([[0, 0, 0.16], [0.18, 0, 0.2], [0.32, 0, 0.09], [0.4, 0, 0.02], [0.46, 0, 0.03]], 0.018, 8), X.at(0, 0, 0).rz(k * PI / 2 + PI / 4).copy()])]), green, [[-0.3, 0, 0], [0.3, 0, 0]]);
  // the other chair
  put(G.join([[G.slab(G.rrect(0.44, 0.42, 0.16, 8), 0.05, 0.015, 0.42), X.at(0, SEAT + 0.06, 0).copy()]]), M({ col: '#e2557a', rough: 0.8, sheen: 0.4 })); put(G.join([G.tube([[-0.2, SEAT + 0.26, 0], [-0.21, SEAT + 0.26, 0.5], [-0.2, SEAT + 0.3, 0.9], [-0.1, SEAT + 0.32, 1.04], [0.1, SEAT + 0.32, 1.04], [0.2, SEAT + 0.3, 0.9], [0.21, SEAT + 0.26, 0.5], [0.2, SEAT + 0.26, 0]], 0.014, 8), G.tube([[-0.19, SEAT - 0.12, 0], [-0.19, SEAT - 0.12, 0.42]], 0.013, 8), G.tube([[0.19, SEAT - 0.12, 0], [0.19, SEAT - 0.12, 0.42]], 0.013, 8), ...[-0.1, 0, 0.1].map(x => G.tube([[x, SEAT + 0.28, 0.45], [x * 1.3, SEAT + 0.3, 0.75], [x * 0.6, SEAT + 0.32, 1.03]], 0.008, 6))]), iron);
  // a cup of tea, a sprig in a glass and a pencil on the scoresheet
  put(G.lathe([[0, 0.004], [0.05, 0.004], [0.075, 0.012], [0.07, 0.014], [0.03, 0.008]], 30), iron, [[-0.55, 0.3, TZ]]); put(G.join([G.lathe([[0.022, 0.01], [0.036, 0.03], [0.044, 0.062], [0.041, 0.062], [0.034, 0.034], [0, 0.02]], 28), G.tube(Array.from({ length: 9 }, (_, i) => [0.04 + Math.sin(i / 8 * PI) * 0.024, 0, 0.022 + i / 8 * 0.032]), 0.0045, 6)]), M({ col: '#fdf8ee', rough: 0.18, clear: 1 }), [[-0.55, 0.3, TZ]]); put(G.disc(0.039, 24), M({ col: '#a8501e', rough: 0.08, clear: 1 }), [[-0.55, 0.3, TZ + 0.053]]);
  put(G.lathe([[0, 0], [0.03, 0.002], [0.034, 0.05], [0.02, 0.09], [0.024, 0.11]], 20), M({ col: '#bfe6dc', rough: 0.06, clear: 1 }), [[0.56, 0.32, TZ]]); const sp = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, h = r(); sp.push([0.56 + Math.cos(a) * 0.045 * h, 0.32 + Math.sin(a) * 0.045 * h, TZ + 0.13 + h * 0.05 - (i % 4) * 0.01, 0.012 + r() * 0.01, 0, i % 3 ? '#f3a0bc' : '#5aa05a']); } put(G.ball(8), M({ rough: 0.7 }), sp);
  Place.decal((g, w, h) => { g.fillStyle = '#fffdf4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b4a78'; g.strokeStyle = 'rgba(60,90,140,.35)'; g.lineWidth = 2; for (let i = 0; i < 11; i++) { const y = 40 + i * h / 12; g.beginPath(); g.moveTo(16, y); g.lineTo(w - 16, y); g.stroke(); if (i < 6) { g.strokeStyle = '#2b4a78'; g.lineWidth = 3; for (const x of [30, w * 0.55]) { g.beginPath(); g.moveTo(x, y - 8); g.quadraticCurveTo(x + 14, y - 28, x + 26, y - 8); g.quadraticCurveTo(x + 36, y - 24, x + 50, y - 9); g.stroke(); } g.strokeStyle = 'rgba(60,90,140,.35)'; g.lineWidth = 2; } } }, 0.13, 0.18, { m: X.at(0.57, -0.02, TZ + 0.0015).rz(-0.12).copy(), px: 1800 }); put(G.tube([[0, 0, 0], [0.15, 0, 0]], 0.004, 6), M({ col: '#e8a83a', rough: 0.4 }), [[X.at(0.5, 0.11, TZ + 0.005).rz(-0.5).copy()]]);
  // the board: 64 squares let into a frame with the letters and numbers, painted again for another theme
  const boardT = S.tex(2048, 2048, (g, w) => {
    const T_ = THEMES[SETTINGS.theme] || THEMES[0], q = Art.rng(4), u = w / 8.84, o = 0.42 * u, wood = (x, y, s, c, k) => { g.save(); g.beginPath(); g.rect(x, y, s[0], s[1]); g.clip(); g.fillStyle = Art.shade(c, (q() - 0.5) * 0.1 * k); g.fillRect(x, y, s[0], s[1]); const f = q() * 9; for (let i = 0; i < 26; i++) { const yy = y + s[1] * i / 26 + q() * 6; g.strokeStyle = q() < 0.6 ? `rgba(60,24,0,${0.09 * k})` : `rgba(255,240,210,${0.1 * k})`; g.lineWidth = 1 + q() * 5; g.beginPath(); g.moveTo(x, yy); for (let j = 0; j <= 8; j++) g.lineTo(x + s[0] * j / 8, yy + Math.sin(j * 0.7 + f) * 9); g.stroke(); } g.restore(); };
    wood(0, 0, [w, w], T_.frame, T_.grain); for (let f = 0; f < 8; f++) for (let k = 0; k < 8; k++) wood(o + f * u, o + k * u, [u + 1, u + 1], (f + k) & 1 ? T_.dark : T_.light, T_.grain); g.strokeStyle = '#d8a94e'; g.lineWidth = u * 0.035; g.strokeRect(o - u * 0.03, o - u * 0.03, u * 8.06, u * 8.06);
    if (SETTINGS.coords) { g.fillStyle = '#f2d9a2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${u * 0.25}px ${FONT}`; for (let i = 0; i < 8; i++) for (const s of [0, 1]) { const m = o + (i + 0.5) * u, e = u * 0.215, put_ = (c, x, y) => { g.save(); g.translate(x, y); if (s) g.rotate(PI); g.fillText(c, 0, 0); g.restore(); }; put_('abcdefgh'[i], m, s ? e : w - e); put_(8 - i + '', s ? w - e : e, m); } }
  }, null, { edge: 1, sharp: 1 });
  const E_ = 4.42, sq = (o, w, z) => { const g = G.make(); for (const [a, b] of [[-o, -o], [o, -o], [o, o], [-o, o]]) for (const k of [1, 1 - w / o]) G.vert(g, a * k, b * k, z, 0, 0, 1, 0, 0); for (let i = 0; i < 4; i++) { const a = i * 2, b = (i * 2 + 2) % 8; g.i.push(a, b, b + 1, a, b + 1, a + 1); } return g; };
  S3 = {
    boardT, key: '', board: S.mesh(G.join([[G.slab(G.rrect(E_ * 2, E_ * 2, 0.12, 5), 0.34, 0.06, 0), null]])), boardM: M({ col: '#5a3420', rough: 0.32, clear: 0.7 }), face: S.mesh(G.grid(8.78, 8.78)), faceM: M({ tex: boardT, rough: 0.24, clear: 0.65 }),
    tile: S.mesh(G.grid(1, 1)), dot: S.mesh(G.lathe([[0.15, 0], [0.13, 0.03], [0, 0.035]], 24)), ring: S.mesh(G.lathe([[0.47, 0], [0.45, 0.035], [0.4, 0.035], [0.385, 0]], 40)), cur: S.mesh(sq(0.5, 0.07, 0)), markM: M({ rough: 0.35, clear: 0.6, glow: 0.12, cast: 0 }), shaft: S.mesh(G.box(1, 1, 0.06, 0.02)), tip: S.mesh(G.slab([[-0.36, -0.3], [0.1, 0], [-0.36, 0.3]], 0.06, 0.015)), men: carve(), man: M({ rough: 0.22, clear: 0.85, spec: 1.1, glow: 0.05 }), felt: M({ col: '#2f6a4c', rough: 0.95 }), foot: S.mesh(G.lathe([[0.3, 0], [0.3, 0.012]], 24)),
  };
}
// the carved set, in squares, standing on z 0 and looking along +y
function carve() {
  const G = Geo, PI = Math.PI, S = Stage, base = (r, h = 0) => [[r * 0.94, 0.012], [r, 0.03], [r, 0.085], [r * 0.9, 0.115], [r * 0.86, 0.125], [r * 0.88, 0.16], [r * 0.72, 0.2], [r * 0.56, 0.235 + h]], collar = (r, z) => [[r * 0.72, z - 0.028], [r, z - 0.012], [r, z + 0.012], [r * 0.72, z + 0.03]], ball = (x, y, z, r, s = 14) => [G.ball(s), X.at(x, y, z).sc(r).copy()], out = [null];
  out[1] = G.join([G.lathe([...base(0.29), [0.115, 0.34], [0.1, 0.44], ...collar(0.17, 0.475), [0.1, 0.51]], 32), ball(0, 0, 0.6, 0.142, 22)]);
  // the knight: a neck that rises from the base, bends over and ends in a long face, with a cut mane
  const smooth = (P, n) => { const o = []; for (let i = 0; i <= n; i++) { const u = i / n * (P.length - 1), k = Math.min(P.length - 2, u | 0), t = u - k, A = P[Math.max(0, k - 1)], B = P[k], C = P[k + 1], D = P[Math.min(P.length - 1, k + 2)]; o.push(B.map((b, j) => 0.5 * (2 * b + (C[j] - A[j]) * t + (2 * A[j] - 5 * b + 4 * C[j] - D[j]) * t * t + (3 * b - A[j] - 3 * C[j] + D[j]) * t * t * t))); } return o; };
  const limb = (P, w, n = 20) => { const q = smooth(P, n), g = G.tube(q.map(p => [p[0], p[1], p[2]]), u => q[Math.round(u * n)][3], 18); return [g, X.at(0, 0, 0).sc(w, 1, 1).copy()]; };
  const horse = [limb([[0, -0.02, 0.16, 0.25], [0, -0.05, 0.32, 0.215], [0, -0.09, 0.5, 0.18], [0, -0.05, 0.68, 0.165], [0, 0.03, 0.8, 0.13], [0, 0.07, 0.85, 0.05]], 0.72), limb([[0, -0.07, 0.8, 0.06], [0, 0.0, 0.8, 0.14], [0, 0.1, 0.73, 0.125], [0, 0.2, 0.645, 0.088], [0, 0.275, 0.585, 0.08], [0, 0.315, 0.55, 0.045]], 0.82), ball(0, 0, 0, 0.001)];
  for (const s of [-1, 1]) { horse.push([G.lathe([[0.042, 0], [0.036, 0.06], [0, 0.14]], 10), X.at(s * 0.055, -0.035, 0.89).ry(s * 0.2).rx(0.1).copy()], ball(s * 0.098, 0.085, 0.765, 0.022, 10), ball(s * 0.048, 0.3, 0.6, 0.016, 8)); }
  { const m = []; for (let i = 0; i < 9; i++) { const t = i / 8, q = smooth([[0.02, 0.93], [-0.13, 0.86], [-0.225, 0.68], [-0.26, 0.48], [-0.25, 0.3]], 20)[Math.round(t * 20)]; m.push([G.ball(12), X.at(0, q[0], q[1]).rx(-0.5 - t * 1.1).sc(0.042, 0.075, 0.062).copy()]); } horse.push(...m); }
  out[2] = G.join([G.lathe([...base(0.33).slice(0, 7), [0.2, 0.24], [0, 0.26]], 32), ...horse]);
  out[3] = G.join([G.lathe([...base(0.32), [0.13, 0.36], [0.105, 0.52], ...collar(0.19, 0.6), ...collar(0.15, 0.655), [0.1, 0.69], [0.15, 0.745], [0.165, 0.81], [0.145, 0.885], [0.09, 0.96], [0.035, 1.005]], 32), ball(0, 0, 1.03, 0.046)]);
  const tooth = Array.from({ length: 6 }, (_, k) => { const a = k * PI / 3, p = []; for (let i = 0; i <= 5; i++) p.push([Math.cos(a + i / 5 * 0.72) * 0.225, Math.sin(a + i / 5 * 0.72) * 0.225]); for (let i = 5; i >= 0; i--) p.push([Math.cos(a + i / 5 * 0.72) * 0.145, Math.sin(a + i / 5 * 0.72) * 0.145]); return G.slab(p, 0.1, 0.008, 0.765); });
  out[4] = G.join([G.lathe([...base(0.33), [0.165, 0.34], [0.15, 0.5], ...collar(0.2, 0.58), [0.17, 0.62], [0.225, 0.67], [0.225, 0.77], [0.145, 0.77], [0.14, 0.72], [0, 0.72]], 36), ...tooth]);
  out[5] = G.join([G.lathe([...base(0.36), [0.15, 0.38], [0.115, 0.6], [0.11, 0.7], ...collar(0.215, 0.77), ...collar(0.165, 0.825), [0.11, 0.86], [0.15, 0.97], [0.205, 1.07], [0.19, 1.085], [0.16, 1.05], [0.12, 1.1], [0.05, 1.135]], 36), ball(0, 0, 1.165, 0.05), ...Array.from({ length: 9 }, (_, k) => ball(Math.cos(k * TAU / 9) * 0.19, Math.sin(k * TAU / 9) * 0.19, 1.09, 0.034, 10))]);
  out[6] = G.join([G.lathe([...base(0.37), [0.16, 0.4], [0.125, 0.64], [0.12, 0.74], ...collar(0.225, 0.81), ...collar(0.17, 0.865), [0.12, 0.9], [0.155, 1.0], [0.19, 1.085], [0.175, 1.11], [0.09, 1.14], [0.045, 1.165]], 36), [G.box(0.055, 0.045, 0.17, 0.012), X.at(0, 0, 1.235).copy()], [G.box(0.15, 0.045, 0.052, 0.012), X.at(0, 0, 1.25).copy()]]);
  return out.map(g => g && S.mesh(G.shade(g, (x, y, z) => 0.72 + 0.28 * clamp(z / 0.25, 0, 1))));
}

// ---------- pieces: the lichess default set, "cburnett" by Colin M.L. Burnett (https://en.wikipedia.org/wiki/User:Cburnett),
// licensed GPLv2 or later as listed in lichess's COPYING.md (github.com/lichess-org/lila). Keyed by piece code, drawn once per piece and size
const PIECE_SVG = {
  1: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><path fill="#fff" stroke="#000" stroke-linecap="round" stroke-width="1.5" d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/></svg>',
  2: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path fill="#fff" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#fff" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><path fill="#000" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5"/></g></svg>',
  3: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g fill="#fff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g></svg>',
  4: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="#fff" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3-3v-4h21v4zm-1-22V9h4v2h5V9h5v2h5V9h4v5"/><path d="m34 14-3 3H14l-3-3"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M31 17v12.5H14V17"/><path d="m31 29.5 1.5 2.5h-20l1.5-2.5"/><path fill="none" stroke-linejoin="miter" d="M11 14h23"/></g></svg>',
  5: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="#fff" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0m16.5-4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0"/><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"/></g></svg>',
  6: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linejoin="miter" d="M22.5 11.63V6M20 8h5"/><path fill="#fff" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#fff" d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>',
  9: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><path stroke="#000" stroke-linecap="round" stroke-width="1.5" d="M22.5 9a4 4 0 0 0-3.22 6.38 6.48 6.48 0 0 0-.87 10.65c-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47a6.46 6.46 0 0 0-.87-10.65A4.01 4.01 0 0 0 22.5 9z"/></svg>',
  10: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path fill="#000" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#000" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-2 2.5-3c1 0 1 3 1 3"/><path fill="#ececec" stroke="#ececec" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.43-9.75a.5 1.5 30 1 1-.86-.5.5 1.5 30 1 1 .86.5"/><path fill="#ececec" stroke="none" d="m24.55 10.4-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34s-5.79-6.64-9.19-7.16z"/></g></svg>',
  11: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g fill="#000" stroke-linecap="butt"><path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke="#ececec" stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g></svg>',
  12: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3.5-7 1.5-2.5h17l1.5 2.5zm-.5 4v-4h21v4z"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M14 29.5v-13h17v13z"/><path stroke-linecap="butt" d="M14 16.5 11 14h23l-3 2.5zM11 14V9h4v2h5V9h5v2h5V9h4v5z"/><path fill="none" stroke="#ececec" stroke-linejoin="miter" stroke-width="1" d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17M11 14h23"/></g></svg>',
  13: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g stroke="none"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/></g><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" stroke-linecap="butt" d="M11 38.5a35 35 1 0 0 23 0"/><path fill="none" stroke="#ececec" d="M11 29a35 35 1 0 1 23 0m-21.5 2.5h20m-21 3a35 35 1 0 0 22 0m-23 3a35 35 1 0 0 24 0"/></g></svg>',
  14: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linejoin="miter" d="M22.5 11.6V6"/><path fill="#000" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#000" d="M11.5 37a22.3 22.3 0 0 0 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path stroke-linejoin="miter" d="M20 8h5"/><path stroke="#ececec" d="M32 29.5s8.5-4 6-9.7C34.1 14 25 18 22.5 24.6v2.1-2.1C20 18 9.9 14 7 19.9c-2.5 5.6 4.8 9 4.8 9"/><path stroke="#ececec" d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>',
};
const sprites = {}, pieceImg = {};
let piecesReady = 0;
function loadPieces() {
  for (const k in PIECE_SVG) {
    const im = new Image();
    im.onload = () => { if (++piecesReady === 12) { for (const s in sprites) delete sprites[s]; shades = {}; View.dirty = true; if (UI.screen === 'promo') UI.paintPromo(); Loop.poke(); } };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PIECE_SVG[k]);
    pieceImg[k] = im;
  }
}
// pc: piece code (type, plus 8 for Black). px: size in device pixels. Null until the images have loaded
function sprite(pc, px) {
  if (piecesReady < 12) return null;
  px = Math.max(8, Math.round(px)); const key = pc * 10000 + px;
  if (sprites[key]) return sprites[key];
  const c = document.createElement('canvas'); c.width = c.height = px;
  c.getContext('2d').drawImage(pieceImg[pc], 0, 0, px, px);
  return sprites[key] = c;
}
// a piece's shadow on the board: its own shape in violet, a little down and left. h: how high it is held, in squares
let shades = {};
function shadeOf(pc, size, x, y, h, alpha = 1) {
  const px = Math.max(8, Math.round(size * DPR)), s = sprite(pc, px); if (!s) return; const key = pc * 10000 + px; let c = shades[key];
  if (!c) { c = shades[key] = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1e0a3c'; g.fillRect(0, 0, px, px); }
  ctx.globalAlpha = 0.34 * alpha; ctx.drawImage(c, x - size * h, y + size * h * 0.75, size, size); if (h < 0.1) { ctx.globalAlpha = 0.18 * alpha; ctx.drawImage(c, x - size * h * 1.7, y + size * h * 1.3, size, size); } ctx.globalAlpha = 1;
}
function drawPiece(pc, x, y, size, alpha = 1, h = 0) {
  const s = sprite(pc, size * DPR); if (!s) return;
  if (h) shadeOf(pc, size, x, y, h, alpha);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(s, x, y, size, size); if (alpha !== 1) ctx.globalAlpha = 1;
}

// ---------- the player on the other side of the table
const FOES = [
  { look: { skin: '#f0c8a0', hair: '#c8622a', style: 'curls' }, kit: { shirt: '#f2b83a', arm: '#f2b83a', trim: '#fff1cc', pat: 'hoops', second: '#e88a2a', sleeve: 1, shorts: '#3a5a8a', long: true, sock: '#fff', shoe: '#c8503a' } },
  { look: { skin: '#a8703f', hair: '#6a5a54', style: 'short', beard: true }, kit: { shirt: '#7a8a5a', arm: '#7a8a5a', trim: '#5a4030', second: '#f4ead4', sleeve: 1, shorts: '#4a3a30', long: true, sock: '#fff', shoe: '#5a3a28' } },
  { look: { skin: '#f4d6bc', hair: '#e8e4ee', style: 'bun' }, kit: { shirt: '#7a3a7a', arm: '#7a3a7a', trim: '#f0c860', second: '#f0c860', sleeve: 1, shorts: '#5a2a5e', long: true, sock: '#fff', shoe: '#3a2040' } },
  { look: { skin: '#7a4a2e', hair: '#17131a', style: 'crop' }, kit: { shirt: '#1f2f3c', arm: '#1f2f3c', trim: '#d8574a', second: '#d8574a', sleeve: 1, shorts: '#18222c', long: true, sock: '#fff', shoe: '#101418' } },
];
// at: where the right hand is. from: where it was when it set out. want: what it does (rest, chin, or the piece it moves)
const Foe = { f: null, i: -1, at: [0, 0, 0], from: [0, 0, 0], left: [0.2, 0.3, TZ + 0.05], anim: null, t: 0, calm: 0, look: [0, 0], next: 0 };
const REST = [-0.17, 0.42, TZ + 0.045], REST_L = [0.17, 0.42, TZ + 0.045], SIT = [0.12, 0, 0, 0.1, 0.1, -0.1, 0.1, 0.1, -0.1, 0.3, 0.2, 1.2, -0.2, 0.3, 0.2, 1.2, -0.2, 1, 0, 0], ease3 = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// an arm from the shoulder joint i to a place, the elbow out and down
function reach(J, i, T, out, back = 0.25) {
  const a = i * 3, dx = T[0] - J[a], dy = T[1] - J[a + 1], dz = T[2] - J[a + 2], d = Math.hypot(dx, dy, dz) || 1, U = 0.3, F = 0.29, k = Math.max(1, d / (U + F) * 1.001), u = U * k, f = F * k, x = (u * u - f * f + d * d) / (2 * d), h = Math.sqrt(Math.max(0, u * u - x * x)); let ex = out, ey = back, ez = -0.85; const q = (ex * dx + ey * dy + ez * dz) / (d * d); ex -= dx * q; ey -= dy * q; ez -= dz * q; const l = Math.hypot(ex, ey, ez) || 1;
  J[a + 3] = J[a] + dx / d * x + ex / l * h; J[a + 4] = J[a + 1] + dy / d * x + ey / l * h; J[a + 5] = J[a + 2] + dz / d * x + ez / l * h; J[a + 6] = T[0]; J[a + 7] = T[1]; J[a + 8] = T[2];
}
// who: 0 to 3 the CPU players, -1 an empty chair. an: the move being made by the other side, or null. mood as in people.js
function drawFoe(G, who, an, dt, mood) {
  const F = Foe; if (who < 0) { F.i = -1; return; }
  if (F.i !== who) { F.i = who; const k = FOES[who]; F.f = Art.person(k.look, k.kit, 1); F.f.hold = true; F.f.h = -Math.PI / 2; F.at = [...REST]; F.pose = [...SIT]; F.f.pose = F.pose; F.anim = null; }
  const f = F.f; F.t += dt; let T = REST, e = 6, lean = 0.12, chin = false;
  if (an !== F.anim) { F.anim = an; F.from = [...F.at]; }
  if (an) {
    const k = clamp(an.t / an.dur, 0, 1), h = TALL[an.pc & 7] * Q; place(an.from); const x0 = BX, y0 = BY; place(an.to); const go = ease3(CARRY[0], CARRY[1], k), x = lerp(x0, BX, go), y = lerp(y0, BY, go), z = TOP + h * 0.92 + 0.03 + hop(an, go); lean = 0.2 + clamp((0.32 - (k < 0.3 ? y0 : y)) * 0.95, 0, 0.62);
    const s = ease3(0, CARRY[0], k); for (let i = 0; i < 3; i++) F.at[i] = lerp(F.from[i], [x - 0.012, y + 0.035, z][i], s); if (s < 1) F.at[2] += Math.sin(s * Math.PI) * 0.07; F.look[0] = x; F.look[1] = y; F.next = F.t + 1;
  } else {
    if (G.thinking || !G.live && G.pos.side) { lean = 0.1; chin = F.t % 9 < 6; } if (F.t > F.next) { F.next = F.t + 0.8 + rnd(0, 1.6); if (rnd(0, 1) < 0.25 && !G.thinking) { F.look[0] = 0; F.look[1] = -2.4; } else { F.look[0] = rnd(-0.25, 0.25); F.look[1] = rnd(-0.25, 0.25); } }
    if (G.over) { F.look[0] = 0; F.look[1] = -2.4; lean = mood === 3 ? 0.3 : 0.02; }
  }
  F.pose[0] += (lean - F.pose[0]) * (dt ? 1 : 0); f.mood = mood; f.calm = F.calm; f.x = 0; f.y = SEAT; f.z = -0.42; f.nod = -0.32 + (F.look[1] < -1 ? 0.3 : 0); f.ex = F.look[0]; f.ey = F.look[1]; Art.solve(f, dt, an ? 7 : 4);
  const J = f.J; for (let n = 0; n < 2; n++) { const o = n * 9, t = (14 + n) * 3; J[o + 3] = J[o] * 1.15; J[o + 4] = J[o + 1] - 0.4; J[o + 5] = J[o + 2] - 0.01; J[o + 6] = J[o + 3]; J[o + 7] = J[o + 4] + 0.04; J[o + 8] = 0.09; J[t] = J[o + 6]; J[t + 1] = J[o + 7] - 0.13; J[t + 2] = 0.03; }
  if (!an) { if (chin) T = [J[39] - 0.035, J[40] - 0.13, J[41] - 0.15]; const k = 1 - Math.exp(-dt * e); for (let i = 0; i < 3; i++) F.at[i] += (T[i] - F.at[i]) * k; }
  reach(J, 9, F.at, chin ? -0.45 : -0.7, chin ? 0.6 : 0.25); reach(J, 6, REST_L, 0.7); Cast.draw(f);
}
// ---------- a frame
// a piece moved by hand: reached for, carried from CARRY[0] to CARRY[1] of the time, let go. One moved from this side of the table glides all the time
const CARRY = [0.36, 0.86]; const hop = (an, go) => Math.sin(clamp(go, 0, 1) * Math.PI) * Q * ((an.pc & 7) === 2 ? 1.15 : 0.42);
const man = (pc, x, y, z, turn_ = 0, tip = 0) => {
  const t = pc & 7, b = pc >> 3; X.at(x, y, z).rz((b ? Math.PI : 0) + turn_ + (t === 2 ? 0.5 : 0)); if (tip) { X.go(0.33 * Q, 0, 0).ry(tip).go(-0.33 * Q, 0, 0); } X.sc(Q); Stage.putX(S3.men[t], S3.man, b ? SIDE_B : SIDE_W); if (z > TOP + 0.004) Stage.putX(S3.foot, S3.felt);
};
// taken pieces stand beside the board: what White took to White's right, what Black took to Black's right
function lootAt(side, n, a) { const k = side ? -1 : 1; spot(k * (5.15 + (n >> 3) * 0.72), k * (-3.45 + (n & 7) * 0.86), a); }
const TK = [0, 0];
function board3(G, dt) {
  const key = SETTINGS.theme + ':' + SETTINGS.coords; if (S3.key !== key) { if (S3.key) S3.boardT.paint(); S3.key = key; }
  const E = Eng, p = G.pos, A = View.ang, an = G.anim, S = Stage, T_ = THEMES[SETTINGS.theme] || THEMES[0], top = TOP + 0.0004;
  X.at(0, 0, TZ).rz(A).sc(Q, Q, 0.0335 / 0.34); S.putX(S3.board, S3.boardM, T_.frame); X.at(0, 0, TOP).rz(A).sc(Q); S.putX(S3.face, S3.faceM);
  const mark = (mesh, s, c, z = top) => { place(s); X.at(BX, BY, z).rz(A).sc(Q); S.putX(mesh, S3.markM, c); }, shade = s => ((s & 7) + (s >> 4)) & 1 ? T_.light : T_.dark, on = (s, c, k) => { place(s); X.at(BX, BY, top).rz(A).sc(Q * 0.985); S.putX(S3.tile, S3.markM, Art.mix(shade(s), c, k)); };
  const hand = G.drag && G.drag.on ? G.sel : -1; let over = -1; if (hand >= 0) over = sqAt(G.drag.x, G.drag.y, true);
  if (G.last) { on(E.mFrom(G.last), '#ffc83a', 0.5); on(E.mTo(G.last), '#ffc83a', 0.66); } if (G.checkSq >= 0) on(G.checkSq, '#ff3a2e', 0.78); if (G.sel >= 0) on(G.sel, '#ffb81c', 0.85);
  if (G.sel >= 0 && SETTINGS.dots) for (const m of G.targets) { const t = E.mTo(m), take = p.b[t] || E.mFlags(m) & E.F_EP; if (t === over) on(t, '#4fc07a', 0.7); mark(take ? S3.ring : S3.dot, t, take ? '#e2453a' : '#2f8a5c'); }
  if (G.hintMove) { place(E.mFrom(G.hintMove)); const x = BX, y = BY; place(E.mTo(G.hintMove)); const a = Math.atan2(BY - y, BX - x), l = Math.hypot(BX - x, BY - y) - 0.42 * Q; X.at(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2, TOP + 0.003).rz(a).sc(l, Q * 0.17, Q); S.putX(S3.shaft, S3.markM, '#2fbf7a'); X.at(x + Math.cos(a) * (l + 0.3 * Q), y + Math.sin(a) * (l + 0.3 * Q), TOP + 0.001).rz(a).sc(Q); S.putX(S3.tip, S3.markM, '#2fbf7a'); }
  if (G.cursorOn) mark(S3.cur, G.cursor, '#ffffff', TOP + 0.0012);
  if (flat()) return;
  if (View.upSq !== G.sel) { View.upSq = G.sel; View.up = 0; } View.up += (1 - View.up) * Math.min(1, dt * 16); if (View.up < 0.98 && G.sel >= 0) View.move = true;
  const fall = G.over && G.over.winner >= 0 && G.fall !== undefined ? G.fall : 0;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; } const pc = p.b[s]; if (!pc || an && (s === an.to || s === an.rookTo) || s === hand) continue; place(s);
    const lost = fall > 0 && (pc & 7) === 6 && (pc >> 3) !== G.over.winner; man(pc, BX, BY, TOP + (s === G.sel ? View.up * Q * 0.22 : 0), A + ((s * 7) % 5 - 2) * 0.03, lost ? tipOver(fall) : 0);
  }
  if (hand >= 0) { Stage.ground(G.drag.x, G.drag.y, TOP + 0.55 * Q); man(p.b[hand], GP.x, GP.y, TOP + 0.3 * Q, A); }
  // the taken ones, in the order they went. The last is on its way while the move is made
  TK[0] = TK[1] = 0; const n = G.moves.length, go = an ? an.hand ? ease3(CARRY[0], CARRY[1], an.t / an.dur) : ease3(0, 1, an.t / an.dur) : 1;
  for (let i = 0; i < n; i++) { const m = G.moves[i].m, c = E.mCap(m), side = i & 1; if (!c) continue; const pc = (c & 7) | (side ? 0 : 8); lootAt(side, TK[side]++, A); let x = BX, y = BY, z = TZ; if (an && i === n - 1) { const g = ease3(0.1, 1, go); place(an.cap); x = lerp(BX, x, g); y = lerp(BY, y, g); z = lerp(TOP, TZ, g) + Math.sin(g * Math.PI) * Q * 1.7; } man(pc, x, y, z, A); }
  if (an) { const up = hop(an, go); place(an.from); const x = BX, y = BY; place(an.to); man(an.pc, lerp(x, BX, go), lerp(y, BY, go), TOP + up, A); if (an.rookTo >= 0) { const g = ease3(0.35, 1, go); place(an.rookFrom); const x1 = BX, y1 = BY; place(an.rookTo); man(an.rook, lerp(x1, BX, g), lerp(y1, BY, g), TOP + Math.sin(g * Math.PI) * Q * 0.3, A); } }
}
const tipOver = t => { const k = clamp(t * 1.5 - 0.1, 0, 1), e = k * k; return e >= 1 ? 1.5 - Math.max(0, 0.12 * Math.exp(-(t - 0.73) * 6) * Math.abs(Math.sin((t - 0.73) * 14))) : e * 1.5; };
// ---------- where the camera stands: behind the title the table from the side, before a game the other player, then the board. After a mate it looks up again
function camera(G, dt, snap) {
  const c = L.cam, tall = H > W, t = Show.clock * 0.09, title = UI.screen === 'title'; let shot = title ? 'title' : !G.live || UI.screen === 'setup' ? 'foe' : G.over && G.mode === 0 && UI.screen !== 'pause' && !flat() ? 'end' : 'play'; if (shot !== View.shot) { if (View.shot === 'title' || shot === 'title' || !View.shot) snap = true; View.shot = shot; View.glide = 1; }
  if (shot === 'title') Eye.shot({ x: tall ? 0.02 : -0.42, y: 0.14, z: tall ? 0.62 : 0.86, d: tall ? 2.5 : 1.75, pitch: 0.3 + 0.03 * Math.sin(t), yaw: 0.34 + 0.16 * Math.sin(t * 1.4), fov: tall ? 44 : 38, ease: 1.4 }, dt || 0.001, snap);
  else if (shot === 'foe') Eye.shot({ x: 0, y: 0.3, z: 0.95, d: tall ? 2.6 : 1.7, pitch: 0.3, yaw: 0.12, fov: tall ? 40 : 34, sx: tall ? 0 : 0.3, sy: tall ? 0.1 : 0, ease: 5, slow: 5 }, dt || 0.001, snap);
  else if (shot === 'end') Eye.shot({ ...c, y: tall ? 0.16 : 0.3, z: tall ? 0.86 : 1.02, d: c.d * (tall ? 1.02 : 1.0), pitch: tall ? 0.5 : 0.36, sx: c.sx, sy: c.sy, ease: 2.6, slow: 2.6 }, dt || 0.001, snap);
  else Eye.shot({ ...c, ease: 5.2, slow: 5.2 }, dt || 0.001, snap); View.glide = Math.max(0, (View.glide || 0) - dt * 0.8);
}
// ---------- behind the title a famous game plays itself: Paul Morphy against the Duke of Brunswick and Count Isouard, Paris 1858
const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
const Show = {
  live: false, clock: 0, pos: null, moves: [], anim: null, last: 0, sel: -1, targets: [], checkSq: -1, hintMove: 0, over: null, wait: 1.2, thinking: false,
  start(n = 14) { this.pos = Eng.fromFen(Eng.START); this.moves = []; this.last = 0; this.over = null; this.fall = 0; this.anim = null; for (let i = 0; i < n; i++) this.play(); this.anim = null; },
  play() { const m = Eng.fromUci(this.pos, OPERA[this.moves.length]); this.anim = slide(this.pos, m, this.pos.side ? 1.3 : 0.7, this.pos.side === 1); this.pos.make(m); this.moves.push({ m }); this.last = m; this.checkSq = this.pos.inCheck() ? this.pos.k[this.pos.side] : -1; },
  step(dt) { if (!this.pos) this.start(); this.clock += dt; if (this.over) { this.fall += dt; if (this.fall > 5) this.start(0); return; } if (this.anim) { if ((this.anim.t += dt) >= this.anim.dur) this.anim = null; } else if ((this.wait -= dt) < 0) { if (this.moves.length === OPERA.length) this.over = { kind: 'mate', winner: 0 }; else { this.play(); this.wait = this.pos.side ? 1.5 : 1; } } },
};
// what a move looks like. hand: the player across the table makes it
function slide(p, m, dur, hand) {
  const f = Eng.mFrom(m), t = Eng.mTo(m), fl = Eng.mFlags(m), a = { from: f, to: t, pc: p.b[f], taken: fl & Eng.F_EP ? 0 : p.b[t], cap: fl & Eng.F_EP ? (f & 0x70) | (t & 7) : t, t: 0, dur, rookFrom: -1, rookTo: -1, rook: 0, hand: !!hand };
  if (fl & Eng.F_PROMO) a.pc = (p.b[f] & 8) | Eng.mPromo(m); if (fl & Eng.F_CASTLE) { a.rookFrom = t > f ? t + 1 : t - 2; a.rookTo = t > f ? t - 1 : t + 1; a.rook = p.b[a.rookFrom]; } return a;
}
function drawScene(G, dt) {
  View.move = false; const live = G.live, V = live ? G : Show; if (!live && !Show.pos) Show.start(); const want = live ? turn() : 0; if (View.live !== live || !live) { View.ang = want; View.live = live; } else if (Math.abs(want - View.ang) > 0.002) { View.ang += (want - View.ang) * Math.min(1, dt * 7); View.move = true; } else View.ang = want;
  if (Stage.ready) {
    Cast.ready(); camera(G, dt); measure(); board3(V, dt); const who = live && UI.screen !== 'setup' ? G.mode === 0 ? G.level : -1 : UI.screen === 'title' ? 2 : UI.setup.mode === 0 ? UI.setup.level : -1, o = V.over;
    if (!flat() || !live) drawFoe(V, who, V.anim && V.anim.hand ? V.anim : null, dt, o ? o.winner < 0 ? 0 : live ? o.winner === G.human ? 3 : 1 : 3 : V.checkSq >= 0 && live && G.pos.side !== G.human ? 2 : 0); Stage.draw(dt);
  }
  if (!live) return;
  if (flat() && (!UI.screen || UI.screen === 'promo')) drawFlat(G); drawCards(G); if (L.list) drawList(G);
}
// the view from above: the flat set on the 2D canvas
function drawFlat(G) {
  const p = G.pos, q = L.q, an = G.anim, hand = G.drag && G.drag.on ? G.sel : -1;
  for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const pc = p.b[s]; if (!pc || an && (s === an.to || s === an.rookTo) || s === hand) continue; sqXY(s); drawPiece(pc, SX, SY, q, 1, 0.04); }
  if (an) { const k = ease3(0, 1, an.t / an.dur); sqXY(an.from); const x = SX, y = SY; if (an.taken) { sqXY(an.to); drawPiece(an.taken, SX, SY, q, 1 - k); } if (an.rookTo >= 0) { sqXY(an.rookFrom); const a = SX, b = SY; sqXY(an.rookTo); drawPiece(an.rook, lerp(a, SX, k), lerp(b, SY, k), q, 1, 0.06); } sqXY(an.to); drawPiece(an.pc, lerp(x, SX, k), lerp(y, SY, k), q, 1, 0.05 + 0.1 * Math.sin(k * Math.PI)); }
  if (hand >= 0) { const s = q * 1.12; drawPiece(p.b[hand], G.drag.x - s / 2, G.drag.y - s * 0.62, s, 1, 0.17); }
}
// ---------- the cards and the scoresheet
function txt(s, x, y, size, col, align = 'left', weight = 800) { ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); }
function fitTxt(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const plate = (x, y, w, h, r, c) => { ctx.fillStyle = 'rgba(16,40,30,.28)'; rr(ctx, x, y + 3, w, h, r); ctx.fill(); ctx.fillStyle = c; rr(ctx, x, y, w, h, r); ctx.fill(); };
// a player card: colour, name, what they have taken and the material lead, and a status chip on the side to move
function drawCards(G) {
  for (let i = 0; i < 2; i++) {
    const c = L.cards[i]; if (!c) continue;
    const col = G.cardColour(i), info = G.cardInfo(col), on = G.pos.side === col && !G.over; plate(c.x, c.y, c.w, c.h, 12, on ? LEAF : CREAM); if (on) { ctx.strokeStyle = BRASS; ctx.lineWidth = 2.5; rr(ctx, c.x + 1.2, c.y + 1.2, c.w - 2.4, c.h - 2.4, 11); ctx.stroke(); }
    const ink = on ? '#fff8e6' : INK, small = c.h < 56, r = small ? 8 : 10, cx = c.x + 14 + r, cy = c.y + (small ? 17 : 21);
    ctx.fillStyle = col ? SIDE_B : '#fffaf0'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = col ? '#c8a8a0' : '#b89a6a'; ctx.stroke();
    const chipW = info.chip ? Math.min(128, c.w * 0.42) : 0; ctx.font = `800 ${small ? 15 : 17}px ${FONT}`; txt(fitTxt(info.name, c.w - (cx + r + 10 - c.x) - chipW - 12), cx + r + 9, cy, small ? 15 : 17, ink);
    const sz = small ? 15 : 18; let x = c.x + 12; const y = c.y + c.h - sz - (small ? 4 : 7), step = Math.min(sz * 0.72, (c.w - 56) / Math.max(1, info.taken.length)); if (info.taken.length && on) { ctx.fillStyle = 'rgba(240,250,230,.55)'; rr(ctx, x - 2, y - 1, info.taken.length * step + sz * 0.3 + 4, sz + 2, 6); ctx.fill(); }
    for (const pc of info.taken) { drawPiece(pc, x, y, sz); x += step; } if (info.lead > 0) txt('+' + info.lead, x + 9, y + sz / 2, small ? 12 : 13, on ? '#ffe6a0' : '#5a7a5a', 'left', 800);
    if (info.chip) { const ch = small ? 22 : 26, chx = c.x + c.w - chipW - 9, chy = c.y + 8; ctx.fillStyle = info.chipCol || BRASS; rr(ctx, chx, chy, chipW, ch, ch / 2); ctx.fill(); txt(fitTxt(info.chip, chipW - 12), chx + chipW / 2, chy + ch / 2 + 1, small ? 12 : 13, info.chipCol === ROSE ? '#fff' : '#2a1c08', 'center'); }
  }
}
// the moves so far in pairs, the newest at the bottom, on ruled paper
function drawList(G) {
  const b = L.list; if (!b || b.h < 60) return; plate(b.x, b.y, b.w, b.h, 12, 'rgba(255,250,236,.94)');
  const lh = 24, rows = Math.floor((b.h - 18) / lh), n = Math.ceil(G.moves.length / 2), first = Math.max(0, n - rows); ctx.strokeStyle = 'rgba(47,106,84,.16)'; ctx.lineWidth = 1; ctx.beginPath(); for (let r = 1; r <= rows; r++) { ctx.moveTo(b.x + 12, b.y + 9 + r * lh); ctx.lineTo(b.x + b.w - 12, b.y + 9 + r * lh); } ctx.stroke();
  if (!G.moves.length) { txt('White moves first', b.x + b.w / 2, b.y + 9 + lh / 2, 14, '#6a8a74', 'center', 700); return; }
  for (let r = first; r < n; r++) { const y = b.y + 9 + (r - first) * lh + lh / 2; txt(r + 1 + '.', b.x + 14, y, 14, '#8aa090', 'left', 700); for (let k = 0; k < 2; k++) { const i = r * 2 + k; if (i >= G.moves.length) break; const now = i === G.moves.length - 1; if (now) { ctx.fillStyle = '#ffe2a0'; rr(ctx, b.x + 44 + k * (b.w - 54) / 2, y - 11, (b.w - 70) / 2, 22, 6); ctx.fill(); } txt(G.moves[i].san, b.x + 52 + k * (b.w - 54) / 2, y + 1, 15, INK, 'left', now ? 800 : 600); } }
}
