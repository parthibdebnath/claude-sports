// shared/stage.js: the 3D stage. A small WebGL2 renderer with no dependencies: physically based materials, a sun with soft shadows, contact shade from
// above, a sky or a room full of lamps to reflect, mirrored floors, bloom and a film-like finish. The game's 2D canvas lies on top of it for the HUD.
// World: metres, x right, y away from the camera (up the screen), z up. The same as shared/figure.js, so its people stand on this stage as they are.
//   Stage.open(cv)                     once, with the game's canvas. false: no WebGL2 (Stage.sorry() tells the player)
//   Stage.scene({...})                 light and air of the place, see SCENE below
//   Geo.box, ball, lathe, tube, sweep, poly, grid, join…  shapes. Stage.mesh(geo) uploads one
//   Stage.mat({...})                   a material, see MAT below. Stage.tex(w, h, paint, height) paints one in code
//   Stage.still(mesh, mat, list)       things that never move. list: [[x, y, z, scale, turn, colour], …] or X matrices from X.copy()
//   Stage.put(mesh, mat, x, y, z, s, rz, col, glow) and X.at(…)…, Stage.putX(mesh, mat, col, glow)   things for this frame only
//   Stage.limb, loft, ring, spark, ribbon    more things for this frame
//   Stage.look(…), Stage.fit(…), Stage.on(x, y, z) → SP (screen), Stage.ground(px, py, z) → GP (world)
//   Stage.draw(dt)                     paints everything put since the last call
//   Stage.peep = [x, y, z, r]          looks through whatever stands between the camera and this place, in a hole r metres wide (0: off)
// Quality steps itself down when frames stay slow (Q), and starts low on a software renderer. ?q=0..4 or ?light=on (best) decide by hand
const lin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4), RGBS = {};
const rgb = c => { if (typeof c !== 'string') return c; let v = RGBS[c]; if (!v) { let h = c.slice(1); if (h.length === 3) h = h.replace(/./g, '$&$&'); v = RGBS[c] = [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255)); } return v; };

// ---------- shapes: {p, n, u, c, i} plain arrays
const Geo = (() => {
  const T = Math.PI * 2, make = () => ({ p: [], n: [], u: [], c: [], i: [] });
  const vert = (g, x, y, z, a, b, c, u, v, s = 1) => { g.p.push(x, y, z); g.n.push(a, b, c); g.u.push(u, v); g.c.push(s, s, s); return g.p.length / 3 - 1; };
  const quads = (g, o, w, h, flip) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = o + j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; flip ? g.i.push(a, c, b, b, c, d) : g.i.push(a, b, c, b, d, c); } };
  const G = {
    T, make, vert, quads,
    // a box w by d by h with its middle at the origin and edges rounded by r
    box(w, d, h, r = 0, s = 3) {
      const g = make(); if (!r) s = 0; const n = 2 * s + 1, H = [w / 2 - r, d / 2 - r, h / 2 - r];
      for (let f = 0; f < 6; f++) {
        const ax = f >> 1, sg = f & 1 ? 1 : -1, a = (ax + 1) % 3, b = (ax + 2) % 3, o = g.p.length / 3;
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
          const e = k => { const lo = k <= s; return [lo ? -1 : 1, s ? Math.tan((lo ? k / s - 1 : (k - s - 1) / s) * Math.PI / 4) : 0]; }, [si, ti] = e(i), [sj, tj] = e(j), v = [0, 0, 0]; v[ax] = sg; v[a] = ti; v[b] = tj;
          const l = Math.hypot(...v), m = v.map(q => q / l), q = [0, 0, 0]; q[ax] = sg * H[ax] + m[ax] * r; q[a] = si * H[a] + m[a] * r; q[b] = sj * H[b] + m[b] * r; const S = [w, d, h]; vert(g, ...q, ...m, q[a] / S[a] + .5, q[b] / S[b] + .5);
        }
        quads(g, o, n, n, sg < 0);
      } return g;
    },
    ball(s = 24, f) { const g = make(), h = s >> 1; for (let j = 0; j <= h; j++) for (let i = 0; i <= s; i++) { const a = i / s * T, b = j / h * Math.PI, x = Math.cos(a) * Math.sin(b), y = Math.sin(a) * Math.sin(b), z = -Math.cos(b), r = f ? f(x, y, z) : 1; vert(g, x * r, y * r, z * r, x, y, z, i / s, j / h); } quads(g, 0, s, h); return f ? G.smooth(g, s) : g; },
    // recompute smooth normals (after bending a shape). seam: columns of a wrapped grid, whose first and last points are the same place
    smooth(g, seam) {
      const n = new Float64Array(g.p.length), P = g.p; for (let t = 0; t < g.i.length; t += 3) { const [a, b, c] = [g.i[t] * 3, g.i[t + 1] * 3, g.i[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } }
      if (seam) for (let j = 0; j * (seam + 1) * 3 < n.length; j++) { const a = j * (seam + 1) * 3, b = a + seam * 3; for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = n[a + k] + n[b + k]; }
      for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]); if (l > 1e-12) { g.n[k] = n[k] / l; g.n[k + 1] = n[k + 1] / l; g.n[k + 2] = n[k + 2] / l; } } return g;
    },
    // turned on a lathe: prof [[r, z], …] from the bottom up the outside. Corners sharper than 35 degrees stay sharp
    lathe(prof, s = 32, a0 = 0, a1 = T) {
      const g = make(), nm = []; for (let i = 0; i < prof.length - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dz = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dz) || 1; nm.push([dz / l, -dr / l]); }
      for (let k = 0; k < nm.length; k++) { const o = g.p.length / 3; for (let e = 0; e < 2; e++) { const q = nm[e ? k + 1 : k - 1], m = nm[k]; let a = m; if (q && q[0] * m[0] + q[1] * m[1] > .82) { const l = Math.hypot(q[0] + m[0], q[1] + m[1]); a = [(q[0] + m[0]) / l, (q[1] + m[1]) / l]; } const [r, z] = prof[k + e]; for (let i = 0; i <= s; i++) { const t = a0 + (a1 - a0) * i / s; vert(g, r * Math.cos(t), r * Math.sin(t), z, a[0] * Math.cos(t), a[0] * Math.sin(t), a[1], i / s, (k + e) / nm.length); } } quads(g, o, s, 1); }
      return g;
    },
    disc: (r = 1, s = 32) => { const g = make(); vert(g, 0, 0, 0, 0, 0, 1, .5, .5); for (let i = 0; i <= s; i++) { const a = i / s * T; vert(g, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1, .5 + Math.cos(a) / 2, .5 + Math.sin(a) / 2); if (i) g.i.push(0, i, i + 1); } return g; },
    // a flat sheet, its uv 0 to 1 from the near left corner. f(x, y) gives its height
    grid(w, d, nx = 1, ny = 1, f) { const g = make(); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - .5) * w, y = (j / ny - .5) * d; vert(g, x, y, f ? f(x, y) : 0, 0, 0, 1, i / nx, j / ny); } quads(g, 0, nx, ny); return f ? G.smooth(g) : g; },
    // a pipe along pts [[x, y, z], …]. r: a number or r(0..1)
    tube(pts, r, s = 10, closed) {
      const g = make(), n = pts.length, m = closed ? n + 1 : n; let N = null; for (let k = 0; k < m; k++) {
        const P = pts[k % n], A = pts[closed ? (k + n - 1) % n : Math.max(0, k - 1)], B = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)], t = [0, 1, 2].map(i => B[i] - A[i]), l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l;
        if (!N) N = Math.abs(t[2]) < .9 ? [0, 0, 1] : [1, 0, 0]; const d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2]; N = N.map((v, i) => v - t[i] * d); const q = Math.hypot(...N) || 1; N = N.map(v => v / q); const M = [t[1] * N[2] - t[2] * N[1], t[2] * N[0] - t[0] * N[2], t[0] * N[1] - t[1] * N[0]], R = typeof r === 'function' ? r(k / (m - 1)) : r;
        for (let i = 0; i <= s; i++) { const a = i / s * T, c = Math.cos(a), e = Math.sin(a), v = [0, 1, 2].map(j => N[j] * c + M[j] * e); vert(g, P[0] + v[0] * R, P[1] + v[1] * R, P[2] + v[2] * R, ...v, i / s, k / (m - 1)); }
      } quads(g, 0, s, m - 1); return g;
    },
    // a moulding along a flat outline: path [[x, y], …], profile [[out, z], …] going round the section with the outside on its right. For rails, frames, kerbs, boards.
    // uv: v round the section, u along in metres
    sweep(path, prof, closed = true) {
      const g = make(), n = path.length, m = closed ? n + 1 : n, off = path.map((P, k) => { const A = path[closed ? (k + n - 1) % n : Math.max(0, k - 1)], B = path[closed ? (k + 1) % n : Math.min(n - 1, k + 1)], e = (p, q) => { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y); return l > 1e-9 ? [y / l, -x / l] : null; }, a = e(A, P) || e(P, B), b = e(P, B) || a, x = a[0] + b[0], y = a[1] + b[1], l2 = x * x + y * y; const k2 = l2 > .3 ? 2 / l2 : 1; return [x * k2, y * k2]; }), len = [0];
      for (let k = 1; k <= n; k++) len.push(len[k - 1] + Math.hypot(path[k % n][0] - path[k - 1][0], path[k % n][1] - path[k - 1][1]));
      const nm = []; for (let i = 0; i < prof.length - 1; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = Math.hypot(a, b) || 1; nm.push([b / l, -a / l]); }
      for (let q = 0; q < nm.length; q++) { const o = g.p.length / 3; for (let e = 0; e < 2; e++) { let a = nm[q]; const z = nm[e ? q + 1 : q - 1]; if (z && z[0] * a[0] + z[1] * a[1] > .8) { const l = Math.hypot(z[0] + a[0], z[1] + a[1]); a = [(z[0] + a[0]) / l, (z[1] + a[1]) / l]; } for (let k = 0; k < m; k++) { const P = path[k % n], O = off[k % n], ol = Math.hypot(...O) || 1; vert(g, P[0] + O[0] * prof[q + e][0], P[1] + O[1] * prof[q + e][0], prof[q + e][1], O[0] / ol * a[0], O[1] / ol * a[0], a[1], len[k], (q + e) / nm.length); } } quads(g, o, m - 1, 1); }
      return g;
    },
    // a filled flat outline (counter-clockwise) at height z. s: metres per unit of uv
    poly(pts, z = 0, s = 1) {
      const g = make(), n = pts.length, V = pts.map((_, i) => i), X = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]); for (const [x, y] of pts) vert(g, x, y, z, 0, 0, 1, x / s, y / s); let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - a[1] * b[0]; } if (area < 0) V.reverse(); let guard = 0;
      while (V.length > 2 && guard++ < 9999) { let cut = false; for (let i = 0; i < V.length; i++) { const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (X(a, b, c) <= 1e-12) continue; let ok = true; for (const v of V) if (v !== a && v !== b && v !== c && X(a, b, v) >= 0 && X(b, c, v) >= 0 && X(c, a, v) >= 0) { ok = false; break; } if (!ok) continue; g.i.push(a, b, c); V.splice(i, 1); cut = true; break; } if (!cut) V.splice(0, 1); } return g;
    },
    // a flat outline given thickness h, with a small bevel b
    slab(pts, h, b = 0, z = 0) { const g = G.sweep(pts, b ? [[-b, z], [0, z + b], [0, z + h - b], [-b, z + h]] : [[0, z], [0, z + h]]), q = pts.length, IN = b ? G.inset(pts, b) : pts; return G.join([g, G.poly(IN, z + h)]); },
    inset(pts, b) { const n = pts.length; return pts.map((P, k) => { const A = pts[(k + n - 1) % n], B = pts[(k + 1) % n], x = B[0] - A[0], y = B[1] - A[1], l = Math.hypot(x, y) || 1; return [P[0] - y / l * b, P[1] + x / l * b]; }); },
    // outlines, counter-clockwise
    rrect(w, d, r, s = 8) { const o = []; for (let q = 0; q < 4; q++) { const cx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r), cy = (q < 2 ? 1 : -1) * (d / 2 - r); for (let i = 0; i <= s; i++) { const a = (q + i / s) * Math.PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } } return o; },
    circle(r, s = 48, x = 0, y = 0) { return Array.from({ length: s }, (_, i) => [x + Math.cos(i / s * T) * r, y + Math.sin(i / s * T) * r]); },
    // moves, turns, scales and colours a shape, giving a new one. m: X matrix (12 numbers)
    move(g, m, col) { const o = make(); const S = [0, 1, 2].map(i => m[i] * m[i] + m[4 + i] * m[4 + i] + m[8 + i] * m[8 + i]); for (let k = 0; k < g.p.length; k += 3) { const x = g.p[k], y = g.p[k + 1], z = g.p[k + 2], a = g.n[k] / S[0], b = g.n[k + 1] / S[1], c = g.n[k + 2] / S[2]; for (let r = 0; r < 12; r += 4) o.p.push(m[r] * x + m[r + 1] * y + m[r + 2] * z + m[r + 3]); const v = [0, 4, 8].map(r => m[r] * a + m[r + 1] * b + m[r + 2] * c), l = Math.hypot(...v) || 1; o.n.push(v[0] / l, v[1] / l, v[2] / l); } o.u = g.u.slice(); o.i = g.i.slice(); if (col) { const q = rgb(col); for (let k = 0; k < g.c.length; k += 3) o.c.push(g.c[k] * q[0], g.c[k + 1] * q[1], g.c[k + 2] * q[2]); } else o.c = g.c.slice(); return o; },
    // several shapes as one: each an own shape, or [shape, X matrix, colour]
    join(list) { const o = make(); for (const e of list) { const g = Array.isArray(e) ? G.move(e[0], e[1] || X.at(0, 0, 0).copy(), e[2]) : e, b = o.p.length / 3; for (const k of ['p', 'n', 'u', 'c']) { const A = o[k], B = g[k]; for (let i = 0; i < B.length; i++) A.push(B[i]); } for (let i = 0; i < g.i.length; i++) o.i.push(g.i[i] + b); } return o; },
    // shade f(x, y, z, nx, ny, nz) → 0..1 painted into the points: corners and undersides that light hardly reaches
    shade(g, f) { for (let k = 0; k < g.p.length; k += 3) { const s = f(g.p[k], g.p[k + 1], g.p[k + 2], g.n[k], g.n[k + 1], g.n[k + 2]); g.c[k] *= s; g.c[k + 1] *= s; g.c[k + 2] *= s; } return g; },
  };
  return G;
})();
// ---------- one matrix to build a place in: X.at(x, y, z).rz(a).rx(b).ry(c).sc(…). Each turn is about the thing's own axes. 12 numbers, three rows of four
const X = {
  m: new Float32Array(12),
  at(x, y, z) { const m = this.m; m.fill(0); m[0] = m[5] = m[10] = 1; m[3] = x; m[7] = y; m[11] = z; return this; },
  mix(i, j, a) { const m = this.m, c = Math.cos(a), s = Math.sin(a); for (let r = 0; r < 12; r += 4) { const p = m[r + i], q = m[r + j]; m[r + i] = p * c + q * s; m[r + j] = q * c - p * s; } return this; },
  rz(a) { return this.mix(0, 1, a); }, rx(a) { return this.mix(1, 2, a); }, ry(a) { return this.mix(2, 0, a); },
  sc(x, y = x, z = x) { const m = this.m; for (let r = 0; r < 12; r += 4) { m[r] *= x; m[r + 1] *= y; m[r + 2] *= z; } return this; },
  go(x, y, z) { const m = this.m; for (let r = 0; r < 12; r += 4) m[r + 3] += m[r] * x + m[r + 1] * y + m[r + 2] * z; return this; },
  // a turn held as 9 numbers (a rolling ball), row by row
  rot(R) { const m = this.m; for (let r = 0; r < 3; r++) { const o = r * 4, a = m[o], b = m[o + 1], c = m[o + 2]; m[o] = a * R[0] + b * R[3] + c * R[6]; m[o + 1] = a * R[1] + b * R[4] + c * R[7]; m[o + 2] = a * R[2] + b * R[5] + c * R[8]; } return this; },
  copy() { return Float32Array.from(this.m); },
};
// turns the ball R (9 numbers) as it rolls dx, dy over the ground with radius r
function rollBall(R, dx, dy, r) { const d = Math.hypot(dx, dy); if (d < 1e-7) return; spinBall(R, -dy / d, dx / d, 0, d / r); }
function spinBall(R, x, y, z, a) { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, M = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c], o = SB; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = M[i * 3] * R[j] + M[i * 3 + 1] * R[3 + j] + M[i * 3 + 2] * R[6 + j]; for (let i = 0; i < 9; i++) R[i] = o[i]; }
const SB = new Float64Array(9), newSpin = () => Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);

const SP = { x: 0, y: 0, k: 1, ok: true }, GP = { x: 0, y: 0 };
const Stage = (() => {
  const F = Float32Array, IN = 20;   // numbers per thing: three rows, colour, uv place
  // ---------- the light and air of a place
  const SCENE = {
    box: [-10, -10, 0, 10, 10, 6],       // what casts shadows: x0, y0, z0, x1, y1, z1
    sun: [.45, -.5, .8], sunC: '#fff1dc', sunI: 3, soft: 1.6,   // where the light comes from, its colour, strength and how blurred its shadows are
    sky: '#8fc4ff', hor: '#e8f2ff', gnd: '#6a6a55', amb: 1,     // straight up, along the horizon, from below; strength
    boxes: [],                           // up to 4 lamps or windows to see in shiny things: [direction, width, height, colour, strength]
    lamps: [],                           // up to 6 lights with a place: [x, y, z, reach, colour, strength]
    fog: null,                           // [colour, starts at, all fog at]
    back: null,                          // the picture behind it all: null (the sky's colours) or a colour
    ao: .6, aoR: .35, aoH: 1.2,          // shade under and beside things: strength, reach, how high a thing still throws it
    bloom: .09, exp: 1, con: 1.05, sat: 1.08, vig: .24, tint: [1, 1, 1], stars: 0, tilt: 0,
  };
  // ---------- a material
  const MAT = { col: '#fff', rough: .55, metal: 0, clear: 0, sheen: 0, skin: 0, tex: null, bump: 0, rv: 0, tile: 1, tileY: 0, mirror: 0, glow: 0, flat: 0, blend: 0, add: 0, water: 0, run: 0, cast: 1, recv: 1, two: 0, kind: 0, pull: 0, sway: 0, depth: 1, spec: 1 };
  const VERT = `#version 300 es
precision highp float;layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec3 aC;
layout(location=4)in vec4 i0;layout(location=5)in vec4 i1;layout(location=6)in vec4 i2;layout(location=7)in vec4 iC;layout(location=8)in vec4 iU;
uniform mat4 VP;uniform int K;uniform float T,cheer,sway,pull;uniform vec3 camR,camU,eye;out vec3 vP,vN;out vec2 vU;out vec4 vC;
void main(){vec3 p,n;vC=vec4(aC*iC.rgb,iC.a);vU=iU.xy+aU*iU.zw;
if(K==1){vec3 z=i1.xyz-i0.xyz;float l=length(z);z=l>1e-4?z/l:vec3(0.,0.,1.);vec3 x=i2.xyz-z*dot(i2.xyz,z);l=length(x);x=l>1e-3?x/l:normalize(abs(z.z)<.9?cross(z,vec3(0.,0.,1.)):cross(z,vec3(1.,0.,0.)));vec3 y=cross(z,x);
n=x*aP.x+y*aP.y+z*aP.z;p=mix(i0.xyz,i1.xyz,aN.x)+(x*aP.x+y*aP.y*i2.w+z*aP.z)*mix(i0.w,i1.w,aN.x);n=normalize(x*aP.x*i2.w+y*aP.y+z*aP.z);}
else if(K==2){vec3 z=normalize(i1.xyz-i0.xyz),r=normalize(i2.xyz-z*dot(i2.xyz,z)),f=cross(z,r);float t=aP.z,a=i1.w*smoothstep(0.,1.,t),c=cos(a),s=sin(a);vec3 q=r*c+f*s;f=f*c-r*s;
p=mix(i0.xyz,i1.xyz,t)+(q*aP.x+f*aP.y*i2.w)*i0.w;n=normalize(q*aN.x+f*aN.y/i2.w+z*aN.z);}
else if(K==4){float c=cos(i1.x),s=sin(i1.x);vec2 q=vec2(aP.x*c-aP.y*s,aP.x*s+aP.y*c);p=i0.xyz+(camR*q.x+camU*q.y)*i0.w;n=vec3(0.,0.,1.);}
else if(K==5){p=i0.xyz+vec3(aP.xy*(i0.w+aP.z*i1.x),0.);n=vec3(0.,0.,1.);}
else{vec4 P=vec4(aP,1.);if(K==3){float h=fract(i0.w*12.9898+i1.w*78.233),k=fract(i1.w*3.7+i0.w*7.1);float j=max(0.,sin(T*(5.+k*3.)+h*40.))*cheer*step(k,.35+cheer);P.z+=j*.35+sin(T*1.3+h*30.)*.012;P.x+=sin(T*.9+k*50.)*.03*aP.z;}
p=vec3(dot(i0,P),dot(i1,P),dot(i2,P));if(sway>0.){float w=sway*aP.z*aP.z;p.xy+=vec2(sin(T*1.1+p.x*.35+p.y*.2)+.4*sin(T*2.7+p.y),cos(T*.9+p.y*.3))*w;}
vec3 s=vec3(i0.x*i0.x+i1.x*i1.x+i2.x*i2.x,i0.y*i0.y+i1.y*i1.y+i2.y*i2.y,i0.z*i0.z+i1.z*i1.z+i2.z*i2.z),q=aN/max(s,1e-9);n=normalize(vec3(dot(i0.xyz,q),dot(i1.xyz,q),dot(i2.xyz,q)));}
vP=p;vN=n;if(pull!=0.)p+=normalize(eye-p)*pull;gl_Position=VP*vec4(p,1.);}`;
  const NOISE = `float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}`;
  // what a shiny thing sees: the sky's gradient and the lamps, softer the rougher the thing is
  const ENV = `uniform vec3 sky,hor,gnd,sunD,sunC;uniform vec4 bxD[4],bxR[4],bxC[4];uniform float amb,stars;
vec3 env(vec3 d,float r){float w=.03+r*.95;vec3 c=mix(gnd,mix(hor,sky,smoothstep(0.,.55+r*.4,d.z)),smoothstep(-w,w*.6,d.z))*amb;
for(int i=0;i<4;i++){if(bxC[i].w<=0.)continue;float k=dot(d,bxD[i].xyz);if(k<=.05)continue;vec3 up=cross(bxD[i].xyz,bxR[i].xyz);vec2 q=vec2(dot(d,bxR[i].xyz),dot(d,up))/k,s=vec2(bxD[i].w,bxR[i].w);float e=.012+r*.9;vec2 b=smoothstep(s+e,s-e*min(vec2(1.),s/e),abs(q));float en=(s.x*s.y)/((s.x+r*.5)*(s.y+r*.5));c+=bxC[i].rgb*bxC[i].w*b.x*b.y*en;}
return c;}`;
  const FRAG = `#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 vP,vN;in vec2 vU;in vec4 vC;layout(location=0)out vec4 o;
uniform sampler2D tex,mir,top;uniform sampler2DShadow shd;uniform mat4 SM,TM;uniform vec3 eye,mcol,fogC;uniform vec2 px,topZ;uniform vec4 fog;uniform float T,rough,metal,clear,sheen,skin,bump,rv,mirror,glow,flatK,water,run,soft,ao,aoR,aoH,shOn,topOn,mirOn,recv,spc;uniform vec2 tile;uniform int hasTex,Lk;uniform vec4 lpP[6],lpC[6];uniform float clipZ;uniform vec4 peep;
${NOISE}
${ENV}
float shade(vec3 p,vec3 n,float nl){if(shOn<.5||recv<.5)return 1.;vec4 q=SM*vec4(p+n*(.012+.03*(1.-nl))*soft,1.);q.xyz=q.xyz*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;vec2 t=soft/vec2(textureSize(shd,0));float s=0.,a=h1(gl_FragCoord.xy)*6.28,c=cos(a),e=sin(a);mat2 R=mat2(c,e,-e,c);q.z-=.0006;
#ifdef LITE
return texture(shd,q.xyz);
#endif
s+=texture(shd,vec3(q.xy+R*vec2(.2,.1)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(-.7,.4)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(.6,-.8)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(.9,.7)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(-.3,-1.1)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(-1.3,-.4)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(-.2,1.4)*t,q.z));s+=texture(shd,vec3(q.xy+R*vec2(1.5,-.1)*t,q.z));return s*.125;}
float roof(vec3 p,vec3 n){if(topOn<.5||recv<.5)return 1.;vec4 q=TM*vec4(p,1.);vec2 u=q.xy*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 1.;vec2 r=aoR*vec2(TM[0][0],TM[1][1])*.5;float a=h1(gl_FragCoord.yx+3.)*6.28,s=0.;for(int i=0;i<10;i++){float f=float(i)+.5,g=sqrt(f/10.),b=a+f*2.4;float z=mix(topZ.x,topZ.y,texture(top,u+vec2(cos(b),sin(b))*g*r).r),d=z-p.z-.015;s+=step(0.,d)*(1.-smoothstep(0.,aoH,d))*(1.15-g*.6);}return 1.-ao*clamp(s*.125,0.,1.)*clamp(n.z*.7+.5,0.,1.);}
void main(){if(vP.z<clipZ)discard;if(peep.w>0.&&vP.z>.7){vec3 d=peep.xyz-eye;float L=length(d);d/=L;float q=dot(vP-eye,d);if(q<L-1.3&&length(vP-eye-d*q)<peep.w*(.35+.65*q/L)*(.84+.16*h1(gl_FragCoord.xy)))discard;}vec2 uv=vU*tile;if(run!=0.)uv.y-=fract(T*run);vec4 t=hasTex==1?texture(tex,uv):vec4(1.,1.,1.,.5);vec3 c=mcol*vC.rgb;if(hasTex==1)c*=t.rgb;float ta=1.;if(hasTex==2){vec4 q=texture(tex,uv);ta=q.a;if(ta<.01)discard;if(flatK<.5)c*=q.rgb;}
if(flatK>.5){float a=vC.a*(hasTex==2?texture(tex,uv).a:1.);if(hasTex==2)c*=texture(tex,uv).rgb;if(Lk==4)a*=pow(max(0.,1.-length(vU*2.-1.)),1.4);else if(Lk==6)a*=smoothstep(0.,.35,vU.x)*smoothstep(0.,.5,1.-abs(vU.y*2.-1.));if(a<.004)discard;vec3 f=c*(1.+glow);if(fog.w>0.)f=mix(f,fogC,smoothstep(fog.x,fog.y,distance(eye,vP))*(1.-glow*.2));o=vec4(f*a,Lk==4&&glow<0.?0.:a);return;}
vec3 V=normalize(eye-vP),N=normalize(vN);if(!gl_FrontFacing)N=-N;float R=rough;
if(hasTex==1&&bump!=0.){vec2 du=dFdx(uv),dv=dFdy(uv);float h=t.a,hx=texture(tex,uv+du).a-h,hy=texture(tex,uv+dv).a-h;vec3 sx=dFdx(vP),sy=dFdy(vP),r1=cross(sy,N),r2=cross(N,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(hx*r1+hy*r2)*bump;g=abs(dt)*N-g;float gl=length(g);if(gl>1e-14&&gl<1e6)N=g/gl;}
if(hasTex==1)R=clamp(R+(t.a-.5)*rv,.04,1.);
if(water>0.){vec2 q=vP.xy*water;vec2 g=vec2(0.);float a=1.;for(int i=0;i<4;i++){float f=float(i);vec2 d=vec2(cos(f*2.4+.3),sin(f*2.4+.3));float w=dot(q,d)*(1.3+f*.9)+T*(1.1+f*.45);g+=d*cos(w+ns(q*.7+f*3.+T*.2)*4.)*a;a*=.62;}N=normalize(N+vec3(g*.055,0.));float cr=ns(q*2.2+vec2(T*.35,-T*.2))+ns(q*4.7-vec2(T*.3,T*.4))*.5;c+=vec3(.1,.13,.12)*smoothstep(1.02,1.3,cr);}
float nv=clamp(dot(N,V),.02,1.),nl=max(dot(N,sunD),0.),al=max(R*R,.003);float em=max(0.,vC.a-1.)+glow;
vec3 f0=mix(vec3(.04*spc),c,metal),dif=c*(1.-metal);float sh=nl>0.?shade(vP,N,nl):0.,oc=roof(vP,N);
vec3 H=normalize(V+sunD);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),a2=al*al,dn=nh*nh*(a2-1.)+1.,D=min(a2/(3.14159*dn*dn),60.),k=(R+1.)*(R+1.)*.125,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);vec3 Fr=f0+(1.-f0)*pow(1.-vh,5.);
vec3 L=vec3(0.);float wr=skin>0.?max(0.,(dot(N,sunD)+skin)/(1.+skin)):nl;L+=dif*sunC*mix(wr,nl,.35)*(skin>0.?mix(vec3(1.,.55,.42)*.55+.45*sh,vec3(1.),sh)*mix(sh,1.,.12):vec3(sh))*.3183;L+=D*G*Fr*sunC*nl*sh;
for(int i=0;i<6;i++){if(lpC[i].w<=0.)continue;vec3 d=lpP[i].xyz-vP;float l2=dot(d,d),r2=lpP[i].w*lpP[i].w;vec3 l=d/sqrt(l2);float at=clamp(1.-l2/r2,0.,1.);at=at*at*lpC[i].w/(l2+.3);float n1=max(dot(N,l),0.);vec3 h=normalize(V+l);float q=max(dot(N,h),0.),e=q*q*(a2-1.)+1.;L+=lpC[i].rgb*at*n1*(dif*.3183+min(a2/(3.14159*e*e),40.)*f0*.25);}
vec3 am=mix(gnd,sky,.5+.5*N.z)*.62+hor*.38*(1.-abs(N.z)*.6);am*=amb;for(int i=0;i<4;i++)if(bxC[i].w>0.)am+=bxC[i].rgb*bxC[i].w*max(0.,dot(N,bxD[i].xyz)*.6+.4)*min(1.,bxD[i].w*bxR[i].w)*.35;L+=dif*am*oc;
vec3 rd=reflect(-V,N);vec4 r=R*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 ab=vec2(-1.04,1.04)*a4+r.zw;vec3 E=env(rd,R)*mix(1.,oc,.75);
if(mirOn>.5&&mirror>0.&&N.z>.5){vec2 q=gl_FragCoord.xy/px+N.xy*.06;float ld=R*5.;vec3 m=textureLod(mir,q,ld).rgb;if(ld>1.)m=(m+textureLod(mir,q+vec2(.004,.01)*ld,ld).rgb+textureLod(mir,q+vec2(-.004,.02)*ld,ld).rgb)/3.;E=mix(E,m,mirror);}
L+=E*(f0*ab.x+ab.y);if(clear>0.){float fc=(.04+.96*pow(1.-nv,5.))*clear;vec3 Ec=mirOn>.5&&mirror>0.&&N.z>.5?mix(env(rd,.03),textureLod(mir,gl_FragCoord.xy/px+N.xy*.03,.6).rgb,mirror):env(rd,.03);L=L*(1.-fc)+Ec*fc*mix(1.,oc,.6);float e=nh*nh*(.0009-1.)+1.;L+=sunC*nl*sh*min(.0009/(3.14159*e*e),40.)*fc*.8;}
if(sheen>0.)L+=c*pow(1.-nv,3.)*sheen*(am+sunC*.12*sh)*oc;L+=c*em;
if(fog.w>0.)L=mix(L,fogC,fog.w*smoothstep(fog.x,fog.y,distance(eye,vP)));if(!(dot(L,vec3(1.))<4e3))L=vec3(0.);o=vec4(min(L,vec3(40.)),Lk==7?vC.a*ta:1.);if(Lk==7)o.rgb*=o.a;}`;
  const DEPTH = `#version 300 es
precision mediump float;void main(){}`;
  const FS = `#version 300 es
precision highp float;out vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p*.5+.5;gl_Position=vec4(p,0.9999,1.);}`;
  const SKYF = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform mat4 IV;uniform vec4 back;uniform float T,cloud;uniform vec3 eye;
${NOISE}
${ENV}
void main(){vec4 a=IV*vec4(v*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-eye);if(back.w>0.){o=vec4(back.rgb*(1.-.35*length(v-.5)),1.);return;}vec3 c=mix(hor,sky,pow(clamp(d.z*1.5,0.,1.),.6))*amb;if(d.z<0.)c=mix(hor,gnd,smoothstep(0.,-.25,d.z))*amb;
if(stars>0.&&d.z>0.){vec2 q=d.xy/(d.z+.35)*60.;float h=h1(floor(q));c+=vec3(1.,.95,.9)*step(.985,h)*smoothstep(.35,0.,length(fract(q)-.5))*(.6+.4*sin(T*2.+h*400.))*stars*smoothstep(0.,.3,d.z)*2.;}
if(cloud>0.&&d.z>.01){vec2 q=d.xy/(d.z+.12)*1.1+vec2(T*.006,0.);float k=ns(q)*.5+ns(q*2.1+3.)*.27+ns(q*4.3+7.)*.14+ns(q*8.7)*.09;float m=smoothstep(1.02-cloud*.75,1.25-cloud*.75,k*1.25+.2);float l=smoothstep(.2,.9,ns(q*2.1+3.+sunD.xy*.35));c=mix(c,mix(hor*.82,vec3(1.)*max(1.,amb),.45+.55*l),m*smoothstep(.0,.22,d.z)*.92);}
float s=max(dot(d,sunD),0.);c+=sunC*(pow(s,900.)*4.+pow(s,24.)*.05);o=vec4(c,1.);}`;
  const DOWN = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D s;uniform vec2 d;uniform float cut;void main(){vec3 c=texture(s,v).rgb*.5;c+=(texture(s,v+d*vec2(1.,1.)).rgb+texture(s,v+d*vec2(-1.,1.)).rgb+texture(s,v+d*vec2(1.,-1.)).rgb+texture(s,v-d).rgb)*.125;o=vec4(min(c,vec3(cut)),1.);}`;
  const UP = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D s,b;uniform vec2 d;uniform float k;void main(){vec3 c=(texture(s,v+d*vec2(-1.,0.)).rgb+texture(s,v+d*vec2(1.,0.)).rgb+texture(s,v+d*vec2(0.,1.)).rgb+texture(s,v+d*vec2(0.,-1.)).rgb)*.17+(texture(s,v+d*.7).rgb+texture(s,v-d*.7).rgb+texture(s,v+d*vec2(.7,-.7)).rgb+texture(s,v+d*vec2(-.7,.7)).rgb)*.08;o=vec4(mix(texture(b,v).rgb,c,k),1.);}`;
  const FIN = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D s,b,b1;uniform float bloom,ex,con,sat,vig,blur,T,flash,tilt;uniform vec3 tint,flashC;uniform vec2 px;uniform vec4 wv[2];
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){vec2 u=v;for(int i=0;i<2;i++)if(wv[i].w>0.){vec2 q=(v-wv[i].xy)*vec2(px.x/px.y,1.);float r=length(q)+1e-4,e=exp(-pow((r-wv[i].z)/.05,2.))*wv[i].w;u-=q/r*e*.014;}
vec3 c=texture(s,u).rgb,B=texture(b,u).rgb;float t=clamp(blur+tilt*smoothstep(.12,.5,abs(v.y-.46)),0.,1.);if(t>0.)c=mix(c,texture(b1,u).rgb,t);c=mix(c,B,bloom+blur*.25);c*=ex*tint;c=tone(c);c=pow(max(c,0.),vec3(1./2.2));
float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat);c=clamp((c-.5)*con+.5,0.,1.);vec2 q=(v-.5)*vec2(1.,.92);c*=1.-vig*smoothstep(.12,.62,dot(q,q)*1.9);c=mix(c,flashC,flash);c+=(h1(v*px+fract(T))-.5)/220.;o=vec4(c,1.);}`;

  let PA = null, shotT = 0, full_, lite_, gl = null, cv = null, over = null, W = 1, H = 1, bw = 0, bh = 0, S = null, t = 0, main, dep, sky, down, up, fin, FB = {}, hdr = true, blankT = null;
  const mats = [], stills = [], live = new Map(), one = new F([0, 0, 1, 1]), waves = [new F(4), new F(4)];
  // ---------- quality. scale: of the canvas's pixels. msaa, size of the sun's shadow map, contact shade, mirror floors, bloom
  const Q = [
    window.STAGE_LITE ? { scale: .2, cap: 1, msaa: 0, sun: 128, top: 0, mir: 0, bloom: 0 } : { scale: .45, cap: 1, msaa: 0, sun: 640, top: 0, mir: 0, bloom: 0 }, { scale: .72, cap: 1.25, msaa: 0, sun: 1024, top: 0, mir: 0, bloom: 1 },
    { scale: .85, cap: 1.5, msaa: 4, sun: 1536, top: 512, mir: 0, bloom: 1 }, { scale: 1, cap: 1.5, msaa: 4, sun: 2048, top: 768, mir: .5, bloom: 1 }, { scale: 1, cap: 2, msaa: 4, sun: 3072, top: 1024, mir: .75, bloom: 1 }];
  const me = {
    shot: null, ready: false, blind: !!window.STAGE_BLIND, q: 3, auto: true, cheer: 0, blur: 0, flash: 0, flashC: [1, 1, 1], eye: [0, -10, 10], frames: 0, tris: 0, peep: [0, 0, 0, 0], soft: false, V: new F(16), VP: new F(16), clouds: 0,
    open(c) {
      over = c; cv = document.createElement('canvas'); cv.id = 'stage'; cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none'; c.before(cv); c.style.position = 'fixed'; c.style.inset = '0'; c.style.background = 'transparent';
      gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) { me.sorry(); return false; }
      const want = (/[?&]q=(\d)/.exec(location.search) || [])[1], full = /[?&]light=on/.test(location.search), i = gl.getExtension('WEBGL_debug_renderer_info'), name = i ? String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL)) : ''; me.soft = /swiftshader|llvmpipe|software|basic render/i.test(name);
      let saved = null; try { saved = localStorage.getItem('resort.q'); } catch (e) { } me.q = want ? +want : full ? 4 : window.STAGE_LITE || me.soft ? 0 : saved ? +saved : /Mobi|Android/i.test(navigator.userAgent) ? 2 : 3; me.q = Math.min(4, me.q); me.auto = !want && !full;
      hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear'); setup();
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); me.ready = false; }); cv.addEventListener('webglcontextrestored', () => location.reload());
      me.scene({}); me.resize(); return me.ready = true;
    },
    sorry() { const d = document.createElement('div'); d.className = 'sorry'; d.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-content:center;text-align:center;gap:14px;padding:24px;background:#16183a;color:#fff;font:600 18px/1.5 system-ui'; d.innerHTML = `This game is drawn in 3D and needs WebGL 2.<br>Turn on hardware acceleration in the browser's settings, or open it in a newer browser.${window.RESORT ? `<a style="color:#ffd23f" href="${window.RESORT}">Back to the resort</a>` : ''}`; document.body.append(d); },
    // the light of the place. Call again with a few keys to change them (weather, night)
    scene(o) { S = Object.assign({}, S || SCENE, o); const n = v => { const l = Math.hypot(...v); return v.map(q => q / l); }; S.sunN = n(S.sun); S.bx = S.boxes.map(([d, w, h, c, k]) => { const z = n(d), r = Math.abs(z[2]) > .95 ? [1, 0, 0] : n([z[1], -z[0], 0]), q = r[0] * z[0] + r[1] * z[1]; return { d: z, r: n([r[0] - z[0] * q, r[1] - z[1] * q, -z[2] * q]), w, h, c: rgb(c), k }; }); S.dirty = true; },
    get S() { return S; }, get W() { return W; }, get H() { return H; }, get canvas() { return cv; },
    resize() { W = innerWidth; H = innerHeight; const q = Q[me.q], d = Math.min(q.cap, devicePixelRatio || 1) * q.scale; bw = Math.max(16, Math.round(W * d)); bh = Math.max(16, Math.round(H * d)); if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; } buffers(); },
    setQ(q) { me.q = q; S.dirty = true; me.resize(); },
    // ---------- things
    mesh(g) {
      const n = g.p.length / 3, a = new F(n * 11); for (let i = 0; i < n; i++) { a.set([g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2], g.u[i * 2], g.u[i * 2 + 1], g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]], i * 11); }
      const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.i), gl.STATIC_DRAW);
      const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < n * 3; i++) { const v = g.p[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const c = lo.map((v, k) => (v + hi[k]) / 2); let q = 0; for (let i = 0; i < n; i++) q = Math.max(q, (g.p[i * 3] - c[0]) ** 2 + (g.p[i * 3 + 1] - c[1]) ** 2 + (g.p[i * 3 + 2] - c[2]) ** 2); return { vb, ib, n: g.i.length, c, r: Math.sqrt(q) };
    },
    mat(o) { const m = Object.assign({}, MAT, o); m.c3 = rgb(m.col); m.id = mats.length; if (m.add || m.flat && m.blend) m.cast = 0; mats.push(m); return m; },
    // a picture painted in code: paint(g, w, h) for the colour and height(g, w, h) in greys for the relief (which also moves the shine, see rv). o.clear: keeps see-through parts (for flat signs)
    tex(w, h, paint, height, o = {}) {
      const k = me.q < 2 && !o.sharp ? .5 : 1, cw = Math.max(1, w * k | 0), ch = Math.max(1, h * k | 0), c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', { willReadFrequently: !!height }), T = { t: gl.createTexture(), w, h, clear: !!o.clear }; T.paint = (p = paint) => {
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, cw, ch); g.scale(cw / w, ch / h); g.save(); p(g, w, h); g.restore(); let src = c;
        if (height) { const d = document.createElement('canvas'); d.width = cw; d.height = ch; const q = d.getContext('2d'); q.scale(cw / w, ch / h); height(q, w, h); const A = g.getImageData(0, 0, cw, ch), B = q.getImageData(0, 0, cw, ch).data; for (let i = 0; i < B.length; i += 4) A.data[i + 3] = B[i]; src = A; }
        gl.bindTexture(gl.TEXTURE_2D, T.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, height || o.clear ? gl.SRGB8_ALPHA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      }; T.paint(); const P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b), R = o.edge ? gl.CLAMP_TO_EDGE : gl.REPEAT; P(gl.TEXTURE_WRAP_S, R); P(gl.TEXTURE_WRAP_T, R); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, me.q > 1 ? 8 : 2); return T;
    },
    // never move. Returns the batch: .on = false hides it, drop(batch) removes it
    still(mesh, mat, list = [[0, 0, 0]]) { const a = new F(list.length * IN); list.forEach((e, i) => { let m = e, col = null, gl_ = 0, uv = one; if (Array.isArray(e)) { if (e[0] && e[0].length === 12) { m = e[0]; col = e[1]; gl_ = e[2] || 0; if (e[3]) uv = e[3]; } else { X.at(e[0], e[1], e[2]).rz(e[4] || 0); Array.isArray(e[3]) ? X.sc(...e[3]) : X.sc(e[3] == null ? 1 : e[3]); m = X.m; col = e[5]; gl_ = e[6] || 0; } } a.set(m, i * IN); const c = col ? rgb(col) : [1, 1, 1]; a.set([c[0], c[1], c[2], 1 + gl_], i * IN + 12); a.set(uv, i * IN + 16); }); const b = batch(mesh, mat); b.n = list.length; b.on = true; b.a = a; upload(b, a, gl.STATIC_DRAW); ball(b); stills.push(b); return b; },
    // many of one thing over a wide place, in blocks of `cell` metres that are left out while nobody can see them, or while they are further off than `far`
    scatter(mesh, mat, list, cell = 60, far = 0) { const m = new Map(); for (const e of list) { const p = e[0] && e[0].length === 12 ? [e[0][3], e[0][7]] : e, k = Math.floor(p[0] / cell) + ':' + Math.floor(p[1] / cell); m.has(k) ? m.get(k).push(e) : m.set(k, [e]); } return [...m.values()].map(l => { const b = me.still(mesh, mat, l); b.far = far; return b; }); },
    get stills() { return stills; }, lives: () => [...live.values()],
    drop(b) { const i = stills.indexOf(b); if (i >= 0) { stills.splice(i, 1); gl.deleteBuffer(b.b); gl.deleteVertexArray(b.va); } },
    clear() { while (stills.length) me.drop(stills[0]); },
    put(mesh, mat, x, y, z, s = 1, rz = 0, col, glow) { X.at(x, y, z); if (rz) X.rz(rz); if (s !== 1) X.sc(s); me.putX(mesh, mat, col, glow); },
    putX(mesh, mat, col, glow = 0, uv) { const b = slot(mesh, mat), a = b.a, o = b.n++ * IN; a.set(X.m, o); ink(a, o, col, 1 + glow, uv); },
    // see-through things: alpha instead of glow
    veil(mesh, mat, col, alpha, uv) { const b = slot(mesh, mat), a = b.a, o = b.n++ * IN; a.set(X.m, o); ink(a, o, col, alpha, uv); },
    // a rounded bar from a to b with its own thickness at each end. (fx, fy, fz): which way its flat side looks, w: how flat
    // a thin string from a to b
    cord(mat, r, ax, ay, az, bx, by, bz, col) { me.limb(mat, ax, ay, az, r, bx, by, bz, r, col, 1, 0, 0, 0, 1, CORD()); },
    limb(mat, ax, ay, az, ra, bx, by, bz, rb, col, w = 1, fx = 0, fy = 0, fz = 0, al = 1, g = LIMB()) { const b = slot(g, mat, 1), a = b.a, o = b.n++ * IN; a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = ra; a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = rb; a[o + 8] = fx; a[o + 9] = fy; a[o + 10] = fz; a[o + 11] = w; ink(a, o, col, al); },
    // a body between two places: mesh from bodyMesh() below. (rx, ry, rz) points to its right at the bottom, twist turns the top
    loft(mesh, mat, ax, ay, az, bx, by, bz, rx, ry, rz, twist, s, deep, col, uv) { const b = slot(mesh, mat, 2), a = b.a, o = b.n++ * IN; a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = s; a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = twist; a[o + 8] = rx; a[o + 9] = ry; a[o + 10] = rz; a[o + 11] = deep; ink(a, o, col, 1, uv); },
    // a flat ring on the ground, and a soft dot facing the camera. add: light added to the picture
    ring(x, y, z, r, w, col, al = 1) { const b = slot(RING(), M_FLAT(), 5), a = b.a, o = b.n++ * IN; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; a[o + 4] = w; ink(a, o, col, al); },
    spark(x, y, z, r, col, al = 1, add = true) { const b = slot(QUAD(), add ? M_GLOW() : M_PUFF(), 4), a = b.a, o = b.n++ * IN; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = r; a[o + 4] = 0; ink(a, o, col, al); },
    // a trail through pts [x, y, z, …] (n points, oldest first), lying flat or standing (up)
    ribbon(pts, n, w, col, al, up) { if (n < 2) return; const b = slot(QUAD(), M_TRAIL(), 0); for (let i = 0; i < n - 1; i++) { const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2], dx = pts[i * 3 + 3] - x, dy = pts[i * 3 + 4] - y, dz = pts[i * 3 + 5] - z, l = Math.hypot(dx, dy, dz); if (l < 1e-5) continue; const k = (i + 1) / n, h = w * k; if (b.n >= b.cap) grow(b); const a = b.a, o = b.n++ * IN; let sx = -dy / l, sy = dx / l, sz = 0; if (up) { sx = sy = 0; sz = 1; } a[o] = dx * .5; a[o + 4] = dy * .5; a[o + 8] = dz * .5; a[o + 1] = sx * h; a[o + 5] = sy * h; a[o + 9] = sz * h; a[o + 2] = a[o + 6] = 0; a[o + 10] = 1; a[o + 3] = x + dx * .5; a[o + 7] = y + dy * .5; a[o + 11] = z + dz * .5; ink(a, o, col, al * k * k, [.4, 0, .6, 1]); } },
    // ---------- the camera
    look(ex, ey, ez, tx, ty, tz, fov = 35, sx = 0, sy = 0, roll = 0) {
      const E = me.eye; E[0] = ex; E[1] = ey; E[2] = ez; let fx = tx - ex, fy = ty - ey, fz = tz - ez, l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; let rx = fy, ry = -fx; l = Math.hypot(rx, ry); if (l < 1e-5) { rx = 1; ry = 0; } else { rx /= l; ry /= l; } let ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx, rz = 0; if (roll) { const c = Math.cos(roll), s = Math.sin(roll), a = rx, b = ry; rx = a * c + ux * s; ry = b * c + uy * s; rz = uz * s; ux = ux * c - a * s; uy = uy * c - b * s; uz *= c; }
      const f = 1 / Math.tan(fov * Math.PI / 360), as = PA ? PA[2] / PA[3] : W / H, n = me.near || .1, far = me.far || 400, V = me.V; V.set([rx, ux, -fx, 0, ry, uy, -fy, 0, rz, uz, -fz, 0, -(rx * ex + ry * ey + rz * ez), -(ux * ex + uy * ey + uz * ez), fx * ex + fy * ey + fz * ez, 1]);
      PJ.fill(0); PJ[0] = f / as; PJ[5] = f; PJ[8] = -sx; PJ[9] = -sy; PJ[10] = (far + n) / (n - far); PJ[11] = -1; PJ[14] = 2 * far * n / (n - far); mul(me.VP, PJ, V); me.f = f; me.R = [rx, ry, rz]; me.U = [ux, uy, uz]; me.D = [fx, fy, fz]; me.shift = [sx, sy]; me.fov = fov;
    },
    // stands the camera so that all pts [[x, y, z], …] fit in the screen less the margins (CSS px: left, top, right, bottom), looking along pitch (down) and yaw
    fit(pts, pitch, yaw = 0, fov = 30, L = 10, T = 10, R = 10, B = 10, at) {
      const c = [0, 1, 2].map(i => (Math.min(...pts.map(p => p[i])) + Math.max(...pts.map(p => p[i]))) / 2); if (at) for (let i = 0; i < 3; i++) if (at[i] != null) c[i] = at[i]; const f = 1 / Math.tan(fov * Math.PI / 360), as = W / H, cp = Math.cos(pitch), sp = Math.sin(pitch), F_ = [Math.sin(yaw) * cp, Math.cos(yaw) * cp, -sp], R_ = [Math.cos(yaw), -Math.sin(yaw), 0], U_ = [Math.sin(yaw) * sp, Math.cos(yaw) * sp, cp], dot = (a, p) => a[0] * (p[0] - c[0]) + a[1] * (p[1] - c[1]) + a[2] * (p[2] - c[2]);
      const aw = Math.max(.2, 2 - 2 * (L + R) / W), ah = Math.max(.2, 2 - 2 * (T + B) / H); let lo = .1, hi = 2000, b; const bound = d => { let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; for (const p of pts) { const z = dot(F_, p) + d; if (z < .05) return null; const x = dot(R_, p) / z * f / as, y = dot(U_, p) / z * f; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; };
      for (let i = 0; i < 40; i++) { const d = (lo + hi) / 2; b = bound(d); if (b && b[1] - b[0] <= aw && b[3] - b[2] <= ah) hi = d; else lo = d; } b = bound(hi); const mx = (L - R) / W, my = (B - T) / H; me.look(c[0] - F_[0] * hi, c[1] - F_[1] * hi, c[2] - F_[2] * hi, c[0], c[1], c[2], fov, mx - (b[0] + b[1]) / 2, my - (b[2] + b[3]) / 2); return hi;
    },
    // world to screen (CSS px): SP.x, SP.y, SP.k (px per metre there), SP.ok (in front of the camera)
    on(x, y, z) { const m = me.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; SP.ok = w > .01; SP.x = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5; SP.y = .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5; if (PA) { SP.x = PA[0] + SP.x * PA[2]; SP.y = PA[1] + SP.y * PA[3]; SP.k = me.f * PA[3] / 2 / w; } else { SP.x *= W; SP.y *= H; SP.k = me.f * H / 2 / w; } return SP; },
    // several cameras in one picture (split screen). For each: part(x, y, w, h) in CSS pixels, then look(), then add(box): what casts shadows there. use(i) goes back to one for on().
    // They last for one draw(), except that on() keeps answering for the last one used. part() alone means the whole picture again
    cams: [], part(x, y, w, h) { PA = w ? [x, y, w, h] : null; },
    add(box) { me.cams.push({ V: me.V.slice(), VP: me.VP.slice(), eye: [...me.eye], R: me.R, U: me.U, D: me.D, f: me.f, shift: me.shift, fov: me.fov, PJ: PJ.slice(), PA, box: box || S.box }); },
    use(i) { const c = me.cams[i]; if (!c) return; me.V.set(c.V); me.VP.set(c.VP); for (let k = 0; k < 3; k++) me.eye[k] = c.eye[k]; me.R = c.R; me.U = c.U; me.D = c.D; me.f = c.f; me.shift = c.shift; me.fov = c.fov; PJ.set(c.PJ); PA = c.PA; S.box = c.box; },
    // screen to the ground at height z: GP.x, GP.y
    ground(px, py, z = 0) { const a = (px / W * 2 - 1 - me.shift[0]) * (W / H) / me.f, b = (1 - py / H * 2 - me.shift[1]) / me.f, d = [0, 1, 2].map(i => me.D[i] + me.R[i] * a + me.U[i] * b), k = (z - me.eye[2]) / (Math.abs(d[2]) < 1e-5 ? -1e-5 : d[2]); GP.x = me.eye[0] + d[0] * k; GP.y = me.eye[1] + d[1] * k; return GP; },
    // a wave through the picture from a place on the screen (CSS px): goals, crashes
    hit(x, y, k = 1) { const w = waves[0][3] > 0 ? waves[1] : waves[0]; w[0] = x / W; w[1] = 1 - y / H; w[2] = .02; w[3] = k; },
    // ---------- one frame
    draw(dt) {
      if (!me.ready || me.blind) { reset(); me.cams.length = 0; return; } t += dt; if (W !== innerWidth || H !== innerHeight) me.resize(); me.pace(dt); const q = Q[me.q]; me.frames++; me.tris = 0; for (const b of live.values()) if (b.n) { if (b.up !== b.cap) { b.up = b.cap; gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, b.a.byteLength, gl.DYNAMIC_DRAW); } gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.a, 0, b.n * IN); }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
      const cams = me.cams.length; for (let vi = 0; vi < (cams || 1); vi++) { if (cams) me.use(vi);
      sunView(); pass(FB.sun, FB.sunS, FB.sunS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(dep.p); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); paintAll(dep, SM, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
      if (q.top) { pass(FB.top, q.top, q.top); gl.clear(gl.DEPTH_BUFFER_BIT); paintAll(dep, TM, 0); }
      const mir = !cams && q.mir && S.mirror !== undefined && S.mirror !== null; if (mir) { const z0 = S.mirror, E = me.eye, V = me.V, M = MV; M.set(V); for (let i = 0; i < 3; i++) { M[12 + i] = V[12 + i] + V[8 + i] * 2 * z0; M[8 + i] = -V[8 + i]; } mul(MP, PJ, M); pass(FB.mir, FB.mirW, FB.mirH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.frontFace(gl.CW); const e = [E[0], E[1], 2 * z0 - E[2]]; skyPass(MP, e); shaded(MP, e, z0 - .002, 0); gl.frontFace(gl.CCW); gl.bindTexture(gl.TEXTURE_2D, FB.mirT); gl.generateMipmap(gl.TEXTURE_2D); }
      pass(FB.main, bw, bh); if (!vi) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); } if (PA) gl.viewport(Math.round(PA[0] / W * bw), Math.round((H - PA[1] - PA[3]) / H * bh), Math.round(PA[2] / W * bw), Math.round(PA[3] / H * bh)); skyPass(me.VP, me.eye); shaded(me.VP, me.eye, -1e6, mir ? 1 : 0); veils(); gl.enable(gl.CULL_FACE);
      } if (cams) { gl.viewport(0, 0, bw, bh); me.cams.length = 0; }
      if (q.msaa) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, FB.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, FB.res); gl.blitFramebuffer(0, 0, bw, bh, 0, 0, bw, bh, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(FB.va); const B = FB.b; let src = FB.resT, sw = bw, sh = bh;
      if (q.bloom || me.blur > 0) { gl.useProgram(down.p); gl.uniform1i(down.u.s, 0); for (let i = 0; i < B.length; i++) { pass(B[i].f, B[i].w, B[i].h); bind(0, src); gl.uniform2f(down.u.d, 1 / sw, 1 / sh); gl.uniform1f(down.u.cut, i ? 1e4 : 14); gl.drawArrays(gl.TRIANGLES, 0, 3); src = B[i].t; sw = B[i].w; sh = B[i].h; }
        gl.useProgram(up.p); gl.uniform1i(up.u.s, 0); gl.uniform1i(up.u.b, 1); gl.uniform1f(up.u.k, .62); for (let i = B.length - 2; i >= 0; i--) { const u = B[i]; pass(u.f2, u.w, u.h); bind(0, i === B.length - 2 ? B[i + 1].t : B[i + 1].t2); bind(1, u.t); gl.uniform2f(up.u.d, 1 / u.w, 1 / u.h); gl.drawArrays(gl.TRIANGLES, 0, 3); } }
      pass(null, bw, bh); gl.useProgram(fin.p); const u = fin.u; bind(0, FB.resT); bind(1, B[0].t2); bind(2, B[1].t2); gl.uniform1i(u.s, 0); gl.uniform1i(u.b, 1); gl.uniform1i(u.b1, 2); const bl = q.bloom || me.blur > 0; gl.uniform1f(u.bloom, bl ? S.bloom : 0); gl.uniform1f(u.ex, S.exp); gl.uniform1f(u.con, S.con); gl.uniform1f(u.sat, S.sat); gl.uniform1f(u.vig, S.vig); gl.uniform1f(u.blur, me.blur); gl.uniform1f(u.tilt, bl ? S.tilt : 0); gl.uniform1f(u.T, t % 10); gl.uniform1f(u.flash, me.flash); gl.uniform3fv(u.flashC, me.flashC); gl.uniform3fv(u.tint, S.tint); gl.uniform2f(u.px, bw, bh);
      for (const w of waves) if (w[3] > 0) { w[2] += dt * 1.5; w[3] = Math.max(0, w[3] - dt * 2.2); } WV.set(waves[0]); WV.set(waves[1], 4); gl.uniform4fv(u.wv, WV); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); reset();
      // the last sharp picture of the title, kept small, for the first-play card and How to play
      if (!me.blur && typeof UI !== 'undefined' && UI.screen === 'title' && (!me.shot || t - shotT > 4)) { const c = me.shot || document.createElement('canvas'); c.width = 960; c.height = Math.round(960 * H / W); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); shotT = t; me.shot = c; }
    },
    // is the device keeping up? About a second and a half of slow frames takes quality down one step, and the device remembers
    slow: 0, avg: 16, was: 0,
    pace() { const n = performance.now(), g = n - me.was; me.was = n; if (!me.auto || g > 250 || document.hidden || me.blur > 0) return; me.avg += (g - me.avg) * .05; me.slow = me.avg > 21.5 ? me.slow + g : 0; if (me.slow > 1400 && me.q > 0) { me.slow = 0; me.avg = 16; me.setQ(me.q - 1); try { if (!me.soft) localStorage.setItem('resort.q', me.q); } catch (e) { } } },
  };
  const WV = new F(8), PJ = new F(16), SM = new F(16), TM = new F(16), MV = new F(16), MP = new F(16), IVM = new F(16);
  const mul = (o, a, b) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; };
  const inv = (o, m) => { const a = new Float64Array(32); for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) a[r * 8 + c] = m[c * 4 + r]; a[r * 8 + 4 + r] = 1; } for (let i = 0; i < 4; i++) { let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[r * 8 + i]) > Math.abs(a[p * 8 + i])) p = r; for (let c = 0; c < 8; c++) { const v = a[i * 8 + c]; a[i * 8 + c] = a[p * 8 + c]; a[p * 8 + c] = v; } const d = a[i * 8 + i] || 1e-12; for (let c = 0; c < 8; c++) a[i * 8 + c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r * 8 + i]; for (let c = 0; c < 8; c++) a[r * 8 + c] -= f * a[i * 8 + c]; } } for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r * 8 + 4 + c]; };
  const lazy = f => { let v; return () => v || (v = f()); };
  // the shapes every scene uses: a bar's skin (end flag in the normal), a quad, a ring
  const limbs = (s, h) => lazy(() => { const g = Geo.make(); for (let j = 0; j < h * 2; j++) { const e = j < h ? 0 : 1, b = e ? (j - h) / (h - 1) * Math.PI / 2 : (j / (h - 1) - 1) * Math.PI / 2; for (let i = 0; i <= s; i++) { const a = i / s * Geo.T; Geo.vert(g, Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b), e, 0, 0, i / s, j / (h * 2 - 1)); } } Geo.quads(g, 0, s, h * 2 - 1); return me.mesh(g); }), LIMB = limbs(14, 5), CORD = limbs(4, 2);
  const QUAD = lazy(() => me.mesh(Geo.grid(2, 2))), RING = lazy(() => { const g = Geo.make(), s = 48; for (let e = 0; e < 2; e++) for (let i = 0; i <= s; i++) { const a = i / s * Geo.T; Geo.vert(g, Math.cos(a), Math.sin(a), e ? .5 : -.5, 0, 0, 1, i / s, e); } Geo.quads(g, 0, s, 1, true); return me.mesh(g); });
  const M_FLAT = lazy(() => me.mat({ flat: 1, blend: 1, cast: 0, two: 1, pull: .02 })), M_GLOW = lazy(() => me.mat({ flat: 1, blend: 1, add: 1, cast: 0, two: 1, kind: 4, glow: .6 })), M_PUFF = lazy(() => me.mat({ flat: 1, blend: 1, cast: 0, two: 1, kind: 4 })), M_TRAIL = lazy(() => me.mat({ flat: 1, blend: 1, add: 1, cast: 0, two: 1, kind: 6 }));
  me.QUAD = QUAD; me.LIMB = LIMB;
  const ink = (a, o, col, al, uv) => { if (col) { const c = typeof col === 'string' ? rgb(col) : col; a[o + 12] = c[0]; a[o + 13] = c[1]; a[o + 14] = c[2]; } else a[o + 12] = a[o + 13] = a[o + 14] = 1; a[o + 15] = al; if (uv) { a[o + 16] = uv[0]; a[o + 17] = uv[1]; a[o + 18] = uv[2]; a[o + 19] = uv[3]; } else { a[o + 16] = a[o + 17] = 0; a[o + 18] = a[o + 19] = 1; } };
  function batch(mesh, mat, K = 0) { const b = { mesh, mat, K: K || (mat.kind === 3 ? 3 : 0), n: 0, cap: 0, up: 0, a: null, b: gl.createBuffer(), va: gl.createVertexArray() }; gl.bindVertexArray(b.va); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vb); [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 3, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 44, o); }); gl.bindBuffer(gl.ARRAY_BUFFER, b.b); for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, IN * 4, i * 16); gl.vertexAttribDivisor(4 + i, 1); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib); gl.bindVertexArray(null); return b; }
  const upload = (b, a, how) => { gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, a, how); };
  const grow = b => { const a = new F((b.cap = Math.max(16, b.cap * 2)) * IN); if (b.a) a.set(b.a); b.a = a; };
  function slot(mesh, mat, K = 0) { let k = mesh.live || (mesh.live = new Map()), b = k.get(mat); if (!b) { b = batch(mesh, mat, K); b.on = true; k.set(mat, b); live.set(b, b); } if (b.n >= b.cap) grow(b); return b; }
  const reset = () => { for (const b of live.values()) b.n = 0; };
  const bind = (i, x) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }, pass = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); };
  function prog(vs, fs) { const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('stage: ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const m = gl.getActiveUniform(p, i).name; u[m.replace('[0]', '')] = gl.getUniformLocation(p, m); } return { p, u }; }
  function setup() { dep = prog(VERT, DEPTH); sky = prog(FS, SKYF); down = prog(FS, DOWN); up = prog(FS, UP); fin = prog(FS, FIN); FB.va = gl.createVertexArray(); blankT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blankT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); }
  function target(w, h, fmt, type, inner, mip, filter = gl.LINEAR) { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, null); const P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter); P(gl.TEXTURE_MAG_FILTER, filter); return x; }
  function buffers() {
    if (FB.kill) FB.kill.forEach(([k, o]) => gl['delete' + k](o)); const kill = FB.kill = [], q = Q[me.q], keep = (k, o) => { kill.push([k, o]); return o; }, fb = (a, d, da) => { const f = keep('Framebuffer', gl.createFramebuffer()); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (a) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); if (d) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); if (da) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, da, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } return f; };
    const C = hdr ? [gl.RGBA, gl.HALF_FLOAT, gl.RGBA16F] : [gl.RGBA, gl.UNSIGNED_BYTE, gl.RGBA8], tx = (w, h, m) => keep('Texture', target(w, h, ...C, m)), rb = (w, h, f, s) => { const r = keep('Renderbuffer', gl.createRenderbuffer()); gl.bindRenderbuffer(gl.RENDERBUFFER, r); s ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, f, w, h); return r; };
    FB.resT = tx(bw, bh); if (q.msaa) { const s = Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES)); FB.res = fb(FB.resT); FB.main = keep('Framebuffer', gl.createFramebuffer()); const c = rb(bw, bh, C[2], s), d = rb(bw, bh, gl.DEPTH_COMPONENT24, s); gl.bindFramebuffer(gl.FRAMEBUFFER, FB.main); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } else FB.main = FB.res = fb(FB.resT, rb(bw, bh, gl.DEPTH_COMPONENT24));
    FB.b = []; for (let i = 0, w = bw, h = bh; i < 6 && Math.min(w, h) > 12 || i < 2; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); const a = tx(w, h), b = tx(w, h); FB.b.push({ w, h, t: a, t2: b, f: fb(a), f2: fb(b) }); } FB.b[FB.b.length - 1].t2 = FB.b[FB.b.length - 1].t;
    FB.sunS = q.sun; FB.sunT = keep('Texture', target(q.sun, q.sun, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.DEPTH_COMPONENT24)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); FB.sun = fb(null, null, FB.sunT);
    const n = q.top || 1; FB.topT = keep('Texture', target(n, n, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.DEPTH_COMPONENT24, false, gl.NEAREST)); FB.top = fb(null, null, FB.topT);
    FB.mirW = Math.max(2, bw * (q.mir || .01) | 0); FB.mirH = Math.max(2, bh * (q.mir || .01) | 0); FB.mirT = tx(FB.mirW, FB.mirH, true); FB.mir = fb(FB.mirT, rb(FB.mirW, FB.mirH, gl.DEPTH_COMPONENT24)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // the sun looks at the box of the scene (S.box), moved whole pixels at a time so that shadows of a travelling camera do not crawl
  function sunView() {
    const [x0, y0, z0, x1, y1, z1] = S.box, d = S.sunN, c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r = Math.abs(d[2]) > .98 ? [1, 0, 0] : [-d[1], d[0], 0], l = Math.hypot(...r); r[0] /= l; r[1] /= l; const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]; let hw = 0, hh = 0, hd = 0; const dt = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
    for (let i = 0; i < 8; i++) { const x = (i & 1 ? x1 : x0) - c[0], y = (i & 2 ? y1 : y0) - c[1], z = (i & 4 ? z1 : z0) - c[2]; hw = Math.max(hw, Math.abs(dt(r, x, y, z))); hh = Math.max(hh, Math.abs(dt(u, x, y, z))); hd = Math.max(hd, Math.abs(dt(d, x, y, z))); } const pw = 2 * hw / FB.sunS, ph = 2 * hh / FB.sunS, cx = Math.round(dt(r, ...c) / pw) * pw, cy = Math.round(dt(u, ...c) / ph) * ph, cz = dt(d, ...c); hd *= 1.05;
    SM.set([r[0] / hw, u[0] / hh, -d[0] / hd, 0, r[1] / hw, u[1] / hh, -d[1] / hd, 0, r[2] / hw, u[2] / hh, -d[2] / hd, 0, -cx / hw, -cy / hh, cz / hd, 1]);
    const w = (x1 - x0) / 2, h = (y1 - y0) / 2, k = (z1 - z0) / 2 + .01; TM.set([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / k, 0, -c[0] / w, -c[1] / h, c[2] / k, 1]); S.tz = [c[2] + k, c[2] - k]; S.pxm = 2 * Math.max(hw, hh) / FB.sunS;
  }
  // depth only. Things that cast nothing are left out
  // the ball round everything in a still batch, and whether a camera (or the sun, which only looks sideways) can see it
  function ball(b) { const a = b.a, [cx, cy, cz] = b.mesh.c, n = b.n, q = []; let x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { const o = i * IN, p = [0, 4, 8].map(k => a[o + k] * cx + a[o + k + 1] * cy + a[o + k + 2] * cz + a[o + k + 3]); let s = 0; for (let k = 0; k < 3; k++) s = Math.max(s, a[o + k] ** 2 + a[o + 4 + k] ** 2 + a[o + 8 + k] ** 2); p.push(Math.sqrt(s) * b.mesh.r); q.push(p); x += p[0]; y += p[1]; z += p[2]; } x /= n; y /= n; z /= n; let r = 0; for (const p of q) r = Math.max(r, Math.hypot(p[0] - x, p[1] - y, p[2] - z) + p[3]); b.s = [x, y, z, r + (b.mat.kind === 3 ? 1 : 0) + b.mat.sway * 40]; }
  const FR = new F(24); let frN = 6;
  function planes(m, n) { frN = n; for (let i = 0; i < n; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, a = m[3] + s * m[k], b = m[7] + s * m[4 + k], c = m[11] + s * m[8 + k], d = m[15] + s * m[12 + k], l = Math.hypot(a, b, c) || 1; FR[i * 4] = a / l; FR[i * 4 + 1] = b / l; FR[i * 4 + 2] = c / l; FR[i * 4 + 3] = d / l; } }
  const seen = b => { const s = b.s; if (!s) return true; if (b.far) { const E = me.eye; if (Math.hypot(s[0] - E[0], s[1] - E[1], s[2] - E[2]) - s[3] > b.far) return false; } for (let i = 0; i < frN; i++) if (FR[i * 4] * s[0] + FR[i * 4 + 1] * s[1] + FR[i * 4 + 2] * s[2] + FR[i * 4 + 3] < -s[3]) return false; return true; };
  function paintAll(P, vp, z) { planes(vp, 4); const u = P.u; gl.useProgram(P.p); gl.uniformMatrix4fv(u.VP, false, vp); gl.uniform1f(u.T, t); gl.uniform1f(u.cheer, me.cheer); gl.uniform1f(u.pull, 0); for (const L of [stills, live.values()]) for (const b of L) { if (!b.on || !b.n || !b.mat.cast || b.mat.blend || !seen(b)) continue; b.mat.two ? gl.disable(gl.CULL_FACE) : gl.enable(gl.CULL_FACE); gl.uniform1i(u.K, b.K); gl.uniform1f(u.sway, b.mat.sway); go(b); } }
  const go = b => { gl.bindVertexArray(b.va); gl.drawElementsInstanced(gl.TRIANGLES, b.mesh.n, gl.UNSIGNED_INT, 0, b.n); me.tris += b.mesh.n / 3 * b.n; };
  function air(u) { const f3 = (n, c) => u[n] && gl.uniform3fv(u[n], c); f3('sky', rgb(S.sky)); f3('hor', rgb(S.hor)); f3('gnd', rgb(S.gnd)); f3('sunD', S.sunN); const c = rgb(S.sunC); gl.uniform3f(u.sunC, c[0] * S.sunI, c[1] * S.sunI, c[2] * S.sunI); gl.uniform1f(u.amb, S.amb); if (u.stars) gl.uniform1f(u.stars, S.stars); BX.fill(0); S.bx.slice(0, 4).forEach((b, i) => { BX.set([...b.d, b.w], i * 4); BX.set([...b.r, b.h], 16 + i * 4); BX.set([...b.c, b.k], 32 + i * 4); }); if (u.bxD) { gl.uniform4fv(u.bxD, BX.subarray(0, 16)); gl.uniform4fv(u.bxR, BX.subarray(16, 32)); gl.uniform4fv(u.bxC, BX.subarray(32, 48)); } }
  const BX = new F(48), LP = new F(48);
  function skyPass(vp, eye) { const u = sky.u; gl.useProgram(sky.p); air(u); inv(IVM, vp); gl.uniformMatrix4fv(u.IV, false, IVM); gl.uniform3fv(u.eye, eye); const b = S.back ? rgb(S.back) : [0, 0, 0]; gl.uniform4f(u.back, b[0], b[1], b[2], S.back ? 1 : 0); gl.uniform1f(u.T, t); gl.uniform1f(u.cloud, me.clouds); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.bindVertexArray(FB.va); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); }
  let last = -1;
  function shaded(vp, eye, clip, mir) {
    main = me.q ? full_ || (full_ = prog(VERT, FRAG)) : lite_ || (lite_ = prog(VERT, FRAG.replace('es', 'es\n#define LITE'))); const u = main.u, q = Q[me.q]; gl.useProgram(main.p); last = -1; planes(vp, 6); air(u); gl.uniformMatrix4fv(u.VP, false, vp); gl.uniformMatrix4fv(u.SM, false, SM); gl.uniformMatrix4fv(u.TM, false, TM); gl.uniform3fv(u.eye, eye); gl.uniform3fv(u.camR, me.R); gl.uniform3fv(u.camU, me.U); gl.uniform1f(u.T, t); gl.uniform1f(u.cheer, me.cheer); gl.uniform1f(u.soft, S.soft * FB.sunS / 1024); gl.uniform1f(u.ao, S.ao); gl.uniform1f(u.aoR, S.aoR); gl.uniform1f(u.aoH, S.aoH); gl.uniform1f(u.shOn, 1); gl.uniform1f(u.topOn, q.top ? 1 : 0); gl.uniform2f(u.topZ, S.tz[0], S.tz[1]); gl.uniform1f(u.mirOn, mir); gl.uniform1f(u.clipZ, clip); gl.uniform4fv(u.peep, me.peep); gl.uniform2f(u.px, bw, bh);
    const f = S.fog; gl.uniform4f(u.fog, f ? f[1] + (me.haze || 0) : 0, f ? f[2] + (me.haze || 0) : 1, 0, f ? (f[3] == null ? 1 : f[3]) : 0); gl.uniform3fv(u.fogC, f ? rgb(f[0]) : [0, 0, 0]); LP.fill(0); S.lamps.slice(0, 6).forEach((l, i) => { LP.set(l.slice(0, 4), i * 4); LP.set([...rgb(l[4]), l[5]], 24 + i * 4); }); gl.uniform4fv(u.lpP, LP.subarray(0, 24)); gl.uniform4fv(u.lpC, LP.subarray(24)); gl.uniform1i(u.tex, 0); gl.uniform1i(u.shd, 1); gl.uniform1i(u.top, 2); gl.uniform1i(u.mir, 3); bind(1, FB.sunT); bind(2, FB.topT); bind(3, mir ? FB.mirT : blankT);
    const one_ = b => { if (!b.on || !b.n || b.mat.blend || clip > -1e5 && b.mat.mirror || !seen(b)) return; dress(b); go(b); }; for (let i = stills.length; i--;) one_(stills[i]); live.forEach(one_);   // last laid first: what covers a floor hides it before it is worked out
  }
  function dress(b) {
    const u = main.u, m = b.mat; gl.uniform1i(u.K, b.K); if (last === m.id) return; last = m.id; m.two ? gl.disable(gl.CULL_FACE) : gl.enable(gl.CULL_FACE); gl.uniform3fv(u.mcol, m.c3); gl.uniform1f(u.rough, m.rough); gl.uniform1f(u.metal, m.metal); gl.uniform1f(u.clear, m.clear); gl.uniform1f(u.sheen, m.sheen); gl.uniform1f(u.skin, m.skin); gl.uniform1f(u.bump, m.bump); gl.uniform1f(u.rv, m.rv); gl.uniform1f(u.mirror, m.mirror); gl.uniform1f(u.glow, m.glow); gl.uniform1f(u.flatK, m.flat); gl.uniform1f(u.water, m.water); gl.uniform1f(u.run, m.run); gl.uniform1f(u.sway, m.sway); gl.uniform1f(u.pull, m.pull); gl.uniform1f(u.recv, m.recv); gl.uniform1f(u.spc, m.spec);
    gl.uniform2f(u.tile, m.tile, m.tileY || m.tile); gl.uniform1i(u.hasTex, m.tex ? (m.tex.clear ? 2 : 1) : 0); gl.uniform1i(u.Lk, m.kind === 3 ? 0 : m.blend && !m.flat ? 7 : m.kind); bind(0, m.tex ? m.tex.t : blankT);
  }
  // see-through things, after everything solid: first those that cover, then those that add light
  function veils() { gl.enable(gl.BLEND); gl.depthMask(false); for (let k = 0; k < 2; k++) { gl.blendFunc(gl.ONE, k ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); for (const L of [stills, live.values()]) for (const b of L) { if (!b.on || !b.n || !b.mat.blend || !!b.mat.add !== !!k || !seen(b)) continue; b.mat.depth ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); dress(b); go(b); } } gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); }
  return me;
})();
// what shared/core.js and the menus ask of the light in games without a stage
const Post = { on: false, get want() { try { return localStorage.getItem('resort.light') !== '0'; } catch (e) { return true; } }, start() { if (!this.want) this.set(false); }, tick() { }, hit: (x, y, k) => Stage.hit(x, y, k), set(v) { try { localStorage.setItem('resort.light', v ? '1' : '0'); localStorage.removeItem('resort.q'); } catch (e) { } if (Stage.ready) { Stage.auto = v; Stage.setQ(v ? Stage.soft ? 1 : 3 : 0); } } };
