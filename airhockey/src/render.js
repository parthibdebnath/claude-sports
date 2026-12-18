// render.js: the table (drawn once per resize into an offscreen layer), sprites, puck trail, sparks and HUD
// View holds a 2x3 matrix from metres to CSS pixels. On a tall screen the table turns so side 0 sits at the bottom

let cv, ctx, W = 0, H = 0, DPR = 1, layer = null, lctx = null;
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and unproj() / dirToWorld()
const View = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, s: 1, rot: false, dirty: true, spr: null, fScore: '', fName: '' };
const FONT = 'Rubik, system-ui, sans-serif';
const COL = ['#3df2ff', '#ff4fd8'], RGB = ['61,242,255', '255,79,216'];
const FRAME = 0.06; // rail width outside the playing surface
const NUM = Array.from({ length: 11 }, (_, i) => String(i));
const SCORE_COL = RGB.map(c => `rgba(${c},0.2)`), NAME_COL = RGB.map(c => `rgba(${c},0.55)`);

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
  const s = rot ? Math.min(aw / (2 * ey), ah / (2 * ex)) : Math.min(aw / (2 * ex), ah / (2 * ey));
  const cx = side + aw / 2, cy = top + ah / 2;
  View.s = s; View.rot = rot;
  if (!rot) { View.a = s; View.b = 0; View.c = 0; View.d = s; }
  else { View.a = 0; View.b = -s; View.c = s; View.d = 0; }
  View.e = cx; View.f = cy;
  View.fScore = `900 ${Math.round(s * 0.3)}px ${FONT}`; View.fName = `800 ${Math.max(11, Math.round(s * 0.045))}px ${FONT}`;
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

// ---------- the static table
function buildLayer() {
  const g = lctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const bg = g.createRadialGradient(layer.width / 2, layer.height / 2, 0, layer.width / 2, layer.height / 2, Math.max(layer.width, layer.height) * 0.7);
  bg.addColorStop(0, '#12123a'); bg.addColorStop(1, '#04040f');
  g.fillStyle = bg; g.fillRect(0, 0, layer.width, layer.height);
  setWorld(g);
  // rails
  g.fillStyle = '#161a3c'; rrect(g, -HL - FRAME, -HW - FRAME, HL + FRAME, HW + FRAME, CR + FRAME); g.fill();
  // playing surface, each half faintly tinted in its player's colour
  const sf = g.createLinearGradient(0, -HW, 0, HW); sf.addColorStop(0, '#0c1236'); sf.addColorStop(0.5, '#101a48'); sf.addColorStop(1, '#0c1236');
  g.fillStyle = sf; rrect(g, -HL, -HW, HL, HW, CR); g.fill();
  g.save(); rrect(g, -HL, -HW, HL, HW, CR); g.clip();
  g.fillStyle = `rgba(${RGB[0]},0.05)`; g.fillRect(-HL, -HW, HL, 2 * HW);
  g.fillStyle = `rgba(${RGB[1]},0.05)`; g.fillRect(0, -HW, HL, 2 * HW);
  // air holes
  g.fillStyle = 'rgba(170,200,255,0.13)';
  for (let x = -HL + 0.05; x < HL - 0.03; x += 0.065) for (let y = -HW + 0.05; y < HW - 0.03; y += 0.065) { g.beginPath(); g.arc(x, y, 0.0045, 0, TAU); g.fill(); }
  g.restore();
  // markings, with the glow drawn once here and never per frame
  g.lineCap = 'round';
  const line = (col, w, blur) => { g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur * DPR; };
  line('rgba(255,255,255,0.75)', 0.008, 10);
  g.beginPath(); g.moveTo(0, -HW); g.lineTo(0, HW); g.stroke();
  g.beginPath(); g.arc(0, 0, 0.16, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(0, 0, 0.012, 0, TAU); g.fill();
  for (let s = 0; s < 2; s++) {
    const sx = s ? 1 : -1;
    line(COL[s], 0.008, 12);
    g.beginPath(); g.arc(sx * HL, 0, 0.24, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
    g.beginPath(); g.arc(sx * HL * 0.45, 0, 0.02, 0, TAU); g.stroke();
    // the rail of this half, in its colour
    g.save(); g.beginPath(); g.rect(s ? 0 : -HL - 1, -HW - 1, HL + 1, 2 * HW + 2); g.clip();
    line(COL[s], 0.012, 16); rrect(g, -HL, -HW, HL, HW, CR); g.stroke(); g.restore();
  }
  g.shadowBlur = 0;
  // goal slots cut through the end rails
  for (let s = 0; s < 2; s++) {
    const sx = s ? 1 : -1;
    g.fillStyle = '#020208'; g.fillRect(s ? HL - 0.004 : -HL - FRAME - 0.01, -GW, FRAME + 0.014, 2 * GW);
    g.fillStyle = COL[s]; g.fillRect(sx * (HL + FRAME) - (s ? 0.008 : 0), -GW, 0.008, 2 * GW);
  }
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
  const mallet = s => sprite(MR * S, (g, r) => {
    g.shadowColor = COL[s]; g.shadowBlur = r * 0.8;
    g.fillStyle = COL[s]; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(0, 0, r * 0.78, 0, TAU); g.fill();
    const k = g.createRadialGradient(-r * 0.15, -r * 0.2, 0, 0, 0, r * 0.5); k.addColorStop(0, '#ffffff'); k.addColorStop(0.5, COL[s]); k.addColorStop(1, s ? '#8a1f74' : '#127a86');
    g.fillStyle = k; g.beginPath(); g.arc(0, 0, r * 0.48, 0, TAU); g.fill();
  });
  View.spr = {
    m: [mallet(0), mallet(1)],
    puck: sprite(PR * S, (g, r) => {
      g.shadowColor = '#fff6a8'; g.shadowBlur = r * 1.1; g.fillStyle = '#fff6a8'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.shadowBlur = 0;
      g.strokeStyle = 'rgba(120,100,20,0.5)'; g.lineWidth = Math.max(1, r * 0.12); g.beginPath(); g.arc(0, 0, r * 0.68, 0, TAU); g.stroke();
    }),
    trail: glow(PR * S * 1.3, '255,246,168'),
    spark: [glow(PR * S * 0.55, RGB[0]), glow(PR * S * 0.55, RGB[1]), glow(PR * S * 0.55, '255,255,255')],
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
      ctx.globalAlpha = f * 0.45; blit(S.trail, this.tx[j], this.ty[j], 0.4 + f * 0.6);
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
    if (G.names[s]) { ctx.font = View.fName; ctx.fillStyle = NAME_COL[s]; ctx.fillText(G.names[s], PX, PY + View.s * 0.2); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  Fx.draw();
  for (let s = 0; s < 2; s++) { const m = M.m[s]; blit(S.m[s], lerp(m.ox, m.x, a), lerp(m.oy, m.y, a)); }
  const p = M.p;
  if (p.on) blit(S.puck, lerp(p.ox, p.x, a), lerp(p.oy, p.y, a));
  if (G.flash > 0) { ctx.globalAlpha = G.flash * 0.5; ctx.fillStyle = COL[G.flashCol]; ctx.fillRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1; }
}

// ---------- HUD helpers, in CSS pixels
function banner(text, sub, t, col) {
  const a = clamp(t * 4, 0, 1), sc = 1 + Math.max(0, 0.25 - t) * 1.6;
  setScreen(ctx); ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.45); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.min(96, W / Math.max(5, text.length) * 1.4);
  ctx.font = `italic 900 ${fs}px ${FONT}`;
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#05051a'; ctx.strokeText(text, 0, 0); ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  if (sub) { const f2 = Math.max(14, fs * 0.26); ctx.font = `700 ${f2}px ${FONT}`; ctx.lineWidth = 5; ctx.strokeText(sub, 0, fs * 0.7); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, fs * 0.7); }
  ctx.restore();
}
function pill(text, x, y, bg, fg) {
  setScreen(ctx); ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = bg; rrect(ctx, x - w / 2, y - 16, x + w / 2, y + 16, 16); ctx.fill();
  ctx.fillStyle = fg; ctx.fillText(text, x, y);
}
