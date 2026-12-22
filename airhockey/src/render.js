// render.js: the table (drawn once per resize into an offscreen layer), sprites, puck trail, sparks and HUD
// View holds a 2x3 matrix from metres to CSS pixels. On a tall screen the table turns so side 0 sits at the bottom

let cv, ctx, W = 0, H = 0, DPR = 1, layer = null, lctx = null;
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and unproj() / dirToWorld()
const View = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, s: 1, rot: false, dirty: true, spr: null, fScore: '', fName: '' };
const FONT = 'Rubik, system-ui, sans-serif';
const COL = ['#23b9f2', '#ff4f92'], RGB = ['35,185,242', '255,79,146'];
const FRAME = 0.06, SIDE = 0.075; // rail width outside the playing surface, and how much of the table's side shows below it
const NUM = Array.from({ length: 11 }, (_, i) => String(i));
const SCORE_COL = ['rgba(18,104,168,0.3)', 'rgba(190,34,100,0.3)'];

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); layer = document.createElement('canvas'); lctx = layer.getContext('2d');
  resize(); addEventListener('resize', resize);
}
function resize() {
  const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr;
  layer.width = cv.width; layer.height = cv.height;
  layout(); buildLayer(); buildSprites(); View.dirty = true;
}
// fit the table with its rails between the pause button above and a small margin below
function layout() {
  const top = 56, bot = 14, side = 12, ex = HL + FRAME, ey = HW + FRAME;
  const aw = Math.max(60, W - side * 2), ah = Math.max(60, H - top - bot), rot = H > W;
  const s = rot ? Math.min(aw / (2 * ey), ah / (2 * ex + SIDE)) : Math.min(aw / (2 * ex), ah / (2 * ey + SIDE));
  const cx = side + aw / 2, cy = top + (ah - SIDE * s) / 2;
  View.s = s; View.rot = rot;
  if (!rot) { View.a = s; View.b = 0; View.c = 0; View.d = s; }
  else { View.a = 0; View.b = -s; View.c = s; View.d = 0; }
  View.e = cx; View.f = cy;
  View.fScore = `italic 900 ${Math.round(s * 0.28)}px ${FONT}`;
}
function proj(x, y) { PX = View.a * x + View.c * y + View.e; PY = View.b * x + View.d * y + View.f; }
function unproj(sx, sy) {
  const det = View.a * View.d - View.b * View.c, u = sx - View.e, v = sy - View.f;
  WX = (View.d * u - View.c * v) / det; WY = (-View.b * u + View.a * v) / det;
}
function dirToWorld(dx, dy) {
  const det = View.a * View.d - View.b * View.c;
  WX = (View.d * dx - View.c * dy) / det; WY = (-View.b * dx + View.a * dy) / det;
}
const setWorld = g => g.setTransform(DPR * View.a, DPR * View.b, DPR * View.c, DPR * View.d, DPR * View.e, DPR * View.f);
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);
function rrect(g, x0, y0, x1, y1, r) {
  g.beginPath(); g.moveTo(x0 + r, y0); g.arcTo(x1, y0, x1, y1, r); g.arcTo(x1, y1, x0, y1, r); g.arcTo(x0, y1, x0, y0, r); g.arcTo(x0, y0, x1, y0, r); g.closePath();
}

// ---------- the static table, standing in an arcade at night. Baked once per size with the kit (shared/art.js)
function buildLayer() {
  const g = lctx, r = Art.rng(21), n1 = Art.noise(4), n2 = Art.noise(9), s = View.s, S = Art.shade;
  setScreen(g); g.lineJoin = g.lineCap = 'round';
  // carpet: dark violet with scattered confetti shapes, brighter under the lamp
  g.fillStyle = Art.grad(g, 0, H, W, 0, '#1a0f33', '#2a1850', '#3a2068'); g.fillRect(0, 0, W, H);
  const cell = Math.max(34, s * 0.12); for (let y = 0; y < H + cell; y += cell) for (let x = 0; x < W + cell; x += cell) {
    const px = x + (r() - 0.5) * cell * 0.7, py = y + (r() - 0.5) * cell * 0.7, q = cell * (0.1 + r() * 0.1), k = r() * 4 | 0; g.save(); g.translate(px, py); g.rotate(r() * TAU); g.globalAlpha = 0.5; g.strokeStyle = g.fillStyle = ['#ff5a92', '#23b9f2', '#ffc24a', '#7a4be0'][r() * 4 | 0]; g.lineWidth = q * 0.34;
    g.beginPath(); if (k === 0) g.arc(0, 0, q, 0, Math.PI * 1.1); else if (k === 1) { g.moveTo(-q * 1.4, 0); g.lineTo(-q * 0.5, -q); g.lineTo(q * 0.4, 0); g.lineTo(q * 1.3, -q); } else if (k === 2) { g.moveTo(0, -q); g.lineTo(q, q * 0.8); g.lineTo(-q, q * 0.8); g.closePath(); } if (k === 3) { g.arc(0, 0, q * 0.4, 0, TAU); g.fill(); } else g.stroke(); g.restore();
  }
  Art.grain(g, 0, 0, W, H, 2, (x, y) => n2(x / 3, y / 3) - 0.5 + (n1(x / 80, y / 80) - 0.5) * 0.6, '#ffb0e0', '#0a0420', 0.22);
  // arcade cabinets along the back wall, their screens lighting the floor
  const mw = Math.max(58, Math.min(96, W / 9)); for (let x = mw * 0.2, i = 0; x < W; x += mw * 1.12, i++) {
    const c = ['#ff5a92', '#ffc24a', '#4ad9e8', '#8a6bff', '#6fe08a'][i * 3 % 5], h = 46; Art.glow(g, x + mw / 2, h + 8, mw * 1.1, c, 0.42); g.fillStyle = '#140a28'; g.fillRect(x, -4, mw, h); g.fillStyle = S(c, -0.5); g.fillRect(x + mw * 0.86, -4, mw * 0.14, h); g.fillStyle = Art.grad(g, 0, 0, 0, 24, S(c, 0.5), c); Art.rr(g, x + mw * 0.12, -6, mw * 0.68, 29, 4); g.fill();
    g.fillStyle = 'rgba(30,10,60,.7)'; for (let k = 0; k < 5; k++) g.fillRect(x + mw * (0.18 + r() * 0.5), r() * 18, mw * 0.08, 4); g.fillStyle = '#2c1a4a'; g.fillRect(x + mw * 0.04, 28, mw * 0.84, 10); for (let k = 0; k < 4; k++) { g.fillStyle = ['#ff5a72', '#ffd23f', '#6fe08a', '#fff'][k]; g.beginPath(); g.arc(x + mw * (0.22 + k * 0.17), 33, 2.4, 0, TAU); g.fill(); }
  }
  // the table: long shadow, side with a light strip, then the top
  const ex = (View.rot ? HW : HL) + FRAME, ey = (View.rot ? HL : HW) + FRAME, X0 = View.e - ex * s, X1 = View.e + ex * s, Y0 = View.f - ey * s, Y1 = View.f + ey * s, rad = (CR + FRAME) * s, d = SIDE * s, box = (dx, dy, m = 0) => Art.rr(g, X0 + dx + m, Y0 + dy + m, X1 - X0 - m * 2, Y1 - Y0 - m * 2, rad - m);
  g.save(); g.filter = `blur(${s * 0.03 * DPR}px)`; g.fillStyle = 'rgba(8,2,26,.75)'; box(-s * 0.07, d + s * 0.07); g.fill(); g.restore();
  g.fillStyle = '#1c1030'; box(0, d); g.fill(); for (let i = Math.ceil(d); i >= 0; i--) { const f = i / d; g.fillStyle = f > 0.78 ? '#26143c' : f > 0.5 ? '#6e3b36' : f > 0.42 ? '#ffce7a' : '#8a4c40'; box(0, i); g.fill(); }
  g.fillStyle = Art.grad(g, X0, 0, X1, 0, 'rgba(20,6,50,.5)', 'rgba(0,0,0,0)', 'rgba(255,220,170,.12)'); g.fillRect(X0, Y1 - rad * 0.2, X1 - X0, d + rad * 0.2);
  // the rail: brushed metal over dark enamel, lit from the upper right
  g.fillStyle = Art.grad(g, X0, Y1, X1, Y0, '#4a3f78', '#8d86b8', '#e9e4f4'); box(0, 0); g.fill(); g.fillStyle = Art.grad(g, X0, Y1, X1, Y0, '#241a4a', '#33286a', '#4b3d8c'); box(0, 0, s * 0.008); g.fill();
  // bolts round the rail
  for (let i = 0; i < 2; i++) for (const q of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) { proj(q * HL, (i ? 1 : -1) * (HW + FRAME * 0.55)); g.fillStyle = 'rgba(10,2,30,.6)'; g.beginPath(); g.arc(PX - 1, PY + 1.5, s * 0.0085, 0, TAU); g.fill(); g.fillStyle = '#c9c3e0'; g.beginPath(); g.arc(PX, PY, s * 0.0075, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(PX + s * 0.002, PY - s * 0.002, s * 0.003, 0, TAU); g.fill(); }
  // the playing surface: a pale polished board printed with a sweep of each player's colour
  setWorld(g); const surf = () => rrect(g, -HL, -HW, HL, HW, CR); g.fillStyle = '#e9f1f6'; surf(); g.fill(); g.save(); surf(); g.clip();
  for (let q = 0; q < 2; q++) { const d = q ? 1 : -1; for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(${RGB[q]},${0.1 + i * 0.05})`; g.beginPath(); g.moveTo(d * (0.12 + i * 0.17), -HW); g.bezierCurveTo(d * (0.42 + i * 0.16), -0.2, d * (0.02 + i * 0.19), 0.2, d * (0.3 + i * 0.17), HW); g.lineTo(d * HL, HW); g.lineTo(d * HL, -HW); g.fill(); } }
  setScreen(g); Art.grain(g, X0, Y0, X1 - X0, Y1 - Y0, 2, (x, y) => (n1(x / 120, y / 90) - 0.5) * 0.5 + (n2(x / 1.7, y / 26) - 0.5) * 0.4, '#ffffff', '#40206a', 0.13); setWorld(g);
  // air holes: a dark dot with a lit lower lip
  for (let x = -HL + 0.05; x < HL - 0.03; x += 0.05) for (let y = -HW + 0.05; y < HW - 0.03; y += 0.0525) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x, y + 0.0014, 0.0038, 0, TAU); g.fill(); g.fillStyle = 'rgba(50,30,96,.5)'; g.beginPath(); g.arc(x, y, 0.0033, 0, TAU); g.fill(); }
  // markings
  const line = (c, w, f) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); f(); g.stroke(); };
  line('#e8394f', 0.014, () => { g.moveTo(0, -HW); g.lineTo(0, HW); }); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(0, 0, 0.16, 0, TAU); g.fill(); line('#e8394f', 0.012, () => g.arc(0, 0, 0.16, 0, TAU)); line('rgba(232,57,79,.4)', 0.004, () => g.arc(0, 0, 0.145, 0, TAU));
  g.fillStyle = '#e8394f'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - (View.rot ? 0 : Math.PI / 2), q = i % 2 ? 0.03 : 0.072; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill();
  for (let q = 0; q < 2; q++) { const d = q ? 1 : -1, c = S(COL[q], -0.25); g.fillStyle = `rgba(${RGB[q]},.25)`; g.beginPath(); g.arc(d * HL, 0, 0.24, 0, TAU); g.fill(); line(c, 0.01, () => g.arc(d * HL, 0, 0.24, 0, TAU)); for (const y of [-0.3, 0.3]) { line(c, 0.007, () => g.arc(d * HL * 0.55, y, 0.05, 0, TAU)); g.fillStyle = c; g.beginPath(); g.arc(d * HL * 0.55, y, 0.012, 0, TAU); g.fill(); } }
  // lamp light: a soft pool, two long reflections, the shadow of the rail on the sunny side
  setScreen(g); const gx = lerp(X0, X1, 0.64), gy = lerp(Y0, Y1, 0.36); Art.glow(g, gx, gy, Math.max(X1 - X0, Y1 - Y0) * 0.5, '#fffdf0', 0.5); g.save(); g.translate(gx, gy); g.rotate(-0.42); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-s * 0.5, -s * 1.6, s * 0.12, s * 3.2); g.fillRect(-s * 0.33, -s * 1.6, s * 0.035, s * 3.2); g.restore();
  g.fillStyle = Art.grad(g, X0, Y1, X1, Y0, 'rgba(50,16,110,.34)', 'rgba(50,16,110,.06)', 'rgba(0,0,0,0)'); g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  const sh = s * 0.028; for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(40,14,90,.2)'; g.beginPath(); g.rect(X0 - 50, Y0 - 50, X1 - X0 + 100, Y1 - Y0 + 100); const m = FRAME * s, o = sh * (1 - i * 0.3); g.roundRect(X0 + m - o, Y0 + m + o, X1 - X0 - m * 2, Y1 - Y0 - m * 2, CR * s); g.fill('evenodd'); } g.restore();
  // the cushion: a coloured strip in each half with a glow and a bright core, and the metal lip
  setWorld(g); for (let q = 0; q < 2; q++) { g.save(); g.beginPath(); g.rect(q ? 0 : -HL - 1, -HW - 1, HL + 1, 2 * HW + 2); g.clip(); const e = 0.011; for (const [c, w] of [['#1a0f38', 0.034], [S(COL[q], -0.35), 0.024], [COL[q], 0.017], [S(COL[q], 0.65), 0.005]]) { rrect(g, -HL - e, -HW - e, HL + e, HW + e, CR + e); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } g.restore(); }
  // goal slots through the end rails, with a drop inside
  for (let q = 0; q < 2; q++) { const d = q ? 1 : -1, x = q ? HL - 0.001 : -HL - FRAME, w = FRAME + 0.001; g.fillStyle = '#0c0618'; g.fillRect(x, -GW, w, 2 * GW); g.fillStyle = `rgba(${RGB[q]},.4)`; g.fillRect(d * (HL + FRAME * 0.62) - 0.012, -GW + 0.01, 0.024, 2 * GW - 0.02); g.fillStyle = S(COL[q], 0.3); g.fillRect(d * (HL + FRAME) - (q ? 0.009 : 0), -GW, 0.009, 2 * GW); for (const y of [-GW, GW]) { g.fillStyle = '#efeaf8'; g.beginPath(); g.arc(d * (HL + 0.006), y, 0.013, 0, TAU); g.fill(); g.fillStyle = '#6a5f96'; g.beginPath(); g.arc(d * (HL + 0.006), y, 0.006, 0, TAU); g.fill(); } }
  setScreen(g); Art.vignette(g, W, H, 0.55, 0.52);
}

// ---------- sprites, built in device pixels once per resize
function sprite(r, draw) {
  const pad = Math.ceil(r * 0.9) + 2, n = Math.ceil(r * 2) + pad * 2, c = document.createElement('canvas');
  c.width = c.height = n; const g = c.getContext('2d'); g.translate(n / 2, n / 2); draw(g, r); return c;
}
function glow(r, rgb) {
  return sprite(r, (g, r) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(${rgb},0.9)`); gr.addColorStop(0.4, `rgba(${rgb},0.35)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); });
}
function buildSprites() {
  const S = View.s * DPR;
  // a mallet seen from above: its shadow, the base with a lit rim, a dished ring and the round grip standing up from it
  const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, ink = r => Math.max(1.5, r * 0.055);
  const mallet = s => sprite(MR * S, (g, r) => {
    const c = COL[s], D = Art.shade; g.save(); g.filter = `blur(${r * 0.07}px)`; g.fillStyle = 'rgba(40,14,80,.42)'; g.beginPath(); g.ellipse(-r * 0.24, r * 0.24, r * 1.06, r * 0.98, -0.78, 0, TAU); g.fill(); g.restore();
    disc(g, 0, 0, r, Art.OUT); disc(g, 0, 0, r - ink(r), Art.grad(g, -r, r, r, -r, D(c, -0.5), c, D(c, 0.45))); disc(g, 0, 0, r * 0.77, Art.grad(g, -r, r, r, -r, D(c, 0.2), D(c, -0.25), D(c, -0.5)));
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(0, 0, r * 0.88, -1.4, -0.1); g.stroke();
    // the grip, taller than the base so shifted up the screen, with its own shadow in the dish
    disc(g, -r * 0.16, r * 0.16, r * 0.45, 'rgba(30,8,70,.45)'); disc(g, 0, -r * 0.03, r * 0.47, Art.OUT); disc(g, 0, -r * 0.03, r * 0.47 - ink(r), D(c, -0.38)); disc(g, 0, -r * 0.12, r * 0.42, Art.grad(g, -r * 0.4, r * 0.3, r * 0.4, -r * 0.5, D(c, -0.15), D(c, 0.2), D(c, 0.75)));
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(r * 0.15, -r * 0.29, r * 0.12, r * 0.075, 0.6, 0, TAU); g.fill();
  });
  View.spr = {
    m: [mallet(0), mallet(1)],
    puck: sprite(PR * S, (g, r) => {
      g.save(); g.filter = `blur(${r * 0.07}px)`; g.fillStyle = 'rgba(40,14,80,.42)'; g.beginPath(); g.arc(-r * 0.2, r * 0.22, r, 0, TAU); g.fill(); g.restore();
      disc(g, 0, 0, r, Art.OUT); disc(g, 0, 0, r - ink(r), Art.grad(g, -r, r, r, -r, '#d9791c', '#ffc22e', '#fff0a0')); disc(g, 0, 0, r * 0.72, '#7a3414'); disc(g, r * 0.02, -r * 0.03, r * 0.68, Art.grad(g, -r, r, r, -r, '#ffd650', '#ffb524'));
      g.fillStyle = '#7a3414'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = r * (i % 2 ? 0.19 : 0.46); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = r * 0.09; g.beginPath(); g.arc(0, 0, r * 0.83, -1.3, -0.25); g.stroke();
    }),
    trail: glow(PR * S * 1.3, '255,150,40'),
    spark: [glow(PR * S * 0.55, RGB[0]), glow(PR * S * 0.55, RGB[1]), glow(PR * S * 0.55, '255,170,60')],
  };
}
// draws a device-pixel sprite centred on the world point x, y, optionally scaled
function blit(spr, x, y, k = 1) {
  proj(x, y); const w = spr.width * k;
  if (k === 1) ctx.drawImage(spr, PX * DPR - w / 2, PY * DPR - w / 2);
  else ctx.drawImage(spr, PX * DPR - w / 2, PY * DPR - w / 2, w, w);
}

// ---------- effects: a fixed pool of sparks and a ring of recent puck positions (no allocation per frame)
const Fx = {
  N: 48, sx: new Float32Array(48), sy: new Float32Array(48), vx: new Float32Array(48), vy: new Float32Array(48), life: new Float32Array(48), col: new Uint8Array(48), alive: 0, next: 0,
  T: 12, tx: new Float32Array(12), ty: new Float32Array(12), tn: 0, ti: 0,
  burst(x, y, n, c, sp) {
    if (!SETTINGS.fx) return;
    for (let i = 0; i < n; i++) {
      const j = this.next; this.next = (j + 1) % this.N; const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7);
      if (this.life[j] <= 0) this.alive++;
      this.sx[j] = x; this.sy[j] = y; this.vx[j] = Math.cos(a) * v; this.vy[j] = Math.sin(a) * v; this.life[j] = 0.25 + Math.random() * 0.2; this.col[j] = c;
    }
  },
  trail(x, y) { if (!SETTINGS.fx) return; this.tx[this.ti] = x; this.ty[this.ti] = y; this.ti = (this.ti + 1) % this.T; if (this.tn < this.T) this.tn++; },
  clearTrail() { this.tn = 0; },
  clear() { this.life.fill(0); this.alive = 0; this.tn = 0; },
  update(dt) {
    if (!this.alive) return;
    let n = 0; const k = Math.exp(-6 * dt);
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; this.sx[i] += this.vx[i] * dt; this.sy[i] += this.vy[i] * dt; this.vx[i] *= k; this.vy[i] *= k;
      if (this.life[i] > 0) n++;
    }
    this.alive = n;
  },
  draw() {
    const S = View.spr;
    for (let i = 0; i < this.tn; i++) {
      const j = (this.ti - this.tn + i + this.T) % this.T, f = (i + 1) / (this.tn + 1);
      ctx.globalAlpha = f * 0.6; blit(S.trail, this.tx[j], this.ty[j], 0.4 + f * 0.6);
    }
    for (let i = 0; i < this.N; i++) { if (this.life[i] <= 0) continue; ctx.globalAlpha = clamp(this.life[i] * 3, 0, 1); blit(S.spark[this.col[i]], this.sx[i], this.sy[i]); }
    ctx.globalAlpha = 1;
  },
};

// ---------- one frame of the table. G: Game from ui.js, a: interpolation between the last two steps
function drawScene(G, a) {
  const M = G.M, S = View.spr;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(layer, 0, 0);
  // the score is printed on the table, one number in each half
  setScreen(ctx); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let s = 0; s < 2; s++) {
    proj((s ? 1 : -1) * HL * 0.55, 0);
    ctx.font = View.fScore; ctx.fillStyle = SCORE_COL[s]; ctx.fillText(NUM[Math.min(10, M.score[s])], PX, PY);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  Fx.draw();
  for (let s = 0; s < 2; s++) { const m = M.m[s]; blit(S.m[s], lerp(m.ox, m.x, a), lerp(m.oy, m.y, a)); }
  const p = M.p;
  if (p.on) blit(S.puck, lerp(p.ox, p.x, a), lerp(p.oy, p.y, a));
  if (G.flash > 0) { ctx.globalAlpha = G.flash * 0.34; ctx.fillStyle = COL[G.flashCol]; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1; }
}

// ---------- HUD helpers, in CSS pixels
function banner(text, sub, t, col) { setScreen(ctx); Art.banner(ctx, W, H, text, sub, t, col, 1, 0.45); }
// the scoreboard over the table: each player's colour and name either side of the two scores
function scoreboard(G) {
  setScreen(ctx); const w = Math.min(460, W - 128), h = 36, x = W / 2 - w / 2, y = 10, b = 40, m = W / 2, fs = W < 600 ? 12 : 15;
  Art.plate(ctx, x, y, w, h, null, 7); ctx.fillStyle = COL[0]; ctx.fillRect(x, y + 4, 5, h - 8); ctx.fillStyle = COL[1]; ctx.fillRect(x + w - 5, y + 4, 5, h - 8);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(m - b, y, b * 2, h); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(m - b, y, b * 2, h * 0.45); ctx.fillStyle = 'rgba(60,20,40,.35)'; ctx.fillRect(m - 1, y + 7, 2, h - 14);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = '#1a1030'; ctx.font = `900 24px ${FONT}`; ctx.fillText(NUM[Math.min(10, G.M.score[0])], m - b / 2, y + h / 2 + 1); ctx.fillText(NUM[Math.min(10, G.M.score[1])], m + b / 2, y + h / 2 + 1);
  ctx.fillStyle = '#f4f1ff'; ctx.font = `800 ${fs}px ${FONT}`; const c = (w / 2 - b) / 2 + 2; ctx.fillText(G.names[0], x + c, y + h / 2 + 1, c * 2 - 14); ctx.fillText(G.names[1], x + w - c, y + h / 2 + 1, c * 2 - 14);
}
function pill(text, x, y, bg, fg) {
  setScreen(ctx); ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = bg; rrect(ctx, x - w / 2, y - 16, x + w / 2, y + 16, 16); ctx.fill();
  ctx.fillStyle = fg; ctx.fillText(text, x, y);
}
