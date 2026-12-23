// render.js: perspective camera, the alley, pins, ball, bowler and HUD. Everything is drawn in code

let cv, ctx, W = 0, H = 0, DPR = 1;
let PX = 0, PY = 0, PK = 0; // last projection: screen x, y and pixels per metre
const CAM_Z = 2.3; // camera height while aiming: high enough to see the pins over the bowler's head
// still: the scene key of the picture drawn behind a menu, null when none is drawn (frame in ui.js)
const Cam = { x: -5.4, y: 0, z: CAM_Z, pitch: 0.15, F: 1000, cp: 1, sp: 0, still: null };
const LANE_GAP = 1.72; // centre-to-centre distance of neighbouring lanes
const NEON = ['#ff4fd8', '#46e6ff', '#ffd23f', '#7dff7a', '#ff8a3d'];

// alpha false: every frame repaints the whole canvas, so the browser can skip blending it with the page
function initView(c) { cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = null; Rest.k = ''; }

// ---------- cached art (kit: shared/art.js). Every texture is baked once, the first time it is needed
const sprites = {};
function sprite(key, w, h, paint) {
  let c = sprites[key];
  if (!c) { c = sprites[key] = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); }
  return c;
}
// a lit ball with a marbled swirl
function ballSprite(col) {
  return sprites['ball' + col] || (sprites['ball' + col] = Art.ball(90, 1, col, (g, R) => {
    g.lineCap = 'round'; const r = Art.rng(5);
    for (let i = 0; i < 16; i++) { g.strokeStyle = Art.shade(col, i % 2 ? 0.45 : -0.4); g.globalAlpha = 0.4; g.lineWidth = R * (0.05 + r() * 0.13); const y = (r() * 2.2 - 1.1) * R; g.beginPath(); g.moveTo(-R, y); g.bezierCurveTo(-R * 0.3, y - R * r(), R * 0.3, y + R * r(), R, y + R * (r() - 0.5)); g.stroke(); }
    g.globalAlpha = 1;
  }, 3));
}
// a soft round light
const glowSprite = col => sprite('glow' + col, 96, 96, g => Art.glow(g, 48, 48, 48, col, 0.9));
// one lane seen from above: maple boards of slightly different tones, 26.3 m long. u runs across, v from the approach to the pit
const T_X0 = -6, T_X1 = 19.45;
function laneTex() {
  return sprite('lane', 240, 1024, (g, w, h) => {
    const r = Art.rng(3), n = Art.noise(6), n2 = Art.noise(8), X = x => h - (x - T_X0) / (T_X1 - T_X0) * h, bw = w / 39;
    for (let i = 0; i < 39; i++) for (let y = -r() * 160; y < h;) { const l = 90 + r() * 150; g.fillStyle = Art.shade('#dfa765', (r() - 0.45) * 0.34); g.fillRect(i * bw, y, bw + 0.5, l); g.fillStyle = 'rgba(90,40,30,.35)'; g.fillRect(i * bw, y, bw, 1); y += l; }
    // the approach is darker, the pin deck pale
    g.fillStyle = 'rgba(120,50,50,.26)'; g.fillRect(0, X(0), w, h); g.fillStyle = 'rgba(255,238,200,.34)'; g.fillRect(0, 0, w, X(L.deck));
    Art.grain(g, 0, 0, w, h, 1, (x, y) => (n(x / 3, y / 40) - 0.5) * 0.7 + (n2(x / 40, y / 90) - 0.5) * 0.5, '#fff0cd', '#4a1c3a', 0.3);
  });
}
// a lane at the sides with everything flat on it: gutters, the capping between the lanes, the foul line, arrows and dots. LANE_GAP wide, so
// lanes side by side leave no seam.
function sideTex() {
  return sprite('side', 392, 1024, (g, w, h) => {
    const X = y => (y / LANE_GAP + 0.5) * w, V = x => h - (x - T_X0) / (T_X1 - T_X0) * h, hw = L.hw, gw = L.gut, box = (x0, x1, y0, y1, c) => { g.fillStyle = c; g.fillRect(X(Math.min(y0, y1)), V(x1), Math.abs(X(y1) - X(y0)), V(x0) - V(x1)); };
    g.drawImage(laneTex(), X(-hw - 0.03), 0, X(hw + 0.03) - X(-hw - 0.03), h); const m = LANE_GAP / 2, D = T_X1;
    for (const s of [-1, 1]) {
      const e = s * hw, f = s * (hw + gw), q = u => e + (f - e) * u; box(0, D, e, f, '#2a1c3c'); box(0, D, q(0.12), q(0.6), s > 0 ? '#170d26' : '#3d2a52'); box(0, D, q(0.6), q(0.9), s > 0 ? '#4d3866' : '#1d1130'); box(0, D, e - s * 0.012, e + s * 0.012, 'rgba(255,226,170,.55)');
      box(T_X0, 0, e - s * 0.01, s * m, '#a8683c'); box(T_X0, 0, e, e + s * 0.02, 'rgba(70,24,40,.5)'); box(0, D, f, s * m, s > 0 ? '#6b3a34' : '#8c5140'); if (s < 0) box(0, D, f - 0.02, f, 'rgba(255,214,160,.6)');
    }
    box(-0.03, 0.03, -hw, hw, '#3a1030'); box(-0.012, 0.012, -hw, hw, '#ff5a72'); const at = b => -hw + (b - 0.5) * (2 * hw / 39);
    for (let a = 1; a <= 7; a++) { const y = at(a * 5), x = 4.42 + (4 - Math.abs(a - 4)) * 0.155; g.fillStyle = a === 4 ? '#c22a4a' : '#5c1f3c'; g.beginPath(); g.moveTo(X(y), V(x + 0.2)); g.lineTo(X(y - 0.019), V(x - 0.06)); g.lineTo(X(y), V(x)); g.lineTo(X(y + 0.019), V(x - 0.06)); g.fill(); }
    const spot = (x, y, r) => { g.beginPath(); g.ellipse(X(y), V(x), r * w / LANE_GAP, Math.max(0.7, r * h / (T_X1 - T_X0)), 0, 0, TAU); g.fill(); }; g.fillStyle = '#5c1f3c'; for (const b of [3, 5, 8, 11, 14, 25, 28, 31, 34, 36]) { spot(2.13, at(b), 0.012); spot(-4, at(b), 0.016); } g.fillStyle = 'rgba(90,40,40,.3)'; for (const q of SPOTS) spot(q[0], q[1], 0.03);
  });
}
// the wall over the pins: a sunset over the bay painted across all the lanes, with a lit sign for each lane and a row of bulbs
const WY = 6.05, WZ0 = 0.6, WZ1 = 3.5, WS = 140;
function wallTex() {
  return sprite('wall', Math.round(WY * 2 * WS), Math.round((WZ1 - WZ0) * WS), (g, w, h) => {
    const Z = z => (WZ1 - z) * WS, top = Z(1.62), bot = h, r = Art.rng(11), mh = bot - top;
    g.fillStyle = Art.grad(g, 0, 0, 0, top, '#140a2c', '#2a1450', '#4a2068'); g.fillRect(0, 0, w, top);
    for (let x = 0; x < w; x += WS * 0.43) { g.fillStyle = 'rgba(255,200,240,.05)'; g.fillRect(x, 0, 3, top); g.fillStyle = 'rgba(10,2,30,.35)'; g.fillRect(x + 3, 0, 5, top); }
    for (let k = -3; k <= 3; k++) Art.glow(g, w / 2 + k * LANE_GAP * WS, top, WS * 1.05, k % 2 ? '#ff7ac8' : '#ffb45c', 0.5);
    g.fillStyle = Art.grad(g, 0, top, 0, bot, '#5a2a9a', '#d4488f', '#ff8f5c', '#ffd98a'); g.fillRect(0, top, w, mh);
    // the sun behind the middle lane, clouds, far islands, water, palms in front
    const sx = w / 2, sy = top + mh * 0.62; Art.glow(g, sx, sy, mh * 2.6, '#fff0b0', 0.75); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(sx, sy, mh * 0.36, 0, TAU); g.fill();
    for (let i = 0; i < 46; i++) { const x = r() * w, y = top + r() * mh * 0.45, l = 30 + r() * 110; g.fillStyle = i % 2 ? 'rgba(255,190,170,.4)' : 'rgba(120,50,150,.32)'; g.beginPath(); g.ellipse(x, y, l, 3 + r() * 5, 0, 0, TAU); g.fill(); }
    for (const [m, a, c, q] of [[0.36, 0.5, '#a04a94', 90], [0.24, 0.34, '#6c3384', 50]]) for (const d of [0, 1]) { const n = Art.noise(3 + d + q); g.fillStyle = c; g.beginPath(); g.moveTo(d * w, top + mh * 0.7); for (let i = 0; i <= 60; i++) { const f = i / 60, x = (d ? 1 - f * m : f * m) * w; g.lineTo(x, top + mh * (0.7 - a * (0.3 + 0.7 * n(f * m * w / q, 3)) * Math.sqrt(1 - f))); } g.lineTo((d ? 1 - m : m) * w, top + mh * 0.7); g.fill(); }
    g.fillStyle = Art.grad(g, 0, top + mh * 0.67, 0, bot, '#ff9d74', '#7d3a94', '#3a1a62'); g.fillRect(0, top + mh * 0.67, w, mh * 0.4);
    for (let i = 0; i < 150; i++) { const y = top + mh * (0.69 + r() * 0.3), d = Math.abs(r() + r() - 1), x = sx + (r() < 0.5 ? -1 : 1) * d * w * 0.5; g.fillStyle = `rgba(255,236,180,${0.65 - d * 0.5})`; g.fillRect(x, y, 10 + r() * 40, 1.6); }
    for (let k = -3; k < 3; k++) { const x = w / 2 + (k + 0.5) * LANE_GAP * WS; g.strokeStyle = '#2a1040'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, bot); g.quadraticCurveTo(x + 8, top + mh * 0.6, x + (k % 2 ? 16 : -12), top + mh * 0.28); g.stroke(); const px = x + (k % 2 ? 16 : -12), py = top + mh * 0.28; for (let i = 0; i < 7; i++) { const a = Math.PI * (1.02 + i * 0.16); g.lineWidth = 4; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * 26, py + Math.sin(a) * 26 - 8, px + Math.cos(a) * 46, py + Math.sin(a) * 26 + 16); g.stroke(); } }
    // lane signs: a dark plate with a neon number
    for (let k = -3; k <= 3; k++) {
      const x = w / 2 + k * LANE_GAP * WS, y = top + mh * 0.42, c = NEON[(k + 10) % NEON.length], t = k ? 'LANE ' + (k + 4) : 'BOWLING', pw = k ? 104 : 168;
      Art.glow(g, x, y, pw * 0.95, c, 0.5); g.fillStyle = 'rgba(20,6,40,.9)'; Art.rr(g, x - pw / 2, y - 24, pw, 48, 24); g.fill(); g.strokeStyle = c; g.lineWidth = 3; Art.rr(g, x - pw / 2 + 5, y - 19, pw - 10, 38, 19); g.stroke();
      g.font = `900 ${k ? 23 : 29}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.globalAlpha = 0.3; g.strokeText(t, x, y + 2); g.globalAlpha = 1; g.fillStyle = Art.shade(c, 0.6); g.fillText(t, x, y + 2);
    }
    // brass rails and bulbs
    for (const y of [top, bot - 9]) { g.fillStyle = '#3a1838'; g.fillRect(0, y - 8, w, 17); g.fillStyle = Art.grad(g, 0, y - 7, 0, y + 7, '#ffe3a0', '#c98a3c', '#7a4326'); g.fillRect(0, y - 6, w, 12); }
    for (let x = 14; x < w; x += 28) { Art.glow(g, x, top, 15, '#ffe9a8', 0.8); g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(x, top, 4, 0, TAU); g.fill(); }
  });
}
// the painting as the polished boards show it: smeared, and fading towards the bowler and the side walls
const reflTex = () => sprite('refl', 120, 24, (g, w, h) => {
  const t = wallTex(), y = (WZ1 - 1.62) * WS; g.drawImage(t, 0, y, t.width, t.height - y, 0, 0, w, 5); const c = document.createElement('canvas'); c.width = 24; c.height = 1; c.getContext('2d').drawImage(g.canvas, 0, 0, w, 5, 0, 0, 24, 1); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = Art.grad(g, 0, 0, 0, h, 'rgba(0,0,0,.1)', '#000', 'rgba(0,0,0,.45)', 'rgba(0,0,0,0)'); g.fillRect(0, 0, w, h); g.fillStyle = Art.grad(g, 0, 0, w, 0, 'rgba(0,0,0,0)', '#000', '#000', '#000', 'rgba(0,0,0,0)'); g.fillRect(0, 0, w, h);
});
// the dark curtain behind the pins, lit from above
const pitTex = () => sprite('pit', 200, 90, (g, w, h) => { g.fillStyle = Art.grad(g, 0, 0, 0, h, '#6a3a78', '#3a1c50', '#150a24'); g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 14) { g.fillStyle = 'rgba(10,2,24,.5)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,190,230,.12)'; g.fillRect(x + 8, 0, 3, h); } });
// a pin, 260 px tall, lit from the right
const PIN_H = 260;
const pinSprite = () => sprite('pin', 100, PIN_H + 8, (g, w) => {
  const S = PIN_H / L.pinH, path = () => { g.beginPath(); const P = PIN_PROF, X = i => P[i][1] * S * 1, Y = i => 4 + PIN_H * (1 - P[i][0]); g.moveTo(w / 2 + X(0), Y(0)); for (let i = 1; i < P.length; i++) { const m = i < P.length - 1 ? i : i; g.quadraticCurveTo(w / 2 + X(i - 1) + (X(i) - X(i - 1)) * 0.25, (Y(i - 1) + Y(i)) / 2, w / 2 + X(m), Y(m)); } for (let i = P.length - 1; i > 0; i--) g.quadraticCurveTo(w / 2 - X(i - 1) - (X(i) - X(i - 1)) * 0.25, (Y(i - 1) + Y(i)) / 2, w / 2 - X(i - 1), Y(i - 1)); g.closePath(); };
  path(); g.lineJoin = 'round'; g.strokeStyle = Art.OUT; g.lineWidth = 6; g.stroke(); g.fillStyle = Art.grad(g, w / 2 - 41, 0, w / 2 + 41, 0, '#9b86b8', '#d9cfe2', '#fffdf6', '#ffffff', '#f1dcc4'); g.fill();
  g.save(); path(); g.clip(); g.fillStyle = Art.grad(g, 0, 0, w, 0, '#a81d3c', '#ee3d4c', '#ff7a6a'); for (const f of [0.635, 0.69]) g.fillRect(0, 4 + PIN_H * (1 - f) - 6, w, 9);
  g.fillStyle = Art.grad(g, 0, PIN_H * 0.6, 0, PIN_H, 'rgba(120,60,120,0)', 'rgba(110,50,110,.42)'); g.fillRect(0, 0, w, PIN_H + 8); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(w / 2 + 15, PIN_H * 0.62, 5, 26, 0.08, 0, TAU); g.ellipse(w / 2 + 8, PIN_H * 0.11, 4, 9, 0.2, 0, TAU); g.fill(); g.restore();
});
const pinSmall = () => sprite('pin2', 25, (PIN_H + 8) / 4, (g, w, h) => { g.imageSmoothingQuality = 'high'; g.drawImage(pinSprite(), 0, 0, w, h); });
// at screen size: a small one stretched over the screen costs five times as much to copy
let vigC = null;
const vignette = () => { if (!vigC || vigC.width !== cv.width || vigC.height !== cv.height) { vigC = vigC || document.createElement('canvas'); vigC.width = cv.width; vigC.height = cv.height; Art.vignette(vigC.getContext('2d'), cv.width, cv.height, 0.62, 0.5); } return vigC; };
// a one-pixel-wide gradient, stretched over the floor
const sheen = () => sprite('sheen', 1, 128, g => { g.fillStyle = Art.grad(g, 0, 0, 0, 128, 'rgba(255,170,130,.34)', 'rgba(255,120,170,.1)', 'rgba(40,10,70,.12)', 'rgba(30,8,60,.42)'); g.fillRect(0, 0, 1, 128); });
// camera looks along +x, tilted down by pitch. Returns depth (<= 0 means behind the camera)
function proj(x, y, z) {
  const rx = x - Cam.x, ry = y - Cam.y, rz = z - Cam.z;
  const d = rx * Cam.cp - rz * Cam.sp, up = rx * Cam.sp + rz * Cam.cp;
  const k = Cam.F / Math.max(d, 0.05);
  PX = W / 2 + ry * k; PY = H / 2 - up * k; PK = k;
  return d;
}
// frame the lane: on wide screens the height limits the zoom, on tall phones the width does
function setCam(x, z, lookX) {
  Cam.F = Math.min(H * 2.35, W * 2.6);
  Cam.x = x; Cam.z = z;
  const off = Math.atan(0.2 * H / Cam.F); // the look point sits 20% of the screen above centre
  Cam.pitch = Math.atan2(z - 0.12, lookX - x) + off;
  Cam.cp = Math.cos(Cam.pitch); Cam.sp = Math.sin(Cam.pitch);
}
function nearX() { return Cam.x + 0.35; }
// a flat rectangle on the floor (or at height z), clipped at the near plane
function quad(x0, x1, y0, y1, z, fill) {
  x0 = Math.max(x0, nearX()); if (x1 <= x0) return;
  ctx.beginPath();
  proj(x0, y0, z); ctx.moveTo(PX, PY); proj(x1, y0, z); ctx.lineTo(PX, PY);
  proj(x1, y1, z); ctx.lineTo(PX, PY); proj(x0, y1, z); ctx.lineTo(PX, PY);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
// an upright wall across the lane at x, or along it at y
function wallX(x, y0, y1, z0, z1, fill) {
  if (x < nearX()) return;
  ctx.beginPath();
  proj(x, y0, z0); ctx.moveTo(PX, PY); proj(x, y1, z0); ctx.lineTo(PX, PY);
  proj(x, y1, z1); ctx.lineTo(PX, PY); proj(x, y0, z1); ctx.lineTo(PX, PY);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function wallY(y, x0, x1, z0, z1, fill) {
  x0 = Math.max(x0, nearX()); if (x1 <= x0) return;
  ctx.beginPath();
  proj(x0, y, z0); ctx.moveTo(PX, PY); proj(x1, y, z0); ctx.lineTo(PX, PY);
  proj(x1, y, z1); ctx.lineTo(PX, PY); proj(x0, y, z1); ctx.lineTo(PX, PY);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function line3(x0, y0, x1, y1, z) {
  x0 = Math.max(x0, nearX()); if (x1 <= x0) return;
  proj(x0, y0, z); ctx.moveTo(PX, PY); proj(x1, y1, z); ctx.lineTo(PX, PY);
}

// ---------- the alley
// While the camera stands still the alley is copied from a cached picture. While it moves it is painted straight onto the screen: the floor
// row by row (Floor), the pins of the other lanes as one picture a lane (rack)
const Still = { c: null, key: '' }, SEEN = { x: 0, z: 0 };
const FULL = Array(10).fill(true);
function drawAlley(t, lane, party) {
  const moving = SEEN.x !== Cam.x || SEEN.z !== Cam.z; SEEN.x = Cam.x; SEEN.z = Cam.z;
  if (moving) { paintAlley(true); Still.key = ''; }
  else {
    const c = Still.c || (Still.c = document.createElement('canvas')), key = W + '|' + H + '|' + DPR;
    if (Still.key !== key) { Still.key = key; const main = ctx; if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; } ctx = c.getContext('2d', { alpha: false }); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); paintAlley(); ctx = main; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  // a strike sets the lights over the lanes running
  if (party) for (let i = 0; i < 28; i++) { const on = (i + (t * 9 | 0)) % 3; if (on) continue; proj(L.back - 0.75, (i - 13.5) * 0.43, 1.62); const r = PK * 0.3; ctx.drawImage(glowSprite(NEON[i % 5]), PX - r, PY - r, r * 2, r * 2); }
}
// the whole floor for a moving camera, one pixel at a time: every screen row lies at one depth, so it is a walk along one row of the floor
// texture with a constant step. That is exact, and several times cheaper than some 500 slanted strips of an image. lv: the texture at 1, 1/2 and 1/4
const Floor = {
  lv: null, img: null,
  make() { this.lv = [1, 2, 4].map(q => { const w = 2744 / q, h = 1024 / q, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false, willReadFrequently: true }); g.imageSmoothingQuality = 'high'; for (let k = 0; k < 7; k++) g.drawImage(sideTex(), k * w / 7, 0, w / 7, h); return { w, h, m: w / (LANE_GAP * 7), px: new Uint32Array(g.getImageData(0, 0, w, h).data.buffer) }; }); },
  draw(top, moving) {
    if (!this.lv) this.make(); const w = cv.width, y0 = clamp(Math.floor(top * DPR), 0, cv.height - 1), n = cv.height - y0; let I = this.img; if (!I || I.width !== w || I.height < n) { I = this.img = new ImageData(w, Math.min(cv.height, n + 40)); I.u = new Uint32Array(I.data.buffer); }
    const out = I.u, half = LANE_GAP * 3.5, F = Cam.F; out.fill(0xff30101b, 0, n * w);
    for (let j = 0; j < n; j++) {
      const q = (H / 2 - (y0 + j + 0.5) / DPR) / F, a = -Cam.z * (Cam.cp + q * Cam.sp) / (q * Cam.cp - Cam.sp); if (!(a > 0)) continue; const x = Cam.x + a, k = F / (a * Cam.cp + Cam.z * Cam.sp) * DPR; if (x > T_X1) continue;
      const T = this.lv[k > 150 ? 0 : k > 75 ? 1 : 2], t = T.px, row = clamp((1 - (x - T_X0) / (T_X1 - T_X0)) * T.h | 0, 0, T.h - 1) * T.w, l = w / 2 + (-half - Cam.y) * k, i0 = Math.max(0, Math.ceil(l)), i1 = Math.min(w, Math.floor(l + 2 * half * k)), d = T.m / k * 65536 | 0; let u = (i0 + 0.5 - l) * T.m / k * 65536 | 0;
      const e = j * w + i1; let i = j * w + i0; if (moving && k < T.m * 2.2) for (; i < e; i++) { out[i] = t[row + (u >> 16)]; u += d; }
      // up close or at rest: blended between two texels
      else for (u = Math.max(0, u - 32768); i < e; i++) { const o = row + (u >> 16), f = u >> 8 & 255, p = t[o], q = t[o + 1], r = 256 - f; out[i] = ((p & 0xff00ff) * r + (q & 0xff00ff) * f >>> 8 & 0xff00ff) | ((p >> 8 & 0xff) * r + (q >> 8 & 0xff) * f & 0xff00) | 0xff000000; u += d; }
    }
    ctx.putImageData(I, 0, y0, 0, 0, w, n);
  },
};
// the ten pins of a lane at the sides, as seen from here. Painted again once they show 5% larger or smaller, else the last picture is scaled a little
const RACK = {};
function rack(k) {
  const y = k * LANE_GAP; if (SPOTS[0][0] < nearX() + 0.5) return; proj(SPOTS[0][0], y, 0); const x0 = PX, y0 = PY, z = PK, w = 1.1 * z, up = 0.75 * z, dn = 0.35 * z; if (x0 + w < 0 || x0 - w > W) return;
  const R = RACK[k] || (RACK[k] = { c: document.createElement('canvas'), z: 0, d: 0 });
  if (Math.abs(z / R.z - 1) > 0.05 || R.d !== DPR) {
    R.z = z; R.d = DPR; const c = R.c, n = Math.ceil(w * 2 * DPR), m = Math.ceil((up + dn) * DPR), main = ctx; if (c.width < n || c.height < m || c.width > n * 2) { c.width = Math.ceil(n * 1.3); c.height = Math.ceil(m * 1.3); } ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.setTransform(DPR, 0, 0, DPR, (w - x0) * DPR, (up - y0) * DPR);
    for (let i = 9; i >= 0; i--) { const s = SPOTS[i]; REST.x = s[0]; REST.y = y + s[1]; drawPin(REST); } ctx = main;
  }
  const q = z / R.z; ctx.drawImage(R.c, x0 - 1.1 * R.z * q, y0 - 0.75 * R.z * q, R.c.width / DPR * q, R.c.height / DPR * q);
}
function paintAlley(moving) {
  proj(L.pit, 0, 0); const top = PY; ctx.fillStyle = '#140a2c'; ctx.fillRect(0, 0, W, top + 1);
  Floor.draw(top, moving);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // the polish: the wall and the pins mirrored in the boards, then light falling off towards the bowler
  const wall = wallTex(), wx = L.back - 0.75; proj(wx, -WY, 0); ctx.globalAlpha = 0.42; ctx.drawImage(reflTex(), PX - WY * 0.3 * PK, top, WY * 2.6 * PK, 2.6 * PK); ctx.globalAlpha = 1;
  ctx.drawImage(sheen(), 0, top, W, H - top);
  for (let k = -3; k <= 3; k++) drawLane(k * LANE_GAP, k, moving);
  // side walls with a strip of neon
  for (const s of [-1, 1]) {
    const y = s * WY, lit = s < 0; wallY(y, -6, L.back, 0, 3.5, lit ? '#371a58' : '#241040'); wallY(y, -6, L.back, 0, 0.75, lit ? '#5a2a52' : '#3a1a40'); wallY(y, -6, L.back, 0.72, 0.8, '#d9994a');
    for (let x = -4; x < L.back; x += 3.2) { wallY(y, x, x + 0.12, 0.8, 3.5, 'rgba(255,190,240,.08)'); wallY(y, x + 1.2, x + 2.1, 0.8, 2.3, 'rgba(255,140,200,.1)'); wallY(y, x + 1.45, x + 1.85, 0.8, 1.7, 'rgba(255,190,140,.16)'); }
    wallY(y, -6, L.back, 1.72, 2.02, 'rgba(70,230,255,.13)'); wallY(y, -6, L.back, 1.84, 1.9, '#8df2ff');
  }
  // the lane signs hang in front of the pits, with light pouring down from behind them
  proj(wx, -WY, WZ1); ctx.drawImage(wall, PX, PY, WY * 2 * PK, (WZ1 - WZ0) * PK);
  for (let k = -3; k <= 3; k++) if (k) rack(k);
  for (let k = -3; k <= 3; k++) { proj(18.7, k * LANE_GAP, 0.42); const r = PK * 1.05; ctx.globalAlpha = 0.34; ctx.drawImage(glowSprite('#ffe2b0'), PX - r, PY - r * 0.75, r * 2, r * 1.5); ctx.globalAlpha = 1; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(vignette(), 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
const REST = { x: 0, y: 0, state: 'up', tilt: 0, dx: 1, dy: 0, wob: 0, z: 0 };
function drawLane(oy, k, moving) {
  const hw = L.hw, gw = L.gut, main = k === 0 && !moving;
  if (main) {
  // gutters: a dark channel with a lit far side. Then the walnut capping between the lanes
  for (const s of [-1, 1]) {
    const e = oy + s * hw, f = oy + s * (hw + gw), m = q => e + (f - e) * q;
    quad(0, L.back, e, f, 0.001, '#2a1c3c'); quad(0, L.back, m(0.12), m(0.6), 0.0015, s > 0 ? '#170d26' : '#3d2a52'); quad(0, L.back, m(0.6), m(0.9), 0.0015, s > 0 ? '#4d3866' : '#1d1130'); quad(0, L.back, e - s * 0.012, e + s * 0.012, 0.002, 'rgba(255,226,170,.55)');
    quad(-6, 0, e - s * 0.01, oy + s * (LANE_GAP / 2), 0.001, '#a8683c'); quad(-6, 0, e, e + s * 0.02, 0.0015, 'rgba(70,24,40,.5)');
  }
  const c = oy + hw + gw, d = oy + LANE_GAP - hw - gw; { quad(0, L.back, c, d, 0.001, '#6b3a34'); quad(0, L.back, c + (d - c) * 0.5, d, 0.001, '#8c5140'); quad(0, L.back, d - 0.02, d, 0.001, 'rgba(255,214,160,.6)'); }
  // board joints
  ctx.strokeStyle = 'rgba(96,40,34,.2)'; ctx.lineWidth = 1; ctx.beginPath(); for (let b = 2; b < 39; b += 2) { const y = oy - hw + b * (2 * hw / 39); line3(-6, y, L.pit, y, 0.005); } ctx.stroke();
  // foul line, arrows and dots
  quad(-0.03, 0.03, oy - hw, oy + hw, 0.006, '#3a1030'); quad(-0.012, 0.012, oy - hw, oy + hw, 0.007, '#ff5a72');
  for (let a = 1; a <= 7; a++) {
    const b = a * 5, y = oy - hw + (b - 0.5) * (2 * hw / 39), x = 4.42 + (4 - Math.abs(a - 4)) * 0.155; if (x < nearX()) continue;
    for (const [q, o] of [['rgba(255,236,190,.5)', 0.008], [a === 4 ? '#c22a4a' : '#5c1f3c', 0]]) { ctx.fillStyle = q; ctx.beginPath(); proj(x + 0.2, y + o, 0.006); ctx.moveTo(PX, PY); proj(x - 0.06, y - 0.019 + o, 0.006); ctx.lineTo(PX, PY); proj(x, y + o, 0.006); ctx.lineTo(PX, PY); proj(x - 0.06, y + 0.019 + o, 0.006); ctx.lineTo(PX, PY); ctx.fill(); }
  }
  ctx.fillStyle = '#5c1f3c'; for (const b of [3, 5, 8, 11, 14, 25, 28, 31, 34, 36]) { const y = oy - hw + (b - 0.5) * (2 * hw / 39); dot(2.13, y, 0.012); dot(-4.0, y, 0.016); }
  ctx.fillStyle = 'rgba(90,40,40,0.3)'; for (const s of SPOTS) dot(s[0], oy + s[1], 0.03);
  }
  // the pit, its curtain, and the walls either side of the pins: the one on the left catches the light
  quad(L.pit, L.back, oy - hw - gw, oy + hw + gw, 0.002, '#0d0618');
  proj(L.back, oy - hw - gw, 0.75); ctx.drawImage(pitTex(), PX, PY, (hw + gw) * 2 * PK, 0.75 * PK);
  for (const s of [-1, 1]) { const y = oy + s * (hw + gw), lit = s < 0; if (s * (oy - Cam.y) > 0.4) continue; wallY(y, L.deck - 0.6, L.back, 0, 0.62, lit ? '#8a4c78' : '#43225c'); wallY(y, L.deck - 0.6, L.back, 0, 0.12, 'rgba(20,6,40,.45)'); wallY(y, L.deck - 0.6, L.back, 0.5, 0.54, lit ? '#ffc27a' : '#a05a6a'); }
  wallX(L.deck - 0.6, oy + hw + gw, oy + LANE_GAP - hw - gw, 0, 0.62, k < 3 ? '#7c4450' : 'rgba(0,0,0,0)');
}
function dot(x, y, r) { if (x < nearX()) return; proj(x, y, 0.006); ctx.beginPath(); ctx.ellipse(PX, PY, r * PK, r * PK * 0.35, 0, 0, TAU); ctx.fill(); }
function star(x, y, r1, r2, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? r2 : r1; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}

// ---------- pins
// profile: [height fraction, radius in metres]
const PIN_PROF = [[0, 0.026], [0.06, 0.042], [0.16, 0.056], [0.3, 0.0605], [0.42, 0.055], [0.55, 0.038], [0.64, 0.025], [0.72, 0.023], [0.8, 0.027], [0.88, 0.031], [0.95, 0.026], [1, 0.006]];
function drawPin(p) {
  if (p.state === 'gone') return;
  let tilt = p.tilt, dx = p.dx, dy = p.dy;
  if (p.state === 'wobble') { tilt = Math.abs(p.wob); if (p.wob < 0) { dx = -dx; dy = -dy; } }
  const z0 = p.z || 0;
  if (p.x < nearX() + 0.2) return;
  const sT = Math.sin(tilt), cT = Math.cos(tilt), Hh = L.pinH, lift = 0.055 * sT;   // a lying pin rests on its belly
  proj(p.x, p.y, z0 + lift); const bx = PX, by = PY, bk = PK;
  proj(p.x + dx * Hh * sT, p.y + dy * Hh * sT, z0 + lift + Hh * cT); const ax = PX - bx, ay = PY - by, spr = bk * DPR < 240 ? pinSmall() : pinSprite(), sw = 100 / PIN_H * Hh * bk, len = Math.hypot(ax, ay), ln = Math.max(len, bk * 0.115), sh = ln * (PIN_H + 8) / PIN_H;
  if (!z0) {
    // cast shadow to the left, contact shadow, and a faint mirror image in the polish
    ctx.fillStyle = 'rgba(40,12,50,.34)'; ctx.beginPath(); ctx.ellipse(bx + ax * 0.45 * sT - bk * 0.06, by + ay * 0.45 * sT + bk * 0.004, bk * (0.1 + 0.1 * sT), bk * 0.026, 0, 0, TAU); ctx.fill();
    if (tilt < 0.2) { ctx.save(); ctx.globalAlpha = 0.2; ctx.translate(bx, by); ctx.scale(1, -0.8); ctx.drawImage(spr, -sw / 2, -sh, sw, sh); ctx.restore(); }
  }
  ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.atan2(ax, -ay)); ctx.drawImage(spr, -sw / 2, -(ln + sh) / 2, sw, sh); ctx.restore();
}

// ---------- ball
function drawBall(b, col) {
  if (b.x < nearX() + 0.15) return;
  const R = L.ballR; proj(b.x, b.y, b.z - R + 0.002); const sx = PX, sy = PY, sk = PK * R;
  proj(b.x, b.y, b.z); const cx = PX, cy = PY, r = R * PK, s = r * 92 / 90, spr = ballSprite(col);
  if (!b.gutter) { ctx.save(); ctx.globalAlpha = 0.22; ctx.translate(sx, sy + r * 0.82); ctx.scale(1, -0.8); ctx.drawImage(spr, -s, -s, s * 2, s * 2); ctx.restore(); }
  ctx.fillStyle = 'rgba(40,12,50,.42)'; ctx.beginPath(); ctx.ellipse(sx - sk * 0.45, sy, sk * 1.25, sk * 0.34, 0, 0, TAU); ctx.fill();
  ctx.drawImage(spr, cx - s, cy - s, s * 2, s * 2);
  // finger holes and a swirl turn with the roll
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  const ph = b.rot; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = r * 0.13; ctx.beginPath(); ctx.ellipse(cx, cy + Math.sin(ph) * r * 0.5, r * 0.95, r * 0.25, 0.3, 0, TAU); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const ang = ph + (i === 1 ? 0.25 : i === 2 ? -0.6 : 0), o = i === 0 ? -0.22 : i === 1 ? 0.22 : 0, vis = Math.cos(ang); if (vis < 0.1) continue;
    const hy = cy - Math.sin(ang) * r * 0.75, hr = r * 0.1; ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(cx + o * r - r * 0.015, hy + r * 0.025, hr, hr * vis, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#160a1e'; ctx.beginPath(); ctx.ellipse(cx + o * r, hy, hr, hr * vis, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------- the bowler: a jointed figure (shared/figure.js) seen from behind, a little smaller than life so the lane stays in view
const LOOKS = [
  { skin: '#e9b48a', hair: '#4a2818', style: 'short' }, { skin: '#a8673f', hair: '#1c1210', style: 'bun' }, { skin: '#f0c9a0', hair: '#c9853a', style: 'pony' }, { skin: '#7a4a2c', hair: '#141010', style: 'curls' },
];
const BOWL = { hold: [.2, 0, 0, .3, .1, -.2, .12, .1, -.2, .3, .02, 1.85, -.35, .3, .05, 1.75, -.3, 1, 0, 0], back: [.85, .05, .25, 1.0, .1, -.35, -.25, .06, -.7, .2, 1.0, .5, .9, -1.55, .1, -1.6, .05, 1, 0, 0], go: [.8, .1, -.2, 1.15, .05, -.35, -.75, -.3, -1.35, -.3, 1.0, -.2, .8, 2.3, -.05, 2.5, -.1, 1, 0, 0] };
const pt = (x, y, z, o) => { o[2] = proj(x, -y, z); o[0] = PX; o[1] = PY; o[3] = PK; };   // figures use y up the screen's left, the lane uses y to the right
const Fig = { f: null, col: '', pose: new Float32Array(20), t: 0, ball: false };
function holdBall(g, f, pt) { if (!Fig.ball) return; const J = f.J, i = 33; proj(J[i] + 0.03, -J[i + 1], J[i + 2] - 0.02); const s = PK * 0.085; g.drawImage(ballSprite(Fig.col), PX - s, PY - s, s * 2, s * 2); }
// swing 0..1 draws the arm back, below 0 is the release. ball: still in the hand
function drawBowler(x, y, col, who, swing, dt, ball) {
  if (x < nearX() + 0.1) return;
  if (!Fig.f || Fig.col !== col) { Fig.col = col; Fig.f = Art.person(LOOKS[who % 4], { shirt: col, arm: '#fff4e0', shorts: '#2b2f55', long: true, sock: '#2b2f55', shoe: '#fff6e6', trim: '#fff4e0', pat: 'hoops', second: '#fff4e0' }, 0.62); Fig.f.kit.pat = null; Fig.f.tool = holdBall; }
  const f = Fig.f, a = BOWL.hold, b = swing < 0 ? BOWL.go : BOWL.back, k = swing < 0 ? 1 : swing; for (let i = 0; i < 20; i++) Fig.pose[i] = lerp(a[i], b[i], k);
  f.pose = Fig.pose; f.x = x; f.y = -y; f.h = 0; Fig.ball = ball; Art.solve(f, Math.min(dt, 0.1), swing < 0 ? 22 : 12);
  Art.shadow(ctx, f, pt, -0.2, 0.5); Art.fig(ctx, f, pt);
}
// dust and sparks where the ball meets the pins
const Puffs = Art.puffs(40), PTL = (x, y, z, o) => { o[2] = proj(x, y, z); o[0] = PX; o[1] = PY; o[3] = PK; };
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

// ---------- aiming guide: dots along the planned line (where the ball goes, before the hook)
function drawGuide(path, col, upto) {
  ctx.fillStyle = col;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i]; if (x > upto) break; if (x < nearX() + 0.3) continue;
    proj(x, y, 0.01); const r = Math.max(1.5, PK * 0.018);
    ctx.globalAlpha = 1 - (x / upto) * 0.45; ctx.fillStyle = '#2b1a3a'; ctx.beginPath(); ctx.ellipse(PX, PY + 1, r * 1.5, r * 0.75, 0, 0, TAU); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(PX, PY, r * 1.1, r * 0.5, 0, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD
function drawScoreboard(G) {
  const ps = G.players, n = ps.length, small = W < 720;
  const rowH = small ? 26 : 30, top = 10, nameW = small ? 64 : 110, totW = small ? 40 : 56;
  // keep clear of the pause button (top right, 44 px plus margins) when the screen is narrow
  const room = W - 20 - (W < 900 ? 60 : 0);
  const fw = Math.max(20, Math.min(46, (Math.min(room, 760) - nameW - totW) / 10));
  const w = nameW + fw * 10 + totW, x0 = W < 900 ? 10 + Math.max(0, (room - w) / 2) : (W - w) / 2;
  ctx.font = `700 ${small ? 11 : 13}px Rubik, system-ui, sans-serif`; ctx.textBaseline = 'middle';
  for (let r = 0; r < n; r++) {
    const p = ps[r], y = top + r * (rowH + 4), cur = r === G.cur && G.phase !== 'over';
    Art.plate(ctx, x0 - 2, y - 2, w + 4, rowH + 4, p.color, 6, cur ? '#ffd23f' : '#16183a'); ctx.textAlign = 'left';
    ctx.fillStyle = cur ? '#1a1030' : '#f4f1ff';
    ctx.fillText(fit(p.name, nameW - 16), x0 + 9, y + rowH / 2);
    cardOf(p); const card = p.card, st = p.st;
    for (let f = 0; f < 10; f++) {
      const fx = x0 + nameW + f * fw, fr = card.frames[f], live = cur && !st.done && st.frame === f;
      ctx.fillStyle = live ? 'rgba(255,255,255,0.95)' : cur ? 'rgba(255,255,255,0.5)' : '#22265a';
      ctx.fillRect(fx + 1, y + 1, fw - 2, rowH - 2);
      ctx.fillStyle = cur ? '#1a1030' : '#f4f1ff'; ctx.textAlign = 'center';
      ctx.font = `700 ${small ? 9 : 11}px Rubik, system-ui, sans-serif`;
      const slots = f === 9 ? 3 : 2;
      for (let s = 0; s < slots; s++) { const m = fr.marks[s]; if (m) { ctx.fillStyle = m === 'X' || m === '/' ? (cur ? '#b0122a' : '#ffd23f') : (cur ? '#1a1030' : '#f4f1ff'); ctx.fillText(m, fx + fw * (s + 0.5) / slots, y + rowH * 0.3); } }
      ctx.font = `800 ${small ? 10 : 12}px Rubik, system-ui, sans-serif`; ctx.fillStyle = cur ? '#1a1030' : '#f4f1ff';
      if (fr.total != null) ctx.fillText(String(fr.total), fx + fw / 2, y + rowH * 0.74);
    }
    ctx.font = `900 ${small ? 13 : 16}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(p.tot, x0 + nameW + fw * 10 + totW / 2, y + rowH / 2);
  }
  return top + n * (rowH + 4);
}
// the score so far, counting bonuses only once they are known (what a scoreboard shows)
// the scoreboard reads p.card, p.st and p.tot, rebuilt only when the bowler's rolls change (a guest gets a new array with each update)
function cardOf(p) {
  const r = p.rolls;
  if (p.cardOf === r && p.cardN === r.length) return;
  p.cardOf = r; p.cardN = r.length; p.card = scoreCard(r); p.st = frameState(r); p.tot = String(liveTotal(r));
}
function liveTotal(rolls) { const c = scoreCard(rolls); let t = 0; for (const f of c.frames) if (f.total != null) t = f.total; return t; }
function fit(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }

// pin diagram: which pins are standing
function drawRackIcon(x, y, s, standing) {
  Art.plate(ctx, x - s * 2.6, y - s * 2.2, s * 5.2, s * 4.2, null, 6);
  for (let i = 0; i < 10; i++) {
    const [px, py] = SPOTS[i], cx = x + py / 0.1524 * s * 0.55, cy = y + s * 1.3 - (px - L.len) / 0.2639 * s * 0.9;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, TAU);
    ctx.fillStyle = standing[i] ? '#ffffff' : 'rgba(255,255,255,0.14)'; ctx.fill();
    if (standing[i]) { ctx.fillStyle = '#d8283b'; ctx.fillRect(cx - s * 0.2, cy - s * 0.05, s * 0.4, s * 0.1); }
  }
}
function meter(x, y, w, h, v, label, col, mid) {
  ctx.fillStyle = 'rgba(22,24,58,.92)'; rr(x - 6, y - 22, w + 12, h + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = col;
  if (mid) { const c = x + w / 2, e = x + w / 2 + v * w / 2; rr(Math.min(c, e), y, Math.abs(e - c) + 0.01, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(c - 1, y - 3, 2, h + 6); }
  else { rr(x, y, Math.max(h, w * v), h, h / 2); ctx.fill(); }
  ctx.fillStyle = '#f4f1ff'; ctx.font = '700 12px Rubik, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
function banner(text, sub, t, col) { Art.banner(ctx, W, H, text, sub, t, col, 1, 0.42); }
function prompt(text) { Art.prompt(ctx, W, text, H - (isTouch ? 132 : 34)); }
// a short notice in the middle of the screen (online: someone joined, left or paused)
function notice(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H * 0.3;
  ctx.fillStyle = 'rgba(255,210,63,0.95)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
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
      star(0, 0, p.r, p.r * 0.45, 0); ctx.fill(); ctx.restore();
    }
    this.list = this.list.filter(p => p.life > 0 && p.y < H + 20);
  },
};
