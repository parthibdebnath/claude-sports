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
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = null; }

// ---------- cached art: these were rebuilt every frame
const sprites = {};
function sprite(key, size, paint) {
  let c = sprites[key];
  if (!c) { c = sprites[key] = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size / 2); }
  return c;
}
// a lit ball: highlight, body colour, shaded rim
function ballSprite(col) {
  return sprite('ball' + col, 128, (g, r) => {
    const gr = g.createRadialGradient(r - r * 0.35, r - r * 0.4, r * 0.1, r, r, r);
    gr.addColorStop(0, shade(col, 0.55)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.55));
    g.fillStyle = gr; g.beginPath(); g.arc(r, r, r, 0, TAU); g.fill();
  });
}
// the soft spot of a ceiling light
function glowSprite() {
  return sprite('glow', 64, (g, r) => {
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,240,210,0.22)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
  });
}
let roomG = null, roomH = 0;
const wood = [];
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
function drawAlley(t, lane, standing) {
  // room
  if (roomH !== H) {
    roomG = ctx.createLinearGradient(0, 0, 0, H); roomH = H;
    roomG.addColorStop(0, '#120b26'); roomG.addColorStop(0.45, '#1d1240'); roomG.addColorStop(1, '#0c0a18');
  }
  ctx.fillStyle = roomG; ctx.fillRect(0, 0, W, H);
  // back wall and ceiling glow
  wallX(L.back + 0.4, -12, 12, 0, 3.2, '#160f2e');
  quad(-6, L.back + 0.4, -12, 12, 0, '#1a1233');
  for (let k = -3; k <= 3; k++) drawLane(k * LANE_GAP, k === 0, t, k, k === 0 ? null : FULL);
  // ceiling lights: soft spots above the pin decks
  const glow = glowSprite();
  for (let k = -3; k <= 3; k++) {
    proj(L.len + 0.5, k * LANE_GAP, 2.3); if (PK <= 0) continue;
    const r = PK * 1.4;
    ctx.drawImage(glow, PX - r, PY - r, r * 2, r * 2);
  }
}
const FULL = Array(10).fill(true);
function drawLane(oy, main, t, k, rack) {
  const hw = L.hw, gw = L.gut;
  // capping between lanes and the approach
  quad(-6, L.back, oy + hw + gw, oy + LANE_GAP - hw - gw, 0.004, '#2c2147');
  quad(-6, 0, oy - hw - gw, oy + hw + gw, 0.002, '#c9965a');
  // gutters
  for (const s of [-1, 1]) {
    quad(-0.05, L.back, oy + s * hw, oy + s * (hw + gw), 0.001, '#23232e');
    quad(-0.05, L.back, oy + s * (hw + gw * 0.42), oy + s * (hw + gw * 0.58), 0.0015, '#30303d');
  }
  // lane surface: a warm wood gradient
  {
    const x0 = Math.max(0, nearX());
    proj(x0, oy, 0); const ya = PY; proj(L.pit, oy, 0); const yb = PY;
    // rebuilt only when the camera moves the lane on screen
    let w = wood[k + 3];
    if (!w || w.ya !== ya || w.yb !== yb) {
      const g = ctx.createLinearGradient(0, ya, 0, yb);
      g.addColorStop(0, main ? '#e2b176' : '#c99a63'); g.addColorStop(1, main ? '#f0cf9c' : '#d6b081');
      w = wood[k + 3] = { ya, yb, g };
    }
    quad(0, L.pit, oy - hw, oy + hw, 0.003, w.g);
  }
  quad(L.deck, L.pit, oy - hw, oy + hw, 0.004, main ? 'rgba(255,248,230,0.35)' : 'rgba(255,248,230,0.2)');
  // boards
  if (main) {
    ctx.strokeStyle = 'rgba(120,70,30,0.22)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let b = 1; b < 39; b++) { if (b % 2) continue; const y = oy - hw + b * (2 * hw / 39); line3(-0.02, y, L.pit, y, 0.005); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,70,30,0.35)'; ctx.beginPath();
    for (let b = 5; b < 39; b += 5) { const y = oy - hw + b * (2 * hw / 39); line3(-4.5, y, 0, y, 0.004); }
    ctx.stroke();
  }
  // foul line
  quad(0, 0.025, oy - hw - gw, oy + hw + gw, 0.006, '#7a1e2b');
  // target arrows (a chevron) and dots
  ctx.fillStyle = main ? '#8a2a2a' : 'rgba(138,42,42,0.6)';
  for (let a = 1; a <= 7; a++) {
    const b = a * 5, y = oy - hw + (b - 0.5) * (2 * hw / 39), x = 4.42 + (4 - Math.abs(a - 4)) * 0.155;
    if (x < nearX()) continue;
    ctx.beginPath(); proj(x + 0.16, y, 0.006); ctx.moveTo(PX, PY); proj(x - 0.05, y - 0.016, 0.006); ctx.lineTo(PX, PY); proj(x - 0.05, y + 0.016, 0.006); ctx.lineTo(PX, PY); ctx.fill();
  }
  for (const b of [3, 5, 8, 11, 14, 25, 28, 31, 34, 36]) { const y = oy - hw + (b - 0.5) * (2 * hw / 39); dot(2.13, y, 0.012); dot(-4.0, y, 0.016); }
  // pin spots
  ctx.fillStyle = 'rgba(90,50,20,0.35)';
  for (const s of SPOTS) dot(s[0], oy + s[1], 0.03);
  // pit and curtain
  quad(L.pit, L.back, oy - hw - gw, oy + hw + gw, 0.002, '#07060c');
  wallX(L.back, oy - hw - gw, oy + hw + gw, 0, 0.62, '#0a0812');
  // kickbacks (the deck's side walls)
  for (const s of [-1, 1]) wallY(oy + s * (hw + gw), L.deck - 0.6, L.back, 0, 0.55, s * oy > 0 || (oy === 0 && s > 0) ? '#241a3a' : '#2e2249');
  // masking unit above the pins, with the resort's neon
  drawMask(oy, t, k);
  if (rack) drawStaticRack(oy, rack);
}
function dot(x, y, r) { if (x < nearX()) return; proj(x, y, 0.006); ctx.beginPath(); ctx.ellipse(PX, PY, r * PK, r * PK * 0.35, 0, 0, TAU); ctx.fill(); }
function drawMask(oy, t, k) {
  const y0 = oy - L.hw - L.gut - 0.04, y1 = oy + L.hw + L.gut + 0.04, x = L.back - 0.75;
  wallX(x, y0, y1, 0.62, 1.55, '#140d29');
  proj(x, oy, 1.085); const cx = PX, cy = PY, s = PK;
  const col = NEON[(k + 10) % NEON.length], flick = 0.85 + 0.15 * Math.sin(t * 3 + k * 1.7);
  ctx.save(); ctx.strokeStyle = col;
  // a star, the resort mark, with a wide faint stroke as its glow (shadowBlur costs far more)
  star(cx - s * 0.52, cy, s * 0.13, s * 0.055, t * 0.6 + k);
  ctx.globalAlpha = flick * 0.25; ctx.lineWidth = Math.max(3, s * 0.09); ctx.stroke();
  ctx.globalAlpha = flick; ctx.lineWidth = Math.max(1, s * 0.022); ctx.stroke();
  ctx.font = `800 ${Math.max(6, s * 0.17)}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = col; ctx.fillText(k === 0 ? 'STARLIGHT' : 'LANE ' + (k + 4), cx + s * 0.12, cy);
  ctx.restore();
}
function star(x, y, r1, r2, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? r2 : r1; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}
function drawStaticRack(oy, rack) {
  for (let i = 9; i >= 0; i--) if (rack[i]) { const s = SPOTS[i]; drawPin({ x: s[0], y: oy + s[1], state: 'up', tilt: 0, dx: 1, dy: 0, wob: 0, z: 0 }); }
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
  const sT = Math.sin(tilt), cT = Math.cos(tilt), Hh = L.pinH;
  // base lifts as a lying pin rests on its belly
  const lift = 0.055 * sT;
  proj(p.x, p.y, z0 + lift); const bx = PX, by = PY, bk = PK;
  proj(p.x + dx * Hh * sT, p.y + dy * Hh * sT, z0 + lift + Hh * cT); const tx = PX, ty = PY, tk = PK;
  // shadow
  if (!z0) { proj(p.x + dx * Hh * sT * 0.45, p.y + dy * Hh * sT * 0.45, 0); ctx.fillStyle = 'rgba(40,20,10,0.28)'; ctx.beginPath(); ctx.ellipse(PX + bk * 0.02, PY, bk * (0.07 + 0.12 * sT), bk * 0.03, 0, 0, TAU); ctx.fill(); }
  let ax = tx - bx, ay = ty - by; const al = Math.hypot(ax, ay) || 1;
  const nx = -ay / al, ny = ax / al;
  const pts = [];
  for (const [f, r] of PIN_PROF) { const k = lerp(bk, tk, f); pts.push([bx + ax * f, by + ay * f, r * k]); }
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { const q = pts[i]; i ? ctx.lineTo(q[0] + nx * q[2], q[1] + ny * q[2]) : ctx.moveTo(q[0] + nx * q[2], q[1] + ny * q[2]); }
  for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; ctx.lineTo(q[0] - nx * q[2], q[1] - ny * q[2]); }
  ctx.closePath();
  const sh = ctx.createLinearGradient(bx + nx * bk * 0.06, by + ny * bk * 0.06, bx - nx * bk * 0.06, by - ny * bk * 0.06);
  sh.addColorStop(0, '#c9c4cf'); sh.addColorStop(0.45, '#ffffff'); sh.addColorStop(1, '#e9e6ee');
  ctx.fillStyle = sh; ctx.fill();
  // neck stripes
  ctx.strokeStyle = '#d8283b'; ctx.lineWidth = Math.max(1, tk * 0.011);
  for (const f of [0.645, 0.69]) {
    const k = lerp(bk, tk, f), r = 0.024 * k, cx = bx + ax * f, cy = by + ay * f;
    ctx.beginPath(); ctx.moveTo(cx + nx * r, cy + ny * r); ctx.lineTo(cx - nx * r, cy - ny * r); ctx.stroke();
  }
}

// ---------- ball
function drawBall(b, col) {
  if (b.x < nearX() + 0.15) return;
  const R = L.ballR;
  proj(b.x, b.y, 0.002); const sx = PX, sy = PY, sk = PK;
  ctx.fillStyle = 'rgba(30,15,5,0.35)'; ctx.beginPath(); ctx.ellipse(sx, sy, sk * R * 1.05, sk * R * 0.35, 0, 0, TAU); ctx.fill();
  proj(b.x, b.y, b.z); const cx = PX, cy = PY, r = R * PK;
  ctx.drawImage(ballSprite(col), cx - r, cy - r, r * 2, r * 2);
  // swirl and finger holes turn with the roll
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = r * 0.12;
  const ph = b.rot;
  ctx.beginPath(); ctx.ellipse(cx, cy + Math.sin(ph) * r * 0.5, r * 0.95, r * 0.25, 0.3, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  for (const [a, o] of [[0, -0.22], [0.25, 0.22], [-0.6, 0]]) {
    const ang = ph + a, vis = Math.cos(ang);
    if (vis < 0.1) continue;
    ctx.beginPath(); ctx.ellipse(cx + o * r, cy - Math.sin(ang) * r * 0.75, r * 0.1, r * 0.1 * vis, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// the ball in the bowler's hand, in screen space
function drawHeldBall(sx, sy, sr, col) { ctx.drawImage(ballSprite(col), sx - sr, sy - sr, sr * 2, sr * 2); }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (k > 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ---------- bowler: a cartoon seen from behind, in the player's colour
function drawBowler(x, y, col, swing, step) {
  if (x < nearX() + 0.1) return;
  proj(x, y, 0); const fx = PX, fy = PY, k = PK;
  const u = k * 0.0058; // one cartoon centimetre: the bowler is drawn small so the lane stays in view
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(fx, fy, 26 * u, 8 * u, 0, 0, TAU); ctx.fill();
  // legs
  ctx.strokeStyle = '#2a2d45'; ctx.lineCap = 'round'; ctx.lineWidth = 11 * u;
  ctx.beginPath(); ctx.moveTo(fx - 9 * u, fy - 85 * u); ctx.lineTo(fx - 11 * u - step * 6 * u, fy - 4 * u); ctx.moveTo(fx + 9 * u, fy - 85 * u); ctx.lineTo(fx + 11 * u + step * 6 * u, fy - 4 * u - step * 10 * u); ctx.stroke();
  // shoes
  ctx.fillStyle = '#f3f0e8'; ctx.beginPath(); ctx.ellipse(fx - 12 * u, fy - 2 * u, 9 * u, 5 * u, 0, 0, TAU); ctx.ellipse(fx + 12 * u, fy - 2 * u - step * 10 * u, 9 * u, 5 * u, 0, 0, TAU); ctx.fill();
  // body: a bowling shirt with a stripe
  ctx.fillStyle = col; rr(fx - 22 * u, fy - 150 * u, 44 * u, 70 * u, 14 * u); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(fx - 22 * u, fy - 128 * u, 44 * u, 6 * u);
  // left arm hangs, right arm carries the ball and swings
  ctx.strokeStyle = col; ctx.lineWidth = 10 * u;
  ctx.beginPath(); ctx.moveTo(fx - 20 * u, fy - 142 * u); ctx.lineTo(fx - 34 * u, fy - 98 * u); ctx.stroke();
  const ang = 0.15 + swing * 2.4, hx = fx + 22 * u + Math.sin(ang) * 6 * u, hy = fy - 142 * u + Math.cos(ang) * 58 * u;
  ctx.beginPath(); ctx.moveTo(fx + 20 * u, fy - 142 * u); ctx.lineTo(hx, hy); ctx.stroke();
  // head from behind: ears, neck and a mop of hair
  ctx.fillStyle = '#c98d63';
  ctx.fillRect(fx - 6 * u, fy - 156 * u, 12 * u, 8 * u);
  ctx.beginPath(); ctx.arc(fx - 15 * u, fy - 165 * u, 4 * u, 0, TAU); ctx.arc(fx + 15 * u, fy - 165 * u, 4 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.arc(fx, fy - 167 * u, 15.5 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(fx - 5 * u, fy - 174 * u, 6 * u, 0, TAU); ctx.fill();
  return [hx, hy, u];
}
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

// ---------- aiming guide: dots along the planned line (where the ball goes, before the hook)
function drawGuide(path, col, upto) {
  ctx.fillStyle = col;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i]; if (x > upto) break; if (x < nearX() + 0.3) continue;
    proj(x, y, 0.01); const r = Math.max(1.5, PK * 0.018);
    ctx.globalAlpha = 0.85 - (x / upto) * 0.5; ctx.beginPath(); ctx.ellipse(PX, PY, r, r * 0.45, 0, 0, TAU); ctx.fill();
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
    ctx.fillStyle = cur ? 'rgba(255,210,63,0.95)' : 'rgba(14,10,30,0.82)'; rr(x0 - 2, y - 2, w + 4, rowH + 4, 8); ctx.fill();
    ctx.fillStyle = cur ? '#1a1030' : '#f4f1ff'; ctx.textAlign = 'left';
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x0 + 10, y + rowH / 2, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = cur ? '#1a1030' : '#f4f1ff';
    ctx.fillText(fit(p.name, nameW - 22), x0 + 19, y + rowH / 2);
    cardOf(p); const card = p.card, st = p.st;
    for (let f = 0; f < 10; f++) {
      const fx = x0 + nameW + f * fw, fr = card.frames[f], live = cur && !st.done && st.frame === f;
      ctx.fillStyle = live ? 'rgba(255,255,255,0.95)' : cur ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.08)';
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
  ctx.fillStyle = 'rgba(14,10,30,0.8)'; rr(x - s * 2.6, y - s * 2.2, s * 5.2, s * 4.2, s * 0.6); ctx.fill();
  for (let i = 0; i < 10; i++) {
    const [px, py] = SPOTS[i], cx = x + py / 0.1524 * s * 0.55, cy = y + s * 1.3 - (px - L.len) / 0.2639 * s * 0.9;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, TAU);
    ctx.fillStyle = standing[i] ? '#ffffff' : 'rgba(255,255,255,0.14)'; ctx.fill();
    if (standing[i]) { ctx.fillStyle = '#d8283b'; ctx.fillRect(cx - s * 0.2, cy - s * 0.05, s * 0.4, s * 0.1); }
  }
}
function meter(x, y, w, h, v, label, col, mid) {
  ctx.fillStyle = 'rgba(14,10,30,0.82)'; rr(x - 6, y - 22, w + 12, h + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = col;
  if (mid) { const c = x + w / 2, e = x + w / 2 + v * w / 2; rr(Math.min(c, e), y, Math.abs(e - c) + 0.01, h, h / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(c - 1, y - 3, 2, h + 6); }
  else { rr(x, y, Math.max(h, w * v), h, h / 2); ctx.fill(); }
  ctx.fillStyle = '#f4f1ff'; ctx.font = '700 12px Rubik, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
function banner(text, sub, t, col) {
  const a = clamp(t * 4, 0, 1), sc = 1 + Math.max(0, 0.25 - t) * 1.6;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.42); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.min(96, W / Math.max(6, text.length) * 1.5);
  ctx.font = `italic 900 ${fs}px Rubik, system-ui, sans-serif`;
  // a wide faint stroke in the text colour is the glow (shadowBlur costs far more)
  ctx.lineJoin = 'round'; ctx.globalAlpha = a * 0.3; ctx.lineWidth = fs * 0.3; ctx.strokeStyle = col; ctx.strokeText(text, 0, 0);
  ctx.globalAlpha = a; ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#1a0f33'; ctx.strokeText(text, 0, 0);
  ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  if (sub) { ctx.font = `700 ${Math.max(14, fs * 0.28)}px Rubik, system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeText(sub, 0, fs * 0.72); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, fs * 0.72); }
  ctx.restore();
}
function prompt(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px Rubik, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H - (isTouch ? 132 : 34);
  ctx.fillStyle = 'rgba(14,10,30,0.85)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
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
