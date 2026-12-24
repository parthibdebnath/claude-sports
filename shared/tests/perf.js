// shared/tests/perf.js: a game's cost on a slow phone, against its budget (handoff.md, "Performance budget")
// Run from the repo root: node shared/tests/perf.js GAME [--p95-ms N] [--p50-ms N] [--js-ms N] [--max-steps N] [--idle-cpu N] [--heap-mb N] [--max-kb N]
// GAME is a preset (bowling, sevens, golf, racing, airhockey, discgolf, bumper, chess, volleyball, wikirace, wordbomb, pinball, carfootball, waterslides, athletics, skiing, dodgeball, sumo, curling, tabletennis, pool, basketball, frisbee, football, icehockey, world) or a built page, a path or an http URL. A budget flag that is left out is not checked
// The page is a phone in landscape (844x390 at 3x) with the CPU slowed 4x through Chrome DevTools Protocol
// Windows: each idle expression (menus, a bowler lining up) is measured for CPU share, then gameplay for frame times and script time per frame
// Prints one JSON object and exits 1 when any budget is exceeded or the page throws
// Other flags: --throttle 4  --play-s 12  --idle-s 6  --start EXPR  --idle EXPR (repeatable)  --ready EXPR  --steps EXPR  --file PATH
// Needs PLAYWRIGHT_BROWSERS_PATH=0 locally (see CLAUDE.md). Chromium only: CDP and performance.memory do not exist elsewhere
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium, url, wait } = require('./pw');

const root = path.resolve(__dirname, '../..');
// start: an expression that begins play with CPU bowlers only. idle: states where nothing should be moving. steps: the largest steps run in one frame
const PRESETS = {
  // the island: running about the busiest streets, turning at every door. Idle states: the pause menu, the map, and standing still long after the last key
  world: {
    file: path.join(root, 'world/index.html'),
    ready: '!!window.__world && !__world.Iris.busy()',
    start: `(() => { const w = __world, ids = ['bowling', 'bumper', 'racing', 'waterslides', 'tennis', 'football', 'icehockey', 'chess']; w.UI.show(null); w.Sim.atDoor(w.VENUES.find(v => v.id === 'pool')); let i = 0; w.Input.kb.run = true; setInterval(() => { if (!w.Sim.path) { const id = ids[i++ % ids.length], v = w.VENUES.find(q => q.id === id); w.Sim.walkTo(v.gx, v.gy, v); w.Input.kb.run = true; } }, 200); })()`,
    idle: ['__world.UI.show("pause")', '__world.UI.show("map")'],
    steps: '__world.steps.peak',
  },
  bowling: {
    file: path.join(root, 'bowling/index.html'),
    ready: '!!window.__bowl',
    start: '(() => { const b = window.__bowl; b.Game.fast = false; b.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); b.UI.show(null); })()',
    idle: [
      '(() => { const b = window.__bowl; b.Game.players = []; b.Game.phase = "idle"; b.UI.show("main"); })()',
      '(() => { const b = window.__bowl; b.Game.start([{ k: 0, i: 0 }]); b.UI.show(null); })()',
    ],
    steps: 'window.__bowl.Game.st.peak',
  },
  // Soccer: a CPU-only match. Idle states: the main menu and a paused match, both a still picture behind the menu
  // the loop caps itself at 14 steps a frame and exposes no peak, so no steps expression
  sevens: {
    file: path.join(root, 'sevens-rush/index.html'),
    ready: '!!window.__game',
    // always at night: random weather made two runs of one build differ by a third
    start: '__game.SETTINGS.weather = 2; __game.UI.startMatch({ home: 0, away: 1, ctrls: [], mode: "exhibition" })',
    idle: [
      '__game.UI.show("main")',
      '(() => { const u = __game.UI; u.startMatch({ home: 0, away: 1, ctrls: [], mode: "exhibition" }); u.pause(); })()',
    ],
  },
  // golf has no stepper, so no steps expression
  golf: {
    file: path.join(root, 'golf/index.html'),
    ready: '!!window.__golf',
    start: '(() => { const g = window.__golf; g.Game.fast = false; g.UI.show(null); g.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); })()',
    idle: [
      '(() => { const g = window.__golf; g.Game.idle(); g.UI.show("main"); })()',
      '(() => { const g = window.__golf; g.UI.show(null); g.Game.start([{ k: 0, i: 0 }]); })()',
    ],
  },
  // racing: the human car drives itself. Idle states: the main menu and a paused race, both a still picture behind the menu
  // steps reads the peak of the current race's stepper
  racing: {
    file: path.join(root, 'racing/index.html'),
    ready: '!!window.__race',
    start: '(() => { const r = window.__race; r.UI.act_go(); r.Game.race.human.auto = true; })()',
    idle: [
      'window.__race.UI.act_quit()',
      '(() => { const r = window.__race; r.UI.act_go(); r.UI.pause(); })()',
    ],
    steps: '(() => { const G = window.__race.Game; return (G.race || G.demo).st.peak; })()',
  },
  // Air Hockey: two League CPUs play. Idle states: the main menu and a paused match, both a still picture behind the menu
  airhockey: {
    file: path.join(root, 'airhockey/index.html'),
    ready: '!!window.__puck',
    start: '(() => { const P = window.__puck; P.UI.setup.mode = 0; P.UI.setup.level = 1; P.UI.act_go(); P.Game.M.ai0 = new P.Cpu(P.CPU_LEVELS[1], P.Game.M.m[0]); })()',
    idle: [
      '(() => { const P = window.__puck; P.UI.act_quit(); })()',
      '(() => { const P = window.__puck; P.UI.act_go(); P.UI.pause(); })()',
    ],
    steps: 'window.__puck.Game.stepper.peak',
  },
  // Disc Golf: two CPU throwers play (their planner works up to 6 ms a frame). Idle states: the main menu, and a person aiming
  discgolf: {
    file: path.join(root, 'discgolf/index.html'),
    ready: '!!window.__disc',
    start: '(() => { const D = window.__disc; D.Game.fast = false; D.UI.show(null); D.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); })()',
    idle: [
      '(() => { const D = window.__disc; D.UI.act_quit(); })()',
      '(() => { const D = window.__disc; D.UI.show(null); D.Game.start([{ k: 0, i: 0 }]); D.Game.startTurn(); })()',
    ],
    steps: 'window.__disc.Game.stepper.peak',
  },
  // Bumper Cars: four CPU cars (the human seat driven by League logic). Idle states: the main menu and a paused match
  // Volleyball: four CPU players, so the rally never waits for a person
  volleyball: {
    file: path.join(root, 'volleyball/index.html'),
    ready: '!!window.__volley',
    start: '(() => { const V = window.__volley; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__volley; V.UI.act_quit(); })()',
      '(() => { const V = window.__volley; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__volley.Game.st.peak',
  },
  tennis: {
    file: path.join(root, 'courts/index.html'), q: '?sport=tennis',
    ready: '!!window.__courts',
    start: '(() => { const V = window.__courts; V.UI.mode = "watch"; V.UI.act_go(); })()',
    idle: [
      '(() => { const V = window.__courts; V.UI.act_quit(); })()',
      '(() => { const V = window.__courts; V.UI.mode = "cpu"; V.UI.act_go(); V.UI.pause(); })()',
    ],
  },
  badminton: {
    file: path.join(root, 'courts/index.html'), q: '?sport=badminton',
    ready: '!!window.__courts',
    start: '(() => { const V = window.__courts; V.UI.mode = "watch"; V.UI.act_go(); })()',
    idle: [
      '(() => { const V = window.__courts; V.UI.act_quit(); })()',
      '(() => { const V = window.__courts; V.UI.mode = "cpu"; V.UI.act_go(); V.UI.pause(); })()',
    ],
  },
  icehockey: {
    file: path.join(root, 'icehockey/index.html'),
    ready: '!!window.__ice',
    start: '(() => { const V = window.__ice; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__ice; V.UI.act_quit(); })()',
      '(() => { const V = window.__ice; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__ice.Game.st.peak',
  },
  football: {
    file: path.join(root, 'football/index.html'),
    ready: '!!window.__foot',
    start: '(() => { const V = window.__foot; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__foot; V.UI.act_quit(); })()',
      '(() => { const V = window.__foot; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__foot.Game.st.peak',
  },
  frisbee: {
    file: path.join(root, 'frisbee/index.html'),
    ready: '!!window.__fris',
    start: '(() => { const V = window.__fris; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__fris; V.UI.act_quit(); })()',
      '(() => { const V = window.__fris; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__fris.Game.st.peak',
  },
  basketball: {
    file: path.join(root, 'basketball/index.html'),
    ready: '!!window.__hoop',
    start: '(() => { const V = window.__hoop; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__hoop; V.UI.act_quit(); })()',
      '(() => { const V = window.__hoop; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__hoop.Game.st.peak',
  },
  pool: {
    file: path.join(root, 'pool/index.html'),
    ready: '!!window.__pool',
    start: '(() => { const V = window.__pool; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__pool; V.UI.act_quit(); })()',
      '(() => { const V = window.__pool; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__pool.Game.st.peak',
  },
  tabletennis: {
    file: path.join(root, 'tabletennis/index.html'),
    ready: '!!window.__table',
    start: '(() => { const V = window.__table; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__table; V.UI.act_quit(); })()',
      '(() => { const V = window.__table; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__table.Game.st.peak',
  },
  curling: {
    file: path.join(root, 'curling/index.html'),
    ready: '!!window.__curl',
    start: '(() => { const V = window.__curl; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__curl; V.UI.act_quit(); })()',
      '(() => { const V = window.__curl; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__curl.Game.st.peak',
  },
  sumo: {
    file: path.join(root, 'sumo/index.html'),
    ready: '!!window.__sumo',
    start: '(() => { const V = window.__sumo; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__sumo; V.UI.act_quit(); })()',
      '(() => { const V = window.__sumo; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__sumo.Game.st.peak',
  },
  dodgeball: {
    file: path.join(root, 'dodgeball/index.html'),
    ready: '!!window.__dodge',
    start: '(() => { const V = window.__dodge; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__dodge; V.UI.act_quit(); })()',
      '(() => { const V = window.__dodge; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__dodge.Game.st.peak',
  },
  skiing: {
    file: path.join(root, 'skiing/index.html'),
    ready: '!!window.__ski',
    start: '(() => { const V = window.__ski; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__ski; V.UI.act_quit(); })()',
      '(() => { const V = window.__ski; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__ski.Game.st.peak',
  },
  athletics: {
    file: path.join(root, 'athletics/index.html'),
    ready: '!!window.__track',
    start: '(() => { const V = window.__track; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__track; V.UI.act_quit(); })()',
      '(() => { const V = window.__track; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__track.Game.st.peak',
  },
  waterslides: {
    file: path.join(root, 'waterslides/index.html'),
    ready: '!!window.__slide',
    start: '(() => { const V = window.__slide; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__slide; V.UI.act_quit(); })()',
      '(() => { const V = window.__slide; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__slide.Game.st.peak',
  },
  carfootball: {
    file: path.join(root, 'carfootball/index.html'),
    ready: '!!window.__carfoot',
    start: '(() => { const V = window.__carfoot; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__carfoot; V.UI.act_quit(); })()',
      '(() => { const V = window.__carfoot; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__carfoot.Game.st.peak',
  },
  pinball: {
    file: path.join(root, 'pinball/index.html'),
    ready: '!!window.__pinball',
    start: '(() => { const V = window.__pinball; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__pinball; V.UI.act_quit(); })()',
      '(() => { const V = window.__pinball; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__pinball.Game.st.peak',
  },
  wordbomb: {
    file: path.join(root, 'wordbomb/index.html'),
    ready: '!!window.__bomb',
    start: '(() => { const V = window.__bomb; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__bomb; V.UI.act_quit(); })()',
      '(() => { const V = window.__bomb; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__bomb.Game.st.peak',
  },
  wikirace: {
    file: path.join(root, 'wikirace/index.html'),
    ready: '!!window.__wiki',
    start: '(() => { const V = window.__wiki; V.UI.setup.level = 2; V.UI.act_watch(); })()',
    idle: [
      '(() => { const V = window.__wiki; V.UI.act_quit(); })()',
      '(() => { const V = window.__wiki; V.UI.setup.book = 1; V.UI.act_go(); V.UI.pause(); })()',
    ],
    steps: 'window.__wiki.Game.st.peak',
  },
  bumper: {
    file: path.join(root, 'bumper/index.html'),
    ready: '!!window.__bump',
    start: '(() => { const B = window.__bump; B.UI.setup.humans = 1; B.UI.setup.level = 1; B.UI.act_go(); const M = B.Game.m; M.cars[0].human = 0; M.cars[0].spd = 0.86; })()',
    idle: [
      '(() => { const B = window.__bump; B.UI.act_quit(); })()',
      '(() => { const B = window.__bump; B.UI.act_go(); B.UI.pause(); })()',
    ],
    steps: 'window.__bump.Game.m.st.peak',
  },
  // Chess: a person drags a piece round in circles (the most drawing a game does) while Pro thinks in its worker.
  // Idle states: the main menu, and your turn with nothing touched
  chess: {
    file: path.join(root, 'chess/index.html'),
    ready: '!!window.__chess',
    start: '(() => { const C = window.__chess, G = C.Game; C.UI.setup.mode = 0; C.UI.setup.level = 2; C.UI.setup.side = 0; C.UI.act_go(); G.pick(C.Eng.sqOf("g1")); C.sqXY(C.Eng.sqOf("g1")); G.drag = { x: C.SX, y: C.SY, sx: C.SX, sy: C.SY, on: true }; let a = 0; setInterval(() => { a += 0.1; G.drag.x = C.L.bx + C.L.S / 2 + Math.cos(a) * C.L.S / 3; G.drag.y = C.L.by + C.L.S / 2 + Math.sin(a) * C.L.S / 3; C.View.dirty = true; }, 16); })()',
    idle: [
      '(() => { const C = window.__chess; C.UI.act_quit(); })()',
      '(() => { const C = window.__chess; C.UI.setup.mode = 0; C.UI.setup.level = 1; C.UI.setup.side = 0; C.UI.act_go(); })()',
    ],
  },
};

module.exports = { PRESETS }; if (require.main !== module) return;   // stall.js borrows the presets
const argv = process.argv.slice(2), opt = { idle: [] }, pos = [];
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) { pos.push(argv[i]); continue; }
  const k = argv[i].slice(2), v = argv[++i];
  if (k === 'idle') opt.idle.push(v); else opt[k] = v;
}
const preset = PRESETS[pos[0]] || {};
const cfg = {
  ready: opt.ready || preset.ready || 'true', start: opt.start || preset.start, idle: opt.idle.length ? opt.idle : preset.idle || [],
  steps: opt.steps || preset.steps, throttle: +(opt.throttle || 4), playS: +(opt['play-s'] || 12), idleS: +(opt['idle-s'] || 6),
};
if (!pos[0] || !cfg.start) { console.error('usage: node shared/tests/perf.js GAME|URL --start EXPR [budget flags], see the header of this file'); process.exit(2); }
const target = /^https?:/.test(pos[0]) ? pos[0] : url(opt.file || preset.file || pos[0], opt.file ? '' : preset.q);

// frame intervals in ms over a window, taken in the page with requestAnimationFrame
const frames = (page, ms) => page.evaluate(ms => new Promise(res => {
  const d = []; let last = 0; const t0 = performance.now();
  const f = t => { if (last) d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(d); };
  requestAnimationFrame(f);
}), ms);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0; };
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;

(async () => {
  const br = await chromium.launch({ args: ['--enable-precise-memory-info'] }), errs = [];
  const ctx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const heap = () => pg.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0);
  let heapMax = 0;
  const sampleHeap = async () => { heapMax = Math.max(heapMax, await heap()); };

  await pg.goto(target); await pg.waitForFunction(cfg.ready);
  await pg.evaluate(() => localStorage.clear());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.throttle });

  // idle windows: share of one core spent on tasks and on script
  const idle = [];
  for (const expr of cfg.idle) {
    await pg.evaluate(expr); await wait(3000);
    const m0 = await metrics(), t0 = Date.now();
    await wait(cfg.idleS * 1000);
    const m1 = await metrics(), s = (Date.now() - t0) / 1000;
    idle.push({ state: expr.slice(0, 70), cpuPct: round((m1.TaskDuration - m0.TaskDuration) / s * 100), scriptPct: round((m1.ScriptDuration - m0.ScriptDuration) / s * 100) });
    await sampleHeap();
  }

  // gameplay window
  await pg.evaluate(cfg.start); await wait(1500);
  const m0 = await metrics();
  const d = await frames(pg, cfg.playS * 1000);
  const m1 = await metrics();
  await sampleHeap();
  const play = {
    frames: d.length, p50Ms: round(pct(d, 0.5)), p95Ms: round(pct(d, 0.95)), maxMs: round(Math.max(...d)),
    scriptMsPerFrame: round((m1.ScriptDuration - m0.ScriptDuration) * 1000 / d.length, 2), taskMsPerFrame: round((m1.TaskDuration - m0.TaskDuration) * 1000 / d.length, 2),
  };
  const steps = cfg.steps ? await pg.evaluate(cfg.steps) : null;
  await br.close();

  let kb = null;
  const file = opt.file || preset.file || (!/^https?:/.test(pos[0]) && pos[0]);
  if (file) { const b = fs.readFileSync(path.resolve(file)); kb = { raw: round(b.length / 1024), gzip: round(zlib.gzipSync(b).length / 1024) }; }

  const fails = [], lim = (k, v, max, what) => { if (opt[k] != null && v > +max) fails.push(`${what} ${v} is over ${max}`); };
  lim('p50-ms', play.p50Ms, opt['p50-ms'], 'median frame ms');
  lim('p95-ms', play.p95Ms, opt['p95-ms'], '95th percentile frame ms');
  lim('js-ms', play.scriptMsPerFrame, opt['js-ms'], 'script ms per frame');
  if (steps != null) lim('max-steps', steps, opt['max-steps'], 'peak steps per frame');
  for (const i of idle) lim('idle-cpu', i.cpuPct, opt['idle-cpu'], 'idle CPU % in ' + i.state);
  lim('heap-mb', round(heapMax), opt['heap-mb'], 'JS heap MB');
  if (kb) lim('max-kb', kb.raw, opt['max-kb'], 'build KB');
  if (errs.length) fails.push('page errors: ' + JSON.stringify(errs));

  console.log(JSON.stringify({ target: pos[0], throttle: cfg.throttle, play, steps, idle, heapMb: round(heapMax), buildKb: kb, fails }, null, 1));
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
