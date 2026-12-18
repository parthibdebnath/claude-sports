// render.js: camera, the cached court and stadium, players, ball or shuttle, effects and HUD
// The court, stands and net never move, so they are drawn once per resize into two layers. Each frame only
// draws the players, the ball and the HUD on top

let cv, ctx, W = 0, H = 0, DPR = 1, PX = 0, PY = 0, PK = 0;
const CAM = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0, rx: 1, F: 1, cx: 0, cy: 0 };
let bgLayer = null, netLayer = null, layerKey = '';

// look from (x, y, z) towards (tx, ty, tz)
function setCam(x, y, z, tx, ty, tz) {
  let fx = tx - x, fy = ty - y, fz = tz - z; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
  // right = forward x up(0,0,1), then the true up = right x forward
  let rx = fy, ry = -fx; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
  Object.assign(CAM, { x, y, z, fx, fy, fz, rx, ry, ux: ry * fz, uy: -rx * fz, uz: rx * fy - ry * fx });
}
// world to screen: sets PX, PY and PK (pixels per metre at that depth). Returns false behind the camera
function proj(x, y, z) {
  const dx = x - CAM.x, dy = y - CAM.y, dz = z - CAM.z, d = dx * CAM.fx + dy * CAM.fy + dz * CAM.fz;
  if (d < 0.1) return false;
  const sx = dx * CAM.rx + dy * CAM.ry, sy = dx * CAM.ux + dy * CAM.uy + dz * CAM.uz;
  PK = CAM.F / d; PX = CAM.cx + sx * PK; PY = CAM.cy - sy * PK; return true;
}
// fit the whole court, with room for the far player and the HUD, to the screen
function fitCam(S) {
  const h = S.len / 2, back = S.bounce ? 2.6 : 1.2;
  // portrait screens need a steeper, higher view to keep the court wide enough
  const tall = H > W * 0.9 ? 1.35 : 1;
  if (S.bounce) setCam(0, -h - 8.5, 10.5 * tall, 0, 0.8, 0); else setCam(0, -h - 5.2, 6.8 * tall, 0, 0.4, 0);
  CAM.F = 1; CAM.cx = 0; CAM.cy = 0;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const pts = [[-S.dhw - 1.2, -h - back, 0], [S.dhw + 1.2, -h - back, 0], [-S.dhw - 1.2, h + back, 0], [S.dhw + 1.2, h + back, 0], [0, h + back, 2.3], [0, -h - 0.6, 2.1]];
  for (const [x, y, z] of pts) { proj(x, y, z); x0 = Math.min(x0, PX); x1 = Math.max(x1, PX); y0 = Math.min(y0, PY); y1 = Math.max(y1, PY); }
  const top = Math.max(64, H * 0.1), bot = isTouch ? H * 0.04 : H * 0.03;
  const F = Math.min(W * 0.96 / (x1 - x0), (H - top - bot) / (y1 - y0));
  CAM.F = F; CAM.cx = W / 2 - (x0 + x1) / 2 * F; CAM.cy = top - y0 * F + Math.max(0, (H - top - bot - (y1 - y0) * F) * 0.5);
}

function initView(canvas) {
  cv = canvas; ctx = cv.getContext('2d');
  const rs = () => { DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); layerKey = ''; };
  addEventListener('resize', rs); rs();
}

// ---------- cached layers
function layer() { const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); return [c, g]; }
function poly(g, pts, fill, stroke, lw) {
  g.beginPath(); for (const [x, y, z] of pts) { proj(x, y, z || 0); g.lineTo(PX, PY); } g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
}
function line3(g, a, b, col, w) { g.beginPath(); proj(a[0], a[1], a[2] || 0); g.moveTo(PX, PY); proj(b[0], b[1], b[2] || 0); g.lineTo(PX, PY); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
function ensureLayers(m) {
  const key = W + 'x' + H + m.sport + (m.surf ? m.surf.name : '');
  if (key === layerKey) return; layerKey = key;
  fitCam(m.S);
  [bgLayer] = layer(); drawBackground(bgLayer.getContext('2d'), m);
  [netLayer] = layer(); drawNet(netLayer.getContext('2d'), m.S);
}
function drawBackground(g, m) {
  const S = m.S, h = S.len / 2, tennis = S.bounce, surf = m.surf;
  // seeded randomness, so a resize does not reshuffle the crowd
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (tennis) {
    const sky = g.createLinearGradient(0, 0, 0, H * 0.5); sky.addColorStop(0, '#5fa8e8'); sky.addColorStop(1, '#bfe2f7');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // stands behind and beside the court, with the crowd as dots
    const B = h + 9, Wd = S.dhw + 9;
    poly(g, [[-Wd - 8, B, 0], [Wd + 8, B, 0], [Wd + 12, B + 10, 9], [-Wd - 12, B + 10, 9]], '#3a3550');
    for (const sd of [-1, 1]) poly(g, [[sd * Wd, -h - 9, 0], [sd * Wd, B, 0], [sd * (Wd + 12), B + 10, 9], [sd * (Wd + 12), -h - 14, 9]], '#332e48');
    const cols = ['#f2d0b0', '#ffffff', '#e94f4f', '#4f8fe9', '#ffd23f', '#8be06b', '#2a2a3a', '#d98fd9'];
    for (let i = 0; i < 900; i++) {
      const u = r(), v = r(); let x, y, z;
      if (i < 420) { x = lerp(-Wd - 10, Wd + 10, u); y = B + 0.6 + v * 9; z = (y - B) * 0.9 + 0.4; }
      else { const sd = i % 2 ? 1 : -1; y = lerp(-h - 10, B, u); x = sd * (Wd + 0.6 + v * 11); z = (Math.abs(x) - Wd) * 0.75 + 0.4; }
      if (!proj(x, y, z)) continue; g.fillStyle = cols[(r() * cols.length) | 0]; const s = Math.max(1.2, PK * 0.32); g.fillRect(PX - s / 2, PY - s, s, s * 1.3);
    }
    // the surround and the court
    poly(g, [[-Wd, -h - 9, 0], [Wd, -h - 9, 0], [Wd, B, 0], [-Wd, B, 0]], surf.out);
    if (surf.name === 'Grass') for (let i = -8; i < 8; i++) poly(g, [[-Wd, i * 2.4, 0], [Wd, i * 2.4, 0], [Wd, i * 2.4 + 1.2, 0], [-Wd, i * 2.4 + 1.2, 0]], 'rgba(255,255,255,.05)');
    poly(g, [[-S.dhw, -h, 0], [S.dhw, -h, 0], [S.dhw, h, 0], [-S.dhw, h, 0]], surf.court);
    if (surf.name === 'Clay') for (let i = 0; i < 260; i++) { proj(lerp(-Wd, Wd, r()), lerp(-h - 8, B, r()), 0); g.fillStyle = 'rgba(120,50,20,.18)'; g.fillRect(PX, PY, 2, 1); }
    // the wall behind the far baseline, with the umpire's chair at the net
    poly(g, [[-Wd, B, 0], [Wd, B, 0], [Wd, B, 1.2], [-Wd, B, 1.2]], '#1e5a3a');
    g.fillStyle = 'rgba(255,255,255,.85)'; proj(0, B, 0.6); g.font = `800 ${Math.max(9, PK * 0.75)}px Rubik,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RALLY POINT  ·  CLAUDE SPORTS RESORT', PX, PY);
    const ux = S.dhw + 1.4; line3(g, [ux, 0, 0], [ux, 0, 2.2], '#24324a', Math.max(2, PK * 0.08)); poly(g, [[ux - 0.4, -0.3, 2.2], [ux + 0.4, -0.3, 2.2], [ux + 0.4, 0.3, 2.2], [ux - 0.4, 0.3, 2.2]], '#2d4a6a');
    // lines: doubles and singles sidelines, baselines, service lines, the centre service line and centre marks
    const lc = surf.line, lw = y => { proj(0, y, 0); return Math.max(1, PK * 0.05); };
    const L = (a, b) => line3(g, a, b, lc, lw((a[1] + b[1]) / 2));
    for (const sd of [-1, 1]) { L([sd * S.dhw, -h], [sd * S.dhw, h]); L([sd * S.hw, -h], [sd * S.hw, h]); L([-S.dhw, sd * h], [S.dhw, sd * h]); L([-S.hw, sd * S.svc], [S.hw, sd * S.svc]); L([0, sd * h], [0, sd * (h - 0.25)]); }
    L([0, -S.svc], [0, S.svc]);
  } else {
    // an indoor hall: dark walls, banners, a wooden floor and a green court
    g.fillStyle = '#1c1830'; g.fillRect(0, 0, W, H);
    const B = h + 5, Wd = S.dhw + 6;
    poly(g, [[-Wd, B, 0], [Wd, B, 0], [Wd, B, 7], [-Wd, B, 7]], '#2b2547');
    for (let i = 0; i < 5; i++) { const x = -Wd + 1 + i * (2 * Wd - 2) / 5; poly(g, [[x + 0.3, B, 3.2], [x + 2.3, B, 3.2], [x + 2.3, B, 4.4], [x + 0.3, B, 4.4]], ['#ff4f8b', '#3fb6ff', '#ffd23f', '#6ee37a', '#b98cff'][i]); }
    for (const sd of [-1, 1]) poly(g, [[sd * Wd, -h - 6, 0], [sd * Wd, B, 0], [sd * Wd, B, 7], [sd * Wd, -h - 6, 7]], '#231e3d');
    poly(g, [[-Wd, -h - 6, 0], [Wd, -h - 6, 0], [Wd, B, 0], [-Wd, B, 0]], '#b9824c');
    for (let i = -12; i <= 12; i++) line3(g, [i * 0.6, -h - 6], [i * 0.6, B], 'rgba(90,50,20,.18)', 1);
    poly(g, [[-S.dhw - 0.4, -h - 0.4, 0], [S.dhw + 0.4, -h - 0.4, 0], [S.dhw + 0.4, h + 0.4, 0], [-S.dhw - 0.4, h + 0.4, 0]], '#2f7a52');
    const lc = '#f4f4f4', L = (a, b) => { proj(0, (a[1] + b[1]) / 2, 0); line3(g, a, b, lc, Math.max(1, PK * 0.04)); };
    const lsl = h - 0.76;
    for (const sd of [-1, 1]) { L([sd * S.dhw, -h], [sd * S.dhw, h]); L([sd * S.hw, -h], [sd * S.hw, h]); L([-S.dhw, sd * h], [S.dhw, sd * h]); L([-S.dhw, sd * S.svc], [S.dhw, sd * S.svc]); L([-S.dhw, sd * lsl], [S.dhw, sd * lsl]); L([0, sd * S.svc], [0, sd * h]); }
    // lights in the roof
    for (let i = -1; i <= 1; i++) { const gr = g.createRadialGradient(W / 2 + i * W * 0.3, 0, 0, W / 2 + i * W * 0.3, 0, W * 0.25); gr.addColorStop(0, 'rgba(255,250,220,.18)'); gr.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.4); }
  }
}
function drawNet(g, S) {
  const half = S.dhw + (S.bounce ? 0.914 : 0), steps = 24;
  // the mesh: a translucent band with a grid, then the white tape and the posts
  g.beginPath();
  for (let i = 0; i <= steps; i++) { const x = -half + 2 * half * i / steps; proj(x, 0, netH(S, x)); g.lineTo(PX, PY); }
  const lo = S.bounce ? 0 : S.netC - 0.76;
  for (let i = steps; i >= 0; i--) { const x = -half + 2 * half * i / steps; proj(x, 0, lo); g.lineTo(PX, PY); }
  g.closePath(); g.fillStyle = 'rgba(20,20,30,.35)'; g.fill();
  g.strokeStyle = 'rgba(20,20,30,.45)'; g.lineWidth = 1;
  for (let x = -half; x <= half; x += 0.25) { g.beginPath(); proj(x, 0, lo); g.moveTo(PX, PY); proj(x, 0, netH(S, x)); g.lineTo(PX, PY); g.stroke(); }
  for (let z = lo + 0.15; z < S.netP; z += 0.15) { g.beginPath(); let first = true; for (let i = 0; i <= steps; i++) { const x = -half + 2 * half * i / steps; if (z > netH(S, x)) { first = true; continue; } proj(x, 0, z); if (first) g.moveTo(PX, PY); else g.lineTo(PX, PY); first = false; } g.stroke(); }
  g.beginPath(); for (let i = 0; i <= steps; i++) { const x = -half + 2 * half * i / steps; proj(x, 0, netH(S, x)); g.lineTo(PX, PY); }
  proj(0, 0, S.netC); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, PK * 0.07); g.stroke();
  for (const sd of [-1, 1]) { proj(sd * half, 0, 0); const w = Math.max(2, PK * 0.09); line3(g, [sd * half, 0, 0], [sd * half, 0, S.netP + 0.03], '#dcdcdc', w); }
}

// ---------- dynamic drawing
const SKIN = ['#f1c7a0', '#c98d62', '#8a5a3c', '#e8b48a'];
function drawPlayer(m, P, a) {
  const x = lerp(P.px, P.x, a), y = lerp(P.py, P.y, a);
  if (!proj(x, y, 0)) return;
  const k = PK, gx = PX, gy = PY, run = Math.sin(P.run * 3.2), moving = Math.hypot(P.vx, P.vy) > 0.4;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(gx, gy, k * 0.42, k * 0.13, 0, 0, TAU); ctx.fill();
  const hip = gy - k * 0.9, sh = gy - k * 1.45, lw = Math.max(2, k * 0.13);
  // legs
  ctx.strokeStyle = '#f4f4f4'; ctx.lineCap = 'round'; ctx.lineWidth = lw;
  const st = moving ? run * k * 0.22 : 0;
  ctx.beginPath(); ctx.moveTo(gx - k * 0.1, hip); ctx.lineTo(gx - k * 0.14 + st, gy - k * 0.04); ctx.moveTo(gx + k * 0.1, hip); ctx.lineTo(gx + k * 0.14 - st, gy - k * 0.04); ctx.stroke();
  ctx.strokeStyle = SKIN[P.i % 4]; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(gx - k * 0.1, hip + k * 0.2); ctx.lineTo(gx - k * 0.14 + st, gy - k * 0.1); ctx.moveTo(gx + k * 0.1, hip + k * 0.2); ctx.lineTo(gx + k * 0.14 - st, gy - k * 0.1); ctx.stroke();
  // shorts and shirt
  ctx.fillStyle = '#20243a'; ctx.fillRect(gx - k * 0.2, hip - k * 0.05, k * 0.4, k * 0.24);
  ctx.fillStyle = P.color; rrect(gx - k * 0.22, sh, k * 0.44, hip - sh + k * 0.02, k * 0.08); ctx.fill();
  // head
  ctx.fillStyle = SKIN[P.i % 4]; ctx.beginPath(); ctx.arc(gx, sh - k * 0.16, k * 0.14, 0, TAU); ctx.fill();
  ctx.fillStyle = P.i ? '#3a2416' : '#1d1d24'; ctx.beginPath(); ctx.arc(gx, sh - k * 0.2, k * 0.14, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = P.color; ctx.fillRect(gx - k * 0.15, sh - k * 0.24, k * 0.3, k * 0.04);
  // arm and racket: back while charging, sweeping through on a swing
  const dir = P.swingDir || 1, shx = gx + dir * k * 0.2, shy = sh + k * 0.06;
  let ang;
  if (P.swing > 0) ang = lerp(1.2, -2.0, P.swing);
  else if (P.ready) ang = -2.1 - Math.min(1, P.ready.t * 2) * 0.4;
  else if (m.phase === 'toss' && P === m.server && m.S.bounce) ang = -2.6;
  else ang = 0.5;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const hx = shx + dir * ca * k * 0.5, hy = shy - sa * k * 0.42;
  ctx.strokeStyle = SKIN[P.i % 4]; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(hx, hy); ctx.stroke();
  const rl = m.S.bounce ? 0.45 : 0.5, rx = hx + dir * ca * k * rl, ry = hy - sa * k * rl;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = Math.max(1.5, k * 0.05); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(rx, ry); ctx.stroke();
  const rs = m.S.bounce ? 0.17 : 0.13;
  ctx.beginPath(); ctx.ellipse(rx + dir * ca * k * rs * 0.9, ry - sa * k * rs * 0.9, k * rs, k * rs * 0.72, -ang * dir, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill(); ctx.strokeStyle = P.i ? '#e0453a' : '#2f6fe0'; ctx.lineWidth = Math.max(1.5, k * 0.045); ctx.stroke();
  // the other arm
  ctx.strokeStyle = SKIN[P.i % 4]; ctx.lineWidth = lw * 0.75; ctx.beginPath(); ctx.moveTo(gx - dir * k * 0.2, shy); ctx.lineTo(gx - dir * k * 0.34, shy + k * 0.34); ctx.stroke();
}
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawBall(m, a) {
  const b = m.ball, S = m.S;
  if (b.z < 0) return;
  const x = lerp(b.px, b.x, a), y = lerp(b.py, b.y, a), z = lerp(b.pz, b.z, a);
  if (!proj(x, y, 0)) return;
  const sr = Math.max(2, PK * 0.09);
  ctx.fillStyle = `rgba(0,0,0,${clamp(0.35 - z * 0.04, 0.1, 0.35)})`; ctx.beginPath(); ctx.ellipse(PX, PY, sr, sr * 0.45, 0, 0, TAU); ctx.fill();
  // a fading trail behind fast balls
  const tr = m.trail;
  if (tr.length > 1) {
    ctx.lineCap = 'round';
    for (let i = 1; i < tr.length; i++) { proj(tr[i - 1][0], tr[i - 1][1], tr[i - 1][2]); const x0 = PX, y0 = PY, k0 = PK; proj(tr[i][0], tr[i][1], tr[i][2]); ctx.strokeStyle = `rgba(255,255,255,${i / tr.length * 0.3})`; ctx.lineWidth = Math.max(1, k0 * 0.07 * i / tr.length); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(PX, PY); ctx.stroke(); }
  }
  proj(x, y, z);
  const r = Math.max(S.bounce ? 3 : 3.5, PK * (S.bounce ? 0.1 : 0.09));
  if (S.bounce) {
    ctx.fillStyle = '#dcf53c'; ctx.beginPath(); ctx.arc(PX, PY, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1, r * 0.25); ctx.beginPath(); ctx.arc(PX - r * 0.3, PY, r * 0.7, -1, 1); ctx.stroke();
  } else {
    // the shuttle points its cork along its flight
    const cx = PX, cy = PY; let dx = 0, dy = -1;
    if (Math.hypot(b.vx, b.vy, b.vz) > 0.5) { proj(x - b.vx * 0.05, y - b.vy * 0.05, z - b.vz * 0.05); dx = PX - cx; dy = PY - cy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
    const L = r * 3, wd = r * 1.5, nx = -dy, ny = dx;
    ctx.fillStyle = '#fbfbf6'; ctx.beginPath(); ctx.moveTo(cx + nx * r * 0.6, cy + ny * r * 0.6); ctx.lineTo(cx + dx * L + nx * wd, cy + dy * L + ny * wd); ctx.lineTo(cx + dx * L - nx * wd, cy + dy * L - ny * wd); ctx.lineTo(cx - nx * r * 0.6, cy - ny * r * 0.6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#f0d9a8'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.75, 0, TAU); ctx.fill();
  }
}

// ---------- the frame
function drawWorld(m, a) {
  ensureLayers(m);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgLayer, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // the bounce mark stays until the next point (a clay court keeps every mark longer)
  if (m.mark && m.S.bounce && proj(m.mark.x, m.mark.y, 0)) { ctx.fillStyle = m.surf.name === 'Clay' ? 'rgba(120,40,10,.55)' : 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(PX, PY, PK * 0.12, PK * 0.05, 0, 0, TAU); ctx.fill(); }
  const b = m.ball, far = [], near = [];
  for (const P of m.players) (lerp(P.py, P.y, a) > 0 ? far : near).push(['p', P, lerp(P.py, P.y, a)]);
  if (b.z >= 0) (b.y > 0 ? far : near).push(['b', b, b.y]);
  far.sort((p, q) => q[2] - p[2]); near.sort((p, q) => q[2] - p[2]);
  const draw = e => e[0] === 'p' ? drawPlayer(m, e[1], a) : drawBall(m, a);
  far.forEach(draw);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(netLayer, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  near.forEach(draw);
  // the line call, next to the mark
  if (m.msg && /Out|Long|Wide/.test(m.msg.sub || '') && m.mark && proj(m.mark.x, m.mark.y, 0.4)) { ctx.font = `900 ${Math.max(14, PK * 0.7)}px Rubik,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ff5a4a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText('OUT', PX, PY); ctx.fillText('OUT', PX, PY); }
}

// ---------- HUD
function scoreboard(m) {
  const sc = m.score, s = Math.max(12, Math.min(17, W / 60)), x = Math.max(10, W * 0.012), y = Math.max(10, H * 0.015);
  ctx.font = `700 ${s}px Rubik,system-ui,sans-serif`; ctx.textBaseline = 'middle';
  const nameW = Math.max(...m.players.map(p => ctx.measureText(p.name).width)) + s * 1.6;
  const boxes = [sc.boxes(0), sc.boxes(1)], nb = Math.max(boxes[0].length, boxes[1].length), bw = s * 1.7, rh = s * 1.75;
  const w = nameW + nb * bw + s * 2.6, h = rh * 2;
  ctx.fillStyle = 'rgba(12,14,30,.82)'; rrect(x, y, w, h, s * 0.4); ctx.fill();
  for (let i = 0; i < 2; i++) {
    const P = m.players[i], ry = y + rh * (i + 0.5);
    ctx.fillStyle = P.color; ctx.fillRect(x, ry - rh / 2 + 3, 4, rh - 6);
    if (sc.server === i && m.phase !== 'over') { ctx.fillStyle = m.S.bounce ? '#dcf53c' : '#fff'; ctx.beginPath(); ctx.arc(x + s * 0.75, ry, s * 0.22, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(P.name, x + s * 1.3, ry);
    ctx.textAlign = 'center';
    boxes[i].forEach((g, j) => { const last = j === boxes[i].length - 1 && !sc.done && m.S.bounce; ctx.fillStyle = last ? '#fff' : 'rgba(255,255,255,.6)'; ctx.fillText(String(g), x + nameW + bw * (j + 0.5), ry); });
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + w - s * 2.6, ry - rh / 2, s * 2.6, rh);
    ctx.fillStyle = '#15122b'; ctx.font = `900 ${s}px Rubik,system-ui,sans-serif`; ctx.fillText(sc.done ? '' : sc.pointLabel(i), x + w - s * 1.3, ry); ctx.font = `700 ${s}px Rubik,system-ui,sans-serif`;
  }
  if (sc.tb) { ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'left'; ctx.fillText('Tiebreak', x, y + h + s * 0.9); }
  return y + h;
}
function banner(text, sub, t, col, big) {
  const k = clamp(t / 0.18, 0, 1), sz = Math.min(W / (big ? 12 : 16), H / (big ? 9 : 12), big ? 64 : 46);
  ctx.save(); ctx.globalAlpha = k; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const y = H * 0.3, w = Math.min(W * 0.92, Math.max(sz * text.length * 0.62, sz * 5) + sz);
  ctx.fillStyle = 'rgba(12,14,30,.72)'; rrect(W / 2 - w / 2, y - sz * 0.85, w, sz * (sub ? 2.35 : 1.7), sz * 0.3); ctx.fill();
  ctx.fillStyle = col || '#fff'; ctx.font = `900 italic ${sz}px Rubik,system-ui,sans-serif`; ctx.fillText(text, W / 2, y);
  if (sub) { ctx.fillStyle = '#e8e4ff'; ctx.font = `700 ${sz * 0.42}px Rubik,system-ui,sans-serif`; ctx.fillText(sub, W / 2, y + sz * 0.9); }
  ctx.restore();
}
function prompt(text) {
  const s = Math.max(13, Math.min(18, W / 55)); ctx.font = `700 ${s}px Rubik,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + s * 2, y = H - (isTouch ? 150 : s * 2.4);
  ctx.fillStyle = 'rgba(12,14,30,.78)'; rrect(W / 2 - w / 2, y - s, w, s * 2, s); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(text, W / 2, y);
}
function tag(text, y) {
  const s = Math.max(12, Math.min(16, W / 60)); ctx.font = `800 ${s}px Rubik,system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + s * 1.4, x = Math.max(10, W * 0.012);
  ctx.fillStyle = '#ff4f8b'; rrect(x, y, w, s * 1.8, s * 0.9); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(text, x + s * 0.7, y + s * 0.9);
}
// a power meter over a charging human player
function chargeMeter(m, P, a) {
  if (!P.ready || P.cpu >= 0) return;
  if (!proj(lerp(P.px, P.x, a), lerp(P.py, P.y, a), 2.15)) return;
  const w = Math.max(28, PK * 0.9), h = Math.max(4, PK * 0.1), k = Math.min(1, P.ready.t / 0.5);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(PX - w / 2, PY, w, h); ctx.fillStyle = k >= 1 ? '#ff4f8b' : '#ffd23f'; ctx.fillRect(PX - w / 2, PY, w * k, h);
}
