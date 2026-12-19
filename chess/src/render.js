// render.js: the layout, the lounge and board (drawn once into a cached layer), piece sprites, highlights, player cards and the move list
// Everything is drawn in code. A frame is drawn only when something changed (View.dirty), see frame() in ui.js

let cv, ctx, W = 0, H = 0, DPR = 1;
const FONT = 'Rubik, system-ui, sans-serif';
const THEMES = [
  { name: 'Walnut', light: '#ecd5b1', dark: '#a4714a', frame: '#4e2f1b', edge: '#7a4c2c' },
  { name: 'Club green', light: '#efecd3', dark: '#6e9658', frame: '#3a2618', edge: '#5e3f27' },
  { name: 'Slate', light: '#dde1e6', dark: '#7b8898', frame: '#262a33', edge: '#454b58' },
];
// L: the layout. bx, by, S: the board's playing area (8 squares of size q). land: landscape with a side panel.
// cards: the two player cards [bottom, top]. list: the move list box (landscape only). tools: where the Undo and Hint buttons go
const L = { bx: 0, by: 0, S: 0, q: 0, fw: 0, land: true, cards: [null, null], list: null, tools: { x: 0, y: 0 } };
const View = { dirty: true, flip: false, bg: null, bgKey: '' };

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize);
  // the art has text in it, so it is drawn again once the web font is ready
  if (document.fonts) document.fonts.ready.then(() => { View.bgKey = ''; for (const k in sprites) delete sprites[k]; View.dirty = true; Loop.poke(); });
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; layout(); View.dirty = true; }
function layout() {
  const compact = Math.min(W, H) < 520, pad = compact ? 8 : 16, cardH = compact ? 50 : 62, toolsH = 48;
  L.land = W > H * 1.15;
  if (L.land) {
    const panelW = clamp(W * 0.3, 210, 340), top = 8;
    const S = Math.max(120, Math.min(H - 2 * pad, W - panelW - 3 * pad));
    L.fw = Math.round(S * 0.035); L.S = S - 2 * L.fw; L.q = L.S / 8;
    const left = (W - panelW - pad - S) / 2;
    L.bx = left + L.fw; L.by = (H - S) / 2 + L.fw;
    const px = W - panelW - pad, py = Math.max(top + 52, pad);
    L.cards[1] = { x: px, y: py, w: panelW, h: cardH };
    L.cards[0] = { x: px, y: H - pad - toolsH - 8 - cardH, w: panelW, h: cardH };
    L.list = { x: px, y: py + cardH + 10, w: panelW, h: Math.max(0, L.cards[0].y - 10 - (py + cardH + 10)) };
    L.tools = { x: px, y: H - pad - toolsH + 4, w: panelW };
  } else {
    const top = 56;
    const S = Math.max(120, Math.min(W - 2 * pad, H - top - 2 * cardH - toolsH - 4 * pad));
    L.fw = Math.round(S * 0.035); L.S = S - 2 * L.fw; L.q = L.S / 8;
    const y0 = top + cardH + pad + Math.max(0, (H - top - 2 * cardH - toolsH - 4 * pad - S) / 2);
    L.bx = (W - S) / 2 + L.fw; L.by = y0 + L.fw;
    const cw = Math.min(S, 520), cx = (W - cw) / 2;
    L.cards[1] = { x: cx, y: y0 - pad - cardH, w: cw, h: cardH };
    L.cards[0] = { x: cx, y: y0 + S + pad, w: cw, h: cardH };
    L.list = null;
    L.tools = { x: cx, y: y0 + S + 2 * pad + cardH, w: cw };
  }
  View.bgKey = '';
}
// the screen position (CSS px, top left) of a square, and the square under a point (-1 off the board)
let SX = 0, SY = 0;
function sqXY(s) { const f = s & 7, r = s >> 4, c = View.flip ? 7 - f : f, row = View.flip ? r : 7 - r; SX = L.bx + c * L.q; SY = L.by + row * L.q; }
function sqAt(x, y) {
  const c = Math.floor((x - L.bx) / L.q), row = Math.floor((y - L.by) / L.q);
  if (c < 0 || c > 7 || row < 0 || row > 7) return -1;
  const f = View.flip ? 7 - c : c, r = View.flip ? row : 7 - row;
  return r * 16 + f;
}

// ---------- the lounge and the board: one cached layer at the screen's resolution
function drawBg() {
  const key = `${W}x${H}:${DPR}:${SETTINGS.theme}:${SETTINGS.coords}:${View.flip}`;
  if (View.bgKey === key && View.bg) return;
  if (!View.bg) View.bg = document.createElement('canvas');
  const c = View.bg; c.width = cv.width; c.height = cv.height;
  const g = c.getContext('2d', { alpha: false }), T = THEMES[SETTINGS.theme] || THEMES[0];
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  // the room: dark wallpaper with a warm lamp glow above the table
  g.fillStyle = '#1a110c'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.018)';
  for (let x = 0; x < W; x += 28) g.fillRect(x, 0, 12, H);
  const cx = L.bx + L.S / 2, cy = L.by + L.S / 2, rad = Math.max(W, H) * 0.75;
  const lamp = g.createRadialGradient(cx, cy - L.S * 0.2, 0, cx, cy, rad);
  lamp.addColorStop(0, 'rgba(255,190,110,0.30)'); lamp.addColorStop(0.45, 'rgba(160,90,45,0.12)'); lamp.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = lamp; g.fillRect(0, 0, W, H);
  // the frame with a soft shadow, then the squares
  const fw = L.fw, x0 = L.bx - fw, y0 = L.by - fw, S = L.S + 2 * fw;
  g.fillStyle = 'rgba(0,0,0,0.45)'; rr(g, x0 + 4, y0 + 8, S, S, fw * 0.8); g.fill();
  const fg = g.createLinearGradient(x0, y0, x0 + S, y0 + S); fg.addColorStop(0, T.edge); fg.addColorStop(1, T.frame);
  g.fillStyle = fg; rr(g, x0, y0, S, S, fw * 0.8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; rr(g, x0 + 0.5, y0 + 0.5, S - 1, S - 1, fw * 0.8); g.stroke();
  const q = L.q;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    sqXY(r * 16 + f); g.fillStyle = (r + f) & 1 ? T.light : T.dark; g.fillRect(SX, SY, q + 0.5, q + 0.5);
  }
  // a faint grain over the squares, from a fixed seed
  let sd = 7; const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  g.save(); g.beginPath(); g.rect(L.bx, L.by, L.S, L.S); g.clip(); g.strokeStyle = 'rgba(60,30,10,0.05)'; g.lineWidth = 1;
  for (let i = 0; i < 70; i++) { const y = L.by + rn() * L.S; g.beginPath(); g.moveTo(L.bx, y); g.bezierCurveTo(L.bx + L.S * 0.3, y + (rn() - 0.5) * 8, L.bx + L.S * 0.7, y + (rn() - 0.5) * 8, L.bx + L.S, y + (rn() - 0.5) * 6); g.stroke(); }
  g.restore();
  if (SETTINGS.coords) {
    g.font = `700 ${Math.max(9, q * 0.17)}px ${FONT}`; g.textBaseline = 'alphabetic';
    for (let i = 0; i < 8; i++) {
      // files along the bottom row, ranks up the left column, each in the colour of the other square
      const fs = View.flip ? 7 - i : i, bottomRank = View.flip ? 7 : 0;
      sqXY(bottomRank * 16 + fs); g.fillStyle = (bottomRank + fs) & 1 ? T.dark : T.light; g.textAlign = 'right';
      g.fillText('abcdefgh'[fs], SX + q - q * 0.07, SY + q - q * 0.07);
      const rk = View.flip ? i : 7 - i, leftFile = View.flip ? 7 : 0;
      sqXY(rk * 16 + leftFile); g.fillStyle = (rk + leftFile) & 1 ? T.dark : T.light; g.textAlign = 'left';
      g.fillText(String(rk + 1), SX + q * 0.07, SY + q * 0.22);
    }
  }
  View.bgKey = key;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------- pieces, drawn as paths in a unit square and baked once per piece and size
const sprites = {};
const PIECE = {
  base(g) { rr(g, 0.2, 0.8, 0.6, 0.1, 0.04); },
  1(g) { // pawn
    g.moveTo(0.3, 0.81); g.quadraticCurveTo(0.33, 0.62, 0.43, 0.54); g.lineTo(0.57, 0.54); g.quadraticCurveTo(0.67, 0.62, 0.7, 0.81); g.closePath();
    g.moveTo(0.64, 0.52); g.ellipse(0.5, 0.52, 0.14, 0.045, 0, 0, Math.PI * 2);
    g.moveTo(0.63, 0.37); g.arc(0.5, 0.37, 0.13, 0, Math.PI * 2);
  },
  2(g) { // knight: a horse's head looking left
    g.moveTo(0.3, 0.81); g.lineTo(0.31, 0.64); g.quadraticCurveTo(0.33, 0.52, 0.43, 0.45); g.quadraticCurveTo(0.33, 0.47, 0.25, 0.52);
    g.quadraticCurveTo(0.16, 0.5, 0.19, 0.42); g.lineTo(0.35, 0.25); g.quadraticCurveTo(0.39, 0.17, 0.45, 0.16); g.lineTo(0.47, 0.09);
    g.lineTo(0.53, 0.16); g.quadraticCurveTo(0.71, 0.21, 0.73, 0.5); g.quadraticCurveTo(0.74, 0.66, 0.7, 0.81); g.closePath();
  },
  3(g) { // bishop
    g.moveTo(0.32, 0.81); g.quadraticCurveTo(0.36, 0.62, 0.44, 0.56); g.lineTo(0.56, 0.56); g.quadraticCurveTo(0.64, 0.62, 0.68, 0.81); g.closePath();
    g.moveTo(0.64, 0.55); g.ellipse(0.5, 0.55, 0.14, 0.04, 0, 0, Math.PI * 2);
    g.moveTo(0.5, 0.17); g.bezierCurveTo(0.67, 0.29, 0.67, 0.45, 0.58, 0.52); g.lineTo(0.42, 0.52); g.bezierCurveTo(0.33, 0.45, 0.33, 0.29, 0.5, 0.17);
    g.moveTo(0.545, 0.12); g.arc(0.5, 0.12, 0.045, 0, Math.PI * 2);
  },
  4(g) { // rook
    g.moveTo(0.3, 0.81); g.lineTo(0.33, 0.42); g.lineTo(0.67, 0.42); g.lineTo(0.7, 0.81); g.closePath();
    g.moveTo(0.26, 0.43); g.lineTo(0.26, 0.2); g.lineTo(0.36, 0.2); g.lineTo(0.36, 0.27); g.lineTo(0.45, 0.27); g.lineTo(0.45, 0.2); g.lineTo(0.55, 0.2);
    g.lineTo(0.55, 0.27); g.lineTo(0.64, 0.27); g.lineTo(0.64, 0.2); g.lineTo(0.74, 0.2); g.lineTo(0.74, 0.43); g.closePath();
  },
  5(g) { // queen
    g.moveTo(0.3, 0.81); g.quadraticCurveTo(0.36, 0.6, 0.39, 0.5); g.lineTo(0.61, 0.5); g.quadraticCurveTo(0.64, 0.6, 0.7, 0.81); g.closePath();
    g.moveTo(0.36, 0.51); g.lineTo(0.23, 0.27); g.lineTo(0.34, 0.39); g.lineTo(0.37, 0.2); g.lineTo(0.44, 0.36); g.lineTo(0.5, 0.15);
    g.lineTo(0.56, 0.36); g.lineTo(0.63, 0.2); g.lineTo(0.66, 0.39); g.lineTo(0.77, 0.27); g.lineTo(0.64, 0.51); g.closePath();
    for (const [x, y] of [[0.23, 0.25], [0.37, 0.18], [0.5, 0.13], [0.63, 0.18], [0.77, 0.25]]) { g.moveTo(x + 0.035, y); g.arc(x, y, 0.035, 0, Math.PI * 2); }
  },
  6(g) { // king
    g.moveTo(0.3, 0.81); g.quadraticCurveTo(0.36, 0.6, 0.39, 0.5); g.lineTo(0.61, 0.5); g.quadraticCurveTo(0.64, 0.6, 0.7, 0.81); g.closePath();
    g.moveTo(0.36, 0.51); g.quadraticCurveTo(0.26, 0.36, 0.38, 0.31); g.lineTo(0.62, 0.31); g.quadraticCurveTo(0.74, 0.36, 0.64, 0.51); g.closePath();
    g.rect(0.47, 0.1, 0.06, 0.21); g.rect(0.41, 0.16, 0.18, 0.055);
  },
};
// pc: piece code (type, plus 8 for Black). px: size in device pixels
function sprite(pc, px) {
  px = Math.max(8, Math.round(px)); const key = pc * 10000 + px;
  if (sprites[key]) return sprites[key];
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), black = pc & 8, t = pc & 7;
  g.scale(px, px); g.lineJoin = 'round';
  // a soft shadow under the base
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0.52, 0.88, 0.3, 0.05, 0, 0, Math.PI * 2); g.fill();
  const grad = g.createLinearGradient(0.25, 0.1, 0.75, 0.9);
  if (black) { grad.addColorStop(0, '#5b4637'); grad.addColorStop(1, '#1d140f'); } else { grad.addColorStop(0, '#fffaf0'); grad.addColorStop(1, '#d6c5a6'); }
  g.beginPath(); PIECE.base(g); PIECE[t](g);
  g.fillStyle = grad; g.fill('nonzero');
  g.lineWidth = 0.032; g.strokeStyle = black ? '#c9a77c' : '#2a1d14'; g.stroke();
  // details: the bishop's slit, the knight's eye and mane
  g.lineWidth = 0.028; g.strokeStyle = black ? '#c9a77c' : '#2a1d14'; g.beginPath();
  if (t === 3) { g.moveTo(0.54, 0.28); g.lineTo(0.46, 0.4); }
  if (t === 2) { g.moveTo(0.52, 0.2); g.quadraticCurveTo(0.66, 0.3, 0.64, 0.62); }
  g.stroke();
  if (t === 2) { g.fillStyle = black ? '#c9a77c' : '#2a1d14'; g.beginPath(); g.arc(0.4, 0.27, 0.03, 0, Math.PI * 2); g.fill(); }
  // a light edge on the top left
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = black ? 'rgba(255,220,180,0.08)' : 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, 0.42, 1);
  return sprites[key] = c;
}
function drawPiece(pc, x, y, size, alpha = 1) {
  const s = sprite(pc, size * DPR); if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(s, x, y, size, size); if (alpha !== 1) ctx.globalAlpha = 1;
}

// ---------- a frame
function drawScene(G) {
  drawBg();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(View.bg, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const p = G.pos, q = L.q, E = Eng;
  // the last move, the picked piece, a king in check
  if (G.last) for (const s of [E.mFrom(G.last), E.mTo(G.last)]) { sqXY(s); ctx.fillStyle = 'rgba(255,214,90,0.38)'; ctx.fillRect(SX, SY, q, q); }
  if (G.sel >= 0) { sqXY(G.sel); ctx.fillStyle = 'rgba(255,200,60,0.55)'; ctx.fillRect(SX, SY, q, q); }
  if (G.checkSq >= 0) {
    sqXY(G.checkSq); const cg = ctx.createRadialGradient(SX + q / 2, SY + q / 2, q * 0.1, SX + q / 2, SY + q / 2, q * 0.7);
    cg.addColorStop(0, 'rgba(255,40,30,0.85)'); cg.addColorStop(1, 'rgba(255,40,30,0)'); ctx.fillStyle = cg; ctx.fillRect(SX, SY, q, q);
  }
  // the pieces, except those sliding or being dragged
  const an = G.anim, hideA = an ? an.to : -1, hideB = an && an.rookTo >= 0 ? an.rookTo : -1, hideD = G.drag && G.drag.on ? G.sel : -1;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const pc = p.b[s]; if (!pc || s === hideA || s === hideB || s === hideD) continue;
    sqXY(s); drawPiece(pc, SX, SY, q);
  }
  // where the picked piece can go: a dot on an empty square, a ring round a piece it can take
  if (G.sel >= 0 && SETTINGS.dots) {
    for (const m of G.targets) {
      const t = E.mTo(m); sqXY(t); const cx = SX + q / 2, cy = SY + q / 2;
      ctx.fillStyle = 'rgba(30,20,10,0.32)'; ctx.strokeStyle = 'rgba(30,20,10,0.32)';
      if (p.b[t] || (E.mFlags(m) & E.F_EP)) { ctx.lineWidth = q * 0.08; ctx.beginPath(); ctx.arc(cx, cy, q * 0.44, 0, TAU); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(cx, cy, q * 0.15, 0, TAU); ctx.fill(); }
    }
  }
  if (G.hintMove) arrow(E.mFrom(G.hintMove), E.mTo(G.hintMove), 'rgba(120,220,120,0.8)');
  // the keyboard and gamepad cursor
  if (G.cursorOn) {
    sqXY(G.cursor); ctx.lineWidth = Math.max(2, q * 0.06); ctx.strokeStyle = '#fff'; ctx.strokeRect(SX + ctx.lineWidth / 2, SY + ctx.lineWidth / 2, q - ctx.lineWidth, q - ctx.lineWidth);
  }
  // sliding pieces
  if (an) {
    const k = an.t / an.dur, e = k * k * (3 - 2 * k);
    sqXY(an.from); const fx = SX, fy = SY; sqXY(an.to);
    if (an.taken) drawPiece(an.taken, SX, SY, q, 1 - e);
    if (an.rookTo >= 0) { sqXY(an.rookFrom); const rx = SX, ry = SY; sqXY(an.rookTo); drawPiece(an.rook, lerp(rx, SX, e), lerp(ry, SY, e), q); sqXY(an.to); }
    drawPiece(an.pc, lerp(fx, SX, e), lerp(fy, SY, e), q);
  }
  // the dragged piece follows the pointer, a little larger
  if (hideD >= 0) { const s = q * 1.12; drawPiece(p.b[G.sel], G.drag.x - s / 2, G.drag.y - s * 0.62, s); }
  // behind the title and main menu, before any game, the board stands alone
  if (!G.live) return;
  drawCards(G);
  if (L.list) drawList(G);
}
function arrow(f, t, col) {
  const q = L.q; sqXY(f); const x0 = SX + q / 2, y0 = SY + q / 2; sqXY(t); const x1 = SX + q / 2, y1 = SY + q / 2;
  const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0) - q * 0.3, w = q * 0.14;
  ctx.save(); ctx.translate(x0, y0); ctx.rotate(a); ctx.fillStyle = col; ctx.beginPath();
  ctx.moveTo(0, -w / 2); ctx.lineTo(len - w * 1.6, -w / 2); ctx.lineTo(len - w * 1.6, -w * 1.4); ctx.lineTo(len, 0); ctx.lineTo(len - w * 1.6, w * 1.4); ctx.lineTo(len - w * 1.6, w / 2); ctx.lineTo(0, w / 2);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function txt(s, x, y, size, col, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function fitTxt(s, w) { if (ctx.measureText(s).width <= w) return s; while (s.length > 1 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
// a player card: colour, name, what they have taken and the material lead, and a status chip on the side to move
function drawCards(G) {
  for (let i = 0; i < 2; i++) {
    const c = L.cards[i]; if (!c) continue;
    const col = G.cardColour(i), info = G.cardInfo(col), on = G.pos.side === col && !G.over;
    ctx.fillStyle = on ? 'rgba(255,200,97,0.16)' : 'rgba(20,12,8,0.72)'; rr(ctx, c.x, c.y, c.w, c.h, 12); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = on ? '#ffc861' : 'rgba(255,255,255,0.08)'; rr(ctx, c.x + 1, c.y + 1, c.w - 2, c.h - 2, 11); ctx.stroke();
    const small = c.h < 56, r = small ? 9 : 11, cx = c.x + 14 + r, cy = c.y + (small ? 17 : 21);
    ctx.fillStyle = col ? '#1d140f' : '#fbf1e4'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = col ? '#c9a77c' : '#2a1d14'; ctx.stroke();
    const chipW = info.chip ? Math.min(130, c.w * 0.42) : 0;
    ctx.font = `800 ${small ? 15 : 17}px ${FONT}`;
    txt(fitTxt(info.name, c.w - (cx + r + 10 - c.x) - chipW - 12), cx + r + 10, cy, small ? 15 : 17, '#fbf1e4');
    // taken pieces as small sprites, then +N
    const sz = small ? 15 : 18; let x = c.x + 12, y = c.y + c.h - sz - (small ? 4 : 7);
    for (const pc of info.taken) { if (x > c.x + c.w - 40) break; drawPiece(pc, x, y, sz); x += sz * 0.72; }
    if (info.lead > 0) txt('+' + info.lead, x + 6, y + sz / 2, small ? 12 : 13, '#c4ad95', 'left', 700);
    if (info.chip) {
      const cw = chipW, ch = small ? 22 : 26, chx = c.x + c.w - cw - 10, chy = c.y + 8;
      ctx.fillStyle = info.chipCol || 'rgba(255,200,97,0.9)'; rr(ctx, chx, chy, cw, ch, ch / 2); ctx.fill();
      txt(fitTxt(info.chip, cw - 12), chx + cw / 2, chy + ch / 2 + 1, small ? 12 : 13, '#2a1606', 'center');
    }
  }
}
// the moves so far in pairs, the newest at the bottom
function drawList(G) {
  const b = L.list; if (!b || b.h < 60) return;
  ctx.fillStyle = 'rgba(20,12,8,0.6)'; rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
  const lh = 22, rows = Math.floor((b.h - 16) / lh), n = Math.ceil(G.moves.length / 2), first = Math.max(0, n - rows);
  if (!G.moves.length) { txt('No moves yet', b.x + b.w / 2, b.y + b.h / 2, 14, '#8f7a66', 'center', 700); return; }
  for (let r = first; r < n; r++) {
    const y = b.y + 8 + (r - first) * lh + lh / 2;
    txt(r + 1 + '.', b.x + 14, y, 14, '#8f7a66', 'left', 700);
    for (let k = 0; k < 2; k++) {
      const i = r * 2 + k; if (i >= G.moves.length) break;
      const lastOne = i === G.moves.length - 1;
      txt(G.moves[i].san, b.x + 52 + k * (b.w - 60) / 2, y, 15, lastOne ? '#ffc861' : '#f3e3cf', 'left', lastOne ? 800 : 600);
    }
  }
}
