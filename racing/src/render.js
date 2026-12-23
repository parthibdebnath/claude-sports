// render.js: the pre-rendered track art, cars, smoke and skid marks, camera and HUD. Everything is drawn in code
// The ground is drawn once per track onto an offscreen canvas (A.cv), too big to be sharp. As the camera reaches a part of the map, that part
// is copied to a tile at screen resolution with grit, kerbs, lines and barriers drawn sharply over it (Tiles). A frame is then a few tiles,
// the cars, and the things with height: trees, huts, the stand and the start gantry, which lean away from the middle of the screen (LEAN per metre of height and metre of distance), which gives the view its depth. Kit: shared/art.js

let cv, ctx, W = 0, H = 0, DPR = 1;
const ART_MAX_PX = 4.2e6;   // pixel budget of one track's art (about 17 MB), which sets its resolution
// still: the picture behind a menu is drawn and needs no redraw (frame in ui.js)
const Cam = { x: 0, y: 0, z: 8, snap: true, still: false };
const FONT = 'Rubik, system-ui, sans-serif', LEAN = 0.011;

function initView(c) { cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false; }
// one person: a fixed scale at which a tile is a whole number of pixels, so the ground is copied 1:1 (a scaled copy costs three times as much and blurs)
const camOne = () => { const b = camBase() * 0.9, n = Math.round(TILE * b * DPR); return n / DPR / TILE; };
const camBase = () => Math.min(H / (isTouch ? 58 : 84), W / (isTouch ? 90 : 120));

// ---------- track art
function makeArt(T) {
  if (T.art) return T.art;
  const th = T.def.theme, r = rng(hashStr(T.id)), n = T.n, { px, py, nx, ny, tx, ty } = T;
  const pad = T.wallD + 28, ox = Math.floor(T.minX - pad), oy = Math.floor(T.minY - pad);
  const w = Math.ceil(T.maxX + pad) - ox, h = Math.ceil(T.maxY + pad) - oy, ppm = Math.min(6, Math.sqrt(ART_MAX_PX / (w * h)));
  const c = document.createElement('canvas'); c.width = Math.ceil(w * ppm); c.height = Math.ceil(h * ppm);
  const g = c.getContext('2d'); g.setTransform(ppm, 0, 0, ppm, -ox * ppm, -oy * ppm);
  const A = { cv: c, g, ox, oy, w: c.width / ppm, h: c.height / ppm, ppm }; T.art = A;
  const path = off => { g.beginPath(); for (let i = 0; i < n; i++) { const x = px[i] + nx[i] * off, y = py[i] + ny[i] * off; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  const stroke = (off, width, col, dash) => { path(off); g.lineWidth = width; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); };
  const md = (x, y) => { let b = 1e18; for (let i = 0; i < n; i++) { const dx = px[i] - x, dy = py[i] - y, d = dx * dx + dy * dy; if (d < b) b = d; } return Math.sqrt(b); };
  const blob = (x, y, rx, ry, rot, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
  g.lineJoin = 'round'; g.lineCap = 'butt'; const S = Art.shade, n1 = Art.noise(5), n2 = Art.noise(11), desert = th.feature === 'mesa';
  g.fillStyle = Art.grad(g, ox, oy + A.h, ox + A.w, oy, S(th.out, -0.22), th.out, S(th.out, 0.08)); g.fillRect(ox, oy, A.w, A.h);
  // the drivable corridor: mown in broad stripes, longer grass (or drifted sand) towards the walls
  stroke(0, 2 * (T.wallD + 6), S(th.out, 0.1)); stroke(0, 2 * (T.wallD + 1), th.grass); stroke(0, 2 * T.wallD, S(th.grass, 0.13), [11, 11]);
  for (let k = 0; k < 900; k++) { const i = (r() * n) | 0, off = (r() * 2 - 1) * (T.wallD + 16), q = 0.8 + r() * 3; blob(px[i] + nx[i] * off, py[i] + ny[i] * off, q, q * 0.7, r() * 3, r() < 0.55 ? 'rgba(30,16,70,.06)' : 'rgba(255,240,170,.08)'); }
  Art.grain(g, ox, oy, A.w, A.h, 0.45, (x, y) => (n1(x / 22, y / 18) - 0.5) * 0.7 + (n2(x / 1.3, y / 1.5) - 0.5) * 0.5, '#fff0b0', '#201048', 0.24);
  // (the kerbs' shaded edge is baked, the kerbs are drawn live)
  // gravel (or loose sand) beside the kerbs, scuffed onto the grass, then the road: worn asphalt with patches and seams
  stroke(0, 2 * (T.half + T.kerb + 0.9), S(desert ? '#c98f58' : '#9a8f78', -0.1)); for (let k = 0; k < 2600; k++) { const i = (r() * n) | 0, off = (r() < 0.5 ? -1 : 1) * (T.half + T.kerb + 0.3 + r() * r() * 3); g.fillStyle = r() < 0.5 ? 'rgba(255,240,205,.5)' : 'rgba(60,34,60,.35)'; g.fillRect(px[i] + nx[i] * off + r() * 3, py[i] + ny[i] * off + r() * 3, 0.3, 0.3); }
  stroke(0, 2 * (T.half + T.kerb + 0.25), S(th.road, -0.3)); stroke(0, 2 * (T.half + T.kerb), '#efe8e0'); stroke(0, 2 * T.half, th.road); stroke(0, 2 * T.half - 3, S(th.road, 0.07)); stroke(0, 2 * T.half - 8, S(th.road, 0.03));
  for (let k = 0; k < 70; k++) { const i = (r() * n) | 0, off = (r() * 2 - 1) * (T.half - 2.5); g.save(); g.translate(px[i] + nx[i] * off, py[i] + ny[i] * off); g.rotate(Math.atan2(ty[i], tx[i])); g.fillStyle = r() < 0.6 ? 'rgba(24,12,50,.16)' : 'rgba(255,240,220,.07)'; g.fillRect(-2 - r() * 4, -1, 4 + r() * 7, 1.6 + r() * 1.6); g.restore(); }
  for (let i = 3; i < n; i += 9) { g.strokeStyle = 'rgba(24,12,50,.2)'; g.lineWidth = 0.18; g.beginPath(); g.moveTo(px[i] - nx[i] * T.half, py[i] - ny[i] * T.half); g.lineTo(px[i] + nx[i] * T.half, py[i] + ny[i] * T.half); g.stroke(); }
  for (let k = 0; k < 5200; k++) { const i = (r() * n) | 0, off = (r() * 2 - 1) * (T.half - 0.3); g.fillStyle = r() < 0.45 ? 'rgba(255,240,220,.12)' : 'rgba(20,10,46,.16)'; g.fillRect(px[i] + nx[i] * off + r() * 3 * tx[i], py[i] + ny[i] * off + r() * 3 * ty[i], 0.3, 0.3); }
  // the rubbered-in racing line, soft at the edges
  const ln = T.getLine(); g.setLineDash([]); g.beginPath(); for (let i = 0; i < n; i++) { if (i) g.lineTo(ln.lx[i], ln.ly[i]); else g.moveTo(ln.lx[i], ln.ly[i]); } g.closePath(); g.strokeStyle = 'rgba(22,8,46,.085)'; for (const w of [6.4, 4.6, 3, 1.4]) { g.lineWidth = w; g.stroke(); }
  // the barriers' shadow, thrown down and left. The barriers themselves are drawn live
  g.save(); g.translate(-0.9, 1.1); for (const sg of [1, -1]) stroke(sg * (T.wallD + 0.5), 1.7, 'rgba(26,8,60,.34)'); g.restore();
  // a lake (or a mesa) in the open ground furthest from the track
  let fx = 0, fy = 0, fr = 0, fa = r() * Math.PI;
  { let best = 0; for (let y = T.minY; y <= T.maxY; y += 10) for (let x = T.minX; x <= T.maxX; x += 10) { const d = md(x, y); if (d > best) { best = d; fx = x; fy = y; } } fr = Math.min(55, best - T.wallD - 5); }
  const frx = fr, fry = fr * 0.7, p0 = T.at(0, 0);
  // an irregular outline, the same shape at every size
  const land = (k, dx, dy, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 72; i++) { const a = i * TAU / 72, w = 0.84 + 0.3 * (n1(Math.cos(a) * 1.7 + 9, Math.sin(a) * 1.7 + 9) - 0.3), u = Math.cos(a) * frx * w * k, v = Math.sin(a) * fry * w * k; g.lineTo(fx + dx + u * Math.cos(fa) - v * Math.sin(fa), fy + dy + u * Math.sin(fa) + v * Math.cos(fa)); } g.closePath(); g.fill(); };
  if (fr >= 12) {
    if (!desert) {
      land(1.1, 0, 0, '#d9c08a'); land(1.07, 0.4, -0.4, '#f0dcab'); for (const [k, c] of [[1, '#e9fbf2'], [0.975, '#7ed8d2'], [0.9, '#45b6cf'], [0.78, '#2f93c4'], [0.6, '#2676b0'], [0.4, '#1f5f9c']]) land(k, 0, 0, c);
      for (let k = 0; k < 90; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.72, x = fx + Math.cos(a) * frx * d * 0.8, y = fy + Math.sin(a) * fry * d, w = 0.6 + r() * 2; g.strokeStyle = r() < 0.6 ? 'rgba(255,255,245,.5)' : 'rgba(20,40,110,.35)'; g.lineWidth = 0.22; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - 0.5, x + w, y); g.stroke(); }
      for (let k = 0; k < 5; k++) { const a = r() * TAU, d = 0.2 + r() * 0.3, x = fx + Math.cos(a) * frx * d, y = fy + Math.sin(a) * fry * d; blob(x - 1.4, y + 1.6, 2.6, 1, 0.3, 'rgba(14,30,90,.35)'); blob(x, y, 2.5, 0.9, 0.3, '#7a4a30'); blob(x, y, 2, 0.6, 0.3, '#d9a066'); g.fillStyle = k % 2 ? '#fff8ea' : '#ff7a6a'; g.beginPath(); g.moveTo(x - 0.6, y); g.lineTo(x + 0.4, y - 5); g.lineTo(x + 2.4, y - 0.2); g.fill(); }
    } else { land(1.04, -7, 8, 'rgba(40,14,64,.4)'); for (const [k, d, c] of [[1, 0, '#7a3f3a'], [0.97, 1, '#a35a40'], [0.9, 2, '#8a4a3c'], [0.86, 3, '#c97a4c'], [0.72, 4, '#a35a40'], [0.68, 5, '#e09a62'], [0.4, 6, '#f0b478']]) land(k, d * 0.5, -d * 0.7, c); }
  } else fr = 0;
  // a grandstand just beyond the wall at the start line, on whichever side has room
  let stand = null;
  for (const sg of [1, -1]) {
    const cx = p0.x + nx[p0.i] * sg * (T.wallD + 8), cy = p0.y + ny[p0.i] * sg * (T.wallD + 8); let ok = true;
    for (const u of [-22, 0, 22]) for (const v of [-4.5, 4.5]) if (md(cx + tx[p0.i] * u + nx[p0.i] * sg * v, cy + ty[p0.i] * u + ny[p0.i] * sg * v) < T.wallD + 3.5) ok = false;
    if (!ok) continue;
    stand = { x: cx, y: cy, a: p0.a, sg, cv: standSprite(th, sg) }; g.save(); g.translate(cx - 5, cy + 5); g.rotate(p0.a); g.fillStyle = 'rgba(26,8,60,.4)'; g.fillRect(-23, -5, 46, 10); g.restore(); break;
  }
  // scenery outside the walls: at most one item per 6 m cell
  const items = [], cells = new Set();
  for (let tr = 0; tr < 4200 && items.length < 700; tr++) {
    const x = ox + r() * A.w, y = oy + r() * A.h, d = md(x, y);
    if (d < T.wallD + 3.2 || (d > T.wallD + 14 && r() < 0.5)) continue;
    if (fr && Math.hypot(x - fx, y - fy) < Math.max(frx, fry) + 6) continue;
    if (stand && Math.hypot(x - stand.x, y - stand.y) < 28) continue;
    const key = ((x / 6) | 0) + ',' + ((y / 6) | 0); if (cells.has(key)) continue; cells.add(key);
    items.push({ x, y, k: th.scenery[(r() * th.scenery.length) | 0], s: 1.9 + r() * 2.1, a: r() * TAU, v: (r() * 3) | 0 });
  }
  // the edge of the map fades into the plain colour drawn beyond it
  { const c = S(th.out, -0.1), z = 'rgba(' + Art.rgb(c).join(',') + ',0)', m = 20, x1 = ox + A.w, y1 = oy + A.h; for (const q of [[ox, 0, ox + m, 0], [x1, 0, x1 - m, 0], [0, oy, 0, oy + m], [0, y1, 0, y1 - m]]) { g.fillStyle = Art.grad(g, ...q, c, z); g.fillRect(ox, oy, A.w, A.h); } }
  for (const it of items) { it.h = TALL[it.k] * it.s; if (it.k === 'hut') { it.s = 3 + it.v * 0.5; it.h = 3.4; } const q = it.s, l = it.h * 0.42; g.save(); g.translate(it.x - l, it.y + l); g.rotate(-Math.PI / 4); blob(0, 0, q + l * 0.8, q * 0.92, 0, 'rgba(26,8,60,.34)'); g.restore(); }
  items.sort((p, q) => p.h - q.h); A.items = items; A.stand = stand; A.lines = {};
  // the lines drawn live: points, length along each, and a dash that fits a whole number of times
  for (const [k, off, dash] of [['k0', T.half + T.kerb / 2, 2.4], ['k1', -T.half - T.kerb / 2, 2.4], ['e0', T.half - 0.5, 0], ['e1', 0.5 - T.half, 0], ['w0', T.wallD + 0.5, 4], ['w1', -T.wallD - 0.5, 4]]) {
    const X = new Float32Array(n + 1), Y = new Float32Array(n + 1), D = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const j = i % n; X[i] = px[j] + nx[j] * off; Y[i] = py[j] + ny[j] * off; if (i) D[i] = D[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]); }
    const d = dash ? D[n] / (2 * Math.round(D[n] / (2 * dash))) : 0; A.lines[k] = { X, Y, D, dash: d ? [d, d] : [] };
  }
  A.start = { x: p0.x, y: p0.y, a: p0.a };
  g.setLineDash([]); g.lineCap = 'round'; g.strokeStyle = 'rgba(20,8,40,0.26)'; g.lineWidth = 0.38;
  makeMini(T);
  return A;
}
// free the big canvas of every track except the one in use
function releaseArt(except) {
  for (const T of TRACK_CACHE) if (T && T !== except && T.art) { if (Tiles.T === T) { Tiles.drop(); Tiles.T = null; } T.art.cv.width = T.art.cv.height = 0; T.art = null; }
}
// the small map for the HUD
function makeMini(T) {
  const size = 160, pad = 8, bw = T.maxX - T.minX, bh = T.maxY - T.minY, sc = (size - pad * 2) / Math.max(bw, bh);
  const c = document.createElement('canvas'); c.width = Math.ceil(bw * sc + pad * 2); c.height = Math.ceil(bh * sc + pad * 2);
  const g = c.getContext('2d'); g.lineJoin = 'round';
  g.beginPath(); for (let i = 0; i < T.n; i++) { const x = pad + (T.px[i] - T.minX) * sc, y = pad + (T.py[i] - T.minY) * sc; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath();
  g.lineWidth = 7; g.strokeStyle = 'rgba(8,12,24,0.75)'; g.stroke(); g.lineWidth = 3.6; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
  const x0 = pad + (T.px[0] - T.minX) * sc, y0 = pad + (T.py[0] - T.minY) * sc; g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x0, y0, 4, 0, TAU); g.fill();
  T.mini = { cv: c, sc, pad };
}

// ---------- things with height, baked once each at OPX pixels per metre
const OPX = 13, TALL = { round: 1.7, blossom: 1.6, autumn: 1.7, pine: 2.6, rock: 0.7, cactus: 1.2, hut: 1 }, props = {};
const LEAF = { round: '#5fa04c', blossom: '#f08fae', autumn: '#e58a3c', pine: '#2f7a55' };
const extent = (k, layer) => k === 'hut' ? 1.02 : layer ? 0.8 : 1.2;
function prop(k, v, layer) {   // layer 0: the whole thing, 1: only its upper part
  const key = k + v + layer; let c = props[key]; if (c) return c; c = props[key] = document.createElement('canvas'); const E = extent(k, layer), u = 3.4 * OPX; c.width = c.height = Math.ceil(E * 2 * u); const g = c.getContext('2d'); g.setTransform(u, 0, 0, u, c.width / 2, c.width / 2);   // one unit is the item's size
  const r = Art.rng(v * 7 + 3), S = Art.shade, disc = (x, y, q, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); };
  if (LEAF[k] && k !== 'pine') { const col = LEAF[k], n = layer ? 9 : 13; const P = []; for (let i = 0; i < n; i++) { const a = i * 2.4 + v, d = (layer ? 0.42 : 0.72) * Math.sqrt(i / n); P.push([Math.cos(a) * d, Math.sin(a) * d, (layer ? 0.24 : 0.36) + r() * 0.1]); } for (const [l, o, m] of layer ? [[-0.12, 0, 1], [0.12, 0.2, 0.8], [0.36, 0.5, 0.42]] : [[-0.55, 0, 1.08], [-0.34, 0.1, 0.92], [-0.12, 0.3, 0.6]]) for (const [x, y, q] of P) disc(x + q * o * 0.7, y - q * o * 0.7, q * m, S(col, l)); }
  else if (k === 'pine') { for (let i = layer ? 2 : 0; i < (layer ? 5 : 3); i++) { const q = 1.05 - i * 0.2, n = 11; for (const [l, o] of [[-0.6 + i * 0.13, 0], [-0.25 + i * 0.14, 0.07]]) { g.fillStyle = S(LEAF.pine, l); g.beginPath(); for (let j = 0; j < n * 2; j++) { const a = j * Math.PI / n + i * 0.5 + v, d = q * (j & 1 ? 0.7 : 1) * (1 - o * 2.2); g.lineTo(Math.cos(a) * d + o, Math.sin(a) * d - o); } g.fill(); } } if (layer) disc(0.05, -0.05, 0.1, S(LEAF.pine, 0.5)); }
  else if (k === 'rock') { const pts = Array.from({ length: 8 }, (_, i) => { const a = i * TAU / 8, q = 0.75 + r() * 0.3; return [Math.cos(a) * q, Math.sin(a) * q]; }), sh = (m, dx, col) => { g.fillStyle = col; g.beginPath(); for (const [x, y] of pts) g.lineTo(x * m + dx, y * m - dx); g.fill(); }; if (!layer) { sh(1, 0, '#6a5a70'); sh(0.88, 0.05, '#93808c'); } else { sh(0.66, 0.08, '#b9a6a6'); sh(0.4, 0.2, '#ddcbbd'); } }
  else if (k === 'cactus') { const arm = (x0, y0, x1, y1, w) => { for (const [col, m, o] of [['#2f5c44', 1, 0], ['#4f8a50', 0.68, 0.05], ['#92bd68', 0.2, 0.1]]) { g.strokeStyle = col; g.lineWidth = w * m; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + o, y0 - o); g.lineTo(x1 + o, y1 - o); g.stroke(); } }; if (!layer) { arm(-0.6, 0.1, 0.55, -0.1 + v * 0.1, 0.36); arm(-0.6, 0.1, -0.62, -0.35, 0.3); } else { disc(0, 0, 0.38, '#2f5c44'); disc(0.04, -0.04, 0.31, '#5f9a55'); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.strokeStyle = '#a8cf78'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.04, -0.04); g.lineTo(Math.cos(a) * 0.28 + 0.04, Math.sin(a) * 0.28 - 0.04); g.stroke(); } disc(0.08, -0.08, 0.12, '#ff8fb0'); } }
  else { const col = ['#e0604a', '#3f8fc0', '#d9994a'][v]; if (!layer) { g.fillStyle = Art.grad(g, -0.95, 0.7, 0.95, -0.7, '#a8848c', '#d9bfae', '#f3e2c8'); g.fillRect(-0.95, -0.72, 1.9, 1.44); } else { g.fillStyle = S(col, 0.16); g.fillRect(-1, -0.78, 2, 0.78); g.fillStyle = S(col, -0.25); g.fillRect(-1, 0, 2, 0.78); g.strokeStyle = 'rgba(40,12,60,.22)'; g.lineWidth = 0.03; for (let y = -0.65; y < 0.75; y += 0.16) { g.beginPath(); g.moveTo(-1, y); g.lineTo(1, y); g.stroke(); } g.fillStyle = S(col, 0.5); g.fillRect(-1, -0.04, 2, 0.08); g.fillStyle = '#5a3a48'; g.fillRect(0.45, -0.52, 0.24, 0.24); g.fillStyle = '#c9a89a'; g.fillRect(0.49, -0.52, 0.2, 0.18); } }
  return c;
}
// the grandstand: stepped rows of people with a striped roof over the back rows. Two pictures, the roof higher than the seats
function standSprite(th, sg) {
  const mk = f => { const c = document.createElement('canvas'); c.width = 46 * OPX; c.height = 11 * OPX; const g = c.getContext('2d'); g.setTransform(OPX, 0, 0, OPX * sg, 23 * OPX, 5.5 * OPX); f(g, Art.rng(9)); return c; };   // y runs from the track (-) to the back (+)
  return [mk((g, r) => { g.fillStyle = '#4a3a62'; g.fillRect(-22.5, -5, 45, 10); for (let j = 0; j < 8; j++) { g.fillStyle = Art.shade('#a294b4', -0.3 + j * 0.06); g.fillRect(-22, -4.4 + j * 1.1, 44, 0.9); for (let x = -21.4; x < 21.6; x += 0.86) { if (r() < 0.1) continue; const y = -3.9 + j * 1.1, q = Art.SHIRT[r() * 10 | 0]; g.fillStyle = Art.shade(q, -0.3); g.beginPath(); g.ellipse(x, y, 0.4, 0.28, 0, 0, TAU); g.fill(); g.fillStyle = q; g.beginPath(); g.ellipse(x + 0.04, y, 0.32, 0.22, 0, 0, TAU); g.fill(); g.fillStyle = r() < 0.6 ? Art.HAIR[r() * 5 | 0] : '#fff3dc'; g.beginPath(); g.arc(x, y, 0.2, 0, TAU); g.fill(); } } g.fillStyle = th.wallB; g.fillRect(-22.5, -5.2, 45, 0.7); }),
    mk(g => { for (let x = -22.5, i = 0; x < 22.4; x += 2.5, i++) { g.fillStyle = Art.grad(g, 0, 0.6, 0, 5.4, i & 1 ? '#fff6e4' : Art.shade(th.wallB, 0.25), i & 1 ? '#d9c6c4' : Art.shade(th.wallB, -0.2)); g.fillRect(x, 0.6, 2.5, 4.8); g.beginPath(); g.arc(x + 1.25, 0.6, 1.25, Math.PI, TAU); g.fill(); } g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-22.5, 1, 45, 0.12); })];
}
// the arch over the start line, along y
function gantry(half) {
  if (props.gantry && props.gantry.h === half) return props.gantry; const c = props.gantry = document.createElement('canvas'), L = half + 3.4; c.h = half; c.width = 4 * OPX; c.height = L * 2 * OPX; const g = c.getContext('2d'); g.setTransform(OPX, 0, 0, OPX, 2 * OPX, L * OPX);
  g.fillStyle = '#2a1c42'; g.fillRect(-1.3, -L, 2.6, L * 2); g.fillStyle = '#5a4688'; g.fillRect(-0.2, -L, 1.4, L * 2); g.strokeStyle = '#9a86c8'; g.lineWidth = 0.14; for (let y = -L; y < L; y += 1.5) { g.beginPath(); g.moveTo(-0.1, y); g.lineTo(1.1, y + 0.75); g.lineTo(-0.1, y + 1.5); g.stroke(); }
  for (let j = 0; j < 2; j++) for (let y = -L, i = 0; y < L; y += 0.55, i++) { g.fillStyle = (i + j) & 1 ? '#fff8ec' : '#231733'; g.fillRect(-1.25 + j * 0.5, y, 0.5, 0.55); }
  g.save(); g.rotate(Math.PI / 2); g.fillStyle = '#ffd23f'; Art.rr(g, -3.4, -1.15, 6.8, 1.7, 0.3); g.fill(); g.fillStyle = '#2b1a3f'; g.font = `italic 900 1.3px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('START', 0, -0.24); g.restore(); return c;
}

// ---------- cars: solid shapes from stacked slices, lit from the upper right whatever way they point. Baked per heading when first needed.
// UP: how far a metre of height moves up the screen. The last few degrees are turned at draw time
const SPR = 16, DIRS = 48, CBOX = 5.6, UP = 0.45, sprites = new Map();
function carSprite(col, d) {
  let set = sprites.get(col); if (!set) sprites.set(col, set = []); let s = set[d]; if (s) return s;
  s = set[d] = document.createElement('canvas'); s.width = s.height = Math.ceil(CBOX * SPR);
  const g = s.getContext('2d'), a = d * TAU / DIRS, o = s.width / 2, S = Art.shade, at = z => g.setTransform(SPR, 0, 0, SPR, o, o + (0.2 - z * UP) * SPR), turn = z => { at(z); g.rotate(a); };
  const poly = P => { g.beginPath(); for (let i = 0; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]); for (let i = P.length - 2; i >= 0; i -= 2) if (P[i + 1]) g.lineTo(P[i], -P[i + 1]); g.closePath(); };   // half an outline, mirrored
  const block = (P, z0, z1, side, c1, c2, out) => { g.lineJoin = 'round'; if (out) { g.strokeStyle = g.fillStyle = Art.OUT; g.lineWidth = 0.16; for (const z of [z0, z1]) { turn(z); poly(P); g.stroke(); g.fill(); } } for (let z = z0; z < z1; z += 0.07) { turn(z); poly(P); g.fillStyle = side; g.fill(); } turn(z1); poly(P); at(z1); g.fillStyle = Art.grad(g, -1.6, 1.4, 1.6, -1.4, c1, c2); g.fill(); };
  for (const x of [1.3, -1.35]) for (const y of [-0.96, 0.96]) for (let z = 0.02; z < 0.5; z += 0.08) { turn(z); g.fillStyle = z > 0.4 ? '#4a4058' : '#1b1426'; g.fillRect(x - 0.48, y - 0.24, 0.96, 0.48); }
  block([2.25, 0.5, 2.1, 0.9, 1.75, 0.92, -2.1, 0.95, -2.25, 0.7], 0.16, 0.3, '#1b1426', '#2e2440', '#6a5f80', 1);
  block([2.15, 0.35, 1.95, 0.6, 1.3, 0.78, 0.5, 0.84, -0.9, 0.95, -1.95, 0.9, -2.12, 0.6], 0.3, 0.66, S(col, -0.5), S(col, -0.16), S(col, 0.34), 1);
  turn(0.68); g.fillStyle = 'rgba(255,250,235,.92)'; g.fillRect(-1.95, -0.3, 4.0, 0.2); g.fillRect(-1.95, 0.1, 4.0, 0.2); g.fillStyle = '#fff3b8'; for (const y of [-0.55, 0.33]) g.fillRect(1.72, y, 0.26, 0.22); g.fillStyle = '#a31432'; for (const y of [-0.74, 0.42]) g.fillRect(-2.08, y, 0.14, 0.32); g.fillStyle = 'rgba(30,8,60,.4)'; for (const y of [-0.62, 0.5]) g.fillRect(0.75, y, 0.5, 0.12);
  block([0.75, 0.5, 0.2, 0.66, -0.95, 0.66, -1.3, 0.48], 0.66, 0.96, '#1d1a3c', '#22305c', '#7fc4e8', 1);
  block([0.12, 0.46, -0.72, 0.5, -0.86, 0.4], 0.96, 1.08, S(col, -0.45), S(col, -0.1), S(col, 0.42)); turn(1.09); g.fillStyle = 'rgba(255,250,235,.92)'; g.fillRect(-0.82, -0.26, 0.9, 0.16); g.fillRect(-0.82, 0.1, 0.9, 0.16);
  for (const y of [-0.62, 0.62]) { turn(0.8); g.fillStyle = Art.OUT; g.fillRect(-2.0, y - 0.07, 0.16, 0.14); } block([-1.8, 1.02, -2.2, 1.02], 1.0, 1.1, S(col, -0.55), S(col, -0.25), S(col, 0.25), 1);
  return s;
}

// ---------- smoke, dust and skid marks
// a soft lump of smoke or dust, lit from the upper right
const puffsBy = {};
function puff(col) { let c = puffsBy[col]; if (!c) { c = puffsBy[col] = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), h = g.createRadialGradient(40, 24, 2, 32, 32, 31); h.addColorStop(0, '#fffdf4'); h.addColorStop(0.45, col); h.addColorStop(0.8, Art.shade(col, -0.35)); h.addColorStop(1, 'rgba(60,40,90,0)'); g.fillStyle = h; g.fillRect(0, 0, 64, 64); } return c; }
const Fx = {
  p: Array.from({ length: 90 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, r: 1, col: '#fff' })), i: 0,
  emit(x, y, vx, vy, life, r, col) { const q = this.p[this.i]; this.i = (this.i + 1) % this.p.length; q.life = q.max = life; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.r = r; q.col = col; },
  // call once per frame for each car that is near the camera
  car(T, c, x, y, a, dt) {
    const ca = Math.cos(a), sa = Math.sin(a), skid = c.surf !== 2 && c.speed > 7 && (c.slip > 2.6 || (c.in.br > 0.85 && c.fwd > 18));
    if (skid) {
      const w0x = x - ca * 1.3 - sa * 0.85, w0y = y - sa * 1.3 + ca * 0.85, w1x = x - ca * 1.3 + sa * 0.85, w1y = y - sa * 1.3 - ca * 0.85;
      if (c.sk) { Tiles.mark(T.art, c.sk[0], c.sk[1], w0x, w0y); Tiles.mark(T.art, c.sk[2], c.sk[3], w1x, w1y); }
      c.sk = [w0x, w0y, w1x, w1y];
    } else c.sk = null;
    const rate = skid ? 40 : c.surf === 2 && c.speed > 5 ? 50 : 0;
    if (rate) {
      c.fxAcc = (c.fxAcc || 0) + dt * rate;
      while (c.fxAcc >= 1) {
        c.fxAcc -= 1;
        this.emit(x - ca * 1.6 + (Math.random() - 0.5) * 1.4, y - sa * 1.6 + (Math.random() - 0.5) * 1.4, -c.vx * 0.15 + (Math.random() - 0.5) * 2, -c.vy * 0.15 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.4, 0.5, skid ? '#e8e8ee' : T.def.theme.dust);
      }
    }
  },
  draw(dt) {
    for (const q of this.p) {
      if (q.life <= 0) continue;
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += dt * 2.4;
      ctx.globalAlpha = 0.6 * clamp(q.life / q.max, 0, 1); ctx.drawImage(puff(q.col), q.x - q.r * 1.15, q.y - q.r * 1.15, q.r * 2.3, q.r * 2.3);
    }
    ctx.globalAlpha = 1;
  },
};

// ---------- the race view. focus is the car the camera follows. alpha interpolates between the last two physics steps
// focus2: a second person's car on the same screen. The camera frames both and zooms out to at most CAM_OUT of the normal scale
// Past that, focus (the leader) stays in view and the HUD points an arrow at focus2 (offArrow)
const CAM_OUT = 0.45, CAM_EDGE = 14;    // CAM_EDGE: metres kept between a framed car and the edge of the screen
const POSES = Array.from({ length: NCARS }, () => ({ x: 0, y: 0, a: 0 }));
function drawView(R, focus, alpha, dt, focus2) {
  const T = R.T, A = T.art, cars = R.cars, base = camBase();
  for (let k = 0; k < cars.length; k++) { const c = cars[k], p = POSES[k]; p.x = lerp(c.ox, c.x, alpha); p.y = lerp(c.oy, c.y, alpha); p.a = c.oa + wrapPI(c.a - c.oa) * alpha; }
  const pf = POSES[cars.indexOf(focus)];
  let tx = pf.x + focus.vx * 0.34, ty = pf.y + focus.vy * 0.34, tz = camOne();
  if (focus2) {
    const p2 = POSES[cars.indexOf(focus2)], bx = p2.x + focus2.vx * 0.3, by = p2.y + focus2.vy * 0.3, m = CAM_EDGE;
    tz = clamp(Math.min(W / (Math.abs(bx - tx) + 2 * m), H / (Math.abs(by - ty) + 2 * m)), base * CAM_OUT, tz);
    // the middle of the two cars, moved toward the leader as far as needed to keep it on screen
    const hw = Math.max(0, W / tz / 2 - m), hh = Math.max(0, H / tz / 2 - m);
    tx = clamp((tx + bx) / 2, tx - hw, tx + hw); ty = clamp((ty + by) / 2, ty - hh, ty + hh);
  }
  if (Cam.snap) { Cam.x = tx; Cam.y = ty; Cam.z = tz; Cam.snap = false; }
  else { const k = 1 - Math.exp(-dt * 5); Cam.x += (tx - Cam.x) * k; Cam.y += (ty - Cam.y) * k; if (focus2) Cam.z += (tz - Cam.z) * (1 - Math.exp(-dt * 3)); else Cam.z = tz; }
  const z = Cam.z * DPR; if (!focus2) { Cam.x = Math.round(Cam.x * z) / z; Cam.y = Math.round(Cam.y * z) / z; }   // whole pixels
  ctx.setTransform(z, 0, 0, z, cv.width / 2 - Cam.x * z, cv.height / 2 - Cam.y * z);
  Tiles.draw(T, A);
  const vw = W / Cam.z / 2 + 8, vh = H / Cam.z / 2 + 8;
  for (let k = 0; k < cars.length; k++) { const p = POSES[k]; if (Math.abs(p.x - Cam.x) < vw + 30 && Math.abs(p.y - Cam.y) < vh + 30) Fx.car(T, cars[k], p.x, p.y, p.a, dt); }
  Fx.draw(dt);
  for (let k = 0; k < cars.length; k++) {
    const c = cars[k], p = POSES[k]; if (c === focus || c === focus2 || Math.abs(p.x - Cam.x) > vw || Math.abs(p.y - Cam.y) > vh) continue;
    drawCar(c, p);
  }
  if (focus2) drawCar(focus2, POSES[cars.indexOf(focus2)]);
  drawCar(focus, pf); drawTall(T, A);
}
// ---------- ground tiles: TILE metres square, kept for as long as they are near the screen
const TILE = 36, NODASH = [], Tiles = {
  T: null, k: 0, map: new Map(), pool: [], grit: null,
  // resolution: that of the view with one person. Past 21 pixels a metre (a 4K screen) the tiles are made coarser and scaled
  ppm() { const k = camOne() * DPR; return k > 21 ? 14 : k; },
  drop() { for (const t of this.map.values()) this.pool.push(t.c); this.map.clear(); },
  draw(T, A) {
    const k = this.ppm(); if (this.T !== T || this.k !== k) { this.drop(); if (this.k !== k) this.pool.length = 0; this.T = T; this.k = k; }
    const hw = W / Cam.z / 2, hh = H / Cam.z / 2, x0 = Math.floor((Cam.x - hw) / TILE), x1 = Math.floor((Cam.x + hw) / TILE), y0 = Math.floor((Cam.y - hh) / TILE), y1 = Math.floor((Cam.y + hh) / TILE), e = 1 / k, one = Math.abs(Cam.z * DPR - k) < 1e-6, n = Math.round(TILE * k), ox = cv.width / 2 - Cam.x * k, oy = cv.height / 2 - Cam.y * k; let made = 0; if (one) ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = this.map.get(x * 4096 + y) || (made++, this.make(T, A, x, y)); if (one) ctx.drawImage(t.c, Math.round(ox + x * n) - 1, Math.round(oy + y * n) - 1); else ctx.drawImage(t.c, x * TILE - e, y * TILE - e, TILE + 2 * e, TILE + 2 * e); }
    if (one) { const z = Cam.z * DPR; ctx.setTransform(z, 0, 0, z, ox, oy); }
    // one tile a frame of the ring outside the screen, so nothing is made at the moment it is needed. Far tiles are reused
    if (!made) for (let y = y0 - 1; y <= y1 + 1 && !made; y++) for (let x = x0 - 1; x <= x1 + 1 && !made; x++) if ((x < x0 || x > x1 || y < y0 || y > y1) && !this.map.has(x * 4096 + y)) { made++; this.make(T, A, x, y); }
    if (made) for (const [q, t] of this.map) if (t.x < x0 - 2 || t.x > x1 + 2 || t.y < y0 - 2 || t.y > y1 + 2) { this.map.delete(q); this.pool.push(t.c); }
  },
  make(T, A, x, y) {
    const k = this.k, n = Math.round(TILE * k) + 2, c = this.pool.pop() || document.createElement('canvas'); if (c.width !== n) c.width = c.height = n;
    const g = c.getContext('2d', { alpha: false }), X = x * TILE, Y = y * TILE, t = { c, g, x, y }; this.map.set(x * 4096 + y, t);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = Art.shade(T.def.theme.out, -0.1); g.fillRect(0, 0, n, n); g.setTransform(k, 0, 0, k, 1 - X * k, 1 - Y * k); g.drawImage(A.cv, A.ox, A.oy, A.w, A.h);
    if (!this.grit) { const q = document.createElement('canvas'), m = 256, h = q.getContext('2d'), r = Art.rng(4); q.width = q.height = m; for (let i = 0; i < 2600; i++) { h.fillStyle = r() < 0.5 ? `rgba(255,244,210,${0.05 + r() * 0.13})` : `rgba(28,12,60,${0.05 + r() * 0.13})`; h.fillRect(r() * m, r() * m, 1 + r() * 2, 1 + r() * 2.4); } this.grit = g.createPattern(q, 'repeat'); this.grit.setTransform(new DOMMatrix([1 / 13, 0, 0, 1 / 13, 0, 0])); }
    g.fillStyle = this.grit; g.fillRect(X - 1, Y - 1, TILE + 2, TILE + 2); trackLines(g, T, A, X + TILE / 2, Y + TILE / 2); g.lineCap = 'round'; g.strokeStyle = 'rgba(20,8,40,0.3)'; g.lineWidth = 0.36; return t;
  },
  // a skid mark, on the tiles it touches and on the map they are made from
  mark(A, x0, y0, x1, y1) {
    const go = g => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }, q = Math.floor(x0 / TILE) * 4096 + Math.floor(y0 / TILE), p = Math.floor(x1 / TILE) * 4096 + Math.floor(y1 / TILE), t = this.map.get(q), u = p !== q && this.map.get(p); go(A.g); if (t) go(t.g); if (u) go(u.g);
  },
};
// kerbs, lines, barriers and the start line around (cx, cy) on a tile
function trackLines(g, T, A, cx, cy) {
  const n = T.n, m = TILE / 2 + T.wallD + 6, th = T.def.theme, L = A.lines, R = []; let on = -1;   // R: the stretches of track in reach, as pairs of point numbers
  for (let i = 0; i <= n; i++) { const v = i < n && Math.abs(T.px[i] - cx) < m && Math.abs(T.py[i] - cy) < m; if (v && on < 0) on = i; if (!v && on >= 0) { R.push(Math.max(0, on - 1), i); on = -1; } }
  const line = (l, col, w, up, dash, shift) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash ? l.dash : NODASH); for (let r = 0; r < R.length; r += 2) { g.lineDashOffset = l.D[R[r]] + (shift ? l.dash[0] : 0); g.beginPath(); for (let i = R[r]; i <= R[r + 1]; i++) g.lineTo(l.X[i], l.Y[i] - up); g.stroke(); } g.setLineDash(NODASH); };
  g.lineJoin = 'round'; g.lineCap = 'butt';
  const p = A.start; if (Math.abs(p.x - cx) < m + 50 && Math.abs(p.y - cy) < m + 50) {   // grid boxes and the chequered line
    const sq = 1.4, cols = Math.floor(2 * T.half / sq); g.strokeStyle = 'rgba(255,250,235,.75)'; g.lineWidth = 0.17;
    for (let s = 0; s < NCARS; s++) { const q = T.at(T.L - 7 - (s >> 1) * 9 - (s & 1) * 4.5, s & 1 ? 3.2 : -3.2); g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.beginPath(); g.moveTo(0.6, -1.4); g.lineTo(2.4, -1.4); g.lineTo(2.4, 1.4); g.lineTo(0.6, 1.4); g.stroke(); g.restore(); }
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = '#fff8ec'; g.fillRect(-sq, -cols * sq / 2, sq * 2, cols * sq); g.fillStyle = '#231733'; for (let r = 0; r < 2; r++) for (let k = r; k < cols; k += 2) g.fillRect(-sq + r * sq, -cols * sq / 2 + k * sq, sq, sq); g.restore();
  }
  for (const k of ['k0', 'k1']) { const l = L[k]; line(l, 'rgba(26,8,60,.35)', T.kerb + 0.5, 0, 0); line(l, '#fff6e8', T.kerb, 0, 0); line(l, '#e23a48', T.kerb, 0, 1); }
  for (const k of ['e0', 'e1']) line(L[k], 'rgba(255,250,235,.85)', 0.24, 0, 0);
  // barriers: a dark foot, the side, then a top in blocks of two colours with a lit edge
  for (const k of ['w0', 'w1']) { const l = L[k]; line(l, Art.OUT, 1.35, 0, 0); line(l, Art.shade(th.wallA, -0.45), 1.1, 0.2, 0); line(l, Art.OUT, 1.2, 0.5, 0); line(l, th.wallA, 0.95, 0.55, 0); line(l, th.wallB, 0.95, 0.55, 1); line(l, 'rgba(255,255,255,.4)', 0.2, 0.75, 0); }
}
// a prop at the size it has on screen, in steps of 3 pixels, so that a frame copies it 1:1
const sized = new Map(); let sizedZ = 0;
function propAt(k, v, layer, px) {
  const n = Math.max(3, Math.round(px / 3) * 3), key = k + v + layer + '|' + n; let c = sized.get(key); if (c) return c;
  const p = prop(k, v, layer); c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, n, n); sized.set(key, c); return c;
}
function drawTall(T, A) {
  const hw = W / Cam.z / 2 + 4, hh = H / Cam.z / 2 + 4, z = Cam.z * DPR, ox = cv.width / 2, oy = cv.height / 2, one = Math.abs(z - Tiles.k) < 1e-6; if (one && sizedZ !== z) { sized.clear(); sizedZ = z; } if (one) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); }
  for (const it of A.items) {
    const dx = it.x - Cam.x, dy = it.y - Cam.y; if (Math.abs(dx) > hw || Math.abs(dy) > hh) continue;
    const k = it.h * LEAN, d = it.s * 2 * extent(it.k, 0), e = it.s * 2 * extent(it.k, 1), hut = it.k === 'hut' ? 5 : 1;
    if (one) { const a = it.c0 && it.cz === z ? it.c0 : (it.cz = z, it.c1 = propAt(it.k, it.v, 1, e * z), it.c0 = propAt(it.k, it.v, 0, d * z)), b = it.c1; for (let j = 0; j < hut; j++) { const q = 1 + (hut > 1 ? k * j / hut : k * 0.45); ctx.drawImage(a, Math.round(ox + dx * q * z - a.width / 2), Math.round(oy + dy * q * z - a.width / 2)); } ctx.drawImage(b, Math.round(ox + dx * (1 + k) * z - b.width / 2), Math.round(oy + dy * (1 + k) * z - b.width / 2)); continue; }
    for (let j = 0; j < hut; j++) { const q = hut > 1 ? k * j / hut : k * 0.45; ctx.drawImage(prop(it.k, it.v, 0), it.x + dx * q - d / 2, it.y + dy * q - d / 2, d, d); }
    ctx.drawImage(prop(it.k, it.v, 1), it.x + dx * k - e / 2, it.y + dy * k - e / 2, e, e);
  }
  if (one) ctx.restore();
  const s = A.stand; if (s && Math.abs(s.x - Cam.x) < hw + 25 && Math.abs(s.y - Cam.y) < hh + 25) for (let j = 0; j < 2; j++) { const k = (j ? 7 : 1.5) * LEAN; ctx.save(); ctx.translate(s.x + (s.x - Cam.x) * k, s.y + (s.y - Cam.y) * k); ctx.rotate(s.a); ctx.drawImage(s.cv[j], -23, -5.5, 46, 11); ctx.restore(); }
  const p = A.start; if (Math.abs(p.x - Cam.x) < hw + 14 && Math.abs(p.y - Cam.y) < hh + 14) { const c = gantry(T.half), h = c.height / OPX, k = 5.5 * LEAN, m = 1 + k; ctx.save(); ctx.translate(p.x + 6 * Math.cos(p.a) - 1.6, p.y + 6 * Math.sin(p.a) + 2); ctx.rotate(p.a); ctx.fillStyle = 'rgba(26,8,60,.3)'; ctx.fillRect(-1.2, -h / 2, 2.4, h); ctx.restore(); const x = p.x + 6 * Math.cos(p.a), y = p.y + 6 * Math.sin(p.a); ctx.save(); ctx.translate(x + (x - Cam.x) * k, y + (y - Cam.y) * k); ctx.rotate(p.a); ctx.scale(m, m); ctx.drawImage(c, -2, -h / 2, 4, h); ctx.restore(); }
}
function drawCar(c, p) {
  ctx.save(); ctx.translate(p.x - 0.42, p.y + 0.5); ctx.rotate(p.a); ctx.fillStyle = 'rgba(24,8,56,.42)'; ctx.beginPath(); ctx.roundRect(-2.3, -1.1, 4.6, 2.2, 0.5); ctx.fill(); ctx.restore();
  const a = p.a / TAU * DIRS, d = Math.round(a);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate((a - d) * TAU / DIRS); ctx.drawImage(carSprite(c.color, ((d % DIRS) + DIRS) % DIRS), -CBOX / 2, -CBOX / 2 - 0.2, CBOX, CBOX); ctx.restore();
  if (c.in.br > 0.1 && c.fwd > 1) { ctx.save(); ctx.translate(p.x, p.y - 0.3); ctx.rotate(p.a); ctx.fillStyle = 'rgba(255,60,60,.35)'; ctx.fillRect(-2.7, -0.9, 0.7, 0.7); ctx.fillRect(-2.7, 0.25, 0.7, 0.7); ctx.fillStyle = '#ff5048'; ctx.fillRect(-2.24, -0.74, 0.28, 0.34); ctx.fillRect(-2.24, 0.42, 0.28, 0.34); ctx.restore(); }
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function txt(s, x, y, size, col, align = 'left', italic = true) {
  ctx.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(8,12,24,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function fmtTime(t) { if (!(t >= 0) || t === Infinity) return '-:--.-'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60 < 10 ? '0' : '') + (t - m * 60).toFixed(1); }
function fmtLap(t) { if (!(t >= 0) || t === Infinity) return '-:--.--'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60 < 10 ? '0' : '') + (t - m * 60).toFixed(2); }
const ordinal = n => n + (['st', 'nd', 'rd'][n - 1] || 'th');
// a big word in the middle (countdown, lap and finish messages). age is seconds since it appeared
function banner(text, sub, age, col, alpha = 1) { Art.banner(ctx, W, H, text, sub, age, col, alpha, 0.36, 104); }
function prompt(text, y = H * 0.72) { Art.prompt(ctx, W, text, y); }
const kmh = c => Math.round(c.speed * (SETTINGS.units ? 2.237 : 3.6));
// the HUD for the people on this device (G.locals: one, or two sharing the screen)
function hud(G) {
  const R = G.race, L = G.locals, P = L[0], two = L.length > 1, T = R.T, u = clamp(Math.min(W, H) / 18, 15, 32);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // position and lap, one box per person. With two, each box has its car's colour on the left edge, the name and the speed
  const bw0 = u * (two ? 7.6 : 5.6), bh = u * 3.2;
  for (let j = 0; j < L.length; j++) {
    const c = L[j], x = 10, y = 10 + j * (bh + 8), lap = Math.min(R.laps, lapsDone(c, T) + 1);
    Art.plate(ctx, x, y, bw0, bh, two ? null : c.color, 7);
    txt(String(c.place), x + u * 0.7, y + u * 1.1, u * 2, '#ffd23f'); txt(ordinal(c.place).slice(String(c.place).length) + ' / ' + NCARS, x + u * 2.05 + (c.place > 9 ? u * 0.9 : 0), y + u * 1.3, u * 0.75, '#aeb2e6');
    txt(`LAP ${lap} / ${R.laps}`, x + u * 0.7, y + u * 2.5, u * 0.85, '#fff');
    if (two) {
      ctx.fillStyle = c.color; rr(x + 3, y + 10, 5, bh - 20, 2.5); ctx.fill();
      txt(c.name, x + bw0 - u * 0.5, y + u * 1.1, u * 0.62, c.color, 'right', false);
      txt(kmh(c) + (SETTINGS.units ? ' mph' : ' km/h'), x + bw0 - u * 0.5, y + u * 2.5, u * 0.62, '#fff', 'right', false);
    }
  }
  // time, and the best lap of the people here (or the record on this device)
  // on a narrow screen the time goes under the boxes, clear of the map
  const slim = W < 620, cx = slim ? 10 + u * 3.4 : W / 2, ty = slim ? 10 + L.length * (bh + 8) : 10; Art.plate(ctx, cx - u * 3.4, ty, u * 6.8, u * 2.5, null, 7);
  txt(fmtTime(Math.max(R.t, 0)), cx, ty + u * 0.95, u * 1.3, '#fff', 'center');
  let pb = Infinity; for (const c of L) if (c.best < pb) pb = c.best;
  const best = G.bestLap(T.id);
  txt(pb < Infinity ? 'BEST ' + fmtLap(pb) : best ? 'RECORD ' + fmtLap(best) : 'NO LAP YET', cx, ty + u * 1.95, u * 0.62, '#aeb2e6', 'center', false);
  // minimap. Cars driven from this device are white dots ringed in their colour
  const mi = T.mini, ms = clamp(W * 0.17, 100, 170) / 160, mw = mi.cv.width * ms, mh = mi.cv.height * ms, mx = W - mw - 64, my = 10;
  Art.plate(ctx, mx - 4, my - 4, mw + 8, mh + 8, null, 7); ctx.drawImage(mi.cv, mx, my, mw, mh);
  for (const c of R.cars) {
    const x = mx + (mi.pad + (c.x - T.minX) * mi.sc) * ms, y = my + (mi.pad + (c.y - T.minY) * mi.sc) * ms, me = c.local;
    ctx.fillStyle = me ? '#fff' : c.color; ctx.beginPath(); ctx.arc(x, y, me ? 5 : 3.4, 0, TAU); ctx.fill();
    if (me) { ctx.lineWidth = 2; ctx.strokeStyle = c.color; ctx.stroke(); }
  }
  // speed, for one person (two have it in their boxes)
  if (!two) {
    const bw = u * 7, by = H - (isTouch ? (W < 620 ? 222 : u * 1.6) : u * 2.4);   // above the buttons on an upright phone
    txt(String(kmh(P)), W / 2 - u * 0.2, by - u * 0.3, u * 2.1, '#fff', 'right'); txt(SETTINGS.units ? 'mph' : 'km/h', W / 2 + u * 0.1, by - u * 0.15, u * 0.8, '#aeb2e6', 'left');
    ctx.fillStyle = 'rgba(22,24,58,.85)'; rr(W / 2 - bw / 2, by + u * 0.75, bw, 7, 3.5); ctx.fill();
    ctx.fillStyle = P.speed > 46 ? '#ff6a2b' : '#ffd23f'; rr(W / 2 - bw / 2, by + u * 0.75, Math.max(7, bw * clamp(P.speed / 55, 0, 1)), 7, 3.5); ctx.fill();
  } else for (const c of L) offArrow(c);
  // messages
  if (R.t < 0) { const n = Math.ceil(-R.t); banner(String(n), '', 1 - (-R.t - (n - 1)), '#ffd23f'); }
  else if (R.t < 0.9) banner('GO!', '', R.t, '#6ee37a', clamp((0.9 - R.t) * 4, 0, 1));
  else if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  for (let j = 0; j < L.length; j++) {
    const c = L[j], q = c.q, who = two ? c.name + ': ' : '', wrong = Math.cos(c.a) * q.tx + Math.sin(c.a) * q.ty < -0.3 && c.speed > 4 && !c.fin;
    if (wrong) { if ((R.t * 2) % 1 < 0.7) txt(who + 'WRONG WAY', W / 2, H * 0.2 + j * u * 1.6, u * (two ? 1.1 : 1.5), '#ff5a5a', 'center'); }
    else if (c.stuckT > 1.2 && !c.fin) prompt(who + resetHint(two ? j : -1) + ' to get back on the road', H * 0.72 + j * 40);
  }
  // online notices: a player who left, the host's pause, a stalled link
  const note = G.hold || (G.notice ? G.notice.text : '');
  if (note) prompt(note, 10 + u * 2.5 + 28);
}
// how to reset, for the device in use. j: -1 for the only person here, 0 or 1 for player 1 or 2 of two
function resetHint(j) {
  if (j < 0) return Input.last === 'touch' ? 'Tap the reset button' : Input.last === 'pad' ? 'Press Y' : 'Press ' + keyLab('reset');
  if (Input.last === 'pad' && Input.np > j) return 'Press Y on gamepad ' + (j + 1);
  return 'Press ' + keyLab(j ? 'reset2' : 'reset');
}
// an arrow at the edge of the screen pointing at a car outside it, in the car's colour, with its name
function offArrow(c) {
  const sx = W / 2 + (c.x - Cam.x) * Cam.z, sy = H / 2 + (c.y - Cam.y) * Cam.z, m = 34;
  if (sx > 0 && sx < W && sy > 0 && sy < H) return;
  const ex = clamp(sx, m, W - m), ey = clamp(sy, m, H - m), a = Math.atan2(sy - ey, sx - ex);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-5, 0); ctx.lineTo(-10, 12); ctx.closePath();
  ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,12,24,0.85)'; ctx.stroke(); ctx.fillStyle = c.color; ctx.fill();
  ctx.restore();
  txt(c.name, ex - Math.cos(a) * 34, ey - Math.sin(a) * 34, 13, c.color, 'center', false);
}
