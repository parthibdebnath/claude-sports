// ============================================================
//  SEVENS RUSH — renderer (perspective broadcast camera, canvas 2D)
// ============================================================
const View = {
  cv: null, ctx: null, W: 0, H: 0, dpr: 1, res: 1, F: 1,
  cx: 0, cy: 0, D: 1, Dy: 86, Hz: 83, fy: 0, fz: 0, uy: 0, uz: 0, sinT: 0.7, cosT: 0.7, yOff: 0,
  shx: 0, shy: 0, trail: [], ft: [], slowT: 0, t: 0, crowdPat: null, crowdPat2: null,
};
let PX = 0, PY = 0, PK = 1;
function proj(x, y, z) {
  const V = View;
  const rx = x - V.cx, ry = y - V.cy - V.Dy, rz = z - V.Hz;
  const depth = ry * V.fy + rz * V.fz;
  const vy = ry * V.uy + rz * V.uz;
  const k = V.F / depth;
  PX = V.W / 2 + rx * k + V.shx; PY = V.H / 2 + V.yOff - vy * k + V.shy; PK = k;
}
function initView(cv) {
  View.cv = cv; View.ctx = cv.getContext('2d', { alpha: false });
  makeCrowd(); View.grass = grassFor('day');
  resize();
  addEventListener('resize', resize);
  // the ad boards are cached as pictures: draw them again once the page font arrives
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { View.boards = null; View.still = false; });
}
function resize() {
  const V = View;
  // a phone at 3x would draw 9 pixels per CSS pixel: 1.5 draws 2.25, and the pitch is a warped texture that hides the softness
  V.dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2) * V.res;
  const w = innerWidth, h = innerHeight;
  V.cv.width = Math.round(w * V.dpr); V.cv.height = Math.round(h * V.dpr);
  V.cv.style.width = w + 'px'; V.cv.style.height = h + 'px';
  V.W = V.cv.width; V.H = V.cv.height;
  setCamera();
}
function setCamera() {
  const V = View;
  V.still = false;
  const cams = [[84, 80], [48, 104], [100, 52]];
  const c = cams[SETTINGS.camera] || cams[0];
  V.Dy = c[0]; V.Hz = c[1]; V.D = Math.hypot(V.Dy, V.Hz);
  V.fy = -V.Dy / V.D; V.fz = -V.Hz / V.D; V.uy = -V.Hz / V.D; V.uz = V.Dy / V.D;
  V.sinT = V.Hz / V.D; V.cosT = V.Dy / V.D;
  const portrait = V.H > V.W;
  const wv = portrait ? 23 : 34;
  V.F = Math.max(V.W * V.D / wv, V.H * V.D / (portrait ? 46 : 30) / V.sinT * 0.62);
  V.yOff = V.H * 0.04;
}
function makeGrass(kind = 'day') {
  const ppm = 20, x0 = -P.HL - 7, x1 = P.HL + 7, y0 = -P.HW - 4.6, y1 = P.HW + 9;
  const w = Math.round((x1 - x0) * ppm), h = Math.round((y1 - y0) * ppm);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const X = v => (v - x0) * ppm, Y = v => (v - y0) * ppm;
  const n = 12, sw = P.L / n;
  const sc = kind === 'rain' ? ['#2f8238', '#286f30'] : kind === 'night' ? ['#358c3d', '#2c7c33'] : ['#3d9443', '#348a3a'];
  for (let i = -2; i <= n + 1; i++) { g.fillStyle = (i + 12) % 2 ? sc[0] : sc[1]; g.fillRect(X(-P.HL + i * sw), 0, sw * ppm + 1, h); }
  g.fillStyle = 'rgba(255,255,255,0.028)';
  for (let j = 0; j < 8; j += 2) g.fillRect(0, Y(-P.HW + j * P.W / 8), w, P.W / 8 * ppm);
  const r = mulberry32(3);
  for (let i = 0; i < w * h / 14; i++) { const x = r() * w, y = r() * h, d = r(); g.fillStyle = d < 0.5 ? `rgba(10,40,10,${0.05 + r() * 0.07})` : `rgba(200,255,170,${0.03 + r() * 0.05})`; g.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 1.5); }
  const wear = (x, y, rx, ry, a) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, ppm); gr.addColorStop(0, `rgba(150,130,70,${a})`); gr.addColorStop(1, 'rgba(150,130,70,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, ppm, 0, TAU); g.fill(); g.restore(); };
  for (const s of [-1, 1]) { wear(s * (P.HL - 1.2), 0, 2.5, 4, 0.35); wear(s * (P.HL - P.PEN), 0, 1.2, 1.2, 0.25); wear(s * (P.HL - 5), 0, 5, 6, 0.12); }
  wear(0, 0, 2.5, 2.5, 0.18);
  // darker run-off outside the lines
  g.fillStyle = 'rgba(0,20,0,0.14)';
  g.fillRect(0, 0, w, Y(-P.HW)); g.fillRect(0, Y(P.HW), w, h - Y(P.HW)); g.fillRect(0, Y(-P.HW), X(-P.HL), Y(P.HW) - Y(-P.HW)); g.fillRect(X(P.HL), Y(-P.HW), w - X(P.HL), Y(P.HW) - Y(-P.HW));
  if (kind === 'snow') {
    g.fillStyle = 'rgba(238,244,250,0.9)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 10; i++) { const x = r() * w, y = r() * h; g.fillStyle = r() < 0.6 ? `rgba(180,200,225,${0.08 + r() * 0.12})` : `rgba(255,255,255,${0.3 + r() * 0.4})`; g.fillRect(x, y, 1 + r() * 3, 1 + r() * 2); }
    const mud = (x, y, rx, ry, a) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, ppm); gr.addColorStop(0, `rgba(70,120,60,${a})`); gr.addColorStop(0.6, `rgba(110,150,100,${a * 0.5})`); gr.addColorStop(1, 'rgba(110,150,100,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, ppm, 0, TAU); g.fill(); g.restore(); };
    for (const s of [-1, 1]) { mud(s * (P.HL - 1.5), 0, 3, 5, 0.55); mud(s * (P.HL - 6), 0, 6, 7, 0.22); }
    mud(0, 0, 4, 4, 0.3);
    for (let i = 0; i < 40; i++) mud((r() - 0.5) * P.L * 0.9, (r() - 0.5) * P.W * 0.8, 1 + r() * 3, 1 + r() * 2, 0.12 + r() * 0.15);
  }
  if (kind === 'rain') {
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h; g.fillStyle = `rgba(220,235,255,${0.04 + r() * 0.05})`; g.beginPath(); g.ellipse(x, y, 6 + r() * 30, 2 + r() * 6, 0, 0, TAU); g.fill(); }
  }
  return { c, ppm, x0, x1, y0, y1, w, h };
}
function grassFor(kind) {
  const V = View; V.grassCache = V.grassCache || {};
  if (!V.grassCache[kind]) V.grassCache[kind] = makeGrass(kind);
  return V.grassCache[kind];
}
// precipitation in screen space
function precip(ctx, kind, dt) {
  const V = View, W = V.W, H = V.H, d = V.dpr;
  if (!V.drops || V.dropKind !== kind) {
    V.dropKind = kind; V.drops = [];
    const n = kind === 'rain' ? 120 : 80;
    for (let i = 0; i < n; i++) V.drops.push({ x: Math.random() * W, y: Math.random() * H, s: 0.6 + Math.random() * 0.8, p: Math.random() * 6 });
  }
  if (kind === 'rain') {
    ctx.strokeStyle = 'rgba(200,220,255,0.32)'; ctx.lineWidth = Math.max(1, d); ctx.beginPath();
    for (const q of V.drops) {
      q.y += 1400 * q.s * d * dt; q.x -= 260 * q.s * d * dt;
      if (q.y > H) { q.y -= H + 40 * d; q.x = Math.random() * W * 1.2; }
      if (q.x < 0) q.x += W;
      const L = 18 * q.s * d; ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + L * 0.19, q.y - L);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    for (const q of V.drops) {
      q.p += dt * 1.5; q.y += 70 * q.s * d * dt; q.x += Math.sin(q.p) * 22 * d * dt - 12 * d * dt;
      if (q.y > H) { q.y = -6; q.x = Math.random() * W; } if (q.x < -4) q.x += W + 8;
      const r = (1 + q.s * 1.6) * d; ctx.moveTo(q.x + r, q.y); ctx.arc(q.x, q.y, r, 0, TAU);
    }
    ctx.fill();
  }
}
function drawGrass(ctx) {
  const G = View.grass, N = 120, dy = (G.y1 - G.y0) / N, sh = dy * G.ppm;
  for (let j = 0; j < N; j++) {
    const ya = G.y0 + j * dy, yb = ya + dy;
    proj(G.x0, yb, 0); const cy = PY, cx = PX;
    if (cy < -2) continue;
    proj(G.x0, ya, 0); const ax = PX, ay = PY;
    if (ay > View.H + 2) break;
    proj(G.x1, ya, 0); const bx = PX, by = PY;
    ctx.setTransform((bx - ax) / G.w, (by - ay) / G.w, (cx - ax) / sh, (cy - ay) / sh, ax, ay);
    ctx.drawImage(G.c, 0, j * sh, G.w, sh, 0, 0, G.w, sh + 0.6);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function makeCrowd() {
  const mk = (seed, dim) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'), r = mulberry32(seed);
    g.fillStyle = dim ? '#14181c' : '#1c2126'; g.fillRect(0, 0, 256, 128);
    const cols = ['#e8e3d9', '#d7262b', '#1f63c6', '#ffd23f', '#1c8a4c', '#f3f5f7', '#ff6a13', '#5b2a86', '#79c3f0', '#2b2b2b', '#c9a27a', '#8a5a3c'];
    for (let row = 0; row < 16; row++) {
      const y = row * 8 + 4;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 3, 256, 2);
      for (let x = 2; x < 256; x += 5 + r() * 2) {
        if (r() < 0.07) continue;
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(x - 1.5, y - 0.5, 3.2, 3.5);
        g.fillStyle = ['#f2d0b1', '#c68a5e', '#6e4428', '#e0ac82'][Math.floor(r() * 4)];
        g.beginPath(); g.arc(x, y - 2, 1.4, 0, TAU); g.fill();
      }
    }
    if (dim) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 256, 128); }
    return c;
  };
  View.crowdC = mk(5, false); View.crowdC2 = mk(9, true);
  View.crowdPat = View.ctx.createPattern(View.crowdC, 'repeat');
  View.crowdPat2 = View.ctx.createPattern(View.crowdC2, 'repeat');
}

// ---------- static geometry ----------
const LINES = (() => {
  const L = [], H = P.HL, W = P.HW;
  const rect = (x0, y0, x1, y1) => L.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
  rect(-H, -W, H, W);
  L.push([[0, -W], [0, W]]);
  const circ = (cx, cy, r, a0, a1, n) => { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } L.push(pts); };
  circ(0, 0, P.CR, 0, TAU, 72);
  for (const s of [-1, 1]) {
    const gx = s * H;
    L.push([[gx, -P.BOXW / 2], [gx - s * P.BOXD, -P.BOXW / 2], [gx - s * P.BOXD, P.BOXW / 2], [gx, P.BOXW / 2]]);
    L.push([[gx, -P.SBOXW / 2], [gx - s * P.SBOXD, -P.SBOXW / 2], [gx - s * P.SBOXD, P.SBOXW / 2], [gx, P.SBOXW / 2]]);
    const px = gx - s * P.PEN, r = 6, dx = P.BOXD - P.PEN, a = Math.acos(dx / r);
    if (s > 0) circ(px, 0, r, Math.PI - a, Math.PI + a, 24); else circ(px, 0, r, -a, a, 24);
    for (const sy of [-1, 1]) { const a0 = s > 0 ? (sy > 0 ? Math.PI : Math.PI / 2) : (sy > 0 ? -Math.PI / 2 : 0); circ(gx, sy * W, 1, a0 + (s > 0 && sy > 0 ? 0 : 0), a0 + (s > 0 ? (sy > 0 ? -Math.PI / 2 : Math.PI / 2) : (sy > 0 ? Math.PI / 2 * -1 + Math.PI : Math.PI / 2)), 8); }
  }
  return L;
})();
const SPOTS = [[0, 0], [-P.HL + P.PEN, 0], [P.HL - P.PEN, 0]];
const ADS = ['CLAUDE SPORTS', 'PIE & MASH', 'TURBO BOOTS', 'RADIO SEVEN', 'HOT CHIPS', 'GRASSWORKS', 'CORNER SHOP', 'KICKWELL', 'FRESH BREAD', 'SUNNY MILK'];
const AD_COLS = [['#ffd23f', '#14181c'], ['#ff5a4e', '#fff'], ['#1f63c6', '#fff'], ['#14181c', '#ffd23f'], ['#fff', '#d7262b'], ['#1c8a4c', '#fff'], ['#ff6a13', '#fff'], ['#27e0ff', '#14181c']];

function poly(ctx, pts) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { proj(pts[i][0], pts[i][1], pts[i][2] || 0); if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); }
  ctx.closePath();
}

// ---------- camera ----------
function updateCamera(m, dt, alpha) {
  const V = View, b = m.ball;
  let tx = b.x + b.vx * 0.3, ty = b.y * 0.6 + b.vy * 0.1;
  if (m.phase === 'set' && m.set && m.set.ready) { tx = b.x + m.set.team.dir * 4; }
  if (m.phase === 'goal' && m.scorer) { const k = clamp((m.pt - 0.3) / 0.9, 0, 1); tx = lerp(b.x, m.scorer.x, k); ty = lerp(b.y * 0.6, m.scorer.y * 0.85, k); }
  if (m.so) { tx = P.HL - 9; ty = 0; }
  const portrait = V.H > V.W, half = portrait ? 12 : 18.5;
  tx = clamp(tx, -P.HL + half - 6, P.HL - half + 6);
  ty = clamp(ty, m.phase === 'goal' ? -13 : -9, m.phase === 'goal' ? 13 : 9);
  const k = 1 - Math.exp(-(m.phase === 'replay' ? 6 : 3.2) * dt);
  if (V.snap) { V.cx = tx; V.cy = ty; V.snap = false; }
  V.cx += (tx - V.cx) * k; V.cy += (ty - V.cy) * k * 0.8;
  const sh = m.shake * 40 * V.dpr;
  V.shx = sh ? (Math.random() - 0.5) * sh : 0; V.shy = sh ? (Math.random() - 0.5) * sh : 0;
}

// ---------- main draw ----------
// goals and corner flags never move, so their depth-sort entries are built once
const STATIC_ENTS = [];
for (const s of [-1, 1]) STATIC_ENTS.push({ goal: s, far: true, ry: -P.GW / 2 - 0.05 }, { goal: s, far: false, ry: P.GW / 2 + 0.01 });
for (const sx of [-1, 1]) for (const sy of [-1, 1]) STATIC_ENTS.push({ flag: true, rx: sx * P.HL, ry: sy * P.HW });
function drawWorld(m, alpha, dt) {
  const V = View, ctx = V.ctx, W = V.W, H = V.H;
  V.t += dt;
  // background
  if (!V.sky || V.sky.h !== H) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1016'); g.addColorStop(1, '#1a2229'); V.sky = { g, h: H }; }
  ctx.fillStyle = V.sky.g; ctx.fillRect(0, 0, W, H);
  drawStands(m);
  ctx.fillStyle = '#2b6e31';
  poly(ctx, [[-P.HL - 7, -P.HW - 4.6], [P.HL + 7, -P.HW - 4.6], [P.HL + 7, P.HW + 9], [-P.HL - 7, P.HW + 9]]); ctx.fill();
  View.grass = grassFor(m.weather || 'day'); View.wx = m.weather || 'day';
  drawGrass(ctx);
  // lines
  proj(V.cx, V.cy, 0);
  ctx.strokeStyle = m.weather === 'snow' ? 'rgba(28,70,150,0.72)' : 'rgba(255,255,255,0.88)'; ctx.lineWidth = Math.max(1, PK * 0.12); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const l of LINES) { for (let i = 0; i < l.length; i++) { proj(l[i][0], l[i][1], 0); if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); } }
  ctx.stroke();
  ctx.fillStyle = m.weather === 'snow' ? 'rgba(28,70,150,0.8)' : 'rgba(255,255,255,0.9)';
  for (const s of SPOTS) { proj(s[0], s[1], 0); ctx.beginPath(); ctx.ellipse(PX, PY, PK * 0.2, PK * 0.2 * V.sinT, 0, 0, TAU); ctx.fill(); }
  drawBoards(-P.HW - 2.6, false);
  // shadows
  const ents = V.ents || (V.ents = []); ents.length = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  for (const p of m.players) {
    if (p.gone || p.rgone) continue;
    const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha);
    p.rx = x; p.ry = y;
    shadow(ctx, x, y, 0.36 + (p.state === 'fallen' || p.state === 'down' || p.state === 'dive' || p.state === 'slide' ? 0.35 : 0), p.z);
    ents.push(p);
  }
  const r = m.ref; r.rx = lerp(r.px, r.x, alpha); r.ry = lerp(r.py, r.y, alpha); shadow(ctx, r.rx, r.ry, 0.34, 0); ents.push(r);
  const b = m.ball; b.rx = lerp(b.px, b.x, alpha); b.ry = lerp(b.py, b.y, alpha); b.rz = lerp(b.pz, b.z, alpha);
  proj(b.rx, b.ry, 0); ctx.fillStyle = `rgba(0,0,0,${0.32 - Math.min(0.2, b.rz * 0.04)})`;
  ctx.beginPath(); ctx.ellipse(PX, PY, PK * (0.2 + b.rz * 0.03), PK * (0.2 + b.rz * 0.03) * V.sinT, 0, 0, TAU); ctx.fill();
  ents.push(b);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (const s of [-1, 1]) { const gx = s * P.HL, bk = gx + s * (P.GD + 0.9); poly(ctx, [[gx, -P.GW / 2], [gx, P.GW / 2], [bk, P.GW / 2 + 0.5], [bk, -P.GW / 2 + 0.5]]); ctx.fill(); }
  for (const e of STATIC_ENTS) ents.push(e);
  ents.sort((a, c) => a.ry - c.ry);
  // human indicator rings (under players)
  for (const c of m.ctrls) {
    const p = c.player; if (!p || p.gone || p.off) continue;
    proj(p.rx, p.ry, 0);
    ctx.strokeStyle = c.col; ctx.lineWidth = Math.max(2, PK * 0.08);
    ctx.beginPath(); ctx.ellipse(PX, PY, PK * 0.62, PK * 0.62 * V.sinT, 0, 0, TAU); ctx.stroke();
    // facing pointer
    const fx = Math.cos(p.face), fy = Math.sin(p.face);
    const a1x = p.rx + fx * 0.95, a1y = p.ry + fy * 0.95;
    proj(a1x, a1y, 0); const ax = PX, ay = PY;
    proj(p.rx + fx * 0.7 - fy * 0.22, p.ry + fy * 0.7 + fx * 0.22, 0); const bx = PX, by = PY;
    proj(p.rx + fx * 0.7 + fy * 0.22, p.ry + fy * 0.7 - fx * 0.22, 0);
    ctx.fillStyle = c.col; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(PX, PY); ctx.closePath(); ctx.fill();
  }
  // set piece aim arrow
  // it previews m.setPlan, the same plan takeSet executes, so what you see is what you get
  const sc = m.phase === 'set' && m.set && m.set.ready && m.set.type !== 'pen' ? m.setCtrl() : null;
  if (sc) drawSetAim(ctx, m, sc);
  if (m.offLine && (m.phase === 'stop' || m.phase === 'set')) drawOffLine(ctx, m);
  for (const e of ents) {
    if (e === b) drawBall(ctx, b, m);
    else if (e === r) drawRef(ctx, r, m);
    else if (e.goal) drawGoal(ctx, e.goal, e.far, m);
    else if (e.flag) drawFlag(ctx, e.rx, e.ry);
    else drawPlayer(ctx, e, m);
  }
  // particles
  for (const q of m.parts) {
    if (q.life <= 0) continue;
    proj(q.x, q.y, q.z);
    const s = Math.max(1, PK * q.size);
    ctx.globalAlpha = Math.min(1, q.life / q.max * 2);
    ctx.fillStyle = q.col;
    if (q.conf) { const w = Math.abs(Math.sin(q.ph)) * s * 1.6 + 1; ctx.fillRect(PX - w / 2, PY - s / 2, w, s); }
    else ctx.fillRect(PX - s / 2, PY - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  drawBoards(P.HW + 2.8, true);
  // weather lighting
  const wx = m.weather || 'day';
  if (wx === 'night') {
    if (!V.nightG || V.nightG.w !== W || V.nightG.h !== H) { const g = ctx.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.12, W / 2, H * 0.52, Math.max(W, H) * 0.62); g.addColorStop(0, 'rgba(8,14,40,0.24)'); g.addColorStop(0.55, 'rgba(6,10,32,0.42)'); g.addColorStop(1, 'rgba(3,6,20,0.78)'); V.nightG = { g, w: W, h: H }; }
    ctx.fillStyle = V.nightG.g; ctx.fillRect(0, 0, W, H);
  }
  else if (wx === 'rain') { ctx.fillStyle = 'rgba(30,42,60,0.24)'; ctx.fillRect(0, 0, W, H); }
  else if (wx === 'snow') { ctx.fillStyle = 'rgba(190,210,235,0.08)'; ctx.fillRect(0, 0, W, H); }
  else { ctx.fillStyle = 'rgba(255,236,190,0.05)'; ctx.fillRect(0, 0, W, H); }
  if (wx === 'rain' || wx === 'snow') precip(ctx, wx, m.phase === 'replay' ? dt * 0.55 : dt);
  // who a pass would go to
  if (m.phase === 'play') for (const c of m.ctrls) {
    const p = c.player; if (!p || m.ball.owner !== p) continue;
    const d = c.dev, mg = Math.hypot(d.s.x, d.s.y);
    const ax = mg > 0.2 ? d.s.x / mg : Math.cos(p.face), ay = mg > 0.2 ? d.s.y / mg : Math.sin(p.face);
    const q = m.pickReceiver(p, ax, ay, 'ground');
    if (!q || q.gone) continue;
    proj(q.rx, q.ry, 0);
    ctx.globalAlpha = 0.65; ctx.strokeStyle = c.col; ctx.lineWidth = Math.max(1.5, PK * 0.05); ctx.setLineDash([PK * 0.22, PK * 0.16]);
    ctx.beginPath(); ctx.ellipse(PX, PY, PK * 0.55, PK * 0.55 * V.sinT, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  // overhead UI per human player
  for (const c of m.ctrls) {
    const p = c.player; if (!p || p.gone || p.off) continue;
    proj(p.rx, p.ry, 2.25 + p.z);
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
  if (m.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${m.flash * 0.25})`; ctx.fillRect(0, 0, W, H); }
  // vignette
  if (!V.vig || V.vig.w !== W || V.vig.h !== H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); V.vig = { g, w: W, h: H };
  }
  ctx.fillStyle = V.vig.g; ctx.fillRect(0, 0, W, H);
}
function shadow(ctx, x, y, r, z) {
  proj(x, y, 0);
  const s = r * (1 + z * 0.15);
  const wx = View.wx;
  if (wx === 'day') {
    ctx.beginPath(); ctx.ellipse(PX + PK * 0.2, PY - PK * 0.05, PK * s * 1.05, PK * s * View.sinT, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(PX + PK * (0.55 + z * 0.4), PY - PK * (0.16 + z * 0.1), PK * s * 0.9, PK * s * View.sinT * 0.6, -0.3, 0, TAU); ctx.fill();
    return;
  }
  ctx.beginPath(); ctx.ellipse(PX, PY, PK * s, PK * s * View.sinT, 0, 0, TAU); ctx.fill();
  if (wx !== 'night') return;
  // floodlight shadows
  ctx.globalAlpha = 0.4;
  for (const [ox, oy, a] of [[0.42, -0.12, -0.35], [-0.42, -0.12, 0.35], [0.38, 0.1, 0.35], [-0.38, 0.1, -0.35]]) { ctx.beginPath(); ctx.ellipse(PX + PK * ox, PY + PK * oy, PK * s * 1.1, PK * s * View.sinT * 0.5, a, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}
const PAT_M = new DOMMatrix();
function drawStands(m) {
  const V = View, ctx = V.ctx;
  const ex = m ? m.excite : 0;
  const bounce = Math.sin(V.t * 18) * ex * 2.5 * V.dpr;
  const fill = (pts, pat, ax, ay, az) => {
    poly(ctx, pts);
    proj(ax, ay, az);
    const s = PK / 14;
    PAT_M.a = s; PAT_M.d = s * 0.8; PAT_M.e = PX; PAT_M.f = PY + bounce;
    pat.setTransform(PAT_M);
    ctx.fillStyle = pat; ctx.fill();
  };
  const yf = -P.HW - 5, yb = -P.HW - 30, xs = P.HL + 7, xb = P.HL + 30;
  // side stands behind goals
  for (const s of [-1, 1]) {
    fill([[s * xs, yf + 2, 0.8], [s * xb, yb, 18], [s * xb, P.HW + 22, 18], [s * xs, P.HW + 12, 0.8]], V.crowdPat2, s * xs, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; poly(ctx, [[s * xs, yf + 2, 0.8], [s * xb, yb, 18], [s * xb, P.HW + 22, 18], [s * xs, P.HW + 12, 0.8]]); ctx.fill();
  }
  // far stand
  fill([[-xs - 2, yf, 0.8], [xs + 2, yf, 0.8], [xb, yb, 18], [-xb, yb, 18]], V.crowdPat, 0, yf, 1);
  // front wall of far stand
  ctx.fillStyle = '#20262c'; poly(ctx, [[-xs - 2, yf, 0], [xs + 2, yf, 0], [xs + 2, yf, 1.0], [-xs - 2, yf, 1.0]]); ctx.fill();
  // floodlight glow
  for (const s of [-1, 1]) {
    proj(s * (P.HL + 12), yb - 2, 30);
    if (PY > -200) {
      const r = PK * 9; const gg = ctx.createRadialGradient(PX, PY, 0, PX, PY, r);
      gg.addColorStop(0, 'rgba(255,250,225,0.55)'); gg.addColorStop(0.15, 'rgba(255,250,225,0.18)'); gg.addColorStop(1, 'rgba(255,250,225,0)');
      ctx.fillStyle = gg; ctx.fillRect(PX - r, PY - r, r * 2, r * 2);
      ctx.fillStyle = '#fffbe8';
      for (let i = 0; i < 6; i++) { ctx.fillRect(PX - PK * 1.8 + i * PK * 0.65, PY - PK * 0.3, PK * 0.45, PK * 0.45); }
    }
  }
}
function drawBoards(y, near) {
  const V = View, ctx = V.ctx, h = 0.9;
  const seg = 8, x0 = -P.HL - 4;
  const n = Math.ceil((P.L + 8) / seg);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * seg, c = a + seg;
    proj(a, y, h); const p0x = PX, p0y = PY;
    proj(c, y, h); const p1x = PX, p1y = PY;
    proj(a, y, 0); const p2x = PX, p2y = PY;
    if (Math.max(p0x, p1x) < 0 || Math.min(p0x, p1x) > V.W || p2y < 0 || p0y > V.H) continue;
    ctx.setTransform((p1x - p0x) / 400, (p1y - p0y) / 400, (p2x - p0x) / 45, (p2y - p0y) / 45, p0x, p0y);
    ctx.drawImage(boardTex(i, near), 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
// one ad board, 400 x 45 pixels for 8 x 0.9 m, drawn once so no text is laid out per frame
function boardTex(i, near) {
  const V = View, key = i + (near ? 100 : 0), cache = V.boards || (V.boards = {});
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = 400; c.height = 45;
  const g = c.getContext('2d'), col = AD_COLS[(i + (near ? 3 : 0)) % AD_COLS.length];
  g.fillStyle = col[0]; g.fillRect(0, 0, 400, 45);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 41, 400, 4);
  g.fillStyle = col[1]; g.font = '900 29px Rubik, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ADS[(i * 3 + (near ? 5 : 0)) % ADS.length], 200, 23.5);
  return cache[key] = c;
}
function drawFlag(ctx, x, y) {
  proj(x, y, 0); const bx = PX, by = PY; proj(x, y, 1.5); const tx = PX, ty = PY, k = PK;
  ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = Math.max(1, k * 0.05); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  const w = Math.sin(View.t * 6 + x) * 0.1;
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + k * (0.5 + w), ty + k * 0.12); ctx.lineTo(tx, ty + k * 0.32); ctx.closePath(); ctx.fill();
}
function drawGoal(ctx, s, far, m) {
  const gx = s * P.HL, back = gx + s * P.GD, hy = P.GW / 2, Hh = P.GH, bh = P.GH - 0.55;
  const net = m.nets[s > 0 ? 1 : 0];
  const bul = (y, z) => s * net.a * Math.exp(-((y - net.y) ** 2 + (z - net.z) ** 2) / 1.2);
  const V = View;
  ctx.lineWidth = Math.max(1, View.dpr * 0.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  if (far) {
    // net back fill
    ctx.fillStyle = 'rgba(230,235,240,0.08)';
    poly(ctx, [[back, -hy, 0], [back, hy, 0], [back, hy, bh], [back, -hy, bh]]); ctx.fill();
    poly(ctx, [[gx, -hy, Hh], [gx, hy, Hh], [back, hy, bh], [back, -hy, bh]]); ctx.fill();
    poly(ctx, [[gx, -hy, 0], [back, -hy, 0], [back, -hy, bh], [gx, -hy, Hh]]); ctx.fill();
    ctx.beginPath();
    // back net grid with bulge
    for (let i = 0; i <= 16; i++) {
      const y = -hy + (2 * hy) * i / 16;
      for (let j = 0; j <= 6; j++) { const z = bh * j / 6; proj(back + bul(y, z), y, z); if (j) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); }
    }
    for (let j = 0; j <= 6; j++) {
      const z = bh * j / 6;
      for (let i = 0; i <= 16; i++) { const y = -hy + (2 * hy) * i / 16; proj(back + bul(y, z), y, z); if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); }
    }
    // roof
    for (let i = 0; i <= 16; i += 2) { const y = -hy + (2 * hy) * i / 16; proj(gx, y, Hh); ctx.moveTo(PX, PY); proj(back + bul(y, bh), y, bh); ctx.lineTo(PX, PY); }
    for (let j = 1; j < 4; j++) { const f = j / 4, x = lerp(gx, back, f), z = lerp(Hh, bh, f); proj(x, -hy, z); ctx.moveTo(PX, PY); proj(x, hy, z); ctx.lineTo(PX, PY); }
    // far side net
    for (let j = 1; j < 6; j++) { const z = bh * j / 6; proj(gx, -hy, z * Hh / bh); ctx.moveTo(PX, PY); proj(back, -hy, z); ctx.lineTo(PX, PY); }
    for (let i = 1; i < 4; i++) { const x = lerp(gx, back, i / 4); proj(x, -hy, 0); ctx.moveTo(PX, PY); proj(x, -hy, lerp(Hh, bh, i / 4)); ctx.lineTo(PX, PY); }
    ctx.stroke();
    // far post + crossbar
    postLine(ctx, gx, -hy, 0, gx, -hy, Hh);
    postLine(ctx, gx, -hy, Hh, gx, hy, Hh);
  } else {
    ctx.fillStyle = 'rgba(230,235,240,0.07)';
    poly(ctx, [[gx, hy, 0], [back, hy, 0], [back, hy, bh], [gx, hy, Hh]]); ctx.fill();
    ctx.beginPath();
    for (let j = 1; j < 6; j++) { const z = bh * j / 6; proj(gx, hy, z * Hh / bh); ctx.moveTo(PX, PY); proj(back, hy, z); ctx.lineTo(PX, PY); }
    for (let i = 1; i < 4; i++) { const x = lerp(gx, back, i / 4); proj(x, hy, 0); ctx.moveTo(PX, PY); proj(x, hy, lerp(Hh, bh, i / 4)); ctx.lineTo(PX, PY); }
    proj(gx, hy, 0); ctx.moveTo(PX, PY); proj(back, hy, 0); ctx.lineTo(PX, PY); proj(back, -hy, 0); ctx.lineTo(PX, PY);
    ctx.stroke();
    postLine(ctx, gx, hy, 0, gx, hy, Hh);
  }
}
function postLine(ctx, x0, y0, z0, x1, y1, z1) {
  proj(x0, y0, z0); const ax = PX, ay = PY, k = PK; proj(x1, y1, z1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = k * 0.16; ctx.beginPath(); ctx.moveTo(ax + k * 0.03, ay + k * 0.02); ctx.lineTo(PX + k * 0.03, PY + k * 0.02); ctx.stroke();
  ctx.strokeStyle = '#f7f7f7'; ctx.lineWidth = k * 0.13; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(PX, PY); ctx.stroke();
  ctx.lineWidth = Math.max(1, View.dpr * 0.8);
}
function drawBall(ctx, b, m) {
  const V = View;
  proj(b.rx, b.ry, b.rz + BALL_R);
  const k = PK, r = Math.max(2.5 * V.dpr, k * 0.2), x = PX, y = PY;
  const sp = Math.hypot(b.vx, b.vy);
  // trail
  const tr = V.trail;
  tr.push(x, y); if (tr.length > 16) tr.splice(0, 2);
  if (sp > 13 && m.phase !== 'replay') {
    ctx.lineCap = 'round';
    for (let i = 2; i < tr.length; i += 2) { ctx.strokeStyle = b.hot ? `rgba(255,${150 - i * 4},60,${(i / tr.length) * 0.6})` : `rgba(255,255,255,${(i / tr.length) * 0.35})`; ctx.lineWidth = r * 2 * (i / tr.length); ctx.beginPath(); ctx.moveTo(tr[i - 2], tr[i - 1]); ctx.lineTo(tr[i], tr[i + 1]); ctx.stroke(); }
  } else tr.length = 0;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  if (m.weather === 'snow') { g.addColorStop(0, '#ffd2a0'); g.addColorStop(0.6, '#ff7a1a'); g.addColorStop(1, '#a8420a'); }
  else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e9edf0'); g.addColorStop(1, '#9aa3aa'); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // panels
  ctx.fillStyle = '#20262c';
  const rot = b.rot, dir = Math.atan2(b.vy * V.sinT, b.vx);
  for (let i = 0; i < 3; i++) {
    const ph = rot + i * TAU / 3, c = Math.cos(ph);
    if (c < -0.2) continue;
    const off = Math.sin(ph) * r * 0.55, ox = Math.cos(dir) * off, oy = Math.sin(dir) * off;
    const pr = r * 0.32 * (0.5 + c * 0.5);
    ctx.beginPath(); ctx.arc(x + ox + (i - 1) * r * 0.25 * Math.sin(dir), y + oy - (i - 1) * r * 0.25 * Math.cos(dir), pr, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
}

// ---------- characters ----------
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function drawPlayer(ctx, p, m) {
  const t = p.team, gk = p.gk;
  const kit = t.kit;
  const look = {
    shirt: gk ? t.gkCol : kit[0], second: gk ? shade(t.gkCol, -0.35) : kit[1], shorts: gk ? '#22262b' : kit[2], socks: gk ? t.gkCol : kit[3], num: gk ? '#14181c' : kit[4],
    pat: gk ? 'plain' : t.pat, skin: p.ros.skin, hair: p.ros.hair, hs: p.ros.hairStyle, gloves: gk,
  };
  figure(ctx, p.rx, p.ry, p.z, p.face, Math.hypot(p.vx, p.vy), p.anim, p.state, p.st, p.kickT, p.diveDir, look, p.num, m.ball.held === p || p.state === 'throw', null, m.phase === 'goal' || m.phase === 'replay' ? p.pose : null);
  if (p.yellow && !p.off) { proj(p.rx, p.ry, 2.05 + p.z); }
  // cartoon stars circling a player who is down injured
  if (p.hurtT > 0) {
    const t = m.time * 4, k = PK;
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) {
      const a = t + i * TAU / 3;
      proj(p.rx + Math.cos(a) * 0.45, p.ry + Math.sin(a) * 0.45, 0.75);
      star(ctx, PX, PY, k * 0.13, a);
    }
  }
}
function star(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr_ = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); }
  ctx.closePath(); ctx.fill();
}
// set-piece aim: a dashed flight path from the ball to the planned target, with
// an arc for lofted balls and a ring on the landing spot or the receiver
function drawSetAim(ctx, m, c) {
  const tk = m.set.taker, b = m.ball, V = View;
  const kind = tk.chargeK || 'pass', pw = tk.chargeK ? tk.charge : 0.5;
  const pl = m.setPlan(kind, Math.cos(tk.face), Math.sin(tk.face), pw);
  const d = dist(b.x, b.y, pl.tx, pl.ty);
  const z0 = pl.mode === 'throw' ? 2.05 : 0.05;
  const h = pl.mode === 'lob' ? clamp(d * 0.16, 1.5, 6) : pl.mode === 'drive' ? clamp(d * 0.05, 0.6, 1.6) : pl.mode === 'throw' ? 0.6 : 0;
  const pulse = 0.75 + 0.25 * Math.sin(m.time * 7);
  ctx.strokeStyle = c.col; ctx.lineWidth = Math.max(2, PK * 0.09); ctx.setLineDash([PK * 0.4, PK * 0.3]);
  ctx.lineDashOffset = -m.time * PK * 1.6;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  const n = h > 0 ? 18 : 1;
  for (let i = 0; i <= n; i++) {
    const s = i / n, z = lerp(z0, 0.05, s) + 4 * h * s * (1 - s);
    proj(lerp(b.x, pl.tx, s), lerp(b.y, pl.ty, s), z);
    if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY);
  }
  ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  // end marker: receiver ring for passes, landing ring for everything else
  const ex = pl.q && pl.mode === 'pass' ? pl.q.rx : pl.tx, ey = pl.q && pl.mode === 'pass' ? pl.q.ry : pl.ty;
  proj(ex, ey, 0);
  const r = PK * (pl.mode === 'shot' ? 0.35 : 0.6) * pulse;
  ctx.lineWidth = Math.max(2, PK * 0.07);
  ctx.beginPath(); ctx.ellipse(PX, PY, r, r * V.sinT, 0, 0, TAU); ctx.stroke();
  if (pl.mode !== 'pass') { ctx.fillStyle = c.col; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(PX, PY, r, r * V.sinT, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}
// the offside line at the moment of the pass, with a marker where the offending player stood
function drawOffLine(ctx, m) {
  const o = m.offLine, a = clamp(1.6 - o.t * 0.45, 0, 1); if (a <= 0) return;
  ctx.globalAlpha = a * 0.85; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = Math.max(2, PK * 0.08);
  ctx.setLineDash([PK * 0.6, PK * 0.35]);
  ctx.beginPath(); proj(o.x, -P.HW, 0.02); ctx.moveTo(PX, PY); proj(o.x, P.HW, 0.02); ctx.lineTo(PX, PY); ctx.stroke();
  ctx.setLineDash([]);
  // a red cross on the spot, joined to the line so the gap reads at a glance
  proj(o.x, o.py, 0.02); const lx = PX, ly = PY;
  proj(o.px, o.py, 0.02); const cx = PX, cy = PY, s = PK * 0.45;
  ctx.strokeStyle = '#ff5a4e'; ctx.setLineDash([PK * 0.25, PK * 0.2]); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]);
  ctx.lineWidth = Math.max(3, PK * 0.12);
  ctx.beginPath(); ctx.moveTo(cx - s, cy - s * View.sinT); ctx.lineTo(cx + s, cy + s * View.sinT); ctx.moveTo(cx + s, cy - s * View.sinT); ctx.lineTo(cx - s, cy + s * View.sinT); ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawRef(ctx, r, m) {
  const look = { shirt: '#14181c', second: '#e8ff3a', shorts: '#14181c', socks: '#14181c', num: '#e8ff3a', pat: 'sleeves', skin: '#c68a5e', hair: '#1f1611', hs: 1 };
  figure(ctx, r.rx, r.ry, 0, r.face, Math.hypot(r.vx, r.vy), r.anim, r.card ? 'card' : 'run', 0, 0, 0, look, 0, false, r.card);
}
function figure(ctx, x, y, z, face, speed, anim, state, st, kickT, diveDir, L, num, holding, card, pose) {
  const V = View;
  if (x !== null) proj(x, y, z);
  const k = PK, cz = V.cosT, sx = PX, sy = PY;
  if (x !== null && (sx < -k * 3 || sx > V.W + k * 3 || sy < -k * 4 || sy > V.H + k * 3)) return;
  const fx = Math.cos(face), fy = Math.sin(face);
  const view = fy > 0.5 ? 'front' : fy < -0.5 ? 'back' : 'side';
  const hs = fx >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(k, k * cz);
  // local: x metres right, y = -z metres (up negative), with vertical squash by cz
  let rot = 0, lift = 0;
  if (state === 'slide') { rot = hs * -1.15; lift = 0.18; }
  else if (state === 'fallen' || state === 'down') { rot = hs * -1.45; lift = 0.2; }
  else if (state === 'getup') { rot = hs * -1.45 * Math.max(0, 1 - st / 0.5); lift = 0.2 * Math.max(0, 1 - st / 0.5); }
  else if (state === 'dive') { rot = (diveDir || hs) * hs * 1.35 * Math.min(1, st * 5); lift = 0.3 + 0.6 * Math.sin(Math.min(1, st / 0.6) * Math.PI); }
  else if (state === 'stumble') rot = hs * 0.35 * Math.sin(Math.min(1, st / 0.38) * Math.PI);
  else if (state === 'tackle') rot = hs * 0.25;
  else if (state === 'bicycle') { rot = hs * Math.min(Math.PI * 1.1, st * 9); lift = 0.9; }
  if (rot) { ctx.translate(0, -lift); ctx.rotate(rot); }
  if (pose === 'knee') { ctx.translate(0, 0.42); ctx.rotate(-hs * 0.12); }
  const amp = state === 'run' || state === 'card' || state === 'walk' ? clamp(speed / 6.5, 0, 1) : 0;
  const ph = anim;
  const s1 = Math.sin(ph), c1 = Math.cos(ph);
  if (!rot && !pose && amp > 0.25) { ctx.translate(0, -Math.abs(Math.cos(ph)) * 0.05 * amp); if (view === 'side') ctx.rotate(hs * 0.13 * amp); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const OL = 'rgba(15,18,22,0.55)';
  const side = view === 'side';
  const hipZ = 0.8, legW = 0.15;
  // legs
  const legs = [[-1, s1, Math.max(0, -c1)], [1, -s1, Math.max(0, c1)]];
  for (const [sd, sw, up] of legs) {
    let ox = side ? hs * sw * 0.34 * amp : sd * 0.1;
    let oz = up * 0.22 * amp;
    let dy = side ? 0 : (view === 'front' ? -1 : 1) * sw * 0.1 * amp;
    if (kickT > 0 && sd === 1) { const kk = Math.sin(clamp(kickT / 0.3, 0, 1) * Math.PI); ox = side ? hs * 0.45 * kk : sd * 0.12; oz = 0.3 * kk; }
    if (state === 'slide') { ox = hs * (sd > 0 ? 0.55 : 0.3); oz = sd > 0 ? 0.05 : 0.15; }
    if (state === 'celebrate' && z > 0.05) { oz = 0.15; }
    if (pose === 'knee') { ox = side ? -hs * (sd > 0 ? 0.42 : 0.3) : sd * 0.14; oz = 0.42; dy = 0; }
    const hx = side ? hs * 0.02 * sd : sd * 0.1;
    ctx.strokeStyle = OL; ctx.lineWidth = legW + 0.05;
    ctx.beginPath(); ctx.moveTo(hx, -hipZ); ctx.lineTo(ox, -oz - 0.05 + dy); ctx.stroke();
    ctx.strokeStyle = side && sd < 0 ? shade(L.socks, -0.2) : L.socks; ctx.lineWidth = legW;
    ctx.beginPath(); ctx.moveTo(hx, -hipZ + 0.1); ctx.lineTo(ox, -oz - 0.05 + dy); ctx.stroke();
    ctx.strokeStyle = L.skin; ctx.lineWidth = legW * 0.95;
    ctx.beginPath(); ctx.moveTo(hx, -hipZ); ctx.lineTo(lerp(hx, ox, 0.45), lerp(-hipZ, -oz - 0.05 + dy, 0.45)); ctx.stroke();
    // boot
    ctx.fillStyle = '#16191d';
    ctx.beginPath(); ctx.ellipse(ox + (side ? hs * 0.06 : 0), -oz - 0.03 + dy, side ? 0.13 : 0.08, 0.07, 0, 0, TAU); ctx.fill();
  }
  // shorts
  const tw = side ? 0.36 : 0.5;
  ctx.fillStyle = L.shorts; rr(ctx, -tw / 2 - 0.01, -0.9, tw + 0.02, 0.26, 0.06); ctx.fill();
  ctx.strokeStyle = OL; ctx.lineWidth = 0.035; ctx.stroke();
  // arms (behind torso when side)
  const armSw = -s1 * 0.3 * amp;
  const celebrate = state === 'celebrate', throwing = holding && !L.gloves || state === 'throw';
  const arm = (sd, front) => {
    const shx = side ? hs * 0.02 : sd * 0.27, shz = 1.36;
    let hx, hz;
    if (pose === 'plane') { hx = side ? hs * sd * 0.12 : sd * 0.78; hz = 1.36 + (side ? 0 : sd * 0.08); }
    else if (celebrate || state === 'bicycle') { hx = sd * 0.42 * (side ? 0.5 : 1); hz = 2.0; }
    else if (state === 'dive') { hx = sd * 0.15 + hs * 0.1; hz = 2.05; }
    else if (holding && L.gloves) { hx = (side ? hs * 0.32 : sd * 0.12); hz = 1.15; }
    else if (throwing) { hx = sd * 0.15; hz = 2.0; }
    else if (card) { hx = sd > 0 ? 0.2 : sd * 0.25; hz = sd > 0 ? 2.0 : 0.9; }
    else { hx = side ? hs * (sd * armSw) : sd * 0.33; hz = 0.92 + (side ? 0 : Math.abs(armSw) * 0.3); }
    ctx.strokeStyle = OL; ctx.lineWidth = 0.15;
    ctx.beginPath(); ctx.moveTo(shx, -shz); ctx.lineTo(hx, -hz); ctx.stroke();
    ctx.strokeStyle = L.pat === 'sleeves' ? L.second : L.shirt; if (side && !front) ctx.strokeStyle = shade(ctx.strokeStyle, -0.25);
    ctx.lineWidth = 0.11;
    ctx.beginPath(); ctx.moveTo(shx, -shz); ctx.lineTo(lerp(shx, hx, 0.45), lerp(-shz, -hz, 0.45)); ctx.stroke();
    ctx.strokeStyle = L.skin; ctx.lineWidth = 0.095;
    ctx.beginPath(); ctx.moveTo(lerp(shx, hx, 0.45), lerp(-shz, -hz, 0.45)); ctx.lineTo(hx, -hz); ctx.stroke();
    ctx.fillStyle = L.gloves ? '#f4f4f4' : L.skin; ctx.beginPath(); ctx.arc(hx, -hz, L.gloves ? 0.085 : 0.06, 0, TAU); ctx.fill();
    if (card && sd > 0) { ctx.fillStyle = card === 'Y' ? '#ffd23f' : '#ff2d2d'; ctx.fillRect(hx - 0.07, -hz - 0.24, 0.14, 0.2); }
  };
  if (side) arm(-hs, false);
  // torso
  ctx.save();
  rr(ctx, -tw / 2, -1.45, tw, 0.62, 0.12);
  ctx.fillStyle = L.shirt; ctx.fill();
  ctx.clip();
  ctx.fillStyle = L.second;
  if (L.pat === 'stripes') { for (let i = -3; i <= 3; i++) ctx.fillRect(i * 0.12 - 0.03, -1.5, 0.06, 0.7); }
  else if (L.pat === 'hoops') { for (let i = 0; i < 4; i++) ctx.fillRect(-0.4, -1.42 + i * 0.16, 0.8, 0.07); }
  else if (L.pat === 'halves') { ctx.fillRect(view === 'back' ? -0.4 : 0, -1.5, 0.4, 0.7); }
  else if (L.pat === 'sash') { ctx.beginPath(); ctx.moveTo(-0.3, -1.45); ctx.lineTo(-0.12, -1.45); ctx.lineTo(0.3, -0.95); ctx.lineTo(0.3, -0.8); ctx.closePath(); ctx.fill(); }
  // shading
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(side ? -hs * tw / 2 : tw / 4, -1.5, tw / 3 * (side ? 1 : 1), 0.7);
  ctx.restore();
  rr(ctx, -tw / 2, -1.45, tw, 0.62, 0.12); ctx.strokeStyle = OL; ctx.lineWidth = 0.035; ctx.stroke();
  // number
  if (num && k > 22 * V.dpr && (view === 'back' || side)) {
    ctx.save(); ctx.scale(1, 1 / cz * cz); ctx.fillStyle = L.num; ctx.font = '900 0.3px Rubik, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (view === 'back') ctx.fillText(String(num), 0, -1.13); else { ctx.font = '900 0.16px Rubik, system-ui, sans-serif'; ctx.fillText(String(num), -hs * 0.06, -1.25); }
    ctx.restore();
  }
  // head
  const hz = 1.66, hr = 0.2;
  ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(0, -hz, hr, 0, TAU); ctx.fill();
  ctx.strokeStyle = OL; ctx.lineWidth = 0.035; ctx.stroke();
  ctx.fillStyle = L.hair;
  ctx.beginPath();
  if (view === 'back') { ctx.arc(0, -hz, hr * 0.98, Math.PI * (L.hs === 2 ? 0.1 : 0.05), Math.PI * (L.hs === 2 ? 0.9 : 0.95), true); }
  else if (side) { ctx.arc(0, -hz, hr * 0.98, Math.PI * (hs > 0 ? 0.55 : -0.1), Math.PI * (hs > 0 ? 2.1 : 1.45), false); }
  else { ctx.arc(0, -hz, hr * 0.98, Math.PI * 1.08, Math.PI * 1.92); }
  ctx.fill();
  if (L.hs === 1) { ctx.beginPath(); ctx.arc(0, -hz - hr * 0.7, hr * 0.45, 0, TAU); ctx.fill(); }
  if (L.hs === 3 && view !== 'front') { ctx.beginPath(); ctx.arc(-hs * hr * 0.85, -hz + 0.02, hr * 0.32, 0, TAU); ctx.fill(); }
  if (view !== 'back') {
    ctx.fillStyle = '#16191d';
    if (side) { ctx.beginPath(); ctx.arc(hs * 0.11, -hz + 0.01, 0.028, 0, TAU); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(-0.07, -hz + 0.01, 0.026, 0, TAU); ctx.arc(0.07, -hz + 0.01, 0.026, 0, TAU); ctx.fill(); }
    if (celebrate) { ctx.beginPath(); ctx.arc(side ? hs * 0.08 : 0, -hz + 0.09, 0.05, 0, Math.PI); ctx.fill(); }
  }
  if (side) arm(hs, true);
  else { arm(-1, true); arm(1, true); }
  ctx.restore();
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
  ctx.fillStyle = 'rgba(12,16,20,0.82)'; rr(ctx, x, y, tw, h, 8 * u); ctx.fill();
  const chip = (cx, t) => { ctx.fillStyle = t.kit[0]; ctx.fillRect(cx, y + 8 * u, 6 * u, h - 16 * u); ctx.fillStyle = t.kit[1]; ctx.fillRect(cx + 6 * u, y + 8 * u, 3 * u, h - 16 * u); };
  chip(x + 8 * u, a);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(a.def.short, x + 22 * u, y + h / 2 + 1);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + 10 * u + nameW + 6 * u, y + 6 * u, scoreW - 12 * u, h - 12 * u);
  ctx.fillStyle = '#14181c'; ctx.textAlign = 'center'; ctx.font = `900 ${20 * u}px Rubik, system-ui, sans-serif`;
  ctx.fillText(a.score + '–' + c.score, x + 10 * u + nameW + scoreW / 2, y + h / 2 + 1);
  ctx.font = `800 ${18 * u}px Rubik, system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
  ctx.fillText(c.def.short, x + 10 * u + nameW * 2 + scoreW - 14 * u, y + h / 2 + 1);
  chip(x + 10 * u + nameW * 2 + scoreW - 10 * u, c);
  ctx.textAlign = 'center'; ctx.fillStyle = '#cfd8df'; ctx.font = `700 ${16 * u}px Rubik, system-ui, sans-serif`;
  ctx.fillText(m.clockText(), x + tw - timeW / 2 - 4 * u, y + h / 2 + 1);
  // fourth official's board, for the rest of the half once added time is shown
  if (m.addedMin && !m.so && m.phase !== 'half' && m.phase !== 'end') {
    const bx = x + tw + 6 * u, bw = 40 * u;
    ctx.fillStyle = 'rgba(12,16,20,0.82)'; rr(ctx, bx, y, bw, h, 8 * u); ctx.fill();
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
    ctx.fillStyle = 'rgba(12,16,20,0.82)'; rr(ctx, x, ty, w, 30 * u, 6 * u); ctx.fill();
    ctx.fillStyle = t.col || '#fff'; ctx.fillRect(x, ty, 5 * u, 30 * u);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, x + 16 * u, ty + 15 * u + 1);
    ctx.globalAlpha = 1;
  }
  // radar
  if (SETTINGS.radar && m.phase !== 'replay') {
    const rw = Math.min(200 * u, W * 0.26), rh = rw * P.W / P.L, rx = W / 2 - rw / 2, ry = m.ctrls.some(c => c.dev.type === 'touch') ? 14 * u : H - rh - 14 * u;
    ctx.fillStyle = 'rgba(12,30,18,0.55)'; ctx.fillRect(rx, ry, rw, rh);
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
    ctx.fillStyle = 'rgba(12,16,20,0.85)'; rr(ctx, bx, by, w, hh, 10 * u); ctx.fill();
    rows.forEach(([c, txt], i) => { const y = by + 20 * u + i * 26 * u; ctx.fillStyle = c.col; ctx.textAlign = 'left'; ctx.font = `900 ${14 * u}px Rubik, system-ui, sans-serif`; ctx.fillText(c.label, bx + 14 * u, y); ctx.fillStyle = '#fff'; ctx.font = `700 ${fs}px Rubik, system-ui, sans-serif`; ctx.fillText(txt, bx + 50 * u, y); });
    ctx.globalAlpha = 1;
  }
  // ball carrier name
  const own = m.ball.owner || m.ball.held;
  if (own && (m.phase === 'play' || m.phase === 'set')) {
    const txt = own.num + '  ' + own.name;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`;
    const w = ctx.measureText(txt).width + 26 * u, bx = 18 * u, by = H - 44 * u;
    ctx.fillStyle = 'rgba(12,16,20,0.78)'; rr(ctx, bx, by, w, 28 * u, 6 * u); ctx.fill();
    ctx.fillStyle = own.gk ? own.team.gkCol : own.team.kit[0]; ctx.fillRect(bx, by, 5 * u, 28 * u);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, bx + 14 * u, by + 14 * u + 1);
  }
  // banner
  if (m.banner) {
    const bn = m.banner, t = bn.t, al = Math.min(1, t * 5, (bn.dur - t) * 3);
    const s = bn.big ? 1 : 0.62, pop = 1 + Math.max(0, 0.25 - t) * 1.6;
    ctx.save(); ctx.globalAlpha = clamp(al, 0, 1);
    const cy = bn.big && m.phase === 'goal' ? H * 0.2 : H * 0.36;
    ctx.fillStyle = 'rgba(12,16,20,0.7)';
    const bh = (bn.sub ? 118 : 88) * u * s;
    ctx.fillRect(0, cy - bh / 2, W, bh);
    ctx.fillStyle = bn.col; ctx.fillRect(0, cy - bh / 2, W, 5 * u); ctx.fillRect(0, cy + bh / 2 - 5 * u, W, 5 * u);
    ctx.translate(W / 2, cy - (bn.sub ? 14 : 0) * u * s); ctx.scale(pop, pop);
    ctx.font = `900 italic ${66 * u * s}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center';
    { const tw = ctx.measureText(bn.text).width * pop; if (tw > W * 0.92) { const f = W * 0.92 / tw; ctx.scale(f, f); } }
    ctx.lineWidth = 6 * u * s; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeText(bn.text, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillText(bn.text, 0, 0);
    ctx.restore();
    if (bn.sub) { ctx.globalAlpha = clamp(al, 0, 1); ctx.font = `700 ${20 * u * s}px Rubik, system-ui, sans-serif`; { const tw = ctx.measureText(bn.sub).width; if (tw > W * 0.92) ctx.font = `700 ${20 * u * s * W * 0.92 / tw}px Rubik, system-ui, sans-serif`; } ctx.textAlign = 'center'; ctx.fillStyle = '#e6edf2'; ctx.fillText(bn.sub, W / 2, cy + 36 * u * s); ctx.globalAlpha = 1; }
  }
  // (replay bars drawn separately)
  if (false) {
    const bh = H * 0.07; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
    if (Math.floor(View.t * 2) % 2 === 0) { ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(28 * u, bh / 2, 8 * u, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.font = `900 italic ${24 * u}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('REPLAY', 46 * u, bh / 2 + 1);
    ctx.font = `600 ${13 * u}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText('Press pass to skip', W / 2, H - bh / 2);
  }
  // keeper holding for a human team
  const hk = m.ball.held;
  if (hk && hk.gk && hk.team.humans.length && hk.team.humans[0].dev.type !== 'net' && m.phase === 'play' && hk.state === 'hold') {
    const dv = hk.team.humans[0].dev;
    const k = [keyFor(dv, 'pass'), keyFor(dv, 'lob')];
    const hint = `Keeper has it · ${k[0]} throw it out · ${k[1]} kick it long`;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(hint).width + 28 * u;
    const hy = H - (SETTINGS.radar ? 100 : 30) * u - 50 * u;
    ctx.fillStyle = 'rgba(12,16,20,0.75)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(hint, W / 2, hy + 15 * u + 1);
  }
  // penalty: hint for a human defending
  if (m.phase === 'set' && m.set && m.set.ready && m.set.type === 'pen' && m.set.team.opp.humans.length && m.set.team.opp.humans[0].dev.type !== 'net') {
    const dv = m.set.team.opp.humans[0].dev;
    const k = [keyFor(dv, 'up'), keyFor(dv, 'down'), keyFor(dv, 'lob')];
    const hint = `Keeper: hold ${k[0]} or ${k[1]} as the kick is taken to dive · hold ${k[2]} to go high`;
    ctx.font = `700 ${14 * u}px Rubik, system-ui, sans-serif`; const w = ctx.measureText(hint).width + 28 * u;
    const hy = H - (SETTINGS.radar ? 100 : 30) * u - 88 * u;
    ctx.fillStyle = 'rgba(12,16,20,0.75)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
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
    ctx.fillStyle = 'rgba(12,16,20,0.75)'; rr(ctx, W / 2 - w / 2, hy, w, 30 * u, 15 * u); ctx.fill();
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
