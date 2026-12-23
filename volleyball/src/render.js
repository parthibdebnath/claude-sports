// render.js: the beach in a three-quarter view, lit by a late-afternoon sun from the upper right.
// Art direction (the resort's, see notes.md §7): one light direction for everything, shadows hue-shifted cool, highlights warm,
// a warm dark outline on characters, texture at two scales on every surface, and depth from haze, overlap and framing.
// The sim is one-dimensional (x along the court, y up). The view adds a depth z for looks only: the court is 8 m deep and each
// player stands a little in front of or behind the centre line. Everything still is baked once per screen size into Bg.
// A frame is one copy of Bg, the people, the net and the ball drawn back to front, then sand, flashes and the HUD

let cv, ctx, W = 0, H = 0, DPR = 1;
const FONT = 'Rubik, system-ui, sans-serif';
const TEAM_COL = [['#ff6a3d', '#ff9a3d'], ['#1fb5e8', '#6d7bff']];   // per team: the two players' shirts
const TEAM_NAME = ['Coral', 'Lagoon'];
const OUTLINE = '#2b1a1f';
// the four players' looks: skin, hair colour, hair style, extras
const LOOK = [
  { skin: '#e9b48a', hair: '#3b2416', style: 'cap', name: 'Mara', glasses: false, num: '7' },
  { skin: '#a8673f', hair: '#1c120c', style: 'bun', name: 'Teo', glasses: true, num: '11' },
  { skin: '#f0c9a0', hair: '#d9a441', style: 'pony', name: 'Juno', glasses: false, num: '3' },
  { skin: '#7a4a2c', hair: '#141010', style: 'curls', name: 'Kai', glasses: false, num: '9' },
];
const DEPTH = 4, SHEAR = 0.42, RISE = 0.34, PERSP = 0.035;   // the court's half depth, and how depth shows on screen
const Z_OF = [-0.7, 0.55];                                    // each team's player 0 and 1 depth
// k: CSS pixels per metre at z = 0. x0, gy: the screen point of (0, 0, 0). still: the picture behind a menu is drawn. shake: seconds left
const Cam = { k: 40, x0: 0, gy: 0, still: false, shake: 0, sx: 0, sy: 0 };
const Bg = { c: null, ball: null, br: 0 };
// PX, PY: screen position of the last projected point, PS: pixels per metre there
let PX = 0, PY = 0, PS = 1;
function proj(x, y, z) { const f = 1 / (1 + PERSP * z); PX = Cam.x0 + Cam.sx + (x + z * SHEAR) * Cam.k * f; PY = Cam.gy + Cam.sy - (y + z * RISE) * Cam.k * f; PS = Cam.k * f; }

// sand spray and impact rings, fixed pools so a frame allocates nothing
const Fx = {
  p: Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, t: 1, life: 1, r: 2, c: '' })), n: 0,
  ring: Array.from({ length: 6 }, () => ({ x: 0, y: 0, t: 1, big: false })), rn: 0,
  clear() { for (const q of this.p) q.t = q.life = 1; for (const q of this.ring) q.t = 1; },
  puff(x, y, n, sp) {
    for (let i = 0; i < n; i++) {
      const q = this.p[this.n = (this.n + 1) % this.p.length];
      q.x = x; q.y = y; q.z = (Math.random() - 0.5) * 0.8; q.vx = (Math.random() - 0.5) * sp; q.vy = (0.3 + Math.random()) * sp * 0.55;
      q.t = 0; q.life = 0.45 + Math.random() * 0.5; q.r = 1.2 + Math.random() * 2.4; q.c = Math.random() < 0.5 ? '#f3d9a4' : '#d8b173';
    }
  },
  hit(x, y, big) { const q = this.ring[this.rn = (this.rn + 1) % this.ring.length]; q.x = x; q.y = y; q.t = 0; q.big = big; },
  step(dt) {
    for (const q of this.p) if (q.t < q.life) { q.t += dt; q.vy -= 9 * dt; q.x += q.vx * dt; q.y = Math.max(0, q.y + q.vy * dt); }
    for (const q of this.ring) if (q.t < 1) q.t += dt / 0.22;
    if (Cam.shake > 0) Cam.shake -= dt;
  },
  live() { for (const q of this.p) if (q.t < q.life) return true; for (const q of this.ring) if (q.t < 1) return true; return Cam.shake > 0; },
};

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize);
  if (document.fonts) document.fonts.ready.then(() => { Bg.c = null; Cam.still = false; });
}
function resize() {
  const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; Cam.still = false;
  const portrait = H > W;
  // the court with sand either side and the shear of its depth, and about 6.5 m of air above it, under the scoreboard
  Cam.k = Math.min(W / (portrait ? 19 : 25), H * (portrait ? 0.5 : 0.78) / 8.2);
  Cam.x0 = W / 2 - Cam.k * 0.2;
  Cam.gy = Math.round(portrait ? H * 0.56 : H - Cam.k * (DEPTH * RISE + 0.9));
  Bg.c = null;
}

// ---------- small drawing helpers
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// value noise for textures, baked only
function noise2(seed) {
  const r = rng(seed), N = 64, v = new Float32Array(N * N); for (let i = 0; i < v.length; i++) v[i] = r();
  const at = (i, j) => v[((j & (N - 1)) * N) + (i & (N - 1))], sm = t => t * t * (3 - 2 * t);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j); return lerp(lerp(at(i, j), at(i + 1, j), fx), lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy); };
}
function quad(g, pts) { g.beginPath(); for (let i = 0; i < pts.length; i += 3) { proj(pts[i], pts[i + 1], pts[i + 2]); if (i) g.lineTo(PX, PY); else g.moveTo(PX, PY); } g.closePath(); }

// ---------- the scenery, drawn once per size
function makeBg() {
  if (Bg.c) Bg.c.width = Bg.c.height = 0;
  const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const g = c.getContext('2d', { alpha: false }), k = Cam.k, r = rng(11), n1 = noise2(3), n2 = noise2(8);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  proj(0, 0, 30); const hz = Math.min(PY, Cam.gy - k * 4.6);          // the horizon, far behind the court
  // sky: three stops warming to the horizon, with a little noise so the gradient does not band
  let gr = g.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, '#2f7fd0'); gr.addColorStop(0.55, '#7cc2ec'); gr.addColorStop(0.9, '#ffd9a8'); gr.addColorStop(1, '#ffc58c');
  g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
  const sunX = W * 0.82, sunY = hz - (hz) * 0.42, sr = k * 0.9;
  gr = g.createRadialGradient(sunX, sunY, sr * 0.6, sunX, sunY, sr * 7); gr.addColorStop(0, 'rgba(255,244,214,0.95)'); gr.addColorStop(0.2, 'rgba(255,226,170,0.45)'); gr.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, hz);
  g.fillStyle = '#fff8e6'; g.beginPath(); g.arc(sunX, sunY, sr, 0, TAU); g.fill();
  // clouds: a cool shadowed base with warm lit puffs on top, facing the sun
  for (let i = 0; i < 6; i++) {
    const cx = (i + 0.3 + r() * 0.5) * W / 6, cy = hz * (0.18 + r() * 0.42), s = k * (0.55 + r() * 0.6) * (1 - cy / hz * 0.3), np = 5 + (r() * 4 | 0);
    g.fillStyle = 'rgba(176,170,214,0.85)';
    for (let j = 0; j < np; j++) { g.beginPath(); g.ellipse(cx + (j - np / 2) * s * 0.75, cy + s * 0.25, s * 0.9, s * 0.45, 0, 0, TAU); g.fill(); }
    for (let j = 0; j < np; j++) {
      const px = cx + (j - np / 2) * s * 0.75 + s * 0.1, py = cy - (Math.sin(j / (np - 1) * Math.PI)) * s * 0.55, pr = s * (0.55 + 0.35 * Math.sin(j / (np - 1) * Math.PI));
      gr = g.createRadialGradient(px + pr * 0.35, py - pr * 0.4, pr * 0.1, px, py, pr); gr.addColorStop(0, '#fffdf6'); gr.addColorStop(1, '#e9e1f2');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
    }
  }
  // distant land in haze: two ridges, the far one paler, a lighthouse on the near one
  const ridge = (y0, amp, col, seed, x0, x1) => { const nn = noise2(seed); g.fillStyle = col; g.beginPath(); g.moveTo(x0, hz + 1); for (let x = x0; x <= x1; x += 6) { const t = (x - x0) / (x1 - x0); g.lineTo(x, y0 - Math.sin(t * Math.PI) * amp * (0.6 + 0.6 * nn(x / 40, seed))); } g.lineTo(x1, hz + 1); g.fill(); };
  ridge(hz, k * 1.3, '#a9b9c6', 21, -W * 0.05, W * 0.42); ridge(hz, k * 0.8, '#7f9aa3', 22, W * 0.02, W * 0.3);
  // the sea, deep at the horizon, turquoise near the shore, with the sun's glitter and waves in perspective
  proj(0, 0, DEPTH + 6); const shore = PY;
  gr = g.createLinearGradient(0, hz, 0, shore); gr.addColorStop(0, '#2a7fb8'); gr.addColorStop(0.6, '#2fa6c4'); gr.addColorStop(1, '#5fd1cf');
  g.fillStyle = gr; g.fillRect(0, hz, W, shore - hz + 2);
  for (let i = 0; i < 160; i++) {
    const t = r(), y = hz + 2 + t * t * (shore - hz - 6), w = (0.15 + t) * k * (0.4 + r() * 0.6);
    const x = r() * W, near = Math.abs(x - sunX) < (0.3 + t * 2) * k * 1.6;
    g.fillStyle = near ? 'rgba(255,246,214,0.85)' : 'rgba(255,255,255,0.22)';
    g.fillRect(x, y, w, Math.max(1, t * 2.5));
  }
  // a few sails for life
  for (const [sx, s] of [[0.56, 0.5], [0.66, 0.32]]) { const x = W * sx, y = hz + (shore - hz) * 0.18; g.fillStyle = '#f7f3ea'; g.beginPath(); g.moveTo(x, y - k * s); g.lineTo(x + k * s * 0.6, y); g.lineTo(x, y); g.fill(); g.fillStyle = '#58606b'; g.fillRect(x - k * s * 0.15, y, k * s * 0.85, k * s * 0.12); }
  // the shore: foam lace, then wet sand that darkens and mirrors a little of the sky
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.moveTo(0, shore);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, shore + Math.sin(x * 0.05) * 2 + n1(x / 30, 1) * 4); g.lineTo(W, shore + 7); g.lineTo(0, shore + 7); g.fill();
  // the beach: warm lit sand that falls to a deeper tone in the foreground
  gr = g.createLinearGradient(0, shore + 5, 0, H); gr.addColorStop(0, '#d9b57e'); gr.addColorStop(0.08, '#f2d6a0'); gr.addColorStop(0.55, '#ebc88a'); gr.addColorStop(1, '#c99a5c');
  g.fillStyle = gr; g.fillRect(0, shore + 5, W, H - shore);
  // texture at two scales: soft blotches and fine grain, then wind ripples
  const step = Math.max(3, k * 0.12);
  for (let y = shore + 6; y < H; y += step) for (let x = 0; x < W; x += step) {
    const v = n1(x / (k * 1.6), y / (k * 0.7)) * 0.7 + n2(x / (k * 0.35), y / (k * 0.18)) * 0.3 - 0.5;
    if (Math.abs(v) < 0.08) continue;
    g.fillStyle = v > 0 ? `rgba(255,240,205,${(v * 0.35).toFixed(3)})` : `rgba(150,96,48,${(-v * 0.3).toFixed(3)})`; g.fillRect(x, y, step, step);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const y = shore + 10 + r() * (H - shore), x = r() * W, w = k * (0.4 + r() * 1.1), depthK = (y - shore) / (H - shore);
    g.strokeStyle = 'rgba(150,100,55,0.18)'; g.lineWidth = 1 + depthK * 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2 - depthK * 2, x + w, y); g.stroke();
    g.strokeStyle = 'rgba(255,244,215,0.35)'; g.beginPath(); g.moveTo(x, y - 1.5); g.quadraticCurveTo(x + w / 2, y - 3.5 - depthK * 2, x + w, y - 1.5); g.stroke();
  }
  // the crowd on low stands behind the far sideline, softened by distance
  crowd(g, r);
  // the court: raked sand inside the lines, a little lighter, with footprint scuffs
  g.fillStyle = 'rgba(255,238,200,0.3)'; quad(g, [-COURT, 0, -DEPTH, COURT, 0, -DEPTH, COURT, 0, DEPTH, -COURT, 0, DEPTH]); g.fill();
  for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 2 * COURT, z = (r() - 0.5) * 2 * DEPTH * 0.9; proj(x, 0, z); g.fillStyle = 'rgba(140,92,50,0.16)'; g.beginPath(); g.ellipse(PX, PY, PS * 0.1, PS * 0.05, 0, 0, TAU); g.fill(); }
  // tape lines: blue ribbons with a thin shadow, pinned at the corners
  const tape = 0.06;
  const line = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l * tape, nz = dx / l * tape;
    g.fillStyle = 'rgba(80,50,20,0.28)'; quad(g, [x0 + nx - 0.03, 0, z0 + nz - 0.05, x1 + nx - 0.03, 0, z1 + nz - 0.05, x1 - nx - 0.03, 0, z1 - nz - 0.05, x0 - nx - 0.03, 0, z0 - nz - 0.05]); g.fill();
    g.fillStyle = '#2468d8'; quad(g, [x0 + nx, 0, z0 + nz, x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz, x0 - nx, 0, z0 - nz]); g.fill();
  };
  line(-COURT, -DEPTH, COURT, -DEPTH); line(-COURT, DEPTH, COURT, DEPTH); line(-COURT, -DEPTH, -COURT, DEPTH); line(COURT, -DEPTH, COURT, DEPTH);
  // a palm on each side in the middle distance
  proj(-COURT - 3.2, 0, DEPTH + 2.5); palm(g, PX, PY, PS, 0.12, r, 1);
  proj(COURT + 2.8, 0, DEPTH + 3.5); palm(g, PX, PY, PS * 0.95, -0.1, r, 1);
  // props on the sand: a cooler, a ball bag and towels near the near corners
  proj(-COURT - 1.4, 0, -DEPTH - 0.4); cooler(g, PX, PY, PS);
  proj(COURT + 1.6, 0, -DEPTH + 0.6); towel(g, PX, PY, PS, '#ff6a3d', '#fff1d6');
  // the far post (the near one is drawn with the net every frame, in front of the far-side players)
  post(g, -DEPTH - 0.6);
  // the umpire on a stand beside the far post
  proj(0.2, 0, DEPTH + 1.3); umpire(g, PX, PY, PS);
  // foreground framing: big dark fronds in the top corners and a cool vignette
  fronds(g, -k * 0.6, -k * 0.4, k * 1.2, 1); fronds(g, W + k * 0.6, -k * 0.2, k * 1.05, -1);
  gr = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8); gr.addColorStop(0, 'rgba(40,20,60,0)'); gr.addColorStop(1, 'rgba(40,20,60,0.32)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  Bg.c = c;
  makeBall();
}
function crowd(g, r) {
  const zb = DEPTH + 2.2;
  // the stands: three steps of painted wood
  for (let row = 0; row < 3; row++) {
    const z = zb + row * 0.9, y = row * 0.45;
    g.fillStyle = row % 2 ? '#c06a4a' : '#d77c55'; quad(g, [-9.5, y + 0.45, z, 9.5, y + 0.45, z, 9.5, y, z, -9.5, y, z]); g.fill();
    g.fillStyle = '#e9a27c'; quad(g, [-9.5, y + 0.45, z, 9.5, y + 0.45, z, 9.5, y + 0.45, z + 0.9, -9.5, y + 0.45, z + 0.9]); g.fill();
  }
  const shirts = ['#ff6a3d', '#1fb5e8', '#ffd23f', '#ffffff', '#6d7bff', '#3ccf8e', '#ff8fb1', '#f4efe6'], skins = ['#e9b48a', '#a8673f', '#f0c9a0', '#7a4a2c', '#c98b5e'];
  // people, back rows first, each with a shirt, a head and sometimes a hat or a raised arm
  for (let row = 2; row >= 0; row--) for (let x = -9.2; x < 9.2; x += 0.42 + r() * 0.25) {
    if (r() < 0.18) continue;
    const z = zb + row * 0.9 + 0.4, y = row * 0.45 + 0.45;
    proj(x, y, z); const s = PS, bx = PX, by = PY;
    g.fillStyle = shirts[r() * shirts.length | 0]; rr2(g, bx - s * 0.17, by - s * 0.62, s * 0.34, s * 0.5, s * 0.12); g.fill();
    g.fillStyle = skins[r() * skins.length | 0]; g.beginPath(); g.arc(bx, by - s * 0.78, s * 0.13, 0, TAU); g.fill();
    if (r() < 0.25) { g.fillStyle = r() < 0.5 ? '#f4efe6' : '#2b2b3a'; g.beginPath(); g.ellipse(bx, by - s * 0.86, s * 0.2, s * 0.06, 0, 0, TAU); g.fill(); g.fillRect(bx - s * 0.1, by - s * 0.96, s * 0.2, s * 0.1); }
    if (r() < 0.12) { g.strokeStyle = g.fillStyle; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(bx + s * 0.12, by - s * 0.55); g.lineTo(bx + s * 0.25, by - s * 1.05); g.stroke(); }
  }
  // a little haze over the stands so they sit behind the court
  proj(0, 0, zb - 0.3); const y0 = PY; proj(0, 2.5, zb + 2.5);
  g.fillStyle = 'rgba(255,226,190,0.22)'; g.fillRect(0, PY, W, y0 - PY);
  // sponsor-free banners along the front of the stands
  for (let i = -2; i <= 2; i++) {
    const x0 = i * 3.6 - 1.5;
    g.fillStyle = i % 2 ? '#1d4fa8' : '#f4efe6'; quad(g, [x0, 0.42, zb - 0.05, x0 + 3, 0.42, zb - 0.05, x0 + 3, 0, zb - 0.05, x0, 0, zb - 0.05]); g.fill();
    proj(x0, 0, zb - 0.05); const bl = PX; proj(x0 + 3, 0, zb - 0.05); const bw = PX - bl;
    proj(x0 + 1.5, 0.21, zb - 0.05); g.fillStyle = i % 2 ? '#ffd23f' : '#1d4fa8'; g.font = `italic 900 ${Math.min(PS * 0.26, bw / 8.5)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(i % 2 ? 'CLAUDE SPORTS' : 'BEACH OPEN', PX, PY);
  }
}
function rr2(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function palm(g, x, y, k, lean, r, haze) {
  const h = k * (6 + r() * 1.2), tx = x + lean * h, ty = y - h;
  // trunk: segments shaded on the side away from the sun, ringed
  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, w = k * (0.32 - t0 * 0.12);
    const ax = x + (tx - x) * t0 + Math.sin(t0 * 2.4) * lean * k * 1.2, ay = y + (ty - y) * t0, bx = x + (tx - x) * t1 + Math.sin(t1 * 2.4) * lean * k * 1.2, by = y + (ty - y) * t1;
    g.fillStyle = '#7c5a3a'; g.beginPath(); g.moveTo(ax - w / 2, ay); g.lineTo(bx - w / 2.2, by); g.lineTo(bx + w / 2.2, by); g.lineTo(ax + w / 2, ay); g.fill();
    g.fillStyle = '#a07c52'; g.beginPath(); g.moveTo(ax + w * 0.05, ay); g.lineTo(bx + w * 0.05, by); g.lineTo(bx + w / 2.2, by); g.lineTo(ax + w / 2, ay); g.fill();
    g.strokeStyle = 'rgba(60,38,22,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(bx - w / 2.2, by); g.lineTo(bx + w / 2.2, by + 1.5); g.stroke();
  }
  // fronds: tapered leaves with leaflets, darker underneath
  const top = [tx + Math.sin(2.4) * lean * k * 1.2, ty];
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.48 + (r() - 0.5) * 0.25, l = k * (2.3 + r() * 0.9), droop = l * (0.35 + Math.abs(i - 4) * 0.1);
    const ex = top[0] + Math.cos(a) * l, ey = top[1] + Math.sin(a) * l * 0.5 + droop, mx = top[0] + Math.cos(a) * l * 0.55, my = top[1] + Math.sin(a) * l * 0.5 - k * 0.35;
    leaf(g, top[0], top[1], mx, my, ex, ey, k * 0.24, i % 2 ? '#2e8a4c' : '#3aa35a', '#1f6a3a');
  }
  g.fillStyle = '#5b3d22'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(top[0] + (i - 1) * k * 0.2, top[1] + k * 0.18, k * 0.15, 0, TAU); g.fill(); }
}
// a frond along a curve from (x0, y0) through (mx, my) to (ex, ey): filled, tapered leaflets either side of a rib,
// alternating two greens, drooping under their own weight
function leaf(g, x0, y0, mx, my, ex, ey, w, col, dark) {
  const n = 16;
  for (let i = 1; i < n; i++) {
    const t = i / n, u = 1 - t, px = u * u * x0 + 2 * u * t * mx + t * t * ex, py = u * u * y0 + 2 * u * t * my + t * t * ey;
    const tx = 2 * u * (mx - x0) + 2 * t * (ex - mx), ty = 2 * u * (my - y0) + 2 * t * (ey - my), tl = Math.hypot(tx, ty) || 1, dx = tx / tl, dy = ty / tl;
    const l = w * (1.2 + 3.4 * Math.sin(t * Math.PI * 0.92)), bw = w * 0.32 * (1 - t * 0.5);
    for (const sd of [1, -1]) {
      // the leaflet points forward along the rib and out to the side, then sags
      const lx = px + (dx * 0.55 - dy * sd) * l, ly = py + (dy * 0.55 + dx * sd) * l * 0.75 + l * 0.45;
      g.fillStyle = (i + (sd > 0 ? 0 : 1)) % 2 ? col : dark;
      g.beginPath(); g.moveTo(px - dx * bw, py - dy * bw); g.quadraticCurveTo(px + (dx * 0.3 - dy * sd) * l * 0.6, py + (dy * 0.3 + dx * sd) * l * 0.45 + l * 0.05, lx, ly);
      g.quadraticCurveTo(px + (dx * 0.6 - dy * sd) * l * 0.45, py + (dy * 0.6 + dx * sd) * l * 0.35 + l * 0.25, px + dx * bw, py + dy * bw); g.fill();
    }
  }
  g.strokeStyle = dark; g.lineWidth = Math.max(1.5, w * 0.22); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
}
// big fronds hanging into the frame from a corner, nearly black, for depth
function fronds(g, x, y, k, d) {
  for (let i = 0; i < 4; i++) {
    const a = (d > 0 ? 0.15 : Math.PI - 0.15) + d * i * 0.34, l = k * (4.2 + i * 0.5);
    leaf(g, x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.25, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5 + l * 0.3, k * 0.36, i % 2 ? '#1c4a30' : '#173f29', '#0f2c1d');
  }
}
function post(g, z) {
  proj(0, 0, z); const bx = PX, by = PY, s = PS; proj(0, NET_H + 0.15, z);
  g.fillStyle = '#8f9aa8'; g.fillRect(bx - s * 0.07, PY, s * 0.14, by - PY);
  g.fillStyle = '#c9d2dc'; g.fillRect(bx - s * 0.02, PY, s * 0.05, by - PY);
  // padding in the colours of the event
  g.fillStyle = '#1d4fa8'; g.fillRect(bx - s * 0.12, by - s * 1.5, s * 0.24, s * 1.4); g.fillStyle = '#ffd23f'; g.fillRect(bx - s * 0.12, by - s * 1.0, s * 0.24, s * 0.2);
  g.fillStyle = 'rgba(80,50,20,0.3)'; g.beginPath(); g.ellipse(bx - s * 0.15, by + s * 0.03, s * 0.3, s * 0.07, 0, 0, TAU); g.fill();
}
function cooler(g, x, y, s) {
  g.fillStyle = 'rgba(80,50,20,0.3)'; g.beginPath(); g.ellipse(x - s * 0.2, y + s * 0.04, s * 0.6, s * 0.12, 0, 0, TAU); g.fill();
  g.fillStyle = '#d8453c'; rr2(g, x - s * 0.4, y - s * 0.45, s * 0.8, s * 0.45, s * 0.06); g.fill();
  g.fillStyle = '#f4efe6'; rr2(g, x - s * 0.43, y - s * 0.56, s * 0.86, s * 0.14, s * 0.05); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x - s * 0.4, y - s * 0.22, s * 0.8, s * 0.05);
}
function towel(g, x, y, s, a, b) {
  for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(x + (i * 0.3 - 0.75) * s, y); g.lineTo(x + ((i + 1) * 0.3 - 0.75) * s, y); g.lineTo(x + ((i + 1) * 0.3 - 0.45) * s, y - s * 0.32); g.lineTo(x + (i * 0.3 - 0.45) * s, y - s * 0.32); g.fill(); }
}
function umpire(g, x, y, s) {
  g.strokeStyle = '#6b4a2c'; g.lineWidth = s * 0.07;
  g.beginPath(); g.moveTo(x - s * 0.35, y); g.lineTo(x - s * 0.2, y - s * 1.5); g.moveTo(x + s * 0.35, y); g.lineTo(x + s * 0.2, y - s * 1.5); g.stroke();
  g.fillStyle = '#8a6440'; g.fillRect(x - s * 0.35, y - s * 1.58, s * 0.7, s * 0.12);
  g.fillStyle = '#26323e'; rr2(g, x - s * 0.17, y - s * 2.15, s * 0.34, s * 0.6, s * 0.1); g.fill();
  g.fillStyle = '#c98b5e'; g.beginPath(); g.arc(x, y - s * 2.3, s * 0.13, 0, TAU); g.fill();
  g.fillStyle = '#f4efe6'; g.beginPath(); g.ellipse(x, y - s * 2.38, s * 0.19, s * 0.05, 0, 0, TAU); g.fill(); g.fillRect(x - s * 0.1, y - s * 2.48, s * 0.2, s * 0.1);
}
// the ball: a lit sphere with three curved panels and a highlight, baked once and turned as it spins
function makeBall() {
  const r = Math.max(7, BALL_R * Cam.k * 1.5), d = Math.ceil(r * 2 + 4) * DPR, c = document.createElement('canvas'); c.width = c.height = d;
  const g = c.getContext('2d'), m = d / 2, R = r * DPR;
  g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(m, m, R, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(m, m, R, 0, TAU); g.clip();
  const cols = ['#ffc93c', '#1fb5e8', '#ff6a3d'];
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.fillStyle = cols[i]; g.beginPath(); g.arc(m + Math.cos(a) * R * 1.25, m + Math.sin(a) * R * 1.25, R * 1.02, 0, TAU); g.arc(m + Math.cos(a) * R * 1.25, m + Math.sin(a) * R * 1.25, R * 0.72, 0, TAU, true); g.fill(); }
  const sh = g.createRadialGradient(m + R * 0.35, m - R * 0.4, R * 0.1, m, m, R * 1.05); sh.addColorStop(0, 'rgba(255,255,255,0.55)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(60,30,80,0.45)');
  g.fillStyle = sh; g.fillRect(0, 0, d, d); g.restore();
  g.strokeStyle = OUTLINE; g.lineWidth = 1.4 * DPR; g.beginPath(); g.arc(m, m, R, 0, TAU); g.stroke();
  if (Bg.ball) Bg.ball.width = 0;
  Bg.ball = c; Bg.br = r;
}

// ---------- people. A pose is ten angles (radians from straight down, positive towards the way the player faces):
// torso lean, front thigh, front shin, back thigh, back shin, front upper arm, front forearm, back upper arm, back forearm, and a hop (m)
const POSES = {
  idle: [0.18, 0.55, -0.15, 0.25, -0.3, 0.75, 1.3, 0.55, 1.1, 0],
  ready: [0.32, 0.75, -0.25, 0.45, -0.4, 1.0, 1.25, 0.9, 1.15, 0],
  bump: [0.38, 0.85, -0.25, 0.55, -0.4, 1.12, 1.22, 1.05, 1.15, 0],
  set: [-0.06, 0.3, -0.1, 0.1, -0.2, 2.55, 3.25, 2.45, 3.1, 0],
  wind: [-0.28, 0.75, -0.55, 0.25, -0.75, 3.5, 4.3, 2.3, 2.5, 0],
  swing: [0.35, 0.5, -0.4, 0.15, -0.6, 1.55, 1.4, 0.7, 0.5, 0],
  block: [0, 0.08, -0.02, -0.05, -0.1, 3.1, 3.12, 3.02, 3.05, 0],
  jump: [0.05, 0.55, -0.45, 0.2, -0.6, 2.75, 3.0, 2.55, 2.8, 0],
  serve: [0.1, 0.35, -0.05, 0.05, -0.2, -0.25, -0.1, 1.35, 1.65, 0],
  charge: [-0.15, 0.4, -0.05, 0.05, -0.25, 3.55, 4.35, 2.9, 3.0, 0],
  cheer: [-0.05, 0.25, -0.05, 0.02, -0.15, 2.7, 2.95, 2.6, 2.85, 0.12],
  sad: [0.62, 0.7, -0.1, 0.45, -0.2, 0.55, 0.3, 0.5, 0.25, 0],
};
const BODY = { thigh: 0.46, shin: 0.45, ua: 0.3, fa: 0.29, torso: 0.56 };
// per player: the pose being shown, eased towards the wanted one, and a run cycle phase
const Pose = [0, 1, 2, 3].map(() => ({ cur: new Float32Array(POSES.idle), phase: 0, lastX: 0 }));
function wantPose(M, P, out) {
  const A = P.anim, s = P.team ? 1 : -1;
  let p = POSES.idle;
  if (M.phase === 'point' || M.phase === 'setend' || M.phase === 'over') p = M.lastWin === P.team ? POSES.cheer : POSES.sad;
  else if (A === 'bump') p = POSES.bump;
  else if (A === 'set') p = POSES.set;
  else if (A === 'spike') p = P.at < 0.1 && P.air ? POSES.wind : POSES.swing;
  else if (A === 'block') p = POSES.block;
  else if (A === 'jump') p = P.jumpAt > 0 ? POSES.ready : POSES.wind;
  else if (A === 'serve') p = P.charge >= 0 ? POSES.charge : POSES.serve;
  else if (P.ready > 0 || M.phase === 'rally') p = POSES.ready;
  for (let i = 0; i < 10; i++) out[i] = p[i];
  // a spiker on the way up cocks the arm, at the top it swings
  if (A === 'jump' && P.air && P.vy < 0.6) { for (let i = 0; i < 10; i++) out[i] = POSES.swing[i]; }
  return out;
}
const WANT = new Float32Array(10);
function stepPoses(M, dt) {
  for (const P of M.p) {
    const S = Pose[P.team * 2 + P.i]; wantPose(M, P, WANT);
    const e = 1 - Math.exp(-dt * (P.anim === 'spike' || P.anim === 'bump' ? 30 : 14));
    for (let i = 0; i < 10; i++) S.cur[i] += (WANT[i] - S.cur[i]) * e;
    S.phase += Math.abs(P.x - S.lastX) * 3.4; S.lastX = P.x;
  }
}
// forward kinematics into J (metres, local: x forward, y up from the feet), then drawn in screen space
const J = new Float32Array(24);
function drawPerson(M, P, a) {
  const S = Pose[P.team * 2 + P.i], L = LOOK[P.team * 2 + P.i], q = S.cur, f = P.face || (P.team ? -1 : 1);
  const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a), z = Z_OF[P.i] * (P.team ? -1 : 1);
  const running = !P.air && P.anim !== 'dive' && Math.abs(P.vx) > 0.8 && M.phase !== 'point';
  let th1 = q[1], sh1 = q[2], th2 = q[3], sh2 = q[4], ua1 = q[5], fa1 = q[6], ua2 = q[7], fa2 = q[8], lean = q[0];
  if (running) {
    const c = Math.sin(S.phase), k = Math.min(1, Math.abs(P.vx) / 4);
    th1 = lerp(th1, 0.35 + c * 0.75, k); sh1 = lerp(sh1, th1 - 0.35 - Math.max(0, -c) * 1.1, k);
    th2 = lerp(th2, 0.35 - c * 0.75, k); sh2 = lerp(sh2, th2 - 0.35 - Math.max(0, c) * 1.1, k);
    if (P.anim === 'run' || P.anim === 'idle') { ua1 = lerp(ua1, 0.4 - c * 0.9, k); fa1 = lerp(fa1, ua1 + 1.2, k); ua2 = lerp(ua2, 0.4 + c * 0.9, k); fa2 = lerp(fa2, ua2 + 1.2, k); lean = lerp(lean, 0.3, k); }
  }
  proj(x, y, z); const bx = PX, by = PY, s = PS;
  if (P.anim === 'dive') { drawDiver(bx, by, s, f, P, L); return; }
  // hip height from the longer leg, so the feet stay on the sand
  const legH = (t, sh) => Math.cos(t) * BODY.thigh + Math.cos(sh) * BODY.shin;
  const hip = Math.max(legH(th1, sh1), legH(th2, sh2)) + q[9] * (M.phase === 'point' ? Math.abs(Math.sin(M.pt * 9)) : 0);
  const kx1 = Math.sin(th1) * BODY.thigh, ky1 = hip - Math.cos(th1) * BODY.thigh, fx1 = kx1 + Math.sin(sh1) * BODY.shin, fy1 = ky1 - Math.cos(sh1) * BODY.shin;
  const kx2 = Math.sin(th2) * BODY.thigh, ky2 = hip - Math.cos(th2) * BODY.thigh, fx2 = kx2 + Math.sin(sh2) * BODY.shin, fy2 = ky2 - Math.cos(sh2) * BODY.shin;
  const nx = Math.sin(lean) * BODY.torso, ny = hip + Math.cos(lean) * BODY.torso;     // the neck
  const shx = nx - Math.sin(lean) * 0.06, shy = ny - Math.cos(lean) * 0.06;            // the shoulders
  const arm = (ua, fa) => { const ex = shx + Math.sin(ua) * BODY.ua, ey = shy - Math.cos(ua) * BODY.ua; return [ex, ey, ex + Math.sin(fa) * BODY.fa, ey - Math.cos(fa) * BODY.fa]; };
  const A1 = arm(ua1, fa1), A2 = arm(ua2, fa2);
  const hx = nx + Math.sin(lean) * 0.17, hy = ny + Math.cos(lean) * 0.17;             // the head
  const X = v => bx + f * v * s, Y = v => by - v * s;
  const lw = Math.max(3, s * 0.13), ol = Math.max(1.4, s * 0.035), col = TEAM_COL[P.team][P.i];
  const dark = shade(L.skin, -0.28), light = shade(L.skin, 0.22);
  // the far limbs first, a step darker
  limb([0, hip, kx2, ky2, fx2, fy2], X, Y, lw, dark, dark, ol);
  foot(X(fx2), Y(fy2), f, s, '#3b2a22');
  limb([shx, shy, A2[0], A2[1], A2[2], A2[3]], X, Y, lw * 0.85, dark, dark, ol);
  // shorts, then the shirt: a tapered torso, shadowed on the side away from the sun, lit on the near edge
  ctx.lineJoin = 'round';
  const tw = 0.2, hw = 0.17, ux = Math.cos(lean), uy = -Math.sin(lean);  // the torso's sideways unit, local
  const tp = [nx - ux * tw, ny - uy * tw, nx + ux * tw, ny + uy * tw, ux * hw, hip + uy * hw, -ux * hw, hip - uy * hw];
  ctx.fillStyle = '#1f2a44'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = ol;
  ctx.beginPath(); ctx.moveTo(X(-ux * hw), Y(hip - uy * hw)); ctx.lineTo(X(ux * hw), Y(hip + uy * hw)); ctx.lineTo(X(ux * hw * 1.05 + 0.08), Y(hip - 0.24)); ctx.lineTo(X(-ux * hw * 1.05 - 0.04), Y(hip - 0.24)); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(X(tp[0]), Y(tp[1])); ctx.lineTo(X(tp[2]), Y(tp[3])); ctx.lineTo(X(tp[4]), Y(tp[5])); ctx.lineTo(X(tp[6]), Y(tp[7])); ctx.closePath();
  ctx.fillStyle = shade(col, -0.22); ctx.fill(); ctx.stroke();
  // the lit part: the same shape pulled towards the sun side (screen right)
  ctx.save(); ctx.clip();
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(X(tp[0]) + s * 0.1, Y(tp[1])); ctx.lineTo(X(tp[2]) + s * 0.3, Y(tp[3])); ctx.lineTo(X(tp[4]) + s * 0.3, Y(tp[5])); ctx.lineTo(X(tp[6]) + s * 0.1, Y(tp[7])); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fillRect(Math.max(X(tp[0]), X(tp[2])) - s * 0.06, Y(Math.max(tp[1], tp[3])), s * 0.06, s * 0.6);
  // the shirt number
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = `900 ${Math.max(7, s * 0.2)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(L.num, X((nx + 0) / 2 + Math.sin(lean) * 0.0), Y((ny + hip) / 2));
  ctx.restore();
  // the near leg and arm
  limb([0, hip, kx1, ky1, fx1, fy1], X, Y, lw, L.skin, light, ol);
  foot(X(fx1), Y(fy1), f, s, '#4a3428');
  // head and hair
  head(X(hx), Y(hy), s, f, L, P.team, ol);
  limb([shx, shy, A1[0], A1[1], A1[2], A1[3]], X, Y, lw * 0.85, L.skin, light, ol);
}
// a two-part limb with an outline, a fill and a highlight on the sun side
function limb(p, X, Y, w, fill, hi, ol) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[1])); ctx.lineTo(X(p[2]), Y(p[3])); ctx.lineTo(X(p[4]), Y(p[5]));
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = w + ol * 2; ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke();
  if (hi !== fill) { ctx.beginPath(); ctx.moveTo(X(p[0]) + w * 0.2, Y(p[1]) - w * 0.1); ctx.lineTo(X(p[2]) + w * 0.2, Y(p[3]) - w * 0.1); ctx.lineTo(X(p[4]) + w * 0.2, Y(p[5]) - w * 0.1); ctx.strokeStyle = hi; ctx.lineWidth = w * 0.3; ctx.stroke(); }
}
function foot(x, y, f, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x + f * s * 0.06, y, s * 0.11, s * 0.045, 0, 0, TAU); ctx.fill(); }
function head(x, y, s, f, L, team, ol) {
  const r = s * 0.15;
  // hair behind the head
  ctx.fillStyle = L.hair; ctx.strokeStyle = OUTLINE; ctx.lineWidth = ol;
  if (L.style === 'pony') { ctx.beginPath(); ctx.ellipse(x - f * r * 1.15, y + r * 0.2, r * 0.45, r * 0.7, f * 0.5, 0, TAU); ctx.fill(); ctx.stroke(); }
  if (L.style === 'bun') { ctx.beginPath(); ctx.arc(x - f * r * 0.6, y - r * 0.95, r * 0.45, 0, TAU); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
  // shade on the side away from the sun
  ctx.fillStyle = 'rgba(80,30,40,0.18)'; ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
  // the hair on top
  ctx.fillStyle = L.hair;
  if (L.style === 'curls') { for (let i = 0; i < 6; i++) { const a = Math.PI * (1.05 + i * 0.18); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.4, 0, TAU); ctx.fill(); } }
  else { ctx.beginPath(); ctx.arc(x, y - r * 0.1, r * 1.03, Math.PI * (f > 0 ? 1.0 : 1.15), Math.PI * (f > 0 ? 1.85 : 2.0)); ctx.closePath(); ctx.fill(); }
  if (L.style === 'cap') {
    ctx.fillStyle = TEAM_COL[team][0]; ctx.beginPath(); ctx.arc(x, y - r * 0.15, r * 1.05, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + f * r * 0.95, y - r * 0.35, r * 0.6, r * 0.14, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // the face: an eye, or sunglasses
  if (L.glasses) { ctx.fillStyle = '#16161e'; rr(x + f * r * 0.15 - (f < 0 ? r * 0.75 : 0), y - r * 0.28, r * 0.75, r * 0.3, r * 0.1); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + f * r * 0.45, y - r * 0.24, r * 0.12, r * 0.08); }
  else { ctx.fillStyle = '#1b1414'; ctx.beginPath(); ctx.arc(x + f * r * 0.5, y - r * 0.1, Math.max(1.2, r * 0.12), 0, TAU); ctx.fill(); }
}
function drawDiver(bx, by, s, f, P, L) {
  const ol = Math.max(1.4, s * 0.035), lw = Math.max(3, s * 0.13), y = 0.22, col = TEAM_COL[P.team][P.i];
  const X = v => bx + f * v * s, Y = v => by - v * s;
  limb([-0.3, y, -0.75, y + 0.08, -1.2, y + 0.02], X, Y, lw, shade(L.skin, -0.28), shade(L.skin, -0.28), ol);
  ctx.fillStyle = col; ctx.strokeStyle = OUTLINE; ctx.lineWidth = ol;
  ctx.beginPath(); ctx.moveTo(X(-0.35), Y(y + 0.16)); ctx.lineTo(X(0.3), Y(y + 0.2)); ctx.lineTo(X(0.3), Y(y - 0.12)); ctx.lineTo(X(-0.35), Y(y - 0.1)); ctx.closePath(); ctx.fill(); ctx.stroke();
  limb([0.25, y + 0.1, 0.65, y + 0.12, 1.05, y + 0.18], X, Y, lw * 0.85, L.skin, shade(L.skin, 0.22), ol);
  head(X(0.5), Y(y + 0.18), s, f, L, P.team, ol);
}
// a colour lighter (k > 0) or darker (k < 0), darker shades shifted towards violet. Results are cached by key
const SHADES = new Map();
function shade(hex, k) {
  const key = hex + k; let v = SHADES.get(key); if (v) return v;
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = k > 0 ? [255, 244, 220] : [60, 30, 90], t = Math.abs(k);
  v = `rgb(${Math.round(lerp(r, m[0], t))},${Math.round(lerp(g, m[1], t))},${Math.round(lerp(b, m[2], t))})`; SHADES.set(key, v); return v;
}

// ---------- the net: a mesh across the court, in front of the left half and behind the right
function drawNet() {
  const z0 = -DEPTH - 0.6, z1 = DEPTH + 0.6, top = NET_H, bot = NET_H - 1;
  ctx.fillStyle = 'rgba(30,30,40,0.16)'; ctx.beginPath(); proj(0, top, z0); ctx.moveTo(PX, PY); proj(0, top, z1); ctx.lineTo(PX, PY); proj(0, bot, z1); ctx.lineTo(PX, PY); proj(0, bot, z0); ctx.lineTo(PX, PY); ctx.fill();
  ctx.strokeStyle = 'rgba(25,25,35,0.42)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let z = z0; z <= z1; z += 0.25) { proj(0, top, z); ctx.moveTo(PX, PY); proj(0, bot, z); ctx.lineTo(PX, PY); }
  for (let y = bot; y <= top; y += 0.2) { proj(0, y, z0); ctx.moveTo(PX, PY); proj(0, y, z1); ctx.lineTo(PX, PY); }
  ctx.stroke();
  // the white tape top and bottom, and the antennae over the sidelines
  ctx.lineCap = 'butt'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, Cam.k * 0.08);
  ctx.beginPath(); proj(0, top, z0); ctx.moveTo(PX, PY); proj(0, top, z1); ctx.lineTo(PX, PY); ctx.stroke();
  ctx.lineWidth = Math.max(1.5, Cam.k * 0.04); ctx.beginPath(); proj(0, bot, z0); ctx.moveTo(PX, PY); proj(0, bot, z1); ctx.lineTo(PX, PY); ctx.stroke();
  for (const z of [-DEPTH, DEPTH]) for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = i % 2 ? '#ffffff' : '#e63946'; ctx.lineWidth = Math.max(2, Cam.k * 0.045);
    ctx.beginPath(); proj(0, top + i * 0.1, z); ctx.moveTo(PX, PY); proj(0, top + (i + 1) * 0.1, z); ctx.lineTo(PX, PY); ctx.stroke();
  }
}
function drawNearPost() {
  const z = DEPTH + 0.6; proj(0, 0, -z); const bx = PX, by = PY, s = PS; proj(0, NET_H + 0.15, -z);
  ctx.fillStyle = '#8f9aa8'; ctx.fillRect(bx - s * 0.07, PY, s * 0.14, by - PY); ctx.fillStyle = '#d3dbe4'; ctx.fillRect(bx - s * 0.02, PY, s * 0.05, by - PY);
  ctx.fillStyle = '#1d4fa8'; ctx.fillRect(bx - s * 0.13, by - s * 1.5, s * 0.26, s * 1.4); ctx.fillStyle = '#ffd23f'; ctx.fillRect(bx - s * 0.13, by - s * 1.0, s * 0.26, s * 0.2);
}

// ---------- the scene
const TRAIL = Array.from({ length: 6 }, () => ({ x: 0, y: 0 })); let trailN = 0;
function drawView(M, a, dt) {
  if (!Bg.c) makeBg();
  Cam.sx = Cam.sy = 0;
  if (Cam.shake > 0 && dt > 0) { const k = Cam.shake * 24; Cam.sx = (Math.random() - 0.5) * k; Cam.sy = (Math.random() - 0.5) * k; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(Bg.c, Cam.sx * DPR, Cam.sy * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!M) return;
  stepPoses(M, dt || 1);
  const b = M.ball, bx = lerp(b.ox, b.x, a), by = lerp(b.oy, b.y, a);
  // shadows, cast towards the viewer and away from the sun
  ctx.fillStyle = 'rgba(96,52,70,0.28)';
  for (const P of M.p) {
    const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a), z = Z_OF[P.i] * (P.team ? -1 : 1);
    proj(x - 0.25 - y * 0.25, 0, z - 0.15); const w = PS * (P.anim === 'dive' ? 0.9 : 0.5) * (1 - Math.min(0.5, y * 0.35));
    ctx.beginPath(); ctx.ellipse(PX, PY, w, PS * 0.14, -0.15, 0, TAU); ctx.fill();
  }
  proj(bx - by * 0.25, 0, -by * 0.08); ctx.beginPath(); ctx.ellipse(PX, PY, PS * Math.max(0.06, 0.17 - by * 0.012), PS * 0.06, 0, 0, TAU); ctx.fill();
  // where the ball comes down: a ring in the colour of the court it lands in, dashed when out
  if (SETTINGS.marker && b.live && M.phase === 'rally') {
    const t = tDown(b, BALL_R), lx = b.x + b.vx * t;
    if (t < Infinity && t > 0.05) {
      const inC = Math.abs(lx) <= COURT; proj(lx, 0, 0);
      ctx.strokeStyle = inC ? (lx < 0 ? TEAM_COL[0][0] : TEAM_COL[1][0]) : 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; if (!inC) ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.ellipse(PX, PY, PS * 0.34, PS * 0.12, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // back to front: the right team stands in front of the net, the left behind it (the net crosses the view at a slant)
  drawPeople(M, 0, a); if (bx < 0) drawBall(bx, by, b, M, dt);
  drawNet(); drawNearPost();
  drawPeople(M, 1, a); if (bx >= 0) drawBall(bx, by, b, M, dt);
  // sand and impact rings
  for (const q of Fx.p) if (q.t < q.life) { proj(q.x, q.y, q.z); ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.c; ctx.fillRect(PX - q.r, PY - q.r, q.r * 2, q.r * 2); }
  ctx.globalAlpha = 1;
  for (const q of Fx.ring) if (q.t < 1) { proj(q.x, q.y, 0); ctx.globalAlpha = 1 - q.t; ctx.strokeStyle = '#fff8e0'; ctx.lineWidth = 3 * (1 - q.t) + 1; ctx.beginPath(); ctx.arc(PX, PY, PS * (0.2 + q.t * (q.big ? 0.9 : 0.5)), 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
function drawPeople(M, team, a) {
  // the player further back first
  const p0 = M.p[team * 2], p1 = M.p[team * 2 + 1], z0 = Z_OF[0] * (team ? -1 : 1), z1 = Z_OF[1] * (team ? -1 : 1);
  if (z0 > z1) { drawPerson(M, p0, a); drawPerson(M, p1, a); } else { drawPerson(M, p1, a); drawPerson(M, p0, a); }
}
function drawBall(x, y, b, M, dt) {
  // a streak behind a hard ball
  if (dt > 0) { const t = TRAIL[trailN = (trailN + 1) % TRAIL.length]; t.x = x; t.y = y; }
  if (b.hard && b.live) for (let i = 1; i < TRAIL.length; i++) { const t = TRAIL[(trailN - i + TRAIL.length) % TRAIL.length]; proj(t.x, t.y, 0); ctx.globalAlpha = 0.28 * (1 - i / TRAIL.length); ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(PX, PY, Bg.br * (1 - i * 0.1), 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  proj(x, y, 0);
  const r = Bg.br, rot = M.t * (b.spin || 2) * (b.vx < 0 ? -1 : 1);
  ctx.save(); ctx.translate(PX, PY); ctx.rotate(rot); ctx.drawImage(Bg.ball, -r - 2, -r - 2, r * 2 + 4, r * 2 + 4); ctx.restore();
  // the sun's highlight stays put while the panels turn
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(PX + r * 0.35, PY - r * 0.4, r * 0.3, r * 0.2, -0.6, 0, TAU); ctx.fill();
}

// ---------- HUD (CSS pixels): a broadcast scoreboard, markers over the people's players, the serve meter and banners
function txt(s, x, y, size, col, align = 'left', italic = true, w = 800) {
  ctx.font = `${italic ? 'italic ' : ''}${w} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(12,6,28,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function banner(text, sub, age, col, alpha = 1) {
  const sc = 1 + Math.max(0, 0.22 - age) * 1.8;
  ctx.save(); ctx.globalAlpha = clamp(age * 6, 0, 1) * alpha; ctx.translate(W / 2, H * 0.34); ctx.scale(sc, sc); ctx.rotate(-0.04);
  const fs = Math.min(96, W / Math.max(5, text.length) * 1.3);
  ctx.font = `italic 900 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,10,40,0.55)'; ctx.fillText(text, fs * 0.06, fs * 0.08);
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#1a0e24'; ctx.strokeText(text, 0, 0); ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillText(text, 0, -fs * 0.04);
  ctx.fillStyle = col; ctx.globalAlpha *= 0.85; ctx.fillText(text, 0, fs * 0.01);
  ctx.globalAlpha = clamp(age * 6, 0, 1) * alpha;
  if (sub) txt(sub, 0, fs * 0.72, Math.max(15, fs * 0.28), '#fff', 'center', false, 700);
  ctx.restore();
}
function prompt(text, y) {
  let fs = W < 600 ? 13 : 15; ctx.font = `700 ${fs}px ${FONT}`;
  const tw = ctx.measureText(text).width; if (tw > W - 48) { fs = Math.max(9, fs * (W - 48) / tw); ctx.font = `700 ${fs}px ${FONT}`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(16,10,34,0.82)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
const NUM = Array.from({ length: 100 }, (_, i) => String(i));
function hud(G) {
  const M = G.m, u = clamp(Math.min(W, H) / 22, 12, 22);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // markers over the people's players
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue;
    proj(lerp(P.ox, P.x, G.st.alpha), lerp(P.oy, P.y, G.st.alpha) + 2.35, Z_OF[P.i] * (P.team ? -1 : 1));
    const col = c.n === 1 ? '#ffd23f' : '#7cf25a', y = PY - Math.abs(Math.sin(M.t * 5)) * u * 0.2;
    ctx.fillStyle = col; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PX - u * 0.42, y - u * 0.55); ctx.lineTo(PX + u * 0.42, y - u * 0.55); ctx.lineTo(PX, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (M.ctl.length > 1) txt(c.n === 1 ? 'P1' : 'P2', PX, y - u * 1.05, u * 0.75, col, 'center');
  }
  // the serve power bar while a person holds the button
  const sv = M.sv;
  if (M.phase === 'serve' && sv.human && sv.charge >= 0) {
    proj(sv.x, 2.7, Z_OF[sv.i] * (sv.team ? -1 : 1));
    const x = PX + (sv.team ? -u * 1.6 : u * 0.8), y = PY, h = u * 4;
    ctx.fillStyle = 'rgba(16,10,34,0.8)'; rr(x - 3, y - h - 3, u * 0.8 + 6, h + 6, 7); ctx.fill();
    ctx.fillStyle = sv.charge > 0.8 ? '#ff5a5a' : sv.charge > 0.5 ? '#ffd23f' : '#7cf25a'; rr(x, y - h * sv.charge, u * 0.8, h * sv.charge, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y - h * 0.8, u * 0.8, 2);
  }
  // the scoreboard: team plates with player names, the score in a lit block, the server's ball, sets as pips
  // on a narrow screen the board drops below the pause button
  const narrow = W < 560, cx = W / 2, top = narrow ? 66 : Math.max(10, H * 0.02), sw = u * 2.4, pw = Math.min(W / 2 - sw - 12, u * 10), ph = u * 2.4;
  ctx.fillStyle = 'rgba(10,8,30,0.35)'; rr(cx - pw - sw - 4, top + 4, (pw + sw) * 2 + 8, ph, 12); ctx.fill();
  for (let t = 0; t < 2; t++) {
    const d = t ? 1 : -1, x = t ? cx + sw : cx - sw - pw;
    ctx.fillStyle = '#16183a'; rr(x, top, pw, ph, t ? 0 : 10); ctx.fill();
    ctx.fillStyle = TEAM_COL[t][0]; ctx.fillRect(t ? x + pw - u * 0.35 : x, top, u * 0.35, ph);
    const nx = t ? x + pw - u * 0.75 : x + u * 0.75, al = t ? 'right' : 'left';
    txt(G.names[t], nx, top + ph * 0.34, u * 0.72, '#fff', al, false, 800);
    ctx.font = `600 ${u * 0.52}px ${FONT}`; ctx.fillStyle = 'rgba(220,220,255,0.7)'; ctx.textAlign = al;
    ctx.fillText(LOOK[t * 2].name + ' · ' + LOOK[t * 2 + 1].name, nx, top + ph * 0.72);
    // the score block
    const sx0 = t ? cx : cx - sw;
    ctx.fillStyle = t ? '#22265a' : '#272b63'; ctx.fillRect(sx0, top, sw, ph);
    txt(NUM[Math.min(99, M.score[t])], sx0 + sw / 2, top + ph / 2, u * 1.4, '#fff', 'center', true, 900);
    if (M.serveTeam === t && M.phase !== 'over') { const bx = t ? x + pw - u * 2.6 : x + pw - u * 0.6; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(t ? x + u * 0.6 : x + pw - u * 0.6, top + ph * 0.5, u * 0.2, 0, TAU); ctx.fill(); }
    if (M.len.sets > 1) for (let s = 0; s < M.len.sets; s++) { ctx.fillStyle = s < M.sets[t] ? '#ffd23f' : 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(sx0 + sw / 2 + (s - (M.len.sets - 1) / 2) * u * 0.55, top + ph + u * 0.45, u * 0.17, 0, TAU); ctx.fill(); }
  }
  // the touches used by the team with the ball, as three dots under its plate
  if (M.phase === 'rally' && M.lastTeam >= 0 && M.lastKind !== 'serve' && M.touches > 0) {
    const t = M.lastTeam, y = top + ph + u * 0.55;
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < M.touches ? TEAM_COL[t][0] : 'rgba(16,10,34,0.45)'; ctx.beginPath(); ctx.arc(cx + (t ? 1 : -1) * (sw + u * 0.6 + i * u * 0.6), y, u * 0.2, 0, TAU); ctx.fill(); }
  }
  if (M.phase === 'serve') {
    const t0 = M.pointFor(0), t1 = M.pointFor(1), w = t0 ? 0 : t1 ? 1 : -1;
    if (w >= 0) txt((w ? t1 : t0).toUpperCase() + ' · ' + G.names[w], cx, top + ph + u * 1.2, u * 0.7, '#ffd23f', 'center');
  }
  if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  if (G.help && G.helpT > 0) prompt(G.help, top + ph + u * 2.6);
  const S = Input.stick;
  if (S.on) {
    const rad = stickR();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, rad, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(S.ox + clamp(S.x, -1, 1) * rad, S.oy, rad * 0.42, 0, TAU); ctx.fill();
  }
}
const stickR = () => clamp(Math.min(W, H) * 0.12, 40, 80);
