// world/src/map.js: the island as data: the coast, streets, every place to play, trees and street furniture, and what is solid.
// Metres; x runs east, y runs south (towards the camera), z up. Pure data and maths, so the logic test runs it in Node.
const X0 = -16, Y0 = -8, X1 = 238, Y1 = 170, GW = X1 - X0, GH = Y1 - Y0;   // the whole picture, and the 1 m grid over it
const PIER = [106, 138, 114, 158], PIER2 = [101, 152, 119, 162];
const PLAZA = { x: 110, y: 82, r: 13 };

// district names, first match wins: [name, x0, y0, x1, y1, one line about it]
const DISTRICTS = [
  ['The Pier', 98, 138, 122, 170, 'The end of the land'],
  ['Central Plaza', 96, 60, 124, 99, 'The middle of everything'],
  ['Hotel Green', 98, -8, 122, 60, 'A lawn, a goal and a grand hotel'],
  ['Snow Peak', -16, -8, 98, 58, 'Skis, stones and skates'],
  ['Stadium Park', 122, -8, 238, 58, 'Big crowds, big games'],
  ['Old Town', -16, 58, 96, 92, 'Clubs, books and quiet corners'],
  ['Arcade Street', 124, 58, 238, 92, 'Neon by day and night'],
  ['Motor Park', 173, 92, 238, 170, 'Mind the tyres'],
  ['The Gardens', -16, 92, 98, 120, 'Pines, putting greens and a dojo'],
  ['Showtown', 122, 92, 173, 120, 'Studios and street courts'],
  ['The Beach', -16, 92, 238, 170, 'Sand in everything'],
];
const districtAt = (x, y) => { for (let i = 0; i < DISTRICTS.length; i++) { const d = DISTRICTS[i]; if (x >= d[1] && y >= d[2] && x < d[3] && y < d[4]) return i; } return DISTRICTS.length - 1; };

// the places. x: the middle, y: the front (south) edge, w, d: size on the ground, h: how tall. dx: the door along the front.
// open: a pitch, not a building. north: the gate is on the far side, by the boardwalk
const V = (id, name, sub, x, y, w, d, h, o) => Object.assign({ id, name, sub, x, y, w, d, h, dx: 0, href: id + '/index.html' }, o);
const VENUES = [
  V('skiing', 'Skiing', 'Parallel slalom, side by side', 25, 40, 26, 17, 17, { dx: -8.5 }),
  V('curling', 'Curling', 'Slide a stone, then sweep like mad', 61, 40.5, 15, 9, 7),
  V('icehockey', 'Ice Hockey', 'Body checks and big saves at night', 84, 40, 20, 11, 10),
  V('sevens-rush', 'Soccer', 'Seven a side at the old brick ground', 134, 40, 23, 15, 9),
  V('football', 'American Football', 'Call a play and run it in', 160, 40.5, 22, 15, 9),
  V('athletics', 'Athletics', 'Four events in a marble stadium', 195, 40, 28, 17, 6, { open: 1 }),
  V('tabletennis', 'Table Tennis', 'Spin and quick hands in the brick loft', 15, 74, 13, 9, 7),
  V('badminton', 'Badminton', 'Smashes and drops in the market hall', 31.5, 73, 13.5, 9, 7.5, { href: 'courts/index.html?sport=badminton' }),
  V('wikirace', 'Wiki Race', 'From article to article, by links', 57.5, 74, 15, 9, 8),
  V('chess', 'Chess', 'A quiet game in the palm house', 73.5, 73.5, 11.5, 9, 8),
  V('pool', 'Pool', 'Eight-ball and nine-ball at the pub', 88, 74, 12, 9, 7),
  V('bowling', 'Bowling', 'Ten pins and a ball that really hooks', 132.5, 74, 17, 10, 7),
  V('pinball', 'Pinball', 'Two tables in a fifties diner', 149, 73.5, 12, 9, 7.5),
  V('airhockey', 'Air Hockey', 'Fast pucks on a glowing table', 164, 74, 13, 9, 6.5),
  V('bumper', 'Bumper Cars', 'Knock everyone into the ball pit', 195, 74, 20, 11, 7),
  V('discgolf', 'Disc Golf', 'Nine holes through the pine forest', 24, 109, 26, 16, 4, { open: 1 }),
  V('golf', 'Mini Golf', 'Nine holes in a toy garden', 57.5, 109, 17, 13, 6, { open: 1 }),
  V('sumo', 'Sumo', 'Shove, dodge and throw at the shrine', 75, 108.5, 13, 9, 8),
  V('tennis', 'Tennis', 'Grass, clay or hard, at the garden club', 92, 109, 15, 13, 4, { open: 1, href: 'courts/index.html?sport=tennis' }),
  V('wordbomb', 'Word Bomb', 'Type a word before it goes off', 129.5, 109, 15, 10, 7.5),
  V('dodgeball', 'Dodgeball', 'Four red balls on a city roof', 146.5, 108.5, 14, 10, 7),
  V('basketball', 'Basketball', 'Three on three beside the sea', 163, 109, 15, 12, 5, { open: 1 }),
  V('racing', 'Racing', 'Old racing cars around the harbour', 196, 109, 29, 18, 5, { open: 1 }),
  V('frisbee', 'Ultimate Frisbee', 'Pass it up the field by the lake', 35, 137, 25, 12.5, 3, { open: 1, north: 1 }),
  V('volleyball', 'Volleyball', 'Two against two by the lagoon', 70, 137, 17, 11.5, 3, { open: 1, north: 1 }),
  V('waterslides', 'Water Slides', 'Down the volcano in a rubber ring', 146, 139, 24, 13.5, 11, { open: 1, north: 1, dx: -8.5 }),
  V('carfootball', 'Car Football', 'Buggies and a giant beach ball', 192, 137, 24, 14, 4, { open: 1, north: 1 }),
];
const HOTEL = V('hotel', 'Grand Hotel', 'Change your look', 110, 38, 23, 10, 15);
const PLACES = [...VENUES, HOTEL];
for (const v of PLACES) { v.gx = v.x + v.dx; v.gy = v.north ? v.y - v.d - 0.5 : v.y + 0.5; v.out = v.north ? -1 : 1; }   // the door mat, and the way out of it
const venue = id => PLACES.find(v => v.id === id);

// ---------- lines
function spline(p, closed, step = 1.2) {   // Catmull-Rom through p, about a point per step metres: [x0, y0, x1, y1...]
  const n = p.length, o = [], at = i => p[closed ? (i + n) % n : i < 0 ? 0 : i >= n ? n - 1 : i], m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < k; j++) { const t = j / k, u = t * t, w = u * t, f = q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * w); o.push(f(0), f(1)); }
  }
  if (!closed) o.push(p[n - 1][0], p[n - 1][1]); return o;
}
const COAST = spline([[4, 28], [-3, 50], [0, 72], [-6, 92], [0, 113], [9, 131], [30, 144], [56, 142], [80, 148], [100, 144.5], [121, 144.5], [142, 149], [168, 143.5], [190, 149], [212, 142], [223, 118], [219, 96], [227, 74], [220, 52], [224, 30], [210, 13], [180, 8], [150, 11], [110, 5], [70, 8], [36, 5], [14, 11]], true);
const GRASS = spline([[9, 30], [3, 50], [5, 72], [0, 92], [6, 110], [18, 121.5], [60, 121], [110, 121.5], [150, 121], [169, 121.5], [176, 128], [178, 140], [192, 142.5], [208, 137], [217, 117], [213, 96], [221, 74], [214, 52], [217, 31], [206, 18], [180, 13], [150, 16], [110, 10], [70, 13], [36, 10], [17, 15]], true);
const SNOW = spline([[9, 30], [3, 48], [10, 57], [30, 55], [52, 56.5], [74, 54.5], [92, 56], [98, 42], [96, 24], [84, 13], [60, 11], [36, 10], [17, 15]], true);

// streets: {p: points, w: width, k: what they are made of}
const line = (k, w, ...p) => ({ k, w, p: spline(p) });
const STREETS = [
  line('stone', 5.6, [12, 48], [44, 49.5], [78, 47], [110, 48.5], [142, 47], [176, 49.5], [211, 48]),
  line('stone', 4.6, [44, 49.5], [42.6, 64], [43.6, 81], [45, 98], [43.6, 117.5]),
  line('stone', 4.6, [176, 49.5], [177.4, 66], [176.4, 81], [174.6, 98], [176, 117.5]),
  line('cobble', 7, [9, 81.5], [43.6, 81], [74, 83], [100, 82]),
  line('neon', 7.4, [120, 82], [148, 80.6], [176.4, 82], [213, 81]),
  line('wood', 6, [10, 116.5], [43.6, 117.5], [80, 116], [110, 117], [142, 116], [176, 117.5], [213, 115]),
  line('stone', 7, [110, 40], [110, 70]),
  line('stone', 7, [110, 94], [110, 117]),
  line('wood', 7, [110, 117], [110, 139]),
];
// a short path from every door to its street
function near(x, y, only) { let b = null, bd = 1e9; for (const s of STREETS) { if (only && !only(s)) continue; const p = s.p; for (let i = 0; i < p.length; i += 2) { const d = (p[i] - x) ** 2 + (p[i + 1] - y) ** 2; if (d < bd) { bd = d; b = [p[i], p[i + 1]]; } } } return { p: b, d: Math.sqrt(bd) }; }
const SPURS = PLACES.map(v => { const n = near(v.gx, v.gy + v.out * 3, s => Math.abs(s.p[s.p.length - 1] - s.p[1]) < 6); return { k: 'spur', w: v.id === 'hotel' ? 6 : 3.4, p: spline([[v.gx, v.gy - v.out * 0.6], [v.gx, v.gy + v.out * 2], [n.p[0] + (v.gx - n.p[0]) * 0.8, n.p[1]]]), v }; });
const PATHS = [...SPURS, ...STREETS];
const pathDist = (x, y) => { let m = 1e9; for (const s of PATHS) { const p = s.p; for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - x, p[i + 1] - y) - s.w / 2; if (d < m) m = d; } } return Math.min(m, Math.hypot(x - PLAZA.x, y - PLAZA.y) - PLAZA.r); };

// ---------- how far inside the coast each metre is (negative: out at sea), from the coast polygon
function inside(p, x, y) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }
const SHORE = new Float32Array(GW * GH);
(() => {
  for (let j = 0; j < GH; j++) {   // scan lines, then a two-pass distance transform on both sides
    const y = Y0 + j + 0.5, xs = []; for (let i = 0, q = COAST.length - 2; i < COAST.length; q = i, i += 2) if (COAST[i + 1] > y !== COAST[q + 1] > y) xs.push((COAST[q] - COAST[i]) * (y - COAST[i + 1]) / (COAST[q + 1] - COAST[i + 1]) + COAST[i]);
    xs.sort((a, b) => a - b); for (let i = 0; i < GW; i++) { const x = X0 + i + 0.5; let c = 0; for (const q of xs) if (q < x) c ^= 1; SHORE[j * GW + i] = c ? 99 : -99; }
  }
  const S = SHORE, one = sg => { const D = new Float32Array(GW * GH), R = Math.SQRT2; for (let i = 0; i < D.length; i++) D[i] = S[i] * sg > 0 ? 99 : 0; const g = (i, j) => i < 0 || j < 0 || i >= GW || j >= GH ? 99 : D[j * GW + i];
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) D[j * GW + i] = Math.min(g(i, j), g(i - 1, j) + 1, g(i, j - 1) + 1, g(i - 1, j - 1) + R, g(i + 1, j - 1) + R);
    for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) D[j * GW + i] = Math.min(g(i, j), g(i + 1, j) + 1, g(i, j + 1) + 1, g(i + 1, j + 1) + R, g(i - 1, j + 1) + R); return D; };
  const a = one(1), b = one(-1); for (let i = 0; i < S.length; i++) S[i] = a[i] ? a[i] - 0.5 : 0.5 - b[i];
})();
function shore(x, y) { const u = Math.min(GW - 1.001, Math.max(0, x - X0 - 0.5)), v = Math.min(GH - 1.001, Math.max(0, y - Y0 - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * GW + i, S = SHORE; return (S[o] * (1 - a) + S[o + 1] * a) * (1 - b) + (S[o + GW] * (1 - a) + S[o + GW + 1] * a) * b; }
const inBox = (r, x, y, m = 0) => x > r[0] + m && y > r[1] + m && x < r[2] - m && y < r[3] - m;
const onPier = (x, y, m = 0) => inBox(PIER, x, y, m) || inBox(PIER2, x, y, m) || (y >= 136 && y < 140 && x > PIER[0] + m && x < PIER[2] - m) || (y > 149 && y < 158 && x > PIER[0] + m && x < PIER[2] - m);

// ---------- trees and street furniture. r: how solid (0: walk through). v: which of the sprites
const PROPS = [], GOAL = { x: 102.6, y: 62.5, w: 3.4 };   // the goal on the hotel green faces the lawn to its south
const BALLS_AT = [[103.5, 67.2, 0], [116.5, 57.5, 1], [57, 130, 2], [168, 94.6, 3], [120, 131, 2]];   // [x, y, kind] balls to kick
// the twelve lost balls: [x, y, kind, where to look]
const LOST = [
  [88, 25, 0, 'Behind the ice rink, where the snow is deep'], [6, 60, 4, 'On the western shore, past the end of Old Town'],
  [95.5, 66.5, 5, 'Squeezed in beside the pool hall'], [51.5, 91, 1, 'North of the mini golf, among the flowers'],
  [142, 67, 6, 'Between the bowling pins and the pinball lights'], [181.5, 20, 0, 'Beyond the far corner of the running track'],
  [212.5, 90, 7, 'East of the bumper cars, by the sea'], [137.6, 101, 3, 'In the alley between two shows'],
  [17.5, 133, 2, 'At the quiet end of the beach'], [116.8, 159.5, 5, 'As far down the pier as you can go'],
  [176, 143.5, 6, 'On the sand behind the giant ball'], [97.4, 20, 7, 'In the trees behind the Grand Hotel'],
];
(() => {
  let s = 4241; const r = () => (s = s * 16807 % 2147483647) / 2147483647, add = (k, x, y, v = 0, rad = 0) => PROPS.push({ k, x, y, v, r: rad });
  const clear = (x, y, m) => { for (const v of PLACES) if (Math.abs(x - v.x) < v.w / 2 + m && y > v.y - v.d - m && y < v.y + m) return false; for (const L of LOST) if (Math.hypot(L[0] - x, L[1] - y) < 2.2) return false; return true; };
  const free = (x, y, m) => PROPS.every(p => Math.abs(p.x - x) > m || Math.abs(p.y - y) > m || Math.hypot(p.x - x, p.y - y) > m);
  // lamps down both sides of the streets, then benches between them
  for (const st of STREETS) { let run = 6, side = 1; const p = st.p; for (let i = 2; i < p.length - 2; i += 2) { const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], l = Math.hypot(dx, dy); run += l; if (run < 8.5) continue; const o = (st.w / 2 + 0.7) * side, x = p[i] - dy / l * o, y = p[i + 1] + dx / l * o; side = -side; if (pathDist(x, y) < 0.35 || !clear(x, y, 1) || !free(x, y, 3) || shore(x, y) < 2) continue; run = 0; add('lamp', x, y, st.k === 'neon' ? 1 : st.k === 'wood' ? 2 : 0, 0.22); } }
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) * Math.PI / 6; if (Math.abs(Math.cos(a)) < 0.9 && Math.abs(Math.sin(a)) < 0.9) add(i % 2 ? 'bench' : 'planter', PLAZA.x + Math.cos(a) * 11.2, PLAZA.y + Math.sin(a) * 11.2, i % 3, 0.7); }
  for (const [x, y] of [[66, 78.4], [80.5, 78.3], [24, 77.6], [140, 77.5], [157, 77.4], [184, 77.5], [66, 113.3], [84, 112.6], [138, 112.7], [154.6, 112.6], [72.5, 43.5], [147.5, 43.8], [51, 44.6]]) add('bench', x, y, (x | 0) % 3, 0.7);
  for (const v of VENUES) if (!v.open && v.id !== 'skiing') for (const e of [-1, 1]) { const x = v.gx + e * (v.w * 0.32), y = v.y + 1.1; if (free(x, y, 1.6)) add('planter', x, y, (v.x | 0) % 3, 0.5); }
  add('stall', 100.6, 111.6, 0, 1.3); add('stall', 119.8, 112.4, 1, 1.3); add('stall', 103, 155, 2, 1.2); add('sign', 121.6, 90.8, 0, 0.3); add('sign', 98.4, 73.4, 1, 0.3);
  // the beach: parasols with towels, a lifeguard's chair, boats
  for (const [x, y] of [[52.5, 128.5], [54.5, 136], [84, 129], [89, 135.5], [96.5, 130], [94, 140], [126, 128.5], [129.5, 136.5], [125, 141.5], [164, 128], [166, 136], [16.5, 126.5], [82.6, 139.8]]) if (clear(x, y, 1.5)) add('parasol', x, y, (x | 0) % 4, 0.25);
  add('guard', 101, 133.5, 0, 0.9); add('boat', 47, 142.6, 0, 1.6); add('boat', 171.5, 139.4, 1, 1.6); add('boat', 123.5, 156, 2, 0); add('boat', 96.4, 158, 0, 0);
  for (const [x, y] of [[2.5, 100], [220, 104], [222.5, 66], [-1, 62], [152, 145.5], [66, 144.5], [207, 146], [12, 136]]) add('rock', x, y, (x | 0) & 1, 1.1);
  // woods: thicker where the slow noise says so, and never in the way of a door, a street or the view of a building
  const n = (x, y) => Math.sin(x * 0.11 + 1.3) * Math.cos(y * 0.13 + x * 0.05) + Math.sin(x * 0.31 + y * 0.23) * 0.4;
  for (let i = 0; i < 5200; i++) {
    const x = X0 + 14 + r() * (GW - 28), y = Y0 + 12 + r() * (GH - 30), sh = shore(x, y); if (sh < 2.2) continue;
    const g = inside(GRASS, x, y), sn = inside(SNOW, x, y), pd = pathDist(x, y); if (pd < 1.3 || !clear(x, y, 1.4)) continue;
    let veil = false; for (const v of PLACES) if (Math.abs(x - v.x) < v.w / 2 + 1.6 && y > v.y && y < v.y + (v.open ? 7 : 5.5)) veil = v; if (veil && (veil.open || !(r() < 0.1 && pd > 2))) continue;
    if (Math.hypot(x - 107, y - 62) < 9 && x < 116) continue;   // the lawn with the goal
    if (y > 41 && y < 121 && r() > 0.75 + n(x, y) * 0.5) continue;
    if (!g) { if (y > 100 && r() < 0.13 && free(x, y, 5.5)) add('palm', x, y, r() * 3 | 0, 0.3); else if (y < 118 && r() < 0.2 && free(x, y, 3.4)) add('bush', x, y, r() * 3 | 0, 0); continue; }
    const wood = n(x, y) > 0.2 || y < 20 || x < 10 || x > 210, small = !wood && r() < 0.55; if (!free(x, y, small ? 1.9 : wood ? 2.7 : 4.2)) continue;
    if (small) add(sn ? 'drift' : r() < 0.6 ? 'flowers' : 'bush', x, y, r() * 3 | 0, 0);
    else if (sn) add('snowpine', x, y, r() * 3 | 0, 0.4); else if (x < 48 && y > 88 || y < 17) add('pine', x, y, r() * 3 | 0, 0.4);
    else if (y > 112 || (y > 100 && (x > 206 || x < 8))) add('palm', x, y, r() * 3 | 0, 0.3); else add('tree', x, y, r() * 4 | 0, 0.42);
  }
  PROPS.sort((a, b) => a.y - b.y);
})();

// ---------- what is solid: boxes [x0, y0, x1, y1] and circles [x, y, r], filed under 8 m squares
const BOXES = PLACES.map(v => [v.x - v.w / 2, v.y - v.d, v.x + v.w / 2, v.y]);
BOXES.push([GOAL.x - GOAL.w / 2 - 0.1, GOAL.y - 1.3, GOAL.x + GOAL.w / 2 + 0.1, GOAL.y - 1.1], [GOAL.x - GOAL.w / 2 - 0.1, GOAL.y - 1.3, GOAL.x - GOAL.w / 2, GOAL.y], [GOAL.x + GOAL.w / 2, GOAL.y - 1.3, GOAL.x + GOAL.w / 2 + 0.1, GOAL.y]);
const ROUNDS = PROPS.filter(p => p.r).map(p => [p.x, p.y, p.r]); ROUNDS.push([PLAZA.x, PLAZA.y, 4.1]);
const CS = 8, CW = Math.ceil(GW / CS), CELLS = Array.from({ length: CW * Math.ceil(GH / CS) }, () => ({ b: [], c: [] }));
const cellOf = (x, y) => CELLS[Math.min(CELLS.length - 1, Math.max(0, ((y - Y0) / CS | 0) * CW + ((x - X0) / CS | 0)))];
const file = (x0, y0, x1, y1, f) => { for (let y = Math.floor((y0 - Y0 - 1) / CS); y <= (y1 - Y0 + 1) / CS; y++) for (let x = Math.floor((x0 - X0 - 1) / CS); x <= (x1 - X0 + 1) / CS; x++) { const c = CELLS[y * CW + x]; if (c) f(c); } };
for (const b of BOXES) file(b[0], b[1], b[2], b[3], c => c.b.push(b)); for (const q of ROUNDS) file(q[0] - q[2], q[1] - q[2], q[0] + q[2], q[1] + q[2], c => c.c.push(q));
const WADE = 2.6;   // how far out you can paddle
const dry = (x, y, m = 0) => shore(x, y) > -WADE + m || onPier(x, y, m);
const POS = [0, 0];
// moves the circle (x, y, r) out of anything solid it is in. The answer is in POS; true when it touched something
function pushOut(x, y, r) {
  const c = cellOf(x, y); let hit = false;
  for (const b of c.b) {
    const nx = x < b[0] ? b[0] : x > b[2] ? b[2] : x, ny = y < b[1] ? b[1] : y > b[3] ? b[3] : y, dx = x - nx, dy = y - ny, d = dx * dx + dy * dy;
    if (d >= r * r) continue; hit = true;
    if (d > 1e-9) { const l = Math.sqrt(d); x = nx + dx / l * r; y = ny + dy / l * r; }
    else { const l = x - b[0], q = b[2] - x, u = y - b[1], w = b[3] - y, m = Math.min(l, q, u, w); if (m === l) x = b[0] - r; else if (m === q) x = b[2] + r; else if (m === u) y = b[1] - r; else y = b[3] + r; }
  }
  for (const q of c.c) { const dx = x - q[0], dy = y - q[1], R = r + q[2], d = dx * dx + dy * dy; if (d >= R * R) continue; hit = true; const l = Math.sqrt(d) || 1e-3; x = q[0] + dx / l * R; y = q[1] + dy / l * R; }
  POS[0] = x; POS[1] = y; return hit;
}
// the metre grid a walker plans on: 1 where a person fits
const OPEN = new Uint8Array(GW * GH);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = X0 + i + 0.5, y = Y0 + j + 0.5; OPEN[j * GW + i] = (shore(x, y) > 0.2 || onPier(x, y, 0.5)) && !pushOut(x, y, 0.42) ? 1 : 0; }
