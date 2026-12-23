// render.js: camera, the cached court and stadium, players, ball or shuttle, effects and HUD. Drawn with the resort's kit (shared/art.js, figure.js)
// The court, stands and net never move, so they are drawn once per resize into two layers. Each frame only
// draws the players, the ball and the HUD on top

let cv, ctx, W = 0, H = 0, DPR = 1, PX = 0, PY = 0, PK = 0;
const CAM = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0, rx: 1, F: 1, cx: 0, cy: 0 };
let bgLayer = null, netLayer = null, layerKey = '';

// look from (x, y, z) towards (tx, ty, tz)
function setCam(x, y, z, tx, ty, tz) {
  let fx = tx - x, fy = ty - y, fz = tz - z; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
  // right = forward x up(0,0,1), then the true up = right x forward
  let rx = fy, ry = -fx; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
  Object.assign(CAM, { x, y, z, fx, fy, fz, rx, ry, ux: ry * fz, uy: -rx * fz, uz: rx * fy - ry * fx });
}
// world to screen: sets PX, PY and PK (pixels per metre at that depth). Returns false behind the camera
function proj(x, y, z) {
  const dx = x - CAM.x, dy = y - CAM.y, dz = z - CAM.z, d = dx * CAM.fx + dy * CAM.fy + dz * CAM.fz;
  if (d < 0.1) return false;
  const sx = dx * CAM.rx + dy * CAM.ry, sy = dx * CAM.ux + dy * CAM.uy + dz * CAM.uz;
  PK = CAM.F / d; PX = CAM.cx + sx * PK; PY = CAM.cy - sy * PK; return true;
}
// fit the whole court, with room for the far player and the HUD, to the screen
function fitCam(S) {
  const h = S.len / 2, back = S.bounce ? 3.3 : 1.4;
  // portrait screens need a steeper, higher view to keep the court wide enough
  const tall = H > W * 0.9 ? 1.35 : 1;
  if (S.bounce) setCam(0, -h - 9.5, tall > 1 ? 13.5 : 9.4, 0, 0.8, 0); else setCam(0, -h - 5.6, tall > 1 ? 9 : 5.7, 0, 0.4, 0);
  CAM.F = 1; CAM.cx = 0; CAM.cy = 0;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const pts = [[-S.dhw - 1.2, -h - back, 0], [S.dhw + 1.2, -h - back, 0], [-S.dhw - 1.2, h + back, 0], [S.dhw + 1.2, h + back, 0], [0, h + back, 2.3], [0, -h - 0.6, 2.1]];
  for (const [x, y, z] of pts) { proj(x, y, z); x0 = Math.min(x0, PX); x1 = Math.max(x1, PX); y0 = Math.min(y0, PY); y1 = Math.max(y1, PY); }
  // landscape screens keep a band of stadium above the court
  const top = tall > 1 ? Math.max(96, H * 0.15) : Math.max(58, H * 0.19), bot = isTouch ? H * 0.04 : H * 0.03;
  const F = Math.min(W * 0.96 / (x1 - x0), (H - top - bot) / (y1 - y0));
  CAM.F = F; CAM.cx = W / 2 - (x0 + x1) / 2 * F; CAM.cy = top - y0 * F + Math.max(0, (H - top - bot - (y1 - y0) * F) * 0.5);
}

// the kit's camera: screen x and y, depth, pixels per metre
function pt(x, y, z, o) { proj(x, y, z); o[0] = PX; o[1] = PY; o[2] = -PK; o[3] = PK; }
// the ground point under a pixel, for textures that follow the perspective
function unproj(sx, sy) {
  const a = (sx - CAM.cx) / CAM.F, b = -(sy - CAM.cy) / CAM.F, dx = CAM.fx + CAM.rx * a + CAM.ux * b, dy = CAM.fy + CAM.ry * a + CAM.uy * b, dz = CAM.fz + CAM.uz * b;
  const t = dz < -1e-4 ? -CAM.z / dz : 1e4; GX = CAM.x + dx * t; GY = CAM.y + dy * t;
}
let GX = 0, GY = 0;

function initView(canvas) {
  cv = canvas; ctx = cv.getContext('2d');
  const rs = () => { DPR = Math.min(1.5, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); layerKey = ''; };
  addEventListener('resize', rs); rs();
  if (document.fonts) document.fonts.ready.then(() => { layerKey = ''; });
}

// ---------- cached layers
function layer() { const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); return [c, g]; }
// a polygon in the world, cut at a plane just in front of the camera (the side stands run past it)
function path(g, pts) {
  const dep = p => (p[0] - CAM.x) * CAM.fx + (p[1] - CAM.y) * CAM.fy + ((p[2] || 0) - CAM.z) * CAM.fz - 1, put = (x, y, z) => { proj(x, y, z); g.lineTo(PX, PY); };
  g.beginPath(); let a = pts[pts.length - 1], da = dep(a);
  for (const b of pts) { const db = dep(b); if (da > 0 !== db > 0) { const t = da / (da - db); put(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2] || 0, b[2] || 0, t)); } if (db > 0) put(b[0], b[1], b[2] || 0); a = b; da = db; }
  g.closePath();
}
function poly(g, pts, fill) { path(g, pts); g.fillStyle = fill; g.fill(); }
const rect = (x0, y0, x1, y1, z = 0) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
function line3(g, a, b, col, w) { g.beginPath(); proj(a[0], a[1], a[2] || 0); g.moveTo(PX, PY); proj(b[0], b[1], b[2] || 0); g.lineTo(PX, PY); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
let ballSpr = null, ballR = 5;
function ensureLayers(m) {
  const key = W + 'x' + H + m.sport + (m.surf ? m.surf.name : '');
  if (key === layerKey) return; layerKey = key;
  if (bgLayer) bgLayer.width = netLayer.width = 0;
  fitCam(m.S); let g;
  [bgLayer, g] = layer(); (m.S.bounce ? stadium : hall)(g, m);
  [netLayer, g] = layer(); drawNet(g, m.S);
  ballR = Math.max(5, CAM.F / 26 * 0.12);
  ballSpr = Art.ball(ballR, DPR, '#d6ee3a', (q, R) => { q.strokeStyle = '#fbfff0'; q.lineWidth = R * 0.2; for (const d of [-1, 1]) { q.beginPath(); q.arc(d * R * 1.25, 0, R * 0.95, 0, TAU); q.stroke(); } }, 1.1);
}
// ground texture inside a polygon: f(x, y) works in metres
function ground(g, pts, f, light, dark, amp) {
  g.save(); path(g, pts); g.clip(); let y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { proj(x, y, 0); y0 = Math.min(y0, PY); y1 = Math.max(y1, PY); }
  y0 = Math.max(0, y0); y1 = Math.min(H, y1); Art.grain(g, 0, y0, W, y1 - y0, 2.5, (sx, sy) => { unproj(sx, sy); return f(GX, GY); }, light, dark, amp); g.restore();
}
// a painted line on the floor, slightly worn. Real width in metres, never under a pixel
function mark(g, x0, y0, x1, y1, w, col) {
  const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l; proj((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const q = Math.max(w / 2, (ny ? 1.5 : 0.8) / PK); poly(g, [[x0 + nx * q, y0 + ny * q], [x1 + nx * q, y1 + ny * q], [x1 - nx * q, y1 - ny * q], [x0 - nx * q, y0 - ny * q]], col);
}
// one bank of seats. at(u, row, dz) gives the world point u metres along, on a row, dz above its tread. Back rows first
function seats(g, r, u0, u1, rows, at, body, lit, fill, haze) {
  const S = Art.shade;
  for (let j = rows - 1; j >= 0; j--) {
    const c = S(body, (lit - 0.12) - j * 0.012); poly(g, [at(u0, j, 0), at(u1, j, 0), at(u1, j + 1, 0), at(u0, j + 1, 0)], S(c, 0.1)); poly(g, [at(u0, j, 0), at(u1, j, 0), at(u1, j, -0.5), at(u0, j, -0.5)], S(c, -0.28));
    for (let u = u0 + 0.4; u < u1 - 0.3; u += 0.62 + r() * 0.12) {
      // aisles every nine metres, and a few empty seats
      if (Math.abs((u + 90) % 9) < 0.9 || r() > fill) continue; const p = at(u, j + 0.5, 0.5); if (!proj(p[0], p[1], p[2]) || PX < -20 || PX > W + 20 || PY < -20 || PY > H + 40) continue;
      Art.fan(g, PX, PY, PK * 1.05, r, haze - lit * 0.4);
    }
    for (let u = Math.ceil((u0 + 90) / 9) * 9 - 90; u < u1; u += 9) if (u > u0) poly(g, [at(u, j, 0.02), at(u + 0.9, j, 0.02), at(u + 0.9, j + 1, 0.02), at(u, j + 1, 0.02)], 'rgba(255,240,220,.13)');
  }
}
// a board along a wall: words in a font that fits its panel
function board(g, a, b, z0, z1, col, ink, word) {
  poly(g, [[...a, z0], [...b, z0], [...b, z1], [...a, z1]], col); poly(g, [[...a, z1 - 0.07], [...b, z1 - 0.07], [...b, z1], [...a, z1]], 'rgba(255,255,255,.35)');
  proj(...a, (z0 + z1) / 2); const x0 = PX, y0 = PY, k0 = PK; proj(...b, (z0 + z1) / 2); const l = Math.hypot(PX - x0, PY - y0), k = (k0 + PK) / 2;
  g.save(); g.translate((x0 + PX) / 2, (y0 + PY) / 2); g.rotate(Math.atan((PY - y0) / (PX - x0 || 1))); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 ${Math.min(k * (z1 - z0) * 0.66, l / word.length * 1.35)}px ${Art.FONT}`; g.fillText(word, 0, 0); g.restore();
}
function floorShadow(g, x, y, rx, ry, a = 0.3) { proj(x, y, 0); g.fillStyle = `rgba(38,14,60,${a})`; g.beginPath(); g.ellipse(PX - PK * rx * 0.5, PY + PK * 0.03, PK * rx, PK * ry, 0, 0, TAU); g.fill(); }
// a still person standing or sitting around the court
function extra(g, x, y, h, kit, look, pose, z = 0) { const f = Art.person(look, kit, 1.12); f.x = x; f.y = y; f.z = z; f.h = h; f.pose = pose; Art.solve(f, 9); if (!z) Art.shadow(g, f, pt, 0.6, 0.2); Art.fig(g, f, pt); }
const SIT = [0.05, 0, 0, 1.5, 0.12, 0, 1.5, 0.12, 0, 0.4, 0.2, 1.4, -0.2, 0.4, 0.2, 1.4, -0.2, 1, 0, 0];
const CREW = { shirt: '#24406e', shorts: '#e8dcc0', trim: '#ffd23f' };
const LINE_J = [{ skin: '#a8673f', hair: '#1c120c', style: 'cap' }, { skin: '#f0c9a0', hair: '#5a3820', style: 'pony' }, { skin: '#e9b48a', hair: '#2a1a12', style: 'cap' }, { skin: '#7a4a2c', hair: '#141010', style: 'bun' }];
const CROUCH = [0.7, 0, 0, 0.9, 0.35, -0.5, 0.9, 0.35, -0.5, 0.6, 0.1, 0.9, -0.3, 0.6, 0.1, 0.9, -0.3, 1, 0, 0];
function umpire(g, x) {
  const w = PK => Math.max(1.5, PK * 0.07); floorShadow(g, x, 0, 0.9, 0.22); proj(x, 0, 0); const lw = w(PK);
  for (const sx of [-0.4, 0.4]) for (const sy of [0.4, -0.4]) line3(g, [x + sx, sy, 0], [x + sx * 0.7, sy * 0.7, 1.75], sx > 0 ? '#e9eef5' : '#93a0b8', lw);
  for (const z of [0.5, 1, 1.4]) line3(g, [x - 0.36, -0.36, z], [x + 0.36, -0.36, z], '#b9c4d6', lw * 0.8);
  poly(g, [[x - 0.4, -0.35, 1.75], [x + 0.4, -0.35, 1.75], [x + 0.4, -0.35, 2], [x - 0.4, -0.35, 2]], '#1d3f86'); poly(g, [[x + 0.3, 0.4, 2], [x + 0.36, -0.35, 2], [x + 0.36, -0.35, 2.3], [x + 0.3, 0.4, 2.3]], '#2f62c4');
  extra(g, x + 0.05, 0.1, Math.PI, { shirt: '#1c2950', shorts: '#d9cdb4', long: 1, trim: '#fff' }, { skin: '#c98b5e', hair: '#2a1a12', style: 'cap' }, SIT, 1.55);
}
// tennis: an open-air show court late in the afternoon
function stadium(g, m) {
  const S = m.S, h = S.len / 2, surf = m.surf, r = Art.rng(11), n1 = Art.noise(3), n2 = Art.noise(9), sh = Art.shade, B = h + 7.5, Wd = S.dhw + 6.5, near = -h - 11;
  proj(0, 400, 0); const hz = PY;
  g.fillStyle = Art.grad(g, 0, Math.min(-60, hz - H * 0.4), 0, Math.max(40, hz), '#2f7fd0', '#7cc2ec', '#ffdcae'); g.fillRect(0, 0, W, H);
  proj(0, B + 14, 0); const far = PK; Art.glow(g, W * 0.8, hz - far * 7, far * 16, '#fff0cc', 0.9);
  Art.clouds(g, W, hz - far * 11, hz - far * 7, 5, far * 1.5, 4);
  Art.ridge(g, 0, W, hz + 2, far * 5, '#93a9bd', 5, 160); Art.ridge(g, 0, W, hz + 4, far * 3.4, '#6f8f8e', 8, 90);
  g.fillStyle = Art.grad(g, 0, hz, 0, hz + far * 9, '#6f9a5a', '#8fae66'); g.fillRect(0, hz + 2, W, far * 12);
  for (let i = 0; i < 26; i++) Art.tree(g, W * (i + r()) / 26, hz + far * 1.5, far * (5 + r() * 3), i % 3 ? '#4f8a5a' : '#6c9a4e', r);
  // the bowl: the far stand, then the sides. The left bank faces the sun, the right one has its back to it
  const rows = 9, R = [0.85, 0.52], up = 1.5;
  seats(g, r, -Wd - 8, Wd + 8, rows, (u, j, dz) => [u, B + j * R[0], up + j * R[1] + dz], '#5b5f9e', 0.02, 0.9, 0.14);
  // the rim of the far stand: a wall, flags and floodlight masts
  { const yb = B + rows * R[0], zb = up + rows * R[1]; poly(g, [[-Wd - 8, yb, zb], [Wd + 8, yb, zb], [Wd + 8, yb, zb + 0.9], [-Wd - 8, yb, zb + 0.9]], '#e9e2d6'); poly(g, [[-Wd - 8, yb, zb + 0.75], [Wd + 8, yb, zb + 0.75], [Wd + 8, yb, zb + 0.95], [-Wd - 8, yb, zb + 0.95]], '#ffffff');
    const fc = ['#ff6a3d', '#1fb5e8', '#ffd23f', '#3ccf8e', '#ff4f8b']; for (let i = -5; i <= 5; i++) { const x = i * 2.3; line3(g, [x, yb, zb + 0.9], [x, yb, zb + 2.7], '#f4f0e8', Math.max(1, far * 0.08)); const w = far * 1.1; proj(x, yb, zb + 2.65); g.fillStyle = fc[(i + 5) % 5]; g.beginPath(); g.moveTo(PX, PY); g.quadraticCurveTo(PX + w * 0.5, PY - w * 0.12, PX + w, PY + w * 0.12); g.lineTo(PX + w, PY + w * 0.62); g.quadraticCurveTo(PX + w * 0.5, PY + w * 0.36, PX, PY + w * 0.55); g.fill(); } }
  for (const sd of [-1, 1]) seats(g, r, near - 4, B + 1.5, rows + 5, (u, j, dz) => [sd * (Wd + j * R[0]), u, up + j * R[1] + dz], '#5b5f9e', sd < 0 ? 0.12 : -0.16, 0.9, sd < 0 ? 0.02 : 0.3);
  // the floor around the court
  const out = { Clay: '#b3532b', Grass: '#3f8a3c' }[surf.name] || '#2f8060', court = { Clay: '#c9683a', Grass: '#57a647' }[surf.name] || '#2d66b8', all = rect(-Wd, near, Wd, B);
  poly(g, all, out); const cl = surf.name === 'Clay', gs = surf.name === 'Grass';
  const inC = rect(-S.dhw, -h, S.dhw, h); if (!cl) poly(g, inC, court); else poly(g, inC, '#c4622f');
  if (gs) for (let i = -9; i < 9; i += 1) poly(g, rect(-Wd, i * 2.2, Wd, i * 2.2 + 1.1), 'rgba(255,250,190,.11)');
  // sunlight falls across the court from the right, warm to cool; then grain at two scales, and wear where the players stand
  { proj(-Wd, 0, 0); const a = PX; proj(Wd, 0, 0); g.save(); path(g, all); g.clip(); g.fillStyle = Art.grad(g, a, H * 0.9, PX, H * 0.2, 'rgba(46,18,86,.3)', 'rgba(120,60,60,.02)', 'rgba(255,232,180,.26)'); g.fillRect(0, 0, W, H); g.restore(); }
  const wear = (x, y) => Math.exp(-(x * x) / 7) * Math.exp(-Math.pow(Math.abs(y) - h - 0.35, 2) / 1.1);
  ground(g, all, (x, y) => (n1(x * 0.3 + 9, y * 0.2) - 0.5) * 0.4 + (n2(x * (gs ? 9 : 7), y * (cl ? 1.4 : 7)) - 0.5) * (cl ? 0.6 : gs ? 0.4 : 0.14) + (n1(x * 17, y * 17) - 0.5) * 0.3 + wear(x, y) * (gs ? 1.5 : cl ? 0.5 : 0.35), gs ? '#e6cf8a' : '#ffe9c4', '#2a1050', 0.36);
  // the line paint
  const lc = cl ? '#f7e9dc' : '#fbfaf4'; for (const sd of [-1, 1]) { mark(g, sd * S.dhw, -h, sd * S.dhw, h, 0.06, lc); mark(g, sd * S.hw, -h, sd * S.hw, h, 0.06, lc); mark(g, -S.dhw, sd * h, S.dhw, sd * h, 0.1, lc); mark(g, -S.hw, sd * S.svc, S.hw, sd * S.svc, 0.06, lc); mark(g, 0, sd * h, 0, sd * (h - 0.3), 0.08, lc); }
  mark(g, 0, -S.svc, 0, S.svc, 0.06, lc);
  ground(g, inC, (x, y) => { const v = n2(x * 3, y * 3) - 0.72; return v > 0 ? -v * (cl ? 2 : 0.8) : 0; }, '#fff', cl ? '#a04a20' : gs ? '#3d7a2e' : '#24407a', 0.8);
  // the shadow of the right-hand stand, with a saw edge of spectators' heads, and the walls round the floor
  const edge = [[Wd, near]]; for (let y = near; y <= B; y += 0.35) edge.push([Wd - 2.7 - (Math.round(y / 0.35) % 2 ? 0.16 + r() * 0.1 : 0), y]); edge.push([Wd, B]); poly(g, edge, 'rgba(34,12,70,.38)');
  poly(g, rect(-Wd, B - 0.8, Wd, B), 'rgba(34,12,70,.3)'); poly(g, rect(-Wd, near, -Wd + 0.5, B), 'rgba(34,12,70,.2)');
  const words = ['RESORT OPEN', 'CLAUDE SPORTS'], cols = [['#143a86', '#ffffff'], ['#f3ecdf', '#143a86']];
  for (let i = 0; i < 5; i++) { const w = Wd * 2 / 5, x = -Wd + i * w, c = cols[i % 2]; board(g, [x, B], [x + w, B], 0, up, i % 2 ? c[0] : sh(c[0], 0.03), c[1], words[i % 2]); }
  for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) { const l = (B - near) / 5, y0 = near + i * l, c = cols[(i + 1) % 2], a = [sd * Wd, y0], b = [sd * Wd, y0 + l]; const q = sh(c[0], sd > 0 ? -0.35 : 0.06); sd < 0 ? board(g, a, b, 0, up, q, c[1], words[(i + 1) % 2]) : board(g, a, b, 0, up, q, sh(c[1], -0.25), words[(i + 1) % 2]); }
  // people and things around the court
  extra(g, -S.hw, B - 0.9, -Math.PI / 2, CREW, LINE_J[0], CROUCH); extra(g, S.hw + 0.3, B - 0.9, -Math.PI / 2, CREW, LINE_J[1], CROUCH); extra(g, Wd - 0.7, h - 1, Math.PI, CREW, LINE_J[2], CROUCH); extra(g, -Wd + 0.7, S.svc, 0, CREW, LINE_J[3], CROUCH);
  for (const y of [2.4, -2.4]) bench(g, Wd - 1.2, y, y > 0 ? '#1fb5e8' : '#ff6a3d');
  umpire(g, S.dhw + 1.9); extra(g, S.dhw + 1.1, -1, Math.PI, { shirt: '#ffd23f', shorts: '#24406e' }, LINE_J[1], CROUCH);
  Art.vignette(g, W, H, 0.42);
  if (W > H * 1.2) front(g, r);
}
// a player's bench under a parasol
function bench(g, x, y, col) {
  floorShadow(g, x, y, 1.1, 0.5, 0.26); poly(g, rect(x - 0.3, y - 0.9, x + 0.3, y + 0.9, 0.45), '#e8e2d4'); poly(g, [[x - 0.3, y - 0.9, 0.45], [x - 0.3, y + 0.9, 0.45], [x - 0.3, y + 0.9, 0.3], [x - 0.3, y - 0.9, 0.3]], '#a89c94');
  line3(g, [x, y, 0], [x, y, 2.3], '#e9eef5', Math.max(1.5, PK * 0.05)); proj(x, y, 2.35); const k = PK * 1.25, cx = PX, cy = PY;
  for (let i = 0; i < 6; i++) { const a = -1 + i / 3, b = -1 + (i + 1) / 3; g.fillStyle = Art.shade(i % 2 ? '#f7f1e4' : col, (i - 3) * 0.08); g.beginPath(); g.moveTo(cx, cy - k * 0.38); g.quadraticCurveTo(cx + a * k * 0.75, cy - k * 0.2, cx + a * k, cy + k * 0.2); g.quadraticCurveTo(cx + (a + b) / 2 * k, cy + k * 0.1, cx + b * k, cy + k * 0.2); g.quadraticCurveTo(cx + b * k * 0.75, cy - k * 0.2, cx, cy - k * 0.38); g.fill(); }
}
// the row in front of us: dark heads and shoulders in the bottom corners
function front(g, r) {
  const k = H * 0.17;
  for (const [x, dy] of [[-0.1, 0.05], [0.75, 0.32], [W / k - 0.75, 0.3], [W / k + 0.05, 0]]) { const cx = x * k, cy = H + dy * k; g.fillStyle = '#1a1030'; Art.rr(g, cx - k * 0.48, cy - k * 0.55, k * 0.96, k, k * 0.3); g.fill(); g.beginPath(); g.arc(cx, cy - k * 0.8, k * 0.26, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,214,150,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy - k * 0.8, k * 0.25, -1.3, 0.5); g.stroke(); g.beginPath(); g.moveTo(cx + k * 0.24, cy - k * 0.53); g.quadraticCurveTo(cx + k * 0.46, cy - k * 0.52, cx + k * 0.47, cy - k * 0.25); g.stroke(); }
}
// badminton: a show court in a dark hall, lit from above
function hall(g, m) {
  const S = m.S, h = S.len / 2, r = Art.rng(23), n1 = Art.noise(3), n2 = Art.noise(9), sh = Art.shade, B = h + 4.2, Wd = S.dhw + 4.4, near = -h - 6;
  g.fillStyle = Art.grad(g, 0, 0, 0, H * 0.5, '#0d0a20', '#241a44'); g.fillRect(0, 0, W, H);
  const rows = 7, R = [0.8, 0.5], up = 1;
  poly(g, [[-Wd - 9, B + 7, 3], [Wd + 9, B + 7, 3], [Wd + 9, B + 7, 11], [-Wd - 9, B + 7, 11]], '#1b1538');
  // banners on the back wall
  for (let i = -3; i <= 3; i++) { const x = i * 2.6 - 0.6, c = ['#ff6a3d', '#1fb5e8', '#ffd23f', '#3ccf8e', '#ff4f8b', '#6d7bff', '#f7f3ea'][i + 3]; poly(g, [[x, B + 6.9, 5.1], [x + 1.2, B + 6.9, 5.1], [x + 1.2, B + 6.9, 7.6], [x, B + 6.9, 7.6]], sh(c, -0.5)); poly(g, [[x + 0.6, B + 6.9, 4.9], [x + 1.2, B + 6.9, 5.1], [x + 1.2, B + 6.9, 7.6], [x + 0.6, B + 6.9, 7.6]], sh(c, -0.35)); }
  seats(g, r, -Wd - 6, Wd + 6, rows, (u, j, dz) => [u, B + j * R[0], up + j * R[1] + dz], '#3d3470', -0.2, 0.9, 0.3);
  for (const sd of [-1, 1]) seats(g, r, near - 3, B + 1, rows + 4, (u, j, dz) => [sd * (Wd + j * R[0]), u, up + j * R[1] + dz], '#3d3470', sd < 0 ? -0.1 : -0.3, 0.9, sd < 0 ? 0.26 : 0.46);
  // the sprung wooden floor in planks, then the green mat
  const all = rect(-Wd, near, Wd, B), mat = rect(-S.dhw - 0.9, -h - 0.9, S.dhw + 0.9, h + 0.9); poly(g, all, '#a3683c');
  g.save(); path(g, all); g.clip(); for (let x = -Wd; x < Wd; x += 0.35) { poly(g, rect(x, near, x + 0.35, B), ['rgba(60,20,50,.16)', 'rgba(255,214,150,.1)', 'rgba(60,20,50,.05)'][r() * 3 | 0]); line3(g, [x, near], [x, B], 'rgba(50,18,40,.28)', 1); for (let y = near + r() * 3; y < B; y += 2 + r() * 2) line3(g, [x, y], [x + 0.35, y], 'rgba(50,18,40,.35)', 1); } g.restore();
  ground(g, all, (x, y) => (n2(x * 12, y * 0.8) - 0.5) * 0.8, '#ffdca0', '#2a1040', 0.3);
  poly(g, rect(-S.dhw - 0.96, -h - 1, S.dhw + 0.86, h + 0.86), 'rgba(30,10,50,.45)'); poly(g, mat, '#1f7a58');
  ground(g, mat, (x, y) => (n1(x * 0.4, y * 0.4) - 0.5) * 0.4 + (n2(x * 22, y * 22) - 0.5) * 0.3, '#c8ffd8', '#0c2050', 0.3);
  const lc = '#f7f7ee', lsl = h - 0.76; for (const sd of [-1, 1]) { mark(g, sd * S.dhw, -h, sd * S.dhw, h, 0.05, lc); mark(g, sd * S.hw, -h, sd * S.hw, h, 0.05, lc); mark(g, -S.dhw, sd * h, S.dhw, sd * h, 0.05, lc); mark(g, -S.dhw, sd * S.svc, S.dhw, sd * S.svc, 0.05, lc); mark(g, -S.dhw, sd * lsl, S.dhw, sd * lsl, 0.05, lc); mark(g, 0, sd * S.svc, 0, sd * h, 0.05, lc); }
  // the lamps' pool of light: bright over the mat, falling to violet at the walls, with a sheen
  proj(0.8, 0.5, 0); const cx = PX, cy = PY; proj(0, -h, 0); const rad = Math.max(W * 0.2, Math.hypot(PX - cx, PY - cy) * 1.9);
  g.save(); path(g, all); g.clip(); let gr = g.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad); gr.addColorStop(0, 'rgba(255,246,214,.24)'); gr.addColorStop(0.45, 'rgba(255,240,200,.05)'); gr.addColorStop(1, 'rgba(20,8,60,.72)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (const [x, y] of [[-1.5, 4.5], [1.7, 4.5], [-1.5, -1.6], [1.7, -1.6]]) { proj(x, y, 0); g.save(); g.translate(PX, PY); g.scale(1, 0.42); Art.glow(g, 0, 0, PK * 1.7, '#fff3cf', 0.2); g.restore(); } g.restore();
  const words = ['RESORT OPEN', 'CLAUDE SPORTS'], cols = [['#1a2f7a', '#ffd23f'], ['#3a1f78', '#8fe4ff']];
  for (let i = 0; i < 5; i++) { const w = Wd * 2 / 5, x = -Wd + i * w; board(g, [x, B], [x + w, B], 0, up, cols[i % 2][0], cols[i % 2][1], words[i % 2]); proj(x + w / 2, B - 0.3, 0); g.save(); g.translate(PX, PY); g.scale(1, 0.25); Art.glow(g, 0, 0, PK * 2, cols[i % 2][1], 0.16); g.restore(); }
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) { const l = (B - near) / 4, y = near + i * l, c = cols[(i + 1) % 2]; board(g, [sd * Wd, y], [sd * Wd, y + l], 0, up, sh(c[0], sd > 0 ? -0.3 : 0), sh(c[1], sd > 0 ? -0.2 : 0), words[(i + 1) % 2]); }
  const nk = { shirt: '#2c3568', shorts: '#1a1c33', long: 1, trim: '#ffd23f' };
  extra(g, -S.hw, B - 0.7, -Math.PI / 2, nk, LINE_J[0], SIT, 0.05); extra(g, S.hw, B - 0.7, -Math.PI / 2, nk, LINE_J[1], SIT, 0.05); extra(g, -Wd + 0.8, h - 0.8, 0, nk, LINE_J[2], SIT, 0.05);
  umpire(g, S.dhw + 1.5);
  // the lamp rig across the top, with soft cones in the dusty air
  proj(0, B + 1, 7.4); const ty = H > W ? H * 0.1 : Math.max(10, H * 0.03);
  g.fillStyle = '#0a0818'; g.fillRect(0, ty - 5, W, 10); g.strokeStyle = '#3a3364'; g.lineWidth = 1.5; g.beginPath(); for (let x = 0; x < W; x += 16) { g.moveTo(x, ty - 5); g.lineTo(x + 8, ty + 5); g.lineTo(x + 16, ty - 5); } g.stroke();
  for (let i = 0; i < 6; i++) { const x = W * (i + 0.5) / 6, tx = cx + (x - cx) * 0.55; g.save(); g.globalCompositeOperation = 'lighter'; gr = g.createLinearGradient(x, ty, tx, H * 0.6); gr.addColorStop(0, 'rgba(255,240,200,.2)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 8, ty); g.lineTo(x + 8, ty); g.lineTo(tx + W * 0.09, H * 0.6); g.lineTo(tx - W * 0.09, H * 0.6); g.fill(); Art.glow(g, x, ty + 6, 44, '#fff3cf', 0.95); g.restore(); g.fillStyle = '#17122e'; Art.rr(g, x - 13, ty - 9, 26, 13, 4); g.fill(); g.fillStyle = '#fffbe8'; g.beginPath(); g.ellipse(x, ty + 5, 10, 4, 0, 0, TAU); g.fill(); }
  Art.vignette(g, W, H, 0.5); if (W > H * 1.2) front(g, r);
}
function drawNet(g, S) {
  const half = S.dhw + (S.bounce ? 0.914 : 0), n = 30, lo = S.bounce ? 0 : S.netC - 0.76, X = i => -half + 2 * half * i / n;
  // its shadow on the floor, thrown towards us and left like everything else
  poly(g, [[-half - 0.4, -0.25], [half - 0.4, -0.25], [half, 0], [-half, 0]], S.bounce ? 'rgba(38,14,60,.24)' : 'rgba(38,14,60,.16)');
  g.beginPath(); for (let i = 0; i <= n; i++) { proj(X(i), 0, netH(S, X(i))); g.lineTo(PX, PY); } for (let i = n; i >= 0; i--) { proj(X(i), 0, lo); g.lineTo(PX, PY); }
  g.closePath(); g.fillStyle = 'rgba(16,10,34,.34)'; g.fill();
  g.strokeStyle = 'rgba(12,8,26,.6)'; g.lineWidth = 0.8; g.beginPath();
  for (let x = -half; x <= half; x += 0.14) { proj(x, 0, lo); g.moveTo(PX, PY); proj(x, 0, netH(S, x)); g.lineTo(PX, PY); }
  for (let z = lo + 0.12; z < S.netP; z += 0.12) { let up = true; for (let i = 0; i <= n; i++) { if (z > netH(S, X(i))) { up = true; continue; } proj(X(i), 0, z); if (up) g.moveTo(PX, PY); else g.lineTo(PX, PY); up = false; } } g.stroke();
  proj(0, 0, 1); const k = PK, tape = (dz, col, w) => { g.beginPath(); for (let i = 0; i <= n; i++) { proj(X(i), 0, netH(S, X(i)) + dz); g.lineTo(PX, PY); } g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  tape(-0.055, '#b9b2c9', Math.max(3, k * 0.1)); tape(-0.03, '#fffdf5', Math.max(2, k * 0.065));
  if (S.bounce) line3(g, [0, 0, 0], [0, 0, S.netC - 0.02], '#f4f0ea', Math.max(2, k * 0.05));
  for (const sd of [-1, 1]) { floorShadow(g, sd * half, 0, 0.3, 0.08); const w = Math.max(3, k * 0.1); line3(g, [sd * half, 0, 0], [sd * half, 0, S.netP + 0.05], Art.OUT, w + 2); line3(g, [sd * half, 0, 0], [sd * half, 0, S.netP + 0.04], '#8d99ad', w); proj(sd * half, 0, 0); const x = PX + w * 0.2, y = PY; proj(sd * half, 0, S.netP); g.strokeStyle = '#eef3fa'; g.lineWidth = w * 0.35; g.beginPath(); g.moveTo(x, y); g.lineTo(PX + w * 0.2, PY); g.stroke(); }
}

// ---------- the players. Everyone is right-handed: the stroke is picked from the side and height of the ball
const STR = {
  idle: [0.34, 0, 0, 0.62, 0.3, -0.3, 0.5, 0.3, -0.42, 0.75, 0.1, 1.55, -0.5, 0.75, 0.2, 1.5, -0.35, 2.3, -0.5, 0],
  fw: [0.22, 0, -1.15, 0.75, 0.25, -0.35, 0.35, 0.35, -0.5, 1.2, 0.3, 1.5, 0.1, 0.1, 0.75, 0.6, 0.9, 1.9, 0.8, 0], fh: [0.2, 0, 0.15, 0.8, 0.25, -0.2, 0.1, 0.35, -0.6, 0.9, 0.2, 1.9, -0.4, 0.85, 0.65, 1.2, 0.7, 1.45, 0.95, 0], ff: [0.12, 0, 1, 0.65, 0.25, -0.1, -0.1, 0.35, -0.75, 0.5, 0.3, 1.6, -0.3, 1.7, -0.35, 2.4, -1, 3.3, -1, 0],
  bw: [0.25, 0, 1.15, 0.35, 0.35, -0.5, 0.75, 0.25, -0.35, 0.6, 0.2, 1.1, 0, 0.7, -0.5, 0.9, -0.9, 1.6, -1, 0], bh: [0.2, 0, 0, 0.1, 0.35, -0.6, 0.8, 0.25, -0.2, -0.2, 0.5, 0.3, 0.6, 1, 0.3, 1.3, 0.55, 1.5, 1, 0], bf: [0.05, 0, -0.75, -0.1, 0.35, -0.7, 0.6, 0.25, -0.1, -0.4, 0.7, 0, 0.7, 1.9, 0.7, 2.4, 0.85, 2.7, 0.7, 0],
  ow: [-0.16, 0, -0.8, 0.45, 0.2, -0.05, -0.05, 0.25, -0.55, 2.8, 0.1, 2.95, 0.1, 0.25, 1.45, 2.9, 0.35, 3.9, 0.1, 0], oh: [0.16, 0, 0.35, 0.3, 0.2, 0, -0.2, 0.25, -0.6, 1.1, 0.3, 1.7, -0.3, 2.75, 0.2, 2.85, 0.1, 2.7, 0.05, 0], of: [0.55, 0, 0.8, 0.7, 0.2, -0.1, -0.35, 0.25, -1, 0.4, 0.3, 1.2, -0.3, 1.1, -0.35, 0.8, -0.6, 0.4, -0.5, 0],
  hold: [0.12, 0, -0.5, 0.3, 0.2, -0.02, -0.12, 0.25, -0.25, 0.75, 0.05, 1.2, -0.25, 0.65, 0.15, 1.2, -0.3, 1.5, -0.25, 0],
};
const LOOKS = [{ skin: '#e9b48a', hair: '#3b2416', style: 'pony', band: '#fff8ec' }, { skin: '#a8673f', hair: '#1c120c', style: 'curls', band: '#ffd23f' }];
const FIGS = new WeakMap(), KIT = P => ({ shirt: P.color, shorts: P.i ? '#1c2d5e' : '#f7f3ea', trim: '#fff8ec', sock: '#fffdf6', shoe: P.i ? '#ffd23f' : '#fff4e4', num: P.i ? '2' : '1' });
function racket(g, f, pt) {
  const S = f.S, k = f.P[51] * f.s, l = S.bounce ? 0.3 : 0.4, a = S.bounce ? 0.19 : 0.15, b = S.bounce ? 0.15 : 0.115, w = Math.max(1.5, k * 0.04); g.lineCap = 'round';
  Art.stick(g, f, pt, -0.06, l); g.strokeStyle = Art.OUT; g.lineWidth = w * 2.1; g.stroke(); g.strokeStyle = '#d6dce8'; g.lineWidth = w; g.stroke(); Art.stick(g, f, pt, -0.06, 0.16); g.strokeStyle = '#33253f'; g.lineWidth = w * 1.7; g.stroke();
  Art.hoop(g, f, pt, l + a, a, b); g.fillStyle = 'rgba(255,252,235,.34)'; g.fill(); g.strokeStyle = Art.OUT; g.lineWidth = w * 1.9; g.stroke(); g.strokeStyle = f.kit.shirt; g.lineWidth = w; g.stroke();
}
const SCALE = 1.22;   // people are drawn a little larger than life, so they read on a small screen
function posePlayer(m, P, a, dt) {
  let f = FIGS.get(P); if (!f) { f = Art.person(LOOKS[P.i], KIT(P), SCALE); f.tool = racket; f.stroke = 'f'; f.last = 0; f.h = P.side < 0 ? Math.PI / 2 : -Math.PI / 2; FIGS.set(P, f); }
  const b = m.ball, ph = m.phase, v = Math.hypot(P.vx, P.vy); f.S = m.S; f.x = lerp(P.px, P.x, a); f.y = lerp(P.py, P.y, a);
  const pick = () => { f.stroke = b.z > 2 ? 'o' : (b.x - P.x) * -P.side >= -0.1 ? 'f' : 'b'; };
  if (P.swing > f.last + 0.01) pick(); f.last = P.swing;
  let p = STR.idle;
  if (P.swing > 0) p = STR[f.stroke + (P.swing > 0.72 ? 'h' : 'f')];
  else if (ph === 'toss' && P === m.server) p = m.S.bounce ? STR.ow : STR.hold;
  else if (ph === 'serve' && P === m.server) p = STR.hold;
  else if (P.ready) { pick(); p = STR[f.stroke + 'w']; }
  else if (ph === 'dead' && m.pt > 0.35 && m.msg) { const w = m.lastWin; p = w === undefined ? STR.idle : w === P.i ? Art.POSE.cheer : Art.POSE.sad; }
  else if (ph === 'over') p = m.score.winner === P.i ? Art.POSE.cheer : Art.POSE.sad;
  else if (ph === 'intro') p = Art.POSE.stand;
  f.pose = p; f.hold = P.ready || P.swing > 0; f.run += ((v > 0.5 ? Math.min(1, v / 3.5) : 0) - f.run) * Math.min(1, dt * 12); f.phase = P.run * 1.15;
  // face the net, turning with a hard run
  const want = Math.atan2(-P.side * 3.2, P.vx * (P.ready || P.swing > 0 ? 0.15 : 0.8)); f.h += (want - f.h) * Math.min(1, dt * 10);
  f.ex = b.x; f.ey = b.y; Art.solve(f, dt, P.swing > 0 ? 34 : 13); return f;
}

const Fx = Art.puffs(48); let shake = 0;
// what the player sees for each of the match's events (ui.js passes them in)
function seeFx(m, f) {
  const b = m.ball, cl = m.S.bounce && m.surf.name === 'Clay';
  if (f.k === 'hit') { Fx.ring(b.x, b.y, b.z, 0.55 + f.v * 0.5, '#fff6d8', 0.22); if (f.v > 0.9) { shake = 0.12; Fx.burst(b.x, b.y, b.z, 6, 2.5, ['#fff6d8', '#ffd23f'], 1.6, 0.25); } }
  else if (f.k === 'bounce' && f.v > 1.5) Fx.burst(f.x, f.y, 0, cl ? 10 : 5, cl ? 1.5 : 1, cl ? ['#e09a6a', '#c9683a'] : m.surf.name === 'Grass' ? ['#a9d67c', '#d8c890'] : ['#dfe8f6', '#fff'], cl ? 2.4 : 1.5, 0.45);
  else if (f.k === 'land') Fx.ring(f.x, f.y, 0, 0.5, '#fff', 0.4);
  else if (f.k === 'point') { m.lastWin = f.w; if (f.big) for (const c of [-3, 3]) Fx.burst(c, m.players[f.w].y * 0.8, 2.5, 12, 5, ['#ffd23f', '#ff6a3d', '#1fb5e8', '#fff'], 2.6, 0.9); }
}
function drawBall(m, a) {
  const b = m.ball, S = m.S; if (b.z < 0) return;
  const x = lerp(b.px, b.x, a), y = lerp(b.py, b.y, a), z = lerp(b.pz, b.z, a); if (!proj(x - z * 0.12, y - z * 0.05, 0)) return;
  // the shadow stays close under the ball: it is how the players read the bounce
  const sr = Math.max(2.5, PK * 0.1) * (1 + z * 0.08); ctx.fillStyle = `rgba(30,8,54,${clamp(0.5 - z * 0.06, 0.16, 0.5)})`; ctx.beginPath(); ctx.ellipse(PX, PY, sr, sr * 0.42, 0, 0, TAU); ctx.fill();
  const tr = m.trail; ctx.lineCap = 'round';
  for (let i = 1; i < tr.length; i++) { proj(tr[i - 1][0], tr[i - 1][1], tr[i - 1][2]); const x0 = PX, y0 = PY; proj(tr[i][0], tr[i][1], tr[i][2]); ctx.globalAlpha = i / tr.length * 0.42; ctx.strokeStyle = S.bounce ? '#f4ffb0' : '#ffffff'; ctx.lineWidth = Math.max(1, PK * 0.15 * i / tr.length); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(PX, PY); ctx.stroke(); }
  ctx.globalAlpha = 1; proj(x, y, z); const cx = PX, cy = PY;
  if (S.bounce) {
    const r = Math.max(4, PK * 0.12), s = r / ballR, d = (ballR + 2) * 2 * s; ctx.save(); ctx.translate(cx, cy); ctx.drawImage(ballSpr, -d / 2, -d / 2, d, d); ctx.restore(); return;
  }
  // the shuttle points its cork along its flight: a skirt of feathers, shaded on the far side from the lamps
  const r = Math.max(3.4, PK * 0.075); let dx = 0, dy = -1; if (Math.hypot(b.vx, b.vy, b.vz) > 0.5) { proj(x - b.vx * 0.05, y - b.vy * 0.05, z - b.vz * 0.05); dx = PX - cx; dy = PY - cy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
  const L = r * 3.1, wd = r * 1.6, nx = -dy, ny = dx, at = (u, v) => { AX = cx + dx * u + nx * v; AY = cy + dy * u + ny * v; }; let AX, AY;
  ctx.beginPath(); at(0, r * 0.6); ctx.moveTo(AX, AY); at(L, wd); ctx.lineTo(AX, AY); at(L * 1.12, 0); ctx.quadraticCurveTo(AX, AY, cx + dx * L - nx * wd, cy + dy * L - ny * wd); at(0, -r * 0.6); ctx.lineTo(AX, AY); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = Art.OUT; ctx.lineWidth = 2.4; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,130,.5)'; ctx.lineWidth = 1; ctx.beginPath(); for (const q of [-0.5, 0, 0.5]) { at(r * 0.4, q * r * 0.6); ctx.moveTo(AX, AY); at(L, q * wd * 1.3); ctx.lineTo(AX, AY); } at(L * 0.55, wd * 0.72); ctx.moveTo(AX, AY); at(L * 0.55, -wd * 0.72); ctx.lineTo(AX, AY); ctx.stroke();
  ctx.fillStyle = '#e8c48a'; ctx.strokeStyle = Art.OUT; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#d8344a'; ctx.beginPath(); ctx.arc(cx + dx * r * 0.5, cy + dy * r * 0.5, r * 0.4, 0, TAU); ctx.fill();
}

// ---------- the frame
// dt is the frame's own, so people's legs and their way over the court run on one clock
function drawWorld(m, a, still, step) {
  ensureLayers(m); const dt = still ? 0 : step;
  let ox = 0, oy = 0; if (shake > 0) { shake -= dt; ox = (Math.random() - 0.5) * shake * 40; oy = (Math.random() - 0.5) * shake * 40; }
  Fx.step(dt); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgLayer, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, ox * DPR, oy * DPR);
  // the bounce mark stays until the next point (a clay court keeps every mark longer)
  if (m.mark && m.S.bounce && proj(m.mark.x, m.mark.y, 0)) { ctx.fillStyle = m.surf.name === 'Clay' ? 'rgba(96,30,10,.6)' : 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(PX, PY, PK * 0.13, PK * 0.055, 0, 0, TAU); ctx.fill(); }
  const b = m.ball, far = m.players[1], near = m.players[0], bf = lerp(b.py, b.y, a) > 0, ff = posePlayer(m, far, a, dt), nf = posePlayer(m, near, a, dt);
  Art.shadow(ctx, ff, pt); Art.shadow(ctx, nf, pt);
  // back to front: the far side, the net, the near side. The ball goes before or after its side's player by distance
  if (bf && b.y > far.y) drawBall(m, a); Art.fig(ctx, ff, pt); if (bf && b.y <= far.y) drawBall(m, a);
  ctx.setTransform(1, 0, 0, 1, ox * DPR, oy * DPR); ctx.drawImage(netLayer, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, ox * DPR, oy * DPR);
  if (!bf && b.y > near.y) drawBall(m, a); Art.fig(ctx, nf, pt); if (!bf && b.y <= near.y) drawBall(m, a);
  Fx.draw(ctx, pt, 0.5);
  // the line call, next to the mark
  if (m.msg && /Out|Long|Wide/.test(m.msg.sub || '') && m.mark && proj(m.mark.x, m.mark.y, 0.4)) Art.txt(ctx, 'OUT', PX, PY, Math.max(16, PK * 0.7), '#ff6a5a', 'center', true, 900);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

// ---------- HUD
function scoreboard(m) {
  const sc = m.score, s = Math.max(12, Math.min(17, W / 60)), x = Math.max(10, W * 0.012), y = Math.max(10, H * 0.015), g = ctx, F = (w, z = s) => { g.font = `${w} ${z}px ${Art.FONT}`; };
  F(800); g.textBaseline = 'middle';
  const nameW = Math.max(...m.players.map(p => g.measureText(p.name).width)) + s * 2.6, boxes = [sc.boxes(0), sc.boxes(1)], nb = Math.max(boxes[0].length, boxes[1].length), bw = s * 1.75, rh = s * 1.95, w = nameW + nb * bw + s * 2.8;
  g.fillStyle = 'rgba(10,6,30,.32)'; Art.rr(g, x - 1, y + 3, w + 2, rh * 2 + 2, 8); g.fill();
  for (let i = 0; i < 2; i++) {
    const P = m.players[i], ry = y + i * (rh + 2), cy = ry + rh / 2 + 1; g.fillStyle = '#16183a'; g.fillRect(x, ry, w, rh); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x, ry, w, 1.5); g.fillStyle = P.color; g.fillRect(x, ry, s * 0.35, rh);
    if (sc.server === i && m.phase !== 'over') { g.fillStyle = m.S.bounce ? '#dcf53c' : '#fff'; g.beginPath(); g.arc(x + s * 0.95, cy, s * 0.22, 0, TAU); g.fill(); }
    F(800); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(P.name, x + s * 1.55, cy); g.textAlign = 'center';
    boxes[i].forEach((v, j) => { const now = j === boxes[i].length - 1 && !sc.done && m.S.bounce; g.fillStyle = now ? '#2c3170' : '#1e2150'; g.fillRect(x + nameW + bw * j + 1, ry, bw - 1, rh); F(800, s * 1.05); g.fillStyle = now ? '#fff' : 'rgba(220,220,255,.75)'; g.fillText(String(v), x + nameW + bw * (j + 0.5), cy); });
    g.fillStyle = '#ffd23f'; g.fillRect(x + w - s * 2.8, ry, s * 2.8, rh); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + w - s * 2.8, ry, s * 2.8, rh * 0.45); g.fillStyle = '#15122b'; F('italic 900', s * 1.15); g.fillText(sc.done ? '' : sc.pointLabel(i), x + w - s * 1.4, cy);
  }
  let end = y + rh * 2 + 2; if (sc.tb) { Art.txt(g, 'Tiebreak', x + 2, end + s, s, '#ffd23f'); end += s * 1.6; } return end;
}
function banner(text, sub, t, col, big) { Art.banner(ctx, W, H, text, sub, t, col || '#ffd23f', 1, 0.33, big ? 92 : 66); }
function prompt(text) { Art.prompt(ctx, W, text, H - (isTouch ? 150 : 38)); }
function tag(text, y) {
  const s = Math.max(12, Math.min(16, W / 60)); ctx.font = `800 ${s}px ${Art.FONT}`; const w = ctx.measureText(text).width + s * 1.6, x = Math.max(10, W * 0.012);
  Art.plate(ctx, x, y, w, s * 1.9, null, 5, '#d92f6e'); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `800 ${s}px ${Art.FONT}`; ctx.fillText(text, x + s * 0.8, y + s);
}
// a power meter over a charging human player
function chargeMeter(m, P, a) {
  if (!P.ready || P.cpu >= 0 || !proj(lerp(P.px, P.x, a), lerp(P.py, P.y, a), 2.75)) return;
  const w = Math.max(34, PK), h = Math.max(6, PK * 0.12), k = Math.min(1, P.ready.t / 0.5);
  ctx.fillStyle = Art.OUT; Art.rr(ctx, PX - w / 2 - 2, PY - 2, w + 4, h + 4, h); ctx.fill(); ctx.fillStyle = k >= 1 ? '#ff4f8b' : '#ffd23f'; Art.rr(ctx, PX - w / 2, PY, Math.max(h, w * k), h, h / 2); ctx.fill();
}
