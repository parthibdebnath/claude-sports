// volleyball/tests/flows.js: menus and settings, a real keyboard serve, run, jump and hit, pause and a hidden page, a finished match
// with its result and count, two players in both modes, watching, key mashing, a phone with the touch stick and buttons in both
// orientations, a fast screen that runs frames with no physics step, and the resort link
// Run from volleyball/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } }); watch(pg);
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__volley); await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` }), G = (f, a) => pg.evaluate(f, a), screen = () => G(() => window.__volley.UI.screen), K = pg.keyboard;
  await wait(300); await shot('01_title');
  await K.press('Enter'); await wait(150);
  ok(await screen() === 'main' && !(await pg.$('[data-act=resort]')), 'Enter opens the main menu, with no resort link on the standalone page');
  ok(await G(() => document.querySelector('.foot').textContent.includes('No matches')), 'no matches yet');

  // settings by keyboard, saved
  await pg.click('[data-act=settings]'); await wait(80); await K.press('ArrowDown'); await wait(60); await K.press('ArrowRight'); await wait(80);
  ok(await G(() => JSON.parse(localStorage.getItem('volleyball.settings')).assist === 0), 'assist off and saved'); await K.press('ArrowLeft'); await wait(80);
  ok(await G(() => JSON.parse(localStorage.getItem('volleyball.settings')).assist === 1), 'assist back on'); await K.press('Backspace'); await wait(100); ok(await screen() === 'main', 'Backspace leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('02_help');
  ok(await G(() => { const t = document.querySelector('.help').textContent, I = window.__volley.Input; return t.includes(I.label('act')) && t.includes(I.label('jump2')); }), 'the help names the real keys'); await K.press('Escape'); await wait(100); ok(await screen() === 'main', 'Esc leaves the help');

  // setup: Easy, one set to 11, started from the keyboard
  await pg.click('[data-act=setup]'); await wait(100); await G(() => { const U = window.__volley.UI; while (U.setup.level) U.ch('level', -1); while (U.setup.len) U.ch('len', -1); }); await shot('03_setup');
  for (let i = 0; i < 3; i++) { await K.press('ArrowDown'); await wait(40); } await K.press('Enter'); await wait(150);
  ok(await screen() === null && await G(() => { const M = window.__volley.Game.m; return M.ctl.length === 1 && M.level === 0 && M.len.pts === 11 && M.levels[0] === 1; }), 'Start match by keyboard: one player, Easy, to 11, with a Medium partner');

  // a real serve: hold Space, see the meter, let go
  await G(() => { const M = window.__volley.Game.m; M.serveTeam = 0; M.newPoint(); }); await wait(60);
  await K.down('Space'); await wait(450); const ch = await G(() => window.__volley.Game.m.sv.charge); await shot('04_serve'); await K.up('Space'); await wait(80);
  ok(ch > 0.25 && await G(() => { const M = window.__volley.Game.m; return M.phase === 'rally' && M.ball.vx > 0; }), `holding Space powers the serve up (${ch.toFixed(2)}) and letting go sends it over`);
  // running and jumping, on both key sets
  const me = () => G(() => { const P = window.__volley.Game.m.ctl[0].cur; return { x: P.x, y: P.y, vx: P.vx, n: P.i }; });
  await G(() => { const M = window.__volley.Game.m; M.brain = () => { }; Object.assign(M.ball, { x: 6, y: 60, vx: 0, vy: 30 }); });
  await K.down('ArrowRight'); await wait(250); ok((await me()).vx > 3, 'the right arrow runs right'); await K.up('ArrowRight');
  await K.down('KeyA'); await wait(250); ok((await me()).vx < -3, 'A runs left'); await K.up('KeyA');
  await K.press('KeyK'); await wait(120); ok((await me()).y > 0.2, 'K jumps'); await wait(1100); await K.press('ArrowUp'); await wait(120); ok((await me()).y > 0.2, 'the up arrow jumps too'); await wait(1000);
  // a pass: the ball comes down on the player and Space plays it
  await G(() => { const M = window.__volley.Game.m, P = M.ctl[0].cur; M.assist = false; M.lastTeam = 1; M.lastP = null; M.touches = 1; P.place(-5); Object.assign(M.ball, { x: -5, y: 3.4, vx: 0, vy: 0, live: true, hard: false }); });
  await wait(350); await K.press('Space'); await until(pg, () => window.__volley.Game.m.lastTeam === 0, null, 1500, 'the pass').catch(() => { }); ok(await G(() => { const M = window.__volley.Game.m; return M.lastTeam === 0 && M.lastKind !== ''; }), 'Space passes a ball that comes down on you'); await shot('05_pass');

  // pause, resume, a hidden page
  await G(() => { const V = window.__volley; V.UI.act_go(); }); await wait(200); await K.press('Escape'); await wait(150); ok(await screen() === 'pause', 'Esc pauses');
  const t0 = await G(() => window.__volley.Game.m.t); await wait(300); ok(await G(t => window.__volley.Game.m.t === t, t0), 'time stops while paused'); await shot('06_pause'); await K.press('Escape'); await wait(150); ok(await screen() === null, 'Esc resumes');
  const hide = v => G(v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await hide(true); await wait(100); ok(await screen() === 'pause', 'hiding the page pauses'); await hide(false); await K.press('Escape'); await wait(150);

  // play out, result, count, again, quit
  await G(() => { const M = window.__volley.Game.m; M.score = [10, 4]; M.phase = 'rally'; M.point(0, 'kill'); }); await until(pg, () => window.__volley.UI.screen === 'result', null, 5000, 'the result'); await wait(200); await shot('07_result');
  ok(await G(() => { const s = JSON.parse(localStorage.getItem('volleyball.stats')); return s.played === 1 && s.won === 1 && document.querySelector('.hd').textContent === 'You win!'; }), 'the win is shown and counted');
  await K.press('Enter'); await wait(200); ok(await screen() === null && await G(() => window.__volley.Game.m.score.join() === '0,0'), 'Play again starts afresh'); await K.press('Escape'); await wait(100); await pg.click('[data-act=quit]'); await wait(150); ok(await screen() === 'main' && await G(() => document.querySelector('.foot').textContent.includes('1 of 1')), 'Quit goes to the menu, which counts the win');

  // two players on one keyboard: against each other, and on one team
  for (const [mode, a, b] of [[2, 0, 1], [1, 0, 0]]) {
    await G(m => { const V = window.__volley; V.UI.setup.mode = m; V.UI.act_go(); const M = V.Game.m; M.serveTeam = 0; M.newPoint(); M.serve(0.2, 0); M.brain = () => { }; Object.assign(M.ball, { x: 6, y: 60, vx: 0, vy: 30 }); M.p.forEach(q => q.place(q.team ? 5 : -5 + q.i * 2)); }, mode);
    ok(await G(([a, b]) => { const c = window.__volley.Game.m.ctl; return c.length === 2 && c[0].team === a && c[1].team === b && c[0].cur !== c[1].cur; }, [a, b]), `mode ${mode}: two people drive two players`);
    await K.down('KeyA'); await wait(220); let v = await G(() => window.__volley.Game.m.ctl.map(c => c.cur.vx)); await K.up('KeyA'); ok(v[0] < -3 && Math.abs(v[1]) < 0.1, `mode ${mode}: A runs only player 1`); await wait(150);
    await K.down('ArrowRight'); await wait(220); v = await G(() => window.__volley.Game.m.ctl.map(c => c.cur.vx)); await K.up('ArrowRight'); ok(v[1] > 3 && Math.abs(v[0]) < 0.1, `mode ${mode}: the right arrow runs only player 2`);
    await K.press('Slash'); await wait(100); const y = await G(() => window.__volley.Game.m.ctl.map(c => c.cur.y)); ok(y[1] > 0.15 && y[0] === 0, `mode ${mode}: / jumps player 2`); if (mode === 2) await shot('08_two');
  }
  // watching, then mashing
  await G(() => window.__volley.UI.act_watch()); await wait(2500); await shot('09_watch'); ok(await G(() => window.__volley.Game.m.ctl.length === 0 && window.__volley.Game.m.t > 1.5), 'watch runs a CPU match');
  for (let i = 0; i < 40; i++) await K.press(['Escape', 'ArrowDown', 'Enter', 'Space', 'Backspace'][i % 5]); await wait(200); ok(await G(() => { const U = window.__volley.UI; return U.screen === null || !!U.el.innerHTML; }), 'menus survive key mashing');
  // a 240 Hz screen: most frames run no physics step, and no press may get lost in them
  ok(await G(() => { const V = window.__volley; V.UI.setup.mode = 0; V.UI.act_go(); const M = V.Game.m, I = V.Input; let seen = 0; M.serveTeam = 1; M.newPoint(); M.serveWait = 99; const tick = M.tick.bind(M); M.tick = () => { if (M.ctl[0].in.ap) seen++; tick(); }; for (let i = 0; i < 80; i++) { I.kb.act = i % 8 < 4; V.Game.update(1 / 240); } I.kb.act = false; return seen; }) === 10, 'every press reaches the game on a 240 Hz screen, once');

  // a phone: stick, Hit and Jump, pause, both orientations
  const ph = await br.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }); watch(ph);
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__volley); await ph.evaluate(() => { const V = window.__volley; V.UI.setup.mode = 0; V.UI.act_go(); const M = V.Game.m; M.serveTeam = 0; M.newPoint(); }); await wait(200);
  ok(await ph.evaluate(() => !document.getElementById('touch').hidden && !document.getElementById('pause').hidden), 'touch buttons and the pause button show');
  const over = () => ph.evaluate(() => { const r = [...document.querySelectorAll('.tb')].map(b => b.getBoundingClientRect()); return r.every(q => q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.width >= 48); }); ok(await over(), 'the buttons fit in landscape and are big enough');
  const tb = (a, type) => ph.evaluate(([a, type]) => { const b = document.querySelector(`.tb[data-a=${a}]`); b.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', bubbles: true, cancelable: true })); }, [a, type]);
  await tb('act', 'pointerdown'); await wait(350); await tb('act', 'pointerup'); await wait(100); ok(await ph.evaluate(() => window.__volley.Game.m.phase === 'rally'), 'holding and letting go of Hit serves'); await ph.screenshot({ path: `${out}/flow_10_phone.png` });
  await ph.evaluate(() => { const M = window.__volley.Game.m; M.brain = () => { }; Object.assign(M.ball, { x: 6, y: 60, vx: 0, vy: 30 }); });
  const drag = (type, x) => ph.evaluate(([type, x]) => document.getElementById('game').dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: 300, pointerType: 'touch', bubbles: true })), [type, x]);
  await drag('pointerdown', 150); await drag('pointermove', 90); await wait(250); ok(await ph.evaluate(() => window.__volley.Game.m.ctl[0].cur.vx < -3), 'dragging left runs left'); await drag('pointerup', 90);
  await tb('jump', 'pointerdown'); await tb('jump', 'pointerup'); await wait(120); ok(await ph.evaluate(() => window.__volley.Game.m.ctl[0].cur.y > 0.1), 'the Jump button jumps');
  await ph.setViewportSize({ width: 390, height: 844 }); await wait(400); await ph.screenshot({ path: `${out}/flow_11_portrait.png` }); ok(await over(), 'the buttons fit in portrait'); await ph.tap('#pause'); await wait(120); ok(await ph.evaluate(() => window.__volley.UI.screen === 'pause' && document.getElementById('touch').hidden), 'the pause button pauses');

  const p2 = await br.newPage(); watch(p2); await p2.addInitScript(() => { window.RESORT = 1; }); await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__volley);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link on the title in the resort copy'); await p2.keyboard.press('Enter'); await wait(150); ok(!!(await p2.$('.list [data-act=resort]')), 'and in its menu');
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs)); console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok'); await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
