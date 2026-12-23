// render.js: a small arena at night from a camera high on one side. The floor, stands and lights are one baked picture that scrolls with
// the ball. The hoops are drawn live between the players. Players are shared/figure.js people
const EDGE = 5, Pic = { bg: null, ball: null, hoop: [] };
const Fx = Object.assign(Art.puffs(100), { grav: 6 });
View.onResize = () => { Pic.bg = null; Pic.hoop.length = 0; };
function buildScene() {
  const k = Cam.k = clamp(Math.min(H / 15.4, W / 11), 15, 84); Cam.y0 = Math.min(H * 0.585, H * 0.3 + k * 5.4);
  const w = (LX + EDGE) * 2 * k, d = Math.min(DPR, Math.sqrt(5e6 / (w * H))), X = x => (x + LX + EDGE) * k, Y = (y, z = 0) => Cam.y0 + y * k * TY - z * k * TZ, r = Art.rng(12);
  Pic.bg = baked(w, H, d, g => {
    g.fillStyle = Art.grad(g, 0, 0, 0, H, '#120a2c', '#2a1746', '#1a1036'); g.fillRect(0, 0, w, H); const top = Y(-LY - 1.7), s = k * 0.98;
    // the far stands climb into the dark, with lit signs between the tiers, then a row of courtside seats
    for (let y = top - Math.ceil(top / (k * 0.76)) * k * 0.76; y < top - k * 0.8; y += k * 0.76) { const u = clamp((top - y) / (k * 6), 0, 1), dim = 0.16 + u * 0.55; g.fillStyle = Art.shade('#5a3b78', -dim); g.fillRect(0, y - k * 0.12, w, k); for (let x = r() * s * 0.4; x < w; x += s * (0.5 + r() * 0.14)) if (r() > 0.06) Art.fan(g, x, y, s, r, dim); }
    for (const x of [-11, -3.7, 3.7, 11]) { g.fillStyle = 'rgba(255,236,190,.05)'; g.beginPath(); g.moveTo(X(x) - k * 0.4, 0); g.lineTo(X(x) + k * 0.4, 0); g.lineTo(X(x * 0.8) + k * 3.6, Y(1)); g.lineTo(X(x * 0.8) - k * 3.6, Y(1)); g.fill(); Art.glow(g, X(x), Math.max(0, top - k * 6), k * 2.6, '#fff0b8', 0.6); }
    const by = top - k * 0.55; g.fillStyle = '#12122e'; g.fillRect(0, by - k * 0.2, w, k * 0.95); g.fillStyle = Art.grad(g, 0, by, 0, by + k * 0.6, '#3b2f8a', '#241b5a'); g.fillRect(0, by - k * 0.1, w, k * 0.72); g.font = `italic 900 ${k * 0.52}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; ['RESORT HOOPS', 'NIGHT LEAGUE', 'STARDUST LANES', 'TIDE COLA', 'PUCK CLUB', 'BEACH OPEN'].forEach((t, i) => { g.fillStyle = i & 1 ? '#fff4e0' : '#ffd23f'; g.fillText(t, X(-14.5 + i * 5.8), by + k * 0.27); });
    // the floor: a dark apron, then planks with their own tones, the sheen of the lamps, and paint
    g.fillStyle = Art.grad(g, 0, top, 0, H, '#5a2a3e', '#3a1a38'); g.fillRect(0, top + k * 0.2, w, H - top); g.fillStyle = 'rgba(20,8,40,.35)'; g.fillRect(0, top + k * 0.2, w, k * 0.25); const x0 = X(-LX), x1 = X(LX), y0 = Y(-LY), y1 = Y(LY), pw = x1 - x0, ph = y1 - y0; g.save(); g.beginPath(); g.rect(x0, y0, pw, ph); g.clip(); g.fillStyle = Art.grad(g, x0, y1, x1, y0, '#c07a3e', '#dc9a55', '#f0bd78'); g.fillRect(x0, y0, pw, ph);
    const st = k * 0.2; for (let y = y0, j = 0; y < y1; y += st, j++) for (let x = x0 - r() * k * 3; x < x1;) { const l = k * (2 + r() * 2.4); g.fillStyle = r() < 0.5 ? `rgba(255,226,160,${r() * 0.16})` : `rgba(110,42,30,${r() * 0.15})`; g.fillRect(x, y, l, st); g.fillStyle = 'rgba(80,28,30,.22)'; g.fillRect(x, y, 1, st); x += l; }
    g.fillStyle = 'rgba(80,28,30,.13)'; for (let y = y0; y < y1; y += st) g.fillRect(x0, y, pw, 0.8); const n = Art.noise(4), m = Art.noise(19); Art.grain(g, x0, y0, pw, ph, 2, (x, y) => (n(x / 70, y / 20) - 0.5) * 0.28 + (m(x / 14, y / 1.6) - 0.5) * 0.22, '#fff0c0', '#5a1c34', 0.42);
    const el = (x, y, R, a = 0, b = TAU) => { g.beginPath(); g.ellipse(X(x), Y(y), R * k, R * k * TY, 0, a, b); };
    for (const q of [0, 1]) { const T = TEAMS[1 - q], s1 = q ? 1 : -1, hx = s1 * HX, fx = s1 * (LX - 5.4); g.fillStyle = Art.shade(T.col, -0.15); g.globalAlpha = 0.78; g.fillRect(Math.min(X(s1 * LX), X(fx)), Y(-2.3), 5.4 * k, 4.6 * k * TY); g.globalAlpha = 1; g.strokeStyle = '#fff8ea'; g.lineWidth = k * 0.09; g.strokeRect(Math.min(X(s1 * LX), X(fx)), Y(-2.3), 5.4 * k, 4.6 * k * TY); el(fx, 0, 1.7, q ? Math.PI / 2 : -Math.PI / 2, q ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); el(hx, 0, 1.1, q ? Math.PI / 2 : -Math.PI / 2, q ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); const a = Math.PI / 2; el(hx, 0, ARC, q ? a : -a, q ? a * 3 : a); g.stroke(); for (const v of [-1, 1]) { g.beginPath(); g.moveTo(X(hx), Y(v * ARC)); g.lineTo(X(s1 * LX), Y(v * ARC)); g.stroke(); } }
    g.strokeStyle = '#fff8ea'; g.lineWidth = k * 0.09; g.beginPath(); g.moveTo(X(0), y0); g.lineTo(X(0), y1); g.stroke(); el(0, 0, 2.2); g.fillStyle = '#2b2f72'; g.fill(); g.stroke(); g.save(); g.translate(X(0), Y(0)); g.scale(1, TY); g.font = `italic 900 ${k * 1.9}px ${Art.FONT}`; g.fillStyle = '#ffd23f'; g.fillText('CS', -k * 0.08, k * 0.1); g.restore();
    for (const x of [-9, -3, 3, 9]) { g.save(); g.translate(X(x), Y(-1)); g.scale(1, 0.34); Art.glow(g, 0, 0, k * 3.4, '#fff6d8', 0.34); g.restore(); } g.restore(); g.strokeStyle = '#fff8ea'; g.lineWidth = k * 0.12; g.strokeRect(x0, y0, pw, ph);
    g.save(); g.fillStyle = 'rgba(255,244,224,.8)'; g.font = `italic 900 ${k * 0.8}px ${Art.FONT}`; for (const [t, x] of [['SUNSETS', -7], ['CLAUDE SPORTS', 0], ['TIDES', 7]]) { g.save(); g.translate(X(x), y1 + k * 0.52); g.scale(1, 0.8); g.fillText(t, 0, 0); g.restore(); } g.restore();
    // benches on the far side, and the backs of the near crowd
    for (const q of [0, 1]) for (let i = 0; i < 4; i++) { const x = X((q ? 5 : -9.5) + i * 1.5), y = Y(-LY - 0.55); g.fillStyle = 'rgba(20,8,44,.35)'; g.fillRect(x - k * 0.5, y - k * 0.08, k * 0.9, k * 0.2); g.fillStyle = '#2b2f72'; Art.rr(g, x - k * 0.36, y - k * 0.75, k * 0.72, k * 0.7, k * 0.1); g.fill(); g.fillStyle = Art.shade(TEAMS[q].col, -0.12); Art.rr(g, x - k * 0.25, y - k * 0.95, k * 0.5, k * 0.75, k * 0.14); g.fill(); g.fillStyle = Art.SKIN[(i + q * 2) % 5]; g.beginPath(); g.arc(x, y - k * 1.12, k * 0.2, 0, TAU); g.fill(); g.fillStyle = Art.HAIR[(i * 2 + q) % 5]; g.beginPath(); g.arc(x, y - k * 1.16, k * 0.21, Math.PI, TAU); g.fill(); }
    const ny = y1 + k * 1.7; for (let j = 0, y = ny; y < H + k; j++, y += k * 0.72) { g.fillStyle = Art.shade('#2a1746', -0.3); g.fillRect(0, y - k * 0.5, w, k); for (let x = r() * s * 0.4; x < w; x += s * (0.52 + r() * 0.14)) if (r() > 0.1) Art.fan(g, x, y, s * 1.05, r, 0.6); }
  }, true);
  Pic.ball = Art.ball(Math.max(5, k * 0.21), DPR, '#e8762c', (g, R) => { g.strokeStyle = '#4a1a1c'; g.lineWidth = R * 0.11; g.beginPath(); g.moveTo(-R, 0); g.lineTo(R, 0); g.moveTo(0, -R); g.lineTo(0, R); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(s * R * 1.25, 0, R * 0.8, 0, TAU); g.stroke(); } }, 1.5);
}
// ---------- players
const FACES = [['curls', 3, 2, 1], ['short', 0, 1, 0], ['pony', 2, 0, 0], ['bald', 3, 0, 1], ['bun', 1, 3, 0], ['short', 4, 2, 1]], NUMS = ['23', '4', '11', '34', '8', '15'];
const FIG = FACES.map(([style, s, h, band], i) => { const T = TEAMS[i / 3 | 0], f = Art.person({ skin: Art.SKIN[s], hair: Art.HAIR[h], style, band: band ? T.trim : undefined }, { shirt: T.col, arm: Art.SKIN[s], shorts: T.col, sock: '#fff8ea', shoe: i < 3 ? '#fff4e0' : '#ffd23f', trim: T.trim, num: NUMS[i], numCol: '#fff', second: T.dark, pat: i < 3 ? '' : 'sash', sleeve: 0.1 }, 1.4); f.lo = 74; return f; });
const pose = new Float32Array(20), setPose = (...a) => { for (let i = 0; i < 20; i++) pose[i] = a[i] || 0; }, put = a => { for (let i = 0; i < 20; i++) pose[i] = a[i]; };
function posePlayer(M, P, f, dt, a) {
  const v = Math.hypot(P.vx, P.vy), B = M.ball, O = B.own === P; let rate = 16; f.phase += v * dt * 1.5; f.run = P.z > 0.02 ? 0 : clamp((v - 0.5) / 3, 0, 1); f.hold = 0; f.x = lerp(P.ox, P.x, a); f.y = -lerp(P.oy, P.y, a); f.h = -P.h; f.z = P.z;
  if (P.dunk) { const u = P.dunk / 0.42; setPose(0.1, 0, 0.3, 1.1, 0.15, -0.6, -0.3, 0.2, -1.2, 1.6, 0.6, 1.9, 0.4, u > 0.85 ? 1.9 : 2.7, 0.15, u > 0.85 ? 1.6 : 3, 0, 0, 0, 0); rate = 24; f.run = 0; }
  else if (P.up >= 0) { const u = P.up / RISE; setPose(0, 0, 0, u < 0.2 ? 0.7 : 0.1, 0.1, u < 0.2 ? -0.7 : -0.3, u < 0.2 ? 0.6 : 0, 0.1, u < 0.2 ? -0.8 : -0.4, 1.6 + u, 0.1, 2.7, 0, 1.5 + u, 0.05, 2.9, 0, 0, 0, 0); rate = 20; f.run = 0; }
  else if (P.passT > 0 && !O) { const s = P.z > 0.05; setPose(0.1, 0, 0, 0.2, 0.15, -0.2, -0.1, 0.15, -0.3, s ? 2.3 : 1.5, 0.1, s ? 2.4 : 1.55, 0, s ? 2.6 : 1.5, 0.05, s ? 2 : 1.55, 0, 0, 0, 0); f.hold = 1; rate = 26; }
  else if (P.z > 0.05) { setPose(0, 0, 0, 0.3, 0.2, -0.6, -0.1, 0.2, -0.7, 2.9, 0.2, 3, 0.1, 2.9, 0.2, 3, 0.1, 0, 0, 0); rate = 22; }
  else if (M.phase === 'basket' && P.team === M.goalT && M.pt < 0.9 || M.phase === 'over' && P.team === M.winner) { put(Art.POSE.cheer); f.hold = 1; f.run *= 0.4; }
  else if (M.phase === 'over' || M.phase === 'basket' && f.run < 0.2) put(Art.POSE.sad);
  else if (P.reachT > 0) { setPose(0.6, 0, 0.3, 0.7, 0.3, -0.3, -0.2, 0.3, -0.7, 0.7, 0.6, 0.9, 0.3, 1.5, 0.1, 1.5, 0, 0, 0, 0); f.hold = 1; rate = 26; }
  else if (O) { const b = clamp((B.z - 0.2) / 0.9, 0, 1); setPose(0.35, 0, 0, 0.6, 0.25, -0.35, 0.45, 0.25, -0.5, 0.7, 0.7, 1.3, 0.3, 0.35 + b * 0.35, 0.3, 0.75 + b * 0.75, 0.1, 0, 0, 0); f.hold = 1; rate = 24; }
  else if (P.team !== M.off && B.own && far(P, B) < 5) { const q = Math.sin(M.t * 5 + P.i * 2) * 0.2; setPose(0.35, 0, 0, 0.7, 0.4, -0.35, 0.7, 0.4, -0.35, 1, 1 + q, 1.6, 0.8, 1, 1 - q, 1.6, 0.8, 0, 0, 0); f.hold = 1; }
  else setPose(0.25, 0, 0, 0.4, 0.2, -0.25, 0.3, 0.2, -0.3, 0.7, 0.3, 1.5, 0, 0.7, 0.3, 1.5, 0, 0, 0, 0);
  f.ex = B.x; f.ey = -B.y; f.pose = pose; Art.solve(f, dt, rate);
}
// ---------- the hoops: the stand and board behind, the rim and net in front
const SK = 0.32;
let netT = [9, 9], rimT = [9, 9];
// a still net is a small picture, made the first time it is needed. A swinging one is drawn
function drawHoop(s, front) {
  const q = s > 0 ? 0 : 1, k = Cam.k; if (!front || netT[q] < 0.7 || rimT[q] < 0.5) return hoopParts(s, front); let c = Pic.hoop[q]; const w = k * 1.5, h = k * 1.2;
  if (!c) { const g = ctx, { x, y0, sx, sy } = Cam; c = Pic.hoop[q] = baked(w, h, DPR, o => { ctx = o; Cam.x = s * HX + (W / 2 - w / 2) / k; Cam.y0 = k * (0.4 + RIM * TZ); Cam.sx = Cam.sy = 0; hoopParts(s, true); }); ctx = g; Object.assign(Cam, { x, y0, sx, sy }); }
  proj(s * HX, 0, RIM); ctx.drawImage(c, Math.round((PT[0] - w / 2) * DPR) / DPR, Math.round((PT[1] - k * 0.4) * DPR) / DPR, c.width / DPR, c.height / DPR);
}
function hoopParts(s, front) {
  const g = ctx, k = Cam.k, q = s > 0 ? 0 : 1, P = (x, y, z, m) => { proj(x + y * SK * -1, y, z); if (m) g.moveTo(PT[0], PT[1]); else g.lineTo(PT[0], PT[1]); }, bx = s * (HX + 0.62), t = rimT[q], dip = t < 0.5 ? Math.sin(t * 26) * 0.12 * (1 - t * 2) : 0;
  if (!front) {
    g.lineCap = 'round'; g.beginPath(); P(s * (LX + 1.1), 0, 0, 1); P(s * (LX + 0.7), 0, RIM * 0.72); P(bx, 0, RIM + 0.35); g.strokeStyle = Art.OUT; g.lineWidth = k * 0.42; g.stroke(); g.strokeStyle = '#4a4fa8'; g.lineWidth = k * 0.32; g.stroke(); g.strokeStyle = 'rgba(255,240,210,.35)'; g.lineWidth = k * 0.07; g.stroke();
    g.beginPath(); P(bx, -0.95, RIM - 0.3, 1); P(bx, 0.95, RIM - 0.3); P(bx, 0.95, RIM + 1); P(bx, -0.95, RIM + 1); g.closePath(); g.fillStyle = 'rgba(214,236,255,.62)'; g.fill(); g.lineWidth = k * 0.13; g.lineJoin = 'round'; g.strokeStyle = Art.OUT; g.stroke(); g.lineWidth = k * 0.08; g.strokeStyle = '#fffaf0'; g.stroke(); g.beginPath(); P(bx, -0.36, RIM + 0.02, 1); P(bx, 0.36, RIM + 0.02); P(bx, 0.36, RIM + 0.55); P(bx, -0.36, RIM + 0.55); g.closePath(); g.strokeStyle = '#ff5a3a'; g.lineWidth = k * 0.06; g.stroke();
    proj(s * HX, 0, RIM + dip); g.strokeStyle = Art.OUT; g.lineWidth = k * 0.12; g.beginPath(); g.ellipse(PT[0], PT[1], k * 0.42, k * 0.42 * TY, 0, Math.PI, TAU); g.stroke(); g.strokeStyle = '#c93a1e'; g.lineWidth = k * 0.07; g.stroke(); return;
  }
  // the net: strings between the rim and a smaller ring, swinging after a basket
  const n = netT[q], sw = n < 0.7 ? Math.sin(n * 18) * (0.7 - n) * 0.3 : 0, len = 0.62 + (n < 0.7 ? Math.sin(n * 12) * (0.7 - n) * 0.35 : 0); proj(s * HX, 0, RIM + dip); const x = PT[0], y = PT[1], r = k * 0.4, r2 = k * 0.24, y2 = y + len * k * TZ, x2 = x + sw * k;
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1, k * 0.028); g.beginPath(); for (let i = 0; i < 7; i++) { const a = i * TAU / 7, b = a + 0.6, c = a - 0.6; for (const e of [b, c]) { g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * TY); g.lineTo(x2 + Math.cos(e) * r2, y2 + Math.sin(e) * r2 * TY); } } g.stroke();
  g.strokeStyle = Art.OUT; g.lineWidth = k * 0.13; g.beginPath(); g.ellipse(x, y, k * 0.42, k * 0.42 * TY, 0, 0, Math.PI); g.stroke(); g.strokeStyle = '#ff5a2e'; g.lineWidth = k * 0.08; g.stroke(); g.beginPath(); g.moveTo(x + s * k * 0.42, y); g.lineTo(x + s * k * 0.6, y); g.stroke();
}
// ---------- the frame
const ORDER = Array.from({ length: 11 }, (_, i) => i), KEY = new Float32Array(11);   // 0..5 players, 6 the ball, 7, 8 hoop backs, 9, 10 hoop fronts
function drawBall(M, x, y, z) { const g = ctx, k = Cam.k, F = M.ball.fly, b = Pic.ball, w = b.width / DPR; if (F && F.kind === 'shot') { for (let i = 3; i > 0; i--) { const u = i * 0.035; proj(x - M.ball.vx * u, y - M.ball.vy * u, z - (M.ball.vz + G * u / 2) * u); g.fillStyle = `rgba(255,210,120,${0.34 - i * 0.08})`; g.beginPath(); g.arc(PT[0], PT[1], k * (0.2 - i * 0.03), 0, TAU); g.fill(); } } proj(x, y, z); g.save(); g.translate(PT[0], PT[1]); g.rotate((x + y) * 1.6); g.drawImage(b, -w / 2, -w / 2, w, w); g.restore(); }
function drawScene(G, dt) {
  const M = G.m || G.demo, a = G.m && M.phase !== 'over' ? G.st.alpha : 0, g = ctx, B = M.ball; if (!Pic.bg) buildScene(); const k = Cam.k, x = lerp(B.ox, B.x, a), y = lerp(B.oy, B.y, a), z = lerp(B.oz, B.z, a);
  follow(x + (M.off >= 0 && M.phase === 'live' ? dirOf(M.off) * Math.min(2, W / k * 0.08) : 0), LX + EDGE - W / 2 / k, dt, 3.6, !dt && G.fresh); if (!dt) G.fresh = false; for (const q of [0, 1]) { netT[q] += dt; rimT[q] += dt; }
  g.setTransform(DPR, 0, 0, DPR, 0, 0); const ox = W / 2 - (Cam.x + LX + EDGE) * k + Cam.sx; if (ox > 0 || Cam.sx) { g.fillStyle = '#1a1036'; g.fillRect(0, 0, W, H); } layer(Pic.bg, ox, Cam.sy);
  for (let i = 0; i < 6; i++) { const P = M.pl[i], f = FIG[i]; posePlayer(M, P, f, dt || (G.first ? 1 : 0), a); Art.shadow(g, f, fpt, 0.24, -0.3, 'rgba(60,16,50,.26)'); KEY[i] = P.y; } G.first = false;
  proj(x, y, 0); g.fillStyle = 'rgba(50,12,44,.34)'; g.beginPath(); g.ellipse(PT[0] - k * z * 0.2, PT[1] + k * z * 0.05, k * 0.2, k * 0.12, 0, 0, TAU); g.fill();
  for (const c of M.ctl) if (c.cur) { const P = c.cur; proj(lerp(P.ox, P.x, a), lerp(P.oy, P.y, a), 0); g.strokeStyle = PCOL[c.n - 1]; g.lineWidth = 3; g.beginPath(); g.ellipse(PT[0], PT[1], k * 0.7, k * 0.7 * TY, 0, 0, TAU); g.stroke(); if (B.own === P && c.tgt && P.up < 0 && !P.dunk) { proj(c.tgt.x, c.tgt.y, 0); g.setLineDash([5, 5]); g.beginPath(); g.ellipse(PT[0], PT[1], k * 0.7, k * 0.7 * TY, 0, 0, TAU); g.stroke(); g.setLineDash([]); } }
  KEY[6] = B.own ? B.own.y + (Math.sin(B.own.h + 0.5) > -0.2 || B.own.up >= 0 ? 0.03 : -0.03) : B.fly && B.fly.kind === 'shot' || M.phase === 'basket' ? Math.max(y, 0.05) : y; KEY[7] = KEY[8] = -0.5; KEY[9] = KEY[10] = 0.42; depthSort(ORDER, KEY);
  for (let i = 0; i < 11; i++) { const o = ORDER[i]; if (o < 6) { if (Math.abs(M.pl[o].x - Cam.x) * k < W / 2 + k * 2) Art.fig(g, FIG[o], fpt); } else if (o === 6) drawBall(M, x, y, z); else { const s = o & 1 ? 1 : -1; if (Math.abs(s * HX - Cam.x) * k < W / 2 + k * 3) drawHoop(s, o > 8); } }
  Fx.draw(g, wpt, TY);
}
let clockN = -1, clockS = '';
const SHOTS = Array.from({ length: 20 }, (_, i) => 'SHOT ' + i);
function hud(G) {
  const M = G.m, a = G.st.alpha, two = M.ctl.length > 1, k = Cam.k; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue; const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a); proj(x, y, P.z + 2.95); marker(c, PT[0], PT[1], M.t, two);
    // the shot meter beside the shooter: the green part is the moment to let go
    if (P.up >= 0) { const h = Math.max(56, k * 1.9), w = Math.max(9, k * 0.24); proj(x, y, 1.6); const X = PT[0] + Math.max(26, k * 0.8) * (P.team ? 1 : -1) - w / 2, Y = PT[1] - h / 2; Art.plate(ctx, X - 4, Y - 4, w + 8, h + 8, '', 6); const at = t => Y + h * (1 - t / RISE); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(X, Y, w, h); ctx.fillStyle = '#ffd23f'; ctx.fillRect(X, at(SWEET + 0.13), w, at(SWEET - 0.13) - at(SWEET + 0.13)); ctx.fillStyle = '#5de05a'; ctx.fillRect(X, at(SWEET + 0.05), w, at(SWEET - 0.05) - at(SWEET + 0.05)); const q = at(Math.min(RISE, P.up)); ctx.fillStyle = Art.OUT; ctx.fillRect(X - 6, q - 3.5, w + 12, 7); ctx.fillStyle = '#fff'; ctx.fillRect(X - 5, q - 2, w + 10, 4); }
  }
  const s = Math.ceil(Math.max(0, M.clock)); if (s !== clockN) { clockN = s; clockS = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); }
  const n = Math.max(0, Math.ceil(M.shot)), y = scoreboard(G.names, [TEAMS[0].col, TEAMS[1].col], M.score, clockS, M.phase === 'live' ? M.off : -1, M.phase === 'live' && M.ball.own && n < 11 ? SHOTS[n] : M.ot ? 'OVERTIME' : 'SHOT CLOCK 15');
  if (M.phase === 'live' && M.ball.own && M.shot < 5.5) Art.txt(ctx, NUM[n], W / 2, y + 30, 34, '#ff5a5a', 'center', true, 900);
  if (G.banner) Art.banner(ctx, W, H, G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 4, 0, 1)); else if (G.help && M.shot > 5.5) Art.prompt(ctx, W, G.help, y + 26);
}
