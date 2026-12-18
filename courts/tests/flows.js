// courts/tests/flows.js: menus, a real keyboard serve and swing, pause, two players on one keyboard,
// a whole match to the result screen, the resort link, and a phone with touch controls
// Run from courts/ after node build.js: node tests/flows.js OUTDIR. Expect "flows ok", then look at the screenshots
const fs = require('fs');
const { chromium, devices, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch(), ok = checker(), errs = [];
  const watch = (pg, tag) => { pg.on('pageerror', e => errs.push(tag + ': ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errs.push(tag + ': ' + m.text()); }); };
  const pg = await br.newPage({ viewport: { width: 1280, height: 760 } }); watch(pg, 'desktop');
  const key = async (k, ms = 260) => { await pg.keyboard.press(k); await wait(ms); };
  const st = () => pg.evaluate(() => { const { Game, UI } = __courts, m = Game.m; return { screen: UI.screen, ph: m && m.phase, pts: m && m.score.pts.slice(), live: m && m.ball.live, last: m && m.ball.lastSide, server: m && m.score.server, shots: m && m.shots }; });

  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__courts); await wait(400);
  await pg.evaluate(() => localStorage.clear());
  ok(!(await pg.$('.toresort')), 'no resort button when the game is opened on its own');
  await key('Enter');
  ok(await pg.evaluate(() => document.querySelector('.on').dataset.act) === 'cpu', '"Play the CPU" is selected first on the main menu');
  // the sport row changes with left and right from the keyboard
  await key('ArrowUp'); await key('ArrowRight');
  ok(await pg.evaluate(() => __courts.SETTINGS.sport) === 1 && /Badminton/.test(await pg.textContent('.srow')), 'Right switches the sport to badminton');
  await key('ArrowLeft');
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('rallypoint.settings')).sport) === 0, 'the sport is saved');
  await key('ArrowDown'); await key('Enter');
  ok((await st()).screen === 'setup', 'Play the CPU opens the match setup');
  await pg.screenshot({ path: `${out}/c01_setup.png` });
  for (let i = 0; i < 4; i++) await key('ArrowDown', 120);
  await key('Enter', 300);
  let s = await st();
  ok(s.screen === null && s.ph === 'intro', 'Start match begins with the walk-in: ' + JSON.stringify(s));
  // make the human the server, then serve with a real key press
  await pg.evaluate(() => { const m = __courts.Game.m; m.score.server = 0; m.place(true); m.go('intro'); });
  await until(pg, () => __courts.Game.m.phase === 'serve', null, 5000, 'serve phase');
  await pg.screenshot({ path: `${out}/c02_serve.png` });
  const held = await pg.evaluate(() => { const m = __courts.Game.m, b = m.ball, P = m.players[0]; return Math.abs(b.x - P.x) < 0.5 && Math.abs(b.y - P.y) < 0.5 && !b.live; });
  ok(held, 'the ball waits in the server\'s hand');
  await pg.keyboard.down('ArrowLeft'); await wait(300); await pg.keyboard.up('ArrowLeft');
  const sx = await pg.evaluate(() => { const m = __courts.Game.m; return m.players[0].x; });
  ok(sx > 0.1, 'the server can only walk inside the right-hand half of the baseline: x ' + sx.toFixed(2));
  await key('Space', 900);
  s = await st();
  ok(s.live || s.ph === 'dead' || s.ph === 'fault', 'Space tosses and (with swing assist) serves: ' + JSON.stringify(s));
  await pg.screenshot({ path: `${out}/c03_served.png` });

  // a human swing: ready with Space, the ball is struck when it arrives, aimed with the arrows
  const swing = await pg.evaluate(async () => {
    const { Game, solveShot } = __courts, m = Game.m, P = m.players[0], O = m.players[1], b = m.ball;
    m.go('rally'); m.msg = null; P.x = 1; P.y = -11.5; P.vx = P.vy = 0; O.x = 0; O.y = 12;
    Object.assign(b, { x: 0, y: 11, z: 1 }); const v = solveShot(m.S, m.surf, b, 1.4, -8.5, 0.12, 0.5, 26, 0.3);
    m.launch(O, v, 0.5, false, 'drive'); m.go('rally'); O.cpu = 1;
    return true;
  });
  // get ready once the ball crosses the net, and aim right just before it arrives
  await until(pg, () => __courts.Game.m.ball.y < 0, null, 4000, 'ball over the net');
  await key('Space', 50);
  const chargeSeen = await pg.evaluate(() => !!__courts.Game.m.players[0].ready);
  await until(pg, () => { const m = __courts.Game.m; return m.ball.y < -9 || m.ball.lastSide !== 1; }, null, 4000, 'ball arriving');
  await pg.keyboard.down('ArrowRight'); await wait(500); await pg.keyboard.up('ArrowRight');
  s = await st();
  ok(swing && chargeSeen, 'Space gets the player ready (charging)');
  ok(s.last === -1 || s.ph === 'dead', 'the incoming ball is struck back over the net: ' + JSON.stringify(s));
  await pg.screenshot({ path: `${out}/c04_rally.png` });

  // pause freezes the match, resume continues it
  await key('Escape', 300);
  const t0 = await pg.evaluate(() => __courts.Game.m.t); await wait(500);
  ok((await st()).screen === 'pause' && await pg.evaluate(() => __courts.Game.m.t) === t0, 'Esc pauses and the clock stops');
  await pg.screenshot({ path: `${out}/c05_pause.png` });
  await key('Enter', 300);
  ok((await st()).screen === null, 'Resume closes the menu');

  // fast-forward the rest: both players become CPUs and phases are skipped
  await pg.evaluate(() => { const m = __courts.Game.m; m.players[0].cpu = 2; m.fast = true; for (let i = 0; i < 240 * 60 * 40 && m.phase !== 'over'; i++) { if (i % 4 === 0) m.control(1 / 60); m.step(); } m.fx.length = 0; });
  await until(pg, () => __courts.UI.screen === 'result', null, 5000, 'result screen');
  const res = await pg.evaluate(() => ({ head: document.querySelector('.hd').textContent, rows: document.querySelectorAll('.trow').length, wins: localStorage.getItem('rallypoint.wins') }));
  ok(res.rows >= 5 && /win/.test(res.head), 'the result screen shows the winner and stats: ' + JSON.stringify(res));
  await pg.screenshot({ path: `${out}/c06_result.png` });
  await pg.click('[data-act=go]'); await wait(300);
  ok((await st()).ph === 'intro', 'Play again starts a new match');
  await key('Escape'); await pg.click('[data-act=quit]'); await wait(200);
  ok((await st()).screen === 'main', 'Quit returns to the main menu');

  // two players: Player 1 serves with F, Player 2 with Period, and neither key moves the other
  await pg.evaluate(() => { __courts.SETTINGS.sport = 1; __courts.UI.act_two(); });
  await wait(300); await pg.click('[data-act=go]'); await wait(300);
  await pg.evaluate(() => { const m = __courts.Game.m; m.score.server = 1; m.place(true); m.go('intro'); });
  await until(pg, () => __courts.Game.m.phase === 'serve', null, 5000, 'serve phase (two players)');
  await key('KeyF', 300);
  ok((await st()).ph === 'serve', 'F (Player 1) does not serve for Player 2');
  const p1 = await pg.evaluate(() => __courts.Game.m.players[0].x);
  await pg.keyboard.down('KeyD'); await wait(300); await pg.keyboard.up('KeyD');
  const p1b = await pg.evaluate(() => __courts.Game.m.players[0].x);
  ok(p1b > p1 + 0.3, 'D moves Player 1');
  await pg.screenshot({ path: `${out}/c07_two_badminton.png` });
  await key('Period', 600);
  s = await st();
  ok(s.live || s.ph === 'dead' || s.ph === 'fault', 'Period serves for Player 2: ' + JSON.stringify(s));
  await pg.screenshot({ path: `${out}/c08_two_served.png` });

  // the copy inside the resort (window.RESORT, set by resort/build.js) shows the way back
  const pr = await br.newPage({ viewport: { width: 1000, height: 700 } }); watch(pr, 'resort');
  await pr.addInitScript(() => { window.RESORT = 1; });
  await pr.goto(url('index.html', '?sport=badminton')); await pr.waitForFunction(() => window.__courts); await wait(300);
  ok(!!(await pr.$('.toresort')), 'the resort copy shows the way back');
  ok(await pr.evaluate(() => __courts.SETTINGS.sport) === 1, '?sport=badminton picks badminton');
  await pr.keyboard.press('Enter'); await wait(300);
  ok(!!(await pr.$('[data-act=resort]')), 'the main menu offers Back to the resort');
  await pr.close();

  // a phone: touch controls, the joystick moves the player, Hit readies a swing
  const ph = await br.newContext({ ...devices['iPhone 13 landscape'] }), pp = await ph.newPage(); watch(pp, 'phone');
  await pp.goto(url('index.html', '?sport=tennis')); await pp.waitForFunction(() => window.__courts); await wait(300);
  await pp.tap('.press', { force: true }); await wait(300); await pp.tap('[data-act=cpu]'); await wait(300); await pp.tap('[data-act=go]'); await wait(300);
  ok(await pp.evaluate(() => !document.getElementById('touch').hidden), 'touch controls show in a match on a phone');
  await pp.evaluate(() => { const m = __courts.Game.m; m.score.server = 1; m.place(true); m.go('rally'); m.ball.live = false; });
  const vp = pp.viewportSize(), x0 = await pp.evaluate(() => __courts.Game.m.players[0].x);
  const cdp = await ph.newCDPSession(pp);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', 120, vp.height - 90); await touch('touchMove', 160, vp.height - 90); await touch('touchMove', 185, vp.height - 90); await wait(500);
  await pp.screenshot({ path: `${out}/c09_phone.png` });
  await touch('touchEnd');
  const x1 = await pp.evaluate(() => __courts.Game.m.players[0].x);
  ok(x1 > x0 + 0.5, `dragging the joystick right moves the player (${x0.toFixed(2)} -> ${x1.toFixed(2)})`);
  await pp.evaluate(() => { const m = __courts.Game.m; m.judge = () => { m.ev.length = 0; }; m.go('rally'); Object.assign(m.ball, { live: true, lastSide: 1, x: 0, y: 10, z: 3, vx: 0, vy: 0, vz: 4 }); });
  await pp.tap('[data-b=hit]'); await wait(80);
  ok(await pp.evaluate(() => !!__courts.Game.m.players[0].ready), 'the Hit button readies a swing');
  await ph.close();

  ok(!errs.length, 'no errors: ' + errs.join(' | '));
  await br.close();
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
