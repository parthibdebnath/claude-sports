// world/src/kit.js: what the island is built from on the 3D stage (shared/stage.js): materials, and a builder for one place with walls, roofs, windows, signs and lights.
// A place is built in its own metres: x to the right of its middle, y back from its front edge, z up. Everything of one material becomes one shape
const PI = Math.PI, OUT = Art.OUT, sh = Art.shade, FONT = Art.FONT;
const K3 = { live: [], trees: {}, flags: [], lamps: [], glows: [], smoke: [], fires: [], chase: [], fuse: null };   // K3.m: materials. The lists are what places leave behind for the renderer
const wrapUV = (g, s) => {   // the picture of a wall in metres, whichever way the wall faces. On a slope it runs up the slope
  for (let i = 0; i < g.p.length; i += 3) { const x = g.p[i], y = g.p[i + 1], z = g.p[i + 2], a = g.n[i], b = g.n[i + 1], h = Math.hypot(a, b), k = i / 3 * 2; if (h < 0.24) { g.u[k] = x / s; g.u[k + 1] = y / s; } else { g.u[k] = (-x * b + y * a) / h / s; g.u[k + 1] = z / h / s; } } return g;
};
function kitMats() {
  const S = Stage, M = o => S.mat(o), grey = v => `rgb(${v | 0},${v | 0},${v | 0})`, T = (paint, h, n = 512) => S.tex(n, n, (g, w) => paint(g, w, Art.rng(5)), h && ((g, w) => h(g, w, Art.rng(5))));
  // rows of blocks: n across, m up, every other row shifted. Each keeps its own tone; the joints are lower
  const blocks = (n, m, gap, lo, hi, joint, shift = 0.5) => [(g, w, r) => { g.fillStyle = grey(joint); g.fillRect(0, 0, w, w); const a = w / n, b = w / m; for (let j = 0; j < m; j++) for (let i = -1; i < n; i++) { const x = (i + (j & 1 ? shift : 0)) * a, s = Art.rng(j * 97 + ((i + n) % n) * 13 + 3)(); g.fillStyle = grey(lo + (hi - lo) * s); g.fillRect(x + gap, j * b + gap, a - gap * 2, b - gap * 2); } }, (g, w) => { g.fillStyle = grey(60); g.fillRect(0, 0, w, w); const a = w / n, b = w / m; for (let j = 0; j < m; j++) for (let i = -1; i < n; i++) { g.fillStyle = grey(180); g.fillRect((i + (j & 1 ? shift : 0)) * a + gap, j * b + gap, a - gap * 2, b - gap * 2); } }];
  const brick = blocks(5, 14, 3, 186, 252, 214), stone = blocks(3, 6, 2.4, 214, 252, 176), plank = [(g, w, r) => { for (let j = 0; j < 12; j++) { g.fillStyle = grey(205 + r() * 46); g.fillRect(0, j * w / 12, w, w / 12); g.globalAlpha = 0.25; for (let i = 0; i < 14; i++) { g.fillStyle = r() < 0.5 ? '#8a8078' : '#fff'; g.fillRect(r() * w, (j + r()) * w / 12, w * (0.1 + r() * 0.4), 1); } g.globalAlpha = 1; g.fillStyle = '#6e645e'; g.fillRect(0, j * w / 12, w, 3); } }, (g, w) => { for (let j = 0; j < 12; j++) { const q = g.createLinearGradient(0, j * w / 12, 0, (j + 1) * w / 12); q.addColorStop(0, grey(40)); q.addColorStop(0.12, grey(200)); q.addColorStop(1, grey(150)); g.fillStyle = q; g.fillRect(0, j * w / 12, w, w / 12); } }];
  const tile = [(g, w, r) => { const n = 10, m = 8; g.fillStyle = grey(120); g.fillRect(0, 0, w, w); for (let j = 0; j < m; j++) for (let i = -1; i < n; i++) { const s = Art.rng(j * 31 + ((i + n) % n) * 7 + 1)(), x = (i + (j & 1) / 2) * w / n, y = w - (j + 1) * w / m, h = w / m; const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, grey(150 + s * 40)); q.addColorStop(1, grey(214 + s * 40)); g.fillStyle = q; g.beginPath(); g.roundRect(x + 1.5, y, w / n - 3, h - 1, [0, 0, 12, 12]); g.fill(); } }, (g, w) => { const n = 10, m = 8; g.fillStyle = grey(20); g.fillRect(0, 0, w, w); for (let j = 0; j < m; j++) for (let i = -1; i < n; i++) { const x = (i + (j & 1) / 2) * w / n, y = w - (j + 1) * w / m, h = w / m, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, grey(60)); q.addColorStop(1, grey(230)); g.fillStyle = q; g.beginPath(); g.roundRect(x + 1.5, y, w / n - 3, h - 1, [0, 0, 12, 12]); g.fill(); } }];
  const ridge = [(g, w) => { for (let i = 0; i < 16; i++) { const q = g.createLinearGradient(i * w / 16, 0, (i + 1) * w / 16, 0); q.addColorStop(0, grey(196)); q.addColorStop(0.5, grey(250)); q.addColorStop(1, grey(196)); g.fillStyle = q; g.fillRect(i * w / 16, 0, w / 16 + 1, w); } }, (g, w) => { for (let i = 0; i < 16; i++) { const q = g.createLinearGradient(i * w / 16, 0, (i + 1) * w / 16, 0); q.addColorStop(0, grey(30)); q.addColorStop(0.5, grey(220)); q.addColorStop(1, grey(30)); g.fillStyle = q; g.fillRect(i * w / 16, 0, w / 16 + 1, w); } }];
  const hedge = [(g, w, r) => { g.fillStyle = grey(110); g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { g.fillStyle = grey(130 + r() * 125); g.beginPath(); g.ellipse(r() * w, r() * w, 3 + r() * 8, 2 + r() * 5, r() * 3, 0, TAU); g.fill(); } }, (g, w, r) => { g.fillStyle = grey(30); g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { g.fillStyle = grey(60 + r() * 195); g.beginPath(); g.ellipse(r() * w, r() * w, 3 + r() * 8, 2 + r() * 5, r() * 3, 0, TAU); g.fill(); } }];
  K3.m = {
    paint: M({ rough: 0.45, clear: 0.35 }), matte: M({ rough: 0.88 }), metal: M({ rough: 0.35, metal: 0.85 }), chrome: M({ rough: 0.12, metal: 1 }), gold: M({ rough: 0.24, metal: 0.9, col: '#ffc94a' }), cloth: M({ rough: 0.9, sheen: 0.5, two: 1 }), leaf: M({ rough: 0.9, sheen: 0.5, tex: T(...hedge), bump: 0.05 }),
    brick: M({ rough: 0.85, tex: T(...brick), bump: 0.012 }), stone: M({ rough: 0.8, tex: T(...stone), bump: 0.01 }), plank: M({ rough: 0.75, tex: T(...plank), bump: 0.012 }), tile: M({ rough: 0.6, tex: T(...tile), bump: 0.03, clear: 0.15 }), corr: M({ rough: 0.45, metal: 0.25, tex: T(...ridge, 256), bump: 0.03 }), snow: Place.floorMat('snow', { cast: 1 }), turf: Place.floorMat('grass', {}), sand: Place.floorMat('sand', {}), tarmac: Place.floorMat('asphalt', {}), white: Place.floorMat('painted', {}),
    pane: M({ rough: 0.08, clear: 1 }), paper: M({ rough: 0.8 }), glass: M({ rough: 0.05, clear: 1, blend: 1, cast: 0, two: 1, col: '#cfeef6' }), neon: M({ flat: 1, glow: 0.5, cast: 0 }), bulb: M({ flat: 1, glow: 0.6, cast: 0 }), flat: M({ rough: 0.7, cast: 0 }), ice: M({ rough: 0.1, clear: 1 }), pool: M({ water: 1.6, rough: 0.06, clear: 1, cast: 0, col: '#34c3dc' }),
  };
  K3.size = { brick: 1.7, stone: 2.2, plank: 2.4, tile: 2.6, corr: 2, leaf: 1.6, snow: 8, turf: 5, sand: 6, tarmac: 5, white: 5 };
  // every sign on the island on one sheet, two across
  const ROW = 128, COL = 768, list = Object.keys(SIGNS), rows = Math.ceil(list.length / 2); K3.sheet = { list, rows };
  K3.m.sign = M({ rough: 0.5, cast: 0, tex: S.tex(COL * 2, ROW * rows, g => list.forEach((id, i) => { const [text, bg, fg, rim, st] = SIGNS[id], x = (i & 1) * COL, y = (i >> 1) * ROW; g.save(); g.beginPath(); g.rect(x, y, COL, ROW); g.clip(); g.fillStyle = bg; g.fillRect(x, y, COL, ROW); g.strokeStyle = rim || fg; g.lineWidth = 7; g.beginPath(); g.roundRect(x + 11, y + 11, COL - 22, ROW - 22, 20); g.stroke(); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 84; do g.font = `${st || '900'} ${f}px ${FONT}`; while (g.measureText(text).width > COL - 80 && (f -= 3) > 20); g.fillText(text, x + COL / 2, y + ROW * 0.55); g.restore(); }), null, { sharp: 1 }) });
}
// what each place's sign says and how it is painted: [words, board, letters, rim, weight]
const SIGNS = {
  skiing: ['SKIING', '#c8323c', '#ffffff'], curling: ['CURLING', '#7a4a2c', '#ffe9b8', '#ffc94a'], icehockey: ['ICE HOCKEY', '#0e1c3c', '#8fe8ff', '#2ec5ff', 'italic 900'], 'sevens-rush': ['SOCCER', '#1f6b45', '#fff6dc'], football: ['AMERICAN FOOTBALL', '#7c2430', '#ffd98a'], athletics: ['ATHLETICS', '#f4efe4', '#b0402c', '#c9a35a'],
  tabletennis: ['TABLE TENNIS', '#20283a', '#ffb45a'], badminton: ['BADMINTON', '#0f5146', '#fff4d6', '#e0b050'], wikirace: ['WIKI RACE', '#174a52', '#ffe6a6', '#e0b050', '800'], chess: ['CHESS', '#ffffff', '#1d5a48', '#1d5a48', '800'], pool: ['POOL', '#123c2e', '#ffcf6a', '#ffcf6a'], bowling: ['BOWLING', '#ff6a55', '#fff6e0', '#fff6e0', 'italic 900'],
  pinball: ['PINBALL', '#16122c', '#ff6fd0', '#4ff0ff', 'italic 900'], airhockey: ['AIR HOCKEY', '#241454', '#ffe14a', '#ff5aa8', 'italic 900'], bumper: ['BUMPER CARS', '#d8343a', '#fff4d8', '#ffd23f'], discgolf: ['DISC GOLF', '#5a3c26', '#f0e4c4', '#e88a3a', '800'], golf: ['MINI GOLF', '#ff9ac0', '#ffffff', '#ffffff'], sumo: ['SUMO', '#241a1e', '#ffd98a', '#c8323c'],
  tennis: ['TENNIS', '#1f5b3a', '#ffffff', '#e6e05a'], wordbomb: ['WORD BOMB', '#20304e', '#ffb03a', '#ff6a4a', 'italic 900'], dodgeball: ['DODGEBALL', '#e8483f', '#fff6e0'], basketball: ['BASKETBALL', '#148a92', '#ffe0a0', '#ff8a5a'], racing: ['RACING', '#16161e', '#ffffff', '#e8483f', 'italic 900'], frisbee: ['ULTIMATE FRISBEE', '#4f9a4a', '#ffffff'],
  volleyball: ['VOLLEYBALL', '#1f8fc0', '#fff6d8', '#ffd23f'], waterslides: ['WATER SLIDES', '#15808a', '#ffffff', '#ffd23f', 'italic 900'], carfootball: ['CAR FOOTBALL', '#2a3a52', '#ffd23f', '#ff8a2e'], hotel: ['GRAND HOTEL', '#5a1f34', '#ffe0a0', '#e0b050', '800'],
  old: ['‹ OLD TOWN', '#8a4a38', '#fff6e0', '#fff6e0', '800'], snowp: ['‹ SNOW PEAK', '#3c6ea8', '#fff6e0', '#fff6e0', '800'], arcade: ['ARCADE STREET ›', '#5a3a9a', '#fff6e0', '#fff6e0', '800'], beach: ['BEACH ›', '#2f8fa8', '#fff6e0', '#fff6e0', '800'], motor: ['MOTOR PARK ›', '#c9453c', '#fff6e0', '#fff6e0', '800'], gardens: ['‹ GARDENS', '#3f8a55', '#fff6e0', '#fff6e0', '800'],
};
const signUV = id => { const i = K3.sheet.list.indexOf(id), n = K3.sheet.rows; return [(i & 1) / 2 + 0.002, 1 - ((i >> 1) + 1) / n + 0.0008, 0.496, 1 / n - 0.0016]; };

const VG = Geo, Y = Object.assign({}, X, { m: new Float32Array(12) });   // Y: a second place to work out a shape's own turn, so that X keeps where it goes
// a frustum on a rectangle: walls that lean in, for hipped roofs and tents. curl: how much the slope sags, lift: how far the corners turn up
function hipGeo(w, d, h, w2, d2, curl = 0, lift = 0, n = 8) {
  const g = VG.make(), C = (u, s) => { const k = u * (1 + curl) - curl * u * u, a = lerp(w, w2, k) / 2, b = lerp(d, d2, k) / 2, q = Math.abs(s * 2 - 1); return [a, b, h * u + lift * (1 - u) ** 2 * q ** 5]; };
  for (let f = 0; f < 4; f++) { const o = g.p.length / 3, m = 12; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const u = j / n, s = i / m, [a, b, z] = C(u, s), t = s * 2 - 1, p = [[t * a, -b], [a, t * b], [-t * a, b], [-a, -t * b]][f]; VG.vert(g, p[0], p[1], z, 0, 0, 1, s, u); } VG.quads(g, o, m, n); }
  VG.smooth(g); const o = g.p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) VG.vert(g, x * w2 / 2, y * d2 / 2, h, 0, 0, 1, x, y); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return g;
}
// a half barrel along y, w wide, h high, d long
function vaultGeo(w, h, d, n = 20) { const g = VG.make(); for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) { const a = PI - i / n * PI, c = Math.cos(a), s = Math.sin(a), nx = c / w * 2, nz = s / h, l = Math.hypot(nx, nz); VG.vert(g, c * w / 2, (j - 0.5) * d, s * h, nx / l, 0, nz / l, i / n * w * 1.3, j * d); } for (let i = 0; i < n; i++) g.i.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); return g; }
// an upright flat shape t thick from its outline in x and z, its face at y = 0 looking to the front
const upright = (pts, t = 0.15, b = 0.02) => VG.move(VG.slab(pts, t, b), Y.at(0, t, 0).rx(PI / 2).copy());
const archPts = (w, h, r = w / 2, n = 14) => { const o = [[-w / 2, 0], [w / 2, 0]], c = h - r; for (let i = 0; i <= n; i++) { const a = i / n * PI; o.push([Math.cos(a) * w / 2, c + Math.sin(a) * r]); } return o; };
const starPts = (n, r0, r1, a0 = PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const a = a0 + i * PI / n, r = i & 1 ? r1 : r0; return [Math.cos(a) * r, Math.sin(a) * r]; });

class Build {
  constructor(v) { this.v = v; this.parts = {}; this.signs = []; this.glows = []; this.M = null; }
  // adds a shape. X must hold where it goes
  add(m, g, col, wrap = 1) { const o = VG.move(g, X.copy(), col); if (wrap && K3.size[m]) wrapUV(o, K3.size[m]); (this.parts[m] || (this.parts[m] = [])).push(o); return this; }
  box(m, x, y, z, w, d, h, col, r = 0.05, a = 0) { X.at(x, y, z + h / 2).rz(a); return this.add(m, VG.box(w, d, h, Math.min(r, w * 0.45, d * 0.45, h * 0.45), 2), col); }
  // from x0 to x1 and y0 to y1
  mass(m, x0, x1, y0, y1, z, h, col, r = 0.06) { return this.box(m, (x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, h, col, r); }
  cyl(m, x, y, z, r, h, col, r1 = r, s = 20) { X.at(x, y, z); return this.add(m, VG.lathe([[0, 0], [r, 0], [r1, h], [0, h]], s), col, 0); }
  lathe(m, x, y, z, prof, col, s = 28, k = 1) { X.at(x, y, z).sc(k); return this.add(m, VG.lathe(prof, s), col, 0); }
  ball(m, x, y, z, r, col, sz = r, s = 20) { X.at(x, y, z).sc(r, r, sz); return this.add(m, VG.ball(s), col, 0); }
  tube(m, pts, r, col, closed, s = 7) { X.at(0, 0, 0); return this.add(m, VG.tube(pts, r, s, closed), col, 0); }
  up(m, x, y, z, pts, t, col, a = 0, k = 1) { X.at(x, y, z).rz(a).sc(k, 1, k); return this.add(m, upright(pts, t), col); }
  slab(m, x, y, z, pts, h, col, b = 0.04) { X.at(x, y, z); return this.add(m, VG.slab(pts, h, b), col); }
  // a roof with its ridge along x (or y). o: {over, t, ends: material of the gables, end: their colour, snow}
  gable(m, x, y, z, w, d, h, col, o = {}) {
    const al = o.along === 'y', span = al ? w : d, len = (al ? d : w) + (o.over == null ? 0.5 : o.over) * 2, ov = o.over == null ? 0.5 : o.over, t = o.t || 0.18, ang = Math.atan2(h, span / 2), L = (span / 2 + ov) / Math.cos(ang), rot = al ? PI / 2 : 0;
    for (const s of [-1, 1]) { X.at(x, y, z).rz(rot).go(0, s * (span / 2 + ov) / 2, h - (span / 2 + ov) / 2 * Math.tan(ang) + t * 0.5).rx(-s * ang); this.add(m, VG.box(len, L, t, 0.04, 2), col); if (o.snow) { X.at(x, y, z).rz(rot).go(0, s * (span / 2 + ov) / 2, h - (span / 2 + ov) / 2 * Math.tan(ang) + t * 0.5).rx(-s * ang).go(0, 0, t * 0.5 + 0.1); this.add('snow', VG.box(len - 0.1, L - 0.12, 0.26, 0.12, 3), '#fbfdff'); } }
    if (o.ends) for (const s of [-1, 1]) { X.at(x, y, z).rz(rot + PI / 2 * s).go(0, -(al ? d : w) / 2, 0); this.add(o.ends, upright([[-span / 2, 0], [span / 2, 0], [0, h]], 0.2), o.end); } return this;
  }
  hip(m, x, y, z, w, d, h, col, w2 = w * 0.4, d2 = 0.1, curl = 0, lift = 0) { X.at(x, y, z); return this.add(m, hipGeo(w, d, h, w2, d2, curl, lift), col); }
  vault(m, x, y, z, w, d, h, col, a = 0) { X.at(x, y, z).rz(a); return this.add(m, vaultGeo(w, h, d), col, 0); }
  // a window in a wall that faces the front (a: turned). o: {col frame, pane, nx, ny bars, arch, sill, y: how far out}
  win(x, y, z, w, h, o = {}) {
    const a = o.a || 0, f = o.f || 0.09, fc = o.col || '#fff6e4', at = (dx, dy, dz) => X.at(x, y, z).rz(a).go(dx, dy, dz);
    if (o.arch) { at(0, 0, 0); this.add('paint', upright(archPts(w + f * 2, h + f, (w + f * 2) / 2), 0.12), fc, 0); at(0, -0.03, f * 0.6); this.add('pane', upright(archPts(w, h - f * 0.6), 0.08, 0), o.pane || '#ffd98c', 0); }
    else { at(0, 0.03, h / 2); this.add('paint', VG.box(w + f * 2, 0.16, h + f * 2, 0.03, 1), fc); at(0, -0.045, h / 2); this.add('pane', VG.box(w, 0.06, h, 0), o.pane || '#ffd98c', 0); }
    const nx = o.nx == null ? 2 : o.nx, ny = o.ny == null ? 2 : o.ny, b = 0.045; for (let i = 1; i < nx; i++) { at(-w / 2 + i * w / nx, -0.08, h / 2); this.add('paint', VG.box(b, 0.05, h * (o.arch ? 0.96 : 1), 0), fc); } for (let i = 1; i < ny; i++) { at(0, -0.08, i * h / ny); this.add('paint', VG.box(w, 0.05, b, 0), fc); }
    if (o.sill !== 0) { at(0, -0.1, -f); this.add('paint', VG.box(w + 0.34, 0.26, 0.09, 0.02, 1), o.sill || fc); } return this;
  }
  // the way in, at the door's x. o: {col, frame, w, h, y, glow, arch}
  door(o = {}) {
    const x = this.v.dx, w = o.w || 1.7, h = o.h || 2.3, y = o.y == null ? 0.9 : o.y, c = o.col || '#c8323c', f = o.frame || '#fff6e4', z = o.z || 0.12;
    if (o.arch) this.up('paint', x, y - 0.06, z, archPts(w + 0.36, h + 0.2), 0.2, f); else this.box('paint', x, y, z, w + 0.36, 0.3, h + 0.2, f, 0.04);
    for (const s of [-1, 1]) { this.box('paint', x + s * w / 4, y - 0.17, z, w / 2 - 0.04, 0.1, h - (o.arch ? w * 0.34 : 0), c, 0.03); this.box('pane', x + s * w / 4, y - 0.215, z + h * 0.42, w / 2 - 0.3, 0.05, h * (o.arch ? 0.26 : 0.42), o.pane || '#ffe2a0', 0); this.box('gold', x + s * 0.12, y - 0.27, z + h * 0.36, 0.05, 0.08, 0.34, null, 0.02); }
    this.box('stone', x, y - 0.42, 0, w + 1, 0.84, 0.12, o.step || '#e6dcc8', 0.03); this.glows.push([x, y - 0.6, 2.2, o.glow || '#ffc46a']); return this;
  }
  awning(x, y, z, w, out, c1, c2 = '#fff6e4', drop = 0.55) { const n = Math.max(3, Math.round(w / 0.42)) | 1, q = w / n, a = Math.atan2(drop, out), L = Math.hypot(drop, out); for (let i = 0; i < n; i++) { const c = i & 1 ? c2 : c1; X.at(x - w / 2 + (i + 0.5) * q, y - out / 2, z - drop / 2).rx(a); this.add('cloth', VG.box(q, L, 0.05, 0), c); X.at(x - w / 2 + (i + 0.5) * q, y - out, z - drop); this.add('cloth', VG.lathe([[0, -0.26], [q / 2, -0.16], [q / 2, 0.02], [0, 0.03]], 8), c); } return this; }
  sign(x, y, z, w, o = {}) { const h = o.h || w / 6, id = o.id || this.v.id, a = o.a || 0; X.at(x, y, z + h / 2).rz(a); this.add('paint', VG.box(w + 0.16, o.t || 0.14, h + 0.16, 0.05, 2), o.rim || SIGNS[id][3] || SIGNS[id][2]); X.at(x, y, z + h / 2).rz(a).go(0, -(o.t || 0.14) / 2 - 0.012, 0).rx(PI / 2); this.signs.push([X.copy(), '#ffffff', 0, signUV(id), w, h]); if (o.both) { X.at(x, y, z + h / 2).rz(a + PI).go(0, -(o.t || 0.14) / 2 - 0.012, 0).rx(PI / 2); this.signs.push([X.copy(), '#ffffff', 0, signUV(id), w, h]); } return this; }
  // coloured bulbs [x, y, z]. chase: they run round
  bulbs(list, cols = ['#ffe2a0'], r = 0.07) { list.forEach(([x, y, z], i) => { X.at(x, y, z).sc(r); this.add('bulb', VG.ball(8), cols[i % cols.length], 0); }); return this; }
  row(x0, y0, z0, x1, y1, z1, gap, cols, r) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / gap)); return this.bulbs(Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), lerp(y0, y1, i / n), lerp(z0, z1, i / n)]), cols, r); }
  neon(pts, col, r = 0.05, closed) { return this.tube('neon', pts, r, col, closed); }
  flag(x, y, z, col, s = 1) { K3.flags.push([this.v.x + x, -this.v.y + y, z, col]); return this; }
  tree(kind, x, y, s = 1, z = 0) { (K3.trees[kind] || (K3.trees[kind] = [])).push([this.v.x + x, -this.v.y + y, s, (x * 7 + y * 3) % 6, z + LAND]); return this; }
  lamp(x, y, z, r, col, k) { K3.lamps.push([this.v.x + x, -this.v.y + y, z + LAND, r, col, k]); return this; }
  live(f) { K3.live.push({ v: this.v, f }); return this; }
  // the way into an open pitch: an arch with its sign, or two posts and a board beside the path where you come from the north
  // (the camera looks north, so an arch there would stand in front of whoever comes in)
  gate(o = {}) { const v = this.v, x = v.dx, y = v.north ? v.d - 0.3 : 0.3, c = o.col || '#fff6e4', w = o.w || 3.4;
    if (v.north) { for (const s of [-1, 1]) { this.box(o.m || 'paint', x + s * 1.5, y, 0, 0.3, 0.3, 1.1, c, 0.06); this.ball('gold', x + s * 1.5, y, 1.22, 0.17); } const q = x < 0 ? 1 : -1, a = x + q * 3.7; for (const s of [-1, 1]) this.box(o.m || 'paint', a + s * 1.5, y + 0.06, 0, 0.18, 0.18, 1.5, c, 0.04); this.sign(a, y - 0.06, 0.9, 3.4, { both: 1 }); this.glows.push([x, y + 0.6, 2.4, o.glow || '#ffe0a0']); return this; }
    for (const s of [-1, 1]) { this.box(o.m || 'paint', x + s * w / 2, y, 0, 0.34, 0.34, 3, c, 0.06); this.ball('gold', x + s * w / 2, y, 3.14, 0.18); } this.box(o.m || 'paint', x, y, 2.72, w + 0.6, 0.26, 0.22, c); this.sign(x, y - 0.06, 2.06 + (o.dz || 0), Math.min(w - 0.4, o.sw || 3), { both: 1 }); this.glows.push([x, y - 0.6 * v.out, 2.4, o.glow || '#ffe0a0']); return this; }
  done() {
    const at = [this.v.x, -this.v.y, LAND], out = []; for (const m in this.parts) { const l = m === 'glass' ? [[at[0], at[1], at[2], 1, 0, '#ffffff', -0.74]] : [at]; const b = Stage.still(Stage.mesh(this.parts[m].length > 1 ? VG.join(this.parts[m]) : this.parts[m][0]), K3.m[m], l); b.kind = m; out.push(b); }
    if (this.signs.length) out.push(Stage.still(K3.quad || (K3.quad = Stage.mesh(VG.grid(1, 1))), K3.m.sign, this.signs.map(([m, c, g, uv, w, h]) => { const q = Float32Array.from(m); for (let r = 0; r < 12; r += 4) { q[r] *= w; q[r + 1] *= h; q[r + 3] += at[r / 4]; } return [q, c, g, uv]; })));
    for (const [x, y, r, c] of this.glows) K3.glows.push([at[0] + x, at[1] + y, r, c]); return out;
  }
}
