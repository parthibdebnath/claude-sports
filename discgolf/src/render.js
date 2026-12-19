// render.js: the hole (drawn once into an offscreen canvas), the camera, discs, basket, guide and HUD. Everything is drawn in code
// The camera turns so the throw's direction points up the screen. Height z is drawn as a lift up the screen by z * s * HZ

let cv, ctx, W = 0, H = 0, DPR = 1, art = null, actx = null, artLo = null;
const LO = 3;                       // the small copy of the art is this many times smaller, for zoomed-out views
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and dirToWorld()
const HZ = 0.6;                     // screen lift per metre of height, as a share of the map scale
const View = {
  cx: 0, cy: 0, s: 6, ang: -Math.PI / 2, sy: 0, tcx: 0, tcy: 0, ts: 6, tang: -Math.PI / 2, tsy: 0,
  a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, moving: false, dirty: true, snap: true, artId: -1, ax0: 0, ay0: 0, ppm: 1,
};

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); art = document.createElement('canvas'); actx = art.getContext('2d'); artLo = document.createElement('canvas');
  resize(); addEventListener('resize', resize);
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; View.snap = true; View.dirty = true; }
function proj(x, y) { PX = View.a * x + View.c * y + View.e; PY = View.b * x + View.d * y + View.f; }
// a screen vector turned into a vector on the map
function dirToWorld(dx, dy) {
  const det = View.a * View.d - View.b * View.c;
  WX = (View.d * dx - View.c * dy) / det; WY = (-View.b * dx + View.a * dy) / det;
}
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);
const wrapA = a => a - TAU * Math.round(a / TAU);
const compactUI = () => W < 700;

// ---------- camera
// aim: the lie at the bottom, the basket at the top. fly: follows the disc. basket: close on the basket
function camTarget(G) {
  const h = G.h, ph = G.phase, d = G.disc, compact = compactUI();
  const top = compact ? 96 : 70, bot = compact ? 120 : 84, ah = Math.max(80, H - top - bot);
  let lx = h.tee[0], ly = h.tee[1];
  if (G.players.length && G.P) { lx = G.P.x; ly = G.P.y; }
  if (ph === 'caught' || ph === 'holeend') {
    View.tcx = h.bx; View.tcy = h.by; View.ts = clamp(Math.min(W, H) / 16, 8, 30); View.tsy = H * 0.5; return;
  }
  if (ph === 'fly' || ph === 'settle' || ph === 'water' || ph === 'ob' || ph === 'pick') {
    View.tcx = d.x + d.vx * 0.35; View.tcy = d.y + d.vy * 0.35; View.tsy = H * 0.55;
    View.ts = clamp(Math.min(W, H) / 38, 5, 14); return;
  }
  // aiming, the CPU lining up, the hole intro and the menu backdrop
  const dist = Math.hypot(h.bx - lx, h.by - ly), dir = Math.atan2(h.by - ly, h.bx - lx);
  View.tang = dir; View.tcx = (lx + h.bx) / 2; View.tcy = (ly + h.by) / 2; View.tsy = top + ah / 2;
  View.ts = clamp(Math.min(ah / (dist + 12), W / 18), 1.6, 30);
}
// eases the view toward its target. Returns true while it still moves
function camera(dt, G) {
  camTarget(G);
  const V = View, k = V.snap ? 1 : 1 - Math.exp(-dt * (G.phase === 'fly' ? 6 : 3.5));
  const da = wrapA(V.tang - V.ang), ls = Math.log(V.ts / V.s);
  V.moving = !V.snap && (Math.abs(da) > 0.002 || Math.abs(ls) > 0.004 || Math.hypot(V.tcx - V.cx, V.tcy - V.cy) * V.s > 0.6 || Math.abs(V.tsy - V.sy) > 0.6);
  V.ang += da * k; V.s *= Math.exp(ls * k); V.cx += (V.tcx - V.cx) * k; V.cy += (V.tcy - V.cy) * k; V.sy += (V.tsy - V.sy) * k;
  V.snap = false;
  const ux = Math.cos(V.ang), uy = Math.sin(V.ang), s = V.s;
  V.a = -s * uy; V.b = -s * ux; V.c = s * ux; V.d = -s * uy;
  V.e = W / 2 - (V.a * V.cx + V.c * V.cy); V.f = V.sy - (V.b * V.cx + V.d * V.cy);
  return V.moving;
}

// ---------- the static art: rough, fairways, water, roads, stakes, tee pad, bushes and pines, in map metres
function polyPath(g, P) { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
function pine(g, x, y, r, rot, young, rnd) {
  if (young) {
    g.fillStyle = '#4f9a45'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = '#6dbb58'; g.beginPath(); g.arc(x - r * 0.18, y - r * 0.2, r * 0.68, 0, TAU); g.fill();
    g.fillStyle = '#8fd36f'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.3, 0, TAU); g.fill();
    return;
  }
  const layers = [[1, '#18452a'], [0.68, '#245f37'], [0.36, '#337a46']];
  layers.forEach(([k, col], li) => {
    const n = 9, ro = r * k, ri = ro * 0.7, a0 = rot + li * 0.33;
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? ri : ro * (0.92 + rnd() * 0.08), a = a0 + i * Math.PI / n; i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  });
  g.fillStyle = '#4a3523'; g.beginPath(); g.arc(x, y, Math.max(0.12, r * 0.08), 0, TAU); g.fill();
}
function buildArt(h) {
  const M = 14, aw = h.w + 2 * M, ah = h.hgt + 2 * M, ppm = Math.min(16, 2048 / Math.max(aw, ah)), def = h.def;
  art.width = Math.ceil(aw * ppm); art.height = Math.ceil(ah * ppm);
  const g = actx; g.setTransform(ppm, 0, 0, ppm, M * ppm, M * ppm); g.lineJoin = 'round';
  let seed = h.id * 4813 + 77; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // forest floor beyond the stakes, then the rough
  g.fillStyle = '#21472b'; g.fillRect(-M, -M, aw, ah);
  g.fillStyle = '#4f9445'; g.fillRect(0, 0, h.w, h.hgt);
  for (let i = 0; i < h.w * h.hgt / 6; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(20,60,20,0.18)' : 'rgba(170,220,120,0.12)'; g.fillRect(rnd() * h.w, rnd() * h.hgt, 0.25 + rnd() * 0.4, 0.25 + rnd() * 0.4); }
  // fairways with mowing bands along the hole
  const dir = Math.atan2(h.by - h.tee[1], h.bx - h.tee[0]);
  for (const P of def.fair || []) { polyPath(g, P); g.fillStyle = '#76bf5b'; g.fill(); }
  g.save(); g.beginPath(); for (const P of def.fair || []) P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.clip();
  g.translate(h.w / 2, h.hgt / 2); g.rotate(dir); g.fillStyle = 'rgba(255,255,255,0.06)';
  const span = h.w + h.hgt; for (let x = -span; x < span; x += 8) g.fillRect(x, -span, 4, span * 2);
  g.restore();
  // roads out of bounds
  for (const P of def.ob || []) {
    polyPath(g, P); g.fillStyle = '#6b675f'; g.fill();
    const z = mkZone(P), my = (z.miny + z.maxy) / 2;
    g.strokeStyle = 'rgba(255,220,120,0.7)'; g.lineWidth = 0.18; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(z.minx, my); g.lineTo(z.maxx, my); g.stroke(); g.setLineDash([]);
    polyPath(g, P); g.strokeStyle = '#f4f4f4'; g.lineWidth = 0.2; g.stroke();
  }
  // water, then dry islands on it
  for (const P of def.water || []) {
    const z = mkZone(P), wg = g.createLinearGradient(0, z.miny, 0, z.maxy); wg.addColorStop(0, '#3c9be0'); wg.addColorStop(1, '#1d5ea6');
    polyPath(g, P); g.fillStyle = wg; g.fill();
    g.save(); polyPath(g, P); g.clip(); g.strokeStyle = 'rgba(190,230,255,0.35)'; g.lineWidth = 0.12;
    for (let y = z.miny + 1; y < z.maxy; y += 2.2) for (let x = z.minx + 1 + (Math.round(y) % 2) * 1.6; x < z.maxx; x += 3.4) { g.beginPath(); g.arc(x, y, 0.8, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    g.restore(); polyPath(g, P); g.strokeStyle = '#d8c58c'; g.lineWidth = 0.5; g.stroke();
  }
  for (const P of def.land || []) { polyPath(g, P); g.fillStyle = '#76bf5b'; g.fill(); g.strokeStyle = '#d8c58c'; g.lineWidth = 0.4; g.stroke(); }
  // the stakes along the map edge
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.14; g.strokeRect(0, 0, h.w, h.hgt);
  g.fillStyle = '#ffffff';
  for (let x = 0; x <= h.w; x += 5) { g.fillRect(x - 0.15, -0.15, 0.3, 0.3); g.fillRect(x - 0.15, h.hgt - 0.15, 0.3, 0.3); }
  for (let y = 0; y <= h.hgt; y += 5) { g.fillRect(-0.15, y - 0.15, 0.3, 0.3); g.fillRect(h.w - 0.15, y - 0.15, 0.3, 0.3); }
  // tee pad, pointing down the hole, with the hole number
  const aim = def.aim || def.basket, ta = Math.atan2(aim[1] - h.tee[1], aim[0] - h.tee[0]);
  g.save(); g.translate(h.tee[0], h.tee[1]); g.rotate(ta);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-3.3, -0.9, 5, 2); g.fillStyle = '#d2c9b4'; g.fillRect(-3.5, -1.1, 5, 2);
  g.strokeStyle = '#8c8370'; g.lineWidth = 0.12; g.strokeRect(-3.5, -1.1, 5, 2);
  g.rotate(Math.PI / 2); g.fillStyle = '#6b604c'; g.font = `800 1.3px Rubik, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(h.id + 1), 0, 2.2);
  g.restore();
  // the basket's pad (the basket itself stands up the screen, so it is drawn live)
  g.fillStyle = 'rgba(210,201,180,0.75)'; g.beginPath(); g.arc(h.bx, h.by, 1.3, 0, TAU); g.fill();
  // decorative pines beyond the stakes. They are not obstacles: anything out there is out of bounds already
  const deco = [];
  for (let i = 0; i < (aw * ah - h.w * h.hgt) / 26; i++) {
    const x = -M + rnd() * aw, y = -M + rnd() * ah;
    if (x > -1.5 && x < h.w + 1.5 && y > -1.5 && y < h.hgt + 1.5) continue;
    deco.push([x, y, 1.8 + rnd() * 1.2, TREE_H, 0]);
  }
  const all = deco.slice(); for (let i = 0; i < h.no; i++) { const q = i * 5; all.push([h.ox[q], h.ox[q + 1], h.ox[q + 2], h.ox[q + 3], h.ox[q + 4]]); }
  // shadows first, so no canopy is darkened by its neighbour's shadow
  g.fillStyle = 'rgba(0,0,0,0.26)';
  for (const [x, y, r, ht, soft] of all) { const k = soft ? 0.25 : ht < 6 ? 0.45 : 0.75; g.beginPath(); g.ellipse(x + r * k * 0.6, y + r * k, r * 0.95, r * 0.8, 0, 0, TAU); g.fill(); }
  for (const [x, y, r, ht, soft] of all) {
    if (soft) {
      g.fillStyle = '#2d6a31'; for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(); g.beginPath(); g.arc(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, r * 0.7, 0, TAU); g.fill(); }
      g.fillStyle = '#3f8a3e'; g.beginPath(); g.arc(x - r * 0.15, y - r * 0.15, r * 0.45, 0, TAU); g.fill();
      g.fillStyle = '#e9e36a'; for (let k = 0; k < 4; k++) g.fillRect(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, 0.15, 0.15);
    } else pine(g, x, y, r, rnd() * TAU, ht < 6, rnd);
  }
  // a small copy: drawing the big one far scaled down costs a phone several times more than drawing this
  artLo.width = Math.ceil(art.width / LO); artLo.height = Math.ceil(art.height / LO);
  const lg = artLo.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(art, 0, 0, artLo.width, artLo.height);
  View.artId = h.id; View.ax0 = -M; View.ay0 = -M; View.ppm = ppm;
}

// ---------- the live scene: the art, then everything that moves
function drawScene(G) {
  const h = G.h, V = View;
  if (V.artId !== h.id) buildArt(h);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#183a22'; ctx.fillRect(0, 0, cv.width, cv.height);
  // the small copy when the screen shows fewer device pixels per metre than it has
  const lo = V.s * DPR < V.ppm / LO * 1.15, k = DPR / V.ppm * (lo ? art.width / artLo.width : 1);
  ctx.setTransform(V.a * k, V.b * k, V.c * k, V.d * k, DPR * (V.e + V.a * V.ax0 + V.c * V.ay0), DPR * (V.f + V.b * V.ax0 + V.d * V.ay0));
  ctx.drawImage(lo ? artLo : art, 0, 0);
  setScreen(ctx);
  const d = G.disc, playing = G.players.length > 0;
  for (let i = 0; i < G.players.length; i++) { const p = G.players[i]; if (i !== G.cur && !p.done && p.teed) drawDisc(p.x, p.y, 0, p.color, 0.7, 0, false); }
  // the live disc goes behind the basket when it is further up the screen
  proj(h.bx, h.by); const basketY = PY;
  const showDisc = playing && G.phase !== 'intro' && G.phase !== 'holeend' && d.state !== 1;
  proj(d.x, d.y); const behind = PY < basketY;
  if (playing && G.trN) drawTrail(G);
  if (playing && G.aiming() && SETTINGS.guide && (G.P.cpu < 0 || G.cpuS)) drawGuide(G.pv, G.pvN, SETTINGS.guide === 1);
  if (showDisc && behind) drawDisc(d.x, d.y, d.z, G.P.color, G.phase === 'water' ? 0.35 : 1, d.t * 0.18, true);
  drawBasket(h, playing && d.state === 1 && G.phase === 'caught' ? G.P.color : null);
  if (showDisc && !behind) drawDisc(d.x, d.y, d.z, G.P.color, G.phase === 'water' ? 0.35 : 1, d.t * 0.18, true);
}
// a disc: shadow on the ground, the disc lifted by its height, a stripe that spins in flight
function drawDisc(x, y, z, col, a, spin, big) {
  proj(x, y);
  const rd = Math.max(big ? 5 : 4, DR * View.s * 1.6) * (1 + z * 0.05), sy = PY - z * View.s * HZ;
  ctx.globalAlpha = a * 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(PX, PY, rd * 0.9, rd * 0.45, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(PX, sy, rd, rd * 0.75, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
  const c = Math.cos(spin), s = Math.sin(spin);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.moveTo(PX - c * rd * 0.6, sy - s * rd * 0.45); ctx.lineTo(PX + c * rd * 0.6, sy + s * rd * 0.45); ctx.stroke();
  ctx.globalAlpha = 1;
}
// the basket stands up the screen whatever the camera's turn. It is drawn at least 12 px per metre so it stays visible zoomed out
function drawBasket(h, caughtCol) {
  proj(h.bx, h.by);
  // zk turns a height in metres into screen pixels above the base
  const u = Math.max(View.s, 12), x = PX, y = PY, zk = u * HZ;
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x + u * 0.25, y + u * 0.05, u * 0.4, u * 0.14, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8d939b'; ctx.lineWidth = Math.max(2, u * 0.06); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 1.45 * zk); ctx.stroke();
  // the tray, with a caught disc in it
  ctx.fillStyle = '#b9bfc7'; ctx.beginPath(); ctx.ellipse(x, y - 0.62 * zk, u * 0.34, u * 0.11, 0, 0, TAU); ctx.fill();
  if (caughtCol) { ctx.fillStyle = caughtCol; ctx.beginPath(); ctx.ellipse(x, y - 0.68 * zk, u * 0.16, u * 0.06, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#9aa1aa'; ctx.fillRect(x - u * 0.34, y - 0.62 * zk, u * 0.68, 0.22 * zk);
  // chains hang from the top band to the tray
  ctx.strokeStyle = '#e3e7ec'; ctx.lineWidth = Math.max(1, u * 0.025); ctx.beginPath();
  for (let i = -3; i <= 3; i++) { ctx.moveTo(x + i * u * 0.075, y - 1.36 * zk); ctx.lineTo(x + i * u * 0.05, y - 0.68 * zk); }
  ctx.stroke();
  ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.ellipse(x, y - 1.4 * zk, u * 0.3, u * 0.09, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd2a8'; ctx.lineWidth = 1; ctx.stroke();
}
// dots along the guide, lifted by height, spaced about 10 px apart on screen. short shows the first 40% of the flight
function drawGuide(pv, n, short) {
  const last = short ? Math.max(2, Math.ceil(n * 0.4)) : n;
  let acc = 99, lx = 0, ly = 0;
  ctx.fillStyle = '#fff8dc';
  for (let i = 0; i < last; i++) {
    proj(pv[i * 3], pv[i * 3 + 1]); const sx = PX, sy = PY - pv[i * 3 + 2] * View.s * HZ;
    if (i) acc += Math.hypot(sx - lx, sy - ly);
    lx = sx; ly = sy;
    if (acc < 10) continue;
    acc = 0; ctx.globalAlpha = 0.9 - 0.5 * i / last; ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!short && n > 1) {
    proj(pv[(n - 1) * 3], pv[(n - 1) * 3 + 1]);
    ctx.strokeStyle = 'rgba(255,248,220,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(PX, PY, 9, 5, 0, 0, TAU); ctx.stroke();
  }
}
// the flight so far: fading dots at the disc's height
function drawTrail(G) {
  const T = G.trail, n = G.trN, N = TRAIL_N;
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < n; k++) {
    const i = (G.trI - n + k + N) % N;
    proj(T[i * 3], T[i * 3 + 1]);
    ctx.globalAlpha = 0.08 + 0.4 * k / n; ctx.beginPath(); ctx.arc(PX, PY - T[i * 3 + 2] * View.s * HZ, 1.8, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function fitText(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
const FONT = 'Rubik, system-ui, sans-serif';
// one chip per player: colour, name, total vs par, throws on this hole
function drawChips(G) {
  const ps = G.players, n = ps.length, compact = compactUI(), gap = 6, ch = 40;
  const x0 = compact ? 10 : 150, area = compact ? W - 70 : W - 250, y = compact ? 30 : 8;
  const cw = Math.min(200, (area - (n - 1) * gap) / n), sx = x0 + (area - (cw * n + gap * (n - 1))) / 2;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const p = ps[i], x = sx + i * (cw + gap), cur = i === G.cur && G.phase !== 'over', ink = cur ? '#1a1030' : '#f3f7ee';
    ctx.fillStyle = cur ? 'rgba(255,210,63,0.96)' : 'rgba(14,34,20,0.84)'; rr(x, y, cw, ch, 10); ctx.fill();
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x + 12, y + 14, 5, 0, TAU); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(fitText(p.name, cw - 66), x + 22, y + 14);
    const t = cardTotal(p.card), played = p.card.some(v => v != null);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = cur ? '#3a3050' : '#a9c2a0';
    ctx.fillText(played ? `Total ${t} (${relText(t - cardPar(p.card))})` : 'Total -', x + 10, y + 29);
    ctx.textAlign = 'right'; ctx.font = `900 20px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(p.str ? String(p.str) : '·', x + cw - 10, y + 20);
  }
}
function drawHoleInfo(G, dist) {
  const h = G.h, compact = compactUI(), dtxt = dist == null ? '' : ` · ${Math.round(dist)} m`;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#eef6e6';
  if (compact) { ctx.font = `700 12px ${FONT}`; ctx.fillText(fitText(`Hole ${G.hole + 1}/${HOLE_COUNT} · ${h.name} · Par ${h.par}${dtxt}`, W - 70), 10, 14); }
  else {
    ctx.font = `800 13px ${FONT}`; ctx.fillText(`HOLE ${G.hole + 1} / ${HOLE_COUNT}`, 12, 16);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = '#a9c2a0'; ctx.fillText(fitText(`Par ${h.par} · Limit ${strokeLimit(h.par)}${dtxt}`, 132), 12, 32);
    ctx.fillText(fitText(h.name, 132), 12, 46);
  }
}
// the wind as an arrow turned with the camera, under the pause button
function drawWind(h) {
  const x = W - 38, y = compactUI() ? 104 : 88, sp = Math.hypot(h.wx, h.wy);
  ctx.fillStyle = 'rgba(14,34,20,0.84)'; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#eef6e6';
  if (sp < 0.2) { ctx.font = `700 11px ${FONT}`; ctx.fillText('Calm', x, y); return; }
  let sx = View.a * h.wx + View.c * h.wy, sy = View.b * h.wx + View.d * h.wy; const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l;
  ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - sx * 13, y - sy * 13); ctx.lineTo(x + sx * 13, y + sy * 13); ctx.stroke();
  ctx.fillStyle = '#9fe0ff'; ctx.beginPath(); ctx.moveTo(x + sx * 16, y + sy * 16); ctx.lineTo(x + sx * 6 - sy * 7, y + sy * 6 + sx * 7); ctx.lineTo(x + sx * 6 + sy * 7, y + sy * 6 - sx * 7); ctx.closePath(); ctx.fill();
  ctx.lineCap = 'butt';
  ctx.font = `700 11px ${FONT}`; ctx.fillStyle = '#eef6e6'; ctx.fillText(`${sp.toFixed(1)} m/s`, x, y + 36);
}
// mark (0 to 1, or -1 for none) is a white tick: the power to release at
function meter(x, y, w, hgt, v, label, col, mark = -1) {
  ctx.fillStyle = 'rgba(14,34,20,0.84)'; rr(x - 6, y - 22, w + 12, hgt + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = col; rr(x, y, Math.max(hgt, w * v), hgt, hgt / 2); ctx.fill();
  if (mark >= 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + w * mark - 1.5, y - 4, 3, hgt + 8); }
  ctx.fillStyle = '#f3f7ee'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
// curve from -1 (left) to 1 (right): a bar that grows from the middle
function curveMeter(x, y, w, hgt, c, putt) {
  ctx.fillStyle = 'rgba(14,34,20,0.84)'; rr(x - 6, y - 22, w + 12, hgt + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  const m = x + w / 2, e = m + c * w / 2;
  ctx.fillStyle = putt ? 'rgba(159,224,255,0.4)' : '#9fe0ff'; ctx.fillRect(Math.min(m, e), y, Math.max(2, Math.abs(e - m)), hgt);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(m - 1, y - 2, 2, hgt + 4);
  const lab = Math.abs(c) < 0.01 ? 'Straight' : `${c < 0 ? 'Left' : 'Right'} ${Math.round(Math.abs(c) * 100)}%`;
  ctx.fillStyle = '#f3f7ee'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(putt ? `Curve ${lab} (putt: little effect)` : `Curve ${lab}`, x, y - 11);
}
function banner(text, sub, t, col) {
  const a = clamp(t * 4, 0, 1), sc = 1 + Math.max(0, 0.25 - t) * 1.6;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.42); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.min(92, W / Math.max(6, text.length) * 1.5);
  ctx.font = `italic 900 ${fs}px ${FONT}`;
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#10251a'; ctx.strokeText(text, 0, 0);
  ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  if (sub) { ctx.font = `700 ${Math.max(14, fs * 0.28)}px ${FONT}`; ctx.lineWidth = 5; ctx.strokeText(sub, 0, fs * 0.72); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, fs * 0.72); }
  ctx.restore();
}
function prompt(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.min(W - 16, ctx.measureText(text).width + 28), y = H - 30;
  ctx.fillStyle = 'rgba(14,34,20,0.86)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#f3f7ee'; ctx.fillText(fitText(text, w - 20), W / 2, y);
}
function star(x, y, r1, r2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / 5; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}
// confetti for a good hole, and drops for a splash
const Confetti = {
  list: [],
  burst(n, cols, x = W / 2, y = H * 0.42) {
    if (this.list.length > 300) return;
    for (let i = 0; i < n; i++) this.list.push({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 840, vy: -120 - Math.random() * 400, r: 3 + Math.random() * 4, a: Math.random() * TAU, va: (Math.random() - 0.5) * 16, c: cols[i % cols.length], life: 1.2 + Math.random() * 0.8 });
  },
  draw(dt) {
    if (!this.list.length) return;
    for (const p of this.list) {
      p.vy += 700 * dt; p.vx *= 1 - 0.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.life -= dt;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = clamp(p.life, 0, 1);
      star(0, 0, p.r, p.r * 0.45); ctx.fill(); ctx.restore();
    }
    this.list = this.list.filter(p => p.life > 0 && p.y < H + 20);
  },
};
