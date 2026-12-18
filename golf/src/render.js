// render.js: the course (drawn once into an offscreen layer), moving parts, balls, aim guide and HUD. Everything is drawn in code
// The view is a flat top-down map. View holds a 2x3 matrix from metres to screen pixels, turned a quarter turn on tall screens

let cv, ctx, W = 0, H = 0, DPR = 1, layer = null, lctx = null;
let PX = 0, PY = 0, WX = 0, WY = 0; // last results of proj() and unproj() / dirToWorld()
const View = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, s: 1, key: '', dirty: true, mv: new Float64Array(13) };

function initView(c) {
  cv = c; ctx = cv.getContext('2d'); layer = document.createElement('canvas'); lctx = layer.getContext('2d');
  resize(); addEventListener('resize', resize);
}
function resize() {
  const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr;
  layer.width = cv.width; layer.height = cv.height;
  View.key = ''; View.dirty = true;
}
function proj(x, y) { PX = View.a * x + View.c * y + View.e; PY = View.b * x + View.d * y + View.f; }
function unproj(sx, sy) {
  const det = View.a * View.d - View.b * View.c, u = sx - View.e, v = sy - View.f;
  WX = (View.d * u - View.c * v) / det; WY = (-View.b * u + View.a * v) / det;
}
// a screen vector turned into a vector on the course
function dirToWorld(dx, dy) {
  const det = View.a * View.d - View.b * View.c;
  WX = (View.d * dx - View.c * dy) / det; WY = (-View.b * dx + View.a * dy) / det;
}
const setWorld = g => g.setTransform(DPR * View.a, DPR * View.b, DPR * View.c, DPR * View.d, DPR * View.e, DPR * View.f);
const setScreen = g => g.setTransform(DPR, 0, 0, DPR, 0, 0);

// fit the hole between the HUD above and the prompt below, turning it when that makes it bigger
function layout(h) {
  const compact = W < 700, top = compact ? 84 : 58, bot = compact ? 90 : 60, side = 14, [x0, y0, x1, y1] = h.bounds;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, aw = W - side * 2, ah = Math.max(60, H - top - bot);
  const s0 = Math.min(aw / bw, ah / bh), s1 = Math.min(aw / bh, ah / bw), rot = s1 > s0 * 1.0001;
  const s = Math.min(rot ? s1 : s0, 70), cx = side + aw / 2, cy = top + ah / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  View.s = s;
  if (!rot) { View.a = s; View.b = 0; View.c = 0; View.d = s; View.e = cx - mx * s; View.f = cy - my * s; }
  else { View.a = 0; View.b = s; View.c = -s; View.d = 0; View.e = cx + my * s; View.f = cy - mx * s; }
  View.mv = new Float64Array(Math.max(1, h.nr) * 13);
  View.key = h.id + '|' + W + '|' + H;
}

// ---------- the static layer: backdrop, fairway, walls, hazards, tee, cup and flag
function polyPath(g, P) { g.beginPath(); addPoly(g, P); }
function addPoly(g, P) { P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
function buildLayer(h) {
  const g = lctx, def = h.def, [x0, y0, x1, y1] = h.bounds;
  let seed = h.id * 7919 + 13; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  setScreen(g);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0e2d33'); bg.addColorStop(1, '#07161a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d6fff0';
  for (let i = 0; i < 90; i++) { g.globalAlpha = 0.06 + rnd() * 0.22; g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.5, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  setWorld(g); g.lineJoin = 'round';
  // the rough around the course
  polyPath(g, def.poly); g.strokeStyle = 'rgba(20,84,46,0.5)'; g.lineWidth = 2.4; g.stroke();
  // fairway with mowing stripes and a shade along the walls
  polyPath(g, def.poly); g.fillStyle = '#2f9a57'; g.fill();
  g.save(); polyPath(g, def.poly); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.055)'; for (let x = Math.floor(x0); x < x1; x += 2) g.fillRect(x, y0, 1, y1 - y0);
  polyPath(g, def.poly); g.strokeStyle = 'rgba(0,40,20,0.35)'; g.lineWidth = 0.9; g.stroke();
  // slopes: chevrons point the way the ball is pushed
  def.slopes && h.terrain.filter(z => z.kind === 3).forEach((z, k) => {
    polyPath(g, def.slopes[k].p); g.fillStyle = 'rgba(10,70,40,0.22)'; g.fill();
    const ang = Math.atan2(z.ay, z.ax); g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 0.07;
    for (let gx = z.minx + 0.6; gx < z.maxx; gx += 1.2) for (let gy = z.miny + 0.6; gy < z.maxy; gy += 1.2) {
      if (!inZone(z, gx, gy)) continue;
      g.save(); g.translate(gx, gy); g.rotate(ang); g.beginPath(); g.moveTo(-0.22, -0.2); g.lineTo(0.12, 0); g.lineTo(-0.22, 0.2); g.stroke(); g.restore();
    }
  });
  for (const P of def.sand || []) {
    polyPath(g, P); g.fillStyle = '#e3c47c'; g.fill();
    const z = mkZone(1, P);
    for (let i = 0; i < 70; i++) {
      const x = z.minx + rnd() * (z.maxx - z.minx), y = z.miny + rnd() * (z.maxy - z.miny); if (!inZone(z, x, y)) continue;
      g.fillStyle = rnd() < 0.5 ? '#c9a55c' : '#f4deaa'; g.beginPath(); g.arc(x, y, 0.025 + rnd() * 0.03, 0, TAU); g.fill();
    }
    polyPath(g, P); g.strokeStyle = 'rgba(120,80,20,0.55)'; g.lineWidth = 0.06; g.stroke();
  }
  for (const P of def.water || []) {
    const z = mkZone(2, P), wg = g.createLinearGradient(0, z.miny, 0, z.maxy); wg.addColorStop(0, '#3593e6'); wg.addColorStop(1, '#1b5aa8');
    polyPath(g, P); g.fillStyle = wg; g.fill();
    g.save(); polyPath(g, P); g.clip(); g.strokeStyle = 'rgba(180,225,255,0.4)'; g.lineWidth = 0.05;
    for (let y = z.miny + 0.4; y < z.maxy; y += 0.55) for (let x = z.minx + 0.3 + (Math.round(y * 2) % 2) * 0.5; x < z.maxx; x += 1.0) { g.beginPath(); g.arc(x, y, 0.22, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    g.restore();
    polyPath(g, P); g.strokeStyle = '#a5d8ff'; g.lineWidth = 0.07; g.stroke();
  }
  g.restore();
  if (def.bridge) {
    const [bx0, by0, bx1, by1] = def.bridge;
    g.fillStyle = '#a8763f'; g.fillRect(bx0 - 0.1, by0, bx1 - bx0 + 0.2, by1 - by0);
    g.strokeStyle = 'rgba(60,35,15,0.55)'; g.lineWidth = 0.04; g.beginPath();
    for (let x = bx0 + 0.3; x < bx1; x += 0.35) { g.moveTo(x, by0); g.lineTo(x, by1); }
    g.stroke(); g.strokeStyle = '#6b4a35'; g.lineWidth = 0.1; g.strokeRect(bx0 - 0.1, by0, bx1 - bx0 + 0.2, by1 - by0);
  }
  // solid islands and bumper posts, with a drop shadow
  for (const P of def.blocks || []) {
    g.save(); g.translate(0.12, 0.18); polyPath(g, P); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.restore();
    polyPath(g, P); g.fillStyle = '#9b7a5e'; g.fill(); g.strokeStyle = '#c9a57f'; g.lineWidth = 0.12; g.stroke();
  }
  for (const [x, y, r] of def.posts || []) {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x + 0.1, y + 0.15, r, 0, TAU); g.fill();
    const pg = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); pg.addColorStop(0, '#f6ead0'); pg.addColorStop(1, '#a58c62');
    g.fillStyle = pg; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // the outer wall: only the half outside the outline shows, so the ball touches its inner face
  g.save(); g.beginPath(); g.rect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6); addPoly(g, def.poly); g.clip('evenodd');
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
  polyPath(g, def.poly); g.strokeStyle = '#6b4a35'; g.lineWidth = 0.8; g.stroke();
  g.shadowColor = 'transparent';
  polyPath(g, def.poly); g.strokeStyle = '#c28f5c'; g.lineWidth = 0.45; g.stroke();
  polyPath(g, def.poly); g.strokeStyle = '#e8bd8a'; g.lineWidth = 0.12; g.stroke();
  g.restore();
  // tee and cup
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.arc(h.tee[0], h.tee[1], 0.5, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.04; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.arc(h.cx, h.cy, 0.9, 0, TAU); g.fill();
  g.fillStyle = '#05100a'; g.beginPath(); g.arc(h.cx, h.cy, CUP, 0, TAU); g.fill();
  g.strokeStyle = '#dfeadb'; g.lineWidth = 0.05; g.stroke();
  // the flag stands up the page whatever the view's turn
  setScreen(g); proj(h.cx, h.cy);
  const fl = Math.max(20, Math.min(70, View.s * 1.5));
  g.strokeStyle = '#f4f4f4'; g.lineWidth = 2; g.beginPath(); g.moveTo(PX, PY); g.lineTo(PX, PY - fl); g.stroke();
  g.fillStyle = '#ff4f6a'; g.beginPath(); g.moveTo(PX, PY - fl); g.lineTo(PX + fl * 0.5, PY - fl * 0.82); g.lineTo(PX, PY - fl * 0.64); g.closePath(); g.fill();
}

// ---------- the live scene: the cached layer, then everything that moves
function drawScene(G) {
  const h = G.h;
  if (View.key !== h.id + '|' + W + '|' + H) { layout(h); buildLayer(h); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
  setWorld(ctx);
  if (h.nr) {
    pose(h, G.ball.tick, View.mv); const m = View.mv;
    for (let r = 0; r < h.nr; r++) {
      const o = r * 13, slide = h.rects[r].slide;
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) { const x = m[o + 2 * i] + (pass ? 0 : 0.07), y = m[o + 2 * i + 1] + (pass ? 0 : 0.11); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.closePath();
        if (!pass) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill(); }
        else { ctx.fillStyle = slide ? '#ffb637' : '#ff5d73'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.04; ctx.stroke(); }
      }
      if (!slide) { ctx.fillStyle = '#3a1020'; ctx.beginPath(); ctx.arc(m[o + 11], m[o + 12], 0.17, 0, TAU); ctx.fill(); }
    }
  }
  if (G.players.length) {
    G.players.forEach((p, i) => { if (i !== G.cur && !p.done && p.str > 0) drawBall(p.x, p.y, p.color, 0.5); });
    const P = G.P;
    if (G.ball.state !== 1) drawBall(G.ball.x, G.ball.y, P.color, G.phase === 'water' ? 0.35 : 1);
    if (G.aiming() && SETTINGS.guide && (P.cpu < 0 || G.cpuS)) drawGuide(G.pv, G.pvN, SETTINGS.guide === 1);
  }
  setScreen(ctx);
}
function drawBall(x, y, col, a) {
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 0.05, y + 0.08, R, 0, TAU); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.035; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(x - 0.05, y - 0.06, R * 0.28, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}
// dots along the preview path: the first leg bright, the bounce dimmer
function drawGuide(pv, n, short) {
  let left = short ? 3 : 1e9;
  ctx.fillStyle = '#fffbe0';
  for (let s = 0; s < n - 1; s++) {
    const ax = pv[2 * s], ay = pv[2 * s + 1], bx = pv[2 * s + 2], by = pv[2 * s + 3], len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-6) continue;
    for (let t = 0.35; t < len && left > 0; t += 0.42, left -= 0.42) {
      ctx.globalAlpha = s ? 0.4 : 0.9; ctx.beginPath(); ctx.arc(ax + (bx - ax) * t / len, ay + (by - ay) * t / len, 0.055, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function fitText(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
const FONT = 'Rubik, system-ui, sans-serif';
// one chip per player: colour, name, total vs par, strokes on this hole
function drawChips(G) {
  const ps = G.players, n = ps.length, compact = W < 700, gap = 6, ch = 40;
  const x0 = compact ? 10 : 130, area = compact ? W - 70 : W - 200, y = compact ? 30 : 8;
  const cw = Math.min(200, (area - (n - 1) * gap) / n), sx = x0 + (area - (cw * n + gap * (n - 1))) / 2;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const p = ps[i], x = sx + i * (cw + gap), cur = i === G.cur && G.phase !== 'over', ink = cur ? '#1a1030' : '#f1f7f2';
    ctx.fillStyle = cur ? 'rgba(255,210,63,0.96)' : 'rgba(8,24,22,0.84)'; rr(x, y, cw, ch, 10); ctx.fill();
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x + 12, y + 14, 5, 0, TAU); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `700 12px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(fitText(p.name, cw - 66), x + 22, y + 14);
    const t = cardTotal(p.card), played = p.card.some(v => v != null);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = cur ? '#3a3050' : '#9db8a8';
    ctx.fillText(played ? `Total ${t} (${relText(t - cardPar(p.card))})` : 'Total -', x + 10, y + 29);
    ctx.textAlign = 'right'; ctx.font = `900 20px ${FONT}`; ctx.fillStyle = ink; ctx.fillText(p.str ? String(p.str) : '·', x + cw - 10, y + 20);
  }
}
function drawHoleInfo(G) {
  const h = G.h, compact = W < 700;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#e6f5ec';
  if (compact) { ctx.font = `700 12px ${FONT}`; ctx.fillText(fitText(`Hole ${G.hole + 1}/${HOLE_COUNT} · ${h.name} · Par ${h.par} · Limit ${strokeLimit(h.par)}`, W - 70), 10, 14); }
  else {
    ctx.font = `800 13px ${FONT}`; ctx.fillText(`HOLE ${G.hole + 1} / ${HOLE_COUNT}`, 12, 16);
    ctx.font = `600 11px ${FONT}`; ctx.fillStyle = '#9db8a8'; ctx.fillText(fitText(`Par ${h.par} · Limit ${strokeLimit(h.par)}`, 112), 12, 32);
    ctx.fillText(fitText(h.name, 112), 12, 46);
  }
}
function meter(x, y, w, hgt, v, label, col) {
  ctx.fillStyle = 'rgba(8,24,22,0.84)'; rr(x - 6, y - 22, w + 12, hgt + 30, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(x, y, w, hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = col; rr(x, y, Math.max(hgt, w * v), hgt, hgt / 2); ctx.fill();
  ctx.fillStyle = '#f1f7f2'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 11);
}
function banner(text, sub, t, col) {
  const a = clamp(t * 4, 0, 1), sc = 1 + Math.max(0, 0.25 - t) * 1.6;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.42); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = Math.min(92, W / Math.max(6, text.length) * 1.5);
  ctx.font = `italic 900 ${fs}px ${FONT}`;
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#0a2018'; ctx.strokeText(text, 0, 0);
  ctx.shadowColor = col; ctx.shadowBlur = 24; ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  ctx.shadowBlur = 0;
  if (sub) { ctx.font = `700 ${Math.max(14, fs * 0.28)}px ${FONT}`; ctx.lineWidth = 5; ctx.strokeText(sub, 0, fs * 0.72); ctx.fillStyle = '#fff'; ctx.fillText(sub, 0, fs * 0.72); }
  ctx.restore();
}
function prompt(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H - 30;
  ctx.fillStyle = 'rgba(8,24,22,0.85)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#f1f7f2'; ctx.fillText(text, W / 2, y);
}
function notice(text) {
  ctx.font = `700 ${W < 600 ? 13 : 15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28, y = H * 0.3;
  ctx.fillStyle = 'rgba(255,210,63,0.95)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill();
  ctx.fillStyle = '#1a1030'; ctx.fillText(text, W / 2, y);
}
function star(x, y, r1, r2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / 5; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath();
}
// confetti and water drops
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
