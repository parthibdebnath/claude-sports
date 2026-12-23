// ============================================================
//  render.js: an old brick town ground, on the 3D stage (shared/stage.js, shared/arena.js). One place in four kinds of weather: an April
//  afternoon, floodlights, rain, snow. Stage y is minus the match's y. Everything flat (names, hints, HUD) goes on the 2D canvas over it
// ============================================================
let cv = null, W = 0, H = 0, S3 = null;   // CSS pixels, as the stage wants them
const Cam = { sh: 0 };
const View = { cv: null, ctx: null, W: 0, H: 0, dpr: 1, sinT: 0.6, cosT: 0.8, t: 0, wx: '', fy: 0 };   // W, H: the pixels of the 2D canvas
let PX = 0, PY = 0, PK = 1;
function proj(x, y, z) { const d = View.dpr; Stage.on(x, -y, z); if (!SP.ok) { PX = PY = -1e4; PK = 1; return; } PX = SP.x * d; PY = SP.y * d; PK = SP.k * d; }
function initView(c) {
  cv = View.cv = c; View.ctx = c.getContext('2d'); if (Stage.open(c)) buildGround();
  resize(); addEventListener('resize', resize);
}
function resize() {
  const V = View; V.dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
  V.cv.width = V.W = Math.round(W * V.dpr); V.cv.height = V.H = Math.round(H * V.dpr); V.cv.style.width = W + 'px'; V.cv.style.height = H + 'px'; if (Stage.ready) Stage.resize(); setCamera();
}
function setCamera() { View.still = false; View.snap = true; }

// ---------- the ground
const ADS = ['PIE & MASH', 'CLAUDE SPORTS', 'RADIO SEVEN', 'TURBO BOOTS', 'HOT CHIPS', 'GRASSWORKS', 'KICKWELL', 'SUNNY MILK'], AD_COLS = [['#ffd23f', '#1b1626'], ['#d8342e', '#fff8e8'], ['#1f4fa8', '#fff8e8'], ['#fff8e8', '#c22a2a'], ['#1b1626', '#ffd23f'], ['#1c7a48', '#fff8e8'], ['#ff7a1f', '#fff8e8'], ['#fff8e8', '#1f4fa8']];
// light and air for each kind of weather
const AIR = {
  day: { sun: [0.52, -0.5, 0.72], sunC: '#ffeccb', sunI: 3.6, soft: 1.3, sky: '#5aa6ea', hor: '#f4efe2', gnd: '#6a7a4a', amb: 0.88, back: null, stars: 0, bloom: 0.13, vig: 0.26, con: 1.06, sat: 1.13, exp: 1.04, tint: [1.02, 1, 0.97], fog: ['#e4e6de', 70, 250], lamps: [], clouds: 0.34 },
  night: { sun: [0.3, -0.42, 0.95], sunC: '#eaf2ff', sunI: 2.9, soft: 1.1, sky: '#26346c', hor: '#4a4a80', gnd: '#24402e', amb: 0.5, back: '#10163a', stars: 0.6, bloom: 0.36, vig: 0.42, con: 1.08, sat: 1.12, exp: 1.06, tint: [0.98, 1, 1.05], fog: ['#1a2250', 50, 200], lamps: [[-34, 24, 12, 34, '#dfeaff', 1.3], [34, 24, 12, 34, '#dfeaff', 1.3]], clouds: 0 },
  rain: { sun: [0.2, -0.45, 1], sunC: '#dfe8f4', sunI: 1.7, soft: 4, sky: '#8a9ab0', hor: '#b8c2cc', gnd: '#4a5a48', amb: 1.05, back: '#a4b0be', stars: 0, bloom: 0.16, vig: 0.36, con: 1.05, sat: 1, exp: 1, tint: [0.97, 1, 1.04], fog: ['#a8b4c0', 30, 150], lamps: [], clouds: 0 },
  snow: { sun: [0.4, -0.5, 0.75], sunC: '#fff4ea', sunI: 2.1, soft: 2.6, sky: '#b4c4e0', hor: '#eceef6', gnd: '#c8d4e8', amb: 0.95, back: '#d4dcec', stars: 0, bloom: 0.16, vig: 0.26, con: 1.08, sat: 1.12, exp: 0.86, tint: [0.99, 1, 1.03], fog: ['#dce3f0', 32, 150], lamps: [], clouds: 0 },
};
// the skin of a ball: twelve dark five-sided patches with seams between the white ones
function ballSkin(light, dark, seam) {
  return (g, w, h) => {
    const f = (1 + Math.sqrt(5)) / 2, V = []; for (const a of [-1, 1]) for (const b of [-f, f]) V.push([0, a, b], [a, b, 0], [b, 0, a]); const L = Math.hypot(1, f); for (const v of V) for (let i = 0; i < 3; i++) v[i] /= L; const im = g.createImageData(w, h), D = im.data, C = [light, dark, seam].map(hexRgb);
    // the middles of the twenty white patches
    const F = []; for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) { const d = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; if (d(V[a], V[b]) > 0.4 && d(V[b], V[c]) > 0.4 && d(V[a], V[c]) > 0.4) { const m = [0, 1, 2].map(i => V[a][i] + V[b][i] + V[c][i]), l = Math.hypot(...m); F.push(m.map(v => v / l)); } }
    for (let j = 0; j < h; j++) { const p = (j + 0.5) / h * Math.PI, z = Math.cos(p), s = Math.sin(p); for (let i = 0; i < w; i++) { const a = (i + 0.5) / w * TAU, x = Math.cos(a) * s, y = Math.sin(a) * s; let d5 = -1, h1 = -1, h2 = -1; for (const v of V) d5 = Math.max(d5, v[0] * x + v[1] * y + v[2] * z); for (const v of F) { const d = v[0] * x + v[1] * y + v[2] * z; if (d > h1) { h2 = h1; h1 = d; } else if (d > h2) h2 = d; } const c = d5 * 0.9995 - 0.0 > h1 * 0.983 + 0.0 ? C[1] : h1 - h2 < 0.014 ? C[2] : C[0], o = (j * w + i) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; } }
    g.putImageData(im, 0, 0);
  };
}
function buildGround() {
  const G = Geo, S = Stage, put = Place.still, M = o => S.mat(o), PI = Math.PI, HL = P.HL, HW = P.HW, r = Art.rng(17), W4 = { day: [], night: [], rain: [], snow: [] }, only = (l, ...k) => { for (const w of k) W4[w].push(...(Array.isArray(l) ? l : [l])); };
  S.scene({ box: [-HL - 9, -HW - 6, 0, HL + 9, HW + 15, 9], mirror: 0, ao: 0.55, aoR: 0.6, aoH: 2.2, ...AIR.day });
  // turf: mown and dry, dark and wet, or snow with the green showing where people have run
  const turf = (bands, mat, out) => [Place.floor('turf', P.L, P.W, { bands, step: P.L / 12, mat }), Place.floor('turf', P.L + 11, P.W + 9.4, { z: -0.012, y: 0.4, col: out, mat })]; only(turf(['#cfe0b4', '#f4fbdc'], null, '#bcd0a0'), 'day', 'night'); only(turf(['#94b48c', '#b4cca4'], { rough: 0.42, rv: 0.4, clear: 0.5 }, '#8caa84'), 'rain');
  only([Place.floor('snow', P.L + 11, P.W + 9.4, { z: 0, y: 0.4 }), Place.decal((g, w, h) => { const q = Art.rng(7), b = (x, y, a, c, k) => { g.save(); g.translate((x / P.L + 0.5) * w, (y / P.W + 0.5) * h); g.scale(a, c); const s = g.createRadialGradient(0, 0, 0, 0, 0, 16); s.addColorStop(0, `rgba(86,150,62,${k})`); s.addColorStop(0.55, `rgba(120,170,92,${k * 0.7})`); s.addColorStop(1, 'rgba(150,176,134,0)'); g.fillStyle = s; g.fillRect(-16, -16, 32, 32); g.restore(); }; for (const s of [-1, 1]) { b(s * (HL - 1.5), 0, 3, 5, 0.75); b(s * (HL - 6), 0, 6, 7, 0.35); } b(0, 0, 4, 4, 0.5); for (let i = 0; i < 170; i++) { const c = i % 17 / 17 * TAU, d = q(); b(Math.cos(c) * d * P.L * 0.4 + q() * 3, Math.sin(c) * d * P.W * 0.36 + q() * 2, 0.25 + q() * 0.9, 0.2 + q() * 0.6, 0.45 + q() * 0.4); } }, P.L, P.W, { z: 0.004, px: 1024, mat: { rough: 0.95 } })], 'snow');
  only(Place.decal((g, w, h) => { const b = (x, y, a, c, k) => { g.save(); g.translate((x / P.L + 0.5) * w, (y / P.W + 0.5) * h); g.scale(a, c); const s = g.createRadialGradient(0, 0, 0, 0, 0, 16); s.addColorStop(0, `rgba(168,140,84,${k})`); s.addColorStop(1, 'rgba(168,140,84,0)'); g.fillStyle = s; g.fillRect(-16, -16, 32, 32); g.restore(); }; for (const s of [-1, 1]) { b(s * (HL - 1), 0, 2.6, 4.4, 0.6); b(s * (HL - P.PEN), 0, 1, 1, 0.45); b(s * (HL - 5), 0, 5, 7, 0.16); } b(0, 0, 2.4, 2.4, 0.3); }, P.L, P.W, { z: 0.004, px: 1024, mat: { rough: 0.95 } }), 'day', 'night', 'rain');
  const lines = (z, col) => { const L = Place.lines(z), w = 0.12; L.rect(-HL, -HW, HL, HW, w); L.line(0, -HW, 0, HW, w); L.ring(0, 0, P.CR, w); L.disc(0, 0, 0.18); for (const s of [-1, 1]) { const x = s * HL; L.path([[x, -P.BOXW / 2], [x - s * P.BOXD, -P.BOXW / 2], [x - s * P.BOXD, P.BOXW / 2], [x, P.BOXW / 2]], w); L.path([[x, -P.SBOXW / 2], [x - s * P.SBOXD, -P.SBOXW / 2], [x - s * P.SBOXD, P.SBOXW / 2], [x, P.SBOXW / 2]], w); const px = x - s * P.PEN, a = Math.acos((P.BOXD - P.PEN) / 6), c = s > 0 ? PI : 0; L.disc(px, 0, 0.18); L.arc(px, 0, 6, c - a, c + a, w); for (const q of [-1, 1]) { const m = Math.atan2(-q, -s); L.arc(x, q * HW, 1, m - PI / 4, m + PI / 4, w); } } return L.done(M({ col, rough: 0.9, cast: 0 })); };
  only(lines(0.008, '#fbfaf0'), 'day', 'night', 'rain'); only(lines(0.009, '#2f5fc0'), 'snow');
  // a cinder path round the pitch, streets beyond
  const white = M({ col: '#fbf7ec', rough: 0.35, clear: 0.6 }), iron = M({ col: '#1f4f6a', rough: 0.55, clear: 0.2 });
  // goals and corner flags. The back of each net is drawn by hand while a ball is in it (netBulge)
  const net = M({ tex: S.tex(64, 64, (g, w) => { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 8; g.strokeRect(0, 0, w, w); }, null, { clear: 1 }), blend: 1, two: 1, cast: 0, rough: 0.8 }), sheet = (a, b, c, d) => { const g = G.make(), n = 8; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, p = [0, 1, 2].map(k => lerp(lerp(a[k], b[k], u), lerp(d[k], c[k], u), v)); G.vert(g, p[0], p[1], p[2], 0, 0, 1, u * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.24, v * Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 0.24); } G.quads(g, 0, n, n); return G.smooth(g); }, backs = [];
  for (const s of [-1, 1]) { const x = s * HL, b = x + s * P.GD, w = P.GW / 2, z = P.GH, q = z - 0.55; put(G.join([G.tube([[x, -w, 0], [x, -w, z]], 0.075, 12), G.tube([[x, w, 0], [x, w, z]], 0.075, 12), G.tube([[x, -w - 0.07, z], [x, w + 0.07, z]], 0.075, 12)]), white); put(G.join([-1, 1].flatMap(k => [G.tube([[x, k * w, z], [b, k * w, q], [b, k * w, 0], [x, k * w, 0]], 0.03, 7)]).concat([G.tube([[b, -w, 0], [b, w, 0]], 0.03, 7)])), M({ col: '#c8ccd4', rough: 0.4, metal: 0.4 })); put(sheet([x, -w, z], [x, w, z], [b, w, q], [b, -w, q]), net); for (const k of [-1, 1]) put(sheet([x, k * w, 0], [b, k * w, 0], [b, k * w, q], [x, k * w, z]), net); backs[s > 0 ? 1 : 0] = put(sheet([b, -w, 0], [b, w, 0], [b, w, q], [b, -w, q]), net); }
  const cf = []; for (const a of [-1, 1]) for (const b of [-1, 1]) cf.push([a * HL, b * HW, 0]); put(G.tube([[0, 0, 0], [0, 0, 1.5]], 0.028, 8), white, cf); put(G.move(G.grid(0.46, 0.32, 6, 2), X.at(0.24, 0, 1.33).rx(PI / 2).copy()), M({ col: '#ff5a2a', rough: 0.8, two: 1, sway: 0.004 }), cf);
  // boards on three sides, a low white fence on ours
  const paint = k => (g, w, h) => { for (let i = 0; i < 8; i++) { const c = AD_COLS[(i * 3 + k) % 8], x = i * w / 8; g.fillStyle = c[0]; g.fillRect(x, 0, w / 8 + 1, h); g.fillStyle = c[1]; g.font = `italic 900 ${h * 0.62}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ADS[(i * 3 + k) % 8], x + w / 16, h * 0.54, w / 8 - 18); } }; const bx = HL + 4.4, by = HW + 2.8;
  Place.boards([[bx, -HW - 3], [bx, by - 1], [bx - 1, by], [-bx + 1, by], [-bx, by - 1], [-bx, -HW - 3]], 0.9, paint(0), { len: 36, px: 4096, thick: 0.14, frame: '#efe9da' });
  { const p = []; for (let i = -9; i <= 9; i++) p.push([i * 4, -HW - 3.6, 0.35]); put(G.box(0.12, 0.12, 0.8, 0.02), white, p); put(G.box(72, 0.08, 0.1, 0.02), white, [[0, -HW - 3.6, 0.7], [0, -HW - 3.6, 0.36]]); }
  // the stands: a seated main stand under an iron roof with a gable and a clock, and a standing terrace behind each goal
  const crowd = ['#d8404e', '#f4efe2', '#2f5fb8', '#ffd23f', '#3f8a58', '#8a4a9a', '#ff8a3a', '#2a2f4a', '#c8b89a'], fy = HW + 5.2, main = Place.bowl([[35, fy], [-35, fy]], { rows: 11, z0: 1.35, rise: 0.5, run: 0.84, col: '#a89a94', seat: '#c23a34', wall: 3.4, wallCol: '#a8543e', aisle: 9, cols: crowd, seed: 4, scale: 1.2, gap: 0.66 }), ex = HL + 7.2, ends = [];
  ends.push(Place.bowl([[ex, -HW - 1], [ex, HW + 2]], { rows: 10, z0: 1.1, rise: 0.46, run: 0.72, col: '#9a9290', seat: 0, wall: 1.6, wallCol: '#a8543e', aisle: 7, cols: crowd, seed: 11, scale: 1.3, gap: 0.56 }), Place.bowl([[-ex, HW + 2], [-ex, -HW - 1]], { rows: 10, z0: 1.1, rise: 0.46, run: 0.72, col: '#9a9290', seat: 0, wall: 1.6, wallCol: '#a8543e', aisle: 7, cols: crowd, seed: 23, scale: 1.3, gap: 0.56 }));
  const brickTex = S.tex(512, 512, (g, w) => { const q = Art.rng(6); g.fillStyle = '#cdb09c'; g.fillRect(0, 0, w, w); for (let j = 0; j < 32; j++) for (let i = -1; i < 16; i++) { g.fillStyle = Art.mix('#a84a34', '#cc7452', q()); g.fillRect((i + (j % 2) / 2) * 32 + 1.5, j * 16 + 1.5, 29, 13); } }), tin = M({ col: '#5f8a94', rough: 0.55, metal: 0.25, two: 1, tex: S.tex(256, 32, (g, w, h) => { for (let i = 0; i < 16; i++) { const l = g.createLinearGradient(i * w / 16, 0, (i + 1) * w / 16, 0); l.addColorStop(0, '#c8c8c8'); l.addColorStop(0.5, '#ffffff'); l.addColorStop(1, '#b4b4b4'); g.fillStyle = l; g.fillRect(i * w / 16, 0, w / 16 + 1, h); } }) });
  const tin2 = M({ col: '#5f8a94', rough: 0.55, two: 1, cast: 0 }); const roof = (path, prof, mat = tin) => { const g = G.sweep(path, prof, false); for (let i = 0; i < g.u.length / 2; i++) { const px = g.p[i * 3], py = g.p[i * 3 + 1]; g.u[i * 2] = (Math.abs(path[0][0] - path[1][0]) > 1 ? px : py) / 3; g.u[i * 2 + 1] = 0; } return put(g, mat); };
  // brick walls with turnstiles close the corners, white under snow
  only(Place.floor('concrete', 240, 200, { y: 50, z: -0.045, col: '#d8ccc0' }), 'day', 'night', 'rain'); only(Place.floor('snow', 240, 200, { y: 50, z: -0.045 }), 'snow'); { const wall = M({ tex: brickTex, rough: 0.92 }); wall.tile = 4; wall.tileY = 1.4; for (const s of [-1, 1]) { put(G.box(13, 0.5, 3.2, 0.03), wall, [[s * 42, fy + 1.4, 1.6]]); put(G.box(13.3, 0.7, 0.22, 0.03), white, [[s * 42, fy + 1.4, 3.3]]); put(G.box(1.7, 0.6, 2.3, 0.02), M({ rough: 0.5 }), [0, 1, 2].map(i => [s * (38.6 + i * 3), fy + 1.38, 1.15, 1, 0, ['#c23a34', '#1f4f6a', '#2f7a5a'][i]])); Place.decal('TURNSTILES', 5.6, 0.6, { m: X.at(s * 41.6, fy + 1.1, 2.76).rx(PI / 2).copy(), col: '#fbf4e2', px: 512 }); } }
  const top = main.top, bk = 0.4 + 11 * 0.84; roof([[36, fy], [-36, fy]], [[1.2, top + 2.4], [bk + 0.8, top + 4.2]]); put(G.sweep([[36, fy], [-36, fy]], [[1.15, top + 1.75], [1.15, top + 2.5]], false), M({ two: 1, rough: 0.6, tex: S.tex(1024, 32, (g, w, h) => { g.fillStyle = '#fbf4e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c23a34'; for (let i = 0; i < 64; i++) { g.beginPath(); g.moveTo(i * 16, h); g.lineTo(i * 16 + 8, h * 0.42); g.lineTo(i * 16 + 16, h); g.fill(); } }) }));
  const posts = []; for (let i = -3; i <= 3; i++) posts.push(G.tube([[i * 11.4, fy + 2.4, 1.8], [i * 11.4, fy + 2.4, top + 2.6]], 0.09, 10)); put(G.join(posts), iron); for (const [e, s] of [[ends[0], 1], [ends[1], -1]]) { const p = [[s * ex, -s * (HW + 1.6)], [s * ex, s * (HW + 2.6)]].map(([x, y]) => [x, y]), q = s > 0 ? p : [[-ex, HW + 2.6], [-ex, -HW - 1.6]]; roof(q, [[3.4, e.top + 3.1], [8.6, e.top + 2.3]], tin2); const t = []; for (let y = -HW; y <= HW + 1; y += 10.6) t.push(G.tube([[s * (ex + 4.2), y, 2.6], [s * (ex + 4.2), y, e.top + 3]], 0.09, 10)); put(G.join(t), iron); }
  const gb = G.make(), gy = fy + 0.95; G.vert(gb, -6, gy, top + 2.2, 0, -1, 0); G.vert(gb, 6, gy, top + 2.2, 0, -1, 0); G.vert(gb, 0, gy, top + 6.2, 0, -1, 0); gb.i.push(0, 1, 2); put(gb, M({ col: '#fbf4e2', rough: 0.7, two: 1 })); put(G.sweep([[0, gy - 0.25], [0, gy + 9]], [[-6.5, top + 1.95], [0, top + 6.45], [6.5, top + 1.95]], false), M({ col: '#c23a34', rough: 0.55, two: 1 }));
  const face = X.at(0, gy - 0.06, top + 4.05).rx(PI / 2).copy(); Place.decal((g, w) => { const c = w / 2; g.translate(c, c); g.fillStyle = '#22345a'; g.beginPath(); g.arc(0, 0, c * 0.97, 0, TAU); g.fill(); g.fillStyle = '#fffdf2'; g.beginPath(); g.arc(0, 0, c * 0.84, 0, TAU); g.fill(); g.strokeStyle = '#22345a'; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = i % 3 ? 5 : 11; g.beginPath(); g.moveTo(Math.cos(a) * c * 0.66, Math.sin(a) * c * 0.66); g.lineTo(Math.cos(a) * c * 0.76, Math.sin(a) * c * 0.76); g.stroke(); } g.lineWidth = 13; g.beginPath(); g.moveTo(0, 0); g.lineTo(c * 0.38, -c * 0.14); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(c * 0.02, -c * 0.62); g.stroke(); }, 2.2, 2.2, { m: face, px: 256 }); Place.decal('TOWN GROUND', 7.4, 0.8, { m: X.at(0, gy - 0.06, top + 2.62).rx(PI / 2).copy(), col: '#22345a', px: 512 });
  // dugouts and their substitutes between the boards and the stand
  for (const s of [-1, 1]) { const x = s * 8, y = HW + 4.2; put(G.sweep([[x + 3.4, y], [x - 3.4, y]], [[-0.7, 1.95], [0.3, 2.05], [0.72, 1.6], [0.8, 0]], false), M({ col: '#c23a34', rough: 0.4, clear: 0.6, two: 1 })); const l = []; for (let i = 0; i < 6; i++) l.push([x - 2.6 + i * 1.04, y + 0.25, 0.2, PI]); Cast.crowd(l, { cols: s < 0 ? ['#ffd23f'] : ['#8fe06a'], seed: 40 + s, scale: 1.3 }); }
  // floodlight masts on the corners
  const mast = [], panel = [], bulbs = []; for (const a of [-1, 1]) for (const b of [0, 1]) { const x = a * (HL + 13.5), y = b ? HW + 12.5 : -HW - 8, z = 19, c = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.push([[x + u * 0.95, y + v * 0.95, 0], [x + u * 0.42, y + v * 0.42, z]]); for (const q of c) mast.push(G.tube(q, 0.09, 6)); for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) { const f = (q, t) => q[0].map((v, j) => lerp(v, q[1][j], t)); mast.push(G.tube([f(c[k], i / 9), f(c[(k + 1) % 4], (i + 1) / 9)], 0.04, 5)); } const h = Math.atan2(-y * 0.8, -x), m = (i, j, o) => X.at(x, y, z + 1.4).rz(h + PI / 2).rx(PI / 2 + 0.42).at; X.at(x, y, z + 1.3).rz(h + PI / 2).rx(0.36); panel.push([X.copy()]); }
  put(G.join(mast), M({ col: '#6a7488', rough: 0.5, metal: 0.4 })); put(G.box(5, 0.3, 3, 0.05), M({ col: '#4a5468', rough: 0.6 }), panel); const lampGeo = G.join([-1.9, -0.95, 0, 0.95, 1.9].flatMap(x => [-0.95, 0, 0.95].map(z => [G.lathe([[0, 0.02], [0.36, 0.02], [0.4, 0]], 16), X.at(x, -0.18, z).rx(PI / 2).copy()]))); only(put(lampGeo, M({ col: '#e8eef8', rough: 0.15, clear: 1 }), panel), 'day', 'snow'); only(put(lampGeo, M({ col: '#f4f8ff', flat: 1, glow: 3, cast: 0 }), panel), 'night', 'rain');
  // the town: rows of brick houses going up the hill, a mill with its chimneys, a church
  const HOUSE = { w: 5.2, d: 6.4, h: 5.2 }, body = [], roofs = [], bits = [], winL = [], winD = [], pr = G.make(); { const { w, d } = HOUSE, u = 2.7, e = 0.35; for (const s of [-1, 1]) { const o = pr.p.length / 3; G.vert(pr, -w / 2, s * (d / 2 + e), -0.25, 0, s, 1); G.vert(pr, w / 2, s * (d / 2 + e), -0.25, 0, s, 1); G.vert(pr, w / 2, 0, u, 0, s, 1); G.vert(pr, -w / 2, 0, u, 0, s, 1); pr.i.push(...(s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(k => k + o)); } for (const s of [-1, 1]) { const o = pr.p.length / 3; G.vert(pr, s * w / 2, -d / 2, -0.1, s, 0, 0); G.vert(pr, s * w / 2, d / 2, -0.1, s, 0, 0); G.vert(pr, s * w / 2, 0, u, s, 0, 0); pr.i.push(...(s > 0 ? [0, 1, 2] : [0, 2, 1]).map(k => k + o)); } }
  const row = (x0, y0, n, a, z) => { for (let i = 0; i < n; i++) { const { w, d, h } = HOUSE, u = (i - (n - 1) / 2) * w, c = Math.cos(a), s = Math.sin(a), x = x0 + c * u, y = y0 + s * u, at = (p, q, t) => X.at(x + c * p - s * q, y + s * p + c * q, z + t).rz(a), tone = ['#ffffff', '#f4e4d8', '#e8d0c4', '#fff0e0', '#f0dcd4'][r() * 5 | 0]; body.push([at(0, 0, h / 2).copy(), tone]); roofs.push([at(0, 0, h).copy(), ['#5a6278', '#646a80', '#525a70', '#6a6478'][r() * 4 | 0]]); bits.push([at(w / 2, 0.6, h + 2.7).sc(0.9, 0.7, 1.9).copy(), '#b8624a'], [at(w / 2 - 0.2, 0.6, h + 3.8).sc(0.22, 0.22, 0.5).copy(), '#e0a070'], [at(w / 2 + 0.2, 0.6, h + 3.8).sc(0.22, 0.22, 0.5).copy(), '#e0a070'], [at(-1.5, -d / 2 - 0.03, 1.05).sc(1, 0.1, 2.1).copy(), ['#2f7a5a', '#c23a34', '#2f5fb8', '#ffc23a', '#5a3a7a'][r() * 5 | 0]]); for (const [p, t] of [[0.9, 1.7], [-1.3, 4], [1.2, 4]]) { bits.push([at(p, -d / 2 - 0.02, t).sc(1.35, 0.08, 1.55).copy(), '#fbf4e2']); (r() < 0.6 ? winL : winD).push([at(p, -d / 2 - 0.05, t).sc(1.05, 0.08, 1.25).copy()]); } } };
  row(0, 46, 17, 0, -0.5); row(-4, 60, 20, 0.03, 3.2); row(6, 75, 24, -0.03, 7.4); row(55, 14, 9, -PI / 2, -0.4); row(-55, 14, 9, PI / 2, -0.4); row(72, 30, 9, -PI / 2 + 0.2, 3); row(-72, 30, 9, PI / 2 - 0.2, 3);
  const brick = M({ tex: brickTex, rough: 0.92 }); brick.tile = 2; brick.tileY = 2; put(G.box(HOUSE.w, HOUSE.d, HOUSE.h, 0.01), brick, body); put(G.shade(pr, () => 1), M({ rough: 0.75, two: 1 }), roofs); put(G.box(1, 1, 1, 0), M({ rough: 0.7 }), bits); const glass = M({ col: '#7a9ab8', rough: 0.1, clear: 1 }), lit = M({ col: '#ffd890', flat: 1, glow: 0.5, cast: 0 }), box1 = G.box(1, 1, 1, 0); put(box1, glass, winD); only(put(box1, glass, winL), 'day', 'snow'); only(put(box1, lit, winL), 'night', 'rain');
  { const mill = M({ tex: brickTex, rough: 0.92, col: '#f0dcd0' }); mill.tile = 8; mill.tileY = 4; put(G.box(34, 13, 13, 0.02), mill, [[-38, 92, 14]]); const w = []; for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) w.push([-53 + i * 3, 85.4, 11 + j * 3.6, [1.6, 0.1, 2.3]]); only(put(box1, glass, w), 'day', 'snow'); only(put(box1, lit, w), 'night', 'rain'); put(G.lathe([[2, 0], [1.35, 27], [1.7, 27.4], [1.7, 28.6], [1.2, 28.6]], 18), M({ col: '#b4604a', rough: 0.9 }), [[-24, 98, 7], [34, 100, 9, 0.85]]); put(G.join([[G.box(6, 6, 16, 0.03), X.at(0, 0, 8).copy()], [G.lathe([[4.3, 16], [0.2, 32], [0, 32]], 4), X.at(0, 0, 0).rz(PI / 4).copy(), '#5a6a80'], [G.box(8, 16, 8, 0.03), X.at(0, 10, 4).copy()]]), M({ col: '#cdbfa8', rough: 0.9 }), [[13, 92, 9]]); }
  const tr = []; for (let i = 0; i < 46; i++) { const a = 0.15 + r() * 2.85, q = 60 + r() * 55; tr.push([Math.cos(a) * q, 22 + Math.sin(a) * q, 1.8 + r() * 1.3]); } Place.trees(tr, 'round', { cols: ['#7aa84e', '#93bc5c', '#a8c86a', '#6a9a4a'], z: 1.5 }); Place.hills(92, 210, 46, '#7fa264', { seed: 6 });
  const cap = M({ col: '#ffffff', rough: 0.8, sheen: 0.3 }); only(put(G.shade(pr, () => 1), M({ col: '#f4f8ff', rough: 0.8, two: 1 }), roofs.map(([m]) => { const q = Float32Array.from(m); q[11] += 0.09; return [q]; })), 'snow'); only([put(G.sweep([[36, fy], [-36, fy]], [[1.1, top + 2.55], [bk + 0.9, top + 4.4]], false), cap), Place.hills(91, 209, 46.6, '#eef3fc', { seed: 6 })], 'snow');
  const skin = (a, b, c) => ball3(0.2, { rough: 0.35, clear: 0.7, cast: 1 }, ballSkin(a, b, c), null); S3 = { W4, all: [...new Set(Object.values(W4).flat())], backs, ball: skin('#fbfaf4', '#22222c', '#c4c2cc'), orange: skin('#ff8a24', '#3a2430', '#c85a10'), tr: trail3(14), hold: S.mesh(G.box(0.15, 0.02, 0.21, 0.01)), card: M({ rough: 0.5 }), drop: S.mesh(G.box(0.012, 0.012, 0.8, 0)), wet: M({ flat: 1, blend: 1, cast: 0, col: '#dce8f8' }), flake: S.mesh(G.ball(6)), ice: M({ flat: 1, cast: 0, col: '#ffffff', glow: 0.1 }), flag: S.mesh(G.grid(2.2, 1.4, 10, 4)), cloth: M({ rough: 0.8, two: 1, sway: 0.09 }), pole: M({ col: '#e8dcc0', rough: 0.6 }), fall: Array.from({ length: 240 }, () => [r() - 0.5, r() - 0.5, r(), 0.7 + r() * 0.6]) };
}
// changes the light, the turf and the lamps when the weather is another one
function weather(k) { if (View.wx === k || !S3) return; View.wx = k; for (const l of S3.all) l.on = S3.W4[k].includes(l); Stage.scene(AIR[k]); Stage.clouds = AIR[k].clouds; }

// ---------- camera: from the near touchline, closer to a goal, a replay or a shoot-out, on the grass for the title
function updateCamera(m, dt) {
  const b = m.ball, snap = !!View.snap, tall = H > W, S = [[0.46, 1], [0.82, 1.12], [0.3, 0.92]][SETTINGS.camera] || [0.46, 1], fov = 30, w = tall ? 19 : 32, bx = lerp(b.px, b.x, 1), y = -b.y; View.snap = false; View.t += dt; Cam.sh = Math.max(Cam.sh, m.shake * 1.4);
  const D = Math.max(Eye.dist(w, tall ? 24 : 17, S[0], fov), 24) * S[1], lim = P.HL - w * 0.3; Stage.haze = 0;
  if (UI.screen === 'title') { const t = Eye.t * 0.1; Eye.shot({ x: clamp(bx, -20, 20), y: y * 0.6 + 1, z: 1.7, d: 15, pitch: 0.12 + 0.025 * Math.sin(t), yaw: 0.34 + 0.2 * Math.sin(t * 0.8), fov: tall ? 50 : 40, ease: 1.5, sx: tall ? 0 : 0.24, sy: -0.05 }, dt || 0.001, snap); return; }
  let o; if (m.phase === 'goal' && m.scorer && m.pt > 0.45) { const p = m.scorer; o = { x: p.x, y: -p.y, z: 1.2, d: tall ? 17 : 14, pitch: 0.26, yaw: clamp(-p.x * 0.012, -0.4, 0.4), fov: 34, ease: 2.6, slow: 2 }; }
  else if (m.phase === 'replay') o = { x: clamp(bx, -P.HL + 6, P.HL - 6), y: y * 0.8, z: 1.1, d: tall ? 24 : 19, pitch: 0.24, yaw: bx > 0 ? -0.5 : 0.5, fov: 34, ease: 5, slow: 2 };
  else if (m.so || m.phase === 'set' && m.set && m.set.type === 'pen') { const s = m.so ? 1 : Math.sign(b.x); o = { x: s * (P.HL - 6.5), y: 0, z: 0.9, d: Math.max(Eye.dist(tall ? 17 : 21, 11, 0.4, fov), 18), pitch: 0.4, yaw: s * 0.22, fov, ease: 2.4, slow: 2 }; }
  else { const set = m.phase === 'set' && m.set && m.set.ready ? m.set.team.dir * 4 : 0; o = { x: clamp(bx + (set || b.vx * 0.32), -lim, lim), y: clamp(y * 0.7 - b.vy * 0.1, -12, 12) + 0.6, z: 0.6, d: D, pitch: S[0], yaw: 0, fov, ease: 3.1, slow: 2.4 }; }
  Eye.shot(o, dt || 0.001, snap); View.sinT = Math.sin(S[0]);
}

// ---------- one frame of the match
const LN = new Float32Array(6), NB = new Float32Array(17 * 3);
function bar3(x0, y0, z0, x1, y1, z1, w, col, al) { LN[0] = x0; LN[1] = -y0; LN[2] = z0; LN[3] = x1; LN[4] = -y1; LN[5] = z1; Stage.ribbon(LN, 2, w, col, al); }
// the back of a net with a ball in it: cords pushed out where it hit
function netBulge(s, n) {
  const back = s * (P.HL + P.GD), w = P.GW / 2, h = P.GH - 0.55, out = (y, z) => back + s * n.a * Math.exp(-((y - n.y) ** 2 + (z - n.z) ** 2) / 1.2);
  for (let i = 0; i <= 26; i++) { const y = -w + P.GW * i / 26; for (let j = 0; j < 9; j++) { const z = h * j / 8; NB[j * 3] = out(y, z); NB[j * 3 + 1] = -y; NB[j * 3 + 2] = z; } Stage.ribbon(NB, 9, 0.028, '#ffffff', 0.75); }
  for (let j = 0; j <= 7; j++) { const z = h * j / 7; for (let i = 0; i < 17; i++) { const y = -w + P.GW * i / 16; NB[i * 3] = out(y, z); NB[i * 3 + 1] = -y; NB[i * 3 + 2] = z; } Stage.ribbon(NB, 17, 0.028, '#ffffff', 0.75); }
}
function drawWorld(m, alpha, dt) {
  const V = View, ctx = V.ctx, S = Stage; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, V.W, V.H); const b = m.ball, r = m.ref; for (const p of m.players) { p.rx = lerp(p.px, p.x, alpha); p.ry = lerp(p.py, p.y, alpha); } r.rx = lerp(r.px, r.x, alpha); r.ry = lerp(r.py, r.y, alpha); b.rx = lerp(b.px, b.x, alpha); b.ry = lerp(b.py, b.y, alpha); b.rz = lerp(b.pz, b.z, alpha);
  if (!S3 || !S.ready) return; weather(m.weather || 'day'); Cast.ready(); S.blur = UI.screen && UI.screen !== 'title' ? 0.8 : 0; S.cheer = m.phase === 'goal' ? 1 : clamp(m.excite * 0.7, 0, 0.8);
  for (const p of m.players) { if (p.gone || p.rgone) continue; const f = poseOf(p, m, dt); if (f.on) { Cast.draw(f); if (dt && !p.off && Math.hypot(p.vx, p.vy) > 6.5 && Math.random() < 0.06) S.spark(p.rx, -p.ry, 0.06, 0.035, V.wx === 'snow' ? '#ffffff' : '#7a9a4a', 0.8); } }
  { const f = refPose(r, dt); if (f.on) { Cast.draw(f); if (r.card) { const J = f.J; X.at(J[33] + f.dx * 0.1, J[34] + f.dy * 0.1, J[35] + 0.16).rz(f.h - Math.PI / 2); S.putX(S3.hold, S3.card, r.card === 'Y' ? '#ffd23f' : '#ff2d2d', 0.3); } } }
  // the ball, a spot under it to read its height by, and its trail
  const ball = V.wx === 'snow' ? S3.orange : S3.ball, sp = Math.hypot(b.vx, b.vy, b.vz); ball.draw(b.rx, -b.ry, b.rz + 0.2, dt, b.z > 0.05); if (b.rz > 0.25) S.ring(b.rx, -b.ry, 0.02, 0.06 + b.rz * 0.02, 0.12 + b.rz * 0.02, '#0c140c', clamp(0.5 - b.rz * 0.05, 0.18, 0.5)); if (sp > 13 && m.phase !== 'replay') { if (dt) S3.tr.add(b.rx, -b.ry, b.rz + 0.2); S3.tr.draw(b.hot ? 0.34 : 0.24, b.hot ? '#ffa03a' : '#ffffff', b.hot ? 0.75 : 0.45); } else S3.tr.cut();
  for (const s of [-1, 1]) { const n = m.nets[s > 0 ? 1 : 0], live = n.a > 0.02 || n.a < -0.02, q = S3.backs[s > 0 ? 1 : 0]; if (q.on === undefined || q.on === live) q.on = !live; if (live) netBulge(s, n); }
  // supporters' flags in the colours of the two sides
  for (let i = 0; i < 14; i++) { const t = m.teams[i & 1], x = -30 + i * 4.6 + (i * 7 % 3), row = 1 + i * 5 % 7, y = P.HW + 6 + row * 0.84, z = 1.6 + row * 0.5, a = Math.sin(V.t * (1.5 + (i % 4) * 0.3 + S.cheer * 2.5) + i * 2) * (0.22 + S.cheer * 0.4), tx = x + Math.sin(a) * 2.6, tz = z + Math.cos(a) * 2.6; S.limb(S3.pole, x, y, z, 0.025, tx, y, tz, 0.02); X.at(tx + 1.05 * Math.cos(a), y, tz - 0.65).ry(a * 0.6).rx(Math.PI / 2); S.putX(S3.flag, S3.cloth, t.kit[(i >> 1) & 1]); }
  // who is played by a person: a ring with a beak that points where they face
  for (const c of m.ctrls) { const p = c.player; if (!p || p.gone || p.off) continue; S.ring(p.rx, -p.ry, 0.025, 0.66, 0.085, c.col, 0.95); const h = -p.face, x = p.rx, y = -p.ry; for (let i = 0; i < 4; i++) { const u = 0.8 + i * 0.075, w = 0.2 * (1 - i / 4), q = Math.cos(h), k = Math.sin(h); LN[0] = x + q * u - k * w; LN[1] = y + k * u + q * w; LN[3] = x + q * u + k * w; LN[4] = y + k * u - q * w; LN[2] = LN[5] = 0.028; S.ribbon(LN, 2, 0.085, c.col, 0.95); } }
  // it previews m.setPlan, the same plan takeSet executes, so what you see is what you get
  const sc = m.phase === 'set' && m.set && m.set.ready && m.set.type !== 'pen' ? m.setCtrl() : null; if (sc) drawSetAim(m, sc); if (m.offLine && (m.phase === 'stop' || m.phase === 'set')) drawOffLine(m);
  // who a pass would go to
  if (m.phase === 'play') for (const c of m.ctrls) { const p = c.player; if (!p || m.ball.owner !== p) continue; const d = c.dev, mg = Math.hypot(d.s.x, d.s.y), ax = mg > 0.2 ? d.s.x / mg : Math.cos(p.face), ay = mg > 0.2 ? d.s.y / mg : Math.sin(p.face), q = m.pickReceiver(p, ax, ay, 'ground'); if (!q || q.gone) continue; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + V.t; arc3(q.rx, -q.ry, 0.62, 0.08, a, a + 0.62, c.col); } }
  for (const q of m.parts) if (q.life > 0) S.spark(q.x, -q.y, q.z, q.size * (q.conf ? 0.75 : 0.6), q.col, Math.min(1, q.life / q.max * 2));
  // rain and snow fall round the place the camera looks at
  if (V.wx === 'rain' || V.wx === 'snow') { const n = window.STAGE_LITE ? 70 : 240, wet = V.wx === 'rain', dq = dt * (m.phase === 'replay' ? 0.55 : 1), wrap = (v, c, w) => c + ((v * w - c) % w + w) % w - w / 2; for (let i = 0; i < n; i++) { const q = S3.fall[i]; q[2] -= q[3] * dq * (wet ? 1.5 : 0.13); if (q[2] < 0) q[2] += 1; if (!wet) q[0] += Math.sin(V.t + i) * 0.0004; const x = wrap(q[0], Eye.x || 0, 46), y = wrap(q[1], Eye.y - 5 || 0, 40), z = q[2] * 13; if (wet) { X.at(x, y, z).ry(0.16); S.putX(S3.drop, S3.wet, null, 0, 0.4); } else { X.at(x, y, z).sc(0.05 * q[3]); S.putX(S3.flake, S3.ice); } } }
  overhead(m); if (m.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${m.flash * 0.25})`; ctx.fillRect(0, 0, V.W, V.H); }
}
// names, the power bar and tired legs over the people's players, stars round an injured one
function overhead(m) {
  const V = View, ctx = V.ctx, W = V.W, H = V.H;
  for (const p of m.players) if (p.hurtT > 0 && !p.gone) { ctx.fillStyle = '#ffd23f'; for (let i = 0; i < 3; i++) { const a = m.time * 4 + i * TAU / 3; proj(p.rx + Math.cos(a) * 0.45, p.ry + Math.sin(a) * 0.45, 0.9); star(ctx, PX, PY, PK * 0.13, a); } }
  for (const c of m.ctrls) {
    const p = c.player; if (!p || p.gone || p.off) continue;
    proj(p.rx, p.ry, 2.75 + p.z);
    const k = PK, x = PX, y = PY;
    const onScreen = x > 0 && x < W && y > 0 && y < H;
    if (onScreen) {
      ctx.fillStyle = c.col; ctx.beginPath(); ctx.moveTo(x, y + k * 0.18); ctx.lineTo(x - k * 0.16, y - k * 0.02); ctx.lineTo(x + k * 0.16, y - k * 0.02); ctx.closePath(); ctx.fill();
      const fs = Math.max(10 * V.dpr, k * 0.3);
      ctx.font = `800 ${fs}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3 * V.dpr; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(c.label, x, y - k * 0.05); ctx.fillText(c.label, x, y - k * 0.05);
      // charge bar
      if (p.charge > 0 && p.chargeK) {
        const bw = k * 1.3, bh = Math.max(4 * V.dpr, k * 0.13), bx = x - bw / 2, by = y - k * 0.05 - fs - bh - 3 * V.dpr;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#8dff5a'); g.addColorStop(0.7, '#ffd23f'); g.addColorStop(1, '#ff3b30');
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw * p.charge, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(bx + bw * 0.84, by, 2, bh);
      }
      // stamina (only when low)
      if (p.stamina < 0.6) {
        const bw = k * 0.9, bx = x - bw / 2; proj(p.rx, p.ry, 0); const by = PY + k * 0.38;
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, by, bw, Math.max(3, k * 0.07));
        ctx.fillStyle = p.stamina < 0.25 ? '#ff5a4e' : '#ffffff'; ctx.fillRect(bx, by, bw * p.stamina, Math.max(3, k * 0.07));
      }
    } else {
      const cx = clamp(x, 30 * V.dpr, W - 30 * V.dpr), cy = clamp(y, 60 * V.dpr, H - 30 * V.dpr);
      const a = Math.atan2(y - cy, x - cx);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.fillStyle = c.col;
      ctx.beginPath(); ctx.moveTo(14 * V.dpr, 0); ctx.lineTo(-8 * V.dpr, -10 * V.dpr); ctx.lineTo(-8 * V.dpr, 10 * V.dpr); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
}

// ---------- characters ----------
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
const HAIRDO = ['short', 'bun', 'curls', 'pony'], MOVES = Object.assign({
  kick: [-0.16, 0, 0.35, 0.05, 0.12, -0.15, 1.15, 0.1, 1.0, 0.8, 0.8, 1.1, 0.6, -0.6, 0.6, -0.2, 0.5, 1, 0, 0],
  wind: [0.22, 0, -0.3, 0.3, 0.1, -0.1, -0.75, 0.15, -1.6, 0.9, 0.7, 1.3, 0.4, -0.5, 0.6, 0.2, 0.5, 1, 0, 0],
  slide: [0.35, 0, 0, 0.95, 0.15, -0.5, 0.1, 0.1, 0.05, -0.4, 0.8, -0.2, 0.7, -0.6, 0.7, -0.5, 0.6, 1, 0, 0],
  tackle: [0.3, 0, 0, -0.1, 0.15, -0.7, 1.05, 0.15, 0.7, 0.3, 0.8, 1, 0.5, 0.2, 0.7, 0.9, 0.5, 1, 0, 0],
  flat: [0.1, 0, 0, 0.3, 0.2, -0.3, 0.05, 0.2, -0.1, 0.4, 0.9, 1, 0.8, 0.5, 0.9, 1.3, 0.6, 1, 0, 0],
  dive: [0.1, 0.15, 0, 0.7, 0.15, -0.5, 0.15, 0.2, -0.3, 2.9, 0.1, 3.05, 0, 2.9, 0.1, 3.05, 0, 1, 0, 0],
  stumble: [0.65, 0, 0.3, 0.8, 0.1, -0.1, -0.4, 0.1, -1, 1.1, 0.7, 1.4, 0.5, 0.3, 0.8, 0.9, 0.6, 1, 0, 0],
  throw: [-0.12, 0, 0, 0.15, 0.12, -0.05, -0.15, 0.12, -0.3, 2.7, 0.05, 3.2, -0.1, 2.7, 0.05, 3.2, -0.1, 1, 0, 0],
  hold: [0.2, 0, 0, 0.35, 0.2, -0.25, 0.25, 0.2, -0.3, 0.6, 0.15, 1.6, -0.35, 0.6, 0.15, 1.6, -0.35, 1, 0, 0],
  keep: [0.45, 0, 0, 0.8, 0.35, -0.4, 0.8, 0.35, -0.4, 0.6, 0.7, 1.3, 0.3, 0.6, 0.7, 1.3, 0.3, 1, 0, 0],
  plane: [0.25, 0, 0, 0.1, 0.1, 0, 0, 0.1, 0, 0.1, 1.5, 0.1, 1.5, 0.1, 1.5, 0.1, 1.5, 1, 0, 0],
  knee: [-0.2, 0, 0, 0.15, 0.25, -1.5, 0.15, 0.25, -1.5, 2.2, 0.9, 2.7, 0.4, 2.2, 0.9, 2.7, 0.4, 1, 0, 0],
  card: [0, 0, 0, 0.05, 0.1, 0, -0.05, 0.1, 0, 0.2, 0.2, 0.5, 0.1, 2.9, 0.15, 3, 0.05, 1, 0, 0],
}, Art.POSE), FIGS = new WeakMap();
function kitOf(L, num) { return { shirt: L.shirt, pat: L.pat === 'plain' || L.pat === 'sleeves' ? '' : L.pat, arm: L.pat === 'sleeves' ? L.second : null, shorts: L.shorts, sock: L.socks, shoe: '#1d1a26', num: num ? String(num) : '', numCol: L.num, second: L.second, trim: L.second, glove: L.gloves ? '#f7f3ea' : null }; }
function figOf(p, L, num) { const f = Art.person({ skin: L.skin, hair: L.hair, style: HAIRDO[L.hs] }, kitOf(L, num), 1.36); f.h = -(p.face || 0); return f; }
function place(f, p, dt, rate) {
  f.x = p.rx; f.y = -p.ry; proj(p.rx, p.ry, 0); f.on = PX > -PK * 3 && PX < View.W + PK * 3 && PY > -PK * 2 && PY < View.H + PK * 4;
  let d = -p.face - f.h; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; f.h += d * Math.min(1, (dt || 1) * 14); f.phase = p.anim; Art.solve(f, dt || 1, rate);
}
function poseOf(p, m, dt) {
  const t = p.team; let f = FIGS.get(p);
  if (!f || f.kk !== t.kit) { const gk = p.gk, kit = t.kit; f = figOf(p, { shirt: gk ? t.gkCol : kit[0], second: gk ? shade(t.gkCol, -0.35) : kit[1], shorts: gk ? '#22262b' : kit[2], socks: gk ? t.gkCol : kit[3], num: gk ? '#14181c' : kit[4], pat: gk ? 'plain' : t.pat, skin: p.ros.skin, hair: p.ros.hair, hs: p.ros.hairStyle, gloves: gk }, p.num); f.kk = kit; FIGS.set(p, f); }
  const st = p.state, s = p.st, v = Math.hypot(p.vx, p.vy), cel = m.phase === 'goal' || m.phase === 'replay' ? p.pose : null; let q = MOVES.stand, run = clamp((v - 0.4) / 4, 0, 1), rate = 16, tilt = 0, roll = 0, z = p.z; f.hold = false;
  if (cel === 'knee') { q = MOVES.knee; run = 0; } else if (cel === 'plane') { q = MOVES.plane; f.hold = true; }
  else if (st === 'slide') { q = MOVES.slide; run = 0; tilt = -1.12 * Math.min(1, s * 9 + 0.2); z += 0.12; rate = 26; }
  else if (st === 'fallen' || st === 'down') { q = MOVES.flat; run = 0; tilt = -1.42; z += 0.14; }
  else if (st === 'getup') { const k = Math.max(0, 1 - s / 0.5); q = MOVES.keep; run = 0; tilt = -1.42 * k; z += 0.14 * k; }
  else if (st === 'dive') { q = MOVES.dive; run = 0; roll = (p.diveDir || 1) * (Math.cos(p.face) >= 0 ? 1 : -1) * 1.4 * Math.min(1, s * 5); z += 0.16 + 0.25 * Math.sin(Math.min(1, s / 0.6) * Math.PI); rate = 30; }
  else if (st === 'bicycle') { q = MOVES.kick; run = 0; tilt = -Math.min(Math.PI * 0.85, s * 9); z += 0.75; rate = 24; }
  else if (st === 'stumble') { q = MOVES.stumble; f.hold = true; } else if (st === 'tackle') { q = MOVES.tackle; run = 0; rate = 28; }
  else if (st === 'celebrate') { q = MOVES.cheer; run = 0; }
  else if (st === 'throw') { q = MOVES.throw; f.hold = true; } else if (m.ball.held === p) { q = MOVES.hold; f.hold = true; }
  else if (p.kickT > 0) { q = MOVES.kick; run = 0; rate = 34; } else if (p.charge > 0 && p.chargeK) { q = MOVES.wind; run *= 0.6; f.hold = true; }
  else if (p.gk && m.phase === 'play' && Math.abs(m.ball.x - p.x) < 22) { q = MOVES.keep; f.hold = v < 3; run *= 0.7; }
  else if ((m.phase === 'goal' || m.phase === 'end') && m.scorer && p.team !== m.scorer.team && v < 1.5) q = MOVES.sad;
  f.mood = cel || st === 'celebrate' ? 1 : st === 'slide' || st === 'dive' || st === 'tackle' || p.kickT > 0 ? 2 : p.hurtT > 0 || q === MOVES.sad ? 3 : 0; const b = m.ball; f.ex = b.x; f.ey = -b.y; f.pose = q; f.run += (run - f.run) * Math.min(1, (dt || 1) * 12); f.tilt = tilt; f.roll = roll; f.z = z; place(f, p, dt, rate); return f;
}
function refPose(r, dt) {
  let f = FIGS.get(r); if (!f) { f = figOf(r, { shirt: '#1b1b2c', second: '#e8ff3a', shorts: '#1b1b2c', socks: '#1b1b2c', num: '#e8ff3a', pat: 'sleeves', skin: '#c68a5e', hair: '#1f1611', hs: 0 }, 0); f.kit.trim = '#e8ff3a'; FIGS.set(r, f); }
  f.card = r.card; f.pose = r.card ? MOVES.card : MOVES.stand; f.hold = !!r.card; f.run = clamp((Math.hypot(r.vx, r.vy) - 0.3) / 4, 0, 1); place(f, r, dt, 14); return f;
}
// a player for the team picture in the menu, drawn into another canvas: seen from behind, the feet at (PX, PY), PK px per metre
function portrait(g, L, num) { const f = figOf({ face: Math.PI / 2 }, L, num); f.x = f.y = 0; f.h = Math.PI / 2; Art.solve(f, 9); Art.fig(g, f, (x, y, z, o) => { o[0] = PX + x * PK; o[1] = PY - z * PK; o[2] = y; o[3] = PK; }); }
function star(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr_ = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); }
  ctx.closePath(); ctx.fill();
}
// set-piece aim: a dashed flight path from the ball to the planned target, with an arc for lofted balls and a ring on the landing spot or the receiver
function drawSetAim(m, c) {
  const tk = m.set.taker, b = m.ball, kind = tk.chargeK || 'pass', pw = tk.chargeK ? tk.charge : 0.5, pl = m.setPlan(kind, Math.cos(tk.face), Math.sin(tk.face), pw), d = dist(b.x, b.y, pl.tx, pl.ty), z0 = pl.mode === 'throw' ? 2.3 : 0.08;
  const h = pl.mode === 'lob' ? clamp(d * 0.16, 1.5, 6) : pl.mode === 'drive' ? clamp(d * 0.05, 0.6, 1.6) : pl.mode === 'throw' ? 0.6 : 0, n = Math.max(5, Math.min(22, Math.round(d / 0.9))), sh = m.time * 1.6 % 1, at = s => lerp(z0, 0.06, s) + 4 * h * s * (1 - s);
  for (let i = 0; i < n; i++) { const u = (i + sh) / n, v = Math.min(1, u + 0.55 / n); if (u >= 1) continue; bar3(lerp(b.x, pl.tx, u), lerp(b.y, pl.ty, u), at(u), lerp(b.x, pl.tx, v), lerp(b.y, pl.ty, v), at(v), 0.13, c.col, 0.95); }
  const q = pl.q && pl.mode === 'pass', ex = q ? pl.q.rx : pl.tx, ey = q ? pl.q.ry : pl.ty, r = (pl.mode === 'shot' ? 0.4 : 0.7) * (0.8 + 0.2 * Math.sin(m.time * 7)); Stage.ring(ex, -ey, 0.03, r, 0.1, c.col, 0.95); if (pl.mode !== 'pass') Stage.ring(ex, -ey, 0.028, r * 0.45, r * 0.8, c.col, 0.3);
}
// the offside line at the moment of the pass, with a cross where the offending player stood
function drawOffLine(m) {
  const o = m.offLine, a = clamp(1.6 - o.t * 0.45, 0, 1); if (a <= 0) return; for (let y = -P.HW; y < P.HW; y += 1) bar3(o.x, y, 0.02, o.x, y + 0.62, 0.02, 0.14, '#ffd23f', a * 0.9);
  bar3(o.x, o.py, 0.024, o.px, o.py, 0.024, 0.08, '#ff5a4e', a * 0.9); const s = 0.5; bar3(o.px - s, o.py - s, 0.03, o.px + s, o.py + s, 0.03, 0.16, '#ff5a4e', a); bar3(o.px + s, o.py - s, 0.03, o.px - s, o.py + s, 0.03, 0.16, '#ff5a4e', a);
}

// ---------- HUD ----------
function drawHUD(m, dt) {
  const V = View, ctx = V.ctx, W = V.W, H = V.H, d = V.dpr;
  const u = Math.min(1.25, Math.max(0.72, Math.min(W, H * 1.6) / (1280 * d))) * d;
  ctx.textBaseline = 'middle';
  // scoreboard
  const [a, c] = m.teams;
  if (m.phase === 'replay') { drawReplayBars(m, ctx, W, H, u); return; }
  const x = 18 * u, y = 16 * u, h = 40 * u;
  ctx.font = `800 ${18 * u}px Rubik, system-ui, sans-serif`;
  const nameW = 52 * u, scoreW = 56 * u, timeW = 78 * u;
  const tw = 10 * u + nameW + scoreW + nameW + 10 * u + timeW;
  const nx = x + 10 * u, sx = nx + nameW;
  Art.plate(ctx, x, y, tw, h, null, 6 * u); ctx.fillStyle = '#22265a'; ctx.fillRect(x + tw - timeW, y, timeW - 6 * u, h); ctx.fillStyle = '#ffd23f'; ctx.fillRect(sx, y, scoreW, h); ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.fillRect(sx, y, scoreW, h * 0.46);
  const chip = (cx, t) => { ctx.fillStyle = t.kit[0]; ctx.fillRect(cx, y, 6 * u, h); ctx.fillStyle = t.kit[1]; ctx.fillRect(cx + 6 * u, y, 3 * u, h); };
  chip(x, a); chip(sx + scoreW + nameW, c);
  ctx.font = `800 ${18 * u}px Rubik, system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(a.def.short, x + 9 * u + (sx - x - 9 * u) / 2, y + h / 2 + 1); ctx.fillText(c.def.short, sx + scoreW + nameW / 2, y + h / 2 + 1);
  ctx.fillStyle = '#15122b'; ctx.font = `900 italic ${22 * u}px Rubik, system-ui, sans-serif`; ctx.fillText(a.score + '–' + c.score, sx + scoreW / 2, y + h / 2 + 1);
  ctx.fillStyle = '#dfe2ff'; ctx.font = `700 ${16 * u}px Rubik, system-ui, sans-serif`; ctx.fillText(m.clockText(), x + tw - timeW / 2 - 3 * u, y + h / 2 + 1);
  // fourth official's board, for the rest of the half once added time is shown
  if (m.addedMin && !m.so && m.phase !== 'half' && m.phase !== 'end') {
    const bx = x + tw + 6 * u, bw = 40 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, bx, y, bw, h, 8 * u); ctx.fill();
    ctx.fillStyle = '#8dff5a'; ctx.font = `900 ${18 * u}px Rubik, system-ui, sans-serif`;
    ctx.fillText('+' + m.addedMin, bx + bw / 2, y + h / 2 + 1);
  }
  if (m.so) {
    // shootout tally
    for (let s = 0; s < 2; s++) {
      const ks = m.so.k[s], n = Math.max(5, ks.length + (m.so.turn === s ? 1 : 0));
      for (let i = 0; i < n; i++) {
        const cx = x + 22 * u + i * 16 * u, cy = y + h + 16 * u + s * 18 * u;
        ctx.beginPath(); ctx.arc(cx, cy, 6 * u, 0, TAU);
        ctx.fillStyle = i < ks.length ? (ks[i] ? '#8dff5a' : '#ff5a4e') : 'rgba(255,255,255,0.18)'; ctx.fill();
      }
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = `700 ${12 * u}px Rubik, system-ui, sans-serif`;
      ctx.fillText(m.teams[s].def.short, x - 2 * u + Math.max(5, ks.length + 1) * 16 * u + 18 * u, y + h + 16 * u + s * 18 * u);
    }
  }
  // toast
  if (m.toast) {
    const t = m.toast, al = Math.min(1, t.t * 6, (t.dur - t.t) * 4);
    ctx.globalAlpha = al;
    const ty = y + h + (m.so ? 52 : 10) * u, txt = t.text + (t.sub ? '  ·  ' + t.sub : '');
    ctx.font = `700 ${15 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(txt).width + 30 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, x, ty, w, 30 * u, 6 * u); ctx.fill();
    ctx.fillStyle = t.col || '#fff'; ctx.fillRect(x, ty, 5 * u, 30 * u);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, x + 16 * u, ty + 15 * u + 1);
    ctx.globalAlpha = 1;
  }
  // radar
  if (SETTINGS.radar && m.phase !== 'replay') {
    const rw = Math.min(200 * u, W * 0.26), rh = rw * P.W / P.L, rx = W / 2 - rw / 2, ry = m.ctrls.some(c => c.dev.type === 'touch') ? 14 * u : H - rh - 14 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.62)'; ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, u); ctx.strokeRect(rx, ry, rw, rh);
    ctx.beginPath(); ctx.moveTo(rx + rw / 2, ry); ctx.lineTo(rx + rw / 2, ry + rh); ctx.stroke();
    const mx = v => rx + (v + P.HL) / P.L * rw, my = v => ry + (v + P.HW) / P.W * rh;
    for (const p of m.players) {
      if (p.gone || p.off) continue;
      ctx.fillStyle = p.gk ? p.team.gkCol : p.team.kit[0];
      ctx.beginPath(); ctx.arc(mx(p.x), my(p.y), (p.ctrl ? 4 : 3) * u, 0, TAU); ctx.fill();
      if (p.ctrl) { ctx.strokeStyle = p.ctrl.col; ctx.lineWidth = 2 * u; ctx.stroke(); }
      else { ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx(m.ball.x), my(m.ball.y), 2.5 * u, 0, TAU); ctx.fill();
  }
  // first-match controls card
  // online: each screen explains only its own controllers (net devices belong to someone else)
  if (m.helpCard > 0 && m.ctrls.some(c => c.dev.type !== 'net')) {
    m.helpCard -= dt; if (m.phase === 'play' && m.pt > 4 && m.helpCard > 1.5) m.helpCard = 1.5;
    const al = clamp(m.helpCard / 0.6, 0, 1);
    const rows = m.ctrls.filter(c => c.dev.type !== 'net').map(c => {
      const t = c.dev.type;
      if (t === 'touch') return [c, 'Stick to move · tap Pass · hold Shoot for power · Lob to cross · hold Pass to chase'];
      const dv = c.dev, k = [moveLabel(dv), keyFor(dv, 'pass'), keyFor(dv, 'shoot'), keyFor(dv, 'lob'), keyFor(dv, 'thru'), keyFor(dv, 'sprint'), keyFor(dv, 'swit')];
      return [c, `${k[0]} move · ${k[1]} pass/tackle · ${k[2]} shoot/slide (hold) · ${k[3]} lob · ${k[4]} through · ${k[5]} sprint · ${k[6]} switch`];
    });
    ctx.globalAlpha = al;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`;
    const tw0 = Math.max(...rows.map(r => ctx.measureText(r[1]).width)), fit = Math.min(1, (W - 40 * u - 70 * u) / tw0), fs = 14 * u * fit;
    const w = tw0 * fit + 70 * u, hh = 14 * u + rows.length * 26 * u;
    const bx = W / 2 - w / 2, by = (m.ctrls.some(c => c.dev.type === 'touch') ? 30 : 0) * u + (SETTINGS.radar && m.ctrls.some(c => c.dev.type === 'touch') ? Math.min(200 * u, W * 0.26) * P.W / P.L : 0) + 16 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, bx, by, w, hh, 10 * u); ctx.fill();
    rows.forEach(([c, txt], i) => { const y = by + 20 * u + i * 26 * u; ctx.fillStyle = c.col; ctx.textAlign = 'left'; ctx.font = `900 ${14 * u}px Rubik, system-ui, sans-serif`; ctx.fillText(c.label, bx + 14 * u, y); ctx.fillStyle = '#fff'; ctx.font = `700 ${fs}px Rubik, system-ui, sans-serif`; ctx.fillText(txt, bx + 50 * u, y); });
    ctx.globalAlpha = 1;
  }
  // ball carrier name
  const own = m.ball.owner || m.ball.held;
  if (own && (m.phase === 'play' || m.phase === 'set')) {
    const txt = own.num + '  ' + own.name;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`;
    const w = ctx.measureText(txt).width + 26 * u, bx = 18 * u, by = H - 44 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, bx, by, w, 28 * u, 6 * u); ctx.fill();
    ctx.fillStyle = own.gk ? own.team.gkCol : own.team.kit[0]; ctx.fillRect(bx, by, 5 * u, 28 * u);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, bx + 14 * u, by + 14 * u + 1);
  }
  // banner
  if (m.banner) {
    const bn = m.banner, t = bn.t, s = bn.big ? 1 : 0.7;
    const cy = bn.big && m.phase === 'goal' ? H * 0.2 : H * 0.36;
    Art.banner(ctx, W, H, bn.text, bn.sub, t, bn.col && bn.col !== '#fff' ? bn.col : '#ffd23f', clamp((bn.dur - t) * 3, 0, 1), cy / H, 100 * u * s);
  }
  // keeper holding for a human team
  const hk = m.ball.held;
  if (hk && hk.gk && hk.team.humans.length && hk.team.humans[0].dev.type !== 'net' && m.phase === 'play' && hk.state === 'hold') {
    const dv = hk.team.humans[0].dev;
    const k = [keyFor(dv, 'pass'), keyFor(dv, 'lob')];
    const hint = `Keeper has it · ${k[0]} throw it out · ${k[1]} kick it long`;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(hint).width + 28 * u;
    const hy = H - (SETTINGS.radar ? 100 : 30) * u - 50 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(hint, W / 2, hy + 15 * u + 1);
  }
  // penalty: hint for a human defending
  if (m.phase === 'set' && m.set && m.set.ready && m.set.type === 'pen' && m.set.team.opp.humans.length && m.set.team.opp.humans[0].dev.type !== 'net') {
    const dv = m.set.team.opp.humans[0].dev;
    const k = [keyFor(dv, 'up'), keyFor(dv, 'down'), keyFor(dv, 'lob')];
    const hint = `Keeper: hold ${k[0]} or ${k[1]} as the kick is taken to dive · hold ${k[2]} to go high`;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(hint).width + 28 * u;
    const hy = H - (SETTINGS.radar ? 100 : 30) * u - 88 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
    ctx.fillStyle = m.set.team.opp.humans[0].col; ctx.textAlign = 'center'; ctx.fillText(hint, W / 2, hy + 15 * u + 1);
  }
  // set piece hint for human taker
  const hc = m.phase === 'set' && m.set && m.set.ready ? m.setCtrl() : null;
  if (hc && hc.dev.type !== 'net') {
    const tp = m.set.type, dv = hc.dev;
    const keys = [keyFor(dv, 'pass'), keyFor(dv, 'shoot'), keyFor(dv, 'lob')];
    const tch = dv.type === 'touch';
    const hint = tch ? (tp === 'pen' ? 'Aim with the stick · hold Shoot for power, release to shoot' : tp === 'throw' ? 'Aim with the stick · Pass: short throw · Lob: long throw' : tp === 'goalkick' ? 'Aim with the stick · Pass: short · Lob (hold): long ball' : 'Aim with the stick · Pass · Lob (hold for power) · Shoot (hold for power)') : tp === 'pen' ? `Aim with ${keyFor(dv, 'up')}/${keyFor(dv, 'down')} · hold ${keys[1]} for power, release to shoot` : tp === 'throw' ? `Aim ${moveLabel(dv)} · ${keys[0]} short throw · ${keys[2]} long throw` : tp === 'goalkick' ? `Aim ${moveLabel(dv)} · ${keys[0]} short · ${keys[2]} long ball (hold for distance)` : tp === 'corner' ? `Aim ${moveLabel(dv)} · ${keys[2]} cross (hold for distance) · ${keys[1]} driven · ${keys[0]} short` : `Aim ${moveLabel(dv)} · ${keys[0]} pass · ${keys[2]} lob · ${keys[1]} shoot (hold for power)`;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(hint).width + 28 * u;
    const hy = H - (SETTINGS.radar ? 100 : 30) * u - 50 * u;
    ctx.fillStyle = 'rgba(22,24,58,0.92)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(hint, W / 2, hy + 15 * u + 1);
  }
}

function drawReplayBars(m, ctx, W, H, u) {
  const bh = H * 0.07; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
  ctx.textBaseline = 'middle';
  if (Math.floor(View.t * 2) % 2 === 0) { ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(28 * u, bh / 2, 8 * u, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = `900 italic ${24 * u}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('REPLAY', 46 * u, bh / 2 + 1);
  const g = m.goals[m.goals.length - 1];
  if (g) { ctx.textAlign = 'center'; ctx.font = `700 ${16 * u}px Rubik, system-ui, sans-serif`; ctx.fillStyle = '#ffd23f'; ctx.fillText(g.name + '  ' + g.min + "'", W / 2, bh / 2 + 1); }
  ctx.font = `600 ${13 * u}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(m.mirror ? 'The host can skip the replay' : 'Press pass to skip', W / 2, H - bh / 2);
}
