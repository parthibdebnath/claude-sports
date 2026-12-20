// render.js: the pre-rendered platform and pit, car sprites, sparks, camera and HUD. Everything is drawn in code
// The floor and the pit are drawn once per screen size onto two offscreen canvases. A frame is two drawImage calls,
// a clip to the current rim, a ring of bulbs and four small car sprites

let cv, ctx, W = 0, H = 0, DPR = 1;
const FONT = 'Rubik, system-ui, sans-serif';
const EXT = R0 + 7;          // half the side of the square of world the pit art covers
const FENCE = R0 + 5.5;      // radius of the fence around the pit
const VIEW_MIN = 11;         // the camera never shows less than this radius
const ART_MAX_PX = 2.2e6;    // pixel budget of the floor art (about 9 MB)
const BULBS = ['#ffd23f', '#ff3b6b', '#2ec5ff'];
// z: CSS pixels per metre. ox, oy: the CSS pixel of the world origin, for the HUD labels. still: the picture behind a menu is drawn
const Cam = { z: 20, ox: 0, oy: 0, shake: 0, snap: true, still: false };
const Art = { floor: null, pit: null, ppm: 0 };
// the pit and the floor composed at screen size, while the camera and the edge are still (the first 30 s of a round):
// one plain copy a frame instead of two scaled images and a round clip. key says what it was drawn for
const Bg = { c: null, key: '' };

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize);
  // the art has text in it, so it is drawn again once the web font is ready
  if (document.fonts) document.fonts.ready.then(() => { Art.ppm = 0; makeArt(); Cam.still = false; });
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false; Cam.snap = true; makeArt(); }

// ---------- platform and pit art. Redrawn only when the needed resolution changes by more than 15%
function makeArt() {
  const ppm = Math.min(Math.sqrt(ART_MAX_PX) / (2 * R0), Math.max(8, Math.min(W, H) * DPR / (2 * VIEW_MIN)));
  if (Art.floor && Math.abs(ppm / Art.ppm - 1) < 0.15) return;
  if (Art.floor) { Art.floor.width = Art.floor.height = 0; Art.pit.width = Art.pit.height = 0; }
  Art.ppm = ppm;
  const r = rng(7);
  // the floor: a disc of radius R0 with the world origin in the middle
  const f = document.createElement('canvas'); f.width = f.height = Math.ceil(2 * R0 * ppm);
  let g = f.getContext('2d'); g.setTransform(ppm, 0, 0, ppm, f.width / 2, f.height / 2);
  g.fillStyle = '#2a2452'; g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.fill();
  const sh = g.createRadialGradient(-3, -4, 0, 0, 0, R0); sh.addColorStop(0, 'rgba(160,140,255,0.22)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = sh; g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.fill();
  // tread plate: short raised dashes in alternating directions
  g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 0.07; g.lineCap = 'round'; g.beginPath();
  for (let y = -R0; y <= R0; y += 0.9) for (let x = -R0; x <= R0; x += 0.9) {
    if (x * x + y * y > (R0 - 1) * (R0 - 1)) continue;
    const s = ((Math.round(x / 0.9) + Math.round(y / 0.9)) & 1) ? 1 : -1;
    g.moveTo(x - 0.18, y - 0.18 * s); g.lineTo(x + 0.18, y + 0.18 * s);
  }
  g.stroke();
  // scuffs where cars have spun
  for (let k = 0; k < 60; k++) {
    const a = r() * TAU, d = r() * (R0 - 2), rr2 = 0.6 + r() * 1.6;
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 0.12; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, rr2, r() * TAU, r() * TAU + 1.5); g.stroke();
  }
  // painted rings and the centre star
  g.lineWidth = 0.18; g.strokeStyle = 'rgba(255,210,63,0.45)'; g.beginPath(); g.arc(0, 0, 4.6, 0, TAU); g.stroke();
  g.setLineDash([0.8, 0.8]); g.strokeStyle = 'rgba(255,59,107,0.5)'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(255,59,107,0.85)'; g.beginPath();
  for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + k * TAU / 16, d = k & 1 ? 1.7 : 3.6; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  g.closePath(); g.fill();
  g.fillStyle = '#ffd23f'; g.font = `italic 900 1.5px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BUMP', 0, 0.1);
  // hazard stripes inside the rim
  for (let k = 0; k < 64; k++) {
    const a0 = k * TAU / 64; g.strokeStyle = k & 1 ? '#15121f' : '#ffd23f'; g.lineWidth = 0.6;
    g.beginPath(); g.arc(0, 0, R0 - 0.55, a0, a0 + TAU / 64 + 0.002); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 0.08; g.beginPath(); g.arc(0, 0, R0 - 0.08, 0, TAU); g.stroke();
  // the pit: dark ground far below, the fence and its string lights. Half the floor's resolution, since it is plain
  const pp = ppm * 0.5, p = document.createElement('canvas'); p.width = p.height = Math.ceil(2 * EXT * pp);
  g = p.getContext('2d'); g.setTransform(pp, 0, 0, pp, p.width / 2, p.height / 2);
  g.fillStyle = '#0b0719'; g.fillRect(-EXT, -EXT, 2 * EXT, 2 * EXT);
  const dp = g.createRadialGradient(0, 0, R0 * 0.6, 0, 0, FENCE); dp.addColorStop(0, 'rgba(0,0,0,0.6)'); dp.addColorStop(1, 'rgba(60,40,120,0.25)');
  g.fillStyle = dp; g.beginPath(); g.arc(0, 0, FENCE, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 0.1;
  for (let d = 3; d < FENCE; d += 2.2) { g.beginPath(); g.arc(0, 0, d, 0, TAU); g.stroke(); }
  g.strokeStyle = '#3a2f6b'; g.lineWidth = 0.5; g.beginPath(); g.arc(0, 0, FENCE, 0, TAU); g.stroke();
  const posts = 36;
  for (let k = 0; k < posts; k++) {
    const a = k * TAU / posts; g.fillStyle = '#6a5aa8'; g.beginPath(); g.arc(Math.cos(a) * FENCE, Math.sin(a) * FENCE, 0.32, 0, TAU); g.fill();
    for (let m = 1; m < 4; m++) {
      const b = a + m * TAU / posts / 4, d = FENCE + 0.55 + Math.sin(m * Math.PI / 4) * 0.25;
      g.fillStyle = BULBS[(k * 3 + m) % 3]; g.beginPath(); g.arc(Math.cos(b) * d, Math.sin(b) * d, 0.16, 0, TAU); g.fill();
    }
  }
  Art.floor = f; Art.pit = p; Cam.still = false; Bg.key = '';
}
// the pit and the full floor (the floor art is already a disc of radius R0, so it needs no clip), in the current world transform
function drawGround(g) {
  g.drawImage(Art.pit, -EXT, -EXT, 2 * EXT, 2 * EXT);
  g.fillStyle = '#151233'; g.beginPath(); g.arc(0, 0.55, R0, 0, TAU); g.fill();
  g.drawImage(Art.floor, -R0, -R0, 2 * R0, 2 * R0);
}

// ---------- car sprites: baked once per colour, SPR px per metre, nose pointing along +x
const SPR = 28, sprites = {};
function carSprite(c) {
  const key = c.color + c.i;
  if (sprites[key]) return sprites[key];
  const w = Math.ceil((CAR.len + 0.5) * SPR), h = Math.ceil((CAR.wid + 0.5) * SPR), s = document.createElement('canvas'); s.width = w; s.height = h;
  const g = s.getContext('2d'); g.translate(w / 2, h / 2); g.scale(SPR, SPR); g.lineJoin = 'round';
  const L = CAR.len / 2, Wd = CAR.wid / 2;
  const round = (x0, y0, x1, y1, rad) => { g.beginPath(); g.moveTo(x0 + rad, y0); g.arcTo(x1, y0, x1, y1, rad); g.arcTo(x1, y1, x0, y1, rad); g.arcTo(x0, y1, x0, y0, rad); g.arcTo(x0, y0, x1, y0, rad); g.closePath(); };
  // the rubber bumper all round, then the body
  round(-L, -Wd, L, Wd, 0.75); g.fillStyle = '#17141f'; g.fill();
  round(-L + 0.2, -Wd + 0.2, L - 0.2, Wd - 0.2, 0.55); g.fillStyle = c.color; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.28)'; round(-L + 0.35, -Wd + 0.3, L - 0.35, -Wd + 0.55, 0.12); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)'; round(-L + 0.35, Wd - 0.55, L - 0.35, Wd - 0.3, 0.12); g.fill();
  // the seat and the driver in a white helmet with a dark visor
  g.fillStyle = '#231a36'; round(-0.85, -0.52, 0.3, 0.52, 0.3); g.fill();
  g.fillStyle = '#f4f2ff'; g.beginPath(); g.arc(-0.3, 0, 0.34, 0, TAU); g.fill();
  g.fillStyle = '#1d2a44'; g.beginPath(); g.arc(-0.3, 0, 0.34, -0.9, 0.9); g.lineTo(-0.3, 0); g.closePath(); g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 0.09; g.beginPath(); g.arc(0.2, 0, 0.28, -1.1, 1.1); g.stroke();
  // the pole at the back and the number on the bonnet
  g.fillStyle = '#c9c6d8'; g.beginPath(); g.arc(-0.95, 0, 0.13, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = `italic 900 0.62px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(0.78, 0); g.rotate(Math.PI / 2); g.fillText(String(c.i + 1), 0, 0.02); g.restore();
  return sprites[key] = s;
}
// sprites have text, so they are rebaked once the web font is ready
if (document.fonts) document.fonts.ready.then(() => { for (const k in sprites) delete sprites[k]; });

// ---------- sparks and shock rings, from fixed pools so a frame allocates nothing
const Fx = {
  p: Array.from({ length: 120 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, s: 0.14, col: '#fff' })), i: 0,
  rings: Array.from({ length: 6 }, () => ({ life: 0, x: 0, y: 0, v: 0 })), ri: 0,
  emit(x, y, vx, vy, life, s, col) { const q = this.p[this.i]; this.i = (this.i + 1) % this.p.length; q.life = q.max = life; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.s = s; q.col = col; },
  hit(x, y, v) {
    const n = Math.min(22, 4 + Math.floor(v * 1.5));
    for (let k = 0; k < n; k++) { const a = Math.random() * TAU, s = (0.3 + Math.random()) * (2 + v * 0.5); this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.3, 0.14, k % 3 ? '#ffe27a' : '#ffffff'); }
    if (v > 6) { const q = this.rings[this.ri]; this.ri = (this.ri + 1) % this.rings.length; q.life = 0.35; q.x = x; q.y = y; q.v = v; }
  },
  clear() { for (const q of this.p) q.life = 0; for (const q of this.rings) q.life = 0; },
  draw(dt) {
    for (const q of this.rings) {
      if (q.life <= 0) continue;
      q.life -= dt; const k = 1 - q.life / 0.35;
      ctx.globalAlpha = clamp(1 - k, 0, 1) * 0.7; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.arc(q.x, q.y, 0.4 + k * q.v * 0.25, 0, TAU); ctx.stroke();
    }
    for (const q of this.p) {
      if (q.life <= 0) continue;
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx -= q.vx * 3 * dt; q.vy -= q.vy * 3 * dt;
      ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.col; ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
    }
    ctx.globalAlpha = 1;
  },
};

// a falling car must go under the floor's edge, so the cached ground (floor included) is not used while one is visible
function anyFalling(cars) { for (const c of cars) if (!c.alive && c.fallT < FALL_T) return true; return false; }
// ---------- the arena view. alpha interpolates between the last two physics steps
function drawView(M, alpha, dt) {
  const R = M.R, vr = Math.max(R + 3.5, VIEW_MIN), tz = Math.min(W, H * 0.94) / (2 * vr);
  if (Cam.snap) { Cam.z = tz; Cam.snap = false; } else Cam.z += (tz - Cam.z) * (1 - Math.exp(-dt * 1.5));
  if (Math.abs(tz - Cam.z) < tz * 0.002) Cam.z = tz;   // settle exactly, so the cached ground can be used
  let sx = 0, sy = 0;
  if (Cam.shake > 0) { sx = (Math.random() * 2 - 1) * Cam.shake * 0.45; sy = (Math.random() * 2 - 1) * Cam.shake * 0.45; Cam.shake = Math.max(0, Cam.shake - dt * 2.5); }
  // the platform sits a little below the middle, leaving room for the scoreboard
  Cam.ox = W / 2 + sx * Cam.z; Cam.oy = H * 0.53 + sy * Cam.z;
  const z = Cam.z * DPR, cars = M.cars, still = Cam.z === tz && R === R0 && !anyFalling(cars);
  if (still) {
    const key = cv.width + 'x' + cv.height + ':' + z + ':' + Art.ppm;
    if (Bg.key !== key) {
      if (!Bg.c) Bg.c = document.createElement('canvas');
      Bg.c.width = cv.width; Bg.c.height = cv.height; const g = Bg.c.getContext('2d', { alpha: false });
      g.fillStyle = '#0b0719'; g.fillRect(0, 0, cv.width, cv.height);
      g.setTransform(z, 0, 0, z, W / 2 * DPR, H * 0.53 * DPR); drawGround(g); Bg.key = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sx || sy) { ctx.fillStyle = '#0b0719'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(Bg.c, Math.round(sx * z), Math.round(sy * z));
  } else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0719'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.setTransform(z, 0, 0, z, Cam.ox * DPR, Cam.oy * DPR);
  if (!still) ctx.drawImage(Art.pit, -EXT, -EXT, 2 * EXT, 2 * EXT);
  for (const c of cars) {
    c.px = lerp(c.ox, c.x, alpha); c.py = lerp(c.oy, c.y, alpha); c.pa = c.oa + wrapPI(c.a - c.oa) * alpha;
  }
  // falling cars go under the platform's edge
  for (const c of cars) if (!c.alive) drawCar(c);
  if (R > 0.05) {
    // a falling car is drawn between the pit and the floor, so the floor is drawn here unless the cached ground holds it
    if (!still) { ctx.fillStyle = '#151233'; ctx.beginPath(); ctx.arc(0, 0.55, R, 0, TAU); ctx.fill(); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip(); ctx.drawImage(Art.floor, -R0, -R0, 2 * R0, 2 * R0); ctx.restore(); }
    drawRim(M);
  }
  // boost trails
  if (dt > 0) for (const c of cars) if (c.alive && c.boostT > 0) {
    const hx = Math.cos(c.pa), hy = Math.sin(c.pa);
    Fx.emit(c.px - hx * 1.3, c.py - hy * 1.3, -hx * 3 + (Math.random() - 0.5) * 2, -hy * 3 + (Math.random() - 0.5) * 2, 0.3, 0.2, Math.random() < 0.5 ? '#7fe8ff' : '#ffffff');
  }
  Fx.draw(dt);
  for (const c of cars) if (c.alive) drawCar(c);
  // the boost ring under each human car: a full ring when ready, an arc filling up while it recharges
  for (const c of cars) {
    if (!c.human || !c.alive) continue;
    const k = c.cd > 0 ? 1 - c.cd / CAR.boostCD : 1;
    ctx.lineWidth = 0.14; ctx.strokeStyle = k >= 1 ? c.color : 'rgba(255,255,255,0.45)';
    ctx.globalAlpha = k >= 1 ? 0.9 : 0.6; ctx.beginPath(); ctx.arc(c.px, c.py, 1.75, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.globalAlpha = 1;
  }
}
// the rim: a ring of chasing bulbs. Once the edge moves in, a red line pulses with it
function drawRim(M) {
  const R = M.R, n = Math.max(12, Math.round(TAU * R / 1.4)), chase = Math.floor(Math.max(M.t, 0) * 6), s = 0.34;
  if (M.shrinking) { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(M.t * 10); ctx.strokeStyle = '#ff3030'; ctx.lineWidth = 0.22; ctx.beginPath(); ctx.arc(0, 0, R - 0.1, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = BULBS[k]; ctx.beginPath();
    for (let i = 0; i < n; i++) { if ((i + chase) % 3 !== k) continue; const a = i * TAU / n; ctx.rect(Math.cos(a) * (R - 0.25) - s / 2, Math.sin(a) * (R - 0.25) - s / 2, s, s); }
    ctx.fill();
  }
}
function drawCar(c) {
  let sc = 1;
  if (!c.alive) { const k = c.fallT / FALL_T; if (k >= 1) return; sc = 1 - 0.65 * k; ctx.globalAlpha = 1 - k; }
  else { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(c.px + 0.22, c.py + 0.32, CAR.len * 0.54, CAR.wid * 0.56, c.pa, 0, TAU); ctx.fill(); }
  const s = carSprite(c), sw = s.width / SPR * sc, sh = s.height / SPR * sc;
  ctx.save(); ctx.translate(c.px, c.py); ctx.rotate(c.pa); ctx.drawImage(s, -sw / 2, -sh / 2, sw, sh); ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------- HUD (CSS pixels)
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function txt(s, x, y, size, col, align = 'left', italic = true) {
  ctx.font = `${italic ? 'italic ' : ''}800 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(12,6,28,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
// a big word in the middle (countdown and round messages). age is seconds since it appeared
function banner(text, sub, age, col, alpha = 1) {
  const sc = 1 + Math.max(0, 0.25 - age) * 1.6;
  ctx.save(); ctx.globalAlpha = clamp(age * 5, 0, 1) * alpha; ctx.translate(W / 2, H * 0.4); ctx.scale(sc, sc);
  const fs = Math.min(100, W / Math.max(5, text.length) * 1.4); txt(text, 0, 0, fs, col, 'center');
  if (sub) txt(sub, 0, fs * 0.72, Math.max(15, fs * 0.28), '#fff', 'center', false);
  ctx.restore();
}
function prompt(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H * 0.74;
  ctx.fillStyle = 'rgba(16,8,34,0.85)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
// strings that change rarely are rebuilt only when their number changes
const HC = { round: -1, rs: '', sec: -1, ss: '' };
function hud(G) {
  const M = G.m, u = clamp(Math.min(W, H) / 20, 13, 24), dim = 'rgba(16,8,34,0.66)';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // P1 and P2 tags over the human cars
  for (const c of M.cars) {
    if (!c.human || !c.alive) continue;
    txt(M.humans > 1 ? (c.human === 1 ? 'P1' : 'P2') : 'YOU', Cam.ox + c.px * Cam.z, Cam.oy + (c.py - 2.2) * Cam.z, u * 0.7, c.color, 'center');
  }
  // scoreboard: one row per car with its round wins as pips
  const bw = u * 8.6, rh = u * 1.3;
  ctx.fillStyle = dim; rr(10, 10, bw, rh * NCARS + u * 0.5, 12); ctx.fill();
  for (let i = 0; i < NCARS; i++) {
    const c = M.cars[i], y = 10 + u * 0.25 + rh * (i + 0.5);
    ctx.globalAlpha = c.alive || M.phase === 'count' ? 1 : 0.4;
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(10 + u * 0.8, y, u * 0.34, 0, TAU); ctx.fill();
    txt(c.name, 10 + u * 1.4, y, u * 0.72, '#fff', 'left', false);
    for (let k = 0; k < M.need; k++) {
      ctx.fillStyle = k < c.wins ? '#ffd23f' : 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(10 + bw - u * 0.65 - (M.need - 1 - k) * u * 0.78, y, u * 0.26, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // round and the time before the edge moves
  if (HC.round !== M.round) { HC.round = M.round; HC.rs = 'ROUND ' + M.round; }
  const cx = W / 2, top = W < 640 ? 10 + rh * NCARS + u * 1.1 : 10;
  ctx.fillStyle = dim; rr(cx - u * 4.4, top, u * 8.8, u * 2.4, 12); ctx.fill();
  txt(HC.rs, cx, top + u * 0.85, u * 0.95, '#fff', 'center');
  if (M.phase === 'play' && !M.shrinking) {
    const sec = Math.ceil(SHRINK_T - M.t);
    if (sec !== HC.sec) { HC.sec = sec; HC.ss = 'Edge moves in ' + sec; }
    txt(HC.ss, cx, top + u * 1.75, u * 0.62, sec <= 5 ? '#ffb03a' : '#c5b9ef', 'center', false);
  } else if (M.shrinking) {
    if ((M.t * 2) % 1 < 0.7) txt('EDGE MOVING IN', cx, top + u * 1.75, u * 0.62, '#ff5a5a', 'center', false);
  }
  // who knocked whom off, newest at the top, fading after a few seconds
  let fy = top + u * 3.2;
  for (let i = G.feed.length - 1; i >= 0; i--) {
    const e = G.feed[i]; if (e.age > 5) continue;
    ctx.globalAlpha = clamp((5 - e.age) * 2, 0, 1); txt(e.text, cx, fy, u * 0.66, e.col, 'center', false); fy += u * 1.05;
  }
  ctx.globalAlpha = 1;
  // messages
  if (M.phase === 'count') { const n = Math.ceil(-M.t); banner(DIGITS[n], '', 1 - (-M.t - (n - 1)), '#ffd23f'); if (M.round === 1 && G.help) prompt(G.help); }
  else if (M.phase === 'play' && M.t < 0.8) banner('BUMP!', '', M.t, '#7cf25a', clamp((0.8 - M.t) * 4, 0, 1));
  else if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  // the touch stick under player 1's thumb
  const S = Input.stick;
  if (S.on) {
    const rad = stickR();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, rad, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(S.ox + clamp(S.x, -1, 1) * rad, S.oy + clamp(S.y, -1, 1) * rad, rad * 0.42, 0, TAU); ctx.fill();
  }
}
// the touch stick's radius in CSS pixels
const stickR = () => clamp(Math.min(W, H) * 0.13, 44, 84);
