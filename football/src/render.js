// render.js: a stadium under lights from a camera high on one side. Turf, painted end zones and stands are one baked picture. Players are
// shared/figure.js people with pads and helmets. The play cards and the kicking meter are drawn here too
const EDGE = 5, Pic = { bg: null, post: [null, null] };
const Fx = Object.assign(Art.puffs(110), { grav: 6 });
View.onResize = () => { Pic.bg = null; };
function buildScene() {
  const k = Cam.k = clamp(Math.min(H / 22, W / 19), 14, 70); Cam.y0 = Math.min(H * 0.555, H * 0.3 + k * 9);
  const w = (END + EDGE) * 2 * k, d = Math.min(DPR, Math.sqrt(5e6 / (w * H))), X = x => (x + END + EDGE) * k, Y = (y, z = 0) => Cam.y0 + y * k * TY - z * k * TZ, r = Art.rng(11);
  Pic.bg = baked(w, H, d, g => {
    g.fillStyle = Art.grad(g, 0, 0, 0, H, '#171035', '#2b1c55', '#150e30'); g.fillRect(0, 0, w, H);
    const s = k * 1.05, wall = Y(-WY - 3.4), top = wall - k * 1.1; for (let y = top - Math.ceil(top / (s * 0.82)) * s * 0.82; y <= top + 1; y += s * 0.82) { g.fillStyle = Art.shade('#4a3d78', -Math.min(0.7, (top - y) / k * 0.12)); g.fillRect(0, y - k * 0.1, w, k * 1.1); stands(g, 0, w, y + k * 0.35, y + k * 0.35, s, r, Math.min(0.66, 0.1 + (top - y) / k * 0.1)); }
    // grass right up to the walls, mown in five-yard bands, with worn patches and blades
    const gy = wall, gb = Y(WY + 3); g.fillStyle = Art.grad(g, 0, gb, w, gy, '#2c6b3a', '#3f8f45', '#63b04f'); g.fillRect(0, gy, w, gb - gy); const n = Art.noise(4), m = Art.noise(17); for (let i = -7; i < 7; i++) if (i & 1) { g.fillStyle = 'rgba(12,60,40,.2)'; g.fillRect(X(i * 5), gy, 5 * k, gb - gy); }
    Art.grain(g, 0, gy, w, gb - gy, 2.2, (x, y) => (n(x / 80, y / 40) - 0.5) * 0.34 + (m(x / 3, y / 5) - 0.5) * 0.3, '#d8f08a', '#0c3a3a', 0.42);
    for (let i = 0; i < 26; i++) { const x = X((r() - 0.5) * 46), y = Y((r() + r() - 1) * 7), q = k * (0.8 + r() * 1.6); g.save(); g.translate(x, y); g.scale(1, 0.5); Art.glow(g, 0, 0, q, '#a4824a', 0.3); g.restore(); }
    for (const x of [-26, -4, 18]) { g.save(); g.translate(X(x), Y(-5)); g.scale(1, 0.45); Art.glow(g, 0, 0, k * 13, '#fff6c0', 0.2); g.restore(); }
    // paint: end zones in the team colours with their names, sidelines, yard lines, numbers and hashes
    for (const q of [0, 1]) { const x0 = q ? GOAL : -END; g.globalAlpha = 0.82; g.fillStyle = Art.grad(g, X(x0), Y(WY), X(x0 + 8), Y(-WY), TEAMS[q].dark, TEAMS[q].col); g.fillRect(X(x0), Y(-WY), 8 * k, WY * 2 * k * TY); g.globalAlpha = 1; g.save(); g.translate(X(x0 + 4), Y(0)); g.scale(1, TY); g.rotate(q ? Math.PI / 2 : -Math.PI / 2); g.font = `italic 900 ${k * 5}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,250,235,.88)'; const t = TEAMS[q].name.toUpperCase(), z = Math.min(1, WY * 1.8 * k / g.measureText(t).width); g.scale(z, z); g.fillText(t, 0, k * 0.2); g.restore(); }
    g.fillStyle = 'rgba(255,252,240,.9)'; for (let x = -GOAL; x <= GOAL; x += 5) g.fillRect(X(x) - k * 0.07, Y(-WY), k * (Math.abs(x) === GOAL ? 0.26 : 0.14), WY * 2 * k * TY); for (let x = -GOAL + 1; x < GOAL; x++) if (x % 5) for (const y of [-WY + 0.2, -4.3, 4, WY - 0.6]) g.fillRect(X(x) - k * 0.04, Y(y), k * 0.09, k * TY * 0.5);
    g.strokeStyle = 'rgba(255,252,240,.95)'; g.lineWidth = k * 0.32; g.strokeRect(X(-END), Y(-WY) - k * 0.16, END * 2 * k, WY * 2 * k * TY + k * 0.32);
    for (const x of [-15, -5, 5, 15]) for (const y of [-WY + 3.2, WY - 2.4]) { g.save(); g.translate(X(x), Y(y)); g.scale(1, TY); g.font = `800 ${k * 2.7}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,252,240,.82)'; g.fillText(Math.abs(x) === 15 ? '1' : '2', -k * 1.05, 0); g.fillText('0', k * 1.05, 0); g.restore(); }
    g.save(); g.translate(X(0), Y(0)); g.scale(1, TY); g.globalAlpha = 0.85; g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(0, 0, k * 2.9, k * 2.9, 0, 0, TAU); g.fill(); g.fillStyle = '#2b2f72'; g.beginPath(); g.ellipse(0, 0, k * 2.55, k * 2.55, 0, 0, TAU); g.fill(); g.font = `italic 900 ${k * 2.6}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('CS', -k * 0.15, k * 0.1); g.restore();
    // the wall with its boards, benches in front of it, and the near side in the dark
    g.fillStyle = 'rgba(30,14,70,.28)'; g.fillRect(0, wall, w, k * 0.7); g.fillStyle = Art.grad(g, 0, wall - k * 1.1, 0, wall, '#3a3f92', '#22265a'); g.fillRect(0, wall - k * 1.1, w, k * 1.1); g.fillStyle = '#ffd23f'; g.fillRect(0, wall - k * 1.1, w, k * 0.1); g.font = `italic 900 ${k * 0.78}px ${Art.FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; ['RESORT BOWL', 'PUCK CLUB', 'BEACH OPEN', 'STARDUST LANES', 'PINE DISC CO', 'NIGHT LEAGUE', 'TIDE COLA'].forEach((t, i) => { g.fillStyle = ['#fff', '#ffd23f', '#9fd0ff'][i % 3]; g.fillText(t, X(-29 + i * 9.8), wall - k * 0.5); });
    for (const q of [0, 1]) for (let i = 0; i < 6; i++) { const x = X((q ? 6 : -16) + i * 1.9), y = Y(-WY - 1.5); g.fillStyle = 'rgba(30,14,70,.3)'; g.beginPath(); g.ellipse(x - k * 0.3, y + k * 0.05, k * 0.55, k * 0.18, 0, 0, TAU); g.fill(); g.fillStyle = Art.OUT; Art.rr(g, x - k * 0.42, y - k * 1.05, k * 0.84, k * 1.1, k * 0.25); g.fill(); g.fillStyle = Art.shade(TEAMS[q].col, -0.12); Art.rr(g, x - k * 0.36, y - k, k * 0.72, k, k * 0.2); g.fill(); g.fillStyle = Art.OUT; g.beginPath(); g.arc(x, y - k * 1.25, k * 0.34, 0, TAU); g.fill(); g.fillStyle = TEAMS[q].dark; g.beginPath(); g.arc(x, y - k * 1.25, k * 0.28, 0, TAU); g.fill(); }
    if (gb < H) { g.fillStyle = '#150e30'; g.fillRect(0, gb, w, H - gb); g.fillStyle = '#2b2f72'; g.fillRect(0, gb, w, k * 0.5); stands(g, 0, w, gb + k * 1.5, H + k * 1.4, s * 1.05, r, 0.6, 0.12); }
    g.fillStyle = Art.grad(g, 0, gb - k * 2, 0, gb, 'rgba(20,10,50,0)', 'rgba(20,10,50,.35)'); g.fillRect(0, gb - k * 2, w, k * 2);
  }, true);
  // the posts: one foot, a curved neck and two uprights, 6 yards wide
  for (const q of [0, 1]) { const s = q ? 1 : -1; Pic.post[q] = baked(k * 4, k * 13, DPR, g => { const x = u => k * 2 + u * s * k, y = (v, z) => k * 11 + v * k * TY - z * k * TZ, pipe = (c, l) => { g.strokeStyle = c; g.lineWidth = l; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x(1.4), y(0, 0)); g.lineTo(x(1.4), y(0, 2)); g.quadraticCurveTo(x(1.4), y(0, 3.3), x(0), y(0, 3.3)); g.moveTo(x(0), y(-3, 10)); g.lineTo(x(0), y(-3, 3.3)); g.lineTo(x(0), y(3, 3.3)); g.lineTo(x(0), y(3, 10)); g.stroke(); }; pipe(Art.OUT, k * 0.38); pipe('#f2b21c', k * 0.26); g.translate(k * 0.04, -k * 0.03); pipe('#ffe890', k * 0.07); }); }
  Pic.X = X;
}
// ---------- players
const FACES = [['short', 0, 1], ['curls', 3, 2], ['pony', 2, 0], ['short', 4, 0], ['bald', 1, 0], ['short', 5, 2], ['short', 1, 4], ['bun', 4, 0], ['short', 2, 1], ['curls', 0, 3], ['bald', 3, 0], ['short', 0, 2]], NUMS = ['12', '84', '18', '27', '66', '71', '52', '24', '31', '20', '90', '97'];
const FIG = FACES.map(([style, s, h], i) => { const T = TEAMS[i / 6 | 0], big = i % 6 > 3, f = Art.person({ skin: Art.SKIN[s % Art.SKIN.length], hair: Art.HAIR[h % Art.HAIR.length], style }, { shirt: T.col, arm: T.col, shorts: T.pants, sock: T.col, shoe: '#2b2438', trim: T.trim, num: NUMS[i], numCol: '#fff', second: T.trim, sleeve: 0.45, long: true, glove: big ? '#f4f1ff' : '' }, big ? 1.72 : 1.58); f.col = T; f.big = big; f.jx = 0; return f; });
const pose = new Float32Array(20), setPose = (...a) => { for (let i = 0; i < 20; i++) pose[i] = a[i] || 0; }, put = a => { for (let i = 0; i < 20; i++) pose[i] = a[i]; };
function posePlayer(M, P, f, dt, a) {
  const v = Math.hypot(P.vx, P.vy), b = M.ball, O = b.own === P, R = M.result, over = M.phase === 'dead' && M.pt > 0.25; let rate = 15, tilt = 0; f.phase += v * dt * 1.35; f.run = clamp((v - 0.6) / 3.5, 0, 1); f.hold = 0; f.x = lerp(P.ox, P.x, a); f.y = -lerp(P.oy, P.y, a); f.h = -P.h; f.z = 0; f.roll = 0;
  if (P.down > 0 && !(over && R.why === 'td')) { f.run = 0; setPose(0.25, 0, 0.2, 0.3, 0.3, -0.5, -0.1, 0.3, -0.7, O ? 0.9 : 2.3, 0.5, O ? 1.9 : 2.5, 0.2, 1.9, 0.6, 2, 0.4, 0, 0, 0); tilt = P.down > 0.25 ? 1.4 : P.down / 0.25 * 1.4; f.z = 0.15; f.hold = 1; }
  else if (over && (R.why === 'td' && P.team === R.team || R.why === 'kick' && M.kick && M.kick.good && P.team === M.off)) { f.run *= 0.5; put(Art.POSE.cheer); f.hold = 1; }
  else if (P.dive > 0) { f.run = 0; setPose(0.6, 0, 0, -0.3, 0.1, -0.5, -0.5, 0.1, -0.8, 2.5, 0.2, 2.5, 0.1, 2.5, 0.2, 2.5, 0.1, 0, 0, 0); tilt = 0.9; f.hold = 1; rate = 28; }
  else if (P.throwT > 0) { const u = P.throwT / 0.35; f.run = 0; if (M.kick) setPose(-0.2, 0, 0, u > 0.5 ? -0.6 : 1.3, 0.1, u > 0.5 ? -1.2 : 1.1, 0, 0.1, -0.1, 0.8, 0.6, 1, 0.4, 0.4, 0.9, 0.6, 0.6, 0, 0, 0); else setPose(0.15, 0, u > 0.6 ? -0.5 : 0.7, 0.5, 0.1, 0.1, -0.35, 0.1, -0.6, 0.9, 0.4, 1.2, 0.2, u > 0.6 ? 2.5 : 1.5, 0.3, u > 0.6 ? 3.4 : 1.5, 0.1, 0, 0, 0); f.hold = 1; rate = 26; }
  else if (P.block) { f.run *= 0.4; setPose(0.55, 0, 0, 0.8, 0.25, -0.4, -0.2, 0.25, -0.8, 1.25, 0.3, 1.6, -0.1, 1.25, 0.3, 1.6, -0.1, 0, 0, 0); f.hold = 1; }
  else if (b.air && (P === b.air.to || P.leap < 0.45) && Math.hypot(b.x - P.x, b.y - P.y) < 5) { const L = P.leap < 0.45; setPose(0, 0, 0, 0.2, 0.1, -0.2, -0.1, 0.1, -0.3, L ? 2.8 : 1.9, 0.25, L ? 2.9 : 2.3, 0, L ? 2.8 : 1.9, 0.25, L ? 2.9 : 2.3, 0, 0, 0, 0); f.hold = 1; if (L) f.z = Math.sin(Math.min(1, P.leap / 0.45) * Math.PI) * 0.7; }
  else if (O && P.i === 0 && !M.crossed) { setPose(0.1, 0, -0.25, 0.3, 0.15, -0.1, 0.1, 0.15, -0.2, 1.3, 0.05, 2.1, -0.4, 1.2, 0.05, 2.2, -0.4, 0, 0, 0); f.hold = 1; f.h = f.h + 0; }
  else if (O) { setPose(0.25, 0, 0, 0.2, 0.1, -0.2, 0, 0.1, -0.3, 0.2, 0.2, 1.3, 0, 0.9, 0.12, 2.1, -0.5, 0, 0, 0); f.hold = 0; if (P.juke > 0) { f.roll = P.jy * (P.team ? -1 : 1) * 0.3; f.run = 0.5; } }
  else if (M.phase === 'set' || M.phase === 'live' && f.run < 0.1) { if (f.big) setPose(0.95, 0, 0, 1.15, 0.3, -0.75, 1, 0.35, -0.8, 1.2, 0.1, 0.9, 0, 0.6, 0.2, 1.3, 0, 0, 0, 0); else if (P.i === 0 && P.team === M.off) setPose(0.3, 0, 0, 0.45, 0.2, -0.3, 0.45, 0.2, -0.3, 0.9, 0.05, 1.5, -0.25, 0.9, 0.05, 1.5, -0.25, 0, 0, 0); else setPose(0.45, 0, 0, 0.7, 0.2, -0.3, 0.1, 0.2, -0.8, 0.4, 0.25, 0.9, 0, 0.3, 0.25, 0.8, 0, 0, 0, 0); }
  else if (over && R.why === 'incomplete' && P === R.to) put(Art.POSE.sad); else put(Art.POSE.stand);
  f.tilt += (tilt - f.tilt) * Math.min(1, dt * 9 || 1); f.ex = O ? NaN : b.x; f.ey = -b.y; f.pose = pose; Art.solve(f, dt, rate);
}
function drawPlayer(f) {
  const g = ctx, k = Cam.k * f.s; Art.fig(g, f, fpt); const P = f.P, side = -Math.sin(f.h);
  // pads: a yoke over the shoulders that makes the silhouette
  const x = (P[8 * 4 - 8] + P[9 * 4]) / 2; helmet(g, f, k * 1.12, f.col.dark, f.col.trim, true);
}
function drawBall(x, y, z, a, big = 1) {
  const g = ctx, r = Math.max(5, Cam.k * 0.3) * big; proj(x, y, z); g.save(); g.translate(PT[0], PT[1]); g.rotate(a); g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 1.15, r, 0); g.quadraticCurveTo(0, r * 1.15, -r, 0); g.closePath(); g.lineWidth = Math.max(1.5, r * 0.22); g.strokeStyle = Art.OUT; g.stroke(); g.fillStyle = '#a4522e'; g.fill();
  g.fillStyle = 'rgba(255,190,120,.5)'; g.beginPath(); g.ellipse(r * 0.1, -r * 0.24, r * 0.5, r * 0.13, 0, 0, TAU); g.fill(); g.strokeStyle = '#fff8ea'; g.lineWidth = Math.max(1, r * 0.12); g.beginPath(); g.moveTo(-r * 0.32, -r * 0.05); g.lineTo(r * 0.32, -r * 0.05); g.moveTo(-r * 0.62, -r * 0.3); g.lineTo(-r * 0.62, r * 0.3); g.moveTo(r * 0.62, -r * 0.3); g.lineTo(r * 0.62, r * 0.3); g.stroke(); g.restore();
}
// ---------- the frame
const ORDER = Array.from({ length: 15 }, (_, i) => i), KEY = new Float32Array(15);   // 0..11 players, 12 the ball, 13, 14 the posts
const openCol = o => o > 2.6 ? '#7cf25a' : o > 1.5 ? '#ffd23f' : '#ff5a5a';
function ground(x, w, c) { proj(x, -WY, 0); const x0 = PT[0], y0 = PT[1]; proj(x, WY, 0); ctx.fillStyle = c; ctx.fillRect(x0 - w / 2, y0, w, PT[1] - y0); }
function ring(x, y, r, col, lw, dash) { proj(x, y, 0); const g = ctx, k = Cam.k; g.strokeStyle = col; g.lineWidth = lw; if (dash) g.setLineDash([6, 5]); g.beginPath(); g.ellipse(PT[0], PT[1], k * r, k * r * TY, 0, 0, TAU); g.stroke(); if (dash) g.setLineDash([]); }
function drawScene(G, dt) {
  const M = G.m || G.demo, a = G.m && M.phase !== 'over' ? G.st.alpha : 0, g = ctx, b = M.ball; if (!Pic.bg) buildScene(); const k = Cam.k, d = dirOf(M.off), live = M.phase === 'live', bx = lerp(b.ox, b.x, a), by = lerp(b.oy, b.y, a), bz = lerp(b.oz, b.z, a);
  const back = b.own && b.own.team !== M.off ? -1 : 1, tx = M.phase === 'kick' && M.kick.at >= 0 ? b.x : M.phase === 'kick' ? M.los + d * Math.max(0, Math.min(END - M.los * d - W / k * 0.42, W / k * 0.4)) : bx + d * back * Math.min(6, W / k * 0.17); follow(tx, END + EDGE - W / 2 / k, dt, live ? 4 : 3, !dt && G.fresh); if (!dt) G.fresh = false;
  g.setTransform(DPR, 0, 0, DPR, 0, 0); const ox = W / 2 - (Cam.x + END + EDGE) * k + Cam.sx; if (ox > 0 || Cam.sx) { g.fillStyle = '#171035'; g.fillRect(0, 0, W, H); } layer(Pic.bg, ox, Cam.sy);
  if (M.phase !== 'over' && M.phase !== 'kick') { ground(M.los, Math.max(3, k * 0.13), 'rgba(90,190,255,.85)'); if (Math.abs(M.line) < GOAL) ground(M.line, Math.max(3, k * 0.16), 'rgba(255,214,60,.9)'); }
  for (let i = 0; i < 12; i++) { const P = M.pl[i], f = FIG[i]; posePlayer(M, P, f, dt || (G.first ? 1 : 0), a); if (dt && Math.hypot(P.vx, P.vy) > 6 && Math.random() < 0.05) Fx.burst(P.x, P.y, 0.05, 1, 1.5, ['#6fae4a', '#8a6a3a'], 1.6, 0.35); Art.shadow(g, f, fpt, 0.3, -0.35, 'rgba(24,16,70,.26)'); KEY[i] = P.y; }
  G.first = false;
  // rings: receivers by how open they are, and the people's own players
  const c0 = M.ctl.find && b.own && b.own.i === 0 && live && !M.crossed && !M.cur.run ? M.person(M.off) : null;
  if (c0) for (let i = 1; i < 4; i++) { const Q = M.T(M.off, i), o = M.open(Q, false), sel = c0.tgt === i, col = openCol(o); if (sel) { const p = M.lead(b.own, Q, c0.held > HOLD), x0 = proj(b.own.x, b.own.y, 0)[0], y0 = PT[1]; proj(p[0], p[1], 0); g.strokeStyle = col; g.globalAlpha = 0.55; g.lineWidth = 3; g.setLineDash([9, 8]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(PT[0], PT[1]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; ring(p[0], p[1], 0.5, col, 2); } ring(Q.x, Q.y, sel ? 1.15 : 0.85, col, sel ? 5 : 2.5); }
  if (b.air) { const A = b.air, u = 1 - A.t / A.T; ring(A.x1, A.y1, 0.55 + u * 1.2, '#ffffff', 2.5); ring(A.x1, A.y1, 0.35, '#ffd23f', 3); }
  for (const c of M.ctl) if (c.cur) ring(lerp(c.cur.ox, c.cur.x, a), lerp(c.cur.oy, c.cur.y, a), 0.8, PCOL[c.n - 1], 3);
  if (!b.own || b.own.down > 0) { proj(bx, by, 0); g.fillStyle = 'rgba(24,16,70,.35)'; g.beginPath(); g.ellipse(PT[0] - k * bz * 0.3, PT[1] + k * bz * 0.12, k * 0.3, k * 0.15, 0, 0, TAU); g.fill(); }
  KEY[12] = b.own ? b.own.y + (Math.sin(b.own.h) > -0.2 ? 0.03 : -0.03) : by + 0.05; KEY[13] = KEY[14] = 3; depthSort(ORDER, KEY);
  for (let i = 0; i < 15; i++) { const o = ORDER[i]; if (o < 12) { if (Math.abs(M.pl[o].x - Cam.x) * k < W / 2 + k * 2) drawPlayer(FIG[o]); } else if (o === 12) drawBallAt(M, bx, by, bz); else { const q = o - 13, n = Pic.post[q]; proj((q ? 1 : -1) * END, 0, 0); if (PT[0] > -k * 3 && PT[0] < W + k * 3) stamp(g, n, PT[0] - k * 2, PT[1] - k * 11); } }
  Fx.draw(g, wpt, TY);
}
function drawBallAt(M, x, y, z) {
  const b = M.ball, O = b.own; if (O) { const f = FIG[O.team * 6 + O.i], J = f.J; if (O.down <= 0) { const two = O.i === 0 && !M.crossed && O.team === M.off; drawBall(two ? (J[24] + J[33]) / 2 : J[33], -(two ? (J[25] + J[34]) / 2 : J[34]), (two ? (J[26] + J[35]) / 2 : J[35]) + 0.1, two ? -0.9 : Math.cos(f.h) > 0 ? -0.35 : 0.35); return; } drawBall(x, y, 0.3, 0.2); return; }
  if (b.air) { const A = b.air, vx = (A.x1 - A.x0) / A.T, vy = (A.y1 - A.y0) / A.T, vz = A.vz - G * A.t, r = Math.atan2(vy * TY - vz * TZ, vx); if (!A.lob) { proj(x - vx * 0.07, y - vy * 0.07, z - vz * 0.07); const x0 = PT[0], y0 = PT[1]; proj(x, y, z); ctx.strokeStyle = 'rgba(255,240,200,.45)'; ctx.lineWidth = Cam.k * 0.22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(PT[0], PT[1]); ctx.stroke(); } drawBall(x, y, z, r, 1.15); return; }
  drawBall(x, y, Math.max(0.2, z), M.kick && M.kick.at >= 0 ? M.t * 14 : M.phase === 'kick' ? Math.PI / 2 : b.loose ? M.t * 9 : 0);
}
// ---------- the cards. One person gets a row across the bottom, two get half the screen each
const CARDS = [];   // what is on screen now, for taps: {c, i, x, y, w, h}
function cards(M) {
  CARDS.length = 0; const vs = M.ctl.length > 1 && M.ctl[0].team !== M.ctl[1].team; for (const c of M.ctl) {
    if (!c.main) continue; const off = c.team === M.off, L = off ? PLAYS : DEFS, n = off ? M.plays() : 3, done = off ? M.play : M.def, X0 = vs && c.n === 2 ? W / 2 : 0, wide = vs ? W / 2 : W, cols = n > 3 && (vs || wide < 560) ? 3 : n, rows = Math.ceil(n / cols), gap = 8; let w = Math.min(168, (wide - 20 - gap * (cols - 1)) / cols), h = w * 0.78; const mh = Math.min(H * 0.42, 260) / rows - gap; if (h > mh) { h = mh; w = h / 0.78; }
    const x0 = X0 + (wide - cols * w - (cols - 1) * gap) / 2, y0 = H - rows * (h + gap) - Math.max(6, H * 0.015); for (let i = 0; i < n; i++) { const x = x0 + (i % cols) * (w + gap), y = y0 + (i / cols | 0) * (h + gap); card(M, L[i], off, x, y - (c.sel === i && done < 0 ? 5 : 0), w, h, done < 0 ? c.sel === i : done === i, done >= 0 && done !== i, c); CARDS.push({ c, i, x, y, w, h }); }
    if (!M.pt || true) { const s = Math.max(13, Math.min(20, W * 0.022)), t = done >= 0 ? 'Waiting for the other side' : off ? DOWNS[M.down - 1] + ' down: ' + (isTouch ? 'tap a play' : 'call a play') : isTouch ? 'Tap a defence' : 'Pick a defence'; Art.txt(ctx, t, X0 + wide / 2, y0 - s * 1.1, s, '#fff', 'center'); }
  }
}
const DOWNS = ['1st', '2nd', '3rd', '4th'];
function card(M, P, off, x, y, w, h, on, dim, c) {
  const g = ctx; g.globalAlpha = dim ? 0.35 : 1; g.fillStyle = 'rgba(10,6,30,.4)'; Art.rr(g, x + 3, y + 5, w, h, 9); g.fill(); g.fillStyle = on ? PCOL[c.n - 1] : '#fff4e0'; Art.rr(g, x, y, w, h, 9); g.fill(); g.fillStyle = '#2f7a42'; Art.rr(g, x + 4, y + 4, w - 8, h * 0.62, 6); g.fill(); g.save(); g.clip();
  // the play drawn as a coach would, up the card
  const cx = x + w / 2, ly = y + 4 + h * (off ? 0.45 : 0.5), u = w / 26, v = h * 0.62 / (off ? 24 : 20), px = q => cx + q * u, py = q => ly - q * v; g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); for (let i = -1; i < 4; i++) { g.moveTo(x, py(i * 5)); g.lineTo(x + w, py(i * 5)); } g.stroke(); g.strokeStyle = 'rgba(90,190,255,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, ly); g.lineTo(x + w, ly); g.stroke(); g.lineCap = g.lineJoin = 'round';
  const arrow = (pts, col) => { g.strokeStyle = col; g.lineWidth = Math.max(2, w * 0.022); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(px(p[1]), py(p[0])) : g.moveTo(px(p[1]), py(p[0]))); g.stroke(); const n = pts.length, a = pts[n - 1], b = pts[n - 2], X = px(a[1]), Y = py(a[0]), t = Math.atan2(py(b[0]) - Y, px(b[1]) - X), r = Math.max(5, w * 0.05); g.beginPath(); g.moveTo(X + Math.cos(t + 0.6) * r, Y + Math.sin(t + 0.6) * r); g.lineTo(X, Y); g.lineTo(X + Math.cos(t - 0.6) * r, Y + Math.sin(t - 0.6) * r); g.stroke(); }, dot = (p, col) => { g.fillStyle = col; g.beginPath(); g.arc(px(p[1]), py(p[0]), Math.max(2.4, w * 0.024), 0, TAU); g.fill(); }, cut = p => [clamp(p[0], -7, 11.5), clamp(p[1], -12, 12)];
  if (off && P.kick) { g.strokeStyle = '#ffd23f'; g.lineWidth = Math.max(3, w * 0.03); g.beginPath(); g.moveTo(px(0), py(-1)); g.lineTo(px(0), py(3)); g.moveTo(px(-5), py(11)); g.lineTo(px(-5), py(3)); g.lineTo(px(5), py(3)); g.lineTo(px(5), py(11)); g.stroke(); }
  else if (off) { for (let i = 1; i < 4; i++) { const a = FORM[i], r = P.r[i]; if (r) arrow([a, ...r.map(p => cut([a[0] + p[0], a[1] - Math.sign(a[1]) * p[1]]))], i === 3 ? '#ff9ed0' : '#ffd23f'); } if (P.run) arrow([FORM[3], ...P.run.map(p => cut([p[0], p[1] * (P.name === 'Dive' ? -0.4 : 1)]))], '#ff9ed0'); FORM.forEach(p => dot(p, '#fff')); }
  else { P.at.forEach((p, i) => { if (P.name === 'Zone' && i < 4) { g.fillStyle = 'rgba(159,208,255,.4)'; g.beginPath(); g.ellipse(px(p[1]), py(Math.min(p[0], 9)), w * 0.13, h * 0.09, 0, 0, TAU); g.fill(); } if (i > 3 || P.name === 'Blitz' && !i) arrow([p, [-4, p[1] * 0.4]], '#ff8a5a'); dot([Math.min(p[0], 9), p[1]], '#fff'); }); }
  g.restore(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b1a2f'; g.font = `italic 900 ${Math.min(w * 0.13, h * 0.17)}px ${Art.FONT}`; g.fillText(P.name, cx, y + h * 0.77); if (h > 62) { g.fillStyle = '#5a4a6a'; g.font = `700 ${Math.min(w * 0.078, h * 0.1)}px ${Art.FONT}`; g.fillText(P.sub, cx, y + h * 0.92); } g.globalAlpha = 1;
}
function kickMeter(M) {
  const K = M.kick, w = Math.min(420, W * 0.7), x = W / 2 - w / 2, y = H * 0.8, g = ctx, q = M.width(), n = K.at >= 0 ? K.off : M.needle(); Art.plate(g, x - 10, y - 10, w + 20, 44, '', 10); g.fillStyle = '#ff5a5a'; g.fillRect(x, y, w, 24); g.fillStyle = '#ffd23f'; g.fillRect(x + w / 2 * (1 - q * 1.7), y, w * q * 1.7, 24); g.fillStyle = '#7cf25a'; g.fillRect(x + w / 2 * (1 - q), y, w * q, 24); g.fillStyle = '#fff'; g.strokeStyle = Art.OUT; g.lineWidth = 3; g.beginPath(); g.rect(x + w / 2 * (1 + clamp(n, -1, 1)) - 4, y - 7, 8, 38); g.stroke(); g.fill(); Art.txt(g, (K.y | 0) + ' yards', W / 2, y - 26, 20, '#fff', 'center');
}
let downKey = '', downTxt = '', driveKey = -1, driveTxt = '';
function hud(G) {
  const M = G.m, a = G.st.alpha, two = M.ctl.length > 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (M.phase !== 'call') for (const c of M.ctl) { const P = c.cur; if (!P) continue; proj(lerp(P.ox, P.x, a), lerp(P.oy, P.y, a), 3.25); marker(c, PT[0], PT[1], M.t, two); if (M.ball.own === P && (M.crossed || M.pick)) { const w = 44, X = PT[0] - w / 2, Y = PT[1] - 28; ctx.fillStyle = '#16183a'; ctx.fillRect(X - 2, Y - 2, w + 4, 9); ctx.fillStyle = P.bcd > 0 ? '#aeb2e6' : '#7cf25a'; ctx.fillRect(X, Y, w * clamp(1 - P.bcd / 3.6, 0, 1), 5); } }
  const need = Math.max(1, Math.round((M.line - M.los) * dirOf(M.off))), goal = Math.abs(M.line) >= GOAL, k = M.down * 1000 + need + (goal ? 500 : 0); if (k !== downKey) { downKey = k; downTxt = DOWNS[M.down - 1] + ' & ' + (goal ? 'Goal' : need); } const dk = M.idx * 10 + M.drives; if (dk !== driveKey) { driveKey = dk; driveTxt = M.ot ? 'OVERTIME' : `DRIVE ${(M.idx >> 1) + 1} OF ${M.drives}`; }
  const y = scoreboard(G.names, [TEAMS[0].col, TEAMS[1].col], M.score, downTxt, M.off, driveTxt); if (M.phase === 'call') cards(M); if (M.phase === 'kick') kickMeter(M);
  if (G.banner) Art.banner(ctx, W, H, G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 4, 0, 1), M.phase === 'call' ? 0.27 : 0.32); else if (G.help) Art.prompt(ctx, W, G.help, y + 26);
}
