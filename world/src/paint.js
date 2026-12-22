// world/src/paint.js: the painter's kit. Everything here is drawn once into a tile or a sprite.
// The camera looks north and down: 1 m of ground depth shows as TY, 1 m of height as TZ. The sun is warm, from the upper right; shadows fall down and left.
const TY = 0.66, TZ = 0.8, OUT = Art.OUT, sh = Art.shade, mixc = Art.mix, FONT = Art.FONT, SUN = [-0.62, 0.42];   // SUN: metres a shadow moves per metre of height
const E = (g, x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry === undefined ? rx : ry, 0, 0, TAU); g.fill(); };
const Rc = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const Po = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const Ln = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.stroke(); };
const Gv = (g, y0, y1, ...st) => Art.grad(g, 0, y0, 0, y1, ...st), Gh = (g, x0, x1, ...st) => Art.grad(g, x0, 0, x1, 0, ...st);
const Tx = (g, s, x, y, size, c, w = 900, it = '') => { g.save(); g.translate(x, y); g.scale(0.02, 0.02); g.font = `${it} ${w} ${size * 50}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
const TwOf = (g, s, size, w = 900) => { g.save(); g.font = `${w} 50px ${FONT}`; const v = g.measureText(s).width * size / 50; g.restore(); return v; };

// Kit: paints one place in metres. (0, 0) is the middle of its front line on the ground; Y(y, z) is the screen height of a point y behind (negative) and z up.
// lit(f) keeps f until the night tint is on, so that lamps, signs and windows shine through it
class Kit {
  constructor(g, v, night, r) { this.g = g; this.v = v; this.night = night; this.r = r; this.late = []; }
  Y(y, z) { return y * TY - z * TZ; }
  lit(f) { this.late.push(f); }
  // a wall facing the camera: x its middle, y how far back (0 or less), z its foot
  wall(x, y, z, w, h, col, mat) {
    const g = this.g, X = x - w / 2, B = this.Y(y, z), T = B - h * TZ, H = h * TZ;
    Rc(g, X, T, w, H, Gv(g, T, B, sh(col, 0.12), col, sh(col, -0.16)));
    if (mat) { g.save(); g.beginPath(); g.rect(X, T, w, H); g.clip(); this.mat(X, T, w, H, mat, col); g.restore(); }
    Rc(g, X, T, w, H, Gh(g, X, X + w, 'rgba(44,16,74,.34)', 'rgba(44,16,74,.06)', 'rgba(255,240,200,0)', 'rgba(255,236,190,.16)'));
    Rc(g, X, B - 0.5, w, 0.5, Gv(g, B - 0.5, B, 'rgba(36,14,60,0)', 'rgba(36,14,60,.4)')); Rc(g, X + w - 0.07, T, 0.07, H, 'rgba(255,246,214,.5)');
  }
  mat(X, T, w, H, mat, col) {
    const g = this.g, r = this.r, D = 'rgba(50,20,60,.22)', L = 'rgba(255,240,205,.2)';
    if (mat === 'brick') for (let y = T, j = 0; y < T + H; y += 0.26, j++) { Rc(g, X, y, w, 0.035, D); for (let x = X - (j & 1 ? 0.35 : 0); x < X + w; x += 0.7) { Rc(g, x, y, 0.035, 0.26, D); if (r() < 0.16) Rc(g, x + 0.04, y + 0.035, 0.64, 0.22, r() < 0.5 ? L : D); } }
    else if (mat === 'plank') for (let y = T; y < T + H; y += 0.3) { Rc(g, X, y, w, 0.05, D); Rc(g, X, y + 0.05, w, 0.03, L); for (let i = 0; i < w / 4; i++) Rc(g, X + r() * w, y, 0.04, 0.3, D); }
    else if (mat === 'log') for (let y = T; y < T + H; y += 0.42) { Rc(g, X, y, w, 0.42, Gv(g, y, y + 0.42, sh(col, 0.24), col, sh(col, -0.42))); }
    else if (mat === 'panel') for (let x = X; x < X + w; x += 1.1) { Rc(g, x, T, 0.05, H, D); Rc(g, x + 0.05, T, 0.04, H, L); }
    else if (mat === 'stone') for (let y = T, j = 0; y < T + H; y += 0.42, j++) for (let x = X - (j & 1 ? 0.5 : 0); x < X + w; x += 1) { Rc(g, x + 0.03, y + 0.03, 0.94, 0.36, r() < 0.5 ? L : r() < 0.4 ? D : 'rgba(0,0,0,0)'); Rc(g, x, y, 0.04, 0.42, D); Rc(g, x, y, 1, 0.04, D); }
    else if (mat === 'tile') { for (let y = T; y < T + H; y += 0.4) Rc(g, X, y, w, 0.03, D); for (let x = X; x < X + w; x += 0.4) Rc(g, x, T, 0.03, H, D); }
  }
  // a flat roof whose front edge is at y, d deep, z up, with a parapet p high
  roof(x, y, z, w, d, col, p = 0.35) {
    const g = this.g, r = this.r, X = x - w / 2, B = this.Y(y, z), T = this.Y(y - d, z); Rc(g, X, T, w, B - T, Gh(g, X, X + w, sh(col, -0.26), col, sh(col, 0.2)));
    for (let i = 0; i < w * d / 7; i++) Rc(g, X + r() * w * 0.94, T + r() * (B - T) * 0.94, 0.3 + r() * 1.2, 0.1 + r() * 0.3, r() < 0.5 ? 'rgba(255,240,205,.1)' : 'rgba(44,16,74,.12)');
    if (p) { const q = p * TZ, c = sh(col, 0.3); Rc(g, X, T - q, w, q, sh(col, -0.3)); Rc(g, X, T - q, w, 0.12, c); Rc(g, X, T, w, 0.5, 'rgba(36,14,60,.28)'); Rc(g, X, T - q, 0.28, B - T, c); Rc(g, X + 0.28, T, 0.5, B - T - q, 'rgba(255,240,205,.12)'); Rc(g, X + w - 0.28, T - q, 0.28, B - T, sh(col, 0.42)); Rc(g, X + w - 1.1, T, 0.82, B - T, 'rgba(36,14,60,.2)'); Rc(g, X, B - q, w, q, sh(col, -0.06)); Rc(g, X, B - q, w, 0.1, sh(col, 0.5)); }
  }
  block(x, y, z, w, d, h, col, top, mat, p) { this.roof(x, y, z + h, w, d, top || sh(col, 0.2), p); this.wall(x, y, z, w, h, col, mat); }
  // a pitched roof with its ridge along x: the near slope, from the eaves over the wall up to the ridge
  pitch(x, y, z, w, d, h, col, o = 0.5, hip = 0) {
    const g = this.g, r = this.r, B = this.Y(y + o, z - 0.15), T = this.Y(y - d / 2, z + h), a = x - w / 2 - o, b = x + w / 2 + o; g.save(); g.beginPath(); g.moveTo(a, B); g.lineTo(a + hip, T); g.lineTo(b - hip, T); g.lineTo(b, B); g.closePath(); g.clip();
    Rc(g, a, T, b - a, B - T, Gv(g, T, B, sh(col, 0.26), col, sh(col, -0.14)));
    for (let yy = T, j = 0; yy < B; yy += 0.34, j++) { Rc(g, a, yy, b - a, 0.07, 'rgba(44,16,74,.24)'); Rc(g, a, yy + 0.07, b - a, 0.04, 'rgba(255,240,205,.16)'); for (let xx = a + (j & 1 ? 0.25 : 0); xx < b; xx += 0.5) { Rc(g, xx, yy, 0.05, 0.34, 'rgba(44,16,74,.2)'); if (r() < 0.12) Rc(g, xx, yy + 0.07, 0.5, 0.27, r() < 0.5 ? 'rgba(255,240,205,.14)' : 'rgba(44,16,74,.16)'); } }
    Rc(g, a, T, b - a, B - T, Gh(g, a, b, 'rgba(44,16,74,.3)', 'rgba(44,16,74,0)', 'rgba(255,236,190,.2)')); g.restore();
    Ln(g, sh(col, 0.45), 0.2, a + hip, T, b - hip, T); Rc(g, a, B - 0.05, b - a, 0.16, sh(col, -0.42)); Rc(g, x - w / 2, B + 0.11, w, 0.45, 'rgba(36,14,60,.34)');
  }
  // a gable end facing the camera
  gable(x, y, z, w, h, col, mat, o = 0.4, roof = '#7a3a34') { const g = this.g, B = this.Y(y, z), T = B - h * TZ; g.save(); g.beginPath(); g.moveTo(x - w / 2, B); g.lineTo(x, T); g.lineTo(x + w / 2, B); g.closePath(); g.clip(); this.wall(x, y, z, w, h, col, mat); g.restore(); Ln(g, sh(roof, -0.4), 0.34, x - w / 2 - o, B + o * 0.7, x, T, x + w / 2 + o, B + o * 0.7); Ln(g, sh(roof, 0.25), 0.16, x - w / 2 - o, B + o * 0.7 - 0.1, x, T - 0.1, x + w / 2 + o, B + o * 0.7 - 0.1); }
  // a barrel roof: an arch of height h over the wall, d deep
  barrel(x, y, z, w, d, h, col, ribs = 7) {
    const g = this.g, B = this.Y(y, z), D = d * TY, H = h * TZ; const arc = dy => { g.beginPath(); g.moveTo(x - w / 2, B + dy); g.bezierCurveTo(x - w * 0.47, B + dy - H * 1.33, x + w * 0.47, B + dy - H * 1.33, x + w / 2, B + dy); };
    for (let i = 24; i >= 0; i--) { arc(-D * i / 24); g.lineTo(x + w / 2, B); g.lineTo(x - w / 2, B); g.fillStyle = i ? Gh(g, x - w / 2, x + w / 2, sh(col, -0.42), col, sh(col, 0.1), sh(col, 0.42)) : sh(col, -0.1); g.fill(); if (i && i % Math.round(24 / ribs) === 0) { arc(-D * i / 24); g.strokeStyle = 'rgba(44,16,74,.26)'; g.lineWidth = 0.09; g.stroke(); } }
    arc(0); g.strokeStyle = sh(col, 0.5); g.lineWidth = 0.22; g.stroke();
  }
  dome(x, y, z, r, h, col, ribs = 5) { const g = this.g, B = this.Y(y, z); g.save(); g.beginPath(); g.ellipse(x, B, r, r * TY * 0.5, 0, 0, Math.PI); g.ellipse(x, B, r, h * TZ, 0, Math.PI, TAU); g.closePath(); g.clip(); const q = g.createRadialGradient(x + r * 0.45, B - h * 0.62, r * 0.08, x, B - h * 0.2, r * 1.25); q.addColorStop(0, sh(col, 0.6)); q.addColorStop(0.4, col); q.addColorStop(1, sh(col, -0.5)); Rc(g, x - r, B - h * TZ, r * 2, h * TZ + r, q); g.strokeStyle = 'rgba(44,16,74,.2)'; g.lineWidth = 0.07; for (let i = 1; i < ribs; i++) { const k = Math.cos(i * Math.PI / ribs); g.beginPath(); g.ellipse(x, B, Math.abs(r * k), h * TZ, 0, k > 0 ? -Math.PI / 2 : Math.PI, k > 0 ? 0 : Math.PI * 1.5); g.stroke(); } g.restore(); }
  // windows: day glass, or a warm room at night
  win(x, y, z, w, h, frame = '#f4ead8', o = {}) {
    const g = this.g, X = x - w / 2, B = this.Y(y, z), T = B - h * TZ, H = h * TZ, f = o.f === undefined ? 0.1 : o.f, on = this.night && this.r() < 0.86, warm = o.warm || '#ffcf7a';
    if (f) { Rc(g, X - f, T - f, w + f * 2, H + f * 2, frame); Rc(g, X - f, T - f, 0.05, H + f * 2, sh(frame, -0.3)); }
    Rc(g, X, T, w, H, Gv(g, T, B, '#9fd0e6', '#4f86ac', '#2c4a72')); Po(g, 'rgba(255,255,255,.34)', X + w * 0.55, T, X + w * 0.8, T, X + w * 0.35, B, X + w * 0.1, B); Rc(g, X, T, w, 0.12, 'rgba(30,14,60,.4)');
    const bars = () => { const n = o.n || Math.max(1, Math.round(w / 0.9)), m = o.m || Math.max(1, Math.round(H / 0.9)); for (let i = 1; i < n; i++) Rc(g, X + w * i / n - 0.035, T, 0.07, H, frame); for (let i = 1; i < m; i++) Rc(g, X, T + H * i / m - 0.03, w, 0.06, frame); };
    bars(); if (f && !o.nosill) { Rc(g, X - f - 0.08, B + f * 0.5, w + f * 2 + 0.16, 0.13, sh(frame, 0.2)); Rc(g, X - f - 0.08, B + f * 0.5 + 0.13, w + f * 2 + 0.16, 0.1, 'rgba(36,14,60,.36)'); }
    if (on) this.lit(() => { Rc(g, X, T, w, H, Gv(g, T, B, sh(warm, -0.12), warm, sh(warm, 0.45))); g.save(); g.globalAlpha = 0.85; bars(); g.restore(); });
  }
  door(x, y, w, h, col = '#5a3524', o = {}) {
    const g = this.g, B = this.Y(y, 0), H = h * TZ, X = x - w / 2, T = B - H; Rc(g, X - 0.16, T - 0.16, w + 0.32, H + 0.16, o.frame || '#efe2c8'); Rc(g, X, T, w, H, '#1d1020');
    if (o.glass) { Rc(g, X, T, w, H, Gv(g, T, B, '#9fd0e6', '#3f6f98')); Po(g, 'rgba(255,255,255,.4)', X + w * 0.6, T, X + w * 0.75, T, X + w * 0.4, B, X + w * 0.25, B); Rc(g, x - 0.05, T, 0.1, H, o.frame || '#efe2c8'); if (this.night) this.lit(() => { Rc(g, X, T, w, H, Gv(g, T, B, '#ffd98c', '#fff0c8')); Rc(g, x - 0.05, T, 0.1, H, sh(o.frame || '#efe2c8', -0.4)); }); }
    else for (const s of [0, 1]) { const q = X + s * w / 2; Rc(g, q + 0.04, T + 0.05, w / 2 - 0.08, H - 0.05, Gh(g, q, q + w / 2, sh(col, -0.2), sh(col, 0.14))); Rc(g, q + w * 0.1, T + H * 0.12, w * 0.3, H * 0.34, sh(col, -0.3)); Rc(g, q + w * 0.1, T + H * 0.56, w * 0.3, H * 0.32, sh(col, -0.3)); E(g, x + (s ? 0.14 : -0.14), T + H * 0.52, 0.07, 0.07, '#ffd77a'); }
    Rc(g, X - 0.3, B - 0.06, w + 0.6, 0.12, '#cdbfa6');
  }
  awning(x, y, z, w, out, a, b = '#fff6e4', n) { const g = this.g, T = this.Y(y, z), B = this.Y(y + out, z - out * 0.55), k = n || Math.max(4, Math.round(w / 0.7)), s = w / k; for (let i = 0; i < k; i++) { const c = i % 2 ? b : a, X = x - w / 2 + i * s; Rc(g, X, T, s + 0.01, B - T, Gv(g, T, B, sh(c, 0.14), c)); g.fillStyle = sh(c, -0.16); g.beginPath(); g.arc(X + s / 2, B, s / 2, 0, Math.PI); g.fill(); } Rc(g, x - w / 2, T, w, 0.08, 'rgba(36,14,60,.4)'); Rc(g, x - w / 2, B + s / 2, w, 0.5, Gv(g, B + s / 2, B + s / 2 + 0.5, 'rgba(36,14,60,.32)', 'rgba(36,14,60,0)')); }
  // a name board. neon: letters that shine, in this colour
  sign(x, y, z, w, h, s, bg, col, neon) {
    const g = this.g, B = this.Y(y, z), H = h * TZ, T = B - H, X = x - w / 2; Rc(g, X - 0.12, T + 0.18, w, H + 0.06, 'rgba(36,14,60,.36)'); Art.rr(g, X - 0.1, T - 0.1, w + 0.2, H + 0.2, 0.2); g.fillStyle = sh(bg, 0.36); g.fill(); Art.rr(g, X, T, w, H, 0.14); g.fillStyle = Gv(g, T, B, sh(bg, 0.12), sh(bg, -0.14)); g.fill();
    let size = H * 0.78; const tw = TwOf(g, s, size); if (tw > w - 0.5) size *= (w - 0.5) / tw; const cy = T + H * 0.54;
    const wr = () => { Tx(g, s, x - 0.04, cy + 0.05, size, 'rgba(20,8,34,.55)'); Tx(g, s, x, cy, size, col); }; wr();
    if (neon || this.night) this.lit(() => { if (neon) { g.save(); g.globalCompositeOperation = 'lighter'; const n = Math.max(2, Math.round(w / H / 1.2)); for (let i = 0; i < n; i++) Art.glow(g, X + w * (i + 0.5) / n, T + H / 2, H * 1.25, neon, this.night ? 0.4 : 0.14); g.restore(); Tx(g, s, x, cy, size, neon); Tx(g, s, x, cy, size, 'rgba(255,255,255,.4)'); } else Tx(g, s, x, cy, size, col); });
  }
  // a tube of light through points (screen metres)
  tube(col, w, ...p) { const g = this.g, f = () => { if (this.night) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.22; Ln(g, col, w * 5, ...p); g.globalAlpha = 0.35; Ln(g, col, w * 2.6, ...p); g.restore(); } Ln(g, col, w, ...p); Ln(g, '#fff', w * 0.35, ...p); }; f(); if (this.night) this.lit(f); }
  bulbs(x0, x1, sy, n, col = '#ffe9a8') { const g = this.g, f = () => { for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; if (this.night) Art.glow(g, x, sy, 0.7, col, 0.6); E(g, x, sy, 0.12, 0.12, col); E(g, x + 0.03, sy - 0.03, 0.05, 0.05, '#fff'); } }; f(); if (this.night) this.lit(f); }
  col(x, y, z, r, h, c) { const g = this.g, B = this.Y(y, z), T = B - h * TZ; Rc(g, x - r, T, r * 2, B - T, Gh(g, x - r, x + r, sh(c, -0.4), c, sh(c, 0.4))); E(g, x, B, r, r * 0.4, sh(c, -0.4)); Rc(g, x - r * 1.35, T - 0.12, r * 2.7, 0.24, sh(c, 0.3)); Rc(g, x - r * 1.35, B - 0.16, r * 2.7, 0.24, sh(c, -0.1)); }
  pole(x, y, h, w = 0.12, c = '#6d6a86') { const g = this.g, B = this.Y(y, 0); Rc(g, x - w / 2, B - h * TZ, w, h * TZ, Gh(g, x - w / 2, x + w / 2, sh(c, -0.35), sh(c, 0.35))); return B - h * TZ; }
  // a big lit ball for rooftops, resting with its middle at z
  orb(x, y, z, r, col, paint) { const g = this.g, cy = this.Y(y, z); g.save(); g.beginPath(); g.arc(x, cy, r, 0, TAU); g.clip(); Rc(g, x - r, cy - r, r * 2, r * 2, col); if (paint) { g.save(); g.translate(x, cy); paint(g, r); g.restore(); } const s = g.createRadialGradient(x + r * 0.38, cy - r * 0.42, r * 0.06, x, cy, r * 1.06); s.addColorStop(0, 'rgba(255,252,240,.9)'); s.addColorStop(0.24, 'rgba(255,250,235,.2)'); s.addColorStop(0.6, 'rgba(60,24,90,.05)'); s.addColorStop(1, 'rgba(44,16,74,.6)'); Rc(g, x - r, cy - r, r * 2, r * 2, s); g.restore(); g.strokeStyle = OUT; g.lineWidth = 0.09; g.beginPath(); g.arc(x, cy, r, 0, TAU); g.stroke(); }
  // two posts and a board: the way into a pitch
  arch(x, y, w, s, col, txt = '#fff6e0', z = 2.9) { const g = this.g; for (const e of [-1, 1]) { const X = x + e * w / 2, B = this.Y(y, 0); E(g, X - 0.3, B + 0.06, 0.6, 0.2, 'rgba(36,14,60,.35)'); Rc(g, X - 0.17, B - (z + 1.1) * TZ, 0.34, (z + 1.1) * TZ, Gh(g, X - 0.17, X + 0.17, sh(col, -0.42), sh(col, 0.25))); E(g, X, B - (z + 1.25) * TZ, 0.26, 0.26, sh(col, 0.4)); } this.sign(x, y, z, w + 0.2, 1, s, col, txt); }
  // a fence along x at depth y
  rail(x0, x1, y, h = 0.95, c = '#f4ead8', gap = 1.6) { const g = this.g, B = this.Y(y, 0), n = Math.max(1, Math.round((x1 - x0) / gap)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; Rc(g, x - 0.06, B - h * TZ, 0.12, h * TZ, sh(c, i % 2 ? -0.12 : 0)); } for (const z of [h, h * 0.52]) { Rc(g, x0, B - z * TZ, x1 - x0, 0.11, c); Rc(g, x0, B - z * TZ + 0.11, x1 - x0, 0.04, 'rgba(36,14,60,.35)'); } }
  // rows of people on steps behind a pitch: y the front row, n rows
  crowd(x0, x1, y, n, base = 0.6, col = '#4a4a78') { const g = this.g, r = this.r; for (let i = n - 1; i >= 0; i--) { const Y = y - i * 0.85, z = base + i * 0.62; this.wall((x0 + x1) / 2, Y, 0, x1 - x0, z, sh(col, 0.05 * i)); Rc(g, x0, this.Y(Y - 0.85, z), x1 - x0, 0.85 * TY, sh(col, 0.2)); for (let x = x0 + 0.4 + r() * 0.3; x < x1 - 0.3; x += 0.62 + r() * 0.3) if (r() < 0.86) Art.fan(g, x, this.Y(Y - 0.35, z) + 0.1, 0.95, r, 0); } }
  flag(x, y, h, col, d = 1, from = 0) { const g = this.g, T = this.Y(y, h); Rc(g, x - 0.05, T, 0.1, (h - from) * TZ, '#cfc9dc'); E(g, x, T, 0.12, 0.12, '#ffd23f'); Po(g, col, x, T + 0.1, x + d * 1.5, T + 0.35, x + d * 1.3, T + 0.65, x, T + 0.95); Po(g, sh(col, 0.3), x, T + 0.1, x + d * 0.7, T + 0.22, x + d * 0.6, T + 0.8, x, T + 0.95); }
  snowcap(x, y, z, w, n = 9) { const g = this.g, B = this.Y(y, z), r = this.r; g.fillStyle = '#f6fbff'; g.beginPath(); g.moveTo(x - w / 2, B - 0.34); g.lineTo(x + w / 2, B - 0.34); for (let i = n; i > 0; i--) { const a = x - w / 2 + w * i / n, b = a - w / n; g.quadraticCurveTo((a + b) / 2, B + 0.14 + r() * 0.36, b, B); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(120,150,205,.5)'; g.lineWidth = 0.06; g.stroke(); for (let i = 0; i < w / 1.3; i++) { const X = x - w / 2 + r() * w, l = 0.25 + r() * 0.55; Po(g, 'rgba(214,238,255,.9)', X - 0.07, B + 0.1, X + 0.07, B + 0.1, X, B + 0.1 + l); } }
}
