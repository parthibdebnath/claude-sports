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
const View = { dirty: true, flip: false, bg: null, bgKey: '' };

function initView(c) {
  cv = c; ctx = cv.getContext('2d', { alpha: false }); resize(); addEventListener('resize', resize); loadPieces();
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
    im.onload = () => { if (++piecesReady === 12) { for (const s in sprites) delete sprites[s]; View.dirty = true; if (UI.screen === 'promo') UI.paintPromo(); Loop.poke(); } };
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
function drawPiece(pc, x, y, size, alpha = 1) {
  const s = sprite(pc, size * DPR); if (!s) return;
  if (alpha !== 1) ctx.globalAlpha = alpha;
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
