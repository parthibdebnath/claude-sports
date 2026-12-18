'use strict';
// ============================================================
//  SEVENS RUSH — engine: utils, constants, data, input, audio
// ============================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const sgn = v => v < 0 ? -1 : 1;
function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function gauss() { return (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.732; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// distance from point to segment
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = clamp(t, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

// ---------- pitch (metres). x = length, y = width, z = up ----------
const P = { L: 64, W: 42, HL: 32, HW: 21, GW: 6.4, GH: 2.35, GD: 1.7, BOXD: 11, BOXW: 24, SBOXD: 4.5, SBOXW: 11, PEN: 8.5, CR: 6 };
const BALL_R = 0.17;
const GRAV = 11;
const STEP = 1 / 120;
const FRIC_A = 2.0, FRIC_B = 0.4; // ground rolling: dv/dt = -(A + B v)
const AIR_K = 0.12;               // linear horizontal air drag

// ---------- settings ----------
const SETTINGS = {
  minutes: 4, difficulty: 1, speed: 1, assist: 1, autoSwitch: 1, sound: 1, camera: 0, radar: 1, replays: 1, weather: 0, helpSeen: 0, offside: 1,
};
const DIFFS = ['Sunday league', 'Semi-pro', 'Professional', 'World class'];
const SPEEDS = [['Steady', 0.9], ['Normal', 1], ['Turbo', 1.15]];
const ASSISTS = ['Off', 'Half', 'Full'];
const CAMERAS = ['Broadcast', 'High', 'Low'];
const WEATHERS = ['Random', 'Sunny day', 'Floodlights', 'Rain', 'Snow'];
const WX = ['day', 'night', 'rain', 'snow'];
try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem('sevensrush.settings') || '{}')); } catch (e) { }
function saveSettings() { try { localStorage.setItem('sevensrush.settings', JSON.stringify(SETTINGS)); } catch (e) { } }

// ---------- teams (all fictional) ----------
// kit: [shirt, second, shorts, socks, number], pat: plain|stripes|hoops|halves|sash|sleeves
const TEAMS = [
  { name: 'Harbour Gulls', short: 'HAR', kit: ['#f3f5f7', '#1f63c6', '#1f63c6', '#f3f5f7', '#1f63c6'], pat: 'sleeves', alt: ['#1f63c6', '#f3f5f7', '#f3f5f7', '#1f63c6', '#ffffff'], altPat: 'plain', gk: '#ffcf33', r: [80, 76, 82, 74, 78], form: 0, hair: 0 },
  { name: 'Redcliff Forge', short: 'RED', kit: ['#d7262b', '#ffffff', '#ffffff', '#d7262b', '#ffffff'], pat: 'plain', alt: ['#20242a', '#d7262b', '#20242a', '#20242a', '#d7262b'], altPat: 'sash', gk: '#2ec27e', r: [84, 82, 78, 76, 80], form: 1, hair: 1 },
  { name: 'Lindenvale', short: 'LIN', kit: ['#1c8a4c', '#ffffff', '#ffffff', '#1c8a4c', '#ffffff'], pat: 'hoops', alt: ['#ffffff', '#1c8a4c', '#1c8a4c', '#ffffff', '#1c8a4c'], altPat: 'plain', gk: '#ff7a1a', r: [76, 72, 84, 78, 74], form: 0, hair: 2 },
  { name: 'Saltmarsh Rovers', short: 'SAL', kit: ['#79c3f0', '#163a6b', '#163a6b', '#79c3f0', '#163a6b'], pat: 'plain', alt: ['#163a6b', '#79c3f0', '#163a6b', '#163a6b', '#ffffff'], altPat: 'stripes', gk: '#e83e8c', r: [72, 74, 76, 80, 82], form: 2, hair: 3 },
  { name: 'Ember City', short: 'EMB', kit: ['#ff6a13', '#1b1b1b', '#1b1b1b', '#ff6a13', '#1b1b1b'], pat: 'plain', alt: ['#ffffff', '#ff6a13', '#ff6a13', '#ffffff', '#ff6a13'], altPat: 'sash', gk: '#3d7bff', r: [88, 80, 74, 70, 72], form: 1, hair: 4 },
  { name: 'Northwick Athletic', short: 'NOR', kit: ['#7b1838', '#8fd0f5', '#ffffff', '#7b1838', '#ffffff'], pat: 'sleeves', alt: ['#8fd0f5', '#7b1838', '#7b1838', '#8fd0f5', '#7b1838'], altPat: 'plain', gk: '#ffcf33', r: [78, 78, 80, 78, 76], form: 0, hair: 5 },
  { name: 'Copperfield', short: 'COP', kit: ['#5b2a86', '#e8b23a', '#5b2a86', '#e8b23a', '#e8b23a'], pat: 'plain', alt: ['#e8b23a', '#5b2a86', '#5b2a86', '#5b2a86', '#5b2a86'], altPat: 'plain', gk: '#2ec27e', r: [74, 84, 80, 72, 70], form: 2, hair: 1 },
  { name: 'Pinewood Wanderers', short: 'PIN', kit: ['#0f4d2e', '#d9c27c', '#0f4d2e', '#0f4d2e', '#d9c27c'], pat: 'plain', alt: ['#d9c27c', '#0f4d2e', '#0f4d2e', '#d9c27c', '#0f4d2e'], altPat: 'plain', gk: '#e83e8c', r: [70, 70, 74, 86, 84], form: 1, hair: 0 },
  { name: 'Cobalt Bay', short: 'COB', kit: ['#1440b8', '#ffffff', '#ffffff', '#1440b8', '#ffffff'], pat: 'stripes', alt: ['#ffd23f', '#1440b8', '#1440b8', '#ffd23f', '#1440b8'], altPat: 'plain', gk: '#ff7a1a', r: [82, 78, 86, 74, 76], form: 0, hair: 2 },
  { name: 'Dunmoor Town', short: 'DUN', kit: ['#ffffff', '#1d1d1f', '#1d1d1f', '#ffffff', '#1d1d1f'], pat: 'stripes', alt: ['#c8102e', '#1d1d1f', '#1d1d1f', '#c8102e', '#ffffff'], altPat: 'plain', gk: '#2ec27e', r: [76, 80, 76, 80, 78], form: 2, hair: 3 },
  { name: 'Sunport', short: 'SUN', kit: ['#ffd23f', '#14874a', '#14874a', '#ffd23f', '#14874a'], pat: 'plain', alt: ['#14874a', '#ffd23f', '#ffffff', '#14874a', '#ffd23f'], altPat: 'sleeves', gk: '#e83e8c', r: [86, 76, 84, 70, 72], form: 0, hair: 4 },
  { name: 'Ashford Rangers', short: 'ASH', kit: ['#8a1c1c', '#f2f2f2', '#f2f2f2', '#8a1c1c', '#f2f2f2'], pat: 'halves', alt: ['#f2f2f2', '#8a1c1c', '#8a1c1c', '#f2f2f2', '#8a1c1c'], altPat: 'plain', gk: '#3d7bff', r: [74, 76, 72, 82, 86], form: 1, hair: 5 },
];
// rating order: pace, shooting, passing, defending, keeping
const FORMATIONS = [
  { name: '2-3-1', slots: [[0.17, -0.42, 'D'], [0.17, 0.42, 'D'], [0.46, -0.78, 'M'], [0.4, 0, 'M'], [0.46, 0.78, 'M'], [0.78, 0, 'F']] },
  { name: '3-2-1', slots: [[0.15, -0.6, 'D'], [0.13, 0, 'D'], [0.15, 0.6, 'D'], [0.45, -0.45, 'M'], [0.45, 0.45, 'M'], [0.78, 0, 'F']] },
  { name: '2-2-2', slots: [[0.17, -0.42, 'D'], [0.17, 0.42, 'D'], [0.44, -0.62, 'M'], [0.44, 0.62, 'M'], [0.74, -0.3, 'F'], [0.76, 0.3, 'F']] },
];
const SYL = ['ba', 'do', 'ri', 'ko', 'ven', 'sar', 'mel', 'tor', 'lin', 'ra', 'zu', 'fen', 'ga', 'bel', 'mo', 'nar', 'sto', 'vik', 'del', 'pa', 'ru', 'ste', 'ha', 'jo', 'lo', 'mi', 'ten', 'qua', 'bru', 'cal', 'dra', 'fo', 'gil', 'kas', 'lu', 'ne', 'or', 'pe', 'sil', 'va', 'wen', 'yo'];
const END = ['', '', 'son', 'ez', 'ini', 'ov', 'ard', 'er', 'a', 'o', 'is', 'ley', 'sen', 'ic'];
const INIT = 'ABCDEFGHIJKLMNOPRSTVWZ';
const SKINS = ['#f2d0b1', '#e0ac82', '#c68a5e', '#9a6440', '#6e4428', '#4a2e1c'];
const HAIRS = ['#1f1611', '#3b2416', '#6b4423', '#a8742e', '#d9b25f', '#8c8c8c', '#b23a1d'];
function makeRoster(ti) {
  const r = mulberry32(ti * 7919 + 17), out = [];
  for (let i = 0; i < 7; i++) {
    let s = ''; const n = 2 + (r() < 0.3 ? 1 : 0);
    for (let k = 0; k < n; k++) s += SYL[Math.floor(r() * SYL.length)];
    s += END[Math.floor(r() * END.length)];
    s = s[0].toUpperCase() + s.slice(1);
    const nums = [1, 4, 5, 8, 6, 7, 9, 10, 11, 3, 2];
    out.push({ name: INIT[Math.floor(r() * INIT.length)] + '. ' + s, num: i === 0 ? 1 : nums[1 + Math.floor(r() * 9)] , skin: SKINS[Math.floor(r() * SKINS.length)], hair: HAIRS[Math.floor(r() * HAIRS.length)], hairStyle: Math.floor(r() * 4), v: [r(), r(), r(), r(), r()] });
  }
  // unique numbers
  const used = new Set([1]);
  for (let i = 1; i < 7; i++) { let n = out[i].num; while (used.has(n)) n = 2 + Math.floor(r() * 20); used.add(n); out[i].num = n; }
  return out;
}
const ROSTERS = TEAMS.map((t, i) => makeRoster(i));
// playing styles: line = block height shift (m), press = tackling appetite, direct = through balls & lobs, range = extra shooting range (m), dribble/pass = decision bias
const STYLES = {
  balanced: { name: 'Balanced', line: 0, press: 1, direct: 0, range: 0, dribble: 0, pass: 0 },
  press: { name: 'High press', line: 4, press: 1.45, direct: 0, range: 0, dribble: 0, pass: 0.03 },
  possession: { name: 'Possession', line: 1, press: 1, direct: -0.12, range: -2, dribble: -0.05, pass: 0.1 },
  direct: { name: 'Direct', line: 0, press: 1, direct: 0.3, range: 5, dribble: 0, pass: -0.03 },
  counter: { name: 'Counter-attack', line: -4, press: 0.85, direct: 0.18, range: 2, dribble: 0.1, pass: 0 },
};
['possession', 'press', 'possession', 'counter', 'direct', 'balanced', 'direct', 'counter', 'possession', 'press', 'direct', 'press'].forEach((s, i) => { TEAMS[i].style = s; });

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function colorDist(a, b) { const x = hexRgb(a), y = hexRgb(b); return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2); }
function shade(h, f) { const c = hexRgb(h); const m = v => clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255); return `rgb(${m(c[0])},${m(c[1])},${m(c[2])})`; }

// ============================================================
//  INPUT
// ============================================================
const KB = new Set();
const KEYMAPS = {
  // the resort's control standard (CONTROLS.md): pass is the main action (A), shoot B, lob X, through ball Y, sprint the held modifier
  kbA: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], pass: ['KeyJ', 'Space', 'KeyF'], shoot: ['KeyK', 'KeyG'], lob: ['KeyL', 'KeyR'], thru: ['KeyI', 'KeyT'], sprint: ['ShiftLeft'], swit: ['KeyQ', 'KeyE'] },
  kbB: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], pass: ['Period', 'Numpad1'], shoot: ['Slash', 'Numpad2'], lob: ['Comma', 'Numpad3'], thru: ['Semicolon', 'Numpad5'], sprint: ['ShiftRight', 'Numpad0'], swit: ['Quote', 'Numpad4'] },
};
const DEFAULT_KEYS = JSON.parse(JSON.stringify(KEYMAPS));
try { const k = JSON.parse(localStorage.getItem('sevensrush.keys') || 'null'); if (k) for (const d of ['kbA', 'kbB']) for (const a in DEFAULT_KEYS[d]) if (k[d] && Array.isArray(k[d][a])) KEYMAPS[d][a] = k[d][a].filter(c => typeof c === 'string').slice(0, 3); } catch (e) { }
function saveKeys() { try { localStorage.setItem('sevensrush.keys', JSON.stringify(KEYMAPS)); } catch (e) { } }
const KEY_NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .' };
function keyLabel(c) { if (!c) return '—'; if (KEY_NAMES[c]) return KEY_NAMES[c]; if (c.startsWith('Key')) return c.slice(3); if (c.startsWith('Digit')) return c.slice(5); if (c.startsWith('Numpad')) return 'Num ' + c.slice(6); return c; }
const PAD_NAMES = { pass: 'A', shoot: 'B', lob: 'X', thru: 'Y', sprint: 'RB', swit: 'LB', up: 'up', down: 'down', left: 'left', right: 'right' };
// a guest's controller seen from the host (online play): its own bindings are not known here
const NET_NAMES = { pass: 'Pass', shoot: 'Shoot', lob: 'Lob', thru: 'Through', sprint: 'Sprint', swit: 'Switch', up: 'up', down: 'down', left: 'left', right: 'right' };
const TOUCH_NAMES ={ pass: 'Pass', shoot: 'Shoot', lob: 'Lob', thru: '—', sprint: 'Sprint', swit: 'Switch', up: 'up', down: 'down', left: 'left', right: 'right' };
function keyFor(dev, a, all) {
  if (dev.type === 'kbA' || dev.type === 'kbB') { const l = KEYMAPS[dev.type][a] || []; return l.length ? (all ? l.map(keyLabel).join(' or ') : keyLabel(l[0])) : '—'; }
  return (dev.type === 'pad' ? PAD_NAMES : dev.type === 'net' ? NET_NAMES : TOUCH_NAMES)[a] || '';
}
function moveLabel(dev) {
  if (dev.type === 'net') return 'Move';
  if (dev.type !== 'kbA' && dev.type !== 'kbB') return 'Stick';
  const m = KEYMAPS[dev.type], f = a => keyLabel((m[a] || [])[0]);
  const s = [f('up'), f('left'), f('down'), f('right')];
  return s.join(' ') === 'W A S D' ? 'W A S D' : s.join(' ') === '↑ ← ↓ →' ? 'Arrows' : s.join(' ');
}
const GAME_CODES = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Tab']);
const isGameCode = c => GAME_CODES.has(c) || ['kbA', 'kbB'].some(d => Object.values(KEYMAPS[d]).some(l => l.includes(c)));
const NET_BTN = ['pass', 'shoot', 'lob', 'thru', 'sprint', 'swit'];
const BTN = ['pass', 'shoot', 'lob', 'thru', 'sprint', 'swit', 'start', 'back', 'ok'];
let lastInputAt = 0;
// typing in a text box (the online lobby's code boxes) must not drive the game
const isTyping = e => { const t = e.target; return !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)); };
addEventListener('keydown', e => {
  if (isTyping(e)) return;
  if (isGameCode(e.code) && !(e.target && e.target.closest && e.target.closest('button') && (e.code === 'Space' || e.code === 'Enter'))) e.preventDefault();
  if (e.repeat) return;
  KB.add(e.code); lastInputAt = performance.now(); Sfx.unlock();
});
addEventListener('keyup', e => KB.delete(e.code));
addEventListener('blur', () => KB.clear());
addEventListener('pointerdown', () => Sfx.unlock());

class Device {
  constructor(id, type, label, pad) {
    this.id = id; this.type = type; this.label = label; this.pad = pad;
    this.s = { x: 0, y: 0 }; this.p = { x: 0, y: 0 }; this.hold = {};
    for (const b of BTN) { this.s[b] = 0; this.p[b] = 0; this.hold[b] = 0; }
    this.connected = true; this.navT = 0; this.navDir = '';
    if (type === 'net') { this.remote = { x: 0, y: 0, b: 0, c: [0, 0, 0, 0, 0, 0] }; this.seen = [0, 0, 0, 0, 0, 0]; this.seq = -1; }
  }
  poll(pads, dt) {
    const s = this.s, p = this.p;
    for (const b of BTN) { p[b] = s[b]; }
    p.x = s.x; p.y = s.y;
    let x = 0, y = 0;
    if (this.type === 'kbA' || this.type === 'kbB') {
      const m = KEYMAPS[this.type], k = c => { for (const q of m[c]) if (KB.has(q)) return 1; return 0; };
      x = k('right') - k('left'); y = k('down') - k('up');
      for (const b of ['pass', 'shoot', 'lob', 'thru', 'sprint', 'swit']) s[b] = k(b);
      s.start = this.type === 'kbA' ? (KB.has('Escape') || KB.has('KeyP') ? 1 : 0) : (KB.has('Backspace') ? 1 : 0);
      s.ok = this.type === 'kbA' ? (KB.has('Enter') || KB.has('Space') || KB.has('KeyJ') ? 1 : 0) : (KB.has('Enter') || KB.has('NumpadEnter') || KB.has('Period') ? 1 : 0);
      s.back = this.type === 'kbA' ? (KB.has('Escape') || KB.has('KeyK') ? 1 : 0) : (KB.has('Backspace') || KB.has('Slash') ? 1 : 0);
      const l = Math.sqrt(x * x + y * y); if (l > 0) { x /= l; y /= l; }
    } else if (this.type === 'pad') {
      const g = pads[this.pad];
      this.connected = !!g;
      if (g) {
        const bt = i => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5) ? 1 : 0;
        x = g.axes[0] || 0; y = g.axes[1] || 0;
        const l = Math.sqrt(x * x + y * y);
        if (l < 0.25) { x = 0; y = 0; } else { const n = Math.min(1, (l - 0.25) / 0.65) / l; x *= n; y *= n; }
        const dx = bt(15) - bt(14), dy = bt(13) - bt(12);
        if (dx || dy) { const dl = Math.sqrt(dx * dx + dy * dy); x = dx / dl; y = dy / dl; }
        s.pass = bt(0); s.shoot = bt(1); s.lob = bt(2); s.thru = bt(3); s.swit = bt(4); s.sprint = bt(5) || bt(7) ? 1 : 0;
        s.start = bt(9); s.ok = bt(0); s.back = bt(1);
        if (s.pass || s.shoot || s.start || x || y) { lastInputAt = performance.now(); }
      } else { for (const b of BTN) s[b] = 0; }
    } else if (this.type === 'touch') {
      x = Touch.x; y = Touch.y;
      s.pass = Touch.b.pass; s.shoot = Touch.b.shoot; s.lob = Touch.b.lob; s.sprint = Touch.b.sprint; s.thru = 0; s.swit = Touch.b.swit; s.start = 0; s.ok = 0; s.back = 0;
    } else if (this.type === 'net') {
      // an online guest, on the host: remote holds the guest's latest input (see online.js)
      // a press counter that went up forces one step down, so a tap between two packets still counts
      const r = this.remote;
      x = r.x; y = r.y;
      NET_BTN.forEach((b, i) => {
        const c = r.c[i] | 0, fresh = c > this.seen[i];
        if (fresh) this.seen[i] = c;
        s[b] = (r.b >> i & 1) || fresh ? 1 : 0;
        if (fresh) p[b] = 0;
      });
      s.start = 0; s.ok = 0; s.back = 0;
    }
    s.x = x; s.y = y;
    for (const b of BTN) this.hold[b] = s[b] ? this.hold[b] + dt : 0;
  }
  pr(b) { return this.s[b] && !this.p[b]; }
  rl(b) { return !this.s[b] && this.p[b]; }
  // menu navigation with auto-repeat: returns 'up','down','left','right' or ''
  nav(dt) {
    let d = '';
    const x = this.s.x, y = this.s.y;
    if (Math.abs(x) > 0.55 || Math.abs(y) > 0.55) d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    if (!d) { this.navDir = ''; this.navT = 0; return ''; }
    if (d !== this.navDir) { this.navDir = d; this.navT = 0.38; return d; }
    this.navT -= dt; if (this.navT <= 0) { this.navT = 0.11; return d; }
    return '';
  }
}
const Touch = { x: 0, y: 0, b: { pass: 0, shoot: 0, lob: 0, sprint: 0, swit: 0 }, active: false };
const Devices = [new Device('kbA', 'kbA', 'Keyboard — WASD'), new Device('kbB', 'kbB', 'Keyboard — Arrows')];
let PADS = [];
function pollPads() {
  PADS = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  for (let i = 0; i < PADS.length; i++) {
    if (PADS[i] && !Devices.find(d => d.type === 'pad' && d.pad === i)) Devices.push(new Device('pad' + i, 'pad', 'Gamepad ' + (i + 1), i));
  }
}
function rumble(dev, ms, strong, weak) {
  try { const g = dev && dev.type === 'pad' && PADS[dev.pad]; if (g && g.vibrationActuator && g.vibrationActuator.playEffect) g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => { }); } catch (e) { }
}
function touchDevice() {
  let d = Devices.find(d => d.type === 'touch');
  if (!d) { d = new Device('touch', 'touch', 'Touch screen'); Devices.push(d); }
  return d;
}

// ============================================================
//  AUDIO (all synthesised)
// ============================================================
const Sfx = (() => {
  let ac = null, master, noiseBuf, crowdGain, roarGain, roarFilter, ok = false;
  function init() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = SETTINGS.sound ? 0.8 : 0; master.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.connect(master); master.c = comp;
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.04 * w) / 1.04; d[i] = b * 3.2 + w * 0.12; }
    // crowd bed
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    crowdGain = ac.createGain(); crowdGain.gain.value = 0;
    src.connect(bp); bp.connect(crowdGain); crowdGain.connect(comp); src.start();
    const src2 = ac.createBufferSource(); src2.buffer = noiseBuf; src2.loop = true; src2.playbackRate.value = 1.3;
    roarFilter = ac.createBiquadFilter(); roarFilter.type = 'bandpass'; roarFilter.frequency.value = 900; roarFilter.Q.value = 0.7;
    roarGain = ac.createGain(); roarGain.gain.value = 0;
    src2.connect(roarFilter); roarFilter.connect(roarGain); roarGain.connect(comp); src2.start();
    ok = true;
  }
  const out = () => master.c;
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function noise(t, dur, freq, q, peak, type = 'bandpass') {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1 + Math.random() * 0.3;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.004, peak, dur);
    s.connect(f); f.connect(g); g.connect(out()); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    return f;
  }
  function tone(t, freq, dur, peak, type = 'sine', slide = 0) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = ac.createGain(); env(g, t, 0.005, peak, dur); o.connect(g); g.connect(out()); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  let lastKick = 0;
  return {
    unlock() { init(); if (ac && ac.state === 'suspended') ac.resume(); },
    setOn(v) { if (master) master.gain.value = v ? 0.8 : 0; },
    hold(h) { if (ac) { if (h) ac.suspend(); else ac.resume(); } },
    get ready() { return ok && ac.state === 'running'; },
    kick(p) {
      if (!ok) return; const t = ac.currentTime; if (t - lastKick < 0.03) return; lastKick = t;
      p = clamp(p, 0.1, 1);
      tone(t, 140 + p * 40, 0.09, 0.35 * p + 0.1, 'sine', 0.45);
      noise(t, 0.05 + p * 0.04, 1800 + p * 900, 0.8, 0.25 * p + 0.06);
    },
    thud() { if (!ok) return; const t = ac.currentTime; tone(t, 90, 0.14, 0.3, 'sine', 0.6); noise(t, 0.1, 400, 0.7, 0.18); },
    bounce(p) { if (!ok) return; const t = ac.currentTime; tone(t, 110, 0.06, 0.12 * clamp(p, 0, 1), 'sine', 0.6); },
    post() {
      if (!ok) return; const t = ac.currentTime;
      [523, 1347, 2210, 3120].forEach((f, i) => tone(t, f, 0.9 - i * 0.18, 0.16 / (i + 1), 'sine'));
      tone(t, 180, 0.2, 0.3, 'triangle', 0.7);
    },
    net() { if (!ok) return; const t = ac.currentTime; noise(t, 0.35, 2500, 0.4, 0.22, 'highpass'); },
    catch_() { if (!ok) return; const t = ac.currentTime; tone(t, 160, 0.08, 0.3, 'sine', 0.5); noise(t, 0.06, 900, 1, 0.2); },
    whistle(n = 1, long = false) {
      if (!ok) return; let t = ac.currentTime;
      for (let i = 0; i < n; i++) {
        const dur = long && i === n - 1 ? 0.9 : 0.22;
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 2950;
        const lfo = ac.createOscillator(); lfo.frequency.value = 38; const lg = ac.createGain(); lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency);
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.setValueAtTime(0.16, t + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out()); o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
        t += dur + 0.12;
      }
    },
    ui(k = 0) { if (!ok) return; const t = ac.currentTime; tone(t, k ? 660 : 440, 0.07, 0.12, 'triangle', k ? 1.5 : 1.2); },
    card() { if (!ok) return; const t = ac.currentTime; noise(t, 1.2, 300, 0.4, 0.25); tone(t, 220, 0.6, 0.06, 'sawtooth', 0.7); },
    crowd(level) { if (!ok) return; crowdGain.gain.setTargetAtTime(0.035 + level * 0.09, ac.currentTime, 0.4); },
    roar(level, freq = 900) { if (!ok) return; roarGain.gain.setTargetAtTime(level * 0.42, ac.currentTime, level > 0.3 ? 0.08 : 0.9); roarFilter.frequency.setTargetAtTime(freq, ac.currentTime, 0.2); },
    ooh() {
      if (!ok) return; const t = ac.currentTime;
      const f = noise(t, 1.3, 700, 2.2, 0.35); f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(380, t + 1.2);
    },
    chant() {
      if (!ok) return; let t = ac.currentTime + 0.05;
      const pat = [0, 0.32, 0.64, 0.86, 1.08];
      for (let r = 0; r < 3; r++) { for (const o of pat) { noise(t + o, 0.05, 1700, 0.6, 0.09, 'bandpass'); noise(t + o + 0.012, 0.05, 2400, 0.6, 0.06, 'bandpass'); } t += 1.6; }
    },
    silence() { if (!ok) return; crowdGain.gain.setTargetAtTime(0, ac.currentTime, 0.3); roarGain.gain.setTargetAtTime(0, ac.currentTime, 0.3); },
  };
})();
