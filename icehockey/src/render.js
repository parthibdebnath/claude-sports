// render.js: the rink from a camera high on one side. The ice, the far boards and the crowd are one baked picture that scrolls with the
// puck, the near boards a see-through strip over the skaters. Skaters are shared/figure.js people with sticks that reach the real puck
const TY = 0.62, TZ = 0.86, EDGE = 5;   // how much depth and height show on screen, metres of stands past the ends
const Cam = { x: 0, k: 40, y0: 0, sh: 0, sx: 0, sy: 0 };
const Pic = { bg: null, fg: null, net: [null, null, null, null], lamp: null, cuts: 0, clean: null };
const Fx = Object.assign(Art.puffs(90), { grav: 5 });
const PT = [0, 0, 0, 1];
// world (y down the screen) to screen
function proj(x, y, z) { PT[0] = W / 2 + (x - Cam.x) * Cam.k + Cam.sx; PT[1] = Cam.y0 + y * Cam.k * TY - z * Cam.k * TZ + Cam.sy; return PT; }
// the figure kit's camera: its y runs up the screen
const fpt = (x, y, z, o) => { o[0] = W / 2 + (x - Cam.x) * Cam.k + Cam.sx; o[1] = Cam.y0 - y * Cam.k * TY - z * Cam.k * TZ + Cam.sy; o[2] = y; o[3] = Cam.k; };
const wpt = (x, y, z, o) => fpt(x, -y, z, o);
View.onResize = () => { Pic.bg = null; };
// the boards' outline as points with outward normals, from the left side over the far boards to the right (far) or along the near ones
function outline(near) { const p = [], s = near ? 1 : -1; p.push([-HX, 0, -1, 0]); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; p.push([-(HX - CR) - Math.cos(a) * CR, s * (HY - CR + Math.sin(a) * CR), -Math.cos(a), s * Math.sin(a)]); } for (let x = -HX + CR + 2.5; x < HX - CR; x += 2.5) p.push([x, s * HY, 0, s]); for (let i = 10; i >= 0; i--) { const a = i / 10 * Math.PI / 2; p.push([HX - CR + Math.cos(a) * CR, s * (HY - CR + Math.sin(a) * CR), Math.cos(a), s * Math.sin(a)]); } p.push([HX, 0, 1, 0]); return p; }
function buildScene() {
  const k = Cam.k = clamp(Math.min(H / 16, W / 11), 15, 84); Cam.y0 = H * 0.5 + k * 1.05; if (W < 560 && H > W) Cam.y0 = Math.min(Cam.y0, H * 0.46);
  const w = (HX + EDGE) * 2 * k, d = Math.min(DPR, Math.sqrt(5e6 / (w * H))), X = x => (x + HX + EDGE) * k, Y = (y, z = 0) => Cam.y0 + y * k * TY - z * k * TZ, r = Art.rng(5);
  const path = g => { g.beginPath(); for (const near of [0, 1]) { const o = outline(near); if (near) o.reverse(); for (const p of o) g.lineTo(X(p[0]), Y(p[1])); } g.closePath(); }, arc = (g, x, y, R, a = 0, b = TAU) => { g.beginPath(); g.ellipse(X(x), Y(y), R * k, R * k * TY, 0, a, b); };
  Pic.d = d; Pic.bg = baked(w, H, d, g => {
    g.fillStyle = Art.grad(g, 0, 0, 0, H, '#171035', '#2a1b52', '#1a1238'); g.fillRect(0, 0, w, H);
    // the stands: rows climbing away behind the far boards, and the backs of the near seats in the dark
    const top = Y(-HY, 1.6), rows = Math.ceil(top / (k * 0.78)) + 1, s = k * 0.95;
    for (let j = rows; j >= 0; j--) { const y = top - j * k * 0.78 + k * 0.5, dim = Math.min(0.72, 0.12 + j * 0.13); g.fillStyle = Art.shade('#4a3d78', -dim); g.fillRect(0, y - k * 0.12, w, k); for (let x = r() * s * 0.4; x < w; x += s * (0.5 + r() * 0.14)) if (r() > 0.07) Art.fan(g, x, y, s, r, dim); }
    for (const x of [-15, 0, 15]) { Art.glow(g, X(x), top - k * 3.4, k * 5, '#fff0b8', 0.35); }
    const by = Y(HY) + k * 0.9; if (by < H) { g.fillStyle = '#150e30'; g.fillRect(0, by, w, H - by); for (let j = 0, y = by + k * 0.95; y < H + k; j++, y += k * 0.72) for (let x = r() * s * 0.4; x < w; x += s * (0.52 + r() * 0.14)) if (r() > 0.12) Art.fan(g, x, y, s * 1.05, r, 0.62); }
    // the ends: seats all the way down past the corners
    for (let y = Y(-HY) + k * 0.4; y < Y(HY) + k; y += k * 0.8) for (const q of [-1, 1]) for (let e = 0.3 + r() * 0.3; e < EDGE + CR; e += 0.98 + r() * 0.12) { const wy = (y - Cam.y0) / (k * TY), x = q * (HX + EDGE + 0.4 - e); if (boards(x, wy).d > 1.5 && r() > 0.07) Art.fan(g, X(x), y, s, r, 0.3 + (y / H) * 0.3); }
    // the ice
    g.save(); path(g); g.clip(); g.fillStyle = Art.grad(g, X(-HX), Y(HY), X(HX), Y(-HY), '#a9c1e4', '#d3e2f4', '#f3f9ff'); g.fillRect(0, 0, w, H);
    const n = Art.noise(3), m = Art.noise(9); Art.grain(g, X(-HX), Y(-HY), HX * 2 * k, HY * 2 * k * TY, 2.2, (x, y) => (n(x / 90, y / 30) - 0.5) * 0.32 + (m(x / 5, y / 3) - 0.5) * 0.14, '#ffffff', '#4a5aa8', 0.42);
    const L = (x, lw, c) => { g.fillStyle = c; g.fillRect(X(x) - lw * k / 2, 0, lw * k, H); };
    for (const q of [-1, 1]) { g.fillStyle = 'rgba(80,160,235,.4)'; arc(g, q * GX, 0, 2.1, q > 0 ? Math.PI / 2 : -Math.PI / 2, q > 0 ? Math.PI * 1.5 : Math.PI / 2); g.fill(); g.strokeStyle = '#d8404e'; g.lineWidth = k * 0.07; g.stroke(); L(q * GX, 0.09, 'rgba(216,64,78,.9)'); L(q * 6.8, 0.34, 'rgba(47,111,208,.82)'); }
    L(0, 0.34, 'rgba(216,64,78,.85)'); g.fillStyle = 'rgba(255,255,255,.5)'; for (let y = -HY; y < HY; y += 1.4) g.fillRect(X(0) - k * 0.07, Y(y), k * 0.14, k * TY * 0.7);
    arc(g, 0, 0, 3.4); g.strokeStyle = 'rgba(47,111,208,.85)'; g.lineWidth = k * 0.1; g.stroke(); arc(g, 0, 0, 2.7); g.fillStyle = 'rgba(43,47,114,.12)'; g.fill();
    for (const q of [-1, 1]) for (const v of [-5.6, 5.6]) { arc(g, q * 13.6, v, 3); g.strokeStyle = 'rgba(216,64,78,.75)'; g.lineWidth = k * 0.08; g.stroke(); arc(g, q * 13.6, v, 0.32); g.fillStyle = '#d8404e'; g.fill(); arc(g, q * 5.2, v, 0.26); g.fill(); } arc(g, 0, 0, 0.26); g.fillStyle = '#2f6fd0'; g.fill();
    g.save(); g.translate(X(0), Y(3.2)); g.scale(1, TY); g.globalAlpha = 0.5; g.font = `italic 900 ${k * 1.5}px ${Art.FONT}`; g.textAlign = 'center'; g.fillStyle = '#2b2f72'; g.fillText('CLAUDE SPORTS', 0, k * 5.6); g.restore();
    for (let i = 0; i < 420; i++) { const x = X((r() - 0.5) * HX * 2), y = Y((r() - 0.5) * HY * 2), l = k * (0.5 + r() * 1.8), a = r() * TAU; g.strokeStyle = r() < 0.6 ? 'rgba(255,255,255,.6)' : 'rgba(70,90,160,.2)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + l * 0.15, y + Math.sin(a) * l * 0.3, x + Math.cos(a) * l, y + Math.sin(a) * l * TY); g.stroke(); }
    // the lamps in the ice, and the boards' shade along the sunward edge
    for (const x of [-12, 0, 12]) { g.save(); g.translate(X(x + 3), Y(-4)); g.scale(1, 0.4); Art.glow(g, 0, 0, k * 6, '#ffffff', 0.5); g.restore(); }
    g.lineWidth = k * 0.9; g.strokeStyle = 'rgba(44,20,90,.16)'; path(g); g.stroke(); g.restore();
    // the far boards: white panels with a yellow kick strip, a blue rail, printed names and glass
    const o = outline(0), q = (a, b, z0, z1, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(a[0]), Y(a[1], z0)); g.lineTo(X(b[0]), Y(b[1], z0)); g.lineTo(X(b[0]), Y(b[1], z1)); g.lineTo(X(a[0]), Y(a[1], z1)); g.fill(); };
    for (let i = 1; i < o.length; i++) { const a = o[i - 1], b = o[i], c = (a[2] + b[2]) / 2; q(a, b, 0, 1.1, Art.shade('#f1eef8', -0.1 + c * -0.18)); q(a, b, 0, 0.18, '#ffd23f'); q(a, b, 1.02, 1.14, '#2b2f72'); q(a, b, 1.14, 2.05, 'rgba(190,225,255,.17)'); g.strokeStyle = 'rgba(235,245,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(b[0]), Y(b[1], 1.14)); g.lineTo(X(b[0]), Y(b[1], 2.05)); g.stroke(); }
    g.font = `italic 900 ${k * 0.62}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; ['RESORT ICE', 'PUCK CLUB', 'BEACH OPEN', 'STARDUST LANES', 'PINE DISC CO', 'NIGHT LEAGUE'].forEach((t, i) => { g.fillStyle = ['#e23a48', '#2f6fd0', '#2b2f72'][i % 3]; g.fillText(t, X(-14 + i * 5.6), Y(-HY, 0.6)); });
  });
  // the near boards from outside, see-through so that the puck shows behind them
  Pic.fgY = Math.round((Y(HY - CR) - k) * d) / d; Pic.fg = baked(w, Y(HY) + 4 - Pic.fgY, d, g => { g.translate(0, -Pic.fgY); const o = outline(1); g.beginPath(); for (const p of o) g.lineTo(X(p[0]), Y(p[1], 1.1)); for (const p of o.slice().reverse()) g.lineTo(X(p[0]), Y(p[1])); g.closePath(); g.fillStyle = 'rgba(38,32,92,.42)'; g.fill(); for (const [z, c, l] of [[0, '#120c2c', 3], [1.1, '#f1eef8', k * 0.13], [1.02, '#2b2f72', k * 0.07]]) { g.beginPath(); for (const p of o) g.lineTo(X(p[0]), Y(p[1], z)); g.strokeStyle = c; g.lineWidth = l; g.stroke(); } });
  // the nets: a back part behind whoever stands in front, and the near side and crossbar over them
  const NW = k * 2.4, NH = k * (GW * 2 * TY + GH * TZ + 0.5);
  for (let i = 0; i < 4; i++) { const s = i & 1 ? 1 : -1; Pic.net[i] = baked(NW, NH, DPR, g => {
    const x = u => NW / 2 + (u - GD / 2) * s * k, y = (v, z) => k * (GH * TZ + 0.25 + GW * TY) + v * k * TY - z * k * TZ, B = GD, T2 = GD * 0.55, P = (...a) => { g.beginPath(); for (let j = 0; j < a.length; j += 3) g.lineTo(x(a[j]), y(a[j + 1], a[j + 2])); }, mesh = (a, b, c, e, n, m2) => { g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = 1; g.beginPath(); const mix = (p, q, t) => [0, 1, 2].map(j => p[j] + (q[j] - p[j]) * t); for (let j = 0; j <= n; j++) { const p = mix(a, b, j / n), q = mix(e, c, j / n); g.moveTo(x(p[0]), y(p[1], p[2])); g.lineTo(x(q[0]), y(q[1], q[2])); } for (let j = 0; j <= m2; j++) { const p = mix(a, e, j / m2), q = mix(b, c, j / m2); g.moveTo(x(p[0]), y(p[1], p[2])); g.lineTo(x(q[0]), y(q[1], q[2])); } g.stroke(); }, pipe = (...a) => { g.lineCap = g.lineJoin = 'round'; P(...a); g.strokeStyle = Art.OUT; g.lineWidth = k * 0.17; g.stroke(); g.strokeStyle = '#e23a48'; g.lineWidth = k * 0.11; g.stroke(); g.strokeStyle = 'rgba(255,220,200,.6)'; g.lineWidth = k * 0.03; g.stroke(); };
    if (i < 2) { P(0, -GW, 0, B, -GW, 0, B, GW, 0, 0, GW, 0); g.fillStyle = 'rgba(44,20,90,.3)'; g.fill(); mesh([0, -GW, GH], [T2, -GW, GH], [B, -GW, 0], [0, -GW, 0], 5, 6); mesh([T2, -GW, GH], [T2, GW, GH], [B, GW, 0], [B, -GW, 0], 9, 6); pipe(0, -GW, 0, 0, -GW, GH); }
    else { mesh([0, -GW, GH], [0, GW, GH], [T2, GW, GH], [T2, -GW, GH], 9, 3); mesh([0, GW, GH], [T2, GW, GH], [B, GW, 0], [0, GW, 0], 5, 6); g.lineWidth = k * 0.05; g.strokeStyle = '#c9c2dc'; P(B, -GW, 0, B, GW, 0, 0, GW, 0); g.stroke(); pipe(0, -GW, GH, 0, GW, GH, 0, GW, 0); }
  }); }
  Pic.lamp = baked(k * 6, k * 6, 0.5, (g, a) => Art.glow(g, a / 2, a / 2, a / 2, '#ff3a4a', 0.9)); Pic.cuts = 0; Pic.g = Pic.bg.getContext('2d'); Pic.X = X; Pic.Y = Y;
}
// skates cut the ice: short scratches drawn into the picture itself where someone stops or turns hard
function cut(P) { if (Pic.cuts > 5000) return; Pic.cuts++; const g = Pic.g; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; for (const s of [-0.12, 0.12]) { const x = P.x - Math.sin(P.h) * s, y = P.y + Math.cos(P.h) * s; g.beginPath(); g.moveTo(Pic.X(x - P.vx * 0.02), Pic.Y(y - P.vy * 0.02)); g.lineTo(Pic.X(x), Pic.Y(y)); g.stroke(); } }

// ---------- skaters
const FACES = [['short', 0, 1], ['pony', 2, 3], ['curls', 3, 2], ['short', 4, 0], ['bun', 1, 0], ['short', 2, 2], ['long', 0, 4], ['short', 3, 1]], NUMS = ['9', '17', '4', '30', '88', '7', '21', '1'];
const FIG = FACES.map(([style, s, h], i) => { const T = TEAMS[i >> 2], gk = i % 4 === 3, f = Art.person({ skin: Art.SKIN[s], hair: Art.HAIR[h], style }, { shirt: T.col, arm: T.col, shorts: T.dark, sock: T.col, shoe: '#2b2438', trim: T.trim, num: NUMS[i], numCol: '#fff', glove: T.dark, second: T.trim, pat: gk ? '' : 'hoops', sleeve: 0.98, long: true }, 1.42); f.bl = [0, 0, 0]; f.tool = stickTool; f.gk = gk; f.col = T; return f; });
const pose = new Float32Array(20), setPose = (...a) => { for (let i = 0; i < 20; i++) pose[i] = a[i] || 0; };
// the stick: from the butt above the right hand down to the blade, wherever the blade is
function stickTool(g, f, pt) {
  const J = f.J, B = f.bl, o = PT, hx = J[33], hy = J[34], hz = J[35], ex = hx + (hx - B[0]) * 0.28, ey = hy + (hy - B[1]) * 0.28, ez = hz + (hz - B[2]) * 0.28; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pt(ex, ey, ez, o); g.moveTo(o[0], o[1]); pt(B[0], B[1], B[2] + 0.05, o); g.lineTo(o[0], o[1]); const x = o[0], y = o[1], k = o[3];
  g.strokeStyle = Art.OUT; g.lineWidth = k * 0.085; g.stroke(); g.strokeStyle = '#c98a54'; g.lineWidth = k * 0.045; g.stroke(); const c = Math.cos(f.h + 0.25), s = Math.sin(f.h + 0.25); g.beginPath(); g.moveTo(x, y); g.lineTo(x + c * k * 0.3, y - s * k * 0.3 * TY); g.strokeStyle = Art.OUT; g.lineWidth = k * (f.gk ? 0.2 : 0.15); g.stroke(); g.strokeStyle = '#f4f1ff'; g.lineWidth = k * (f.gk ? 0.12 : 0.075); g.stroke();
}
function poseSkater(M, P, f, dt, a) {
  const v = Math.hypot(P.vx, P.vy), p = M.puck, c = Math.cos(P.h), s = Math.sin(P.h), done = M.phase === 'goal' && M.pt > 0.25; f.phase += v * dt * 1.15; f.run = 0; const w = Math.sin(f.phase), k = clamp(v / 5, 0, 1); let rate = 15, tilt = 0, bx = 0.95, bs = 0.28, bz = 0;
  f.x = lerp(P.ox, P.x, a); f.y = -lerp(P.oy, P.y, a); f.h = -P.h; f.z = 0;
  if (P.gk) {
    const sv = P.saveT < 0.55, right = P.saveY * c > 0, q = P.saveY; bx = 0.55; bs = 0;
    if (sv && q) setPose(0.35, right ? 0.35 : -0.35, 0, 0.9, right ? 0.25 : 1.15, right ? -1.2 : 0.2, 0.9, right ? 1.15 : 0.25, right ? 0.2 : -1.2, 0.9, right ? 0.3 : 1.3, 1.4, right ? 0 : 1.1, 0.7, right ? 1.3 : 0.3, 1.1, right ? 1.1 : 0, 0, 0, 0); else if (sv || p.own === P) setPose(0.45, 0, 0, 0.8, 0.75, -1.25, 0.8, 0.75, -1.25, 0.7, 0.4, 1.4, 0.1, 0.6, 0.35, 1.2, 0, 0, 0, 0); else setPose(0.5, 0, 0, 0.75, 0.42, -0.5, 0.75, 0.42, -0.5, 0.65, 0.75, 1.5, 0.5, 0.55, 0.5, 1.1, 0.2, 0, 0, 0); rate = 22;
  } else if (P.down > 0) { setPose(0.2, 0, 0.2, 0.2, 0.3, -0.4, -0.1, 0.35, -0.7, 2.3, 0.6, 2.4, 0.3, 1.9, 0.7, 1.9, 0.5, 0, 0, 0); tilt = P.down > 0.25 ? 1.38 : P.down / 0.25 * 1.38; f.z = 0.12; bx = 1.5; bs = 0.7; }
  else if (done && P.team === M.goalT) { for (let i = 0; i < 20; i++) pose[i] = Art.POSE.cheer[i]; bx = 0.5; bs = 0.5; bz = 2; }
  else if (done) { for (let i = 0; i < 20; i++) pose[i] = Art.POSE.sad[i]; bx = 0.7; }
  else if (P.lunge > 0) setPose(0.75, 0, 0.4, 0.9, 0.1, -0.2, -0.5, 0.15, -0.9, 1.1, 0.4, 1.6, 0.1, 1, 0.4, 1.4, 0.2, 0, 0, 0);
  else {
    const L = 0.44 + k * 0.12; setPose(L, 0, 0.1, 0.5 + w * 0.4 * k, 0.12 + Math.max(0, -w) * 0.55 * k, -0.45 - Math.max(0, -w) * 0.3 * k, 0.5 - w * 0.4 * k, 0.12 + Math.max(0, w) * 0.55 * k, -0.45 - Math.max(0, w) * 0.3 * k, 1, -0.1, 1.5, -0.7, 0.6, 0.35, 0.95, 0.1, 0, 0, 0);
    if (P.stop > 0) { pose[1] = 0.2; pose[4] = pose[7] = 0.4; }
    if (P.charge >= 0) { const q = 0.5 + P.charge * 0.5; pose[2] = -1 * q; pose[13] = -0.5 * q; pose[14] = 1.1 * q; pose[15] = 0.5; pose[16] = 1.3 * q; pose[9] = 0.9; pose[10] = -0.4; bx = 0.95 - 1.9 * q; bs = 0.6; bz = 1.25 * q; rate = 20; }
    else if (P.swing > 0) { const q = clamp(P.swing / 0.32, 0, 1); pose[2] = 0.75; pose[13] = 1.35; pose[14] = 0; pose[15] = 1.7; bx = 1.15; bs = -0.35; bz = 0.7 * (1 - Math.abs(q * 2 - 1)); rate = 26; }
  }
  f.tilt += (tilt - f.tilt) * Math.min(1, dt * 16); f.pose = pose; Art.solve(f, dt, rate);
  let x = P.x + c * bx - s * bs, y = P.y + s * bx + c * bs; if (p.own === P && !P.gk && P.charge < 0) { x = lerp(p.ox, p.x, a) - c * 0.12; y = lerp(p.oy, p.y, a) - s * 0.12; }
  const B = f.bl, e = Math.min(1, dt * (p.own === P ? 60 : 24)) || 1; B[0] += (x - B[0]) * e; B[1] += (-y - B[1]) * e; B[2] += (bz - B[2]) * e;
}
function drawSkater(f) {
  const g = ctx, k = Cam.k * f.s; Art.fig(g, f, fpt); const P = f.P;
  if (f.gk) { g.lineCap = 'round'; for (const n of [1, 4]) { const x0 = P[n * 4], y0 = P[n * 4 + 1], x1 = P[n * 4 + 4], y1 = P[n * 4 + 5]; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = Art.OUT; g.lineWidth = k * 0.33; g.stroke(); g.strokeStyle = '#f1eef8'; g.lineWidth = k * 0.27; g.stroke(); g.strokeStyle = f.col.col; g.lineWidth = k * 0.07; g.stroke(); }
    for (const [n, c, r] of [[8, '#c98a54', 0.15], [11, '#f1eef8', 0.13]]) { g.beginPath(); g.arc(P[n * 4], P[n * 4 + 1], k * r, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = Art.OUT; g.lineWidth = Math.max(1, k * 0.03); g.stroke(); } }
  helmet(g, f, k, f.gk ? '#f1eef8' : f.col.dark, f.col.trim, f.gk);
}
// ---------- the frame
// copies the part of a wide baked layer that is on screen, pixel for pixel when the ratios match (a scaled copy costs several times more)
function layer(c, x, y) {
  const g = ctx, q = DPR / Pic.d; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = q !== 1; let sx = Math.round(-x * Pic.d), dx = 0; if (sx < 0) { dx = Math.round(-sx * q); sx = 0; }
  const sw = Math.min(c.width - sx, Math.ceil((cv.width - dx) / q)); if (sw > 0) g.drawImage(c, sx, 0, sw, c.height, dx, Math.round(y * DPR), Math.round(sw * q), Math.round(c.height * q)); g.imageSmoothingEnabled = true; g.setTransform(DPR, 0, 0, DPR, 0, 0);
}
const ORDER = Array.from({ length: 13 }, (_, i) => i), KEY = new Float32Array(13);   // 0..7 skaters, 8 puck, 9, 10 net backs, 11, 12 net fronts
function drawScene(G, dt) {
  const M = G.m || G.demo, a = G.m ? G.st.alpha : 0, g = ctx, p = M.puck; if (!Pic.bg) buildScene(); const k = Cam.k;
  const vis = W / 2 / k, lim = HX + EDGE - vis, tx = lim > 0 ? clamp(p.x + clamp(p.vx, -14, 14) * 0.22, -lim, lim) : 0; Cam.x += dt ? (tx - Cam.x) * Math.min(1, dt * 4.5) : 0; if (!dt && G.fresh) { Cam.x = tx; G.fresh = false; } Cam.x = lim > 0 ? clamp(Cam.x, -lim, lim) : 0;
  Cam.sh = Math.max(0, Cam.sh - dt); const q = SETTINGS.shake ? Cam.sh * 26 : 0; Cam.sx = (Math.random() - 0.5) * q; Cam.sy = (Math.random() - 0.5) * q; if (!q) { const s = Math.round(Cam.x * k * DPR) / DPR; Cam.x = s / k; }
  g.setTransform(DPR, 0, 0, DPR, 0, 0); const bx = W / 2 - (Cam.x + HX + EDGE) * k + Cam.sx; if (bx > 0 || q) { g.fillStyle = '#171035'; g.fillRect(0, 0, W, H); }
  layer(Pic.bg, bx, Cam.sy);
  if (M.phase === 'goal' && (M.pt * 5 | 0) % 2 === 0) { proj((M.goalT ? -1 : 1) * (GX + 2.4), 0, 1.6); const r = k * 4; g.drawImage(Pic.lamp, PT[0] - r, PT[1] - r, r * 2, r * 2); }
  for (let i = 0; i < 8; i++) { const P = M.sk[i], f = FIG[i]; poseSkater(M, P, f, dt || (G.first ? 1 : 0), a); if (dt && !P.gk && (P.stop > 0 && Math.random() < 0.6 || Math.abs(P.vx) + Math.abs(P.vy) > 7 && Math.random() < 0.06)) { cut(P); if (P.stop > 0) Fx.burst(P.x, P.y, 0.05, 2, 2.6, ['#ffffff', '#dcebff'], 1.8, 0.35); } Art.shadow(g, f, fpt, 0.3, -0.35, 'rgba(48,40,120,.2)'); KEY[i] = P.y; }
  G.first = false;
  // rings under the people's skaters
  for (const c of M.ctl) { const P = c.cur; if (!P) continue; proj(lerp(P.ox, P.x, a), lerp(P.oy, P.y, a), 0); g.strokeStyle = PCOL[c.n - 1]; g.lineWidth = 3; g.beginPath(); g.ellipse(PT[0], PT[1], k * 0.74, k * 0.74 * TY, 0, 0, TAU); g.stroke(); }
  KEY[8] = p.own ? p.own.y + (Math.sin(p.own.h) > -0.2 ? 0.02 : -0.02) : p.y; KEY[9] = KEY[10] = -GW - 0.1; KEY[11] = KEY[12] = GW + 0.02;
  for (let i = 1; i < 13; i++) { const v = ORDER[i]; let j = i - 1; for (; j >= 0 && KEY[ORDER[j]] > KEY[v]; j--) ORDER[j + 1] = ORDER[j]; ORDER[j + 1] = v; }
  for (let i = 0; i < 13; i++) { const o = ORDER[i]; if (o < 8) { const x = (M.sk[o].x - Cam.x) * k; if (Math.abs(x) < W / 2 + k * 2) drawSkater(FIG[o]); } else if (o === 8) drawPuck(M, a); else { const n = Pic.net[o - 9], s = (o & 1) ? -1 : 1; proj(s * (GX + GD / 2), 0, 0); g.drawImage(n, PT[0] - n.w / 2, PT[1] - k * (GH * TZ + 0.25 + GW * TY), n.w, n.h); } }
  Fx.draw(g, wpt, TY); layer(Pic.fg, bx, Pic.fgY + Cam.sy);
}
function drawPuck(M, a) {
  const p = M.puck, g = ctx, k = Cam.k, x = lerp(p.ox, p.x, a), y = lerp(p.oy, p.y, a), z = lerp(p.oz, p.z, a), v = Math.hypot(p.vx, p.vy); proj(x, y, 0); g.fillStyle = 'rgba(30,20,90,.35)'; g.beginPath(); g.ellipse(PT[0] - k * z * 0.3 - 1, PT[1] + 1.5, k * 0.17, k * 0.17 * TY, 0, 0, TAU); g.fill();
  if (!p.own && v > 9) { proj(x - p.vx * 0.045, y - p.vy * 0.045, z); const x0 = PT[0], y0 = PT[1]; proj(x, y, z); g.strokeStyle = M.puck.shot && M.puck.shot.one ? 'rgba(255,170,40,.7)' : 'rgba(43,30,80,.3)'; g.lineWidth = k * 0.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(PT[0], PT[1]); g.stroke(); }
  proj(x, y, z); const r = Math.max(3.4, k * 0.15); g.fillStyle = '#120a1e'; g.beginPath(); g.ellipse(PT[0], PT[1], r, r * 0.68, 0, 0, TAU); g.fill(); g.fillStyle = '#3d3358'; g.beginPath(); g.ellipse(PT[0], PT[1] - r * 0.32, r, r * 0.62, 0, 0, TAU); g.fill();
}
let clockN = -1, clockS = '';
function hud(G) {
  const M = G.m, k = Cam.k, a = G.st.alpha, two = M.ctl.length > 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue; const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a); proj(x, y, 2.9); marker(c, PT[0], PT[1], M.t, two);
    if (M.puck.own === P && P.charge < 0 && M.phase === 'play') { const Q = M.target(P, c.in.x, c.in.y); if (Q) { proj(Q.x, Q.y, 0); ctx.strokeStyle = PCOL[c.n - 1]; ctx.globalAlpha = 0.75; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.ellipse(PT[0], PT[1], k * 0.6, k * 0.6 * TY, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; } }
    if (P.charge >= 0) { proj(x, y, 2.9); const w = Math.max(44, k * 1.5), X = PT[0] - w / 2, Y = PT[1] - 30; Art.plate(ctx, X - 3, Y - 3, w + 6, 13, '', 6); ctx.fillStyle = P.charge > 0.85 ? '#ff5a5a' : P.charge > 0.45 ? '#ffd23f' : '#7cf25a'; ctx.fillRect(X, Y, w * Math.max(0.04, P.charge), 7); }
  }
  const s = Math.ceil(M.ot ? M.t : M.clock); if (s !== clockN) { clockN = s; clockS = M.ot ? 'OT' : (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); }
  const y = scoreboard(G.names, [TEAMS[0].col, TEAMS[1].col], M.score, clockS, -1, M.ot ? 'NEXT GOAL WINS' : PERIOD[M.period - 1]);
  if (G.banner) Art.banner(ctx, W, H, G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 4, 0, 1)); else if (G.help) Art.prompt(ctx, W, G.help, y + 26);
}
const PERIOD = ['1ST PERIOD', '2ND PERIOD', '3RD PERIOD'];
