// shared/art.js: the resort's drawing kit, one object so it clashes with nothing and needs nothing (soccer and the courts have no shared core).
// The look (notes.md §7): one warm key light from the upper right, shadows shifted to violet, a warm near-black outline on people and
// play pieces, texture at two scales on every surface, haze with distance, dark framing in front.
// Anything marked "bake" allocates, so call it only while building a cached layer
const Art = (() => {
  const T = Math.PI * 2, OUT = '#2b1a1f', FONT = 'Rubik,system-ui,sans-serif';
  const mixN = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t), cl = (v, a, b) => v < a ? a : v > b ? b : v;
  // ---------- numbers and colours
  function rng(s) { s = (s * 7919 + 17) % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }
  function noise(seed) {   // smooth value noise, 0..1
    const r = rng(seed), v = new Float32Array(4096); for (let i = 0; i < 4096; i++) v[i] = r();
    const at = (i, j) => v[(j & 63) * 64 + (i & 63)];
    return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j); return mixN(mixN(at(i, j), at(i + 1, j), fx), mixN(at(i, j + 1), at(i + 1, j + 1), fx), fy); };
  }
  const SH = new Map(), rgb = h => { const n = parseInt(h.slice(1), 16); return h.length < 5 ? [(n >> 8) * 17, (n >> 4 & 15) * 17, (n & 15) * 17] : [n >> 16, n >> 8 & 255, n & 255]; };
  function shade(hex, k) {   // lighter towards the sun (k > 0) or darker towards violet (k < 0). Takes #rgb or #rrggbb
    let m = SH.get(hex); if (!m) SH.set(hex, m = new Map()); let v = m.get(k); if (v) return v;
    const c = rgb(hex), to = k > 0 ? [255, 244, 220] : [44, 20, 74], t = Math.abs(k);
    v = '#' + c.map((x, i) => Math.round(mixN(x, to[i], t)).toString(16).padStart(2, '0')).join(''); m.set(k, v); return v;
  }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return '#' + a.map((x, i) => Math.round(mixN(x, b[i], t)).toString(16).padStart(2, '0')).join(''); }
  // ---------- shapes
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function grad(g, x0, y0, x1, y1, ...st) { const gr = g.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => gr.addColorStop(i / (st.length - 1), c)); return gr; }
  function glow(g, x, y, r, col, a = 1) { const c = rgb(col).join(','), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(.4, `rgba(${c},${a * .35})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // bake: texture over a rectangle. f(x, y) in the caller's units gives -.5...5: positive paints light, negative dark
  function grain(g, x, y, w, h, step, f, light = '#fff0cd', dark = '#3a1c4a', amp = .5) {
    const c = document.createElement('canvas'), cw = c.width = Math.max(1, Math.ceil(w / step)), ch = c.height = Math.max(1, Math.ceil(h / step)), q = c.getContext('2d'), im = q.createImageData(cw, ch), d = im.data, L = rgb(light), D = rgb(dark);
    for (let j = 0, o = 0; j < ch; j++) for (let i = 0; i < cw; i++, o += 4) { const v = f(x + (i + .5) * step, y + (j + .5) * step), k = v > 0 ? L : D; d[o] = k[0]; d[o + 1] = k[1]; d[o + 2] = k[2]; d[o + 3] = Math.min(255, Math.abs(v) * 2 * amp * 255); }
    q.putImageData(im, 0, 0); g.drawImage(c, x, y, cw * step, ch * step); c.width = 0;
  }
  function vignette(g, W, H, a = .34, cy = .55) { const gr = g.createRadialGradient(W / 2, H * cy, Math.min(W, H) * .36, W / 2, H * cy, Math.max(W, H) * .8); gr.addColorStop(0, 'rgba(32,14,52,0)'); gr.addColorStop(1, `rgba(32,14,52,${a})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // ---------- scenery (bake)
  function clouds(g, W, y0, y1, n, s, seed) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const cx = (i + .2 + r() * .6) * W / n, cy = mixN(y0, y1, r()), z = s * (.6 + r() * .6), np = 5 + (r() * 4 | 0);
      g.fillStyle = 'rgba(176,170,214,.8)'; for (let j = 0; j < np; j++) { g.beginPath(); g.ellipse(cx + (j - np / 2) * z * .75, cy + z * .25, z * .9, z * .42, 0, 0, T); g.fill(); }
      for (let j = 0; j < np; j++) { const e = Math.sin(j / (np - 1) * Math.PI), px = cx + (j - np / 2) * z * .75 + z * .1, py = cy - e * z * .55, pr = z * (.55 + .35 * e), gr = g.createRadialGradient(px + pr * .35, py - pr * .4, pr * .1, px, py, pr); gr.addColorStop(0, '#fffdf6'); gr.addColorStop(1, '#e6def1'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr, 0, T); g.fill(); }
    }
  }
  function ridge(g, x0, x1, y, amp, col, seed, rough = 60) { const n = noise(seed); g.fillStyle = col; g.beginPath(); g.moveTo(x0, y + 1); for (let x = x0; x <= x1 + 5; x += 5) g.lineTo(x, y - amp * (.25 + .75 * n(x / rough, seed)) - amp * .12 * n(x / 9, 3)); g.lineTo(x1 + 5, y + 1); g.fill(); }
  // a round tree seen from the side: a trunk and lit clumps of leaves
  function tree(g, x, y, s, col, r) {
    g.fillStyle = '#5a3d2b'; g.beginPath(); g.moveTo(x - s * .07, y); g.lineTo(x - s * .04, y - s * .5); g.lineTo(x + s * .04, y - s * .5); g.lineTo(x + s * .08, y); g.fill();
    const c = []; for (let i = 0; i < 11; i++) { const a = r() * T, d = Math.sqrt(r()) * s * .3; c.push([x + Math.cos(a) * d * 1.15, y - s * .72 + Math.sin(a) * d, s * (.13 + r() * .1)]); }
    for (const [k, o] of [[-.45, 0], [0, .12], [.28, .34]]) for (const [cx, cy, cr] of c) { g.fillStyle = shade(col, k); g.beginPath(); g.arc(cx + cr * o, cy - cr * o, cr * (1 - o * 1.1), 0, T); g.fill(); }
  }
  // the same tree from above, with its shadow thrown down and left
  function treeTop(g, x, y, s, col, r) {
    g.fillStyle = 'rgba(28,10,48,.34)'; g.beginPath(); g.ellipse(x - s * .42, y + s * .42, s * .98, s * .9, .7, 0, T); g.fill();
    const n = 9, a0 = r() * T, c = [[x, y, s * .6]]; for (let i = 0; i < n; i++) { const a = a0 + i * T / n, d = s * (.5 + r() * .14); c.push([x + Math.cos(a) * d, y + Math.sin(a) * d, s * (.32 + r() * .1)]); }
    for (let i = 0; i < 5; i++) { const a = r() * T, d = s * r() * .4; c.push([x + Math.cos(a) * d, y + Math.sin(a) * d, s * (.22 + r() * .14)]); }
    for (const [k, o] of [[-.5, 0], [-.1, .14], [.14, .36], [.34, .6]]) for (const [cx, cy, cr] of c) { const e = (cx - x - (cy - y)) / s; if (k > .1 && e < -.35) continue; g.fillStyle = shade(col, k); g.beginPath(); g.arc(cx + cr * o * .7, cy - cr * o * .7, cr * (1 - o * .95), 0, T); g.fill(); }
  }
  // a spectator, s px per metre: seat height at (x, y)
  const SHIRT = ['#ff6a3d', '#1fb5e8', '#ffd23f', '#f7f3ea', '#6d7bff', '#3ccf8e', '#ff8fb1', '#c7d0e0', '#e0453a', '#2d3b6b'], SKIN = ['#e9b48a', '#a8673f', '#f0c9a0', '#7a4a2c', '#c98b5e'], HAIR = ['#2a1a12', '#5a3820', '#141010', '#c08a3e', '#8a8078'];
  function fan(g, x, y, s, r, dim = 0) {
    const p = a => { const c = a[r() * a.length | 0]; return dim ? shade(c, -dim) : c; }, sh = p(SHIRT), sk = p(SKIN), hr = p(HAIR), up = r() < .13;
    if (s < 7) { g.fillStyle = sh; g.fillRect(x - s * .2, y - s * .62, s * .4, s * .62); g.fillStyle = sk; g.fillRect(x - s * .13, y - s * .92, s * .26, s * .3); g.fillStyle = hr; g.fillRect(x - s * .14, y - s, s * .28, s * .14); return; }
    // shoulders and a shaded back, sleeves, neck, a lit face and one of a few heads of hair, a cap or a team scarf; some wave, a flag or a foam hand
    const e = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, T); g.fill(); }, dk = shade(sh, -.3), k = r(), ty = r(), arm = (d, ex, ey) => { g.lineCap = 'round'; g.lineWidth = s * .115; g.strokeStyle = sh; g.beginPath(); g.moveTo(x + d * s * .19, y - s * .5); g.lineTo(x + d * s * .19 + ex * .45, y - s * .5 + ey * .45); g.stroke(); g.lineWidth = s * .085; g.strokeStyle = sk; g.beginPath(); g.moveTo(x + d * s * .19 + ex * .45, y - s * .5 + ey * .45); g.lineTo(x + d * s * .19 + ex, y - s * .5 + ey); g.stroke(); };
    if (up) { const l = r() * .1, u = (d, t) => arm(d, d * s * (.08 + t), -s * (.5 - t)); u(-1, l); if (k > .4) u(1, .1 - l);
      const hx = x - s * (.27 + l), hy = y - s * (1 - l); if (ty < .3) { g.strokeStyle = '#efe6d8'; g.lineWidth = s * .035; g.beginPath(); g.moveTo(hx, hy + s * .1); g.lineTo(hx, hy - s * .42); g.stroke(); g.fillStyle = sh; g.beginPath(); g.moveTo(hx, hy - s * .42); g.quadraticCurveTo(hx - s * .16, hy - s * .52, hx - s * .36, hy - s * .36); g.lineTo(hx - s * .34, hy - s * .16); g.quadraticCurveTo(hx - s * .16, hy - s * .3, hx, hy - s * .2); g.fill(); }
      else if (ty < .5) { const c = p(SHIRT); g.fillStyle = c; rr(g, hx - s * .09, hy - s * .16, s * .18, s * .22, s * .05); g.fill(); rr(g, hx - s * .03, hy - s * .34, s * .075, s * .24, s * .035); g.fill(); } }
    g.fillStyle = dk; rr(g, x - s * .23, y - s * .6, s * .46, s * .64, s * .15); g.fill(); g.fillStyle = sh; rr(g, x - s * .13, y - s * .6, s * .36, s * .62, s * .14); g.fill(); g.fillStyle = shade(sh, .28); rr(g, x + s * .04, y - s * .585, s * .15, s * .07, s * .035); g.fill();
    if (!up) { g.fillStyle = shade(sh, -.12); rr(g, x - s * .24, y - s * .48, s * .1, s * .42, s * .05); g.fill(); rr(g, x + s * .15, y - s * .48, s * .09, s * .42, s * .045); g.fill(); e(x - s * .05, y - s * .07, s * .06, s * .05, sk); e(x + s * .07, y - s * .07, s * .06, s * .05, sk); }
    g.fillStyle = shade(sk, -.25); g.fillRect(x - s * .055, y - s * .68, s * .11, s * .1); if (k > .78) { g.fillStyle = p(SHIRT); rr(g, x - s * .13, y - s * .655, s * .26, s * .085, s * .04); g.fill(); g.fillRect(x + s * .03, y - s * .62, s * .07, s * .24); }
    if (ty > .72) e(x, y - s * .73, s * .175, s * .19, hr); e(x, y - s * .78, s * .135, s * .15, shade(sk, -.2)); e(x + s * .018, y - s * .785, s * .118, s * .138, sk);
    if (k < .2) { const c = p(SHIRT); g.fillStyle = c; g.beginPath(); g.arc(x, y - s * .82, s * .15, Math.PI, T); g.fill(); rr(g, x - s * .02, y - s * .85, s * .23, s * .05, s * .02); g.fill(); }
    else { g.fillStyle = hr; g.beginPath(); g.arc(x - s * .01, y - s * .82, s * .152, Math.PI * .92, T * 1.01); g.quadraticCurveTo(x + s * .02, y - s * .9, x - s * .13, y - s * .78); g.fill(); if (k < .3) e(x, y - s * .99, s * .07, s * .06, hr); }
    if (s > 26) { g.fillStyle = '#1c1020'; for (const d of [-.035, .065]) { g.beginPath(); g.arc(x + s * d, y - s * .775, s * .016, 0, T); g.fill(); } if (up) { g.beginPath(); g.arc(x + s * .015, y - s * .725, s * .035, 0, Math.PI); g.fill(); } }
  }
  // a tapered frond of leaflets from (x0, y0) through (mx, my) to (ex, ey)
  function leaf(g, x0, y0, mx, my, ex, ey, w, col, dark) {
    for (let i = 1; i < 16; i++) {
      const t = i / 16, u = 1 - t, px = u * u * x0 + 2 * u * t * mx + t * t * ex, py = u * u * y0 + 2 * u * t * my + t * t * ey, tx = u * (mx - x0) + t * (ex - mx), ty = u * (my - y0) + t * (ey - my), n = Math.hypot(tx, ty) || 1, dx = tx / n, dy = ty / n, l = w * (1.2 + 3.4 * Math.sin(t * 2.89)), b = w * .32 * (1 - t * .5);
      for (const s of [1, -1]) { g.fillStyle = (i + (s > 0 ? 0 : 1)) % 2 ? col : dark; g.beginPath(); g.moveTo(px - dx * b, py - dy * b); g.quadraticCurveTo(px + (dx * .3 - dy * s) * l * .6, py + (dy * .3 + dx * s) * l * .45 + l * .05, px + (dx * .55 - dy * s) * l, py + (dy * .55 + dx * s) * l * .75 + l * .45); g.quadraticCurveTo(px + (dx * .6 - dy * s) * l * .45, py + (dy * .6 + dx * s) * l * .35 + l * .25, px + dx * b, py + dy * b); g.fill(); }
    }
    g.strokeStyle = dark; g.lineWidth = Math.max(1.5, w * .22); g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
  }
  // dark leaves hanging into a corner of the frame. d: 1 from the left, -1 from the right
  function fronds(g, x, y, k, d, col = '#1c4a30', dark = '#0f2c1d') { for (let i = 0; i < 4; i++) { const a = (d > 0 ? .15 : Math.PI - .15) + d * i * .34, l = k * (4.2 + i * .5); leaf(g, x, y, x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .25, x + Math.cos(a) * l, y + Math.sin(a) * l * .5 + l * .3, k * .36, col, dark); } }
  // bake: a lit sphere of radius r CSS px. paint(g, R) draws its pattern around (0, 0), clipped
  function ball(r, dpr, col, paint, out = 1.4) {
    const c = document.createElement('canvas'), d = c.width = c.height = Math.ceil((r + 2) * 2 * dpr), g = c.getContext('2d'), R = r * dpr;
    g.translate(d / 2, d / 2); g.save(); g.beginPath(); g.arc(0, 0, R, 0, T); g.clip(); g.fillStyle = col; g.fillRect(-R, -R, R * 2, R * 2); if (paint) paint(g, R);
    const s = g.createRadialGradient(R * .38, -R * .42, R * .08, 0, 0, R * 1.08); s.addColorStop(0, 'rgba(255,252,240,.85)'); s.addColorStop(.22, 'rgba(255,250,235,.22)'); s.addColorStop(.55, 'rgba(60,24,90,.05)'); s.addColorStop(1, 'rgba(44,16,74,.62)'); g.fillStyle = s; g.fillRect(-R, -R, R * 2, R * 2); g.restore();
    if (out) { g.strokeStyle = OUT; g.lineWidth = out * dpr; g.beginPath(); g.arc(0, 0, R, 0, T); g.stroke(); }
    return c;
  }
  // ---------- effects: a fixed pool of dust, sparks and rings, in the game's own coordinates
  const O = [0, 0, 0, 1];
  function puffs(n) {
    const p = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, u: 0, v: 0, w: 0, t: 1, l: 1, r: 1, c: '', ring: 0 })); let i = 0;
    const next = () => p[i = (i + 1) % n];
    return {
      p, grav: 9,
      burst(x, y, z, m, sp, cols, r = 2, life = .5) { while (m--) { const q = next(), a = Math.random() * T, s = sp * (.3 + Math.random() * .7); q.x = x; q.y = y; q.z = z; q.u = Math.cos(a) * s; q.v = Math.sin(a) * s; q.w = sp * (.2 + Math.random() * .8); q.t = 0; q.l = life * (.6 + Math.random() * .8); q.r = r * (.6 + Math.random()); q.c = cols[Math.random() * cols.length | 0]; q.ring = 0; } },
      ring(x, y, z, r, col, life = .3) { const q = next(); q.x = x; q.y = y; q.z = z; q.u = q.v = q.w = 0; q.t = 0; q.l = life; q.ring = r; q.c = col; },
      step(dt) { for (const q of p) if (q.t < q.l) { q.t += dt; if (!q.ring) { q.w -= this.grav * dt; q.x += q.u * dt; q.y += q.v * dt; q.z = Math.max(0, q.z + q.w * dt); } } },
      live() { for (const q of p) if (q.t < q.l) return true; return false; },
      clear() { for (const q of p) q.t = q.l = 1; },
      draw(g, pt, flat = .4) { for (const q of p) if (q.t < q.l) { const k = q.t / q.l; pt(q.x, q.y, q.z, O); g.globalAlpha = 1 - k; if (q.ring) { const r = O[3] * q.ring * (.25 + k * .75); g.strokeStyle = q.c; g.lineWidth = 1 + 3 * (1 - k); g.beginPath(); g.ellipse(O[0], O[1], r, r * flat, 0, 0, T); g.stroke(); } else { g.fillStyle = q.c; g.beginPath(); g.arc(O[0], O[1], q.r, 0, T); g.fill(); } } g.globalAlpha = 1; },
    };
  }
  // ---------- broadcast graphics
  function txt(g, s, x, y, size, col, al = 'left', it = true, w = 800) { g.font = `${it ? 'italic ' : ''}${w} ${size}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * .16; g.strokeStyle = 'rgba(12,6,28,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  // a dark plate with a soft drop shadow, a lit top edge and an optional colour chip on the left
  function plate(g, x, y, w, h, chip, r = 8, col = '#16183a') {
    g.fillStyle = 'rgba(10,6,30,.32)'; rr(g, x - 1, y + 3, w + 2, h, r); g.fill(); g.fillStyle = col; rr(g, x, y, w, h, r); g.fill();
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + r, y, w - r * 2, 1.5); if (chip) { g.fillStyle = chip; rr(g, x, y, Math.max(4, h * .13), h, Math.min(r, 3)); g.fill(); }
  }
  function banner(g, W, H, text, sub, age, col = '#ffd23f', alpha = 1, at = .32, max = 92) {
    const sc = 1 + Math.max(0, .2 - age) * 1.8, a = cl(age * 7, 0, 1) * alpha; let fs = Math.min(max, H * .16); g.save(); g.font = `italic 900 100px ${FONT}`; fs = Math.min(fs, W * .84 / (g.measureText(text).width / 100 || 1));
    g.globalAlpha = a; g.translate(W / 2, H * at); g.scale(sc, sc); g.rotate(-.035); g.font = `italic 900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.fillStyle = 'rgba(20,10,40,.5)'; g.fillText(text, fs * .07, fs * .1); g.lineWidth = fs * .16; g.strokeStyle = '#1a0e24'; g.strokeText(text, 0, 0); g.fillStyle = shade(col, .55); g.fillText(text, 0, -fs * .025); g.fillStyle = col; g.fillText(text, 0, fs * .012);
    if (sub) { let s = Math.max(14, fs * .29); g.font = `700 ${s}px ${FONT}`; const w = g.measureText(sub).width; if (w > W * .86) s *= W * .86 / w; txt(g, sub, 0, fs * .74, s, '#fff', 'center', false, 700); }
    g.restore();
  }
  function prompt(g, W, text, y, size) {
    let fs = size || (W < 600 ? 13 : 15); g.font = `700 ${fs}px ${FONT}`; const m = g.measureText(text).width; if (m > W - 52) { fs = Math.max(9, fs * (W - 52) / m); g.font = `700 ${fs}px ${FONT}`; }
    const w = g.measureText(text).width + fs * 2.2, h = fs * 2.2; g.fillStyle = 'rgba(16,10,34,.84)'; rr(g, W / 2 - w / 2, y - h / 2, w, h, h / 2); g.fill(); g.fillStyle = '#f4f1ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, y + 1);
  }
  return { OUT, FONT, SKIN, HAIR, SHIRT, rng, noise, shade, mix, rgb, rr, grad, glow, grain, vignette, clouds, ridge, tree, treeTop, fan, leaf, fronds, ball, puffs, txt, plate, banner, prompt };
})();
