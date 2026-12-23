// world/tests/logic.js: the island without a browser. Every door, lost ball and ball to kick can be reached on foot, nothing stands
// in a doorway, walking never gets stuck or out to sea, clicks find routes, and guests keep moving. node world/tests/logic.js → "logic ok"
const fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = vm.createContext({ console, Math, Float32Array, Int32Array, Uint8Array });
vm.runInContext('const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;\n' + rd('src/map.js') + rd('src/sim.js') + '\nglobalThis.W = { VENUES, PLACES, PROPS, LOST, NODES, OPEN, GW, GH, X0, Y0, Sim, route, dry, shore, districtAt, DISTRICTS, cellIx, pushOut, POS, BALLS_AT, GOAL, STREETS, HOTEL };', ctx);
const W = ctx.W, S = W.Sim, fails = [], ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } };

ok(W.VENUES.length === 27 && new Set(W.VENUES.map(v => v.id)).size === 27, 'twenty-seven different places to play');
// each one opens a game that exists, and the resort page knows the same games
const hub = rd('../resort/src/index.html');
for (const v of W.VENUES) { ok(fs.existsSync(path.join(__dirname, '../..', v.href.split('?')[0].replace('/index.html', ''))), v.id + ' has a game folder'); ok(hub.includes(`id: '${v.id}'`) && hub.includes(`name: '${v.name}'`), v.id + ' has the same id and name on the resort page'); }
// no two places overlap
for (const a of W.PLACES) for (const b of W.PLACES) if (a !== b) ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 0.01 || a.y <= b.y - b.d || b.y <= a.y - a.d, `${a.id} and ${b.id} do not overlap`);
// on foot from the plaza, by the planned routes
S.init(3);
for (const v of W.PLACES) {
  const y = v.gy + v.out * 1.7; ok(W.OPEN[W.cellIx(v.gx, y)], `${v.id}: the place in front of the door is open`);
  ok(W.shore(v.gx, y) > 1, v.id + ' is on dry land'); const q = W.route(110, 96, v.gx, y); ok(q, v.id + ' can be reached on foot');
  for (const p of W.PROPS) if (p.r) ok(Math.hypot(p.x - v.gx, p.y - (v.gy + v.out)) > p.r + 1, `${v.id}: a ${p.k} stands in the doorway`);
}
for (const [x, y, , t] of W.LOST) ok(W.OPEN[W.cellIx(x, y)] && W.route(110, 96, x, y), `lost ball "${t}" can be reached`);
for (const [x, y] of W.BALLS_AT) ok(W.OPEN[W.cellIx(x, y)], `the ball at ${x}, ${y} is on open ground`);
{ let open = 0, seen = 0; const q = [W.cellIx(110, 96)], m = new Uint8Array(W.OPEN.length); m[q[0]] = 1; while (q.length) { const c = q.pop(); seen++; for (const d of [1, -1, W.GW, -W.GW]) if (W.OPEN[c + d] && !m[c + d]) { m[c + d] = 1; q.push(c + d); } } for (const v of W.OPEN) open += v; ok(seen / open > 0.985, `nearly all open ground joins up: ${(seen / open * 100).toFixed(1)}%`); }

// walk every route for real, with the crowd about: the walker arrives and the door answers
const still = { x: 0, y: 0, run: false, hop: false }; let longest = 0;
for (const v of W.PLACES) {
  S.place(110, 96); ok(S.walkTo(0, 0, v), 'a route to ' + v.id); let t = 0; while (S.path && t < 60) { S.step(1 / 60, still); t += 1 / 60; } longest = Math.max(longest, t);
  ok(S.near && S.near.k === 'door' && S.near.v === v, `walking to ${v.id} ends at its door (${S.p.x.toFixed(1)}, ${S.p.y.toFixed(1)} after ${t.toFixed(1)} s)`);
  S.atDoor(v); S.step(1 / 60, still); ok(S.near && S.near.v === v, `coming out of ${v.id} stands at its door`);
}
ok(longest < 30, 'no door is more than half a minute from the plaza: ' + longest.toFixed(1) + ' s');
// a walker who steers at random never leaves the island or stands inside anything
{ let s = 99, a = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647; let bad = 0, far = 0; S.place(110, 96); for (let i = 0; i < 60 * 600; i++) { if (i % 90 === 0) a = r() * 6.283; if (i % 3600 === 0) { const v = W.PLACES[r() * 28 | 0]; S.atDoor(v); } S.step(1 / 60, { x: Math.cos(a), y: Math.sin(a), run: true, hop: r() < 0.01 }); const p = S.p; if (!W.dry(p.x, p.y, -0.05) || (W.pushOut(p.x, p.y, 0.3) && Math.hypot(W.POS[0] - p.x, W.POS[1] - p.y) > 0.08)) bad++; if (!isFinite(p.x + p.y)) far++; } ok(!bad && !far, `ten minutes of random steering stays on the island: ${bad} bad steps`); }
// big steps after a slow frame cannot jump a wall
{ S.place(132.5, 77); for (let i = 0; i < 40; i++) S.step(0.05, { x: 0, y: -1, run: true, hop: false }); ok(S.p.y >= 74.3, 'running at a wall in slow frames stops at it, y ' + S.p.y.toFixed(2)); }
// the goal on the green counts, and balls come home
{ S.init(3); const b = S.balls[0], g0 = S.goals; b.x = W.GOAL.x; b.y = W.GOAL.y + 4; S.place(W.GOAL.x, W.GOAL.y + 5.2); for (let i = 0; i < 240; i++) S.step(1 / 60, i < 40 ? { x: 0, y: -1, run: true, hop: false } : still); ok(S.goals === g0 + 1, 'a ball run into the net is one goal, got ' + (S.goals - g0)); for (let i = 0; i < 240; i++) S.step(1 / 60, still); ok(Math.hypot(b.x - b.hx, b.y - b.hy) < 1, 'and the ball goes back to its place'); }
// guests: they keep going, use doors, and stay out of walls
{ S.init(5); S.place(110, 100); const a = S.guests.map(g => [g.x, g.y]); let inn = 0, wall = 0; for (let i = 0; i < 60 * 120; i++) { S.step(1 / 60, still); if (i % 60 === 0) for (const g of S.guests) { if (g.in > 0) inn++; else if (W.pushOut(g.x, g.y, 0.2) && Math.hypot(W.POS[0] - g.x, W.POS[1] - g.y) > 0.15) wall++; } } const moved = S.guests.filter((g, i) => Math.hypot(g.x - a[i][0], g.y - a[i][1]) > 5).length; ok(moved > S.guests.length * 0.8, `guests stroll about: ${moved} of ${S.guests.length} moved on`); ok(inn > 50, 'guests go in to play: ' + inn); ok(!wall, 'no guest is inside a wall: ' + wall); }
S.ev.length = 0;
// a lost ball counts once
{ S.found.clear(); S.place(W.LOST[0][0] + 0.5, W.LOST[0][1]); for (let i = 0; i < 5; i++) S.step(1 / 60, still); ok(S.found.size === 1 && S.ev.filter(e => e[0] === 'found').length === 1, 'a lost ball is found once'); }
{ const t = Date.now(); for (let i = 0; i < 100; i++) W.route(110, 96, W.VENUES[i % 27].gx, W.VENUES[i % 27].gy + W.VENUES[i % 27].out * 2); const ms = (Date.now() - t) / 100; ok(ms < 12, 'a route takes ' + ms + ' ms'); console.log(`routes ${ms} ms, farthest door ${longest.toFixed(1)} s, ${W.PROPS.length} props, ${W.NODES.length} street nodes`); }
// the fountain: every jet leaves a spout, comes down in the water, falls at a steady rate and never jumps
{ const F = vm.runInContext(rd('src/fountain.js') + '\nFountain', vm.createContext({ Math, TAU: Math.PI * 2 })), a = [0, 0], b = [0, 0], c = [0, 0], g = []; let wet = 0, jump = 0;
  for (const j of F.jets) {
    F.pos(j, 0, 1, a); F.pos(j, 1, 1, b); if (j.kind === 'crown' ? Math.hypot(b[0] / 1.45, (b[1] + 1.96) / 0.52) < 1 && Math.hypot(a[0] / 0.62, (a[1] + 3.06) / 0.26) < 1 : Math.hypot(b[0] / 3.7, (b[1] - 0.16) / 2.36) < 1) wet++;
    let q = 0; for (let i = 1; i < 20; i++) { F.pos(j, (i - 1) / 20, 1, a); F.pos(j, i / 20, 1, b); F.pos(j, (i + 1) / 20, 1, c); q += (a[1] + c[1] - 2 * b[1]) * 400 / 19; } g.push(q / j.t / j.t);
    for (let i = 0; i < 600; i++) { const t = i / 60, u = (t / j.t) % 1, v = u + 1 / 60 / j.t; if (v > 1) continue; F.pos(j, u, t, a); F.pos(j, v, t + 1 / 60, b); jump = Math.max(jump, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  }
  ok(wet === F.jets.length, `fountain: ${wet} of ${F.jets.length} jets land in the water`); ok(Math.min(...g) > 7 && Math.max(...g) < 13, `fountain: gravity is the same for all the water, ${Math.min(...g).toFixed(1)} to ${Math.max(...g).toFixed(1)}`); ok(jump < 0.15, `fountain: no drop jumps (${jump.toFixed(3)} m in a frame)`); }
console.log(fails.length ? `logic FAILED (${fails.length})` : 'logic ok'); process.exit(fails.length ? 1 : 0);
