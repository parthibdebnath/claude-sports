// world/src/scene.js: the ground, painted in square tiles just before they are needed, and the pictures of everything that stands on it.
// Scene.k: canvas pixels per metre. Nothing here runs per frame except looking things up
const GP = {};   // the big outlines as paths, in metres
const NIGHT = 'rgba(18,14,66,.5)', DUSK = 'rgba(255,112,70,.15)', DUSK2 = 'rgba(74,30,110,.16)';
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; };
const Scene = {
  k: 40, time: 0, pat: {}, tiles: new Map(), free: [], sprites: new Map(), TS: 512, max: 60, stamp: 0,   // time: 0 day, 1 sunset, 2 night
  canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; },
  outline() {   // the shapes of the land and the streets, made once
    if (!GP.coast) { const P = (p, c) => { const q = new Path2D(); for (let i = 0; i < p.length; i += 2) i ? q.lineTo(p[i], p[i + 1]) : q.moveTo(p[i], p[i + 1]); if (c) q.closePath(); return q; }; GP.coast = P(COAST, 1); GP.grass = P(GRASS, 1); GP.snow = P(SNOW, 1); for (const s of PATHS) { s.path = P(s.p); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < s.p.length; i += 2) { a = Math.min(a, s.p[i]); c = Math.max(c, s.p[i]); b = Math.min(b, s.p[i + 1]); d = Math.max(d, s.p[i + 1]); } s.box = [a - s.w, b - s.w, c + s.w, d + s.w]; } this.blotch(); }
  },
  setup(k, time) {
    this.outline();
    if (k === this.k && time === this.time && this.pat.grass) return; this.k = k; this.time = time; this.clear(); this.patterns();
  },
  clear() { for (const t of this.tiles.values()) this.free.push(t.c); this.tiles.clear(); for (const s of this.sprites.values()) s.c.width = 0; this.sprites.clear(); },
  // the slow light and dark of the land, one picture for the whole island at 2 pixels a metre
  blotch() { const c = this.big = this.canvas(GW * 2, GH * 2), n = Art.noise(11), m = Art.noise(23), g = c.getContext('2d'); Art.grain(g, 0, 0, c.width, c.height, 1, (x, y) => (n(x * 0.045, y * 0.055) - 0.5) * 0.7 + (m(x * 0.21, y * 0.26) - 0.5) * 0.45, '#fff0b8', '#2a1c5c', 0.3); },
  // the fine grain of each material: a square that repeats, S metres wide
  patterns() {
    const k = this.k, S = this.S = 6.4, px = Math.round(S * k), mk = (name, f) => { const c = this.canvas(px, px), g = c.getContext('2d'), r = Art.rng(hash(name)); g.scale(px / S, px / S); f(g, r); const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(S / px, S / px)); this.pat[name] = p; };
    const wrap = (g, x, y, d, f) => { f(x, y); if (x < d) f(x + S, y); if (y < d) f(x, y + S); if (x < d && y < d) f(x + S, y + S); };
    mk('grass', (g, r) => { for (let i = 0; i < 520; i++) { const x = r() * S, y = r() * S, c = r() < 0.5 ? 'rgba(236,246,150,.2)' : 'rgba(26,60,70,.2)', l = 0.12 + r() * 0.2; wrap(g, x, y, 0.4, (a, b) => { g.strokeStyle = c; g.lineWidth = 0.045; g.beginPath(); g.moveTo(a, b); g.lineTo(a + (r() - 0.4) * 0.1, b - l); g.stroke(); }); } for (let i = 0; i < 26; i++) wrap(g, r() * S, r() * S, 1.4, (a, b) => E(g, a, b, 0.3 + r() * 0.7, 0.2 + r() * 0.4, i & 1 ? 'rgba(255,250,170,.06)' : 'rgba(30,50,90,.07)')); });
    mk('sand', (g, r) => { for (let i = 0; i < 700; i++) E(g, r() * S, r() * S, 0.035, 0.03, r() < 0.5 ? 'rgba(255,255,240,.5)' : 'rgba(140,84,60,.28)'); for (let i = 0; i < 24; i++) { const x = r() * S, y = r() * S; wrap(g, x, y, 1.5, (a, b) => { g.strokeStyle = i & 1 ? 'rgba(150,96,66,.16)' : 'rgba(255,252,230,.36)'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(a - 0.7, b); g.quadraticCurveTo(a, b - 0.16, a + 0.7, b + 0.05); g.stroke(); }); } });
    mk('snow', (g, r) => { for (let i = 0; i < 90; i++) E(g, r() * S, r() * S, 0.04, 0.03, 'rgba(255,255,255,.9)'); for (let i = 0; i < 22; i++) { const x = r() * S, y = r() * S; wrap(g, x, y, 1.6, (a, b) => { g.strokeStyle = 'rgba(110,140,206,.14)'; g.lineWidth = 0.12; g.beginPath(); g.moveTo(a - 0.8, b); g.quadraticCurveTo(a, b - 0.3, a + 0.8, b); g.stroke(); }); } });
    const slab = (g, r, x, y, w, h, c, e = 0.035) => { Rc(g, x, y, w, h, 'rgba(60,34,70,.55)'); const q = r() < 0.25 ? 0.1 : r() < 0.3 ? -0.09 : 0; Rc(g, x + e, y + e, w - e * 2, h - e * 2, sh(c, q)); Rc(g, x + e, y + e, w - e * 2, 0.04, 'rgba(255,246,220,.3)'); Rc(g, x + w - e - 0.04, y + e, 0.04, h - e * 2, 'rgba(255,246,220,.22)'); };
    mk('stone', (g, r) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) slab(g, r, i * S / 6 - (j & 1 ? S / 12 : 0), j * S / 8, S / 6, S / 8, '#d8c9ae'); for (let j = 1; j < 8; j += 2) slab(g, r, S - S / 12, j * S / 8, S / 6, S / 8, '#d8c9ae'); });
    mk('cobble', (g, r) => { Rc(g, 0, 0, S, S, '#8a7168'); for (let j = 0; j < 16; j++) for (let i = 0; i < 13; i++) { const x = (i + (j & 1) * 0.5) * S / 13, y = (j + 0.5) * S / 16, c = sh(['#c2a48e', '#b89a8c', '#cbb097', '#a98d86'][r() * 4 | 0], 0); wrap(g, x, y, 0.3, (a, b) => { E(g, a, b, 0.235, 0.185, c); E(g, a + 0.05, b - 0.05, 0.13, 0.08, 'rgba(255,244,214,.32)'); }); } });
    mk('neon', (g, r) => { Rc(g, 0, 0, S, S, '#4d4570'); for (let i = 0; i < 420; i++) E(g, r() * S, r() * S, 0.04, 0.03, r() < 0.5 ? 'rgba(255,240,255,.2)' : 'rgba(16,8,44,.34)'); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { Rc(g, i * 1.6, j * 1.6, 1.6, 0.035, 'rgba(18,8,46,.6)'); Rc(g, i * 1.6, j * 1.6, 0.035, 1.6, 'rgba(18,8,46,.6)'); if ((i + j) % 2 === 0) Rc(g, i * 1.6 + 0.035, j * 1.6 + 0.035, 1.565, 1.565, 'rgba(150,120,230,.13)'); } });
    mk('wood', (g, r) => { for (let i = 0; i < 16; i++) { const x = i * 0.4; Rc(g, x, 0, 0.4, S, 'rgba(50,24,40,.75)'); const c = sh('#c08a5a', (r() - 0.5) * 0.3); Rc(g, x + 0.03, 0, 0.35, S, c); Rc(g, x + 0.33, 0, 0.04, S, 'rgba(255,236,190,.3)'); for (let q = 0; q < 5; q++) Rc(g, x + 0.06 + r() * 0.26, r() * S, 0.02, 0.6 + r(), 'rgba(70,34,40,.3)'); const y = r() * S; Rc(g, x, y, 0.4, 0.05, 'rgba(50,24,40,.7)'); E(g, x + 0.2, (y + 0.15) % S, 0.03, 0.03, '#5a3a3a'); } });
    mk('sea', (g, r) => { for (let i = 0; i < 34; i++) { const x = r() * S, y = r() * S, l = 0.3 + r() * 0.6; wrap(g, x, y, 1.4, (a, b) => { g.strokeStyle = i & 1 ? 'rgba(210,246,255,.2)' : 'rgba(10,30,90,.16)'; g.lineWidth = 0.09; g.beginPath(); g.moveTo(a - l, b); g.quadraticCurveTo(a - l / 2, b - 0.18, a, b); g.quadraticCurveTo(a + l / 2, b - 0.18, a + l, b); g.stroke(); }); } });
  },
  // paints the ground of the box (x0, y0, x1, y1) in metres. g is already scaled so that a metre is a metre each way
  ground(g, x0, y0, x1, y1) {
    const P = this.pat, w = x1 - x0, h = y1 - y0, all = c => Rc(g, x0, y0, w, h, c), st = (p, lw, c) => { g.lineWidth = lw; g.strokeStyle = c; g.stroke(p); }; let near = 99, far = -99;
    for (let y = y0; y <= y1 + 0.1; y += h / 6) for (let x = x0; x <= x1 + 0.1; x += w / 6) { const s = shore(x, y); if (s < near) near = s; if (s > far) far = s; } const pad = Math.max(w, h) / 6 * 0.75; near -= pad; far += pad;
    g.lineJoin = g.lineCap = 'round';
    if (near < 1) {
      all('#1b6a9e'); if (far > -14) for (const [lw, c] of [[26, '#2079aa'], [17, '#2a8fb8'], [10.5, '#45adc4'], [5.4, '#7fd3d6']]) st(GP.coast, lw, c); all(P.sea); if (far > -4) { st(GP.coast, 1.5, 'rgba(255,255,255,.55)'); st(GP.coast, 0.7, '#fff'); }
    }
    if (far > -1) {
      if (near < 1) { g.save(); g.clip(GP.coast); } all('#eed29a'); if (near < 3) st(GP.coast, 3.2, '#d9b27c'); all(P.sand); if (near < 1) g.restore();
      st(GP.grass, 1.5, 'rgba(120,120,60,.3)'); g.fillStyle = '#5da653'; g.fill(GP.grass); g.fillStyle = P.grass; g.fill(GP.grass); st(GP.grass, 0.3, 'rgba(210,232,130,.4)');
      if (x0 < 102 && y0 < 60) { st(GP.snow, 1.6, 'rgba(226,240,240,.55)'); g.fillStyle = '#e9f0fb'; g.fill(GP.snow); g.fillStyle = P.snow; g.fill(GP.snow); }
      if (y1 < 112 || near > 6) this.lawn(g);
      const hit = s => s.box[0] < x1 && s.box[2] > x0 && s.box[1] < y1 && s.box[3] > y0, COL = { stone: ['#a08a78', '#d8c9ae'], spur: ['#a08a78', '#d8c9ae'], cobble: ['#6d5650', '#b89a8c'], neon: ['#241c44', '#4d4570'], wood: ['#5f3c34', '#c08a5a'] };
      for (const s of PATHS) if (hit(s)) { st(s.path, s.w + 1, 'rgba(50,24,70,.2)'); st(s.path, s.w + 0.5, COL[s.k][0]); }
      const pl = PLAZA, inP = pl.x + 15 > x0 && pl.x - 15 < x1 && pl.y + 15 > y0 && pl.y - 15 < y1; if (inP) { E(g, pl.x, pl.y, 13.7, 13.7, 'rgba(50,24,70,.2)'); E(g, pl.x, pl.y, 13.3, 13.3, '#a08a78'); }
      for (const o of [1, 0]) for (const s of PATHS) if ((s.k === 'spur') === !!o && hit(s)) { st(s.path, s.w, COL[s.k][1]); st(s.path, s.w, P[s.k === 'spur' ? 'stone' : s.k]); if (s.k === 'neon') { for (const [q, c] of [[s.w / 2 - 0.35, '#ff5ab0'], [s.w / 2 - 0.62, '#42d8ff']]) for (const e of [-1, 1]) { g.save(); g.translate(0, q * e); st(s.path, 0.13, c); g.restore(); } } }
      if (inP) this.plaza(g, pl);
    }
    if (x1 > 96 && x0 < 124 && y1 > 134) this.pier(g);
    {
    }
    for (const v of PLACES) if (v.x + v.w / 2 + 9 > x0 && v.x - v.w / 2 - 14 < x1 && v.y + 9 > y0 && v.y - v.d - 3 < y1) this.site(g, v);
    g.save(); g.globalAlpha = 0.9; g.drawImage(this.big, X0, Y0, GW, GH); g.restore();
    for (const p of PROPS) if (p.x > x0 - 7 && p.x < x1 + 7 && p.y > y0 - 7 && p.y < y1 + 7) this.foot(g, p);
    if (this.time === 1) { all(DUSK); all(DUSK2); } else if (this.time === 2) { all(NIGHT); this.glows(g, x0, y0, x1, y1); }
  },
  pier(g) { const P = this.pat; for (const [a, b, c, d] of [[PIER[0], 145, PIER[2], PIER[3]], PIER2]) { Rc(g, a - 0.5, b + 0.5, c - a, d - b + 0.6, 'rgba(10,20,70,.34)'); Rc(g, a, d, c - a, 0.6, '#5f3c34'); for (let x = a + 0.3; x < c; x += 1.9) Rc(g, x, d + 0.5, 0.34, 0.9, '#4a2c30'); } for (const [a, b, c, d] of [PIER, PIER2]) { Rc(g, a, b, c - a, d - b, '#c08a5a'); Rc(g, a, b, c - a, d - b, P.wood); for (const x of [a, c - 0.24]) Rc(g, x, b, 0.24, d - b, '#8a5a40'); } Rc(g, PIER[0] + 0.24, PIER2[1], PIER[2] - PIER[0] - 0.48, 0.4, '#c08a5a'); Rc(g, PIER2[0], PIER2[3] - 0.24, 18, 0.24, '#8a5a40'); },
  lawn(g) {   // the hotel green: mown stripes and a small pitch
    for (let i = 0; i < 6; i++) if (i % 2) Rc(g, 98.4 + i * 1.4, 61.8, 1.4, 6.8, 'rgba(240,250,160,.13)'); lines(g, 'rgba(255,255,246,.75)', 0.12, () => { box(g, 98.4, GOAL.y, 8.4, 6.2); box(g, GOAL.x - 2.7, GOAL.y, 5.4, 2.4); });
  },
  plaza(g, p) {
    const P = this.pat; E(g, p.x, p.y, 13, 13, '#d8c9ae'); E(g, p.x, p.y, 13, 13, P.stone); for (const [r, w, c] of [[12.6, 0.5, '#b4514a'], [9.4, 0.32, '#3c6f96'], [6.2, 0.9, '#e9dcc0'], [6.2, 0.2, '#b4514a']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke(); }
    for (let i = 0; i < 16; i++) { const a = i * TAU / 16, b = TAU / 32, L = i % 2 ? 8.6 : i % 4 ? 10.2 : 12; Po(g, i % 2 ? '#d9a04e' : i % 4 ? '#3c6f96' : '#b4514a', p.x + Math.cos(a) * L, p.y + Math.sin(a) * L, p.x + Math.cos(a + b) * 6.6, p.y + Math.sin(a + b) * 6.6, p.x + Math.cos(a) * 6.6, p.y + Math.sin(a) * 6.6); Po(g, i % 2 ? '#f0c987' : i % 4 ? '#6d9cc0' : '#d97a6a', p.x + Math.cos(a) * L, p.y + Math.sin(a) * L, p.x + Math.cos(a - b) * 6.6, p.y + Math.sin(a - b) * 6.6, p.x + Math.cos(a) * 6.6, p.y + Math.sin(a) * 6.6); }
    E(g, p.x - 1.2, p.y + 0.9, 4.6, 4.4, 'rgba(40,16,70,.3)');
  },
  // where a place meets the ground: paving, a door mat, its shadow, or its pitch
  site(g, v) {
    const a = v.x - v.w / 2, b = v.y - v.d, ice = v.id === 'skiing' || v.id === 'curling' || v.id === 'icehockey';
    if (v.open) { const r = Art.rng(hash(v.id)); Rc(g, a - 0.5, b - 0.3, v.w + 1, v.d + 0.7, 'rgba(50,24,70,.22)'); g.save(); g.beginPath(); g.rect(a, b, v.w, v.d); g.clip(); g.translate(v.x, v.y); (GROUND[v.id])(g, r); g.restore(); if (!/tennis|basketball|waterslides/.test(v.id)) { g.fillStyle = this.pat[v.id === 'volleyball' ? 'sand' : 'grass']; g.save(); g.globalAlpha = 0.5; g.fillRect(a, b, v.w, v.d); g.restore(); } }
    else { if (v.id !== 'skiing') { Art.rr(g, a - 1.3, b + 0.4, v.w + 2.6, v.d + 1.6, 0.6); g.fillStyle = ice ? '#c3d0e6' : '#c9b89c'; g.fill(); g.fillStyle = this.pat.stone; g.globalAlpha = ice ? 0.35 : 0.8; g.fill(); g.globalAlpha = 1; } if (v.id === 'skiing') { E(g, v.x - 3, v.y - 5, 15, 7, 'rgba(60,40,120,.26)'); E(g, v.x - 1, v.y - 4, 13, 6, '#dfe8f7'); Rc(g, a, v.y - 0.1, v.w, 0.8, 'rgba(60,40,120,.26)'); return this.mat(g, v); } const h = Math.min(v.h, 11), sx = SUN[0] * h, sy = SUN[1] * h * 0.55; g.fillStyle = 'rgba(40,16,74,.34)'; g.beginPath(); g.moveTo(a, b); g.lineTo(a + sx, b + sy); g.lineTo(a + sx, v.y + sy); g.lineTo(a + v.w + sx * 0.92, v.y + sy); g.lineTo(a + v.w, v.y); g.lineTo(a, v.y); g.fill(); Rc(g, a - 0.2, v.y - 0.1, v.w + 0.4, 0.7, 'rgba(40,16,74,.3)'); }
    this.mat(g, v);
  },
  mat(g, v) {   // the door mat
    const mx = v.gx, my = v.gy + v.out * 1.5; g.fillStyle = 'rgba(40,16,74,.3)'; Art.rr(g, mx - 1.45, my - 0.72, 2.9, 1.6, 0.25); g.fill(); Art.rr(g, mx - 1.4, my - 0.8, 2.8, 1.5, 0.25); g.fillStyle = v.id === 'hotel' ? '#c23b4e' : '#2b2f72'; g.fill(); Art.rr(g, mx - 1.2, my - 0.62, 2.4, 1.14, 0.16); g.strokeStyle = '#ffd23f'; g.lineWidth = 0.11; g.stroke(); const s = v.out; Po(g, '#ffd23f', mx - 0.5, my + 0.24 * s, mx, my - 0.36 * s, mx + 0.5, my + 0.24 * s, mx + 0.2, my + 0.24 * s, mx, my + 0.02 * s, mx - 0.2, my + 0.24 * s);
  },
  // the shadow of a prop, or all of it when it lies flat
  foot(g, p) {
    const r = Art.rng(hash(p.k) + (p.x * 31 + p.y * 17 | 0)), S = 'rgba(40,16,74,.3)', cast = (h, w, o = 0) => { g.fillStyle = S; g.beginPath(); g.ellipse(p.x + SUN[0] * h * 0.55, p.y + SUN[1] * h * 0.4 + o, w * 1.5, w * 0.85, -0.32, 0, TAU); g.fill(); };
    switch (p.k) {
      case 'tree': cast(3.4, 1.7); break; case 'pine': case 'snowpine': cast(3.4, 1.3); break; case 'palm': cast(5, 1.5); E(g, p.x, p.y, 0.5, 0.3, S); break;
      case 'lamp': g.strokeStyle = S; g.lineWidth = 0.16; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + SUN[0] * 3.4, p.y + SUN[1] * 3.4); g.stroke(); E(g, p.x + SUN[0] * 3.4, p.y + SUN[1] * 3.4, 0.36, 0.3, S); break;
      case 'flowers': E(g, p.x, p.y, 1, 0.8, 'rgba(36,80,50,.5)'); for (let i = 0; i < 16; i++) { const a = r() * TAU, d = Math.sqrt(r()), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.8, c = [['#ff6a8a', '#ffd23f'], ['#ffffff', '#ffb03a'], ['#a07aff', '#ffe27a']][p.v][i % 5 ? 0 : 1]; E(g, x - 0.05, y + 0.08, 0.13, 0.1, 'rgba(24,50,50,.4)'); E(g, x, y, 0.13, 0.14, c); E(g, x + 0.03, y - 0.04, 0.05, 0.05, '#fff6d6'); } break;
      case 'drift': E(g, p.x - 0.2, p.y + 0.2, 1.3, 0.8, 'rgba(110,136,200,.35)'); E(g, p.x, p.y, 1.2, 0.7, '#f8fbff'); E(g, p.x + 0.3, p.y - 0.15, 0.7, 0.35, '#ffffff'); break;
      case 'bush': E(g, p.x - 0.5, p.y + 0.35, 1.1, 0.75, S); for (const [k, o] of [[-0.4, 0], [0, 0.14], [0.26, 0.32]]) for (let i = 0; i < 7; i++) { const a = i * 0.9 + p.v, d = i ? 0.5 : 0; E(g, p.x + Math.cos(a) * d + o * 0.3, p.y + Math.sin(a) * d * 0.7 - o * 0.5, 0.46 * (1 - o), 0.44 * (1 - o), sh(['#3f9a50', '#5aa84a', '#2f8a5c'][p.v], k)); } break;
      case 'parasol': { const c = ['#ff6a5a', '#38b8ff', '#ffd23f', '#7cd85a'][p.v]; cast(2.2, 1.35); for (const e of [-1, 1]) { Rc(g, p.x + e * 0.95 - 0.42, p.y - 0.2, 0.84, 2.2, 'rgba(120,70,60,.3)'); Rc(g, p.x + e * 0.95 - 0.38, p.y - 0.3, 0.84, 2.2, e > 0 ? c : '#fff6e4'); for (let i = 0; i < 4; i++) Rc(g, p.x + e * 0.95 - 0.38, p.y - 0.1 + i * 0.56, 0.84, 0.16, e > 0 ? '#fff6e4' : c); } break; }
      case 'boat': if (p.r) cast(1, 2); break; case 'stall': cast(2.6, 1.9); break; case 'guard': cast(3, 1.1); break; case 'rock': cast(1.3, 1.2); break; default: cast(1, 0.9);
    }
  },
  glows(g, x0, y0, x1, y1) {
    g.save(); g.globalCompositeOperation = 'lighter'; const at = (x, y, r, c, a) => { if (x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1) Art.glow(g, x, y, r, c, a); };
    for (const p of PROPS) if (p.k === 'lamp') at(p.x, p.y, 5.4, p.v === 1 ? '#e070ff' : '#ffb65a', 0.5);
    for (const v of PLACES) { const c = GLOW[v.id] || '#ffc878'; at(v.gx, v.gy + v.out * 1.6, 5, c, 0.55); if (!v.open) for (const s of [-1, 1]) at(v.x + s * v.w * 0.32, v.y + 1.4, 4.4, c, 0.34); else at(v.x, v.y - v.d / 2, Math.max(v.w, v.d) * 0.62, '#fff0c0', 0.42); } at(PLAZA.x, PLAZA.y, 9, '#7ad4ff', 0.5); g.restore();
  },
  // ---------- tiles: a square of ground by its column and row. bake: paint it now if it is missing
  tile(i, j, bake) {
    const id = j * 4096 + i; let t = this.tiles.get(id); if (t) { t.used = this.stamp; return t.c; } if (!bake) return null;
    if (this.tiles.size >= this.max) { let o = null, ok = 0; for (const [q, u] of this.tiles) if (!o || u.used < o.used) { o = u; ok = q; } if (o.used < this.stamp - 1) { this.tiles.delete(ok); this.free.push(o.c); } }
    const T = this.TS, c = this.free.pop() || this.canvas(T, T), g = c.g || (c.g = c.getContext('2d', { alpha: false })), k = this.k, x = X0 + i * T / k, y = Y0 + j * T / k / TY; g.setTransform(k, 0, 0, k * TY, -x * k, -y * k * TY); this.ground(g, x, y, x + T / k, y + T / k / TY); g.setTransform(1, 0, 0, 1, 0, 0); this.tiles.set(id, { c, used: this.stamp }); return c;
  },
  // ---------- pictures of standing things. box: [left, up, right, down] in metres round the point (x, y) it stands on
  // the island, or a piece of it, as one still picture (the map screen, and the panel on the resort's front page)
  picture(x0, y0, x1, y1, k, time) {
    this.outline(); const S = Object.create(Scene); S.k = k; S.time = time; S.pat = {}; S.sprites = new Map(); S.patterns(); const c = Scene.canvas((x1 - x0) * k, (y1 - y0) * k * TY), g = c.getContext('2d'); g.setTransform(k, 0, 0, k * TY, -x0 * k, -y0 * k * TY); S.ground(g, x0, y0, x1, y1); g.setTransform(1, 0, 0, 1, 0, 0);
    for (const s of [FOUNT, ...STAND]) { if (/lamp|bench|planter|sign/.test(s.key) || s.x < x0 - 20 || s.x > x1 + 20 || s.y < y0 || s.y > y1 + 26) continue; const q = s.get(S); g.drawImage(q.c, Math.round((s.x - x0) * k - q.ox), Math.round((s.y - y0) * k * TY - q.oy)); } for (const q of S.sprites.values()) q.c.width = 0; return c;
  },
  sprite(key, box, paint) {
    let s = this.sprites.get(key); if (s) return s; const k = this.k, ox = Math.ceil(box[0] * k), oy = Math.ceil(box[1] * k), c = this.canvas(ox + box[2] * k, oy + box[3] * k), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, ox, oy);
    const q = new Kit(g, box.v, this.time === 2, Art.rng(hash(key))); paint(q); if (this.time) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; for (const t of this.time === 1 ? [DUSK, DUSK2] : [NIGHT]) Rc(g, 0, 0, c.width, c.height, t); g.globalCompositeOperation = 'source-over'; g.setTransform(k, 0, 0, k, ox, oy); for (let i = 0; i < q.late.length; i++) q.late[i](); }
    s = { c, ox, oy }; this.sprites.set(key, s); return s;
  },
};
const GLOW = { bowling: '#ff7ac8', pinball: '#54f0ff', airhockey: '#38b8ff', bumper: '#ffb84a', wordbomb: '#ffb03a', pool: '#7dffb0', icehockey: '#9fd8ff', skiing: '#8fe0ff', curling: '#9fd8ff', sumo: '#ff9a5a' };

// ---------- trees and street furniture: PROP[kind] = [box, paint(kit, which)]
const PROP = {
  tree: [[2.7, 6, 2.7, 0.4], (k, v) => Art.tree(k.g, 0, 0.05, 4.7, ['#4f9a4a', '#6aa845', '#3f8a55', '#d98a4a'][v], k.r)],
  pine: [[2.6, 6, 2.6, 0.6], (k, v) => pine(k.g, 0, 0, 4.4 + v * 0.45, k.r, 0, 1)], snowpine: [[2.6, 6, 2.6, 0.6], (k, v) => pine(k.g, 0, 0, 4.2 + v * 0.45, k.r, 1, 1)],
  palm: [[2.7, 5.6, 2.7, 0.4], (k, v) => { const g = k.g, l = (v - 1) * 0.7, H = 4.1; for (let i = 0; i < 14; i++) { const t = i / 14, x = l * t * t, y = -H * t, w = 0.25 - t * 0.09; Po(g, i % 2 ? '#a06a44' : '#8a5838', x - w, y, x + w, y, l * (t + 0.08) ** 2 + w * 0.86, y - H / 13, l * (t + 0.08) ** 2 - w * 0.86, y - H / 13); Rc(g, x + w * 0.3, y - 0.26, w * 0.5, 0.26, 'rgba(255,230,180,.3)'); } for (let i = 0; i < 8; i++) { const a = -0.35 + i * (Math.PI + 0.7) / 7 + Math.PI, L = 1.95 + (i % 2) * 0.3, ex = l + Math.cos(a) * L, ey = -H + Math.sin(a) * L * 0.62 + 0.85; const c = i % 2 ? '#4fa352' : '#3a8a4c', mx = l + Math.cos(a) * L * 0.55, my = -H - 0.75 + Math.sin(a) * 0.45; g.fillStyle = sh(c, -0.34); g.beginPath(); g.moveTo(l, -H); g.quadraticCurveTo(mx, my + 0.1, ex, ey + 0.1); g.quadraticCurveTo(mx, my + 0.85, l, -H); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(l, -H); g.quadraticCurveTo(mx, my, ex, ey); g.quadraticCurveTo(mx, my + 0.5, l, -H); g.fill(); g.strokeStyle = sh(c, 0.4); g.lineWidth = 0.06; g.beginPath(); g.moveTo(l, -H); g.quadraticCurveTo(mx, my + 0.1, ex, ey); g.stroke(); } E(g, l - 0.16, -H + 0.16, 0.17, 0.17, '#7a4a2c'); E(g, l + 0.16, -H + 0.2, 0.17, 0.17, '#8f5a34'); }],
  lamp: [[1.6, 5, 1.6, 0.3], (k, v) => { const g = k.g, c = ['#3a4a5c', '#5a3a8a', '#6a4632'][v], T = k.pole(0, 0, 3.7, 0.15, c), L = v === 1 ? '#ff9af0' : '#ffe2a0'; Rc(g, -0.2, -0.16, 0.4, 0.2, c); const f = () => { if (k.night) Art.glow(g, 0, T - 0.24, 1.5, L, 0.8); if (v === 1) { g.strokeStyle = L; g.lineWidth = 0.13; g.beginPath(); g.arc(0, T - 0.32, 0.32, 0, TAU); g.stroke(); } else { E(g, 0, T - 0.24, 0.3, 0.32, L); E(g, 0.09, T - 0.33, 0.1, 0.12, '#fff'); } }; f(); if (v !== 1) { Po(g, c, -0.36, T - 0.42, 0.36, T - 0.42, 0, T - 0.78); Rc(g, -0.22, T - 0.02, 0.44, 0.1, c); } if (k.night) k.lit(f); }],
  bench: [[1.1, 1.1, 1.1, 0.3], (k, v) => { const g = k.g, c = ['#a8683c', '#3c7a96', '#b4514a'][v]; for (const x of [-0.75, 0.75]) Rc(g, x - 0.05, -0.4, 0.1, 0.45, '#3a3448'); for (let i = 0; i < 3; i++) { Rc(g, -0.95, -0.98 + i * 0.19, 1.9, 0.14, sh(c, 0.16 - i * 0.08)); } for (let i = 0; i < 2; i++) Rc(g, -0.95, -0.42 + i * 0.14, 1.9, 0.12, sh(c, 0.26 - i * 0.14)); Rc(g, -0.95, -0.14, 1.9, 0.06, sh(c, -0.4)); }],
  planter: [[0.9, 1.3, 0.9, 0.3], (k, v) => { const g = k.g; Po(g, '#b07a58', -0.5, -0.5, 0.5, -0.5, 0.4, 0.08, -0.4, 0.08); Po(g, '#d09a72', 0.1, -0.5, 0.5, -0.5, 0.4, 0.08, 0.1, 0.08); Rc(g, -0.56, -0.58, 1.12, 0.14, '#e0b088'); for (const [q, o] of [[-0.3, 0], [0.06, 0.1], [0.26, 0.2]]) for (let i = 0; i < 6; i++) E(g, -0.4 + i * 0.16 + o * 0.2, -0.76 - Math.sin(i / 5 * 3.14) * 0.2 - o, 0.24 * (1 - o), 0.22 * (1 - o), sh('#4a9a50', q)); const c = ['#ff6a8a', '#ffd23f', '#b08aff'][v]; for (let i = 0; i < 7; i++) E(g, -0.42 + i * 0.14, -0.86 - (i % 3) * 0.13, 0.085, 0.085, i % 3 ? c : '#fff'); }],
  stall: [[2, 3.6, 2, 0.4], (k, v) => { const g = k.g, c = ['#ff7a9a', '#38a8d8', '#ffa03a'][v]; k.block(0, 0, 0, 3, 1.6, 1.1, sh(c, 0.35), '#fff6e4', 'plank', 0); for (const x of [-1.4, 1.4]) k.pole(x, 0, 2.6, 0.1, '#fff6e4'); if (v === 1) for (let i = 0; i < 5; i++) E(g, -1.05 + i * 0.5, -1.2, 0.2, 0.18, ['#ff6a5a', '#ffd23f', '#7cd85a'][i % 3]); k.awning(0, -0.5, 3.1, 3.6, 0.9, c); if (v === 0) { Po(g, '#e0a860', -0.3, -2.75, 0.3, -2.75, 0, -2.1); E(g, 0, -2.86, 0.36, 0.33, '#fff0d8'); E(g, 0.06, -3.14, 0.26, 0.24, '#ff9ab4'); } else if (v === 2) { Art.rr(g, -0.7, -3.05, 1.4, 0.44, 0.2); g.fillStyle = '#e0903a'; g.fill(); Art.rr(g, -0.8, -2.94, 1.6, 0.2, 0.1); g.fillStyle = '#c8503a'; g.fill(); Ln(g, '#ffd23f', 0.07, -0.6, -2.9, -0.3, -2.8, 0, -2.9, 0.3, -2.8, 0.6, -2.9); } else { Rc(g, -0.3, -3.1, 0.6, 0.66, '#e8f6ff'); Rc(g, -0.3, -2.94, 0.6, 0.5, '#ffb03a'); Ln(g, '#ff5a8a', 0.07, 0.1, -2.9, 0.34, -3.4); } }],
  sign: [[1.4, 3.2, 1.4, 0.3], (k, v) => { const g = k.g; k.pole(0, 0, 3, 0.16, '#6a4632'); const S = v ? [['OLD TOWN', -1, '#8a4a38'], ['SNOW', -1, '#3c6ea8'], ['ARCADE', 1, '#5a3a9a']] : [['BEACH', 1, '#2f8fa8'], ['MOTOR PARK', 1, '#c9453c'], ['GARDENS', -1, '#3f8a55']]; S.forEach(([s, d, c], i) => { const y = -2.2 + i * 0.56; Po(g, sh(c, -0.4), -1.05, y + 0.04, 1.05, y + 0.04, 1.05, y + 0.46, -1.05, y + 0.46); Po(g, c, d > 0 ? -1 : -1.3, d > 0 ? y : y + 0.2, d > 0 ? -1 : -1, y, 1, y, d > 0 ? 1.3 : 1, d > 0 ? y + 0.2 : y, 1, y + 0.4, -1, y + 0.4); Tx(g, s, 0, y + 0.22, 0.29, '#fff6e0', 800); }); }],
  parasol: [[1.6, 2.9, 1.6, 0.3], (k, v) => { const g = k.g, c = ['#ff6a5a', '#38b8ff', '#ffd23f', '#7cd85a'][v]; k.pole(0, 0, 2.5, 0.09, '#fff6e4'); for (let i = 0; i < 8; i++) { const a = -1.4 + i * 0.35, q = i % 2 ? '#fff6e4' : c; Po(g, sh(q, (i - 4) * 0.05), a, -1.62, a + 0.35, -1.62, 0, -2.6); g.fillStyle = sh(q, (i - 4) * 0.05); g.beginPath(); g.arc(a + 0.175, -1.62, 0.175, 0, Math.PI); g.fill(); } E(g, 0, -2.6, 0.08, 0.08, '#fff'); }],
  guard: [[1.4, 4, 1.4, 0.4], k => { const g = k.g; for (const [a, b] of [[-0.9, -0.5], [0.9, 0.5]]) Ln(g, '#fff6e4', 0.13, a, 0.05, b, -2.2); for (let i = 1; i < 4; i++) Ln(g, '#e9d8bc', 0.1, -0.9 + i * 0.1, -i * 0.55, 0.9 - i * 0.1, -i * 0.55); Rc(g, -0.8, -2.35, 1.6, 0.2, '#ff5a3c'); Rc(g, -0.7, -3.2, 1.4, 0.8, sh('#ff5a3c', 0.1)); Rc(g, -0.7, -3.2, 1.4, 0.12, '#ffb0a0'); Rc(g, -0.12, -3.05, 0.24, 0.6, '#fff'); Rc(g, -0.3, -2.87, 0.6, 0.24, '#fff'); k.flag(1, 0, 4.4, '#ffd23f'); }],
  boat: [[2.4, 2.2, 2.4, 0.7], (k, v) => { const g = k.g, c = ['#d8453c', '#2f8fa8', '#ffd23f'][v]; g.fillStyle = sh(c, -0.35); g.beginPath(); g.moveTo(-2.2, -0.75); g.quadraticCurveTo(-1.8, 0.5, -0.6, 0.5); g.lineTo(1, 0.5); g.quadraticCurveTo(2, 0.4, 2.3, -0.75); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(-2.2, -0.75); g.quadraticCurveTo(-1.9, 0.2, -0.6, 0.2); g.lineTo(1, 0.2); g.quadraticCurveTo(2, 0.1, 2.3, -0.75); g.fill(); E(g, 0, -0.74, 2.2, 0.42, '#fff6e4'); E(g, 0, -0.7, 1.95, 0.3, '#7a4a34'); for (const x of [-0.8, 0.5]) Rc(g, x, -0.92, 0.34, 0.42, '#c98b5a'); Ln(g, '#e0b080', 0.1, -1.4, -0.6, 1.6, -1.3); }],
  rock: [[1.7, 1.6, 1.7, 0.6], (k, v) => { const g = k.g; Po(g, '#5f5a78', -1.4, 0.25, -1.2, -0.7, -0.3, -1.3, 0.7, -1.1, 1.4, -0.2, 1.2, 0.35); Po(g, '#8a86a2', -0.3, -1.3, 0.7, -1.1, 1.4, -0.2, 0.3, -0.35, -0.5, -0.6); Po(g, '#b5b0c4', -0.1, -1.24, 0.65, -1.08, 0.95, -0.7, 0.2, -0.72); if (v) E(g, -0.8, 0.12, 0.4, 0.16, '#4f8a6a'); }],
};
const FLAT = { flowers: 1, bush: 1, drift: 1 };
// every standing thing in the world, back to front, with how to get its picture
const STAND = [];
(() => {
  for (const p of PROPS) if (!FLAT[p.k]) { const [b, f] = PROP[p.k], key = p.k + p.v; STAND.push({ x: p.x, y: p.y, b, key, get: (S = Scene) => S.sprite(key, b, k => f(k, p.v)), a: 1, big: 0 }); }
  for (const v of PLACES) {
    if (!v.open) { const b = [v.w / 2 + 2, v.d * TY + v.h * TZ + 3.6, v.w / 2 + 2, 1.6]; b.v = v; STAND.push({ x: v.x, y: v.y, b, key: v.id, get: (S = Scene) => S.sprite(v.id, b, k => FACE[v.id](k)), a: 1, big: 1, v }); continue; }
    PARTS[v.id].forEach(([back, h, f], i) => { const b = [v.w / 2 + 2, h + 2.4, v.w / 2 + 2, 4], key = v.id + i; b.v = v; STAND.push({ x: v.x, y: v.y - back + 0.01, b, key, get: (S = Scene) => S.sprite(key, b, f), a: 1, big: 0, v }); });
  }
  const g = [2.2, 2.4, 2.2, 1.4]; for (const s of STAND) s.gate = !!(s.v && s.v.north && s.y < s.v.y - s.v.d + 0.1); STAND.push({ x: GOAL.x, y: GOAL.y, b: g, key: 'goal', a: 1, big: 0, get: (S = Scene) => S.sprite('goal', g, k => { const q = k.g, w = GOAL.w, T = -1.9 * TZ, B = -1.2 * TY; q.strokeStyle = 'rgba(255,255,255,.55)'; q.lineWidth = 0.04; q.beginPath(); for (let i = 0; i <= 10; i++) { const x = -w / 2 + i * w / 10; q.moveTo(x, T); q.lineTo(x * 0.94, B - 0.9); q.lineTo(x * 0.94, B); } for (let i = 0; i < 6; i++) { const t = i / 5; q.moveTo(-w / 2 + t * 0.1, T + t * (B - T)); q.lineTo(w / 2 - t * 0.1, T + t * (B - T)); } q.stroke(); Ln(q, '#fff', 0.15, -w / 2, 0, -w / 2, T, w / 2, T, w / 2, 0); }) });
  STAND.sort((a, b) => a.y - b.y);
})();
// the plaza's fountain and the still shape of its water. The renderer adds what moves
const FOUNT = { x: PLAZA.x, y: PLAZA.y + 4, key: 'fountain', get: (S = Scene) => S.sprite('fountain', [4.6, 6.4, 4.6, 3.2], q => { const g = q.g; E(g, 0, 0.35, 4.2, 2.78, sh('#c9b89c', -0.4)); E(g, 0, 0, 4.2, 2.78, '#efe4cc'); E(g, 0, 0.02, 3.72, 2.44, '#b7a68c'); E(g, 0, 0.16, 3.7, 2.36, '#2a9cc0'); E(g, 0.3, 0, 2.9, 1.7, 'rgba(150,232,246,.45)'); Rc(g, -0.5, -1.9, 1, 1.9, Gh(g, -0.5, 0.5, '#a08f78', '#e6dac0', '#fff8e4')); E(g, 0, -1.8, 1.75, 0.72, '#b7a68c'); E(g, 0, -1.98, 1.75, 0.72, '#f4ead2'); E(g, 0, -1.96, 1.45, 0.52, '#4fc0d8'); Rc(g, -0.24, -3, 0.48, 1.1, Gh(g, -0.24, 0.24, '#a08f78', '#fff8e4')); q.orb(0, 0, 0, 0, '#fff'); E(g, 0, -3.06, 0.62, 0.26, '#f4ead2'); g.save(); Fountain.body(g); g.restore(); }) };
