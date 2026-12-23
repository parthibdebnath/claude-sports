// render.js: the pre-rendered platform and pit, car sprites, sparks, camera and HUD. Everything is drawn in code
// The floor and the pit are drawn once per screen size onto two offscreen canvases. A frame is two drawImage calls,
// a clip to the current rim, a ring of bulbs and four small car sprites

let cv, ctx, W = 0, H = 0, DPR = 1;
const FONT = 'Rubik, system-ui, sans-serif';
const FENCE = R0 + 4.4;      // radius of the padded wall around the ball pit
const DROP = 1.5;            // how much of the platform's side shows below it, in metres on screen
const VIEW_MIN = 11;         // the camera never shows less than this radius
const ART_MAX_PX = 2.2e6;    // pixel budget of the floor art (about 9 MB)
const BULBS = ['#ffd23f', '#ff6a8a', '#7fe3ff'], BG = '#171030';
// z: CSS pixels per metre. ox, oy: the CSS pixel of the world origin, for the HUD labels. still: the picture behind a menu is drawn
const Cam = { z: 20, ox: 0, oy: 0, shake: 0, snap: true, still: false };
const Pic = { floor: null, pit: null, ppm: 0, hx: 0, hy: 0 };
// the pit and the floor composed at screen size, while the camera and the edge are still (the first 30 s of a round):
// one plain copy a frame instead of two scaled images and a round clip. key says what it was drawn for
const Bg = { c: null, key: '' };

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize);
  // the art has text in it, so it is drawn again once the web font is ready
  if (document.fonts) document.fonts.ready.then(() => { makeArt(true); });
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false; Cam.snap = true; makeArt(); }

// ---------- platform and fairground art (kit: shared/art.js). Redrawn only when the needed resolution or the screen's shape changes
// again: the floor only, once the font for its lettering is there
function makeArt(again) {
  const ppm = Math.min(Math.sqrt(ART_MAX_PX) / (2 * R0), Math.max(8, Math.min(W, H) * DPR / (2 * VIEW_MIN))), z = Math.min(W, H * 0.94) / (2 * (R0 + 3.5)), hx = W / 2 / z + 1.5, hy = H * 0.53 / z + 1.5;
  if (!again && Pic.floor && Math.abs(ppm / Pic.ppm - 1) < 0.15 && Math.abs(hx - Pic.hx) < 0.5 && Math.abs(hy - Pic.hy) < 0.5) return;
  if (Pic.floor) { Pic.floor.width = Pic.floor.height = 0; if (!again) Pic.pit.width = Pic.pit.height = 0; }
  Pic.ppm = ppm; Pic.hx = hx; Pic.hy = hy;
  const r = rng(7), n1 = Art.noise(3), n2 = Art.noise(8), S = Art.shade, disc = (g, x, y, q, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); };
  // ---- the floor: a disc of radius R0 with the world origin in the middle. Bolted steel plates, painted and worn
  const f = document.createElement('canvas'); f.width = f.height = Math.ceil(2 * R0 * ppm);
  let g = f.getContext('2d'); g.setTransform(ppm, 0, 0, ppm, f.width / 2, f.height / 2); g.save(); g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.clip();
  for (let y = -16; y < 16; y += 2) for (let x = -16; x < 16; x += 2) {
    g.fillStyle = S(((x + y) / 2) & 1 ? '#5a55a8' : '#4c4796', (r() - 0.5) * 0.14); g.fillRect(x, y, 2, 2); g.fillStyle = 'rgba(190,190,255,.2)'; g.fillRect(x + 0.04, y + 0.04, 1.92, 0.05); g.fillRect(x + 1.91, y + 0.04, 0.05, 1.92); g.fillStyle = 'rgba(14,6,50,.4)'; g.fillRect(x, y + 1.94, 2, 0.07); g.fillRect(x, y, 0.06, 2);
    for (const [u, v] of [[0.22, 0.22], [1.78, 0.22], [0.22, 1.78], [1.78, 1.78]]) { disc(g, x + u - 0.02, y + v + 0.03, 0.07, 'rgba(14,6,50,.5)'); disc(g, x + u, y + v, 0.055, '#a5a2dc'); }
  }
  // paint: a ring of chevrons, a dashed ring, and the star
  g.save(); g.globalAlpha = 0.92; g.lineWidth = 0.5; g.strokeStyle = '#ffc93c'; g.beginPath(); g.arc(0, 0, 5.4, 0, TAU); g.stroke(); g.lineWidth = 0.12; g.strokeStyle = '#fff3d0'; g.beginPath(); g.arc(0, 0, 4.95, 0, TAU); g.stroke();
  for (let k = 0; k < 24; k++) { g.save(); g.rotate(k * TAU / 24); g.fillStyle = k & 1 ? '#ff5a7f' : '#fff3d0'; g.beginPath(); g.moveTo(10, -0.75); g.lineTo(10.8, 0); g.lineTo(10, 0.75); g.lineTo(9.5, 0.75); g.lineTo(10.3, 0); g.lineTo(9.5, -0.75); g.fill(); g.restore(); }
  const star = (q, dx, dy, c) => { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + k * TAU / 16, d = (k & 1 ? 1.95 : 4.1) * q; g.lineTo(Math.cos(a) * d + dx, Math.sin(a) * d + dy); } g.fill(); };
  star(1.08, 0, 0, '#fff3d0'); star(1, 0, 0, '#e83c66'); star(0.72, 0, 0, '#ff6484'); g.rotate(-0.08); g.font = `italic 900 1.9px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#5a1238'; g.fillText('BUMP', -0.1, 0.24); g.fillStyle = '#ffd23f'; g.fillText('BUMP', 0, 0.12); g.restore();
  // wear: tyre arcs, scratches through the paint, dirt, then light from the upper right
  g.lineCap = 'round'; for (let k = 0; k < 90; k++) { const a = r() * TAU, d = Math.sqrt(r()) * (R0 - 1.5), q = 0.8 + r() * 2.4, b = r() * TAU, l = 0.5 + r() * 1.3; for (const o of [0, 0.36]) { g.strokeStyle = `rgba(20,8,46,${0.1 + r() * 0.12})`; g.lineWidth = 0.17; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, q + o, b, b + l); g.stroke(); } }
  for (let k = 0; k < 150; k++) { const x = (r() - 0.5) * 30, y = (r() - 0.5) * 30, a = r() * TAU, l = 0.2 + r() * 0.7; g.strokeStyle = r() < 0.6 ? 'rgba(210,206,255,.24)' : 'rgba(20,8,46,.3)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  Art.grain(g, -R0, -R0, 2 * R0, 2 * R0, 0.08, (x, y) => (n1(x / 5, y / 5) - 0.5) * 0.6 + (n2(x * 5, y * 5) - 0.5) * 0.4, '#ffe6c8', '#14063c', 0.24);
  Art.glow(g, 5, -6, 17, '#ffe2a8', 0.42); g.fillStyle = Art.grad(g, -12, 12, 11, -11, 'rgba(24,6,70,.5)', 'rgba(24,6,70,.1)', 'rgba(255,240,200,.05)'); g.fillRect(-R0, -R0, 2 * R0, 2 * R0); g.restore();
  // the kerb: hazard stripes with a lit lip
  for (let k = 0; k < 64; k++) { const a0 = k * TAU / 64; g.strokeStyle = k & 1 ? '#2a1c3c' : '#ffc93c'; g.lineWidth = 0.75; g.beginPath(); g.arc(0, 0, R0 - 0.6, a0, a0 + TAU / 64 + 0.002); g.stroke(); }
  for (const [d, c, w] of [[1.0, 'rgba(20,6,50,.5)', 0.14], [0.2, '#efe6ff', 0.24], [0.04, '#8f80c8', 0.1]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, R0 - d, 0, TAU); g.stroke(); }
  if (again) { Pic.floor = f; Cam.still = false; Bg.key = ''; return; }
  // ---- everything round it: grass and paths, stalls, the padded wall and the ball pit
  const pp = Math.min(ppm * 0.8, Math.sqrt(2.4e6 / (4 * hx * hy))), p = document.createElement('canvas'); p.width = Math.ceil(2 * hx * pp); p.height = Math.ceil(2 * hy * pp);
  g = p.getContext('2d'); g.setTransform(pp, 0, 0, pp, p.width / 2, p.height / 2);
  g.fillStyle = Art.grad(g, -hx, hy, hx, -hy, '#28406a', '#3d6a68', '#6f9a62'); g.fillRect(-hx, -hy, 2 * hx, 2 * hy); Art.grain(g, -hx, -hy, 2 * hx, 2 * hy, 0.14, (x, y) => (n1(x / 5, y / 5) - 0.5) * 0.7 + (n2(x * 4, y * 3) - 0.5) * 0.5, '#ffe9a0', '#160a44', 0.24);
  // a paved ring where the crowd stands
  g.lineWidth = 5.4; g.strokeStyle = 'rgba(20,6,50,.3)'; g.beginPath(); g.arc(-0.2, 0.3, FENCE + 3.4, 0, TAU); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#b49a9c'; g.beginPath(); g.arc(0, 0, FENCE + 3.4, 0, TAU); g.stroke();
  for (let k = 0; k < 96; k++) for (let j = 0; j < 3; j++) { const a = (k + (j & 1) / 2) * TAU / 96, d = FENCE + 1.2 + j * 1.6; g.strokeStyle = S('#c4a8a4', (r() - 0.6) * 0.4); g.lineWidth = 1.45; g.beginPath(); g.arc(0, 0, d + 0.7, a, a + TAU / 96 * 0.93); g.stroke(); }
  // stalls with striped roofs and trees, set back from the ring
  const stall = (x, y, q, c) => { g.save(); g.translate(x, y); disc(g, -q * 0.35, q * 0.4, q * 1.02, 'rgba(20,6,50,.42)'); for (let k = 0; k < 16; k++) { const a = k * TAU / 16, m = Math.cos(a + 0.2 + Math.PI / 4); g.fillStyle = S(k & 1 ? '#fff3dc' : c, m > 0 ? m * 0.3 : m * 0.42); g.beginPath(); g.moveTo(0, -q * 0.25); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a + TAU / 16) * q, Math.sin(a + TAU / 16) * q); g.fill(); } for (let k = 0; k < 16; k++) { const a = (k + 0.5) * TAU / 16; disc(g, Math.cos(a) * q, Math.sin(a) * q, q * 0.13, k & 1 ? '#fff3dc' : c); } disc(g, 0, -q * 0.3, q * 0.13, '#ffd23f'); disc(g, q * 0.03, -q * 0.34, q * 0.05, '#fff'); g.restore(); };
  const spots = []; for (let i = 0; i < 300 && spots.length < 34; i++) { const x = (r() - 0.5) * 2 * (hx + 1), y = (r() - 0.5) * 2 * (hy + 1), st = r() < 0.36, q = st ? 2.6 + r() * 0.9 : 1.4 + r() * 0.8; if (Math.hypot(x, y) < FENCE + 6.4 + q || spots.some(t => Math.hypot(t[0] - x, t[1] - y) < t[2] + q + 0.3)) continue; spots.push([x, y, q, st]); }
  spots.sort((a, b) => a[1] - b[1]).forEach(([x, y, q, st], i) => st ? stall(x, y, q, ['#ff5a7f', '#2ea8e0', '#ffa63c', '#7a5be0'][i % 4]) : Art.treeTop(g, x, y, q, i % 3 ? '#4f9a58' : '#d9708f', r));
  // the wall: fat inflated segments, then the pit inside it
  g.lineWidth = 2.1; g.strokeStyle = 'rgba(20,6,50,.4)'; g.beginPath(); g.arc(-0.5, 0.6, FENCE, 0, TAU); g.stroke();
  // people round the edge, seen from above
  for (let k = 0; k < 118; k++) { const a = r() * TAU, d = FENCE + 2 + Math.pow(r(), 1.6) * 3, x = Math.cos(a) * d, y = Math.sin(a) * d, c = Art.SHIRT[r() * 10 | 0]; disc(g, x - 0.22, y + 0.3, 0.44, 'rgba(20,6,50,.36)'); g.fillStyle = S(c, -0.3); g.beginPath(); g.ellipse(x, y, 0.5, 0.3, a + Math.PI / 2, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x + 0.05, y - 0.05, 0.42, 0.24, a + Math.PI / 2, 0, TAU); g.fill(); disc(g, x, y - 0.16, 0.25, Art.HAIR[r() * 5 | 0]); disc(g, x + 0.07, y - 0.24, 0.11, 'rgba(255,240,210,.3)'); }
  g.save(); g.beginPath(); g.arc(0, 0, FENCE, 0, TAU); g.clip(); g.fillStyle = '#2a1450'; g.fillRect(-FENCE, -FENCE, 2 * FENCE, 2 * FENCE);
  const cols = ['#ff5a7f', '#2ea8e0', '#ffc93c', '#5fce7a', '#a06be8', '#ff9340'], balls = cols.map(c => { const b = document.createElement('canvas'); b.width = b.height = Math.ceil(0.8 * pp); const q = b.getContext('2d'); q.setTransform(b.width / 0.8, 0, 0, b.width / 0.8, b.width / 2, b.width / 2); disc(q, 0, 0, 0.36, S(c, -0.62)); disc(q, 0.03, -0.04, 0.31, S(c, -0.28)); disc(q, 0.1, -0.12, 0.1, S(c, 0.45)); return b; }); for (let k = 0; k < 3600; k++) { const a = r() * TAU, d = Math.sqrt(lerp((R0 - 3) ** 2, FENCE * FENCE, r())), x = Math.cos(a) * d, y = Math.sin(a) * d, c = balls[r() * 6 | 0]; g.drawImage(c, x - 0.4, y - 0.4, 0.8, 0.8); }
  // the pit is in shade: the platform's shadow falls down and left, the wall's from the upper right
  g.fillStyle = 'rgba(24,8,66,.34)'; g.fillRect(-FENCE, -FENCE, 2 * FENCE, 2 * FENCE); for (let i = 0; i < 4; i++) { disc(g, -1.5 + i * 0.12, 2.9 - i * 0.2, R0 + 0.6 - i * 0.25, 'rgba(18,4,54,.24)'); g.fillStyle = 'rgba(18,4,54,.2)'; g.beginPath(); g.rect(-40, -40, 80, 80); g.arc(-0.35 * i, 0.4 * i, FENCE - 0.4, 0, TAU); g.fill('evenodd'); } g.restore();
  for (let k = 0; k < 40; k++) { const a = k * TAU / 40, b = a + TAU / 40, m = Math.cos(a + TAU / 80 + Math.PI / 4), c = ['#ff5a7f', '#fff3dc', '#2ea8e0', '#fff3dc'][k & 3]; for (const [w, q, e] of [[1.9, -0.45, 0], [1.5, -0.05 + m * 0.12, 0.1], [0.5, 0.4 + m * 0.15, 0.32]]) { g.strokeStyle = S(c, q); g.lineWidth = w; g.beginPath(); g.arc(e, -e - 0.05, FENCE, a + 0.012, b - 0.012); g.stroke(); } }
  // string lights on posts
  for (let k = 0; k < 20; k++) { const a = k * TAU / 20, q = FENCE + 1.3, x = Math.cos(a) * q, y = Math.sin(a) * q; for (let m = 1; m < 6; m++) { const b = a + m * TAU / 120, d = q + Math.sin(m / 6 * Math.PI) * 0.5, u = Math.cos(b) * d, v = Math.sin(b) * d; Art.glow(g, u, v, 0.85, BULBS[(k + m) % 3], 0.6); disc(g, u, v, 0.17, '#fffbe8'); } disc(g, x - 0.12, y + 0.16, 0.36, 'rgba(20,6,50,.5)'); disc(g, x, y, 0.33, '#6a4a7a'); disc(g, x + 0.06, y - 0.08, 0.17, '#ffe0b0'); }
  g.setTransform(1, 0, 0, 1, 0, 0); Art.vignette(g, p.width, p.height, 0.62, 0.5);
  Pic.floor = f; Pic.pit = p; Cam.still = false; Bg.key = '';
}
// the thickness of the platform: a drum with a lit band, in the current world transform
const DRUM = [[1, '#1c0f38'], [0.8, '#3a2468'], [0.62, '#ff9a4a'], [0.5, '#4a2e80'], [0.12, '#7a5cc0']];
function drawDrum(g, R) { for (const [k, c] of DRUM) { g.fillStyle = c; g.beginPath(); g.arc(0, DROP * k, R, 0, TAU); g.fill(); } }
const drawPit = g => g.drawImage(Pic.pit, -Pic.hx, -Pic.hy, 2 * Pic.hx, 2 * Pic.hy);
// the pit and the full floor (the floor art is already a disc of radius R0, so it needs no clip), in the current world transform
function drawGround(g) { drawPit(g); drawDrum(g, R0); g.drawImage(Pic.floor, -R0, -R0, 2 * R0, 2 * R0); }

// ---------- cars: solid shapes built from stacked slices, seen from a little in front of overhead, lit from the upper right.
// Baked the first time each is needed, for DIRS headings. The last few degrees are turned at draw time, so the motion stays smooth
const SPR = 26, DIRS = 48, BOX = 4.6, UP = 0.62, sprites = new Map();   // UP: how far a metre of height moves up the screen
function carSprite(c, d) {
  const key = c.i * DIRS + d; let s = sprites.get(key); if (s) return s;
  s = document.createElement('canvas'); s.width = s.height = Math.ceil(BOX * SPR); sprites.set(key, s);
  const g = s.getContext('2d'), a = d * TAU / DIRS, ca = Math.cos(a), sa = Math.sin(a), S = Art.shade, L = CAR.len / 2, Wd = CAR.wid / 2, col = c.color, o = s.width / 2;
  const at = z => g.setTransform(SPR, 0, 0, SPR, o, o + (0.4 - z * UP) * SPR), turn = z => { at(z); g.rotate(a); };
  const round = (x0, y0, x1, y1, q) => { g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, q); }, ball = (x, y, z, q, c1, c2, c3) => { at(z); const X = x * ca - y * sa, Y = x * sa + y * ca; g.beginPath(); g.arc(X, Y, q + 0.05, 0, TAU); g.fillStyle = Art.OUT; g.fill(); const h = g.createRadialGradient(X + q * 0.4, Y - q * 0.45, q * 0.05, X, Y, q * 1.05); h.addColorStop(0, c1); h.addColorStop(0.45, c2); h.addColorStop(1, c3); g.fillStyle = h; g.beginPath(); g.arc(X, Y, q, 0, TAU); g.fill(); };
  // one block: an outline, sides, then a top lit across the screen whatever way the car points
  const block = (x0, y0, x1, y1, q, z0, z1, side, c1, c2, out) => {
    if (out) { turn(z0); round(x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06, q); g.fillStyle = Art.OUT; g.fill(); turn(z1); round(x0 - 0.05, y0 - 0.05, x1 + 0.05, y1 + 0.05, q); g.fill(); }
    for (let z = z0; z < z1; z += 0.055) { turn(z); round(x0, y0, x1, y1, q); g.fillStyle = side; g.fill(); }
    turn(z1); round(x0, y0, x1, y1, q); at(z1); g.fillStyle = Art.grad(g, -1.3, 1.1, 1.3, -1.1, c1, c2); g.fill();
  };
  block(-L, -Wd, L, Wd, 0.72, 0.12, 0.46, '#1b1426', '#3a3048', '#8a7f9c', 1);   // the rubber bumper
  block(-L + 0.17, -Wd + 0.17, L - 0.17, Wd - 0.17, 0.56, 0.46, 0.9, S(col, -0.5), S(col, -0.22), S(col, 0.28), 1);   // the body
  turn(0.91); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.07; round(-L + 0.3, -Wd + 0.3, L - 0.3, Wd - 0.3, 0.46); g.stroke(); g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(0.74, 0, 0.36, 0.4, 0, 0, TAU); g.fill();
  g.save(); g.translate(0.74, 0); g.rotate(-a); g.fillStyle = Art.OUT; g.font = `italic 900 0.62px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(c.i + 1), 0, 0.04); g.restore();
  for (const y of [-0.5, 0.5]) { ball(1.02, y, 0.8, 0.13, '#ffffff', '#ffe9a0', '#d9973c'); }   // headlamps
  turn(0.92); round(-0.86, -0.5, 0.3, 0.5, 0.28); g.fillStyle = '#26163a'; g.fill();
  const back = () => block(-1.0, -0.5, -0.78, 0.5, 0.1, 0.9, 1.35, S(col, -0.55), S(col, -0.35), S(col, 0.1), 1), pole = () => { at(0); const X = -1.02 * ca, Y = -1.02 * sa; g.lineCap = 'round'; for (const [q, w] of [[Art.OUT, 0.18], ['#d9d2e8', 0.09]]) { g.strokeStyle = q; g.lineWidth = w; g.beginPath(); g.moveTo(X, Y - 0.9 * UP); g.lineTo(X, Y - 2.5 * UP); g.stroke(); } ball(-1.02, 0, 2.55, 0.13, '#ffffff', '#ffd23f', '#d9822c'); };
  if (sa > -0.2) { pole(); back(); }   // the back of the car is further up the screen
  ball(-0.32, 0, 1.15, 0.36, S(col, 0.7), '#fff3dc', '#b9a0b8'); for (const y of [-0.3, 0.3]) { at(1.1); const p = (x, y) => [x * ca - y * sa, x * sa + y * ca], [x0, y0] = p(-0.3, y), [x1, y1] = p(0.16, y * 0.6); g.lineCap = 'round'; for (const [q, w] of [[Art.OUT, 0.26], [Art.SKIN[c.i], 0.16]]) { g.strokeStyle = q; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } }
  turn(1.12); g.strokeStyle = '#1b1426'; g.lineWidth = 0.1; g.beginPath(); g.arc(0.2, 0, 0.26, 0, TAU); g.stroke();
  ball(-0.3, 0, 1.62, 0.4, '#ffffff', S(col, 0.15), S(col, -0.5)); turn(1.64); g.fillStyle = '#1b1426'; g.beginPath(); g.ellipse(-0.02, 0, 0.15, 0.31, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(150,220,255,.8)'; g.beginPath(); g.ellipse(0.03, -0.08, 0.05, 0.13, 0, 0, TAU); g.fill(); turn(1.8); g.strokeStyle = '#fff6e0'; g.lineWidth = 0.1; g.beginPath(); g.moveTo(-0.62, 0); g.lineTo(-0.18, 0); g.stroke();
  if (sa <= -0.2) { back(); pole(); }
  return s;
}
// sprites have text, so they are rebaked once the web font is ready
if (document.fonts) document.fonts.ready.then(() => sprites.clear());

// ---------- sparks and shock rings, from fixed pools so a frame allocates nothing
const SPLASH = ['#ff5a7f', '#2ea8e0', '#ffc93c', '#5fce7a', '#a06be8', '#ff9340'];
const Fx = {
  p: Array.from({ length: 120 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, s: 0.14, col: '#fff' })), i: 0,
  rings: Array.from({ length: 6 }, () => ({ life: 0, x: 0, y: 0, v: 0 })), ri: 0,
  emit(x, y, vx, vy, life, s, col) { const q = this.p[this.i]; this.i = (this.i + 1) % this.p.length; q.life = q.max = life; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.s = s; q.col = col; },
  hit(x, y, v) {
    const n = Math.min(22, 4 + Math.floor(v * 1.5));
    for (let k = 0; k < n; k++) { const a = Math.random() * TAU, s = (0.3 + Math.random()) * (2 + v * 0.5); this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.3, 0.14, k % 3 ? '#ffd23f' : '#fff6dc'); }
    if (v > 6) { const q = this.rings[this.ri]; this.ri = (this.ri + 1) % this.rings.length; q.life = 0.35; q.x = x; q.y = y; q.v = v; }
  },
  // a car lands in the ball pit
  splash(x, y) { for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, s = 2 + Math.random() * 5; this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s - 1.5, 0.5 + Math.random() * 0.4, 0.34, SPLASH[k % 6]); } },
  clear() { for (const q of this.p) q.life = 0; for (const q of this.rings) q.life = 0; },
  draw(dt) {
    for (const q of this.rings) {
      if (q.life <= 0) continue;
      q.life -= dt; const k = 1 - q.life / 0.35;
      ctx.globalAlpha = clamp(1 - k, 0, 1) * 0.7; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.34 * (1 - k) + 0.05; ctx.beginPath(); ctx.arc(q.x, q.y, 0.4 + k * q.v * 0.25, 0, TAU); ctx.stroke();
    }
    for (const q of this.p) {
      if (q.life <= 0) continue;
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx -= q.vx * 3 * dt; q.vy -= q.vy * 3 * dt;
      ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.s * (0.35 + 0.65 * q.life / q.max), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
};

// a falling car must go under the floor's edge, so the cached ground (floor included) is not used while one is visible
function anyFalling(cars) { for (const c of cars) if (!c.alive && c.fallT < FALL_T) return true; return false; }
// ---------- the arena view. alpha interpolates between the last two physics steps
function drawView(M, alpha, dt) {
  const R = M.R, vr = Math.max(R + 3.5, VIEW_MIN), tz = Math.min(W, H * 0.94) / (2 * vr);
  if (Cam.snap) { Cam.z = tz; Cam.snap = false; } else Cam.z += (tz - Cam.z) * (1 - Math.exp(-dt * 1.5));
  if (Math.abs(tz - Cam.z) < tz * 0.002) Cam.z = tz;   // settle exactly, so the cached ground can be used
  let sx = 0, sy = 0;
  if (Cam.shake > 0) { sx = (Math.random() * 2 - 1) * Cam.shake * 0.45; sy = (Math.random() * 2 - 1) * Cam.shake * 0.45; Cam.shake = Math.max(0, Cam.shake - dt * 2.5); }
  // the platform sits a little below the middle, leaving room for the scoreboard
  Cam.ox = W / 2 + sx * Cam.z; Cam.oy = H * 0.53 + sy * Cam.z;
  const z = Cam.z * DPR, cars = M.cars, still = Cam.z === tz && R === R0 && !anyFalling(cars);
  if (still) {
    const key = cv.width + 'x' + cv.height + ':' + z + ':' + Pic.ppm;
    if (Bg.key !== key) {
      if (!Bg.c) Bg.c = document.createElement('canvas');
      Bg.c.width = cv.width; Bg.c.height = cv.height; const g = Bg.c.getContext('2d', { alpha: false });
      g.fillStyle = BG; g.fillRect(0, 0, cv.width, cv.height);
      g.setTransform(z, 0, 0, z, W / 2 * DPR, H * 0.53 * DPR); drawGround(g); Bg.key = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sx || sy) { ctx.fillStyle = BG; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(Bg.c, Math.round(sx * z), Math.round(sy * z));
  } else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = BG; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.setTransform(z, 0, 0, z, Cam.ox * DPR, Cam.oy * DPR);
  if (!still) drawPit(ctx);
  for (const c of cars) {
    c.px = lerp(c.ox, c.x, alpha); c.py = lerp(c.oy, c.y, alpha); c.pa = c.oa + wrapPI(c.a - c.oa) * alpha;
  }
  // falling cars go under the platform's edge
  for (const c of cars) if (!c.alive) { drawCar(c); if (c.fallT < FALL_T * 0.6) c.wet = false; else if (!c.wet) { c.wet = true; Fx.splash(c.px, c.py); } }
  if (R > 0.05) {
    // a falling car is drawn between the pit and the floor, so the floor is drawn here unless the cached ground holds it
    if (!still) { drawDrum(ctx, R); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip(); ctx.drawImage(Pic.floor, -R0, -R0, 2 * R0, 2 * R0); ctx.restore(); }
    drawRim(M);
  }
  // boost trails
  if (dt > 0) for (const c of cars) if (c.alive && c.boostT > 0) {
    const hx = Math.cos(c.pa), hy = Math.sin(c.pa);
    Fx.emit(c.px - hx * 1.3, c.py - hy * 1.3, -hx * 3 + (Math.random() - 0.5) * 2, -hy * 3 + (Math.random() - 0.5) * 2, 0.3, 0.2, Math.random() < 0.5 ? '#7fe8ff' : '#ffffff');
  }
  // the boost ring under each human car: a full ring when ready, an arc filling up while it recharges
  for (const c of cars) {
    if (!c.human || !c.alive) continue;
    const k = c.cd > 0 ? 1 - c.cd / CAR.boostCD : 1;
    ctx.lineWidth = 0.2; ctx.strokeStyle = k >= 1 ? c.color : 'rgba(255,255,255,0.45)';
    ctx.globalAlpha = k >= 1 ? 1 : 0.7; ctx.beginPath(); ctx.arc(c.px, c.py, 1.8, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.globalAlpha = 1;
  }
  // cars from the back of the arena to the front, then sparks over them
  for (const c of cars) if (c.alive) drawShadow(c);
  let last = -1e9; for (let n = 0; n < cars.length; n++) { let b = null; for (const c of cars) { const y = c.py + c.i * 1e-4; if (y > last && (!b || y < b.py + b.i * 1e-4)) b = c; } if (!b) break; last = b.py + b.i * 1e-4; if (b.alive) drawCar(b); }
  Fx.draw(dt);
}
// the rim: a ring of chasing bulbs. Once the edge moves in, a red line pulses with it
function drawRim(M) {
  const R = M.R, n = Math.max(12, Math.round(TAU * R / 1.4)), chase = Math.floor(Math.max(M.t, 0) * 6), s = 0.34;
  if (M.shrinking) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(M.t * 10); ctx.strokeStyle = '#ff3030'; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.arc(0, 0, R - 0.1, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  if (R < R0) { ctx.strokeStyle = '#2a1c3c'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, R - 0.3, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#efe6ff'; ctx.lineWidth = 0.14; ctx.beginPath(); ctx.arc(0, 0, R - 0.07, 0, TAU); ctx.stroke(); }
  for (let p = 0; p < 2; p++) for (let k = 0; k < 3; k++) {   // a soft halo, then the bright bulb
    ctx.fillStyle = p ? (k ? BULBS[k] : '#fffbe0') : BULBS[k]; ctx.globalAlpha = p ? 1 : 0.35; const q = p ? s * 0.5 : s * 1.05; ctx.beginPath();
    for (let i = 0; i < n; i++) { if ((i + chase) % 3 !== k) continue; const a = i * TAU / n, x = Math.cos(a) * (R - 0.28), y = Math.sin(a) * (R - 0.28); ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU); }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawShadow(c) { ctx.fillStyle = 'rgba(22,6,58,.46)'; ctx.beginPath(); ctx.ellipse(c.px - 0.34, c.py + 0.42, CAR.len * 0.55, CAR.wid * 0.58, c.pa, 0, TAU); ctx.fill(); }
function drawCar(c) {
  let sc = 1, turn = 0;
  if (!c.alive) { const k = c.fallT / FALL_T; if (k >= 1) return; sc = 1 - 0.55 * k; turn = k * 1.6; ctx.globalAlpha = Math.min(1, (1 - k) * 3); }
  const a = (c.pa + turn) / TAU * DIRS, d = Math.round(a), w = BOX * sc;
  ctx.save(); ctx.translate(c.px, c.py); ctx.rotate((a - d) * TAU / DIRS); ctx.drawImage(carSprite(c, ((d % DIRS) + DIRS) % DIRS), -w / 2, -w / 2 - 0.4 * sc, w, w); ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------- HUD (CSS pixels)
function txt(s, x, y, size, col, align = 'left', italic = true) {
  ctx.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(12,6,28,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
// a big word in the middle (countdown and round messages). age is seconds since it appeared
function banner(text, sub, age, col, alpha = 1) { Art.banner(ctx, W, H, text, sub, age, col, alpha, 0.4, 100); }
function prompt(text) { Art.prompt(ctx, W, text, H * 0.74); }
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
// strings that change rarely are rebuilt only when their number changes
const HC = { round: -1, rs: '', sec: -1, ss: '' };
function hud(G) {
  const M = G.m, u = clamp(Math.min(W, H) / 20, 13, 24);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // P1 and P2 tags over the human cars
  for (const c of M.cars) {
    if (!c.human || !c.alive) continue;
    txt(M.humans > 1 ? (c.human === 1 ? 'P1' : 'P2') : 'YOU', Cam.ox + c.px * Cam.z, Cam.oy + (c.py - 2.2) * Cam.z, u * 0.7, c.color, 'center');
  }
  // scoreboard: one row per car with its round wins as pips
  const bw = u * 8.6, rh = u * 1.3;
  Art.plate(ctx, 10, 10, bw, rh * NCARS + u * 0.5, null, 7);
  for (let i = 0; i < NCARS; i++) {
    const c = M.cars[i], y = 10 + u * 0.25 + rh * (i + 0.5);
    ctx.globalAlpha = c.alive || M.phase === 'count' ? 1 : 0.4;
    ctx.fillStyle = c.color; ctx.fillRect(10, y - rh * 0.4, u * 0.36, rh * 0.8);
    txt(c.name, 10 + u * 0.85, y, u * 0.72, '#fff', 'left', false);
    for (let k = 0; k < M.need; k++) {
      ctx.fillStyle = k < c.wins ? '#ffd23f' : 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(10 + bw - u * 0.65 - (M.need - 1 - k) * u * 0.78, y, u * 0.26, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // round and the time before the edge moves
  if (HC.round !== M.round) { HC.round = M.round; HC.rs = 'ROUND ' + M.round; }
  const cx = W / 2, top = W < 640 ? 10 + rh * NCARS + u * 1.1 : 10;
  Art.plate(ctx, cx - u * 4.4, top, u * 8.8, u * 2.4, null, 7);
  txt(HC.rs, cx, top + u * 0.85, u * 0.95, '#fff', 'center');
  if (M.phase === 'play' && !M.shrinking) {
    const sec = Math.ceil(SHRINK_T - M.t);
    if (sec !== HC.sec) { HC.sec = sec; HC.ss = 'Edge moves in ' + sec; }
    txt(HC.ss, cx, top + u * 1.75, u * 0.62, sec <= 5 ? '#ffb03a' : '#c5b9ef', 'center', false);
  } else if (M.shrinking) {
    if ((M.t * 2) % 1 < 0.7) txt('EDGE MOVING IN', cx, top + u * 1.75, u * 0.62, '#ff5a5a', 'center', false);
  }
  // who knocked whom off, newest at the top, fading after a few seconds
  let fy = top + u * 3.2;
  for (let i = G.feed.length - 1; i >= 0; i--) {
    const e = G.feed[i]; if (e.age > 5) continue;
    ctx.globalAlpha = clamp((5 - e.age) * 2, 0, 1); txt(e.text, cx, fy, u * 0.66, e.col, 'center', false); fy += u * 1.05;
  }
  ctx.globalAlpha = 1;
  // messages
  if (M.phase === 'count') { const n = Math.ceil(-M.t); banner(DIGITS[n], '', 1 - (-M.t - (n - 1)), '#ffd23f'); if (M.round === 1 && G.help) prompt(G.help); }
  else if (M.phase === 'play' && M.t < 0.8) banner('BUMP!', '', M.t, '#7cf25a', clamp((0.8 - M.t) * 4, 0, 1));
  else if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  // the touch stick under player 1's thumb
  const S = Input.stick;
  if (S.on) {
    const rad = stickR();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, rad, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(S.ox + clamp(S.x, -1, 1) * rad, S.oy + clamp(S.y, -1, 1) * rad, rad * 0.42, 0, TAU); ctx.fill();
  }
}
// the touch stick's radius in CSS pixels
const stickR = () => clamp(Math.min(W, H) * 0.13, 44, 84);
