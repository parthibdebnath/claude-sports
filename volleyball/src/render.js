// render.js: the beach seen from the side. The sky, sea, palms, sand, court and net are drawn once per screen size into
// one cached layer (Bg). A frame is that copy, four players drawn from a few shapes, the ball, its shadow and the HUD

let cv, ctx, W = 0, H = 0, DPR = 1;
const FONT = 'Rubik, system-ui, sans-serif';
const TEAM_COL = [['#ff6b4a', '#ff9f43'], ['#2ec5ff', '#7c6cff']];   // per team: the two players' shirts
const TEAM_NAME = ['Coral', 'Lagoon'];
const SKIN = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69'];
// k: CSS pixels per metre, x0: the screen x of the net, gy: the screen y of the sand. still: the picture behind a menu is drawn
const Cam = { k: 40, x0: 0, gy: 0, still: false };
const Bg = { c: null };
// sand puffs and spray, a fixed pool so a frame allocates nothing
const Fx = { p: Array.from({ length: 40 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, t: 1, life: 1, c: '' })), n: 0,
  clear() { for (const q of this.p) q.t = q.life = 1; },
  puff(x, y, n, col, sp) { for (let i = 0; i < n; i++) { const q = this.p[this.n = (this.n + 1) % this.p.length]; q.x = x; q.y = y; q.vx = (Math.random() - 0.5) * sp; q.vy = Math.random() * sp * 0.6; q.t = 0; q.life = 0.4 + Math.random() * 0.4; q.c = col; } },
  step(dt) { for (const q of this.p) if (q.t < q.life) { q.t += dt; q.vy -= 9 * dt; q.x += q.vx * dt; q.y = Math.max(0, q.y + q.vy * dt); } },
  live() { for (const q of this.p) if (q.t < q.life) return true; return false; },
};

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize);
  if (document.fonts) document.fonts.ready.then(() => { Bg.c = null; Cam.still = false; });
}
function resize() {
  const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false;
  // the court plus some sand either side, and 7 m of air above the sand, below the scoreboard
  const top = Math.max(64, H * 0.12);
  Cam.gy = Math.round(H * (H > W ? 0.7 : 0.84));
  Cam.k = Math.min(W / 23, (Cam.gy - top) / 6.6);
  Cam.x0 = W / 2;
  Bg.c = null;
}
const sx = x => Cam.x0 + x * Cam.k, sy = y => Cam.gy - y * Cam.k;

// ---------- the scenery, drawn once per size
function makeBg() {
  if (Bg.c) { Bg.c.width = Bg.c.height = 0; }
  const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const g = c.getContext('2d'), k = Cam.k, gy = Cam.gy, r = rng(11);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const hz = gy - k * 4.2;   // the horizon
  // sky and sun
  let gr = g.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, '#3fa8e8'); gr.addColorStop(0.7, '#8fd3f4'); gr.addColorStop(1, '#ffe2b0');
  g.fillStyle = gr; g.fillRect(0, 0, W, hz + 2);
  const sunX = W * 0.8, sunY = hz - k * 3.2;
  gr = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, k * 3); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,240,180,0.9)'); gr.addColorStop(1, 'rgba(255,240,180,0)');
  g.fillStyle = gr; g.fillRect(sunX - k * 3, sunY - k * 3, k * 6, k * 6);
  // clouds
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 5; i++) { const x = r() * W, y = hz * (0.15 + r() * 0.45), s = k * (0.6 + r() * 0.7); for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + (j - 1.5) * s * 0.9, y + (j % 2) * s * 0.15, s, s * 0.55, 0, 0, TAU); g.fill(); } }
  // a far island and the sea
  g.fillStyle = '#5d8f7a'; g.beginPath(); g.moveTo(W * 0.05, hz); g.quadraticCurveTo(W * 0.16, hz - k * 1.3, W * 0.3, hz); g.fill();
  gr = g.createLinearGradient(0, hz, 0, gy - k * 1.2); gr.addColorStop(0, '#1d8fbf'); gr.addColorStop(1, '#43c6d8');
  g.fillStyle = gr; g.fillRect(0, hz, W, gy - k * 1.2 - hz + 1);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) { const x = r() * W, y = hz + 4 + r() * (gy - k * 1.4 - hz), w = k * (0.4 + r() * 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.stroke(); }
  // the shore: foam, then the sand
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, gy - k * 1.25, W, k * 0.12);
  gr = g.createLinearGradient(0, gy - k * 1.2, 0, H); gr.addColorStop(0, '#f2d49b'); gr.addColorStop(0.3, '#ecc883'); gr.addColorStop(1, '#d9ad66');
  g.fillStyle = gr; g.fillRect(0, gy - k * 1.2, W, H);
  g.fillStyle = 'rgba(150,100,40,0.16)';
  for (let i = 0; i < 700; i++) { const x = r() * W, y = gy - k * 1.1 + r() * (H - gy + k * 1.1); g.fillRect(x, y, 1.5, 1.5); }
  // palms at both ends
  palm(g, sx(-10.6), gy - k * 1.0, k, -0.15, r); palm(g, sx(10.4), gy - k * 0.9, k * 0.92, 0.18, r);
  palm(g, sx(-12.2), gy - k * 1.1, k * 0.8, 0.1, r);
  // the court: a lane of raked sand with rope lines at both ends and along the near side
  g.fillStyle = 'rgba(255,240,210,0.35)'; g.fillRect(sx(-8), gy - k * 0.5, k * 16, k * 0.9);
  g.fillStyle = '#2c6fd1';
  g.fillRect(sx(-8) - 2, gy - k * 0.5, 4, k * 0.9); g.fillRect(sx(8) - 2, gy - k * 0.5, 4, k * 0.9);
  g.fillRect(sx(-8), gy + k * 0.38, k * 16, 3);
  // the far post, the net and the near post
  const top = sy(NET_H), tape = Math.max(3, k * 0.07);
  g.fillStyle = '#7a8796'; g.fillRect(sx(0) - k * 0.05 + k * 0.25, sy(NET_H + 0.25) - k * 0.35, k * 0.1, NET_H * k + k * 0.6);
  g.fillStyle = 'rgba(20,24,30,0.28)'; g.fillRect(sx(0) - k * 0.05, top, k * 0.34, k * 1);
  g.strokeStyle = 'rgba(20,24,30,0.5)'; g.lineWidth = 1;
  g.beginPath(); for (let y = top; y < top + k; y += k * 0.1) { g.moveTo(sx(0) - k * 0.05, y); g.lineTo(sx(0) + k * 0.29, y + k * 0.06); } g.stroke();
  g.fillStyle = '#ffffff'; g.fillRect(sx(0) - k * 0.06, top - tape / 2, k * 0.36, tape); g.fillRect(sx(0) - k * 0.06, top + k - tape / 2, k * 0.36, tape * 0.7);
  // antenna in red and white
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e63946'; g.fillRect(sx(0) - k * 0.02, top - (i + 1) * k * 0.13, k * 0.05, k * 0.13); }
  g.fillStyle = '#9aa7b6'; g.fillRect(sx(0) - k * 0.07, sy(NET_H + 0.2), k * 0.12, (NET_H + 0.2) * k + k * 0.2);
  // the umpire's stand, a little behind the net
  g.fillStyle = 'rgba(90,60,30,0.75)'; g.fillRect(sx(0.9), sy(1.4), k * 0.08, k * 1.4); g.fillRect(sx(1.5), sy(1.4), k * 0.08, k * 1.4); g.fillRect(sx(0.85), sy(1.45), k * 0.8, k * 0.12);
  g.fillStyle = '#26323e'; g.beginPath(); g.arc(sx(1.25), sy(2.05), k * 0.17, 0, TAU); g.fill(); g.fillRect(sx(1.07), sy(1.88), k * 0.36, k * 0.45);
  Bg.c = c;
}
function palm(g, x, y, k, lean, r) {
  const h = k * (5.2 + r()), tx = x + lean * h, ty = y - h;
  g.strokeStyle = '#8a6a43'; g.lineWidth = k * 0.28; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.2, y - h * 0.6, tx, ty); g.stroke();
  g.strokeStyle = 'rgba(60,40,20,0.35)'; g.lineWidth = 1.5;
  for (let i = 1; i < 12; i++) { const t = i / 12, px = x + (tx - x) * t * t * 0.4 + (tx - x) * t * 0.6, py = y + (ty - y) * t; g.beginPath(); g.moveTo(px - k * 0.14, py); g.lineTo(px + k * 0.14, py - k * 0.05); g.stroke(); }
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.55 + (r() - 0.5) * 0.2, l = k * (2.2 + r() * 0.8), ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l * 0.6 + l * 0.35;
    g.strokeStyle = i % 2 ? '#2f8f4e' : '#3aa65a'; g.lineWidth = k * 0.22;
    g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.6 - k * 0.5, ex, ey); g.stroke();
  }
  g.fillStyle = '#6b4a2a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(tx + (i - 1) * k * 0.2, ty + k * 0.2, k * 0.14, 0, TAU); g.fill(); }
}

// ---------- the scene
function drawView(M, a, dt) {
  if (!Bg.c) makeBg();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(Bg.c, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!M) return;
  const b = M.ball, bx = lerp(b.ox, b.x, a), by = lerp(b.oy, b.y, a), k = Cam.k;
  // shadows on the sand
  ctx.fillStyle = 'rgba(80,50,10,0.25)';
  for (const P of M.p) { const x = sx(lerp(P.ox, P.x, a)), y = lerp(P.oy, P.y, a); ctx.beginPath(); ctx.ellipse(x, Cam.gy + k * 0.05, k * (0.42 - y * 0.12), k * 0.09, 0, 0, TAU); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(sx(bx), Cam.gy + k * 0.05, k * Math.max(0.06, 0.2 - by * 0.02), k * 0.05, 0, 0, TAU); ctx.fill();
  // where the ball comes down
  if (SETTINGS.marker && b.live && M.phase === 'rally') {
    const t = tDown(b, BALL_R), lx = b.x + b.vx * t;
    if (t < Infinity && t > 0.05) {
      const inC = Math.abs(lx) <= COURT, col = lx < 0 ? TEAM_COL[0][0] : TEAM_COL[1][0];
      ctx.strokeStyle = inC ? col : 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.5; ctx.setLineDash(inC ? [] : [4, 4]);
      ctx.beginPath(); ctx.ellipse(sx(lx), Cam.gy + k * 0.04, k * 0.32, k * 0.08, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // the far-side players first, so the near post never covers the ball
  for (const P of M.p) drawPlayer(M, P, a);
  drawBall(bx, by, b, M.t);
  // sand
  for (const q of Fx.p) if (q.t < q.life) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.c; ctx.fillRect(sx(q.x) - 2, sy(q.y) - 2, 4, 4); }
  ctx.globalAlpha = 1;
}
function drawBall(x, y, b, t) {
  const k = Cam.k, r = Math.max(6, BALL_R * k * 1.45), X = sx(x), Y = sy(y), rot = t * (b.spin || 2) * (b.vx < 0 ? -1 : 1);
  ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.clip();
  ctx.lineWidth = r * 0.5;
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = i === 0 ? '#ffd23f' : i === 1 ? '#2ec5ff' : '#ff6b4a'; const a = rot + i * TAU / 3; ctx.beginPath(); ctx.arc(X + Math.cos(a) * r * 1.3, Y + Math.sin(a) * r * 1.3, r * 1.05, 0, TAU); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,30,20,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.stroke();
}
// a player from a few shapes. Poses: idle, run, bump (arms forward and low), set (hands over the head), spike (an arm swinging over),
// block (both arms straight up), jump and serve
function drawPlayer(M, P, a) {
  const k = Cam.k, x = sx(lerp(P.ox, P.x, a)), feet = sy(lerp(P.oy, P.y, a)), f = P.face, col = TEAM_COL[P.team][P.i];
  const hip = feet - k * 0.95, sh = feet - k * 1.55, head = feet - k * 1.82, hr = k * 0.17, lw = Math.max(3, k * 0.13);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const skin = SKIN[(P.team * 2 + P.i) % 4];
  if (P.anim === 'dive') {
    // flat out on the sand, arms reaching for the ball
    const y = feet - k * 0.2;
    ctx.strokeStyle = skin; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(x - f * k * 0.35, y); ctx.lineTo(x - f * k * 1.05, y + k * 0.06); ctx.stroke();
    ctx.fillStyle = '#1f2a44'; rr(x - f * k * 0.45 - k * 0.15, y - k * 0.13, k * 0.3, k * 0.24, k * 0.06); ctx.fill();
    ctx.fillStyle = col; rr(Math.min(x - f * k * 0.3, x + f * k * 0.35), y - k * 0.17, k * 0.65, k * 0.32, k * 0.12); ctx.fill();
    ctx.lineWidth = lw * 0.85; ctx.beginPath(); ctx.moveTo(x + f * k * 0.3, y - k * 0.05); ctx.lineTo(x + f * k * 1.05, y - k * 0.12); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x + f * k * 0.55, y - k * 0.12, hr, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + f * k * 0.55, y - k * 0.12 - hr * 0.15, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    return;
  }
  // legs
  const run = P.anim === 'run' ? Math.sin(P.x * 3.2) * 0.35 : 0, crouch = P.anim === 'bump' || P.anim === 'idle' && M.phase === 'rally' ? k * 0.12 : 0;
  ctx.strokeStyle = skin; ctx.lineWidth = lw;
  const air = P.y > 0.02, kn = air ? 0.25 : 0;
  ctx.beginPath(); ctx.moveTo(x, hip + crouch);
  ctx.lineTo(x + f * k * (0.12 + run * 0.6 + kn), hip + crouch + k * 0.45); ctx.lineTo(x + f * k * (run * 0.9) - f * k * kn * 0.6, feet - (air ? k * 0.1 : 0));
  ctx.moveTo(x, hip + crouch); ctx.lineTo(x - f * k * (0.05 + run * 0.6), hip + crouch + k * 0.45); ctx.lineTo(x - f * k * (run * 0.9 + kn * 0.3), feet - (air ? k * 0.18 : 0)); ctx.stroke();
  // shorts and shirt
  ctx.fillStyle = '#1f2a44'; rr(x - k * 0.2, hip + crouch - k * 0.08, k * 0.4, k * 0.26, k * 0.06); ctx.fill();
  ctx.fillStyle = col; rr(x - k * 0.21, sh + crouch, k * 0.42, hip - sh + k * 0.04, k * 0.12); ctx.fill();
  // arms by pose: angles from straight down, towards the way the player faces
  let a1 = 0.3, a2 = -0.2, l = k * 0.62;
  const at = P.at;
  if (P.anim === 'bump') { a1 = a2 = 1.25; }
  else if (P.anim === 'set') { a1 = a2 = 2.75; }
  else if (P.anim === 'block') { a1 = 3.05; a2 = 3.2; }
  else if (P.anim === 'spike') { const s = clamp(at / 0.18, 0, 1); a1 = lerp(3.6, 1.2, s); a2 = 1.4; }
  else if (P.anim === 'jump') { a1 = 3.4; a2 = 2.6; }
  else if (P.anim === 'serve') { a1 = P.charge >= 0 ? 3.3 + P.charge * 0.5 : 0.6; a2 = 1.3; }
  else if (P.anim === 'run') { a1 = 0.5 + run; a2 = -0.3 - run; }
  if (P.ready > 0 && (P.anim === 'idle' || P.anim === 'run')) { a1 = a2 = 1.1; }
  const ys = sh + crouch + k * 0.08;
  ctx.strokeStyle = SKIN[(P.team * 2 + P.i) % 4]; ctx.lineWidth = lw * 0.85;
  ctx.beginPath(); ctx.moveTo(x, ys); ctx.lineTo(x + f * Math.sin(a2) * l, ys + Math.cos(a2) * l); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, ys); ctx.lineTo(x + f * Math.sin(a1) * l, ys + Math.cos(a1) * l); ctx.stroke();
  // head with a cap or a band in the team colour
  ctx.fillStyle = SKIN[(P.team * 2 + P.i) % 4]; ctx.beginPath(); ctx.arc(x, head + crouch, hr, 0, TAU); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, head + crouch - hr * 0.15, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  if (P.i === 0) { ctx.fillRect(x + (f > 0 ? 0 : -hr * 1.5), head + crouch - hr * 0.55, hr * 1.5, hr * 0.32); }
  ctx.fillStyle = '#1b1b1b'; ctx.fillRect(x + f * hr * 0.45 - 1.5, head + crouch - hr * 0.1, 3, 3);
}

// ---------- HUD (CSS pixels)
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function txt(s, x, y, size, col, align = 'left', italic = true) {
  ctx.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(12,6,28,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function banner(text, sub, age, col, alpha = 1) {
  const sc = 1 + Math.max(0, 0.25 - age) * 1.6;
  ctx.save(); ctx.globalAlpha = clamp(age * 5, 0, 1) * alpha; ctx.translate(W / 2, H * 0.36); ctx.scale(sc, sc);
  const fs = Math.min(90, W / Math.max(5, text.length) * 1.3); txt(text, 0, 0, fs, col, 'center');
  if (sub) txt(sub, 0, fs * 0.72, Math.max(15, fs * 0.3), '#fff', 'center', false);
  ctx.restore();
}
function prompt(text, y) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(16,8,34,0.82)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
const NUM = Array.from({ length: 100 }, (_, i) => String(i));
function hud(G) {
  const M = G.m, u = clamp(Math.min(W, H) / 22, 12, 22), dim = 'rgba(16,8,34,0.7)';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // markers over the people's players
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue;
    const x = sx(P.x), y = sy(P.y + 2.25), col = c.n === 1 ? '#ffd23f' : '#7cf25a';
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - u * 0.4, y - u * 0.5); ctx.lineTo(x + u * 0.4, y - u * 0.5); ctx.lineTo(x, y); ctx.fill();
    if (M.ctl.length > 1) txt(c.n === 1 ? 'P1' : 'P2', x, y - u * 1.05, u * 0.75, col, 'center');
  }
  // the serve power bar while a person holds the button
  const sv = M.sv;
  if (M.phase === 'serve' && sv.human && sv.charge >= 0) {
    const x = sx(sv.x) - u * 0.4, y = sy(2.6), h = u * 4;
    ctx.fillStyle = dim; rr(x - 3, y - h - 3, u * 0.8 + 6, h + 6, 6); ctx.fill();
    ctx.fillStyle = sv.charge > 0.8 ? '#ff5a5a' : sv.charge > 0.5 ? '#ffd23f' : '#7cf25a'; ctx.fillRect(x, y - h * sv.charge, u * 0.8, h * sv.charge);
  }
  // the scoreboard: two plates with the score in the middle, the server marked, sets won as pips
  const cx = W / 2, top = Math.max(10, H * 0.02), pw = Math.min(W * 0.36, u * 9.5), ph = u * 2.2;
  for (let t = 0; t < 2; t++) {
    const x = t ? cx + u * 0.3 : cx - u * 0.3 - pw;
    ctx.fillStyle = dim; rr(x, top, pw, ph, 12); ctx.fill();
    ctx.fillStyle = TEAM_COL[t][0]; rr(t ? x + pw - u * 0.45 : x, top, u * 0.45, ph, 6); ctx.fill();
    const nx = t ? x + pw - u * 0.9 : x + u * 0.9;
    txt(G.names[t], nx, top + ph * 0.36, u * 0.68, '#fff', t ? 'right' : 'left', false);
    for (let s = 0; s < M.len.sets; s++) { if (M.len.sets < 2) break; ctx.fillStyle = s < M.sets[t] ? '#ffd23f' : 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(nx + (t ? -1 : 1) * s * u * 0.6 + (t ? -u * 0.2 : u * 0.2), top + ph * 0.74, u * 0.2, 0, TAU); ctx.fill(); }
    txt(NUM[Math.min(99, M.score[t])], t ? x + u * 1.5 : x + pw - u * 1.5, top + ph / 2, u * 1.35, '#fff', 'center');
    if (M.serveTeam === t && M.phase !== 'over') { ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(t ? x + u * 2.75 : x + pw - u * 2.75, top + ph / 2, u * 0.22, 0, TAU); ctx.fill(); }
  }
  // the touches used by the team with the ball, as three dots under the scoreboard
  if (M.phase === 'rally' && M.lastTeam >= 0 && M.lastKind !== 'serve' && M.touches > 0) {
    const t = M.lastTeam, y = top + ph + u * 0.6;
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < M.touches ? TEAM_COL[t][0] : 'rgba(16,8,34,0.45)'; ctx.beginPath(); ctx.arc(cx + (t ? 1 : -1) * (u * 0.9 + i * u * 0.6), y, u * 0.2, 0, TAU); ctx.fill(); }
  }
  // set or match point
  if (M.phase === 'serve') {
    const t0 = M.pointFor(0), t1 = M.pointFor(1), w = t0 ? 0 : t1 ? 1 : -1;
    if (w >= 0) txt((w ? t1 : t0).toUpperCase() + ' · ' + G.names[w], cx, top + ph + u * 0.9, u * 0.7, '#ffd23f', 'center');
  }
  if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  if (G.help && G.helpT > 0) prompt(G.help, Math.min(H - 30, Cam.gy + (H - Cam.gy) * 0.55));
  // the touch stick under player 1's thumb
  const S = Input.stick;
  if (S.on) {
    const rad = stickR();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, rad, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(S.ox + clamp(S.x, -1, 1) * rad, S.oy, rad * 0.42, 0, TAU); ctx.fill();
  }
}
const stickR = () => clamp(Math.min(W, H) * 0.12, 40, 80);
