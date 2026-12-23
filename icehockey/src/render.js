// render.js: a night game in a full arena, on the 3D stage. The camera hangs over the near stand and skates along with the puck. Stage y is minus the game's y
const Fx = Object.assign(puffs3(110), { grav: 5 });
let S3 = null; const cutBuf = { list: [], i: 0 };
// the boards' outline, counter-clockwise, d metres outside the ice line
const RINK = (d = 0) => Geo.rrect((HX + d) * 2, (HY + d) * 2, CR + d, 14);
function buildScene() {
  const G = Geo, S = Stage, put = Place.still, M = o => S.mat(o);
  S.scene({
    box: [-HX - 8, -HY - 7, 0, HX + 8, HY + 9, 7], sun: [-0.25, -0.18, 1], sunC: '#f2f6ff', sunI: 2.7, soft: 2.6, sky: '#20264e', hor: '#141a3c', gnd: '#6a86b8', amb: 0.72, back: '#070a1c',
    boxes: [[[0, 0.55, 1], 1.5, 0.12, '#f4f8ff', 3], [[0, 0.15, 1], 1.5, 0.1, '#f4f8ff', 2.6], [[0, 1, 0.42], 2.2, 0.1, '#5aa2ff', 1]],
    lamps: [[-HX - 1, 5, 4, 9, '#ff3a5a', 1.6], [HX + 1, 5, 4, 9, '#2f8fe8', 2]], mirror: 0, ao: 0.6, aoR: 0.5, aoH: 1.6, bloom: 0.16, vig: 0.4, con: 1.06, sat: 1.1, fog: ['#0a0e26', 34, 90],
  });
  Place.floor('ice', 0, 0, { shape: RINK(0.05), col: '#f2f8ff' });
  const clip = x => Math.abs(x) <= HX - CR ? HY : HY - CR + Math.sqrt(Math.max(0, CR * CR - (Math.abs(x) - HX + CR) ** 2)), red = M({ col: '#d8303f', rough: 0.14, clear: 0.9, mirror: 0.4, cast: 0 }), blue = M({ col: '#2560c8', rough: 0.14, clear: 0.9, mirror: 0.4, cast: 0 }), pale = M({ col: '#8cc4f4', rough: 0.14, clear: 0.9, mirror: 0.45, cast: 0 });
  const C = Place.lines(0.003); for (const q of [-1, 1]) C.disc(q * GX, 0, 2.1, q > 0 ? Math.PI / 2 : -Math.PI / 2, q > 0 ? Math.PI * 1.5 : Math.PI / 2); C.done(pale);
  const R = Place.lines(0.005), B = Place.lines(0.006); R.line(0, -HY, 0, HY, 0.3); B.dash(0, -HY + 0.4, 0, HY, 0.09, 0.4, 0.5); B.ring(0, 0, 3.4, 0.09); B.disc(0, 0, 0.22);
  for (const q of [-1, 1]) { R.line(q * GX, -clip(GX), q * GX, clip(GX), 0.08); R.arc(q * GX, 0, 2.1, q > 0 ? Math.PI / 2 : -Math.PI / 2, q > 0 ? Math.PI * 1.5 : Math.PI / 2, 0.07); B.line(q * 6.8, -HY, q * 6.8, HY, 0.32); for (const v of [-5.6, 5.6]) { R.ring(q * 13.6, v, 3, 0.07); R.disc(q * 13.6, v, 0.3); R.disc(q * 5.2, v, 0.26); for (const a of [-1, 1]) for (const b of [-1, 1]) { R.line(q * 13.6 + a * 0.6, v + b * 0.25, q * 13.6 + a * 1.5, v + b * 0.25, 0.06); R.line(q * 13.6 + a * 0.6, v + b * 0.25, q * 13.6 + a * 0.6, v + b * 0.95, 0.06); } } }
  R.done(red); B.done(blue);
  Place.decal((g, w, h) => { g.translate(w / 2, h / 2); g.globalAlpha = 0.85; g.strokeStyle = '#16245a'; g.lineWidth = h * 0.03; g.fillStyle = '#16245a'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.moveTo(0, 0); g.lineTo(Math.cos(a) * h * 0.4, Math.sin(a) * h * 0.4); for (const b of [0.55, 0.78]) for (const e of [-1, 1]) { g.moveTo(Math.cos(a) * h * 0.4 * b, Math.sin(a) * h * 0.4 * b); g.lineTo(Math.cos(a) * h * 0.4 * b + Math.cos(a + e * 0.8) * h * 0.1, Math.sin(a) * h * 0.4 * b + Math.sin(a + e * 0.8) * h * 0.1); } } g.stroke(); }, 5, 5, { y: 0, z: 0.004, px: 512, mat: { rough: 0.14, clear: 0.9, mirror: 0.4 } });
  // boards: white panels, a yellow kick strip, a blue rail, glass above. The near half is glass and rail only, so the puck is never hidden
  const ring = RINK(), n = ring.length, far = [], near = []; for (let i = 0; i < n; i++) (ring[i][1] > -0.01 ? far : near).push(ring[i]); far.unshift([HX, 0]); far.push([-HX, 0]); near.unshift([-HX, 0]); near.push([HX, 0]);
  const white = M({ col: '#f3f4fb', rough: 0.3, clear: 0.8 }), kick = M({ col: '#ffc62e', rough: 0.35, clear: 0.7 }), rail = M({ col: '#1c3f9a', rough: 0.3, clear: 0.8 }), glass = M({ col: '#bfe2ff', rough: 0.06, blend: 1, cast: 0, two: 1, spec: 1.4 }), post = M({ col: '#c8d2e6', metal: 0.8, rough: 0.3 });
  const ADS = ['ICE HOCKEY', 'CLAUDE SPORTS', 'THE RESORT', 'FACE OFF', 'NIGHT SHIFT'], AC = ['#c02238', '#1c3f9a', '#0d7a78', '#5a2f9a', '#1b1e3a'];
  Place.boards(far, 0.72, (g, w, h) => { g.fillStyle = '#f6f7fd'; g.fillRect(0, 0, w, h); ADS.forEach((t, i) => { const x = i * w / 5; g.fillStyle = i % 2 ? AC[i] : '#f6f7fd'; g.fillRect(x + 4, 0, w / 5 - 8, h); g.fillStyle = i % 2 ? '#fff' : AC[i]; g.font = `italic 900 ${h * 0.56}px ${Art.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 10, h * 0.53, w / 5 - 40); }); }, { z: 0.22, len: 20, px: 2048, thick: 0.14 });
  put(G.sweep(far, [[0.02, 0.24], [-0.015, 0.22], [-0.015, 0.02], [0.02, 0]], false), kick); put(G.sweep(far, [[0.14, 0.93], [0.14, 1.04], [-0.02, 1.04], [-0.02, 0.93]], false), rail);
  put(G.sweep(near, [[0.12, 0], [0.12, 1.02], [0, 1.02], [0, 0]], false), M({ col: '#2a3470', rough: 0.4, blend: 1, cast: 0, two: 1 }), [[X.at(0, 0, 0).copy(), '#3a4a9a', -0.62]]); put(G.sweep(near, [[0.12, 0.98], [0.12, 1.07], [-0.02, 1.07], [-0.02, 0.98]], false), white);
  for (const p of [far, near]) put(G.sweep(p, [[0.05, 1.04], [0.05, 2.5]], false), glass, [[X.at(0, 0, 0).copy(), '#ffffff', p === near ? -0.95 : -0.88]]); const posts = []; for (let i = 0; i < far.length - 1; i++) { const l = Math.hypot(far[i + 1][0] - far[i][0], far[i + 1][1] - far[i][1]), k = Math.max(1, Math.round(l / 2.4)); for (let j = 0; j < k; j++) if (l > 1 || i % 4 === 0) posts.push([far[i][0] + (far[i + 1][0] - far[i][0]) * j / k, far[i][1] + (far[i + 1][1] - far[i][1]) * j / k, 1.04]); } put(G.move(G.box(0.05, 0.05, 1.5, 0.01, 1), X.at(0, 0, 0.75).copy()), post, posts);
  put(G.sweep(far, [[0.03, 2.5], [0.07, 2.5], [0.07, 2.54], [0.03, 2.54], [0.03, 2.5]], false), post);
  // the stands: a bowl round the far side and both ends. The fans wear their team's colours at its own end
  const out = RINK(1.4).filter(p => p[1] > -3.5); out.sort((a, b) => Math.atan2(a[1] + 4, a[0]) - Math.atan2(b[1] + 4, b[0])); Place.bowl(out, { rows: 11, z0: 1.25, rise: 0.46, run: 0.82, col: '#20264c', seat: '#24408c', aisle: 7, cols: ['#e23a48', '#f7f3ea', '#2f8fe8', '#ffd23f', '#2a2f5a', '#9fd0ff', '#b8202e'], seed: 5, wallCol: '#10142e' });
  put(G.grid(90, 60), M({ col: '#141833', rough: 0.9 }), [[0, 0, -0.03]]);
  // a ribbon of light on the parapet, and lamps over the ice
  S3 = { shaft: M({ rough: 0.4, clear: 0.4 }), ball: S.mesh(G.ball(16)), puck: S.mesh(G.lathe([[0, -0.045], [0.14, -0.045], [0.15, -0.035], [0.15, 0.035], [0.14, 0.045], [0, 0.045]], 28)), rub: M({ col: '#17131f', rough: 0.45, clear: 0.2 }), scr: Place.screen(8.4, 2.1, 1024, { glow: 0.45 }), pipe: M({ col: '#e02a3a', rough: 0.25, clear: 1 }), lit: M({ col: '#ff2a3a', flat: 1, glow: 2, cast: 0 }) };
  S3.scr.show([X.at(0, HY + 6.2, 6.4).rx(1.15).copy()]); put(G.box(8.8, 0.3, 2.5, 0.08), M({ col: '#0c1024', rough: 0.4, clear: 0.6 }), [[X.at(0, HY + 6.42, 6.42).rx(1.15 - Math.PI / 2).copy()]]);
  Place.lamps([-14, -7, 0, 7, 14].flatMap(x => [[x, 5, 11.5], [x, -2, 11.5]]), { w: 2.6, d: 0.8 });
  // the nets: red pipes, white cord
  const cord = M({ tex: S.tex(256, 256, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 9; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, w); g.moveTo(0, i * w / 4); g.lineTo(w, i * w / 4); g.stroke(); } }, null, { clear: 1 }), blend: 1, cast: 0, two: 1, rough: 0.8 });
  for (const s of [-1, 1]) {
    const g0 = s * GX, bk = g0 + s * GD, tp = g0 + s * GD * 0.5, q = (a, b, c, d) => { const g = G.make(), U = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 2.2, V = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) * 2.2; [a, b, c, d].forEach((p, i) => G.vert(g, ...p, 0, 0, 1, i === 1 || i === 2 ? U : 0, i > 1 ? V : 0)); g.i.push(0, 1, 2, 0, 2, 3); G.smooth(g); put(g, cord); };
    q([tp, -GW, GH], [tp, GW, GH], [bk, GW, 0], [bk, -GW, 0]); q([g0, -GW, GH], [g0, GW, GH], [tp, GW, GH], [tp, -GW, GH]); for (const v of [-GW, GW]) q([g0, v, 0], [bk, v, 0], [tp, v, GH], [g0, v, GH]);
    put(G.tube([[g0, -GW, 0], [g0, -GW, GH - 0.08], [g0, -GW + 0.08, GH], [g0, GW - 0.08, GH], [g0, GW, GH - 0.08], [g0, GW, 0]], 0.055, 12), S3.pipe); put(G.tube([[g0, -GW, 0.04], [bk, -GW, 0.04], [bk, GW, 0.04], [g0, GW, 0.04]], 0.04, 8), white); for (const v of [-GW, GW]) put(G.tube([[g0, v, GH], [tp, v, GH], [bk, v, 0.04]], 0.03, 8), white);
    put(G.join([G.tube([[0, 0, 0], [0, 0, 0.4]], 0.05, 8)]), post, [[s * (HX + 0.1), 0, 2.5]]);
  }
}
// skates cut the ice: short scratches that stay for a while
function cut(P) { const L = cutBuf.list, q = L.length < 160 ? L[L.push(new Float32Array(5)) - 1] : L[cutBuf.i++ % 160]; q[0] = P.x; q[1] = -P.y; q[2] = Math.atan2(-P.vy, P.vx) || 0; q[3] = 0.35 + Math.random() * 0.5; q[4] = Eye.t; }

// ---------- skaters
const FACES = [['short', 0, 1], ['pony', 2, 3], ['curls', 3, 2], ['short', 4, 0], ['bun', 1, 0], ['short', 2, 2], ['long', 0, 4], ['short', 3, 1]], NUMS = ['9', '17', '4', '30', '88', '7', '21', '1'];
const FIG = FACES.map(([style, s, h], i) => { const T = TEAMS[i >> 2], gk = i % 4 === 3, f = Art.person({ skin: Art.SKIN[s], hair: Art.HAIR[h], style }, { shirt: T.col, arm: T.col, shorts: T.dark, sock: T.col, shoe: '#2b2438', trim: T.trim, num: NUMS[i], numCol: '#fff', glove: T.dark, second: T.trim, pat: gk ? '' : 'hoops', sleeve: 0.98, long: true, pads: !gk || 1, glove: 'boxy', gloveCol: T.dark, hat: gk ? 'helmet' : 'visor', hatCol: gk ? '#f4f1ff' : T.dark, hatTrim: gk ? '#c9c2dc' : 0 }, 1.42); f.bl = [0, 0, 0]; f.tool3 = gk ? padTool : stickTool; f.gk = gk; f.col = T; return f; });
const pose = new Float32Array(20), setPose = (...a) => { for (let i = 0; i < 20; i++) pose[i] = a[i] || 0; };
// the stick: from the butt above the right hand down to the blade, wherever the blade is
function stickTool(f) {
  const J = f.J, B = f.bl, hx = J[33], hy = J[34], hz = J[35], w = f.gk ? 1.5 : 1, c = Math.cos(f.h + 0.25), s = Math.sin(f.h + 0.25);
  Stage.limb(S3.shaft, hx + (hx - B[0]) * 0.28, hy + (hy - B[1]) * 0.28, hz + (hz - B[2]) * 0.28, 0.022, B[0], B[1], B[2] + 0.07, 0.022 * w, '#2a2140'); Stage.limb(S3.shaft, hx, hy, hz, 0.026, hx + (hx - B[0]) * 0.28, hy + (hy - B[1]) * 0.28, hz + (hz - B[2]) * 0.28, 0.026, '#f4f1ff');
  Stage.limb(S3.shaft, B[0], B[1], B[2] + 0.06, 0.055 * w, B[0] + c * 0.32, B[1] + s * 0.32, B[2] + 0.05, 0.05 * w, '#f4f1ff', 0.35, -s, c, 0);
}
// pads, blocker and catching glove of a keeper
function padTool(f) { stickTool(f); const J = f.J; for (const n of [0, 1]) { const k = n * 3 + 3, a = n * 3 + 6; Stage.limb(Cast.mats.hard, J[k], J[k + 1], J[k + 2] + 0.12, 0.15, J[a], J[a + 1], J[a + 2] + 0.02, 0.15, '#f4f1ff', 0.62, f.fx, f.fy, 0); Stage.limb(Cast.mats.hard, J[k] + f.fx * 0.045, J[k + 1] + f.fy * 0.045, J[k + 2] + 0.1, 0.12, J[a] + f.fx * 0.045, J[a + 1] + f.fy * 0.045, J[a + 2] + 0.04, 0.12, f.col.col, 0.62, f.fx, f.fy, 0); } Stage.put(S3.ball, Cast.mats.hard, J[24], J[25], J[26], 0.15, 0, '#8a4a2a'); }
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
  f.tilt += (tilt - f.tilt) * Math.min(1, dt * 9); f.ex = p.x; f.ey = -p.y; f.pose = pose; f.mood = done ? (P.team === M.goalT ? 1 : 3) : P.charge >= 0 || P.lunge > 0 ? 2 : 0; Art.solve(f, dt, rate);
  let x = P.x + c * bx - s * bs, y = P.y + s * bx + c * bs; if (p.own === P && !P.gk && P.charge < 0) { x = lerp(p.ox, p.x, a) - c * 0.12; y = lerp(p.oy, p.y, a) - s * 0.12; }
  const B = f.bl, e = Math.min(1, dt * (p.own === P ? 60 : 24)) || 1; B[0] += (x - B[0]) * e; B[1] += (-y - B[1]) * e; B[2] += (bz - B[2]) * e;
}
// ---------- the frame
function camera(M, dt, snap) {
  const p = M.puck, tall = H > W, w = tall ? 13 : 26, pitch = tall ? 0.9 : 0.55, fov = 26, d = Math.max(Eye.dist(w, 12.5, pitch, fov), 20), lim = Math.max(0, HX - w * 0.36), g = M.phase === 'goal';
  if (UI.screen === 'title') { const t = Eye.t * 0.1; Eye.shot({ x: clamp(p.x * 0.6, -9, 9), y: -1, z: 1.2, d: 15, pitch: 0.2 + 0.03 * Math.sin(t), yaw: -0.5 + 0.2 * Math.sin(t), fov: 40, ease: 1.2, sx: tall ? 0 : 0.25, sy: -0.05 }, dt || 0.001, snap); return; }
  Eye.shot({ x: clamp(p.x + clamp(p.vx, -14, 14) * 0.2, -lim, lim), y: -p.y * 0.4 + 0.5, z: 0.8, d: g ? d * 0.8 : d, pitch: g ? pitch * 0.85 : pitch, yaw: clamp(-p.x * 0.006, -0.12, 0.12), fov, ease: 3.6, slow: 1.4, sy: tall ? 0.08 : -0.02 }, dt, snap);
}
function drawScene(G, dt) {
  const M = G.m || G.demo, a = G.m ? G.st.alpha : UI.screen === 'title' ? G.st.alpha : 0, p = M.puck, S = Stage; camera(M, dt, G.fresh); G.fresh = false;
  S.cheer = M.phase === 'goal' ? 1 : Math.max(0, S.cheer - (dt || 0) * 0.8); if (dt && !SETTINGS.shake) Cam.sh = 0;
  for (let i = 0; i < 8; i++) { const P = M.sk[i], f = FIG[i]; poseSkater(M, P, f, dt || (G.first ? 1 : 0), a); if (dt && !P.gk && (P.stop > 0 && Math.random() < 0.6 || Math.abs(P.vx) + Math.abs(P.vy) > 7 && Math.random() < 0.06)) { cut(P); if (P.stop > 0) Fx.burst(P.x, P.y, 0.05, 2, 2.6, ['#ffffff', '#dcebff'], 1.8, 0.35); } Cast.draw(f); }
  G.first = false;
  for (const c of M.ctl) { const P = c.cur; if (P) S.ring(lerp(P.ox, P.x, a), -lerp(P.oy, P.y, a), 0.02, 0.62, 0.075, PCOL[c.n - 1], 0.95); }
  for (const q of cutBuf.list) { const t = Eye.t - q[4]; if (t < 14) { CUT[0] = q[0]; CUT[1] = q[1]; CUT[2] = 0.008; CUT[3] = q[0] + Math.cos(q[2]) * q[3]; CUT[4] = q[1] + Math.sin(q[2]) * q[3]; CUT[5] = 0.008; S.ribbon(CUT, 2, 0.035, '#ffffff', 0.5 * (1 - t / 14)); } }
  const x = lerp(p.ox, p.x, a), y = -lerp(p.oy, p.y, a), z = lerp(p.oz, p.z, a), v = Math.hypot(p.vx, p.vy); S.put(S3.puck, S3.rub, x, y, z + 0.05, 1.12);
  if (dt) { TR.copyWithin(0, 3); TR[27] = x; TR[28] = y; TR[29] = z + 0.05; TR.n = p.own || M.phase === 'face' ? Math.max(0, TR.n - 1) : Math.min(10, TR.n + 1); } if (TR.n > 1 && v > 7) S.ribbon(TR.subarray(30 - TR.n * 3), TR.n, 0.13, p.shot && p.shot.one ? '#ffae2e' : '#4a7ae0', 0.7);
  if (M.phase === 'goal') { const s = M.goalT ? -1 : 1, on = (M.pt * 5 | 0) % 2 === 0; S.put(S3.ball, on ? S3.lit : S3.pipe, s * (HX + 0.1), 0, 2.98, 0.17); if (on) S.spark(s * (HX + 0.1), 0, 3, 2.4, '#ff2a3a', 0.9); }
  const live = G.m, cl = live ? clockText(M) : ''; S3.scr.paint([M.score[0], M.score[1], cl, live ? 1 : 0, M.phase === 'goal'].join(), (g, w, h) => { g.fillStyle = '#050716'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; if (!live) { g.fillStyle = '#9fd0ff'; g.font = `italic 900 ${h * 0.5}px ${Art.FONT}`; g.fillText('ICE HOCKEY', w / 2, h * 0.54, w * 0.9); return; } for (const t of [0, 1]) { g.fillStyle = TEAMS[t].col; g.fillRect(t ? w * 0.7 : 0, 0, w * 0.3, h); g.fillStyle = '#fff'; g.font = `900 ${h * 0.72}px ${Art.FONT}`; g.fillText(M.score[t], t ? w * 0.85 : w * 0.15, h * 0.54); } g.fillStyle = M.phase === 'goal' ? '#ffd23f' : '#e8f2ff'; g.font = `800 ${h * 0.42}px ${Art.FONT}`; g.fillText(M.phase === 'goal' ? 'GOAL' : cl, w / 2, h * 0.54, w * 0.36); });
  Fx.draw3();
}
const CUT = new Float32Array(6), TR = Object.assign(new Float32Array(30), { n: 0 });
function clockText(M) { const s = Math.ceil(M.ot ? M.t : M.clock); if (s !== clockN) { clockN = s; clockS = M.ot ? 'OT' : (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); } return clockS; }
let clockN = -1, clockS = '';
function hud(G) {
  const M = G.m, k = Cam.k, a = G.st.alpha, two = M.ctl.length > 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue; const x = lerp(P.ox, P.x, a), y = lerp(P.oy, P.y, a); proj(x, y, 2.9); marker(c, PT[0], PT[1], M.t, two);
    if (M.puck.own === P && P.charge < 0 && M.phase === 'play') { const Q = M.target(P, c.in.x, c.in.y); if (Q) { Stage.ring(Q.x, -Q.y, 0.02, 0.5, 0.05, '#ffffff', 0.9); Stage.ring(Q.x, -Q.y, 0.02, 0.34, 0.03, PCOL[c.n - 1], 0.9); } }
    if (P.charge >= 0) { proj(x, y, 2.9); const w = Math.max(44, k * 1.5), X = PT[0] - w / 2, Y = PT[1] - 30; Art.plate(ctx, X - 3, Y - 3, w + 6, 13, '', 6); ctx.fillStyle = P.charge > 0.85 ? '#ff5a5a' : P.charge > 0.45 ? '#ffd23f' : '#7cf25a'; ctx.fillRect(X, Y, w * Math.max(0.04, P.charge), 7); }
  }
  clockText(M);
  const y = scoreboard(G.names, [TEAMS[0].col, TEAMS[1].col], M.score, clockS, -1, M.ot ? 'NEXT GOAL WINS' : PERIOD[M.period - 1]);
  if (G.banner) Art.banner(ctx, W, H, G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 4, 0, 1)); else if (G.help) Art.prompt(ctx, W, G.help, y + 26);
}
const PERIOD = ['1ST PERIOD', '2ND PERIOD', '3RD PERIOD'];
