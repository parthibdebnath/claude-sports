// render.js: the course (drawn once into an offscreen layer), moving parts, balls, aim guide and HUD. Everything is drawn in code
// The ground is a flat top-down map (View holds a 2x3 matrix from metres to screen pixels, turned a quarter turn on tall screens), so
// aiming stays exact. Anything with height is drawn shifted up the page by LIFT per metre, which reads as a three-quarter view.
// Light comes from the upper right, as in every game of the resort (shared/art.js)
const LIFT = 0.55, WALL = 0.42, SLAB = 0.75;   // wall height above the turf and how far the course stands above the garden, metres

let cv, ctx, W = 0, H = 0, DPR = 1, layer = null, lctx = null;
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and unproj() / dirToWorld()
const View = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, s: 1, key: '', dirty: true, mv: new Float64Array(13) };

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); layer = document.createElement('canvas'); lctx = layer.getContext('2d');
  resize(); addEventListener('resize', resize);
}
function resize() {
  const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr;
  layer.width = cv.width; layer.height = cv.height;
  View.key = ''; View.dirty = true;
}
function proj(x, y) { PX = View.a * x + View.c * y + View.e; PY = View.b * x + View.d * y + View.f; }
function unproj(sx, sy) {
  const det = View.a * View.d - View.b * View.c, u = sx - View.e, v = sy - View.f;
  WX = (View.d * u - View.c * v) / det; WY = (-View.b * u + View.a * v) / det;
}
// a screen vector turned into a vector on the course
function dirToWorld(dx, dy) {
  const det = View.a * View.d - View.b * View.c;
  WX = (View.d * dx - View.c * dy) / det; WY = (-View.b * dx + View.a * dy) / det;
}
const setWorld = g => g.setTransform(DPR * View.a, DPR * View.b, DPR * View.c, DPR * View.d, DPR * View.e, DPR * View.f);
// the same map for things at height z
const setAt = (g, z) => g.setTransform(DPR * View.a, DPR * View.b, DPR * View.c, DPR * View.d, DPR * View.e, DPR * (View.f - z * LIFT * View.s));
// the ground offset of a shadow cast by something z metres tall (down the page and left), written to SX, SY in world units
let SX = 0, SY = 0; function cast(z) { dirToWorld(-z * 0.55 * View.s, z * 0.4 * View.s); SX = WX; SY = WY; }
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);

// fit the hole between the HUD above and the prompt below, turning it when that makes it bigger
function layout(h) {
  const compact = W < 700, top = compact ? 84 : 58, bot = compact ? 90 : 60, side = 14, [x0, y0, x1, y1] = h.bounds;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, aw = W - side * 2, ah = Math.max(60, H - top - bot);
  const s0 = Math.min(aw / bw, ah / bh), s1 = Math.min(aw / bh, ah / bw), rot = s1 > s0 * 1.0001;
  const s = Math.min(rot ? s1 : s0, 70), cx = side + aw / 2, cy = top + ah / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  View.s = s;
  if (!rot) { View.a = s; View.b = 0; View.c = 0; View.d = s; View.e = cx - mx * s; View.f = cy - my * s; }
  else { View.a = 0; View.b = s; View.c = -s; View.d = 0; View.e = cx + my * s; View.f = cy - mx * s; }
  View.mv = new Float64Array(Math.max(1, h.nr) * 13);
  View.key = h.id + '|' + W + '|' + H;
}

// ---------- the static layer: backdrop, fairway, walls, hazards, tee, cup and flag
function polyPath(g, P) { g.beginPath(); addPoly(g, P); }
function addPoly(g, P) { P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
// a solid shape: its sides from height z0 to z1, then its top. path(g) traces it on the ground
function solid(g, path, z0, z1, side, top, lw) {
  const n = Math.max(1, Math.ceil((z1 - z0) * LIFT * View.s * DPR)); g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = side; if (lw) g.lineWidth = lw;
  for (let i = 0; i < n; i++) { setAt(g, z0 + (z1 - z0) * i / n); path(g); if (lw) g.stroke(); else g.fill(); }
  setAt(g, z1); path(g); g.fillStyle = g.strokeStyle = top; if (lw) g.stroke(); else g.fill(); setWorld(g);
}
const THEMES = [   // lawn, two trees, flowers: the garden changes from hole to hole
  { lawn: '#5f9a4a', t: ['#4f9a48', '#6fae4a'], f: ['#ff8fb1', '#ffd23f', '#fffaf0'] },
  { lawn: '#6a9a48', t: ['#e88aa8', '#5aa050'], f: ['#ffd9e6', '#ff6a8a', '#ffffff'] },
  { lawn: '#7f9a45', t: ['#e0803a', '#c9a13a'], f: ['#ff6a3d', '#ffd23f', '#fff1d6'] },
];
function garden(g, h, r) {
  const T = THEMES[h.id % 3], s = clamp(Math.min(W, H) / 9, 44, 96), n1 = Art.noise(4 + h.id), n2 = Art.noise(9), [x0, y0, x1, y1] = h.bounds;
  setScreen(g); g.fillStyle = Art.grad(g, 0, H, W, 0, Art.shade(T.lawn, -0.42), Art.shade(T.lawn, -0.08), Art.shade(T.lawn, 0.14)); g.fillRect(0, 0, W, H);
  Art.grain(g, 0, 0, W, H, 2.5, (x, y) => (n1(x / 90, y / 70) - 0.5) * 0.8 + (n2(x / 5, y / 9) - 0.5) * 0.6, '#f5ee9c', '#143048', 0.3);
  // the footprint of the course on the screen, so nothing grows through it
  let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9; for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { proj(x, y); ax = Math.min(ax, PX); ay = Math.min(ay, PY); bx = Math.max(bx, PX); by = Math.max(by, PY); }
  // a stepping-stone path wandering past the course
  const py = by + s * 0.85 < H - 6 ? by + s * 0.85 : ay - s * 0.75, sand = q => { g.strokeStyle = q ? '#d8bd8a' : 'rgba(50,24,60,.25)'; g.lineWidth = s * (q ? 0.42 : 0.5); g.lineCap = 'round'; g.beginPath(); for (let x = -20; x <= W + 20; x += 20) g.lineTo(x, py + Math.sin(x / 130 + h.id) * s * 0.14 + (q ? 0 : 2)); g.stroke(); }; sand(0); sand(1);
  for (let x = r() * 20; x < W; x += s * 0.42) { const y = py + Math.sin(x / 130 + h.id) * s * 0.14, w = s * (0.13 + r() * 0.03); g.fillStyle = 'rgba(60,30,60,.35)'; g.beginPath(); g.ellipse(x - 1.5, y + 2, w, w * 0.62, 0, 0, TAU); g.fill(); g.fillStyle = Art.shade('#b9ab9c', (r() - 0.4) * 0.3); g.beginPath(); g.ellipse(x, y, w, w * 0.62, 0, 0, TAU); g.fill(); }
  // tufts and flowers, then bushes, trees and lanterns from the back of the garden to the front
  const free = (x, y, m) => (x < ax - m || x > bx + m || y < ay - m * 0.7 || y > by + m * 0.9);
  for (let i = 0; i < W * H / 2600; i++) { const x = r() * W, y = r() * H; if (!free(x, y, 26) || Math.abs(y - py) < s * 0.35) continue; if (r() < 0.6) { g.strokeStyle = Art.shade(T.lawn, r() < 0.5 ? 0.3 : -0.3); g.lineWidth = 1.2; g.beginPath(); for (const d of [-3, 0, 3]) { g.moveTo(x, y); g.lineTo(x + d, y - 5 - r() * 3); } g.stroke(); } else { const c = T.f[r() * 3 | 0]; for (let k = 0; k < 4; k++) { const fx = x + (r() - 0.5) * 18, fy = y + (r() - 0.5) * 12; g.fillStyle = 'rgba(40,20,60,.3)'; g.fillRect(fx - 2, fy + 1, 3, 2); g.fillStyle = c; g.beginPath(); g.arc(fx, fy, 2, 0, TAU); g.fill(); } } }
  const it = []; for (let i = 0; i < 420 && it.length < 60; i++) { const x = r() * W, y = r() * (H + s * 0.6), k = r(), m = k < 0.5 ? s * 0.65 : s * 0.4, tall = k < 0.5 ? s * (1 + r() * 0.5) : s * 0.4; if (!free(x, y, m) || (y > by && y - tall * 0.95 < by + 14 && x > ax - m && x < bx + m) || Math.abs(y - py) < s * 0.3 || it.some(q => Math.hypot(q[0] - x, (q[1] - y) * 1.5) < m * 0.95)) continue; it.push([x, y, k, tall]); }
  it.sort((p, q) => p[1] - q[1]);
  for (const [x, y, k, t] of it) {
    g.fillStyle = 'rgba(30,12,56,.34)'; g.beginPath(); g.ellipse(x - t * 0.22, y + t * 0.05, t * 0.42, t * 0.14, -0.15, 0, TAU); g.fill();
    if (k < 0.5) Art.tree(g, x, y, t, T.t[k < 0.25 ? 0 : 1], r);
    else if (k < 0.9) { const c = k < 0.7 ? '#4b8c46' : '#5f9e4e'; for (const [o, l, q] of [[0, -0.4, 1], [0.12, 0, 0.85], [0.3, 0.28, 0.5]]) for (const d of [-0.32, 0, 0.32]) { g.fillStyle = Art.shade(c, l); g.beginPath(); g.arc(x + (d + o * 0.4) * t, y - t * (0.28 + (d ? 0 : 0.14) + o * 0.4), t * 0.3 * q, 0, TAU); g.fill(); } if (k > 0.75) for (let i = 0; i < 6; i++) { g.fillStyle = T.f[i % 3]; g.beginPath(); g.arc(x + (r() - 0.5) * t * 0.9, y - t * (0.15 + r() * 0.5), 2.4, 0, TAU); g.fill(); } }
    else { g.fillStyle = '#8d8798'; g.fillRect(x - t * 0.1, y - t * 0.7, t * 0.2, t * 0.7); g.fillStyle = '#c9c2cf'; g.fillRect(x + t * 0.01, y - t * 0.7, t * 0.09, t * 0.7); Art.glow(g, x, y - t * 0.92, t * 1.3, '#ffd98a', 0.4); g.fillStyle = '#ffe9a8'; g.fillRect(x - t * 0.17, y - t * 1.06, t * 0.34, t * 0.34); g.fillStyle = '#6f687d'; g.beginPath(); g.moveTo(x - t * 0.36, y - t * 1.04); g.lineTo(x, y - t * 1.38); g.lineTo(x + t * 0.36, y - t * 1.04); g.fill(); g.fillRect(x - t * 0.24, y - t * 0.74, t * 0.48, t * 0.08); }
  }
}
function buildLayer(h) {
  const g = lctx, def = h.def, [x0, y0, x1, y1] = h.bounds, r = Art.rng(h.id * 31 + 13), n1 = Art.noise(5), n2 = Art.noise(12), out = q => polyPath(q, def.poly), S = Art.shade;
  garden(g, h, r); setWorld(g); g.lineJoin = 'round';
  // the course stands on a plinth: its long shadow, stone sides, then the timber wall. Only the part outside the outline shows
  cast(SLAB + WALL); g.save(); g.translate(SX, SY); out(g); g.fillStyle = g.strokeStyle = 'rgba(30,12,56,.42)'; g.lineWidth = 0.9; g.stroke(); g.fill(); g.restore();
  // everything in the plinth is lower than the turf, so heights run from -SLAB
  solid(g, out, -SLAB, 0.02, '#7d6f86', '#a79bab', 0.98); g.save(); setAt(g, -SLAB * 0.5); out(g); g.strokeStyle = 'rgba(40,18,60,.0)'; g.restore(); solid(g, out, -0.1, WALL, '#7a4a30', '#b97e4c', 0.86); setAt(g, WALL); out(g); g.strokeStyle = '#dca86c'; g.lineWidth = 0.7; g.stroke();
  // wood grain and pegs along the cap, and a sunlit edge
  out(g); g.setLineDash([0.05, 0.42]); g.strokeStyle = 'rgba(94,48,30,.55)'; g.lineWidth = 0.68; g.stroke(); g.setLineDash([]); out(g); g.strokeStyle = 'rgba(255,236,196,.55)'; g.lineWidth = 0.42; g.stroke(); out(g); g.strokeStyle = '#d39c61'; g.lineWidth = 0.34; g.stroke(); setWorld(g);
  // the turf, seen inside the outline: mown stripes, nap, a cool edge under the wall and the wall's cast shadow
  g.save(); out(g); g.clip(); g.fillStyle = '#3f9f55'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.fillStyle = 'rgba(255,250,170,.13)'; for (let x = Math.floor(x0); x < x1; x += 2) g.fillRect(x, y0, 1, y1 - y0);
  setScreen(g); let ax = 1e9, ay = 1e9, bx = -1e9, by = -1e9; for (const [x, y] of [[x0, y0], [x1, y1]]) { proj(x, y); ax = Math.min(ax, PX); ay = Math.min(ay, PY); bx = Math.max(bx, PX); by = Math.max(by, PY); }
  const k = View.s; Art.grain(g, ax, ay, bx - ax, by - ay, 2, (x, y) => (n1(x / k * 0.6, y / k * 0.6) - 0.5) * 0.6 + (n2(x / k * 9, y / k * 12) - 0.5) * 0.6, '#f0f5a0', '#08304a', 0.3);
  g.fillStyle = Art.grad(g, ax, by, bx, ay, 'rgba(30,14,80,.24)', 'rgba(0,0,0,0)', 'rgba(255,236,160,.22)'); g.fillRect(ax, ay, bx - ax, by - ay); setWorld(g);
  // slopes: a lit and a shaded side, chevrons pointing the way the ball is pushed
  def.slopes && h.terrain.filter(z => z.kind === 3).forEach((z, q) => {
    const ang = Math.atan2(z.ay, z.ax), cx = (z.minx + z.maxx) / 2, cy = (z.miny + z.maxy) / 2, l = Math.abs(Math.cos(ang)) * (z.maxx - z.minx) / 2 + Math.abs(Math.sin(ang)) * (z.maxy - z.miny) / 2, dx = Math.cos(ang) * l, dy = Math.sin(ang) * l;
    polyPath(g, def.slopes[q].p); g.fillStyle = Art.grad(g, cx - dx, cy - dy, cx + dx, cy + dy, 'rgba(255,248,170,.42)', 'rgba(120,160,80,.05)', 'rgba(16,20,80,.42)'); g.fill();
    g.lineCap = 'round'; for (let gx = z.minx + 0.6; gx < z.maxx; gx += 1.2) for (let gy = z.miny + 0.6; gy < z.maxy; gy += 1.2) { if (!inZone(z, gx, gy)) continue; g.save(); g.translate(gx, gy); g.rotate(ang); for (const [c, o] of [['rgba(20,30,60,.35)', 0.04], ['rgba(255,255,240,.62)', 0]]) { g.strokeStyle = c; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.2 + o, -0.2 + o); g.lineTo(0.1 + o, o); g.lineTo(-0.2 + o, 0.2 + o); g.stroke(); } g.restore(); }
  });
  // sunk hazards: the far lip throws a shadow in, the near lip catches the sun
  const pit = (P, w) => { g.save(); polyPath(g, P); g.clip(); cast(0.28); g.beginPath(); g.rect(x0 - 9, y0 - 9, x1 - x0 + 18, y1 - y0 + 18); const o = P.map(p => [p[0] + SX, p[1] + SY]); addPoly(g, o); g.fillStyle = 'rgba(40,14,60,.34)'; g.fill('evenodd'); g.restore(); polyPath(g, P); g.strokeStyle = w; g.lineWidth = 0.09; g.stroke(); };
  for (const P of def.sand || []) {
    const z = mkZone(1, P); polyPath(g, P); g.fillStyle = Art.grad(g, z.minx, z.maxy, z.maxx, z.miny, '#c99a5e', '#efd193', '#fbe6b4'); g.fill();
    g.save(); polyPath(g, P); g.clip(); g.lineWidth = 0.04; for (let y = z.miny - 0.5; y < z.maxy + 0.5; y += 0.24) for (const [c, o] of [['rgba(150,96,50,.4)', 0], ['rgba(255,250,225,.6)', 0.06]]) { g.strokeStyle = c; g.beginPath(); for (let x = z.minx; x <= z.maxx + 0.2; x += 0.2) g.lineTo(x, y + o + Math.sin(x * 1.7 + y * 0.6) * 0.12); g.stroke(); } g.restore(); pit(P, '#8cc060');
  }
  for (const P of def.water || []) {
    const z = mkZone(2, P); polyPath(g, P); g.fillStyle = Art.grad(g, z.minx, z.maxy, z.maxx, z.miny, '#1c5fa6', '#2f98c9', '#7fdcdf'); g.fill();
    g.save(); polyPath(g, P); g.clip(); for (let i = 0; i < 46; i++) { const x = lerp(z.minx, z.maxx, r()), y = lerp(z.miny, z.maxy, r()), w = 0.1 + r() * 0.3; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,245,.6)' : 'rgba(20,50,130,.3)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - 0.07, x + w, y); g.stroke(); }
    // lily pads
    for (let i = 0; i < 4; i++) { const x = lerp(z.minx + 0.3, z.maxx - 0.3, r()), y = lerp(z.miny + 0.3, z.maxy - 0.3, r()), q = 0.15 + r() * 0.1, a = r() * TAU; g.fillStyle = 'rgba(12,30,80,.4)'; g.beginPath(); g.arc(x - 0.05, y + 0.06, q, 0, TAU); g.fill(); g.fillStyle = i % 2 ? '#5fb85a' : '#7ccb62'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, q, a, a + 5.6); g.fill(); if (i === 1) { g.fillStyle = '#ffb3cf'; g.beginPath(); g.arc(x, y, 0.08, 0, TAU); g.fill(); g.fillStyle = '#fff4c0'; g.beginPath(); g.arc(x, y, 0.035, 0, TAU); g.fill(); } } g.restore(); pit(P, '#cfc3b4');
  }
  // the wall's own shadow on the turf, from the edges that stand between it and the sun
  cast(WALL); g.beginPath(); g.rect(x0 - 9, y0 - 9, x1 - x0 + 18, y1 - y0 + 18); addPoly(g, def.poly.map(p => [p[0] + SX, p[1] + SY])); g.fillStyle = 'rgba(26,12,70,.34)'; g.fill('evenodd');
  out(g); g.strokeStyle = 'rgba(16,20,60,.3)'; g.lineWidth = 0.24; g.stroke(); g.restore();
  if (def.bridge) {
    const [a, b, c, d] = def.bridge; g.fillStyle = 'rgba(26,12,70,.4)'; cast(0.25); g.fillRect(a + SX, b + SY, c - a, d - b);
    g.fillStyle = '#b98350'; g.fillRect(a - 0.1, b, c - a + 0.2, d - b); for (let x = a - 0.1; x < c + 0.05; x += 0.35) { g.fillStyle = S('#c08a55', (r() - 0.5) * 0.35); g.fillRect(x, b, 0.33, d - b); g.fillStyle = 'rgba(60,28,40,.55)'; g.fillRect(x + 0.32, b, 0.03, d - b); g.fillStyle = 'rgba(255,240,205,.4)'; g.fillRect(x + 0.27, b, 0.04, d - b); for (const y of [b + 0.12, d - 0.12]) { g.fillStyle = '#5b3424'; g.beginPath(); g.arc(x + 0.16, y, 0.03, 0, TAU); g.fill(); } }
    for (const y of [b, d]) solid(g, q => { q.beginPath(); q.moveTo(a - 0.1, y); q.lineTo(c + 0.1, y); }, 0, 0.16, '#6b3f2a', '#e0ac70', 0.1);
  }
  // hedges in timber boxes, and bumper posts, back ones first
  const rot = View.b !== 0, far = p => rot ? p[0] : p[1];
  for (const P of def.blocks || []) { cast(0.45); g.save(); g.translate(SX, SY); polyPath(g, P); g.fillStyle = 'rgba(26,12,70,.4)'; g.fill(); g.restore(); const pa = q => polyPath(q, P); solid(g, pa, 0, 0.3, '#7a4a30', '#a86f44'); setAt(g, 0.3); pa(g); g.strokeStyle = '#e0ac70'; g.lineWidth = 0.1; g.stroke(); g.save(); pa(g); g.clip(); const z = mkZone(1, P); for (const [l, o, q] of [[-0.35, 0, 1], [0, 0.05, 0.8], [0.3, 0.11, 0.42]]) { const rr2 = Art.rng(7); g.fillStyle = S('#4f9a48', l); for (let x = z.minx; x < z.maxx + 0.2; x += 0.24) for (let y = z.miny; y < z.maxy + 0.2; y += 0.24) { dirToWorld(o * View.s, -o * View.s); g.beginPath(); g.arc(x + (rr2() - 0.5) * 0.12 + WX, y + (rr2() - 0.5) * 0.12 + WY, 0.19 * q, 0, TAU); g.fill(); } } g.restore(); setWorld(g); }
  for (const [x, y, q] of (def.posts || []).slice().sort((p, o) => far(p) - far(o))) { const c = z => o => { o.beginPath(); o.arc(x, y, z, 0, TAU); }; cast(0.5); g.fillStyle = 'rgba(26,12,70,.4)'; g.beginPath(); g.arc(x + SX * 0.6, y + SY * 0.6, q, 0, TAU); g.fill(); solid(g, c(q), 0, 0.34, '#c23a4c', '#ff6a6a'); solid(g, c(q), 0.34, 0.48, '#c9bccb', '#fffaf0'); setAt(g, 0.48); c(q * 0.5)(g); g.fillStyle = '#ff6a6a'; g.fill(); setWorld(g); }
  // tee mat and cup
  cast(0.06); g.save(); g.translate(h.tee[0], h.tee[1]); if (rot) g.rotate(-Math.PI / 2); g.fillStyle = 'rgba(26,12,70,.35)'; g.fillRect(-0.56, -0.44, 1.05, 1.02); g.fillStyle = '#2b6f8a'; g.fillRect(-0.5, -0.5, 1, 1); g.strokeStyle = 'rgba(255,252,235,.85)'; g.lineWidth = 0.05; g.strokeRect(-0.42, -0.42, 0.84, 0.84); g.restore();
  g.fillStyle = 'rgba(255,252,200,.18)'; g.beginPath(); g.arc(h.cx, h.cy, 0.95, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,240,.4)'; g.lineWidth = 0.04; g.setLineDash([0.16, 0.12]); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#140a1c'; g.beginPath(); g.arc(h.cx, h.cy, CUP, 0, TAU); g.fill(); setScreen(g); proj(h.cx, h.cy); const cr = CUP * View.s, fx = PX, fy = PY; g.save(); g.beginPath(); g.arc(fx, fy, cr, 0, TAU); g.clip(); g.fillStyle = '#5b4a3e'; g.fillRect(fx - cr, fy - cr, cr * 2, cr * 2); g.fillStyle = '#140a1c'; g.beginPath(); g.arc(fx, fy + cr * 0.4, cr, 0, TAU); g.fill(); g.restore(); g.strokeStyle = '#fffdf2'; g.lineWidth = Math.max(1.5, View.s * 0.05); g.beginPath(); g.arc(fx, fy, cr, 0, TAU); g.stroke();
  // the flag stands up the page whatever the view's turn, with its shadow on the turf
  const fl = Math.max(26, Math.min(84, View.s * 1.7)), pole = (dx, dy, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + dx, fy + dy); g.stroke(); }; g.lineCap = 'round'; pole(-fl * 0.6, fl * 0.42, 'rgba(26,12,70,.35)', 3); g.fillStyle = 'rgba(26,12,70,.35)'; g.beginPath(); g.moveTo(fx - fl * 0.6, fy + fl * 0.42); g.lineTo(fx - fl * 0.2, fy + fl * 0.5); g.lineTo(fx - fl * 0.42, fy + fl * 0.29); g.fill();
  pole(0, -fl, Art.OUT, 4.5); pole(0, -fl, '#fffaf0', 2.2); g.beginPath(); g.moveTo(fx + 1, fy - fl); g.quadraticCurveTo(fx + fl * 0.3, fy - fl * 1.04, fx + fl * 0.56, fy - fl * 0.86); g.quadraticCurveTo(fx + fl * 0.3, fy - fl * 0.78, fx + 1, fy - fl * 0.6); g.closePath(); g.strokeStyle = Art.OUT; g.lineWidth = 2.6; g.stroke(); g.fillStyle = Art.grad(g, fx, 0, fx + fl * 0.56, 0, '#d92f55', '#ff5a72', '#ff9a8a'); g.fill(); if (fl > 34) { g.fillStyle = '#fff'; g.font = `900 ${fl * 0.24}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(G_HOLE(h)), fx + fl * 0.19, fy - fl * 0.8); }
  Art.vignette(g, W, H, 0.4);
}
const G_HOLE = h => HOLES.indexOf(h.def) + 1;

// ---------- the live scene: the cached layer, then everything that moves
function drawScene(G) {
  const h = G.h;
  if (View.key !== h.id + '|' + W + '|' + H) { layout(h); buildLayer(h); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
  setWorld(ctx);
  if (h.nr) {
    pose(h, G.ball.tick, View.mv); const m = View.mv;
    for (let r = 0; r < h.nr; r++) {
      const o = r * 13, slide = h.rects[r].slide, arm = () => { ctx.beginPath(); for (let i = 0; i < 4; i++) { const x = m[o + 2 * i], y = m[o + 2 * i + 1]; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
      // its shadow on the turf, sides, top, then a lit edge. Blades are painted boards, sliders are striped gates
      cast(0.5); ctx.save(); ctx.translate(SX * 0.7, SY * 0.7); arm(); ctx.fillStyle = 'rgba(26,12,70,.38)'; ctx.fill(); ctx.restore();
      solid(ctx, arm, 0, 0.38, slide ? '#a8561f' : '#9c2a48', slide ? '#ffb637' : '#ff6276'); setAt(ctx, 0.38); arm(); ctx.save(); ctx.clip();
      const ux = m[o + 2] - m[o], uy = m[o + 3] - m[o + 1], vx = m[o + 6] - m[o], vy = m[o + 7] - m[o + 1], long = Math.hypot(ux, uy) > Math.hypot(vx, vy), lx = long ? ux : vx, ly = long ? uy : vy, qx = long ? vx : ux, qy = long ? vy : uy;
      ctx.strokeStyle = '#fff6e2'; ctx.lineWidth = 0.17; ctx.beginPath(); for (let i = 0.5; i < 9; i++) { const t = i / 9, d = 0.07; ctx.moveTo(m[o] + lx * (t - d) - qx * 0.1, m[o + 1] + ly * (t - d) - qy * 0.1); ctx.lineTo(m[o] + lx * (t + d) + qx * 1.1, m[o + 1] + ly * (t + d) + qy * 1.1); } ctx.stroke(); ctx.restore();
      arm(); ctx.strokeStyle = 'rgba(255,244,214,.8)'; ctx.lineWidth = 0.04; ctx.stroke(); setWorld(ctx);
    }
    for (let r = 0; r < h.nr; r++) if (!h.rects[r].slide) { const o = r * 13, hub = q => g => { g.beginPath(); g.arc(m[o + 11], m[o + 12], q, 0, TAU); }; solid(ctx, hub(0.27), 0.38, 0.62, '#6b3f2a', '#ffd23f'); setAt(ctx, 0.62); hub(0.12)(ctx); ctx.fillStyle = '#fff6d0'; ctx.fill(); setWorld(ctx); }
  }
  if (G.players.length) {
    G.players.forEach((p, i) => { if (i !== G.cur && !p.done && p.str > 0) drawBall(p.x, p.y, p.color, 0.5); });
    const P = G.P;
    if (G.ball.state !== 1) drawBall(G.ball.x, G.ball.y, P.color, G.phase === 'water' ? 0.35 : 1);
    if (G.aiming() && SETTINGS.guide && (P.cpu < 0 || G.cpuS)) drawGuide(G.pv, G.pvN, SETTINGS.guide === 1);
  }
  setScreen(ctx);
}
// a lit ball, baked per colour and size, standing on its shadow
const Balls = {};
function drawBall(x, y, col, a) {
  const r = R * View.s, key = col + '|' + Math.round(r * 4), c = Balls[key] || (Balls[key] = Art.ball(r, DPR, col, null, 1.2)), d = r * 2 + 4;
  setScreen(ctx); proj(x, y); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(26,12,70,.42)'; ctx.beginPath(); ctx.ellipse(PX - r * 0.55, PY + r * 0.42, r * 1.15, r * 0.72, -0.5, 0, TAU); ctx.fill();
  ctx.drawImage(c, PX - d / 2, PY - d / 2 - r * 0.25, d, d); ctx.globalAlpha = 1; setWorld(ctx);
}
// dots along the preview path: the first leg bright, the bounce dimmer
function drawGuide(pv, n, short) {
  let left = short ? 3 : 1e9;
  for (let s = 0; s < n - 1; s++) {
    const ax = pv[2 * s], ay = pv[2 * s + 1], bx = pv[2 * s + 2], by = pv[2 * s + 3], len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    for (let t = 0.35; t < len && left > 0; t += 0.42, left -= 0.42) {
      const x = ax + (bx - ax) * t / len, y = ay + (by - ay) * t / len; ctx.globalAlpha = s ? 0.5 : 1; ctx.fillStyle = 'rgba(30,14,60,.5)'; ctx.beginPath(); ctx.arc(x - 0.02, y + 0.03, 0.08, 0, TAU); ctx.fill(); ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(x, y, 0.062, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function fitText(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
const FONT = 'Rubik, system-ui, sans-serif';
// one chip per player: colour, name, total vs par, strokes on this hole
function drawChips(G) {
  const ps = G.players, n = ps.length, compact = W < 700, gap = 6, ch = 40;
  const x0 = compact ? 10 : 130, area = compact ? W - 70 : W - 200, y = compact ? 30 : 8;
  const cw = Math.min(200, (area - (n - 1) * gap) / n), sx = x0 + (area - (cw * n + gap * (n - 1))) / 2;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const p = ps[i], x = sx + i * (cw + gap), cur = i === G.cur && G.phase !== 'over', ink = cur ? '#1a1030' : '#f1f7f2';
    Art.plate(ctx, x, y, cw, ch, p.color, 6, cur ? '#ffd23f' : '#16183a'); if (cur) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x + 6, y, cw - 8, ch * 0.46); }
    ctx.textAlign = 'left'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(fitText(p.name, cw - 56), x + 13, y + 14);
    const t = cardTotal(p.card), played = p.card.some(v => v != null);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = cur ? '#3a3050' : '#aeb2e6';
    ctx.fillText(played ? `Total ${t} (${relText(t - cardPar(p.card))})` : 'Total -', x + 13, y + 29);
    ctx.textAlign = 'right'; ctx.font = `900 20px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(p.str ? String(p.str) : '·', x + cw - 10, y + 20);
  }
}
function drawHoleInfo(G) {
  const h = G.h, compact = W < 700;
  Art.plate(ctx, compact ? 4 : 6, compact ? 3 : 6, compact ? W - 62 : 122, compact ? 23 : 50, null, 6); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#f4f1ff';
  if (compact) { ctx.font = `700 12px ${FONT}`; ctx.fillText(fitText(`Hole ${G.hole + 1}/${HOLE_COUNT} · ${h.name} · Par ${h.par} · Limit ${strokeLimit(h.par)}`, W - 70), 10, 14); }
  else {
    ctx.font = `800 13px ${FONT}`; ctx.fillText(`HOLE ${G.hole + 1} / ${HOLE_COUNT}`, 12, 16);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = '#aeb2e6'; ctx.fillText(fitText(`Par ${h.par} · Limit ${strokeLimit(h.par)}`, 112), 12, 32);
    ctx.fillText(fitText(h.name, 112), 12, 46);
  }
}
function meter(x, y, w, hgt, v, label, col) {
  ctx.fillStyle = 'rgba(22,24,58,.92)'; rr(x - 6, y - 22, w + 12, hgt + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = col; rr(x, y, Math.max(hgt, w * v), hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = '#f1f7f2'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
function banner(text, sub, t, col) { Art.banner(ctx, W, H, text, sub, t, col, 1, 0.42); }
function prompt(text) { Art.prompt(ctx, W, text, H - 30); }
function notice(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H * 0.3;
  ctx.fillStyle = 'rgba(255,210,63,0.95)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#1a1030'; ctx.fillText(text, W / 2, y);
}
function star(x, y, r1, r2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / 5; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}
// confetti and water drops
const Confetti = {
  list: [],
  burst(n, cols, x = W / 2, y = H * 0.42) {
    if (this.list.length > 300) return;
    for (let i = 0; i < n; i++) this.list.push({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 840, vy: -120 - Math.random() * 400, r: 3 + Math.random() * 4, a: Math.random() * TAU, va: (Math.random() - 0.5) * 16, c: cols[i % cols.length], life: 1.2 + Math.random() * 0.8 });
  },
  draw(dt) {
    if (!this.list.length) return;
    for (const p of this.list) {
      p.vy += 700 * dt; p.vx *= 1 - 0.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.life -= dt;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = clamp(p.life, 0, 1);
      star(0, 0, p.r, p.r * 0.45); ctx.fill(); ctx.restore();
    }
    this.list = this.list.filter(p => p.life > 0 && p.y < H + 20);
  },
};
