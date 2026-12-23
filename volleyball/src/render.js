// render.js: a white beach on a coral lagoon at noon, on the 3D stage (shared/stage.js, shared/arena.js). The rules in sim.js know one line along the court (x) and a height
// (y). Here everybody also has a place across the court: `Lanes` sends the ball from one player's lane to the next and lets people walk there in time. It is for looks alone
// and changes nothing in the rules. Stage: x along the court, y away from the camera, z up. Words, markers and the scoreboard are drawn on the flat canvas over it
let cv, ctx, W = 0, H = 0, DPR = 1, PX = 0, PY = 0, PS = 1, S3 = null;
const FONT = 'Rubik, system-ui, sans-serif';
const TEAM_COL = [['#ff6a4d', '#ff9a5a'], ['#12a5c4', '#2fc3b4']];   // per team: the two players' shirts
const TEAM_NAME = ['Coral', 'Lagoon'], INK = '#12384a', CREAM = '#fffaf0';
const LOOK = [
  { skin: '#e9b48a', hair: '#3b2416', style: 'cap', name: 'Mara', glasses: false, num: '7' },
  { skin: '#a8673f', hair: '#1c120c', style: 'bun', name: 'Teo', glasses: true, num: '11' },
  { skin: '#f0c9a0', hair: '#d9a441', style: 'pony', name: 'Juno', glasses: false, num: '3' },
  { skin: '#7a4a2c', hair: '#141010', style: 'curls', name: 'Kai', glasses: false, num: '9' },
];
const DEPTH = 4, BR = 0.19;   // half the court's width; the ball is drawn a little larger than it is
const Cam = { sh: 0, k: 40, still: false };
const Fx = Object.assign(puffs3(110, 0.02), {
  grav: 8, puff(x, z, n, sp) { this.burst(x, -Lanes.ball, z, n, sp * 0.55, ['#fff2d4', '#ead2a2', '#f8e4bc'], 2.6, 0.6); },
  hit(x, z, big) { this.burst(x, -Lanes.ball, z, big ? 9 : 5, big ? 3.4 : 2, ['#ffffff', '#fff0b0'], 1.5, 0.22); },
});
function proj(x, z, y) { Stage.on(x, y, z); PX = SP.x; PY = SP.y; PS = SP.k; }
function initView(c) { cv = c; ctx = cv.getContext('2d'); if (Stage.open(cv)) buildScene(); resize(); addEventListener('resize', resize); }
function resize() { const v = fitCanvas(cv); W = v.w; H = v.h; DPR = v.dpr; if (Stage.ready) Stage.resize(); Cam.still = false; Eye.on = false; }

// ---------- the place, built once
function buildScene() {
  const G = Geo, S = Stage, put = Place.still, M = o => S.mat(o), r = Art.rng(17), PI = Math.PI;
  S.scene({
    box: [-13, -7, 0, 13, 13, 7], sun: [0.46, -0.3, 0.84], sunC: '#fff4dc', sunI: 3.6, soft: 1.3, sky: '#2f9be6', hor: '#d8f4fa', gnd: '#e8cf9c', amb: 1.0,
    ao: 0.5, aoR: 0.5, aoH: 1.8, bloom: 0.14, vig: 0.18, con: 1.05, sat: 1.16, tint: [1, 1.01, 1], fog: ['#d4f0f6', 60, 330],
  });
  S.clouds = 0.2;
  // sand down to the waterline, wet at the edge, and a lagoon that goes from glass to turquoise to blue
  const line = [], shoreY = x => 19 + 1.7 * Math.sin(x * 0.07 + 0.6) + 0.8 * Math.sin(x * 0.19); for (let i = 0; i <= 80; i++) line.push([-90 + i * 2.25, shoreY(-90 + i * 2.25)]);
  put(G.poly([[-90, -30], [90, -30], ...line.slice().reverse()], -0.02, 6), Place.floorMat('sand', { col: '#fff4e0' }));
  put(G.sweep(line.slice().reverse(), [[-1.6, -0.01], [0, -0.03], [2.4, -0.34], [6, -0.9]], false), Place.floorMat('sand', { col: '#e6cda4', rough: 0.35, two: 1 }));
  const strips = [], far = ['#a8f0e0', '#74e4d8', '#3fd2d0', '#22b8cc', '#1a9ac4', '#1c7fb8', '#1f6cab']; let y0 = 16; for (let i = 0; i < 22; i++) { const h = 1.2 * 1.26 ** i, u = Math.min(0.999, i / 17) * (far.length - 1), a = u | 0; strips.push([G.grid(420, h, 24, 2), X.at(0, y0 + h / 2, -0.24).copy(), Art.mix(far[a], far[a + 1], u - a)]); y0 += h; }
  put(G.join(strips), M({ water: 1.2, rough: 0.1, spec: 1.2, clear: 0.6, cast: 0 }));
  const foam = M({ col: '#ffffff', rough: 0.9, blend: 1, cast: 0, tex: S.tex(512, 64, (g, w, h) => { const q = Art.rng(5); for (let i = 0; i < 420; i++) { const x = q() * w, v = q(), y = h * (0.25 + 0.5 * v); g.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * (1 - Math.abs(v - 0.4))})`; g.beginPath(); g.ellipse(x, y, 4 + q() * 16, 1.5 + q() * 4, 0, 0, TAU); g.fill(); } }, null, { clear: 1 }) });
  for (const [o, w, z] of [[1.5, 0.9, -0.2], [4.2, 0.6, -0.215], [9.5, 0.7, -0.22]]) { const g = G.make(); line.forEach(([x, y], i) => { const e = y + o + Math.sin(x * 0.31 + o) * 0.35; G.vert(g, x, e - w / 2, z, 0, 0, 1, i * 0.37, 0); G.vert(g, x, e + w / 2, z, 0, 0, 1, i * 0.37, 1); if (i) g.i.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1); }); put(g, foam); }
  // the court: a raked square of finer sand, webbing for lines pegged at the corners, prints of feet
  Place.floor('sand', COURT * 2 + 6, DEPTH * 2 + 4, { z: 0, col: '#fffaf0', mat: { bump: 0.045 } });
  const L = Place.lines(0.02); L.rect(-COURT, -DEPTH, COURT, DEPTH, 0.09); L.done(M({ col: '#1878c0', rough: 0.7 })); put(G.lathe([[0.09, 0], [0.09, 0.03], [0.05, 0.06], [0, 0.06]], 12), M({ col: '#ffd23f', rough: 0.4 }), [[-COURT, -DEPTH, 0.01], [COURT, -DEPTH, 0.01], [-COURT, DEPTH, 0.01], [COURT, DEPTH, 0.01]]);
  // the net: posts in padding, ropes to the sand, mesh, white tapes and two striped aerials
  const e = DEPTH + 0.75, pole = M({ col: '#dfe8ee', metal: 0.6, rough: 0.3 }), mesh = M({ tex: S.tex(128, 128, (g, w) => { g.strokeStyle = '#1b2a3a'; g.lineWidth = 9; g.strokeRect(0, 0, w, w); }, null, { clear: 1 }), blend: 1, two: 1, cast: 0, rough: 0.9 });
  put(G.tube([[0, 0, 0], [0, 0, NET_H + 0.12]], 0.055, 12), pole, [[0, -e, 0], [0, e, 0]]); put(G.lathe([[0.15, 0.05], [0.16, 0.1], [0.16, 1.7], [0.13, 1.76], [0, 1.76]], 20), M({ rough: 0.55, sheen: 0.3 }), [[0, -e, 0, 1, 0, '#ffd23f'], [0, e, 0, 1, 0, '#ffd23f']]);
  const ng = G.make(); [[-e, NET_H - 0.95], [e, NET_H - 0.95], [e, NET_H], [-e, NET_H]].forEach(([y, z], i) => G.vert(ng, 0, y, z, 1, 0, 0, i % 3 ? e * 2 / 0.13 : 0, i > 1 ? 0.95 / 0.13 : 0)); ng.i.push(0, 1, 2, 0, 2, 3); put(ng, mesh); put(G.join([[G.box(0.035, e * 2, 0.085, 0.01), X.at(0, 0, NET_H - 0.03).copy()], [G.box(0.03, e * 2, 0.05, 0.01), X.at(0, 0, NET_H - 0.95).copy()]]), M({ col: '#ffffff', rough: 0.7 }));
  const rod = []; for (const y of [-DEPTH, DEPTH]) for (let i = 0; i < 9; i++) rod.push([0.03, y, NET_H - 0.9 + i * 0.2, 1, 0, i & 1 ? '#ffffff' : '#e8344a']); put(G.tube([[0, 0, 0], [0, 0, 0.2]], 0.014, 6), M({ rough: 0.4 }), rod); const rope = []; for (const y of [-e, e]) for (const s of [-1, 1]) rope.push(G.tube([[0, y, NET_H - 0.05], [s * 1.3, y + Math.sign(y) * 0.9, 0]], 0.012, 5)); put(G.join(rope), M({ col: '#f4e6c4', rough: 0.9 }));
  // the umpire on a tall white chair under a parasol
  const white = M({ col: '#fffdf6', rough: 0.5, clear: 0.2 }), wood = M({ col: '#b98352', rough: 0.85 }), dark = M({ col: '#7d5538', rough: 0.9 }), ch = []; for (const x of [-0.4, 0.4]) for (const y of [-0.4, 0.4]) ch.push(G.tube([[x * 1.35, y * 1.35, 0], [x * 0.8, y * 0.8, 1.7]], 0.045, 8)); for (let i = 1; i < 5; i++) ch.push(G.tube([[-0.5 + i * 0.03, -0.5 + i * 0.04, i * 0.34], [0.5 - i * 0.03, -0.5 + i * 0.04, i * 0.34]], 0.032, 6)); ch.push([G.box(0.8, 0.8, 0.07, 0.02), X.at(0, 0, 1.72).copy()], [G.box(0.8, 0.06, 0.8, 0.02), X.at(0, 0.38, 2.1).copy()]); put(G.join(ch), white, [[0, 6.3, 0]]);
  const sunshade = (n, a, b) => G.join([...Array.from({ length: n }, (_, i) => { const g = G.make(), t0 = i / n * TAU, t1 = (i + 1) / n * TAU; for (const [q, z] of [[0, 0.52], [0.55, 0.42], [1.05, 0.2], [1.35, 0]]) for (const t of [t0, t1]) G.vert(g, Math.cos(t) * q, Math.sin(t) * q, z, 0, 0, 1); g.i.push(0, 2, 3, 2, 4, 5, 2, 5, 3, 4, 6, 7, 4, 7, 5); return [G.smooth(g), null, i & 1 ? a : b]; })]);
  const cloth = M({ rough: 0.75, two: 1, sheen: 0.3 }), staff = G.tube([[0, 0, 0], [0, 0, 2.4]], 0.03, 7), P1 = [[0.35, 6.75, 1.9, 0.9], [-12.6, 7.6, 0.1, 1.2], [13.2, 8.4, 0.1, 1.25], [-19, 11, 0.1, 1.3], [20.5, 12.6, 0.1, 1.3]], P2 = [[-15.6, 9.6, 0.1, 1.2], [16.4, 6.4, 0.1, 1.2], [-23.6, 7.4, 0.1, 1.3]];
  put(sunshade(10, '#ffffff', '#ff6a4d'), cloth, P1.map(([x, y, z, s]) => [X.at(x, y, z + 1.9 * s).rx(0.08).rz(x).sc(s).copy()])); put(sunshade(10, '#ffe27a', '#12a5c4'), cloth, P2.map(([x, y, z, s]) => [X.at(x, y, z + 1.9 * s).rx(-0.08).rz(x).sc(s).copy()])); put(staff, white, [...P1, ...P2].map(([x, y, z, s]) => [x, y, z - 0.1, s]));
  // friends of both sides on low painted steps, more on towels and deck chairs
  for (const s of [-1, 1]) Place.bowl([[s > 0 ? 11.2 : -2.6, 7.6], [s > 0 ? 2.6 : -11.2, 7.6]], { rows: 3, z0: 0.3, rise: 0.4, run: 0.85, back: 0.1, col: s < 0 ? '#ff8468' : '#27a9bc', seat: 0, wall: 0, fill: 0.85, gap: 0.78, cols: s < 0 ? ['#ff6a4d', '#fff4e0', '#ffc24a', '#ff9ab0', '#ffffff'] : ['#12a5c4', '#fff4e0', '#7fe0d0', '#2f6fd8', '#ffffff'], seed: s + 5, scale: 1.05 });
  const towels = [], sit = [[0, 6.35, 1.7, PI]]; for (const [x, y, a, c, n] of [[-13.4, 6.4, 0.2, '#ff7a90', 1], [-16.6, 8.4, -0.3, '#ffd23f', 2], [14.2, 7, -0.2, '#7a6ae0', 1], [17.6, 9.6, 0.4, '#ff8a4a', 2], [-20, 9.6, 0.1, '#2fc3b4', 1], [21.2, 11, -0.4, '#ff6a90', 1], [-11, -5.9, 0.35, '#2fa0e0', 0], [11.6, -5.8, -0.3, '#ff7a60', 0]]) { towels.push([X.at(x, y, 0.03).rz(a).copy(), c]); for (let i = 0; i < n; i++) sit.push([x - 0.4 + i * 0.9, y, -0.1, PI + a]); }
  put(G.grid(2, 1.1, 4, 3), M({ rough: 0.95, sheen: 0.5, cast: 0, tex: S.tex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,90,110,.28)'; for (let i = 0; i < 8; i += 2) g.fillRect(i * w / 8, 0, w / 8, h); }) }), towels); Cast.crowd(sit, { cols: ['#ffffff', '#ffd23f', '#ff8a9a', '#8fe0d8'], seed: 21, scale: 1.15 });
  // a bar under thatch with stools and lights, boards for hire, a canoe on the sand
  const straw = M({ rough: 1, sheen: 0.4, bump: 0.03, tex: S.tex(256, 256, (g, w) => { const q = Art.rng(8); g.fillStyle = '#d9b26a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 3800; i++) { g.strokeStyle = q() < 0.5 ? '#b98c48' : q() < 0.6 ? '#f0d294' : '#96703a'; g.globalAlpha = 0.6; g.lineWidth = 1.3; const x = q() * w, y = q() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (q() - 0.5) * 7, y + 12 + q() * 22); g.stroke(); } g.globalAlpha = 1; }), two: 1, tile: 5, tileY: 2 });
  const thatch = (n = 28) => G.join([G.lathe([[1.62, -0.16], [1.66, 0.02], [1.08, 0.5], [0.5, 1.02], [0.1, 1.42], [0, 1.44]], n), G.lathe([[1.0, 0.46], [1.13, 0.52], [0.5, 1.08], [0.1, 1.5], [0, 1.52]], n)]);
  const bx = 21, by = 15; put(thatch(36), straw, [[bx, by, 2.6, [2.3, 1.7, 1.25]]]); const posts = []; for (const x of [-2.4, 2.4]) for (const y of [-1.5, 1.5]) posts.push([bx + x, by + y, -0.1]); put(G.tube([[0, 0, 0], [0, 0, 2.9]], 0.09, 8), dark, posts); put(G.join([[G.box(5, 0.5, 1, 0.04), X.at(0, -1.7, 0.5).copy(), '#22a8b0'], [G.box(5.3, 0.75, 0.09, 0.03), X.at(0, -1.7, 1.06).copy(), '#e8c48c'], [G.box(4.4, 0.3, 0.06, 0.01), X.at(0, 1.1, 1.5).copy(), '#e8c48c'], [G.box(4.4, 0.3, 0.06, 0.01), X.at(0, 1.1, 2.0).copy(), '#e8c48c']]), M({ rough: 0.75 }), [[bx, by, 0]]); const jars = []; for (let i = 0; i < 18; i++) jars.push([bx - 2 + (i % 9) * 0.5, by + 1.1, i < 9 ? 1.53 : 2.03, 1, 0, ['#ff6a4d', '#ffd23f', '#2fc3b4', '#ffffff', '#c86ae0'][r() * 5 | 0]]); put(G.lathe([[0.09, 0], [0.09, 0.22], [0.04, 0.28], [0.04, 0.36], [0, 0.36]], 10), M({ rough: 0.15, clear: 0.9 }), jars); put(G.join([G.lathe([[0.2, 0.68], [0.22, 0.74], [0, 0.76]], 14), G.tube([[0, 0, 0], [0, 0, 0.7]], 0.05, 7)]), wood, [-1.8, -0.6, 0.6, 1.8].map(x => [bx + x, by - 2.6, 0]));
  Place.bulbs([[bx - 2.6, by - 1.9, 2.75, bx + 2.6, by - 1.9, 2.75]], { cols: ['#ffe2a0', '#ff9a7a', '#9ff0e0'], n: 10, sag: 0.25 });
  const board = G.shade(G.slab(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU, y = Math.sin(a); return [Math.cos(a) * 0.29 * (1 - 0.25 * y * y * (y > 0 ? 1.5 : 0.4)), y * 1.15]; }), 0.06, 0.025), (x, y) => Math.abs(x) < 0.02 ? 0.55 : Math.abs(y - 0.35) < 0.1 ? 0.7 : 1), rack = []; ['#ff6a4d', '#ffe27a', '#2fc3b4', '#ffffff', '#ff9ab8', '#4a8ff0'].forEach((c, i) => rack.push([X.at(-18.6 + i * 0.82, 13.6, 1.12).rz(0.06 * (i % 3 - 1)).rx(PI / 2 - 0.14).copy(), c])); put(board, M({ rough: 0.2, clear: 0.9 }), rack); put(G.join([[G.box(5.4, 0.1, 0.12, 0.03), X.at(-16.5, 13.8, 1.3).copy()], [G.box(0.12, 0.12, 1.5, 0.03), X.at(-19.1, 13.85, 0.7).copy()], [G.box(0.12, 0.12, 1.5, 0.03), X.at(-13.9, 13.85, 0.7).copy()]]), wood);
  const hull = G.ball(24, (x, y, z) => 1 - 0.25 * Math.max(0, z)), canoe = G.join([[hull, X.at(0, 0, 0.3).sc(2.7, 0.42, 0.36).copy(), '#e2563c'], [G.ball(20), X.at(0, 0, 0.5).sc(2.2, 0.3, 0.17).copy(), '#5a3324'], [G.ball(14), X.at(0.1, 1.5, 0.12).sc(1.7, 0.13, 0.13).copy(), '#ffe9c0'], ...[-0.9, 0.9].map(x => [G.tube([[x, -0.2, 0.55], [x, 0.8, 0.62], [x, 1.5, 0.16]], 0.05, 7), null, '#c99a62'])]); put(canoe, M({ rough: 0.4, clear: 0.5 }), [[9.6, 17.2, -0.05, 1, 0.5], [-34, 38, -0.32, 1.5, 0.3], [24, 58, -0.32, 1.8, -0.4]]);
  // huts on stilts out in the lagoon with a boardwalk to them
  const plank = [], pile = []; for (let i = 0; i < 70; i++) { const y = 17 + i * 0.62; plank.push([-27 - i * 0.12, y, 0.55, 1, 0.19]); if (i % 5 === 0) for (const q of [-0.9, 0.9]) pile.push([-27 - i * 0.12 + q, y, 0.55]); } const huts = [[-38, 44, 1.7], [-31.5, 59, 1.7], [-46, 56, 1.8], [-40, 72, 1.8], [-55, 70, 1.9], [-25, 74, 1.7]];
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 4], [1, 5]]) { const [x0, y0] = huts[a], [x1, y1] = huts[b], n = Math.hypot(x1 - x0, y1 - y0) / 0.62 | 0; for (let i = 0; i < n; i++) plank.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n), 0.55, 1, Math.atan2(y1 - y0, x1 - x0) - PI / 2]); }
  put(G.box(2.1, 0.54, 0.08, 0.01), wood, plank); put(G.tube([[0, 0, -1.6], [0, 0, 0]], 0.1, 7), dark, pile); const legs = []; for (const [x, y, s] of huts) for (const a of [-1.5, 1.5]) for (const b of [-1.3, 1.3]) legs.push([x + a * s, y + b * s, 0.5]); put(G.tube([[0, 0, -1.6], [0, 0, 0]], 0.14, 7), dark, legs);
  put(G.join([[G.box(4, 3.6, 0.14, 0.03), X.at(0, 0, 0.05).copy(), '#d8a870'], [G.box(2.6, 2.3, 1.7, 0.05), X.at(0, 0.3, 0.95).copy(), '#fff0d4'], [G.box(0.8, 0.08, 1.35, 0.02), X.at(-0.5, -0.88, 0.8).copy(), '#1f8f9c'], [G.box(0.7, 0.08, 0.6, 0.02), X.at(0.6, -0.88, 1.1).copy(), '#5a3a2a']]), M({ rough: 0.85 }), huts.map(([x, y, s]) => [x, y, 0.55, s, 0.15])); put(thatch(20), straw, huts.map(([x, y, s]) => [x, y, 0.55 + 1.75 * s, [s * 1.35, s * 1.25, s * 1.15], 0.4]));
  // tall green-topped rocks across the water, a low island behind them
  const stack = (sd, top) => G.ball(44, (x, y, z) => { const w = 1 + 0.045 * Math.sin(Math.atan2(y, x) * 13 + sd * 3 + Math.sin(z * 5) * 0.8) + 0.03 * Math.sin(Math.atan2(y, x) * 29 + z * 4) + 0.13 * Math.sin(x * 4 + sd) * Math.sin(y * 5 + sd * 2) + 0.07 * Math.sin(z * 9 + x * 6 + sd); return z > 0.55 && top ? w * 1.03 : w * (1 - 0.16 * Math.max(0, -z)); }), rock = M({ col: '#c4b2a0', rough: 0.95 }), jungle = M({ rough: 0.95, sheen: 0.5 }), far1 = [[34, 122, 9, 21], [47, 138, 12, 31], [60, 128, 8, 17], [8, 178, 14, 36], [-16, 188, 11, 24], [-70, 150, 13, 30], [-88, 142, 9, 19], [92, 160, 14, 27]];
  far1.forEach(([x, y, w, h], i) => { put(stack(i, 0), rock, [[X.at(x, y, h * 0.32).sc(w, w * 0.8, h * 0.72).copy()]]); const tufts = []; for (let j = 0; j < 58; j++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.9; tufts.push([x + Math.cos(a) * q * w, y + Math.sin(a) * q * w * 0.8, h * (0.32 + 0.72 * Math.sqrt(1 - q * q)) - 0.3, w * (0.1 + r() * 0.13), r() * 6, ['#4f9a4a', '#6ab254', '#3d8648', '#84c060'][r() * 4 | 0]]); } put(G.ball(9, (a, b, c) => 1 + 0.12 * Math.sin(a * 6 + c * 5) * Math.sin(b * 7)), jungle, tufts); });
  Place.hills(230, 330, 40, '#7fb8a8', { seed: 8, a0: 0.2, a1: 2.9, z: -1 });
  // palms that lean over the beach, sea grape at their feet, shells and stones
  Place.trees([[-14.6, 12.6, 1.75, 2.7], [-20.6, 14.4, 2, 0.6], [-24.4, 10.8, 1.8, 3.4], [14.6, 13.4, 1.8, 0.5], [17.2, 16.6, 2.05, 3.5], [26, 11.8, 1.95, 2.6], [28.4, 16.4, 2.1, 0.9], [-30.6, 13, 2.1, 0.2], [34, 13, 2, 3], [-36, 9, 2.1, 1]], 'palm', { z: -0.1, cols: ['#4fa840', '#6abb48', '#3f9444'] });
  Place.bushes([[-22, 13.2, 1.3], [-23.6, 15, 1.6], [16.2, 14.4, 1.1], [27.2, 13.6, 1.5], [25, 17.4, 1.2], [-13.2, 13.4, 0.9], [31, 15, 1.6], [-31, 11, 1.5]], { cols: ['#58a84c', '#72b850', '#4a9450', '#ff8fb0'] }); Place.rocks([[13.2, 14.6, 0.7], [-26, 17.6, 1], [31, 18.2, 1.2], [12.4, 18.8, 0.6], [-9.8, 19.6, 0.5]], { col: '#d8c4aa' });
  const shells = []; for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 60, y = r() < 0.3 ? -5.8 - r() * 5 : 12 + r() * 6; shells.push([X.at(x, y, 0.02).rz(r() * 6).rx(r() - 0.5).sc(0.5 + r() * 0.8).copy(), ['#fff0e4', '#ffc8b4', '#ffffff', '#f0b8c8'][r() * 4 | 0]]); } put(G.lathe([[0.09, 0], [0.07, 0.04], [0.03, 0.07], [0, 0.075]], 9), M({ rough: 0.35, clear: 0.5, cast: 0 }), shells);
  // an icebox and a bag by the near side, flags on the corners
  put(G.join([[G.box(0.8, 0.5, 0.42, 0.05), X.at(0, 0, 0.21).copy(), '#e8503c'], [G.box(0.84, 0.54, 0.14, 0.05), X.at(0, 0, 0.5).copy(), '#ffffff']]), M({ rough: 0.35, clear: 0.5 }), [[-3.2, 6.9, 0, 1, 0.3], [9.8, -5.9, 0, 1, -0.3]]);
  S3 = {
    ball: ball3(BR, { rough: 0.42, clear: 0.35, bump: 0.002 }, (g, w, h) => { g.fillStyle = '#fffdf4'; g.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { g.fillStyle = ['#ff6a4d', '#fffdf4', '#12a5c4', '#fffdf4', '#ffd23f', '#fffdf4'][k]; g.beginPath(); for (let i = 0; i <= 24; i++) { const v = i / 24; g.lineTo((k + 0.55 * Math.sin(v * Math.PI * 2)) * w / 6, v * h); } for (let i = 24; i >= 0; i--) { const v = i / 24; g.lineTo((k + 1 + 0.55 * Math.sin(v * Math.PI * 2)) * w / 6, v * h); } g.fill(); } g.drawImage(g.canvas, w - 60, 0, 60, h, 0, 0, 0, 0); g.strokeStyle = 'rgba(60,50,70,.5)'; g.lineWidth = 4; for (let k = -1; k <= 6; k++) { g.beginPath(); for (let i = 0; i <= 24; i++) { const v = i / 24; g.lineTo((k + 0.55 * Math.sin(v * Math.PI * 2)) * w / 6, v * h); } g.stroke(); } }),
    tr: trail3(14), flag: S.mesh(G.grid(0.7, 0.45, 8, 4)), cloth: M({ rough: 0.8, two: 1, sway: 0.05 }), gull: S.mesh(G.poly([[0, -0.12], [1, 0.05], [0, 0.12]], 0, 1)), wing: M({ col: '#ffffff', rough: 0.8, two: 1, cast: 0 }),
  };
}

// ---------- where everybody and the ball are across the court. The ball travels from the lane it was struck in to the lane of whoever takes it next
const HOME = [-1.35, 1.45, 1.35, -1.45];
const Lanes = {
  y: HOME.slice(), v: [0, 0, 0, 0], ball: 0, d0: 0, d1: 0, t0: 0, T: 1, key: '', n: 0,
  set(M) { for (let i = 0; i < 4; i++) { this.y[i] = HOME[i]; this.v[i] = 0; } this.key = ''; this.ball = this.d0 = this.d1 = 0; },
  step(M, dt) {
    const b = M.ball, key = M.phase === 'serve' ? -1 : M.rallyTouches * 2 + (b.live ? 0 : 1);
    if (M.phase === 'serve') { this.ball = this.d1 = this.d0 = this.y[M.sv.team * 2 + M.sv.i]; this.key = key; }
    else if (key !== this.key) {
      this.key = key; this.d0 = this.ball; this.t0 = M.t; const t = tDown(b, 1), q = Math.sin(++this.n * 12.9898 + M.rallyTouches * 4.1) * 43758.5453, u = q - Math.floor(q), lx = b.x + b.vx * (t < Infinity ? t : 0.4), P = M.lastP; this.T = t < Infinity ? Math.max(0.12, t) : 0.5;
      if (P && lx * side(P.team) > 0 && M.touches < 3) this.d1 = lerp(this.y[P.team * 2 + 1 - P.i], this.d0, 0.45) + (u - 0.5); else this.d1 = (u - 0.5) * 5.2;
      this.d1 = clamp(this.d1, this.d0 - this.T * 3.4, this.d0 + this.T * 3.4);
    } else this.ball = lerp(this.d0, this.d1, Math.min(1.5, (M.t - this.t0) / this.T));
    this.ball = clamp(this.ball, -DEPTH - 1, DEPTH + 1);
    for (let i = 0; i < 4; i++) {
      const t = i >> 1, P = M.p[i], pl = M.plan[t], mate = this.y[t * 2 + 1 - (i & 1)]; let w = HOME[i];
      if (M.phase === 'rally') { if (pl && pl.p === P) w = this.d1; else if (pl) w = Math.abs(this.d1 - HOME[i]) < 1.5 ? this.d1 + (this.d1 > 0 ? -2 : 2) : HOME[i]; else if (Math.abs(P.x) < 1.6) w = lerp(HOME[i], this.d1, 0.7); }
      if (P.air || P.down > 0) w = this.y[i] + this.v[i] * 0.1; if (dt) { const a = clamp((w - this.y[i]) * 26 - this.v[i] * 8.5, -16, 16); this.v[i] = clamp(this.v[i] + a * dt, -3.8, 3.8); this.y[i] += this.v[i] * dt; }
      if (Math.abs(P.x - M.p[i ^ 1].x) < 0.7 && Math.abs(this.y[i] - mate) < 0.7 && dt) this.y[i] += Math.sign(this.y[i] - mate || 1) * dt * 0.8;
    }
  },
};

// ---------- people: the shared jointed figures, turned a little towards the viewer. Poses here are ten angles (radians
// from straight down, positive towards the way the player faces), near side first, and are spread over the two sides of the body when used:
// torso lean, near thigh, near shin, far thigh, far shin, near upper arm, near forearm, far upper arm, far forearm, and a hop (m)
const POSES = {
  idle: [0.18, 0.55, -0.15, 0.25, -0.3, 0.75, 1.3, 0.55, 1.1, 0],
  ready: [0.32, 0.75, -0.25, 0.45, -0.4, 1.0, 1.25, 0.9, 1.15, 0],
  bump: [0.38, 0.85, -0.25, 0.55, -0.4, 1.12, 1.22, 1.05, 1.15, 0],
  set: [-0.06, 0.3, -0.1, 0.1, -0.2, 2.55, 3.25, 2.45, 3.1, 0],
  wind: [-0.28, 0.75, -0.55, 0.25, -0.75, 3.5, 4.3, 2.3, 2.5, 0],
  swing: [0.35, 0.5, -0.4, 0.15, -0.6, 1.55, 1.4, 0.7, 0.5, 0],
  block: [0, 0.08, -0.02, -0.05, -0.1, 3.1, 3.12, 3.02, 3.05, 0],
  serve: [0.1, 0.35, -0.05, 0.05, -0.2, -0.25, -0.1, 1.35, 1.65, 0],
  charge: [-0.15, 0.4, -0.05, 0.05, -0.25, 3.55, 4.35, 2.9, 3.0, 0],
  cheer: [-0.05, 0.25, -0.05, 0.02, -0.15, 2.7, 2.95, 2.6, 2.85, 0.12],
  sad: [0.62, 0.7, -0.1, 0.45, -0.2, 0.55, 0.3, 0.5, 0.25, 0],
  dive: [0.1, -0.25, -0.5, 0.05, -0.15, 2.6, 2.75, 2.5, 2.8, 0],
};
for (const k in POSES) {   // as the kit's twenty numbers, for facing right and facing left. Both arms go to the middle for a dig, and out a little otherwise
  const p = POSES[k], up = k === 'bump' ? 0.02 : 0.14, fo = k === 'bump' ? -0.42 : k === 'set' ? -0.12 : 0.06, tw = k === 'wind' || k === 'charge' ? -0.4 : k === 'swing' ? 0.45 : 0;
  const near = [p[1], 0.14, p[2], p[5], up, p[6], fo], far = [p[3], 0.14, p[4], p[7], up, p[8], fo], of = (l, r, t) => Float32Array.from([p[0], 0, t, l[0], l[1], l[2], r[0], r[1], r[2], l[3], l[4], l[5], l[6], r[3], r[4], r[5], r[6], 0, 0, p[9]]);
  POSES[k] = [of(far, near, tw), of(near, far, -tw)];
}
const FIG = LOOK.map((L, i) => { const c = TEAM_COL[i >> 1][i & 1], f = Art.person({ skin: L.skin, hair: L.hair, style: L.style, glasses: L.glasses }, { shirt: c, arm: L.skin, shorts: i < 2 ? '#fff4e0' : '#17496a', sock: L.skin, shoe: L.skin, trim: i < 2 ? '#fff6e0' : '#d8fff4', cap: '#fff4e0', num: L.num, numCol: '#fff', sleeve: 0.12, pat: i & 1 ? 'sash' : 'hoops', second: TEAM_COL[i >> 1][1 - (i & 1)] }, 1.08); f.side = 1; return f; });
function wantPose(M, P) {
  const A = P.anim, dead = M.phase === 'point' || M.phase === 'setend' || M.phase === 'over';
  if (P.down > 0 && A === 'dive') return POSES.dive;
  if (dead) return M.lastWin === P.team ? POSES.cheer : POSES.sad;
  if (A === 'bump' || A === 'set' || A === 'block') return POSES[A];
  if (A === 'spike') return P.at < 0.1 && P.air ? POSES.wind : POSES.swing;
  if (A === 'jump') return P.air && P.vy < 0.6 ? POSES.swing : P.jumpAt > 0 ? POSES.ready : POSES.wind;
  if (A === 'serve') return P.charge >= 0 ? POSES.charge : POSES.serve;
  return P.ready > 0 || M.phase === 'rally' ? POSES.ready : POSES.idle;
}
function stepPoses(M, dt, a) {
  const b = M.ball, over = M.phase === 'point' || M.phase === 'setend' || M.phase === 'over'; Lanes.step(M, dt >= 1 ? 0 : dt);
  for (const P of M.p) {
    const n = P.team * 2 + P.i, f = FIG[n], A = P.anim, ly = Lanes.v[n], v = Math.hypot(P.vx, ly), dive = A === 'dive' && P.down > 0, s = P.face || (P.team ? -1 : 1), q = clamp(ly * 0.3, -0.35, 0.9), w = s > 0 ? -0.45 + q : Math.PI + 0.45 - q, k = Math.min(1, dt * 11);
    f.x = lerp(P.ox, P.x, a); f.y = Lanes.y[n]; f.z = lerp(P.oy, P.y, a); let d = w - f.h; d -= Math.round(d / TAU) * TAU; if (dt > 0.5) f.h = w; else f.h += (Math.abs(d) > 3 ? -3 : d) * k;   // turns towards the viewer
    f.tilt += ((dive ? 1.32 : 0) - f.tilt) * (dt > 0.5 ? 1 : Math.min(1, dt * 11)); if (f.tilt < 0.02) f.tilt = 0; f.z += f.tilt * 0.12; f.x -= s * f.tilt * 0.55;
    f.run = P.air || dive ? 0 : clamp((v - 0.35) / 2.5, 0, 1); f.phase += v * dt * 2; f.hold = A !== 'run' && A !== 'idle'; f.ex = b.x; f.ey = Lanes.ball; f.pose = wantPose(M, P)[s > 0 ? 0 : 1];
    f.mood = over ? (M.lastWin === P.team ? 1 : 3) : A === 'spike' || dive || A === 'block' || P.charge >= 0 ? 2 : 0; Art.solve(f, dt, A === 'spike' || A === 'bump' ? 30 : 15); Cast.draw(f);
  }
}

// ---------- the frame
function camera(M, dt, snap) {
  const b = M.ball, tall = H > W, over = M.phase === 'point' || M.phase === 'setend' || M.phase === 'over', fov = 30, pitch = tall ? 0.42 : 0.17, d = Math.max(Eye.dist(tall ? 13.5 : 21.4, 9, pitch, fov), 19);
  if (UI.screen === 'title') { const t = Eye.t * 0.12; Eye.shot({ x: 1.4 + Math.sin(t) * 0.8, y: 0.5, z: tall ? 3.4 : 2.4, d: tall ? 17 : 12.5, pitch: 0.1 + 0.03 * Math.sin(t * 1.3), yaw: 0.34 + 0.16 * Math.sin(t * 0.8), fov: 42, ease: 1.1, sx: tall ? 0 : 0.18, sy: tall ? 0.1 : -0.04 }, dt || 0.001, snap); return; }
  const hi = clamp(b.y - 5, 0, 3) * 0.25;
  Eye.shot({ x: clamp(b.x * (tall ? 0.6 : 0.13), -5, 5), y: 0, z: (tall ? 2 : 3.05) + hi, d: over ? d * 0.9 : d + hi * 2, pitch, yaw: clamp(-b.x * 0.008, -0.07, 0.07) + 0.05, fov, ease: 2.4, slow: 1.8, sy: tall ? -0.12 : 0 }, dt, snap);
}
const GULL = [[-20, 60, 17, 0], [-17, 63, 18.4, 1.3], [26, 74, 21, 2.2], [30, 70, 20, 4]], FLAGS = [[-COURT - 2.4, DEPTH + 1.6, '#ff6a4d'], [COURT + 2.4, DEPTH + 1.6, '#12a5c4']];
function drawView(M, a, dt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (!M || !S3 || !Stage.ready) return;
  const S = Stage; S.blur = UI.screen && UI.screen !== 'title' ? 0.8 : 0; Cast.ready(); if (Game.fresh) Lanes.set(M); stepPoses(M, Game.fresh ? 1 : dt, a); camera(M, dt, Game.fresh); Game.fresh = false;
  const b = M.ball, x = lerp(b.ox, b.x, a), z = Math.max(BR, lerp(b.oy, b.y, a)), y = Lanes.ball, over = M.phase === 'point' || M.phase === 'setend' || M.phase === 'over'; S.cheer = over ? 1 : Math.max(0, S.cheer - (dt || 0) * 0.7);
  S3.ball.draw(x, y, z, dt, true); if (b.hard && b.live) { if (dt) S3.tr.add(x, y, z); S3.tr.draw(0.3, '#fff6d8', 0.55); } else S3.tr.clear();
  // where the ball comes down: a ring in the colour of the court it lands in, white and thin when it is going out. It closes as the ball falls
  if (SETTINGS.marker && b.live && M.phase === 'rally') { const t = tDown(b, BALL_R), lx = b.x + b.vx * t; if (t < Infinity && t > 0.05) { const inC = Math.abs(lx) <= COURT, col = inC ? (lx < 0 ? TEAM_COL[0][0] : TEAM_COL[1][0]) : '#ffffff', ly = clamp(lerp(Lanes.d0, Lanes.d1, Math.min(1.5, (M.t + t - Lanes.t0) / Lanes.T)), -DEPTH, DEPTH); S.ring(lx, ly, 0.04, 0.42, inC ? 0.1 : 0.04, col, 0.95); S.ring(lx, ly, 0.04, 0.42 + Math.min(1.6, t) * 0.8, 0.035, '#ffffff', 0.7); } }
  for (const c of M.ctl) { const P = c.cur; if (P) S.ring(lerp(P.ox, P.x, a), Lanes.y[P.team * 2 + P.i], 0.035, 0.5, 0.07, c.n === 1 ? '#ffd23f' : '#7cf25a', 0.95); }
  const t = Eye.t; for (const [gx, gy, gz, p] of GULL) { const u = gx + Math.sin(t * 0.12 + p) * 14, h = gz + Math.sin(t * 0.3 + p) * 1.2, w = Math.sin(t * 5 + p * 3) * 0.45; for (const s of [-1, 1]) { X.at(u, gy, h).ry(s > 0 ? -w : Math.PI + w).sc(1.1); S.putX(S3.gull, S3.wing); } }
  for (let q of FLAGS) { X.at(q[0] + 0.36, q[1], 1.55).rx(Math.PI / 2).ry(Math.sin(t * 3 + q[0]) * 0.18); S.putX(S3.flag, S3.cloth, q[2]); }
  Fx.draw3();
}

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// ---------- HUD (CSS pixels): a broadcast scoreboard, markers over the people's players, the serve meter and banners
function txt(s, x, y, size, col, align = 'left', italic = true, w = 800) {
  ctx.font = `${italic ? 'italic ' : ''}${w} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(12,6,28,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function plain(s, x, y, size, col, al, w) { ctx.font = `${w} ${size}px ${FONT}`; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); }
function banner(text, sub, age, col, alpha = 1) {
  const sc = 1 + Math.max(0, 0.22 - age) * 1.8;
  ctx.save(); ctx.globalAlpha = clamp(age * 6, 0, 1) * alpha; ctx.translate(W / 2, H * 0.34); ctx.scale(sc, sc); ctx.rotate(-0.04);
  const fs = Math.min(96, W / Math.max(5, text.length) * 1.3);
  ctx.font = `italic 900 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,10,40,0.55)'; ctx.fillText(text, fs * 0.06, fs * 0.08);
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#1a0e24'; ctx.strokeText(text, 0, 0); ctx.fillStyle = col; ctx.fillText(text, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillText(text, 0, -fs * 0.04);
  ctx.fillStyle = col; ctx.globalAlpha *= 0.85; ctx.fillText(text, 0, fs * 0.01);
  ctx.globalAlpha = clamp(age * 6, 0, 1) * alpha;
  if (sub) txt(sub, 0, fs * 0.72, Math.max(15, fs * 0.28), '#fff', 'center', false, 700);
  ctx.restore();
}
function prompt(text, y) {
  let fs = W < 600 ? 13 : 15; ctx.font = `700 ${fs}px ${FONT}`;
  const tw = ctx.measureText(text).width; if (tw > W - 48) { fs = Math.max(9, fs * (W - 48) / tw); ctx.font = `700 ${fs}px ${FONT}`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(16,10,34,0.82)'; rr(W / 2 - w / 2, y - 16, w, 32, 16); ctx.fill(); ctx.fillStyle = '#f4f1ff'; ctx.fillText(text, W / 2, y);
}
const NUM = Array.from({ length: 100 }, (_, i) => String(i));
function hud(G) {
  const M = G.m, u = clamp(Math.min(W, H) / 22, 12, 22);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // markers over the people's players
  for (const c of M.ctl) {
    const P = c.cur; if (!P) continue;
    proj(lerp(P.ox, P.x, G.st.alpha), lerp(P.oy, P.y, G.st.alpha) + 2.45, Lanes.y[P.team * 2 + P.i]);
    const col = c.n === 1 ? '#ffd23f' : '#7cf25a', y = PY - Math.abs(Math.sin(M.t * 5)) * u * 0.2;
    ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PX - u * 0.42, y - u * 0.55); ctx.lineTo(PX + u * 0.42, y - u * 0.55); ctx.lineTo(PX, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (M.ctl.length > 1) txt(c.n === 1 ? 'P1' : 'P2', PX, y - u * 1.05, u * 0.75, col, 'center');
  }
  // the serve power bar while a person holds the button
  const sv = M.sv;
  if (M.phase === 'serve' && sv.human && sv.charge >= 0) {
    proj(sv.x, 2.7, Lanes.y[sv.team * 2 + sv.i]);
    const x = PX + (sv.team ? -u * 1.6 : u * 0.8), y = PY, h = u * 4;
    ctx.fillStyle = 'rgba(16,10,34,0.8)'; rr(x - 3, y - h - 3, u * 0.8 + 6, h + 6, 7); ctx.fill();
    ctx.fillStyle = sv.charge > 0.8 ? '#ff5a5a' : sv.charge > 0.5 ? '#ffd23f' : '#7cf25a'; rr(x, y - h * sv.charge, u * 0.8, h * sv.charge, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y - h * 0.8, u * 0.8, 2);
  }
  // the scoreboard: a cream plank with the pair's names, the score on their colour, the server's ball, sets as pips
  // on a narrow screen the board drops below the pause button
  const narrow = W < 560, cx = W / 2, top = narrow ? 66 : Math.max(10, H * 0.02), sw = u * 2.5, pw = Math.min(W / 2 - sw - 14, u * 9), ph = u * 2.5;
  ctx.fillStyle = 'rgba(18,56,74,.28)'; rr(cx - pw - sw - 5, top + 3, (pw + sw) * 2 + 10, ph + 5, ph / 2 + 5); ctx.fill(); ctx.fillStyle = CREAM; rr(cx - pw - sw - 5, top - 3, (pw + sw) * 2 + 10, ph + 6, ph / 2 + 3); ctx.fill();
  for (let t = 0; t < 2; t++) {
    const x = t ? cx + sw : cx - sw - pw, al = t ? 'left' : 'right', nx = t ? x + u * 0.7 : x + pw - u * 0.7;
    plain(G.names[t], nx, top + ph * 0.36, u * 0.84, INK, al, 900); plain(LOOK[t * 2].name + ' · ' + LOOK[t * 2 + 1].name, nx, top + ph * 0.74, u * 0.56, 'rgba(18,56,74,.72)', al, 600);
    const sx0 = t ? cx + 2 : cx - sw + 1; ctx.fillStyle = TEAM_COL[t][0]; rr(sx0, top + 1, sw - 3, ph - 2, u * 0.5); ctx.fill(); plain(NUM[Math.min(99, M.score[t])], sx0 + sw / 2 - 1.5, top + ph * 0.53, u * 1.6, '#fff', 'center', 900);
    if (M.serveTeam === t && M.phase !== 'over') { const bx = t ? x + pw - u * 0.75 : x + u * 0.75; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, top + ph / 2, u * 0.3, 0, TAU); ctx.fill(); ctx.stroke(); }
    if (M.len.sets > 1) for (let s = 0; s < M.len.sets; s++) { ctx.fillStyle = s < M.sets[t] ? '#ffd23f' : 'rgba(18,56,74,.35)'; ctx.beginPath(); ctx.arc(sx0 + sw / 2 + (s - (M.len.sets - 1) / 2) * u * 0.6, top + ph + u * 0.6, u * 0.19, 0, TAU); ctx.fill(); }
  }
  // the touches used by the team with the ball, as three dots under its plate
  if (M.phase === 'rally' && M.lastTeam >= 0 && M.lastKind !== 'serve' && M.touches > 0) {
    const t = M.lastTeam, y = top + ph + u * 0.55;
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < M.touches ? TEAM_COL[t][0] : 'rgba(16,10,34,0.45)'; ctx.beginPath(); ctx.arc(cx + (t ? 1 : -1) * (sw + u * 0.6 + i * u * 0.6), y, u * 0.2, 0, TAU); ctx.fill(); }
  }
  if (M.phase === 'serve') {
    const t0 = M.pointFor(0), t1 = M.pointFor(1), w = t0 ? 0 : t1 ? 1 : -1;
    if (w >= 0) txt((w ? t1 : t0).toUpperCase() + ' · ' + G.names[w], cx, top + ph + u * 1.2, u * 0.7, '#ffd23f', 'center');
  }
  if (G.banner) banner(G.banner.text, G.banner.sub, G.banner.age, G.banner.col, clamp((G.banner.dur - G.banner.age) * 3, 0, 1));
  if (G.help && G.helpT > 0) prompt(G.help, top + ph + u * 2.6);
  const S = Input.stick;
  if (S.on) {
    const rad = stickR();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, rad, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(S.ox + clamp(S.x, -1, 1) * rad, S.oy, rad * 0.42, 0, TAU); ctx.fill();
  }
}
const stickR = () => clamp(Math.min(W, H) * 0.12, 40, 80);
