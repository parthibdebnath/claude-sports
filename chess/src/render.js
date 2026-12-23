// render.js: the layout, the lounge and board (drawn once into a cached layer), piece sprites, highlights, player cards and the move list
// Everything but the pieces (the lichess cburnett set, embedded as SVG below) is drawn in code. A frame is drawn only when something changed (View.dirty), see frame() in ui.js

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
const View = { dirty: true, flip: false, bg: null, bgKey: '', ver: 0 };

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize); loadPieces();
  // the art has text in it, so it is drawn again once the web font is ready
  if (document.fonts) document.fonts.ready.then(() => { View.bgKey = ''; for (const k in sprites) delete sprites[k]; shades = {}; View.dirty = true; Loop.poke(); });
}
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; layout(); View.dirty = true; }
function layout() {
  const compact = Math.min(W, H) < 520, pad = compact ? 8 : 16, cardH = compact ? 50 : 62, toolsH = 48;
  L.land = W > H * 1.15;
  if (L.land) {
    const panelW = clamp(W * 0.3, 210, 340), top = 8;
    const S = Math.max(120, Math.min(H - 2 * pad, W - panelW - 3 * pad));
    L.fw = Math.round(S * 0.042); L.S = S - 2 * L.fw; L.q = L.S / 8;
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
    L.fw = Math.round(S * 0.042); L.S = S - 2 * L.fw; L.q = L.S / 8;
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

// ---------- the table and the board: one cached layer at the screen's resolution. Kit: shared/art.js. Sunlight falls through a window at the upper right
// a tea cup from above, a potted plant, a closed book and a pencil. (x, y) is the middle, r the size
function cup(g, x, y, r) {
  const S = Art.shade, disc = (dx, dy, q, c) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx * r, y + dy * r, q * r, 0, TAU); g.fill(); };
  disc(-0.16, 0.2, 1.04, 'rgba(24,8,40,.5)'); disc(0, 0, 1, '#b9a8b4'); disc(0.01, -0.01, 0.95, Art.grad(g, x - r, y + r, x + r, y - r, '#cfc0c4', '#fffaf0')); disc(0, 0, 0.7, '#d9c9c8'); disc(0.01, -0.02, 0.67, '#f3e8df');
  disc(-0.14, 0.16, 0.62, 'rgba(40,14,60,.4)'); g.strokeStyle = '#8c3f3a'; g.lineCap = 'round'; g.lineWidth = r * 0.2; g.beginPath(); g.arc(x + r * 0.56, y + r * 0.38, r * 0.17, -1.2, 2.6); g.stroke(); g.strokeStyle = '#e0665a'; g.lineWidth = r * 0.11; g.stroke();
  disc(0, 0, 0.58, '#8c3f3a'); disc(0.02, -0.02, 0.55, Art.grad(g, x - r * 0.5, y + r * 0.5, x + r * 0.5, y - r * 0.5, '#c4503f', '#ff9a80')); disc(0, 0, 0.47, '#5a2030'); disc(-0.02, 0.03, 0.44, Art.grad(g, x - r * 0.4, y + r * 0.4, x + r * 0.4, y - r * 0.4, '#a4521c', '#6d2c1a'));
  g.strokeStyle = 'rgba(255,220,160,.75)'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(x, y, r * 0.35, -1.2, -0.2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(x, y, r * 0.9, -1.3, -0.3); g.stroke();
}
function plant(g, x, y, r, seed) {
  const rn = Art.rng(seed), leaf = (a, l, w, c, sh) => { g.save(); g.translate(x + (sh ? -r * 0.22 : 0), y + (sh ? r * 0.26 : 0)); g.rotate(a); g.fillStyle = sh ? 'rgba(24,8,40,.34)' : c; g.beginPath(); g.moveTo(r * 0.1, 0); g.quadraticCurveTo(l * 0.5, -w, l, 0); g.quadraticCurveTo(l * 0.5, w, r * 0.1, 0); g.fill(); if (!sh) { g.fillStyle = 'rgba(255,250,190,.2)'; g.beginPath(); g.moveTo(r * 0.1, 0); g.quadraticCurveTo(l * 0.5, Math.cos(a + 0.8) > 0 ? -w : w, l, 0); g.fill(); g.strokeStyle = 'rgba(20,50,50,.35)'; g.lineWidth = r * 0.02; g.beginPath(); g.moveTo(r * 0.1, 0); g.lineTo(l * 0.95, 0); g.stroke(); } g.restore(); };
  const P = Array.from({ length: 20 }, (_, i) => [i * 2.4 + rn() * 0.4, r * (1.25 - i * 0.045) * (0.85 + rn() * 0.3), r * (0.32 - i * 0.006), Art.shade('#4d8f5a', -0.5 + i * 0.036)]);
  for (const q of P) leaf(...q, true); g.fillStyle = '#7a3a30'; g.beginPath(); g.arc(x, y, r * 0.52, 0, TAU); g.fill(); g.fillStyle = '#d9754c'; g.beginPath(); g.arc(x + r * 0.02, y - r * 0.02, r * 0.48, 0, TAU); g.fill(); g.fillStyle = '#4a2a30'; g.beginPath(); g.arc(x, y, r * 0.38, 0, TAU); g.fill(); for (const q of P) leaf(...q, false);
}
function book(g, x, y, r, a, col) {
  g.save(); g.translate(x - r * 0.12, y + r * 0.16); g.rotate(a); g.fillStyle = 'rgba(24,8,40,.45)'; rr(g, -r, -r * 0.7, r * 2, r * 1.4, r * 0.05); g.fill(); g.restore();
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = Art.shade(col, -0.5); rr(g, -r, -r * 0.7, r * 2, r * 1.44, r * 0.05); g.fill(); g.fillStyle = '#e9dcc6'; g.fillRect(-r * 0.97, r * 0.62, r * 1.92, r * 0.08); g.fillStyle = Art.grad(g, -r, r, r, -r, Art.shade(col, -0.2), Art.shade(col, 0.18)); rr(g, -r, -r * 0.74, r * 2, r * 1.36, r * 0.05); g.fill();
  g.fillStyle = 'rgba(30,10,50,.3)'; g.fillRect(-r * 0.86, -r * 0.74, r * 0.05, r * 1.36); g.strokeStyle = '#ffd98a'; g.lineWidth = r * 0.025; g.strokeRect(-r * 0.7, -r * 0.62, r * 1.58, r * 1.12); g.fillStyle = '#ffd98a'; g.font = `900 ${r * 0.24}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OPENINGS', r * 0.09, -r * 0.06); g.restore();
}
// wood along x: broad tone, long wavering fibres and fine pores
function wood(g, x, y, w, h, seed, amp, sc) { const n1 = Art.noise(seed), n2 = Art.noise(seed + 9); Art.grain(g, x, y, w, h, 1 / DPR + 0.35, (u, v) => { const a = u / sc, b = v / sc, q = n1(a * 0.5, b * 3.2); return (n2(q * 6 + a * 0.3, b * 15) - 0.5) * 0.62 + (n1(a * 2.4, b * 42) - 0.5) * 0.45; }, '#ffe2b0', '#2c0e34', amp); }
function drawBg(live) {
  const key = `${W}x${H}:${DPR}:${SETTINGS.theme}:${SETTINGS.coords}:${View.flip}:${live}`;
  if (View.bgKey === key && View.bg) return;
  if (!View.bg) View.bg = document.createElement('canvas');
  const c = View.bg; c.width = cv.width; c.height = cv.height;
  const g = c.getContext('2d', { alpha: false }), T = THEMES[SETTINGS.theme] || THEMES[0], S8 = L.S, q = L.q, rn = Art.rng(7);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  // the table: wide planks of dark wood
  const pl = Math.max(70, H / 6); for (let y = -pl * 0.3, i = 0; y < H; y += pl, i++) { g.fillStyle = ['#7d4a38', '#744334', '#86513b', '#6e4032'][i % 4]; g.fillRect(0, y, W, pl); wood(g, 0, y, W, pl, 20 + i, 0.5, 130); g.fillStyle = 'rgba(24,8,40,.6)'; g.fillRect(0, y - 1.5, W, 3); g.fillStyle = 'rgba(255,220,170,.16)'; g.fillRect(0, y + 1.5, W, 1.2); const e = rn() * W; g.fillStyle = 'rgba(24,8,40,.5)'; g.fillRect(e, y, 2, pl); }
  // the window's light across it, in panes, broken by leaves outside
  const u = Math.max(W, H); g.save(); g.globalCompositeOperation = 'soft-light'; g.translate(W * 0.62, H * 0.36); g.rotate(-0.62); g.transform(1, 0, 0.22, 1, 0, 0);
  for (let i = -2; i < 2; i++) for (let j = -1; j < 2; j++) { g.fillStyle = 'rgba(255,226,150,.5)'; g.fillRect(i * u * 0.24 + 8, j * u * 0.2 - u * 0.1 + 8, u * 0.24 - u * 0.022, u * 0.2 - u * 0.022); } g.restore();
  g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 26; i++) { const x = W * (0.45 + rn() * 0.6), y = H * rn() * 0.6, a = rn() * 3, r = u * (0.02 + rn() * 0.025); g.fillStyle = 'rgba(120,80,130,.22)'; g.beginPath(); g.ellipse(x, y, r, r * 0.42, a, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
  // things on the table, tucked under the board's edge where there is little room
  const fw = L.fw, x0 = L.bx - fw, y0 = L.by - fw, S = S8 + 2 * fw, m = Math.min(W, H), px = L.cards[0].x;
  if (L.land) { const l = Math.max(40, x0), k = clamp(l * 0.62, 34, m * 0.16); plant(g, l * 0.3, H * 0.1, k * 1.25, 3); book(g, l * 0.2, H * 0.52, k * 1.15, 1.42, '#3f6f8c'); cup(g, l * 0.42, H * 0.88, k * 0.82); const gap = px - x0 - S; if (gap > 60) cup(g, x0 + S + gap * 0.5, H * 0.2, Math.min(44, gap * 0.36)); }
  else { const top = y0 - 60; plant(g, W * 0.04, top * 0.3, m * 0.15, 3); if (H - y0 - S > 170) { book(g, W * 0.86, H - 12, m * 0.17, -0.3, '#3f6f8c'); cup(g, W * 0.1, H - 22, m * 0.1); } }
  // the board: its shadow, the thickness of the near side, then a mitred frame with an inlaid line
  const d = Math.max(5, fw * 0.55), o = fw * 0.35; for (const [e, al] of [[14, 0.14], [8, 0.2], [3, 0.3]]) { g.fillStyle = `rgba(22,6,40,${al})`; rr(g, x0 - e * 1.6, y0 + e * 0.6, S + e, S + d + e * 1.5, o + e); g.fill(); }
  g.fillStyle = Art.shade(T.frame, -0.55); rr(g, x0, y0 + d, S, S, o); g.fill(); g.fillStyle = Art.grad(g, x0, 0, x0 + S, 0, Art.shade(T.frame, -0.35), Art.shade(T.frame, 0.05)); rr(g, x0, y0 + d - 2, S, S, o); g.fill();
  g.save(); rr(g, x0, y0, S, S, o); g.clip();
  for (const [P, k, turn] of [[[0, 0, S, 0, S - fw, fw, fw, fw], 0.06, 0], [[S, 0, S, S, S - fw, S - fw, S - fw, fw], 0.12, 1], [[0, S, S, S, S - fw, S - fw, fw, S - fw], -0.28, 0], [[0, 0, 0, S, fw, S - fw, fw, fw], -0.36, 1]]) {
    g.save(); g.beginPath(); for (let i = 0; i < 8; i += 2) g.lineTo(x0 + P[i], y0 + P[i + 1]); g.closePath(); g.fillStyle = Art.shade(T.edge, k); g.fill(); g.clip();
    if (turn) { g.translate(x0 + P[0] ? x0 + (P[0] ? S : fw) : 0, y0); g.rotate(Math.PI / 2); wood(g, 0, 0, S, fw + 1, 5 + k * 10, 0.42, 60); } else wood(g, x0, y0 + (P[1] ? S - fw : 0), S, fw + 1, 8 + k * 10, 0.42, 60); g.restore();
  }
  g.strokeStyle = 'rgba(22,6,40,.4)'; g.lineWidth = 1; for (const [a, e, i, j] of [[0, 0, fw, fw], [S, 0, S - fw, fw], [0, S, fw, S - fw], [S, S, S - fw, S - fw]]) { g.beginPath(); g.moveTo(x0 + a, y0 + e); g.lineTo(x0 + i, y0 + j); g.stroke(); }
  g.restore(); g.strokeStyle = 'rgba(255,232,190,.5)'; g.lineWidth = 1.2; rr(g, x0 + 1, y0 + 1, S - 2, S - 2, o); g.stroke(); g.strokeStyle = '#e0b063'; g.lineWidth = Math.max(1, fw * 0.09); g.strokeRect(x0 + fw * 0.55, y0 + fw * 0.55, S - fw * 1.1, S - fw * 1.1);
  g.fillStyle = 'rgba(22,6,40,.7)'; g.fillRect(L.bx - 2, L.by - 2, S8 + 4, S8 + 4);
  // the squares: each its own piece of veneer
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { sqXY(r * 16 + f); const lt = (r + f) & 1; g.fillStyle = Art.shade(lt ? T.light : T.dark, Math.round((rn() - 0.55) * 9) / 100); g.fillRect(SX, SY, q + 0.5, q + 0.5); }
  for (let i = 0; i < 8; i++) wood(g, L.bx, L.by + i * q, S8, q, 40 + i, SETTINGS.theme === 2 ? 0.1 : 0.16, q * 1.5);
  g.fillStyle = 'rgba(22,6,40,.16)'; for (let i = 1; i < 8; i++) { g.fillRect(L.bx + i * q - 0.5, L.by, 1, S8); g.fillRect(L.bx, L.by + i * q - 0.5, S8, 1); }
  // the frame stands a little proud of the squares, and varnish catches the light
  g.fillStyle = Art.grad(g, 0, L.by, 0, L.by + q * 0.12, 'rgba(22,6,40,.42)', 'rgba(22,6,40,0)'); g.fillRect(L.bx, L.by, S8, q * 0.12); g.fillStyle = Art.grad(g, L.bx + S8, 0, L.bx + S8 - q * 0.12, 0, 'rgba(22,6,40,.42)', 'rgba(22,6,40,0)'); g.fillRect(L.bx + S8 - q * 0.12, L.by, q * 0.12, S8);
  g.fillStyle = Art.grad(g, L.bx, L.by + S8, L.bx + S8, L.by, 'rgba(40,14,80,.17)', 'rgba(40,14,80,0)', 'rgba(255,240,200,.05)', 'rgba(255,240,200,.24)'); g.fillRect(L.bx, L.by, S8, S8);
  Art.vignette(g, W, H, 0.55, 0.45);
  if (live) {
    // the score sheet the moves are written on
    const b = L.list; if (b && b.h >= 60) {
      g.fillStyle = 'rgba(22,6,40,.42)'; g.fillRect(b.x - 4, b.y + 5, b.w + 2, b.h); g.fillStyle = Art.grad(g, b.x, b.y + b.h, b.x + b.w, b.y, '#dcc8b4', '#fbf1dc'); g.fillRect(b.x, b.y, b.w, b.h);
      const n = Art.noise(3); Art.grain(g, b.x, b.y, b.w, b.h, 1.2, (x, y) => (n(x / 1.6, y / 1.6) - 0.5) * 0.7 + (n(x / 50, y / 60) - 0.5) * 0.5, '#ffffff', '#6a3a4a', 0.12);
      g.fillStyle = 'rgba(80,110,170,.3)'; for (let y = b.y + 8 + 22; y < b.y + b.h - 4; y += 22) g.fillRect(b.x + 8, y, b.w - 16, 1); g.fillStyle = 'rgba(208,70,70,.45)'; g.fillRect(b.x + 44, b.y, 1.2, b.h);
    }
    for (const k of L.cards) if (k) Art.plate(g, k.x, k.y, k.w, k.h, null, 9);
  }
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
  View.bgKey = key; View.ver++;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------- pieces: the lichess default set, "cburnett" by Colin M.L. Burnett (https://en.wikipedia.org/wiki/User:Cburnett),
// licensed GPLv2 or later as listed in lichess's COPYING.md (github.com/lichess-org/lila). Keyed by piece code, drawn once per piece and size
const PIECE_SVG = {
  1: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><path fill="#fff" stroke="#000" stroke-linecap="round" stroke-width="1.5" d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/></svg>',
  2: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path fill="#fff" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#fff" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><path fill="#000" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5"/></g></svg>',
  3: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g fill="#fff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g></svg>',
  4: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="#fff" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3-3v-4h21v4zm-1-22V9h4v2h5V9h5v2h5V9h4v5"/><path d="m34 14-3 3H14l-3-3"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M31 17v12.5H14V17"/><path d="m31 29.5 1.5 2.5h-20l1.5-2.5"/><path fill="none" stroke-linejoin="miter" d="M11 14h23"/></g></svg>',
  5: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="#fff" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0m16.5-4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0"/><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"/></g></svg>',
  6: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linejoin="miter" d="M22.5 11.63V6M20 8h5"/><path fill="#fff" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#fff" d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>',
  9: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><path stroke="#000" stroke-linecap="round" stroke-width="1.5" d="M22.5 9a4 4 0 0 0-3.22 6.38 6.48 6.48 0 0 0-.87 10.65c-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47a6.46 6.46 0 0 0-.87-10.65A4.01 4.01 0 0 0 22.5 9z"/></svg>',
  10: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path fill="#000" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#000" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-2 2.5-3c1 0 1 3 1 3"/><path fill="#ececec" stroke="#ececec" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.43-9.75a.5 1.5 30 1 1-.86-.5.5 1.5 30 1 1 .86.5"/><path fill="#ececec" stroke="none" d="m24.55 10.4-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34s-5.79-6.64-9.19-7.16z"/></g></svg>',
  11: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g fill="#000" stroke-linecap="butt"><path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke="#ececec" stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g></svg>',
  12: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3.5-7 1.5-2.5h17l1.5 2.5zm-.5 4v-4h21v4z"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M14 29.5v-13h17v13z"/><path stroke-linecap="butt" d="M14 16.5 11 14h23l-3 2.5zM11 14V9h4v2h5V9h5v2h5V9h4v5z"/><path fill="none" stroke="#ececec" stroke-linejoin="miter" stroke-width="1" d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17M11 14h23"/></g></svg>',
  13: '<svg xmlns="http://www.w3.org/2000/svg" width="45" height="45" viewBox="0 0 45 45"><g fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g stroke="none"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/></g><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" stroke-linecap="butt" d="M11 38.5a35 35 1 0 0 23 0"/><path fill="none" stroke="#ececec" d="M11 29a35 35 1 0 1 23 0m-21.5 2.5h20m-21 3a35 35 1 0 0 22 0m-23 3a35 35 1 0 0 24 0"/></g></svg>',
  14: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="none" fill-rule="evenodd" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linejoin="miter" d="M22.5 11.6V6"/><path fill="#000" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#000" d="M11.5 37a22.3 22.3 0 0 0 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path stroke-linejoin="miter" d="M20 8h5"/><path stroke="#ececec" d="M32 29.5s8.5-4 6-9.7C34.1 14 25 18 22.5 24.6v2.1-2.1C20 18 9.9 14 7 19.9c-2.5 5.6 4.8 9 4.8 9"/><path stroke="#ececec" d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g></svg>',
};
const sprites = {}, pieceImg = {};
let piecesReady = 0;
function loadPieces() {
  for (const k in PIECE_SVG) {
    const im = new Image();
    im.onload = () => { if (++piecesReady === 12) { for (const s in sprites) delete sprites[s]; shades = {}; View.dirty = true; if (UI.screen === 'promo') UI.paintPromo(); Loop.poke(); } };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PIECE_SVG[k]);
    pieceImg[k] = im;
  }
}
// pc: piece code (type, plus 8 for Black). px: size in device pixels. Null until the images have loaded
function sprite(pc, px) {
  if (piecesReady < 12) return null;
  px = Math.max(8, Math.round(px)); const key = pc * 10000 + px;
  if (sprites[key]) return sprites[key];
  const c = document.createElement('canvas'); c.width = c.height = px;
  c.getContext('2d').drawImage(pieceImg[pc], 0, 0, px, px);
  return sprites[key] = c;
}
// a piece's shadow on the board: its own shape in violet, a little down and left. h: how high it is held, in squares
let shades = {};
function shadeOf(pc, size, x, y, h, alpha = 1) {
  const px = Math.max(8, Math.round(size * DPR)), s = sprite(pc, px); if (!s) return; const key = pc * 10000 + px; let c = shades[key];
  if (!c) { c = shades[key] = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1e0a3c'; g.fillRect(0, 0, px, px); }
  ctx.globalAlpha = 0.34 * alpha; ctx.drawImage(c, x - size * h, y + size * h * 0.75, size, size); if (h < 0.1) { ctx.globalAlpha = 0.18 * alpha; ctx.drawImage(c, x - size * h * 1.7, y + size * h * 1.3, size, size); } ctx.globalAlpha = 1;
}
function drawPiece(pc, x, y, size, alpha = 1, h = 0) {
  const s = sprite(pc, size * DPR); if (!s) return;
  if (h) shadeOf(pc, size, x, y, h, alpha);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(s, x, y, size, size); if (alpha !== 1) ctx.globalAlpha = 1;
}

// ---------- a frame
// the board, the marks on it and the pieces that stand still, as one picture. Painted again only when one of them changes: 32 pieces with
// their shadows are 96 copies, and nothing moves on a chessboard but the piece in hand
const Rest = { c: null, k: new Int32Array(136) };
function drawRest(G) {
  drawBg(!!G.live); const R = Rest, K = R.k, p = G.pos, q = L.q, E = Eng;
  const an = G.anim, hideA = an ? an.to : -1, hideB = an && an.rookTo >= 0 ? an.rookTo : -1, hideD = G.drag && G.drag.on ? G.sel : -1;
  let same = R.c && R.ver === View.ver && R.w === cv.width && R.h === cv.height && R.ready === piecesReady; const set = (i, v) => { if (K[i] !== v) { K[i] = v; same = false; } };
  for (let s = 0; s < 128; s++) if (!(s & 0x88)) set(s, s === hideA || s === hideB || s === hideD ? 0 : p.b[s]);
  set(128, G.last | 0); set(129, G.sel); set(130, G.checkSq); if (same) return;
  if (!R.c) R.c = document.createElement('canvas'); if (R.c.width !== cv.width || R.c.height !== cv.height) { R.c.width = cv.width; R.c.height = cv.height; } R.ver = View.ver; R.w = cv.width; R.h = cv.height; R.ready = piecesReady;
  const main = ctx; ctx = R.c.getContext('2d', { alpha: false }); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(View.bg, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // the last move, the picked piece, a king in check
  if (G.last) for (const s of [E.mFrom(G.last), E.mTo(G.last)]) { sqXY(s); ctx.fillStyle = 'rgba(255,205,60,0.42)'; ctx.fillRect(SX, SY, q, q); ctx.strokeStyle = 'rgba(255,236,150,.55)'; ctx.lineWidth = Math.max(1.5, q * 0.03); ctx.strokeRect(SX + ctx.lineWidth / 2, SY + ctx.lineWidth / 2, q - ctx.lineWidth, q - ctx.lineWidth); }
  if (G.sel >= 0) { sqXY(G.sel); ctx.fillStyle = 'rgba(255,200,60,0.55)'; ctx.fillRect(SX, SY, q, q); }
  if (G.checkSq >= 0) {
    sqXY(G.checkSq); const cg = ctx.createRadialGradient(SX + q / 2, SY + q / 2, q * 0.1, SX + q / 2, SY + q / 2, q * 0.7);
    cg.addColorStop(0, 'rgba(255,40,30,0.85)'); cg.addColorStop(1, 'rgba(255,40,30,0)'); ctx.fillStyle = cg; ctx.fillRect(SX, SY, q, q);
  }
  // the pieces, except those sliding or being dragged
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const pc = p.b[s]; if (!pc || s === hideA || s === hideB || s === hideD) continue;
    sqXY(s); drawPiece(pc, SX, SY, q, 1, 0.05);
  }
  ctx = main;
}
function drawScene(G) {
  drawRest(G); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(Rest.c, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const p = G.pos, q = L.q, E = Eng;
  const an = G.anim, hideA = an ? an.to : -1, hideB = an && an.rookTo >= 0 ? an.rookTo : -1, hideD = G.drag && G.drag.on ? G.sel : -1;
  // where the picked piece can go: a dot on an empty square, a ring round a piece it can take
  if (G.sel >= 0 && SETTINGS.dots) {
    for (const m of G.targets) {
      const t = E.mTo(m); sqXY(t); const cx = SX + q / 2, cy = SY + q / 2;
      ctx.fillStyle = 'rgba(30,20,10,0.32)'; ctx.strokeStyle = 'rgba(30,20,10,0.32)';
      if (p.b[t] || (E.mFlags(m) & E.F_EP)) { ctx.lineWidth = q * 0.08; ctx.beginPath(); ctx.arc(cx, cy, q * 0.44, 0, TAU); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(cx, cy, q * 0.15, 0, TAU); ctx.fill(); }
    }
  }
  if (G.hintMove) arrow(E.mFrom(G.hintMove), E.mTo(G.hintMove), 'rgba(74,200,130,0.88)');
  // the keyboard and gamepad cursor
  if (G.cursorOn) {
    sqXY(G.cursor); ctx.lineWidth = Math.max(2, q * 0.06); ctx.strokeStyle = '#fff'; ctx.strokeRect(SX + ctx.lineWidth / 2, SY + ctx.lineWidth / 2, q - ctx.lineWidth, q - ctx.lineWidth);
  }
  // sliding pieces
  if (an) {
    const k = an.t / an.dur, e = k * k * (3 - 2 * k);
    sqXY(an.from); const fx = SX, fy = SY; sqXY(an.to);
    if (an.taken) drawPiece(an.taken, SX, SY, q, 1 - e, 0.05);
    if (an.rookTo >= 0) { sqXY(an.rookFrom); const rx = SX, ry = SY; sqXY(an.rookTo); drawPiece(an.rook, lerp(rx, SX, e), lerp(ry, SY, e), q, 1, 0.07); sqXY(an.to); }
    { const up = Math.sin(k * Math.PI), z = q * (1 + up * 0.1); drawPiece(an.pc, lerp(fx, SX, e) - (z - q) / 2, lerp(fy, SY, e) - (z - q) / 2 - up * q * 0.06, z, 1, 0.05 + up * 0.12); }   // lifted, carried and set down
  }
  // the dragged piece follows the pointer, a little larger
  if (hideD >= 0) { const s = q * 1.12; drawPiece(p.b[G.sel], G.drag.x - s / 2, G.drag.y - s * 0.62, s, 1, 0.17); }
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
    if (on) { ctx.fillStyle = '#2b2f72'; rr(ctx, c.x, c.y, c.w, c.h, 9); ctx.fill(); ctx.fillStyle = '#ffd23f'; rr(ctx, c.x, c.y, 6, c.h, 3); ctx.fill(); }   // the plates themselves are in the cached layer
    const small = c.h < 56, r = small ? 9 : 11, cx = c.x + 16 + r, cy = c.y + (small ? 17 : 21);
    ctx.fillStyle = col ? '#1d140f' : '#fbf1e4'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = col ? '#aeb2e6' : '#0c0e2a'; ctx.stroke();
    const chipW = info.chip ? Math.min(130, c.w * 0.42) : 0;
    ctx.font = `800 ${small ? 15 : 17}px ${FONT}`;
    txt(fitTxt(info.name, c.w - (cx + r + 10 - c.x) - chipW - 12), cx + r + 10, cy, small ? 15 : 17, '#fbf1e4');
    // taken pieces as small sprites, then +N
    const sz = small ? 15 : 18; let x = c.x + 14, y = c.y + c.h - sz - (small ? 4 : 7);
    if (info.taken.length) { ctx.fillStyle = 'rgba(214,218,255,.3)'; rr(ctx, x - 3, y - 1, Math.min(info.taken.length * sz * 0.72 + sz * 0.28 + 6, c.w - 40), sz + 2, 5); ctx.fill(); }
    for (const pc of info.taken) { if (x > c.x + c.w - 40) break; drawPiece(pc, x, y, sz); x += sz * 0.72; }
    if (info.lead > 0) txt('+' + info.lead, x + 6, y + sz / 2, small ? 12 : 13, '#aeb2e6', 'left', 700);
    if (info.chip) {
      const cw = chipW, ch = small ? 22 : 26, chx = c.x + c.w - cw - 10, chy = c.y + 8;
      ctx.fillStyle = info.chipCol || '#ffd23f'; rr(ctx, chx, chy, cw, ch, ch / 2); ctx.fill();
      txt(fitTxt(info.chip, cw - 12), chx + cw / 2, chy + ch / 2 + 1, small ? 12 : 13, '#2a1606', 'center');
    }
  }
}
// the moves so far in pairs, the newest at the bottom
function drawList(G) {
  const b = L.list; if (!b || b.h < 60) return;
  const lh = 22, rows = Math.floor((b.h - 16) / lh), n = Math.ceil(G.moves.length / 2), first = Math.max(0, n - rows);
  if (!G.moves.length) { txt('No moves yet', b.x + b.w / 2, b.y + b.h / 2, 14, '#8a6f78', 'center', 700); return; }
  for (let r = first; r < n; r++) {
    const y = b.y + 8 + (r - first) * lh + lh / 2;
    txt(r + 1 + '.', b.x + 14, y, 14, '#8a6f78', 'left', 700);
    for (let k = 0; k < 2; k++) {
      const i = r * 2 + k; if (i >= G.moves.length) break;
      const lastOne = i === G.moves.length - 1;
      txt(G.moves[i].san, b.x + 52 + k * (b.w - 60) / 2, y, 15, lastOne ? '#c02f3c' : '#2c2348', 'left', lastOne ? 800 : 600);
    }
  }
}
