// render.js: the pre-rendered track art, cars, smoke and skid marks, camera and HUD. Everything is drawn in code
// The track art is drawn once per track onto an offscreen canvas. Each frame is one drawImage of it plus six small car sprites

let cv, ctx, W = 0, H = 0, DPR = 1;
const ART_MAX_PX = 4.2e6;   // pixel budget of one track's art (about 17 MB), which sets its resolution
// still: the picture behind a menu is drawn and needs no redraw (frame in ui.js)
const Cam = { x: 0, y: 0, z: 8, snap: true, still: false };
const FONT = 'Rubik, system-ui, sans-serif';

function initView(c) { cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false; }
const camBase = () => Math.min(H / (isTouch ? 58 : 84), W / (isTouch ? 90 : 120));

// ---------- track art
function makeArt(T) {
  if (T.art) return T.art;
  const th = T.def.theme, r = rng(hashStr(T.id)), n = T.n, { px, py, nx, ny, tx, ty } = T;
  const pad = T.wallD + 28, ox = Math.floor(T.minX - pad), oy = Math.floor(T.minY - pad);
  const w = Math.ceil(T.maxX + pad) - ox, h = Math.ceil(T.maxY + pad) - oy, ppm = Math.min(6, Math.sqrt(ART_MAX_PX / (w * h)));
  const c = document.createElement('canvas'); c.width = Math.ceil(w * ppm); c.height = Math.ceil(h * ppm);
  const g = c.getContext('2d'); g.setTransform(ppm, 0, 0, ppm, -ox * ppm, -oy * ppm);
  const A = { cv: c, g, ox, oy, w: c.width / ppm, h: c.height / ppm, ppm }; T.art = A;
  const path = off => { g.beginPath(); for (let i = 0; i < n; i++) { const x = px[i] + nx[i] * off, y = py[i] + ny[i] * off; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  const stroke = (off, width, col, dash) => { path(off); g.lineWidth = width; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); };
  const md = (x, y) => { let b = 1e18; for (let i = 0; i < n; i++) { const dx = px[i] - x, dy = py[i] - y, d = dx * dx + dy * dy; if (d < b) b = d; } return Math.sqrt(b); };
  const blob = (x, y, rx, ry, rot, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
  g.lineJoin = 'round'; g.lineCap = 'butt';
  g.fillStyle = th.out; g.fillRect(ox, oy, A.w, A.h);
  // the drivable corridor: grass (or sand) up to the walls, with mown stripes and some blotches
  stroke(0, 2 * (T.wallD + 1), th.grass); stroke(0, 2 * T.wallD, 'rgba(255,255,255,0.045)', [12, 12]);
  for (let k = 0; k < 420; k++) {
    const i = (r() * n) | 0, off = (r() * 2 - 1) * T.wallD;
    blob(px[i] + nx[i] * off, py[i] + ny[i] * off, 0.8 + r() * 2.4, 0.8 + r() * 2.4, 0, r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)');
  }
  // kerbs (white with red blocks), then the road on top
  stroke(0, 2 * (T.half + T.kerb), '#f1f1f1'); stroke(0, 2 * (T.half + T.kerb), '#d8262f', [2.5, 2.5]);
  stroke(0, 2 * T.half, th.road);
  for (let k = 0; k < 1500; k++) {
    const i = (r() * n) | 0, off = (r() * 2 - 1) * T.half;
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)'; g.fillRect(px[i] + nx[i] * off, py[i] + ny[i] * off, 0.35, 0.35);
  }
  // the rubbered-in racing line, and the white edge lines
  const ln = T.getLine(); g.beginPath();
  for (let i = 0; i < n; i++) { if (i) g.lineTo(ln.lx[i], ln.ly[i]); else g.moveTo(ln.lx[i], ln.ly[i]); }
  g.closePath(); g.lineWidth = 4.2; g.strokeStyle = 'rgba(0,0,0,0.09)'; g.setLineDash([]); g.stroke();
  stroke(T.half - 0.5, 0.22, 'rgba(255,255,255,0.85)'); stroke(-(T.half - 0.5), 0.22, 'rgba(255,255,255,0.85)');
  // grid boxes and the chequered finish line at s = 0
  for (let slot = 0; slot < NCARS; slot++) {
    const row = slot >> 1, col = slot & 1, p = T.at(T.L - 7 - row * 9 - col * 4.5, col ? 3.2 : -3.2);
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.15; g.strokeRect(-2.4, -1.4, 4.8, 2.8); g.restore();
  }
  const p0 = T.at(0, 0), sq = 1.4, cols = Math.floor(2 * T.half / sq);
  g.save(); g.translate(p0.x, p0.y); g.rotate(p0.a);
  for (let rw = 0; rw < 2; rw++) for (let k = 0; k < cols; k++) { g.fillStyle = (rw + k) % 2 ? '#101114' : '#f4f4f4'; g.fillRect(-sq + rw * sq, -cols * sq / 2 + k * sq, sq, sq); }
  g.restore();
  // barriers: dark shadow, light wall with coloured blocks
  for (const sg of [1, -1]) { stroke(sg * (T.wallD + 1.5), 1.8, 'rgba(0,0,0,0.25)'); stroke(sg * (T.wallD + 0.5), 1, th.wallA); stroke(sg * (T.wallD + 0.5), 1, th.wallB, [4, 4]); }
  // a lake (or a mesa) in the open ground furthest from the track
  let fx = 0, fy = 0, fr = 0, fa = r() * Math.PI;
  { let best = 0; for (let y = T.minY; y <= T.maxY; y += 10) for (let x = T.minX; x <= T.maxX; x += 10) { const d = md(x, y); if (d > best) { best = d; fx = x; fy = y; } } fr = Math.min(55, best - T.wallD - 5); }
  const frx = fr, fry = fr * 0.7;
  if (fr >= 12) {
    if (th.feature === 'water') {
      blob(fx, fy, frx + 2.5, fry + 2.5, fa, '#d8c690'); blob(fx, fy, frx, fry, fa, '#2b7fb8'); blob(fx - frx * 0.08, fy - fry * 0.1, frx * 0.82, fry * 0.78, fa, '#3a95cf');
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 0.25;
      for (let k = 0; k < 14; k++) { const a = r() * TAU, d = r() * 0.6, x = fx + Math.cos(a) * frx * d, y = fy + Math.sin(a) * fry * d; g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.stroke(); }
    } else {
      blob(fx + 4, fy + 6, frx, fry, fa, 'rgba(0,0,0,0.3)'); blob(fx, fy, frx, fry, fa, '#6f3f25'); blob(fx - 2, fy - 3, frx * 0.84, fry * 0.8, fa, '#a8693f'); blob(fx - 3, fy - 4, frx * 0.5, fry * 0.45, fa, '#bf8150');
    }
  } else fr = 0;
  // a grandstand just beyond the wall at the start line, on whichever side has room
  let stand = null;
  for (const sg of [1, -1]) {
    const cx = p0.x + nx[p0.i] * sg * (T.wallD + 8), cy = p0.y + ny[p0.i] * sg * (T.wallD + 8); let ok = true;
    for (const u of [-22, 0, 22]) for (const v of [-4.5, 4.5]) if (md(cx + tx[p0.i] * u + nx[p0.i] * sg * v, cy + ty[p0.i] * u + ny[p0.i] * sg * v) < T.wallD + 3.5) ok = false;
    if (!ok) continue;
    stand = { x: cx, y: cy };
    g.save(); g.translate(cx, cy); g.rotate(p0.a);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-20.5, -2.5, 44, 9); g.fillStyle = '#b9bfcc'; g.fillRect(-22, -4.5, 44, 9);
    const cols2 = ['#e64a5a', '#f2c744', '#4aa3e6', '#f4f4f4', '#6ee37a', '#ff8a3d'];
    for (let k = 0; k < 280; k++) { g.fillStyle = cols2[(r() * cols2.length) | 0]; g.fillRect(-21.5 + r() * 43, -4 + r() * 8, 0.5, 0.5); }
    g.fillStyle = th.wallB; g.fillRect(-22, sg > 0 ? -4.5 : 3.3, 44, 1.2);
    g.restore(); break;
  }
  // scenery outside the walls: at most one item per 6 m cell
  const items = [], cells = new Set();
  for (let tr = 0; tr < 4200 && items.length < 700; tr++) {
    const x = ox + r() * A.w, y = oy + r() * A.h, d = md(x, y);
    if (d < T.wallD + 3.2 || (d > T.wallD + 14 && r() < 0.5)) continue;
    if (fr && Math.hypot(x - fx, y - fy) < Math.max(frx, fry) + 6) continue;
    if (stand && Math.hypot(x - stand.x, y - stand.y) < 28) continue;
    const key = ((x / 6) | 0) + ',' + ((y / 6) | 0); if (cells.has(key)) continue; cells.add(key);
    items.push({ x, y, k: th.scenery[(r() * th.scenery.length) | 0], s: 1.8 + r() * 2.2, a: r() * TAU });
  }
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (const it of items) { g.beginPath(); g.arc(it.x + it.s * 0.5, it.y + it.s * 0.6, it.s * (it.k === 'rock' ? 0.9 : 1), 0, TAU); g.fill(); }
  const desert = th.feature === 'mesa';
  for (const it of items) {
    const { x, y, s } = it;
    if (it.k === 'round') { blob(x, y, s, s, 0, '#2f7a3b'); blob(x - s * 0.15, y - s * 0.15, s * 0.78, s * 0.78, 0, '#3b9248'); blob(x - s * 0.3, y - s * 0.3, s * 0.4, s * 0.4, 0, '#59b45f'); }
    else if (it.k === 'pine') { blob(x, y, s, s, 0, '#14452c'); blob(x, y, s * 0.7, s * 0.7, 0, '#1c5c39'); blob(x, y, s * 0.38, s * 0.38, 0, '#2a7a4a'); }
    else if (it.k === 'rock') {
      for (let pass = 0; pass < 2; pass++) {
        const k = pass ? 0.6 : 1; g.fillStyle = pass ? (desert ? '#b8724a' : '#a9acb5') : (desert ? '#9a5a38' : '#8a8d96'); g.beginPath();
        for (let v = 0; v < 7; v++) { const a = it.a + v * TAU / 7, rr2 = s * k * (0.7 + 0.3 * ((v * 37 + (x | 0)) % 5) / 4); const px2 = x - pass * s * 0.12 + Math.cos(a) * rr2, py2 = y - pass * s * 0.12 + Math.sin(a) * rr2; if (v) g.lineTo(px2, py2); else g.moveTo(px2, py2); }
        g.closePath(); g.fill();
      }
    } else {
      blob(x, y, s * 0.45, s * 0.45, 0, '#3f7a34'); blob(x - s * 0.1, y - s * 0.1, s * 0.25, s * 0.25, 0, '#5a9a48');
      for (let v = 0; v < 3; v++) { const a = it.a + v * 2.1; blob(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.24, s * 0.24, 0, '#3f7a34'); }
    }
  }
  g.setLineDash([]); g.lineCap = 'round'; g.strokeStyle = 'rgba(12,12,16,0.22)'; g.lineWidth = 0.38;
  makeMini(T);
  return A;
}
// free the big canvas of every track except the one in use
function releaseArt(except) {
  for (const T of TRACK_CACHE) if (T && T !== except && T.art) { T.art.cv.width = T.art.cv.height = 0; T.art = null; }
}
// the small map for the HUD
function makeMini(T) {
  const size = 160, pad = 8, bw = T.maxX - T.minX, bh = T.maxY - T.minY, sc = (size - pad * 2) / Math.max(bw, bh);
  const c = document.createElement('canvas'); c.width = Math.ceil(bw * sc + pad * 2); c.height = Math.ceil(bh * sc + pad * 2);
  const g = c.getContext('2d'); g.lineJoin = 'round';
  g.beginPath(); for (let i = 0; i < T.n; i++) { const x = pad + (T.px[i] - T.minX) * sc, y = pad + (T.py[i] - T.minY) * sc; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath();
  g.lineWidth = 7; g.strokeStyle = 'rgba(8,12,24,0.75)'; g.stroke(); g.lineWidth = 3.6; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
  const x0 = pad + (T.px[0] - T.minX) * sc, y0 = pad + (T.py[0] - T.minY) * sc; g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x0, y0, 4, 0, TAU); g.fill();
  T.mini = { cv: c, sc, pad };
}

// ---------- car sprites: baked once per colour, 16 px per metre, nose pointing along +x
const SPR = 16, sprites = {};
function carSprite(col) {
  if (sprites[col]) return sprites[col];
  const w = Math.ceil((CAR.len + 0.8) * SPR), h = Math.ceil((CAR.wid + 0.8) * SPR), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.translate(w / 2, h / 2); g.scale(SPR, SPR); g.lineJoin = 'round';
  g.fillStyle = '#0e0e12'; for (const sx of [1.3, -1.35]) for (const sy of [-1, 1]) g.fillRect(sx - 0.46, sy > 0 ? 0.74 : -1.18, 0.92, 0.44);
  const body = () => { g.beginPath(); g.moveTo(2.2, 0); g.lineTo(2.0, 0.5); g.lineTo(1.35, 0.78); g.lineTo(0.6, 0.84); g.lineTo(-0.9, 0.95); g.lineTo(-1.9, 0.9); g.lineTo(-2.15, 0.6); g.lineTo(-2.15, -0.6); g.lineTo(-1.9, -0.9); g.lineTo(-0.9, -0.95); g.lineTo(0.6, -0.84); g.lineTo(1.35, -0.78); g.lineTo(2.0, -0.5); g.closePath(); };
  body(); g.fillStyle = col; g.fill(); g.lineWidth = 0.08; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(-1.9, -0.17, 3.9, 0.34);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-2.15, -0.95, 0.1, 1.9);
  g.fillStyle = '#17202e'; g.beginPath(); g.moveTo(0.75, 0.45); g.lineTo(0.2, 0.62); g.lineTo(-0.95, 0.6); g.lineTo(-1.15, 0.4); g.lineTo(-1.15, -0.4); g.lineTo(-0.95, -0.6); g.lineTo(0.2, -0.62); g.lineTo(0.75, -0.45); g.closePath(); g.fill();
  g.fillStyle = '#3a5170'; g.beginPath(); g.moveTo(0.6, 0.36); g.lineTo(0.15, 0.5); g.lineTo(-0.2, 0.48); g.lineTo(-0.2, -0.1); g.lineTo(0.6, -0.1); g.closePath(); g.fill();
  g.fillStyle = '#101216'; g.fillRect(-2.3, -1.02, 0.42, 2.04); g.fillRect(2.0, -0.85, 0.28, 1.7);
  g.fillStyle = '#ffe9a8'; g.fillRect(1.9, -0.55, 0.14, 0.26); g.fillRect(1.9, 0.29, 0.14, 0.26);
  g.fillStyle = '#7a1218'; g.fillRect(-2.14, -0.62, 0.1, 0.28); g.fillRect(-2.14, 0.34, 0.1, 0.28);
  return sprites[col] = c;
}

// ---------- smoke, dust and skid marks
const Fx = {
  p: Array.from({ length: 90 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, r: 1, col: '#fff' })), i: 0,
  emit(x, y, vx, vy, life, r, col) { const q = this.p[this.i]; this.i = (this.i + 1) % this.p.length; q.life = q.max = life; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.r = r; q.col = col; },
  // call once per frame for each car that is near the camera
  car(T, c, x, y, a, dt) {
    const ca = Math.cos(a), sa = Math.sin(a), skid = c.surf !== 2 && c.speed > 7 && (c.slip > 2.6 || (c.in.br > 0.85 && c.fwd > 18));
    if (skid) {
      const w0x = x - ca * 1.3 - sa * 0.85, w0y = y - sa * 1.3 + ca * 0.85, w1x = x - ca * 1.3 + sa * 0.85, w1y = y - sa * 1.3 - ca * 0.85, g = T.art.g;
      if (c.sk) { g.beginPath(); g.moveTo(c.sk[0], c.sk[1]); g.lineTo(w0x, w0y); g.moveTo(c.sk[2], c.sk[3]); g.lineTo(w1x, w1y); g.stroke(); }
      c.sk = [w0x, w0y, w1x, w1y];
    } else c.sk = null;
    const rate = skid ? 40 : c.surf === 2 && c.speed > 5 ? 50 : 0;
    if (rate) {
      c.fxAcc = (c.fxAcc || 0) + dt * rate;
      while (c.fxAcc >= 1) {
        c.fxAcc -= 1;
        this.emit(x - ca * 1.6 + (Math.random() - 0.5) * 1.4, y - sa * 1.6 + (Math.random() - 0.5) * 1.4, -c.vx * 0.15 + (Math.random() - 0.5) * 2, -c.vy * 0.15 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.4, 0.5, skid ? '#e8e8ee' : T.def.theme.dust);
      }
    }
  },
  draw(dt) {
    for (const q of this.p) {
      if (q.life <= 0) continue;
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += dt * 2.4;
      ctx.globalAlpha = 0.45 * clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
};

// ---------- the race view. focus is the car the camera follows. alpha interpolates between the last two physics steps
// focus2: a second person's car on the same screen. The camera frames both and zooms out to at most CAM_OUT of the normal scale
// Past that, focus (the leader) stays in view and the HUD points an arrow at focus2 (offArrow)
const CAM_OUT = 0.45, CAM_EDGE = 14;    // CAM_EDGE: metres kept between a framed car and the edge of the screen
const POSES = Array.from({ length: NCARS }, () => ({ x: 0, y: 0, a: 0 }));
function drawView(R, focus, alpha, dt, focus2) {
  const T = R.T, A = T.art, cars = R.cars, base = camBase();
  for (let k = 0; k < cars.length; k++) { const c = cars[k], p = POSES[k]; p.x = lerp(c.ox, c.x, alpha); p.y = lerp(c.oy, c.y, alpha); p.a = c.oa + wrapPI(c.a - c.oa) * alpha; }
  const pf = POSES[cars.indexOf(focus)];
  let tx = pf.x + focus.vx * 0.3, ty = pf.y + focus.vy * 0.3, tz = base * (1 - 0.16 * clamp(focus.speed / 55, 0, 1));
  if (focus2) {
    const p2 = POSES[cars.indexOf(focus2)], bx = p2.x + focus2.vx * 0.3, by = p2.y + focus2.vy * 0.3, m = CAM_EDGE;
    tz = clamp(Math.min(W / (Math.abs(bx - tx) + 2 * m), H / (Math.abs(by - ty) + 2 * m)), base * CAM_OUT, tz);
    // the middle of the two cars, moved toward the leader as far as needed to keep it on screen
    const hw = Math.max(0, W / tz / 2 - m), hh = Math.max(0, H / tz / 2 - m);
    tx = clamp((tx + bx) / 2, tx - hw, tx + hw); ty = clamp((ty + by) / 2, ty - hh, ty + hh);
  }
  if (Cam.snap) { Cam.x = tx; Cam.y = ty; Cam.z = tz; Cam.snap = false; }
  else { const k = 1 - Math.exp(-dt * 5); Cam.x += (tx - Cam.x) * k; Cam.y += (ty - Cam.y) * k; Cam.z += (tz - Cam.z) * (1 - Math.exp(-dt * (focus2 ? 3 : 2))); }
  const z = Cam.z * DPR;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = T.def.theme.out; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(z, 0, 0, z, cv.width / 2 - Cam.x * z, cv.height / 2 - Cam.y * z);
  ctx.drawImage(A.cv, A.ox, A.oy, A.w, A.h);
  const vw = W / Cam.z / 2 + 8, vh = H / Cam.z / 2 + 8;
  for (let k = 0; k < cars.length; k++) { const p = POSES[k]; if (Math.abs(p.x - Cam.x) < vw + 30 && Math.abs(p.y - Cam.y) < vh + 30) Fx.car(T, cars[k], p.x, p.y, p.a, dt); }
  Fx.draw(dt);
  for (let k = 0; k < cars.length; k++) {
    const c = cars[k], p = POSES[k]; if (c === focus || c === focus2 || Math.abs(p.x - Cam.x) > vw || Math.abs(p.y - Cam.y) > vh) continue;
    drawCar(c, p);
  }
  if (focus2) drawCar(focus2, POSES[cars.indexOf(focus2)]);
  drawCar(focus, pf);
}
function drawCar(c, p) {
  ctx.save(); ctx.translate(p.x + 0.5, p.y + 0.6); ctx.rotate(p.a); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(-2.2, -1.05, 4.4, 2.1); ctx.restore();
  const s = carSprite(c.color), sw = s.width / SPR, sh = s.height / SPR;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.drawImage(s, -sw / 2, -sh / 2, sw, sh);
  if (c.in.br > 0.1 && c.fwd > 1) { ctx.fillStyle = '#ff2a2a'; ctx.fillRect(-2.2, -0.7, 0.3, 0.36); ctx.fillRect(-2.2, 0.34, 0.3, 0.36); }
  ctx.restore();
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function txt(s, x, y, size, col, align = 'left', italic = true) {
  ctx.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(8,12,24,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function fmtTime(t) { if (!(t >= 0) || t === Infinity) return '-:--.-'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60 < 10 ? '0' : '') + (t - m * 60).toFixed(1); }
function fmtLap(t) { if (!(t >= 0) || t === Infinity) return '-:--.--'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60 < 10 ? '0' : '') + (t - m * 60).toFixed(2); }
const ordinal = n => n + (['st', 'nd', 'rd'][n - 1] || 'th');
// a big word in the middle (countdown, lap and finish messages). age is seconds since it appeared
function banner(text, sub, age, col, alpha = 1) {
  const sc = 1 + Math.max(0, 0.25 - age) * 1.6;
  ctx.save(); ctx.globalAlpha = clamp(age * 5, 0, 1) * alpha; ctx.translate(W / 2, H * 0.36); ctx.scale(sc, sc);
  const fs = Math.min(110, W / Math.max(5, text.length) * 1.4); txt(text, 0, 0, fs, col, 'center');
  if (sub) txt(sub, 0, fs * 0.72, Math.max(15, fs * 0.28), '#fff', 'center', false);
  ctx.restore();
}
function prompt(text, y = H * 0.72) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(14,18,34,0.85)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
const kmh = c => Math.round(c.speed * (SETTINGS.units ? 2.237 : 3.6));
// the HUD for the people on this device (G.locals: one, or two sharing the screen)
function hud(G) {
  const R = G.race, L = G.locals, P = L[0], two = L.length > 1, T = R.T, u = clamp(Math.min(W, H) / 18, 15, 32), dim = 'rgba(10,14,26,0.62)';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // position and lap, one box per person. With two, each box has its car's colour on the left edge, the name and the speed
  const bw0 = u * (two ? 7.6 : 5.6), bh = u * 3.2;
  for (let j = 0; j < L.length; j++) {
    const c = L[j], x = 10, y = 10 + j * (bh + 8), lap = Math.min(R.laps, lapsDone(c, T) + 1);
    ctx.fillStyle = dim; rr(x, y, bw0, bh, 12); ctx.fill();
    txt(String(c.place), x + u * 0.7, y + u * 1.1, u * 2, '#ffd23f'); txt(ordinal(c.place).slice(String(c.place).length) + ' / ' + NCARS, x + u * 1.7 + (c.place > 9 ? u * 0.9 : 0), y + u * 1.3, u * 0.75, '#b4abcf');
    txt(`LAP ${lap} / ${R.laps}`, x + u * 0.7, y + u * 2.5, u * 0.85, '#fff');
    if (two) {
      ctx.fillStyle = c.color; rr(x + 3, y + 10, 5, bh - 20, 2.5); ctx.fill();
      txt(c.name, x + bw0 - u * 0.5, y + u * 1.1, u * 0.62, c.color, 'right', false);
      txt(kmh(c) + (SETTINGS.units ? ' mph' : ' km/h'), x + bw0 - u * 0.5, y + u * 2.5, u * 0.62, '#fff', 'right', false);
    }
  }
  // time, and the best lap of the people here (or the record on this device)
  const cx = W / 2; ctx.fillStyle = dim; rr(cx - u * 3.4, 10, u * 6.8, u * 2.5, 12); ctx.fill();
  txt(fmtTime(Math.max(R.t, 0)), cx, 10 + u * 0.95, u * 1.3, '#fff', 'center');
  let pb = Infinity; for (const c of L) if (c.best < pb) pb = c.best;
  const best = G.bestLap(T.id);
  txt(pb < Infinity ? 'BEST ' + fmtLap(pb) : best ? 'RECORD ' + fmtLap(best) : 'NO LAP YET', cx, 10 + u * 1.95, u * 0.62, '#b4abcf', 'center', false);
  // minimap. Cars driven from this device are white dots ringed in their colour
  const mi = T.mini, ms = clamp(W * 0.17, 100, 170) / 160, mw = mi.cv.width * ms, mh = mi.cv.height * ms, mx = W - mw - 64, my = 10;
  ctx.fillStyle = dim; rr(mx - 4, my - 4, mw + 8, mh + 8, 10); ctx.fill(); ctx.drawImage(mi.cv, mx, my, mw, mh);
  for (const c of R.cars) {
    const x = mx + (mi.pad + (c.x - T.minX) * mi.sc) * ms, y = my + (mi.pad + (c.y - T.minY) * mi.sc) * ms, me = c.local;
    ctx.fillStyle = me ? '#fff' : c.color; ctx.beginPath(); ctx.arc(x, y, me ? 5 : 3.4, 0, TAU); ctx.fill();
    if (me) { ctx.lineWidth = 2; ctx.strokeStyle = c.color; ctx.stroke(); }
  }
  // speed, for one person (two have it in their boxes)
  if (!two) {
    const bw = u * 7, by = H - (isTouch ? u * 1.6 : u * 2.4);
    txt(String(kmh(P)), W / 2 - u * 0.2, by - u * 0.3, u * 2.1, '#fff', 'right'); txt(SETTINGS.units ? 'mph' : 'km/h', W / 2 + u * 0.1, by - u * 0.15, u * 0.8, '#b4abcf', 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(W / 2 - bw / 2, by + u * 0.75, bw, 7, 3.5); ctx.fill();
    ctx.fillStyle = P.speed > 46 ? '#ff6a2b' : '#46e6ff'; rr(W / 2 - bw / 2, by + u * 0.75, Math.max(7, bw * clamp(P.speed / 55, 0, 1)), 7, 3.5); ctx.fill();
  } else for (const c of L) offArrow(c);
  // messages
  if (R.t < 0) { const n = Math.ceil(-R.t); banner(String(n), '', 1 - (-R.t - (n - 1)), '#ffd23f'); }
  else if (R.t < 0.9) banner('GO!', '', R.t, '#6ee37a', clamp((0.9 - R.t) * 4, 0, 1));
  else if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  for (let j = 0; j < L.length; j++) {
    const c = L[j], q = c.q, who = two ? c.name + ': ' : '', wrong = Math.cos(c.a) * q.tx + Math.sin(c.a) * q.ty < -0.3 && c.speed > 4 && !c.fin;
    if (wrong) { if ((R.t * 2) % 1 < 0.7) txt(who + 'WRONG WAY', W / 2, H * 0.2 + j * u * 1.6, u * (two ? 1.1 : 1.5), '#ff5a5a', 'center'); }
    else if (c.stuckT > 1.2 && !c.fin) prompt(who + resetHint(two ? j : -1) + ' to get back on the road', H * 0.72 + j * 40);
  }
  // online notices: a player who left, the host's pause, a stalled link
  const note = G.hold || (G.notice ? G.notice.text : '');
  if (note) prompt(note, 10 + u * 2.5 + 28);
}
// how to reset, for the device in use. j: -1 for the only person here, 0 or 1 for player 1 or 2 of two
function resetHint(j) {
  if (j < 0) return Input.last === 'touch' ? 'Tap the reset button' : Input.last === 'pad' ? 'Press Y' : 'Press ' + keyLab('reset');
  if (Input.last === 'pad' && Input.np > j) return 'Press Y on gamepad ' + (j + 1);
  return 'Press ' + keyLab(j ? 'reset2' : 'reset');
}
// an arrow at the edge of the screen pointing at a car outside it, in the car's colour, with its name
function offArrow(c) {
  const sx = W / 2 + (c.x - Cam.x) * Cam.z, sy = H / 2 + (c.y - Cam.y) * Cam.z, m = 34;
  if (sx > 0 && sx < W && sy > 0 && sy < H) return;
  const ex = clamp(sx, m, W - m), ey = clamp(sy, m, H - m), a = Math.atan2(sy - ey, sx - ex);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-5, 0); ctx.lineTo(-10, 12); ctx.closePath();
  ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,12,24,0.85)'; ctx.stroke(); ctx.fillStyle = c.color; ctx.fill();
  ctx.restore();
  txt(c.name, ex - Math.cos(a) * 34, ey - Math.sin(a) * 34, 13, c.color, 'center', false);
}
