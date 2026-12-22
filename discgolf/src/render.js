// render.js: the hole (drawn once into an offscreen canvas), the camera, discs, basket, guide and HUD. Everything is drawn in code
// The camera turns so the throw's direction points up the screen. Height z is drawn as a lift up the screen by z * s * HZ

let cv, ctx, W = 0, H = 0, DPR = 1, art = null, actx = null, artLo = null;
const LO = 3;                       // the small copy of the art is this many times smaller, for zoomed-out views
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and dirToWorld()
const HZ = 0.6;                     // screen lift per metre of height, as a share of the map scale
const View = {
  cx: 0, cy: 0, s: 6, ang: -Math.PI / 2, cam: false, sy: 0, tcx: 0, tcy: 0, ts: 6, tang: -Math.PI / 2, tsy: 0,
  a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, moving: false, dirty: true, snap: true, artId: -1, ax0: 0, ay0: 0, ppm: 1,
};

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); art = document.createElement('canvas'); actx = art.getContext('2d'); artLo = document.createElement('canvas');
  resize(); addEventListener('resize', resize);
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; View.snap = true; View.dirty = true; }
function proj(x, y) { PX = View.a * x + View.c * y + View.e; PY = View.b * x + View.d * y + View.f; }
// a screen vector turned into a vector on the map
function dirToWorld(dx, dy) {
  const det = View.a * View.d - View.b * View.c;
  WX = (View.d * dx - View.c * dy) / det; WY = (-View.b * dx + View.a * dy) / det;
}
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);
const FONT = 'Rubik, system-ui, sans-serif';
const wrapA = a => a - TAU * Math.round(a / TAU);
const compactUI = () => W < 700;

// ---------- camera
// aim: the lie at the bottom, the basket at the top. fly: follows the disc. basket: close on the basket
function camTarget(G) {
  const h = G.h, ph = G.phase, d = G.disc, compact = compactUI();
  const top = compact ? 96 : 70, bot = compact ? 120 : 84, ah = Math.max(80, H - top - bot);
  let lx = h.tee[0], ly = h.tee[1];
  if (G.players.length && G.P) { lx = G.P.x; ly = G.P.y; }
  if (ph === 'caught' || ph === 'holeend') {
    View.tcx = h.bx; View.tcy = h.by; View.ts = clamp(Math.min(W, H) / 16, 8, 30); View.tsy = H * 0.5; return;
  }
  if (ph === 'fly' || ph === 'settle' || ph === 'water' || ph === 'ob' || ph === 'pick') {
    View.tcx = d.x + d.vx * 0.35; View.tcy = d.y + d.vy * 0.35; View.tsy = H * 0.55;
    View.ts = flyScale(); return;
  }
  // aiming, the CPU lining up, the hole intro and the menu backdrop
  const dist = Math.hypot(h.bx - lx, h.by - ly), dir = Math.atan2(h.by - ly, h.bx - lx);
  View.tang = dir; View.tcx = (lx + h.bx) / 2; View.tcy = (ly + h.by) / 2; View.tsy = top + ah / 2;
  View.ts = clamp(Math.min(ah / (dist + 12), W / 18), 1.6, 30);
}
// eases the view toward its target. Returns true while it still moves
function camera(dt, G) {
  camTarget(G);
  const V = View, k = V.snap ? 1 : 1 - Math.exp(-dt * (G.phase === 'fly' ? 6 : 3.5));
  const da = wrapA(V.tang - V.ang), ls = Math.log(V.ts / V.s);
  V.moving = !V.snap && (Math.abs(da) > 0.002 || Math.abs(ls) > 0.004 || Math.hypot(V.tcx - V.cx, V.tcy - V.cy) * V.s > 0.6 || Math.abs(V.tsy - V.sy) > 0.6);
  V.ang += da * k; V.s *= Math.exp(ls * k); V.cx += (V.tcx - V.cx) * k; V.cy += (V.tcy - V.cy) * k; V.sy += (V.tsy - V.sy) * k;
  V.cam = V.moving; if (!V.cam && G.phase !== 'fly') { V.ang = V.tang; V.s = V.ts; V.cx = V.tcx; V.cy = V.tcy; V.sy = V.tsy; }
  if (Thrower.t > 0) { Thrower.t -= dt; V.moving = true; }   // the thrower is still changing pose
  if (Fx.live()) V.moving = true;
  V.snap = false;
  const ux = Math.cos(V.ang), uy = Math.sin(V.ang), s = V.s;
  V.a = -s * uy; V.b = -s * ux; V.c = s * ux; V.d = -s * uy;
  V.e = W / 2 - (V.a * V.cx + V.c * V.cy); V.f = V.sy - (V.b * V.cx + V.d * V.cy);
  return V.moving;
}

// ---------- the ground: rough, fairways, water, roads, stakes and tee pad, baked once per hole in map metres. Trees stand on it, drawn live
const MARG = 16;
// an outline with rounded corners. out: points on the map's edge are pushed that far beyond it, so a lake ends among the trees and a road runs on through them
function soft(g, P, r = 1.6, h = null, ex = 0, ey = 0) {
  const Q = P.map(([x, y]) => h ? [x <= 0 ? -ex : x >= h.w ? h.w + ex : x, y <= 0 ? -ey : y >= h.hgt ? h.hgt + ey : y] : [x, y]), n = Q.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(Q[n - 1], Q[0]);
  g.beginPath(); g.moveTo(s[0], s[1]); for (let i = 0; i < n; i++) { const e = m(Q[i], Q[(i + 1) % n]); g.arcTo(Q[i][0], Q[i][1], e[0], e[1], r); g.lineTo(e[0], e[1]); } g.closePath();
}
function buildArt(h) {
  const M = MARG, aw = h.w + 2 * M, ah = h.hgt + 2 * M, ppm = Math.min(20, Math.sqrt(4.2e6 / (aw * ah))), def = h.def, S = Art.shade;
  art.width = Math.ceil(aw * ppm); art.height = Math.ceil(ah * ppm);
  const g = actx, rnd = Art.rng(h.id * 31 + 7), n1 = Art.noise(h.id + 3), n2 = Art.noise(h.id + 40), R = (a, b) => a + rnd() * (b - a);
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, wet = (x, y) => inWater(h, clamp(x, 0.01, h.w - 0.01), clamp(y, 0.01, h.hgt - 0.01));
  g.setTransform(ppm, 0, 0, ppm, M * ppm, M * ppm); g.lineJoin = 'round'; g.lineCap = 'round';
  // the forest floor beyond the stakes, then the rough, its edge ragged
  g.fillStyle = '#2c5a44'; g.fillRect(-M, -M, aw, ah);
  for (let i = 0; i < aw * ah / 5; i++) { const x = R(-M, h.w + M), y = R(-M, h.hgt + M); g.fillStyle = rnd() < 0.5 ? 'rgba(24,10,54,.16)' : 'rgba(214,150,84,.13)'; g.beginPath(); g.ellipse(x, y, R(0.3, 1.4), R(0.2, 0.8), rnd() * 3, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(70,132,74,.35)'; for (const w of [5, 3, 1.4]) { g.lineWidth = w; g.strokeRect(0, 0, h.w, h.hgt); } g.fillStyle = '#4f9350'; g.fillRect(0, 0, h.w, h.hgt);
  // a cut of shorter grass round each fairway, then the fairway, mown in bands along the hole
  const F = def.fair || [], dir = Math.atan2(h.by - h.tee[1], h.bx - h.tee[0]);
  for (const [w, c] of [[4.4, 'rgba(116,178,84,.3)'], [2.8, 'rgba(120,184,86,.5)'], [1.4, '#74b45c']]) for (const P of F) { soft(g, P, 4); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  for (const P of F) { soft(g, P, 4); g.fillStyle = '#86c566'; g.fill(); }
  for (const P of F) { g.save(); soft(g, P, 4); g.clip(); g.translate(h.w / 2, h.hgt / 2); g.rotate(dir); g.fillStyle = 'rgba(255,248,190,.17)'; const q = h.w + h.hgt; for (let x = -q; x < q; x += 8) g.fillRect(x, -q, 4, q * 2); g.restore(); }
  Art.grain(g, -M, -M, aw, ah, 0.22, (x, y) => (n1(x / 9, y / 9) - 0.5) * 0.65 + (n2(x / 0.55, y / 0.55) - 0.5) * 0.55, '#fff2a8', '#1e1050', 0.3);
  // tufts, flowers and fallen leaves in the rough
  for (let i = 0; i < h.w * h.hgt / 4; i++) {
    const x = rnd() * h.w, y = rnd() * h.hgt; if (onFair(h, x, y) || wet(x, y)) continue; const q = rnd();
    if (q < 0.7) { g.strokeStyle = q < 0.35 ? 'rgba(28,70,60,.55)' : 'rgba(178,220,112,.6)'; g.lineWidth = 0.09; g.beginPath(); for (const a of [-0.9, 0, 0.9]) { g.moveTo(x, y); g.lineTo(x + Math.cos(a + q * 9) * 0.5, y + Math.sin(a + q * 9) * 0.5); } g.stroke(); }
    else if (q < 0.82) { const c = ['#fff6e0', '#ffd95e', '#ff9ec0', '#c9b0ff'][rnd() * 4 | 0]; for (let k = 0; k < 6; k++) dot(x + R(-1, 1), y + R(-1, 1), 0.13, c); }
    else dot(x, y, 0.16, rnd() < 0.5 ? '#c98a4c' : '#a5673c');
  }
  // a road, out of bounds: gravel shoulder, worn tar, a centre line and painted edges
  for (const P of def.ob || []) {
    const z = mkZone(P), my = (z.miny + z.maxy) / 2, out = () => soft(g, P, 0.1, h, M + 2, 0);
    out(); g.strokeStyle = '#a99a80'; g.lineWidth = 1.6; g.stroke(); g.fillStyle = '#5d5866'; g.fill(); g.save(); out(); g.clip();
    for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,240,220,.13)' : 'rgba(20,10,46,.2)'; g.fillRect(R(-M, h.w + M), R(z.miny, z.maxy), 0.22, 0.22); }
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(24,12,50,.18)'; g.fillRect(R(-M, h.w), R(z.miny, z.maxy), R(2, 8), R(0.6, 2)); }
    for (const o of [-1.6, 1.6]) { g.fillStyle = 'rgba(20,8,46,.16)'; g.fillRect(-M, my + o - 0.35, aw, 0.7); } g.restore();
    g.setLineDash([2, 2]); g.lineCap = 'butt'; g.strokeStyle = '#ffd96a'; g.lineWidth = 0.24; g.beginPath(); g.moveTo(-M, my); g.lineTo(h.w + M, my); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#fff8ea'; g.lineWidth = 0.22; for (const y of [z.miny + 0.4, z.maxy - 0.4]) { g.beginPath(); g.moveTo(-M, y); g.lineTo(h.w + M, y); g.stroke(); } g.lineCap = 'round';
  }
  // water: a sandy bank, foam, then deeper blues away from the shore
  for (const P of def.water || []) {
    const z = mkZone(P), path = () => soft(g, P, 2.2, h, 5.5, 5.5);
    path(); g.strokeStyle = 'rgba(30,14,60,.3)'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#b98f62'; g.lineWidth = 2.1; g.stroke(); g.strokeStyle = '#ecd3a0'; g.lineWidth = 1.3; g.stroke(); g.fillStyle = '#2173b4'; g.fill();
    g.save(); path(); g.clip(); for (const [w, c] of [[13, '#2982bf'], [8.6, '#3498ca'], [5, '#49b3d2'], [2.4, '#7cd3d6'], [0.9, '#effcf4']]) { path(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
    const spots = Math.max(20, (z.maxx - z.minx) * (z.maxy - z.miny) / 9);
    for (let i = 0; i < spots; i++) { const x = R(z.minx - M, z.maxx + M), y = R(z.miny - M, z.maxy + M), w = R(0.4, 1.5), a = -dir; g.save(); g.translate(x, y); g.rotate(dir + Math.PI / 2); g.strokeStyle = rnd() < 0.6 ? 'rgba(255,255,244,.5)' : 'rgba(18,34,110,.32)'; g.lineWidth = 0.14; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -0.35, w, 0); g.stroke(); g.restore(); }
    g.restore();
    // lily pads, stones and reeds along the bank
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if ((a[0] <= 0 && b[0] <= 0) || (a[1] <= 0 && b[1] <= 0) || (a[0] >= h.w && b[0] >= h.w) || (a[1] >= h.hgt && b[1] >= h.hgt)) continue;
      for (let k = 0; k < L / 2.2; k++) { const t = R(0.08, 0.92), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, q = rnd(); if (q < 0.4) { const r = R(0.3, 0.75); dot(x - 0.12, y + 0.14, r, 'rgba(26,10,60,.4)'); dot(x, y, r, '#75697c'); dot(x + r * 0.12, y - r * 0.12, r * 0.74, '#a99ca4'); dot(x + r * 0.25, y - r * 0.25, r * 0.36, '#d6c9c2'); }
        else if (q < 0.7) { g.lineWidth = 0.12; for (let j = 0; j < 7; j++) { g.strokeStyle = j & 1 ? '#3f7a4c' : '#92bd5c'; const e = R(-0.9, 0.9), f = R(-0.9, 0.9); g.beginPath(); g.moveTo(x, y); g.lineTo(x + e, y + f); g.stroke(); } }
        else { const e = x + R(-2.4, 2.4), f = y + R(-2.4, 2.4); if (inWater(h, e, f)) { dot(e, f, 0.5, '#2f7d58'); dot(e + 0.06, f - 0.06, 0.38, '#63b06a'); if (q > 0.88) dot(e, f, 0.18, '#ffb3d0'); } } } }
  }
  for (const P of def.land || []) { soft(g, P, 3); g.strokeStyle = '#effcf4'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#b98f62'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#ecd3a0'; g.lineWidth = 1.1; g.stroke(); g.fillStyle = '#86c566'; g.fill(); g.save(); g.clip(); Art.grain(g, P[0][0] - 2, P[0][1] - 2, 18, 18, 0.22, (x, y) => (n1(x / 5, y / 5) - 0.5) * 0.7 + (n2(x / 0.55, y / 0.55) - 0.5) * 0.5, '#fff2a8', '#1e1050', 0.3); g.restore(); }
  // the stakes along the map's edge, joined by a rope
  g.lineCap = 'butt'; g.strokeStyle = 'rgba(30,12,60,.35)'; g.lineWidth = 0.22; g.strokeRect(-0.1, 0.12, h.w, h.hgt); g.strokeStyle = 'rgba(255,250,235,.8)'; g.lineWidth = 0.13; g.strokeRect(0, 0, h.w, h.hgt);
  const stake = (x, y) => { dot(x - 0.12, y + 0.14, 0.34, 'rgba(30,12,60,.4)'); dot(x, y, 0.32, '#cfc3c8'); dot(x + 0.04, y - 0.04, 0.24, '#fffaf0'); };
  for (let x = 0; x <= h.w; x += 5) { stake(x, 0); stake(x, h.hgt); } for (let y = 5; y < h.hgt; y += 5) { stake(0, y); stake(h.w, y); }
  // the tee: trodden earth, a timber frame and a concrete pad pointing down the hole, with its number
  const aim = def.aim || def.basket, ta = Math.atan2(aim[1] - h.tee[1], aim[0] - h.tee[0]);
  for (let i = 0; i < 40; i++) { const a = rnd() * TAU, d = rnd() * 3.4; g.fillStyle = 'rgba(176,132,86,.16)'; g.beginPath(); g.arc(h.tee[0] - Math.cos(ta) + Math.cos(a) * d, h.tee[1] - Math.sin(ta) + Math.sin(a) * d, R(0.5, 1.3), 0, TAU); g.fill(); }
  g.save(); g.translate(h.tee[0], h.tee[1]); g.rotate(ta);
  g.fillStyle = 'rgba(30,10,60,.38)'; g.fillRect(-4.1, -1.3, 6, 3); g.fillStyle = '#6d4632'; g.fillRect(-3.8, -1.4, 5.6, 2.8); g.fillStyle = '#a8744a'; g.fillRect(-3.8, -1.4, 5.6, 0.18); g.fillRect(1.62, -1.4, 0.18, 2.8);
  g.fillStyle = Art.grad(g, -3.5, 1, 1.5, -1, '#b3a79c', '#e6dccb'); g.fillRect(-3.5, -1.1, 5, 2.2); for (let i = 0; i < 90; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(60,40,70,.2)' : 'rgba(255,255,255,.25)'; g.fillRect(R(-3.5, 1.4), R(-1.1, 1), 0.1, 0.1); }
  g.fillStyle = '#ff8a3d'; g.fillRect(1.15, -1.1, 0.2, 2.2); g.rotate(Math.PI / 2); g.fillStyle = '#5a4a58'; g.font = `900 1.5px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(h.id + 1), 0, 2.35); g.restore();
  // the basket's pad
  for (let i = 0; i < 40; i++) { const a = rnd() * TAU, d = rnd() * 3; g.fillStyle = 'rgba(176,132,86,.14)'; g.beginPath(); g.arc(h.bx + Math.cos(a) * d, h.by + Math.sin(a) * d, R(0.4, 1), 0, TAU); g.fill(); }
  dot(h.bx, h.by, 1.5, 'rgba(30,10,60,.35)'); dot(h.bx, h.by, 1.35, '#a89a90'); dot(h.bx, h.by, 1.15, '#ddd1c0'); dot(h.bx, h.by, 0.4, '#8f8078');
  // the picture fades out at its rim, over the endless woods drawn behind it
  g.globalCompositeOperation = 'destination-out'; for (const q of [[-M, 0, -M + 7, 0], [h.w + M, 0, h.w + M - 7, 0], [0, -M, 0, -M + 7], [0, h.hgt + M, 0, h.hgt + M - 7]]) { g.fillStyle = Art.grad(g, ...q, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)'); g.fillRect(-M, -M, aw, ah); } g.globalCompositeOperation = 'source-over';
  // what stands on it: the hole's trees and bushes, and pines beyond the stakes. Those are not obstacles: anything out there is out of bounds already
  const T = Trees.list = []; for (let i = 0; i < h.no; i++) { const q = i * 5, soft = h.ox[q + 4]; T.push({ x: h.ox[q], y: h.ox[q + 1], r: h.ox[q + 2], k: soft ? 'bush' : h.ox[q + 3] < 6 ? 'young' : 'pine', v: i % 3, d: 0 }); }
  for (let i = 0; i < (aw * ah - h.w * h.hgt) / 8; i++) {
    const x = R(-M, h.w + M), y = R(-M, h.hgt + M), r = R(1.9, 3.1); if ((x > -r && x < h.w + r && y > -r && y < h.hgt + r) || (wet(x, y) && x > -7 && y > -7 && x < h.w + 7 && y < h.hgt + 7) || anyZone(h.ob, clamp(x, 0.01, h.w), y) || Trees.crowd(x, y, 2.6)) continue;
    T.push({ x, y, r, k: rnd() < 0.13 ? 'gold' : 'dim', v: i % 3, d: 0 });
  }
  Trees.ang = NaN;
  // a small copy: drawing the big one far scaled down costs a phone several times more than drawing this
  artLo.width = Math.ceil(art.width / LO); artLo.height = Math.ceil(art.height / LO);
  const lg = artLo.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(art, 0, 0, artLo.width, artLo.height);
  View.artId = h.id; View.ax0 = -M; View.ay0 = -M; View.ppm = ppm;
}

// ---------- trees: they stand up the screen whatever way the camera is turned, so the light always comes from the upper right.
// The lowest tier of a pine is the circle that stops a disc; the rest is only height
const TCOL = { pine: '#2f7d5a', dim: '#2a6a54', gold: '#c98a3e', young: '#74bd55', bush: '#4c9450' }, BOX = 1.35, UPR = 2.35;   // a picture is 2 * BOX radii wide and BOX + UPR tall
const Trees = {
  list: [], ang: NaN, pics: new Map(),
  crowd(x, y, d) { for (const t of this.list) if (Math.hypot(t.x - x, t.y - y) < d) return true; return false; },
  pic(k, v, px) {   // px: pixels per radius, one of three sizes
    const key = k + v + px; let c = this.pics.get(key); if (c) return c; c = document.createElement('canvas'); this.pics.set(key, c); c.width = Math.ceil(BOX * 2 * px); c.height = Math.ceil((BOX + UPR) * px);
    const g = c.getContext('2d'), r = Art.rng(v * 5 + 2), S = Art.shade, col = TCOL[k]; g.setTransform(px, 0, 0, px, BOX * px, UPR * px);
    if (k === 'pine' || k === 'dim' || k === 'gold') {
      const n = 11, tier = (y, q, a0, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, d = q * (i & 1 ? 0.74 : 0.94 + r() * 0.1); g.lineTo(Math.cos(a) * d, y + Math.sin(a) * d * 0.86); } g.closePath(); g.fill(); };
      for (let i = 0; i < 5; i++) { const y = -i * 0.36, q = 1 - i * 0.19, a = i * 0.7 + v; tier(y + 0.07, q * 1.03, a, S(col, -0.62)); tier(y, q, a, S(col, -0.32 + i * 0.05)); g.save(); g.translate(q * 0.14, -q * 0.13); tier(y, q * 0.76, a, S(col, -0.06 + i * 0.05)); g.translate(q * 0.12, -q * 0.12); tier(y, q * 0.42, a, S(col, 0.14 + i * 0.05)); g.restore(); }
      g.fillStyle = S(col, 0.6); g.beginPath(); g.arc(0.08, -1.52, 0.08, 0, TAU); g.fill();
    } else {
      const up = k === 'young' ? 0.7 : 0.18, P = []; for (let i = 0; i < 15; i++) { const a = i * 2.4 + v, d = 0.68 * Math.sqrt(i / 15); P.push([Math.cos(a) * d, Math.sin(a) * d * 0.9, 0.3 + r() * 0.1]); }
      if (k === 'young') { g.strokeStyle = '#5a3a34'; g.lineWidth = 0.18; g.beginPath(); g.moveTo(0, 0.6); g.lineTo(0, -0.3); g.stroke(); }
      for (const [l, o, m] of [[-0.6, 0, 1.12], [-0.3, 0.08, 0.96], [-0.04, 0.35, 0.66], [0.26, 0.75, 0.34]]) for (const [x, y, q] of P) { g.fillStyle = S(col, l); g.beginPath(); g.arc(x + q * o * 0.7, y - up * (1 - Math.max(0, y)) - q * o * 0.7, q * m, 0, TAU); g.fill(); }
      if (k === 'bush') for (let i = 0; i < 7; i++) { g.fillStyle = ['#ffe27a', '#ff9ec0', '#fff6e0'][v]; g.beginPath(); g.arc((r() - 0.5) * 1.3, (r() - 0.65) * 1.2, 0.09, 0, TAU); g.fill(); }
    }
    return c;
  },
  shade: null, woods: null,
  // endless dim woods behind the picture. It turns with the map, so it has no light side
  wood() {
    const c = document.createElement('canvas'), n = c.width = c.height = 288, g = c.getContext('2d'), r = Art.rng(12), P = []; g.fillStyle = '#17383a'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 190; i++) P.push([r() * n, r() * n, 11 + r() * 8, r()]);
    for (const [x, y, q, t] of P) for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { const X = x + ox, Y = y + oy; if (X < -30 || Y < -30 || X > n + 30 || Y > n + 30) continue; for (let i = 0; i < 4; i++) { g.fillStyle = Art.shade(t > 0.5 ? '#2c6b50' : '#27604e', -0.5 + i * 0.17); g.beginPath(); for (let j = 0; j < 18; j++) { const a = j * TAU / 18 + t * 6 + i, d = q * (1 - i * 0.24) * (j & 1 ? 0.72 : 1); g.lineTo(X + Math.cos(a) * d, Y + Math.sin(a) * d); } g.fill(); } }
    return this.woods = ctx.createPattern(c, 'repeat');
  },
  shadow() { const c = this.shade = document.createElement('canvas'), n = c.width = c.height = 96, g = c.getContext('2d'), q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(26,8,60,.46)'); q.addColorStop(0.72, 'rgba(26,8,60,.4)'); q.addColorStop(1, 'rgba(26,8,60,0)'); g.translate(n / 2, n / 2); g.rotate(-Math.PI / 4); g.scale(n * 0.5, n * 0.36); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); return c; },
  draw(g, w, h, res) {
    const V = View, L = this.list, s = V.s, sh = this.shade || this.shadow();
    if (V.ang !== this.ang) { this.ang = V.ang; for (const t of L) t.d = V.b * t.x + V.d * t.y; L.sort(byDepth); }
    for (const t of L) { proj(t.x, t.y); t.sx = PX; t.sy = PY; const r = t.r * s, b = t.k === 'bush' ? 0.25 : t.k === 'young' ? 0.6 : 1, q = r * (1.15 + b * 0.5); t.on = PX > -r * 2 && PX < w + r * 2.6 && PY > -r * 2.6 && PY < h + r * 2.8; if (t.on) g.drawImage(sh, PX - r * 0.62 * b - q, PY + r * 0.62 * b - q, q * 2, q * 2); }
    for (const t of L) if (t.on) { const r = t.r * s, p = r * res; g.drawImage(this.pic(t.k, t.v, p < 20 ? 18 : p < 48 ? 40 : 84), t.sx - BOX * r, t.sy - UPR * r, BOX * 2 * r, (BOX + UPR) * r); }
  },
};
const byDepth = (a, b) => a.d - b.d;

// ---------- the thrower: a jointed figure at the lie, always at least TH_MIN px per metre so it reads when zoomed out
const TH_MIN = 21, DPOSE = {
  aim: [0.16, 0, 0.15, 0.2, 0.18, -0.15, 0.1, 0.18, -0.2, 0.2, 0.25, 0.5, 0.1, 0.55, 0.1, 1.5, -0.1, 1.5, -0.1, 0],
  back: [0.32, 0, 1, 0.15, 0.25, -0.3, 0.4, 0.12, -0.35, 0.3, 0.3, 0.5, 0.1, 1.3, -0.5, 1.4, -0.6, 1.4, -0.6, 0],
  toss: [0.14, 0, -1, -0.15, 0.25, -0.35, 0.15, 0.25, 0, -0.35, 0.5, 0.1, 0.3, 1.4, 1.1, 1.4, 1.2, 1.4, 1.2, 0],
  look: [0, 0, -0.3, 0.05, 0.16, -0.04, 0, 0.16, -0.06, 0.1, 0.3, 0.3, 0.4, 0.2, 0.3, 0.5, 0.2, 1, 0, 0],
};
const LOOKS = [{ skin: Art.SKIN[0], hair: Art.HAIR[1], style: 'cap' }, { skin: Art.SKIN[1], hair: Art.HAIR[0], style: 'bun' }, { skin: Art.SKIN[2], hair: Art.HAIR[3], style: 'pony' }, { skin: Art.SKIN[3], hair: Art.HAIR[2], style: 'curls', band: 1 }];
const Thrower = {
  figs: {}, f: null, u: 20, x: 0, y: 0, ph: '', t: 0, hold: false, blend: new Float32Array(20),
  pt(x, y, z, o) { const u = Thrower.u; o[0] = Thrower.x + x * u; o[1] = Thrower.y - y * u * 0.5 - z * u * 0.86; o[2] = y - z * 0.2; o[3] = u; },
  tool(g, f, pt) { if (!Thrower.hold) return; const J = f.J, u = Thrower.u; pt(J[33] + f.dx * 0.14, J[34] + f.dy * 0.14, J[35] + f.dz * 0.05, TO); g.fillStyle = f.kit.disc; g.strokeStyle = Art.OUT; g.lineWidth = Math.max(1, u * 0.035); g.beginPath(); g.ellipse(TO[0], TO[1], u * 0.17, u * 0.09, 0, 0, TAU); g.fill(); g.stroke(); },
  draw(G, dt) {
    const P = G.P, ph = G.phase; if (ph === 'intro' || ph === 'holeend' || ph === 'over' || ph === 'idle' || ph === 'pick') { this.ph = ph; return; }
    const i = G.cur; let f = this.figs[P.color]; if (!f) { f = this.figs[P.color] = Art.person(LOOKS[COLORS.indexOf(P.color) & 3], { shirt: P.color, arm: P.color, shorts: '#3b3560', sock: '#fff4e0', shoe: '#fff6e6', trim: '#fff4e0', cap: '#fff4e0', disc: Art.shade(P.color, 0.25) }, 1); f.tool = this.tool; }
    if (this.ph !== ph || this.f !== f) { if (G.aiming()) { this.wx = P.x; this.wy = P.y; } this.ph = ph; this.f = f; this.t = 0.7; }
    this.hold = G.aiming(); const back = G.charge >= 0 ? chargeLevel(G.charge) : G.drag && G.drag.on ? G.pow : ph === 'cpu' && G.cpuS ? clamp((G.pt - G.cpuStart) / 1, 0, 1) : 0;
    if (this.hold) { const b = this.blend; for (let k = 0; k < 20; k++) b[k] = lerp(DPOSE.aim[k], DPOSE.back[k], back); f.pose = b; }
    else f.pose = ph === 'fly' ? (G.pt < 0.7 ? DPOSE.toss : DPOSE.look) : ph === 'caught' ? (P.str <= G.h.par ? Art.POSE.cheer : DPOSE.look) : ph === 'water' || ph === 'ob' ? Art.POSE.sad : DPOSE.look;
    proj(this.wx, this.wy); if (PX < -60 || PX > W + 60 || PY < -60 || PY > H + 90) return;
    this.u = Math.max(View.s, TH_MIN); this.x = PX - this.u * 0.35; this.y = PY + this.u * 0.12; f.h = Math.PI; Art.solve(f, Math.min(dt, 0.05), ph === 'fly' ? 26 : 12);
    Art.shadow(ctx, f, this.pt, 0.5, 0.45); Art.fig(ctx, f, this.pt);
  },
};
const TO = [0, 0, 0, 1];
// dust, leaves, spray and rings, in map metres
const Fx = Art.puffs(60), fxPt = (x, y, z, o) => { proj(x, y); o[0] = PX; o[1] = PY - z * View.s * HZ; o[2] = 0; o[3] = Math.max(View.s, 9); };

// ---------- the still part of the scene (woods, ground, shadows, trees), drawn for the current View onto any canvas w by h, res pixels per unit
function paint(g, h, w, hgt, res) {
  const V = View, u = 1 / 6; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < 4; i++) { dirToWorld((i & 1 ? w : 0) - V.e, (i & 2 ? hgt : 0) - V.f); x0 = Math.min(x0, WX); x1 = Math.max(x1, WX); y0 = Math.min(y0, WY); y1 = Math.max(y1, WY); }
  // the endless woods, only when the picture does not cover the canvas
  if (x0 < 7 - MARG || y0 < 7 - MARG || x1 > h.w + MARG - 7 || y1 > h.hgt + MARG - 7) { g.fillStyle = Trees.woods || Trees.wood(); g.setTransform(V.a * u * res, V.b * u * res, V.c * u * res, V.d * u * res, V.e * res, V.f * res); g.fillRect(x0 / u, y0 / u, (x1 - x0) / u, (y1 - y0) / u); }
  // the small copy when the canvas shows fewer pixels per metre than it has
  const lo = V.s * res < V.ppm / LO * 1.15, k = res / V.ppm * (lo ? art.width / artLo.width : 1);
  g.setTransform(V.a * k, V.b * k, V.c * k, V.d * k, res * (V.e + V.a * V.ax0 + V.c * V.ay0), res * (V.f + V.b * V.ax0 + V.d * V.ay0)); g.drawImage(lo ? artLo : art, 0, 0);
  g.setTransform(res, 0, 0, res, 0, 0); Trees.draw(g, w, hgt, res);
}
// painting takes far longer than a frame on a phone, so it is kept. At rest: one picture of the screen (pic). While a disc flies the camera does
// not turn, so the last picture is slid and scaled, and sharp tiles (TM metres square, along the screen's axes) go over it, one or two made a frame.
// While the camera turns: painted afresh at half resolution
const TM = 18, Still = {
  pic: null, hole: -1, ang: 0, s: 1, e: 0, f: 0, w: 0, h: 0, tiles: new Map(), pool: [], tkey: '', half: null,
  size(c, w, h) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d', { alpha: false }); },
  draw(h, flying) {
    const V = View; if (!this.pic) { this.pic = document.createElement('canvas'); this.half = document.createElement('canvas'); }
    const same = this.hole === h.id && this.w === W && this.h === H && Math.abs(wrapA(this.ang - V.ang)) < 0.004;
    if (!V.cam && !flying) {
      if (!same || this.s !== V.s || this.e !== V.e || this.f !== V.f) { paint(this.size(this.pic, cv.width, cv.height), h, W, H, DPR); this.hole = h.id; this.ang = V.ang; this.s = V.s; this.e = V.e; this.f = V.f; this.w = W; this.h = H; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.pic, 0, 0); return;
    }
    if (same && V.s > this.s * 0.98) {
      const k = V.s / this.s; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1b4540'; const x = (V.e - this.e * k) * DPR, y = (V.f - this.f * k) * DPR, w = cv.width * k, q = cv.height * k;
      if (x > 0 || y > 0 || x + w < cv.width || y + q < cv.height) ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(this.pic, x, y, w, q); this.sharp(h); return;
    }
    paint(this.size(this.half, Math.ceil(cv.width / 2), Math.ceil(cv.height / 2)), h, W, H, DPR / 2); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.half, 0, 0, cv.width, cv.height);
  },
  sharp(h) {
    const V = View, fs = flyScale(); if (V.s < fs * 0.55) return;
    const key = h.id + ' ' + this.ang + ' ' + fs + ' ' + DPR; if (key !== this.tkey) { for (const t of this.tiles.values()) this.pool.push(t); this.tiles.clear(); this.tkey = key; }
    const m = TM * V.s, x0 = Math.floor(-V.e / m), x1 = Math.floor((W - V.e) / m), y0 = Math.floor(-V.f / m), y1 = Math.floor((H - V.f) / m), n = Math.ceil(TM * fs * DPR); let made = 0; setScreen(ctx);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const id = x * 4096 + y; let t = this.tiles.get(id);
      if (!t) { if (made > 1) continue; made++; if (this.tiles.size > 60) { const [k, o] = this.tiles.entries().next().value; this.tiles.delete(k); this.pool.push(o); } t = this.pool.pop() || document.createElement('canvas'); this.bake(this.size(t, n, n), h, x, y, fs, n); this.tiles.set(id, t); }
      ctx.drawImage(t, x * m + V.e - 0.3, y * m + V.f - 0.3, m + 0.6, m + 0.6);
    }
  },
  bake(g, h, x, y, fs, n) {
    const V = View, k = fs / V.s, { a, b, c, d, e, f, s } = V; V.a *= k; V.b *= k; V.c *= k; V.d *= k; V.s = fs; V.e = -x * TM * fs; V.f = -y * TM * fs; paint(g, h, TM * fs, TM * fs, n / (TM * fs));
    V.a = a; V.b = b; V.c = c; V.d = d; V.e = e; V.f = f; V.s = s;
  },
};
const flyScale = () => clamp(Math.min(W, H) / 38, 5, 14);

// ---------- the live scene: the still part, then everything that moves
function drawScene(G, dt = 0) {
  const h = G.h, V = View;
  if (V.artId !== h.id) buildArt(h);
  Still.draw(h, G.phase === 'fly'); setScreen(ctx);
  const d = G.disc, playing = G.players.length > 0, aiming = playing && G.aiming();
  if (aiming) { proj(G.P.x, G.P.y); const r = Math.max(9, V.s * 0.9); ctx.strokeStyle = 'rgba(30,10,60,.35)'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.ellipse(PX, PY, r, r * 0.6, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = G.P.color; ctx.lineWidth = 2.5; ctx.stroke(); }
  for (let i = 0; i < G.players.length; i++) { const p = G.players[i]; if (i !== G.cur && !p.done && p.teed) drawDisc(p.x, p.y, 0, p.color, 0.85, 0, false); }
  // the live disc goes behind the basket when it is further up the screen. While aiming it is in the thrower's hand
  proj(h.bx, h.by); const basketY = PY;
  const showDisc = playing && !aiming && G.phase !== 'intro' && G.phase !== 'holeend' && d.state !== 1;
  proj(d.x, d.y); const behind = PY < basketY;
  if (playing && G.trN) drawTrail(G);
  if (aiming && SETTINGS.guide && (G.P.cpu < 0 || G.cpuS)) drawGuide(G.pv, G.pvN, SETTINGS.guide === 1);
  if (showDisc && behind) drawDisc(d.x, d.y, d.z, G.P.color, G.phase === 'water' ? 0.35 : 1, d.t * 0.18, true);
  drawBasket(h, playing && d.state === 1 && G.phase === 'caught' ? G.P.color : null, G.phase === 'caught' ? Math.exp(-G.pt * 4) * Math.sin(G.pt * 34) : 0);
  if (playing) Thrower.draw(G, dt);
  if (showDisc && !behind) drawDisc(d.x, d.y, d.z, G.P.color, G.phase === 'water' ? 0.35 : 1, d.t * 0.18, true);
  Fx.step(dt); Fx.draw(ctx, fxPt, 0.6);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(vig(), 0, 0); setScreen(ctx);
}
let vigC = null;
const vig = () => { if (!vigC || vigC.width !== cv.width || vigC.height !== cv.height) { vigC = vigC || document.createElement('canvas'); vigC.width = cv.width; vigC.height = cv.height; Art.vignette(vigC.getContext('2d'), cv.width, cv.height, 0.5, 0.52); } return vigC; };
// a disc: its shadow on the ground, then the disc lifted by its height: a dark rim, the lit top and a stamp that spins in flight
function drawDisc(x, y, z, col, a, spin, big) {
  proj(x, y); const s = View.s, rd = Math.max(big ? 6 : 5, DR * s * 1.6) * (1 + z * 0.05), sy = PY - z * s * HZ, e = 0.62;
  ctx.globalAlpha = a * 0.4; ctx.fillStyle = '#1e0a40'; ctx.beginPath(); ctx.ellipse(PX - z * s * 0.12, PY + rd * 0.25 + z * s * 0.06, rd * 0.95, rd * 0.55, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = a;
  ctx.fillStyle = Art.OUT; ctx.beginPath(); ctx.ellipse(PX, sy + rd * 0.16, rd + 1.3, rd * e + 1.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = Art.shade(col, -0.35); ctx.beginPath(); ctx.ellipse(PX, sy + rd * 0.18, rd, rd * e, 0, 0, TAU); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(PX, sy, rd, rd * e, 0, 0, TAU); ctx.fill();
  const c = Math.cos(spin) * rd * 0.62, q = Math.sin(spin) * rd * 0.62 * e; ctx.strokeStyle = 'rgba(255,250,235,.85)'; ctx.lineWidth = Math.max(1.2, rd * 0.16); ctx.beginPath(); ctx.moveTo(PX - c, sy - q); ctx.lineTo(PX + c, sy + q); ctx.stroke();
  ctx.lineWidth = Math.max(1, rd * 0.1); ctx.beginPath(); ctx.ellipse(PX, sy, rd * 0.86, rd * 0.86 * e, 0, -1.3, 0.3); ctx.stroke(); ctx.globalAlpha = 1;
}
// the basket stands up the screen whatever the camera's turn. It is drawn at least 19 px per metre so it stays visible zoomed out. sway: the chains
function drawBasket(h, caughtCol, sway) {
  proj(h.bx, h.by);
  // zk turns a height in metres into screen pixels above the base
  const u = Math.max(View.s, 19), x = PX, y = PY, zk = u * 0.86, S = Art.shade, w = u * 0.36, el = (cy, rx, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, cy, rx, rx * 0.34, 0, 0, TAU); ctx.fill(); }, line = (x0, y0, x1, y1, lw, c) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  ctx.lineCap = 'round'; line(x, y, x - u * 0.62, y + u * 0.5, u * 0.16, 'rgba(26,8,60,.38)'); ctx.fillStyle = 'rgba(26,8,60,.38)'; ctx.beginPath(); ctx.ellipse(x - u * 0.62, y + u * 0.5, w, w * 0.55, -0.7, 0, TAU); ctx.fill();
  const pw = Math.max(2.4, u * 0.075), ty = y - 0.55 * zk, tb = ty - 0.24 * zk, hy = y - 1.4 * zk;
  line(x, y, x, hy, pw + 2.4, Art.OUT); line(x, y, x, hy, pw, '#8f8a9e'); line(x + pw * 0.2, y, x + pw * 0.2, hy, pw * 0.35, '#efe8ea');
  // the tray: a wire drum, with a caught disc in it
  ctx.fillStyle = Art.OUT; ctx.beginPath(); ctx.ellipse(x, ty, w + 1.4, w * 0.34 + 1.4, 0, 0, Math.PI); ctx.lineTo(x - w - 1.4, tb); ctx.ellipse(x, tb, w + 1.4, w * 0.34 + 1.4, 0, Math.PI, TAU); ctx.fill();
  el(tb, w, '#4a4258'); if (caughtCol) { ctx.fillStyle = caughtCol; ctx.beginPath(); ctx.ellipse(x + u * 0.08, tb + u * 0.03, u * 0.19, u * 0.075, 0.2, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.fillStyle = 'rgba(176,170,190,.9)'; ctx.beginPath(); ctx.ellipse(x, ty, w, w * 0.34, 0, 0, Math.PI); ctx.lineTo(x - w, tb); ctx.ellipse(x, tb, w, w * 0.34, 0, Math.PI, 0, true); ctx.fill();
  for (let i = 0; i < 7; i++) { const a = (i + 0.5) * Math.PI / 7, c = Math.cos(a) * w, q = Math.sin(a) * w * 0.34; line(x + c, tb + q, x + c, ty + q, Math.max(0.8, u * 0.022), 'rgba(50,34,70,.6)'); } ctx.strokeStyle = '#fbf6f2'; ctx.lineWidth = Math.max(1, u * 0.04); ctx.beginPath(); ctx.ellipse(x, tb, w, w * 0.34, 0, 0, Math.PI); ctx.stroke();
  // chains hang from the top band to the pole, in two rings
  for (const [c, m, lw] of [['#77708a', 1, 0.04], ['#f6f1f2', 0.66, 0.032]]) { ctx.strokeStyle = c; ctx.lineWidth = Math.max(1, u * lw); ctx.beginPath(); for (let i = -3; i <= 3; i++) { const e = i / 3 * u * 0.27 * m; ctx.moveTo(x + e, hy + u * 0.04); ctx.quadraticCurveTo(x + e * 0.8 + sway * u * 0.12, (hy + tb) / 2 + u * 0.08, x + e * 0.2, tb - u * 0.02); } ctx.stroke(); }
  el(hy + u * 0.06, u * 0.32 + 1.4, Art.OUT); el(hy + u * 0.05, u * 0.32, '#c25a1c'); ctx.fillStyle = '#ff8a3d'; ctx.fillRect(x - u * 0.32, hy - u * 0.03, u * 0.64, u * 0.08); el(hy - u * 0.03, u * 0.32, '#ffb066'); el(hy - u * 0.035, u * 0.2, '#ff8a3d');
  // a pennant, so the target is found at a glance
  const fy = hy - u * 0.5; line(x, hy - u * 0.03, x, fy, pw * 0.7 + 1.6, Art.OUT); line(x, hy - u * 0.03, x, fy, pw * 0.6, '#efe8ea'); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = Art.OUT; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x + u * 0.5, fy + u * 0.13); ctx.lineTo(x, fy + u * 0.28); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.lineCap = 'butt';
}
// dots along the guide, lifted by height, spaced about 10 px apart on screen. short shows the first 40% of the flight
function drawGuide(pv, n, short) {
  const last = short ? Math.max(2, Math.ceil(n * 0.4)) : n;
  let acc = 99, lx = 0, ly = 0;
  ctx.fillStyle = '#fff8dc';
  for (let i = 0; i < last; i++) {
    proj(pv[i * 3], pv[i * 3 + 1]); const sx = PX, sy = PY - pv[i * 3 + 2] * View.s * HZ;
    if (i) acc += Math.hypot(sx - lx, sy - ly);
    lx = sx; ly = sy;
    if (acc < 10) continue;
    acc = 0; ctx.globalAlpha = 1 - 0.45 * i / last; ctx.fillStyle = 'rgba(30,10,60,.5)'; ctx.beginPath(); ctx.arc(sx - 0.6, sy + 1.2, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!short && n > 1) {
    proj(pv[(n - 1) * 3], pv[(n - 1) * 3 + 1]);
    ctx.strokeStyle = 'rgba(255,248,220,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(PX, PY, 9, 5, 0, 0, TAU); ctx.stroke();
  }
}
// the flight so far: fading dots at the disc's height
function drawTrail(G) {
  const T = G.trail, n = G.trN, N = TRAIL_N;
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < n; k++) {
    const i = (G.trI - n + k + N) % N;
    proj(T[i * 3], T[i * 3 + 1]);
    ctx.globalAlpha = 0.06 + 0.5 * k / n; ctx.beginPath(); ctx.arc(PX, PY - T[i * 3 + 2] * View.s * HZ, 1 + 2.6 * k / n, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function fitText(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
// one chip per player: colour, name, total vs par, throws on this hole
function drawChips(G) {
  const ps = G.players, n = ps.length, compact = compactUI(), gap = 6, ch = 40;
  const x0 = compact ? 10 : 150, area = compact ? W - 70 : W - 250, y = compact ? 30 : 8;
  const cw = Math.min(200, (area - (n - 1) * gap) / n), sx = x0 + (area - (cw * n + gap * (n - 1))) / 2;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const p = ps[i], x = sx + i * (cw + gap), cur = i === G.cur && G.phase !== 'over', ink = cur ? '#1a1030' : '#f4f1ff';
    Art.plate(ctx, x, y, cw, ch, p.color, 7, cur ? '#ffd23f' : '#16183a');
    ctx.textAlign = 'left'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(fitText(p.name, cw - 54), x + 13, y + 14);
    const t = cardTotal(p.card), played = p.card.some(v => v != null);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = cur ? '#3a3050' : '#aeb2e6';
    ctx.fillText(played ? `Total ${t} (${relText(t - cardPar(p.card))})` : 'Total -', x + 13, y + 29);
    ctx.textAlign = 'right'; ctx.font = `900 20px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(p.str ? String(p.str) : '·', x + cw - 10, y + 20);
  }
}
function drawHoleInfo(G, dist) {
  const h = G.h, compact = compactUI(), dtxt = dist == null ? '' : ` · ${Math.round(dist)} m`;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#f4f1ff';
  if (compact) { ctx.font = `700 12px ${FONT}`; Art.plate(ctx, 4, 3, W - 58, 22, null, 6); ctx.fillStyle = '#f4f1ff'; ctx.fillText(fitText(`Hole ${G.hole + 1}/${HOLE_COUNT} · ${h.name} · Par ${h.par}${dtxt}`, W - 70), 10, 14); }
  else {
    Art.plate(ctx, 6, 6, 142, 50, '#ffd23f', 7); ctx.fillStyle = '#ffd23f'; ctx.font = `italic 900 14px ${FONT}`; ctx.fillText(`HOLE ${G.hole + 1} / ${HOLE_COUNT}`, 19, 17);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = '#aeb2e6'; ctx.fillText(fitText(`Par ${h.par} · Limit ${strokeLimit(h.par)}${dtxt}`, 124), 19, 33);
    ctx.fillText(fitText(h.name, 124), 19, 47);
  }
}
// the wind as an arrow turned with the camera, under the pause button
function drawWind(h) {
  const x = W - 38, y = compactUI() ? 104 : 88, sp = Math.hypot(h.wx, h.wy);
  ctx.fillStyle = 'rgba(10,6,30,.32)'; ctx.beginPath(); ctx.arc(x, y + 3, 25, 0, TAU); ctx.fill(); ctx.fillStyle = '#16183a'; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.fill(); ctx.strokeStyle = '#3a3f7a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4f1ff';
  if (sp < 0.2) { ctx.font = `700 11px ${FONT}`; ctx.fillText('Calm', x, y); return; }
  let sx = View.a * h.wx + View.c * h.wy, sy = View.b * h.wx + View.d * h.wy; const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l;
  ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - sx * 13, y - sy * 13); ctx.lineTo(x + sx * 13, y + sy * 13); ctx.stroke();
  ctx.fillStyle = '#9fe0ff'; ctx.beginPath(); ctx.moveTo(x + sx * 16, y + sy * 16); ctx.lineTo(x + sx * 6 - sy * 7, y + sy * 6 + sx * 7); ctx.lineTo(x + sx * 6 + sy * 7, y + sy * 6 - sx * 7); ctx.closePath(); ctx.fill();
  ctx.lineCap = 'butt';
  ctx.font = `700 11px ${FONT}`; ctx.fillStyle = '#f4f1ff'; Art.txt(ctx, `${sp.toFixed(1)} m/s`, x, y + 36, 12, '#f4f1ff', 'center', false, 700);
}
// mark (0 to 1, or -1 for none) is a white tick: the power to release at
function meter(x, y, w, hgt, v, label, col, mark = -1) {
  Art.plate(ctx, x - 6, y - 22, w + 12, hgt + 30, null, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = col; rr(x, y, Math.max(hgt, w * v), hgt, hgt / 2); ctx.fill();
  if (mark >= 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + w * mark - 1.5, y - 4, 3, hgt + 8); }
  ctx.fillStyle = '#f4f1ff'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
// curve from -1 (left) to 1 (right): a bar that grows from the middle
function curveMeter(x, y, w, hgt, c, putt) {
  Art.plate(ctx, x - 6, y - 22, w + 12, hgt + 30, null, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  const m = x + w / 2, e = m + c * w / 2;
  ctx.fillStyle = putt ? 'rgba(159,224,255,0.4)' : '#9fe0ff'; ctx.fillRect(Math.min(m, e), y, Math.max(2, Math.abs(e - m)), hgt);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(m - 1, y - 2, 2, hgt + 4);
  const lab = Math.abs(c) < 0.01 ? 'Straight' : `${c < 0 ? 'Left' : 'Right'} ${Math.round(Math.abs(c) * 100)}%`;
  ctx.fillStyle = '#f4f1ff'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(putt ? `Curve ${lab} (weak)` : `Curve ${lab}`, x, y - 11);
}
function banner(text, sub, t, col) { Art.banner(ctx, W, H, text, sub, t, col, 1, 0.4); }
// on a middling width it moves right, clear of the two meters
function prompt(text) { const l = compactUI() || W > 1080 ? 0 : 352; ctx.save(); ctx.translate(l, 0); Art.prompt(ctx, W - l, text, H - 30, l ? 14 : 0); ctx.restore(); }
function star(x, y, r1, r2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / 5; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}
// confetti for a good hole, and drops for a splash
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
