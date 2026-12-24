// bumper/tests/flows.js: menus and settings, a real keyboard match (driving, boost, countdown), pause and a hidden page,
// a finished match with its result and stats, rematch and quit, two players on one keyboard, a phone with the touch stick
// and the Boost button in both orientations, and the resort link
// Run from bumper/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } }); watch(pg);
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__bump);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const G = (f, a) => pg.evaluate(f, a);
  const screen = () => G(() => window.__bump.UI.screen);
  await wait(300); await shot('01_title');

  // title, main, no resort link on the standalone page
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');
  ok(await G(() => document.querySelector('.foot').textContent.includes('No matches')), 'no matches yet');

  // settings with the keyboard, saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await wait(50); await pg.keyboard.press('ArrowRight'); await wait(80);
  ok(await G(() => JSON.parse(localStorage.getItem('bumper.settings')).shake === 0), 'screen shake off and saved');
  await pg.keyboard.press('ArrowLeft'); await wait(80);
  ok(await G(() => JSON.parse(localStorage.getItem('bumper.settings')).shake === 1), 'screen shake back on');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('02_help');
  ok(await G(() => { const t = document.querySelector('.help').textContent, I = window.__bump.Input; return t.includes(I.label('act')) && t.includes(I.label('act2')); }), 'help names both players\' real boost keys');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the help');

  // setup: Easy, best of 3, started from the keyboard
  await pg.click('[data-act=setup]'); await wait(100);
  ok(await G(() => window.__bump.UI.setup.level === 0), 'the first match is on Easy'); await pg.click('[data-k=level] [data-lr="1"]'); await pg.click('[data-k=level] [data-lr="-1"]'); await wait(50);
  ok(await G(() => window.__bump.UI.setup.level === 0 && JSON.parse(localStorage.getItem('bumper.setup')).level === 0), 'CPU level set to Easy and saved');
  await shot('03_setup');
  for (let i = 0; i < 3; i++) { await pg.keyboard.press('ArrowDown'); await wait(110); }
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => { const M = window.__bump.Game.m; return M && M.humans === 1 && M.level === 0 && M.need === 2 && M.phase === 'count'; }), 'Start match from the keyboard: one player, Easy, best of 3, countdown');
  await shot('04_count');
  // nothing moves during the countdown, even with a key held
  await pg.keyboard.down('KeyW'); await wait(400);
  ok(await G(() => { const c = window.__bump.Game.m.cars[0]; return c.speed === 0; }), 'the countdown holds the cars');
  await pg.keyboard.up('KeyW');
  await until(pg, () => window.__bump.Game.m.phase === 'play', null, 15000, 'the round to start');

  // W drives up the screen (-y): the car turns and goes
  const y0 = await G(() => window.__bump.Game.m.cars[0].y);
  await pg.keyboard.down('KeyW'); await wait(700);
  const c1 = await G(() => { const c = window.__bump.Game.m.cars[0]; return { y: c.y, vy: c.vy, sp: c.speed }; });
  ok(c1.y < y0 - 0.5 && c1.vy < -2, `holding W drives up the screen (y ${y0.toFixed(1)} to ${c1.y.toFixed(1)})`);
  await pg.keyboard.press('Space'); await wait(40);
  ok(await G(() => { const c = window.__bump.Game.m.cars[0]; return c.cd > 2 || c.boostT > 0; }), 'Space boosts');
  await pg.keyboard.up('KeyW');
  // in one player, the arrows and Enter also drive car 1
  await pg.keyboard.down('ArrowDown'); await wait(600);
  ok(await G(() => window.__bump.Game.m.cars[0].in.y > 0.9), 'in one player the arrows drive your car too');
  await pg.keyboard.up('ArrowDown');
  await shot('05_drive');

  // pause: Esc, time stops, the menu works, resume
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses');
  const t0 = await G(() => window.__bump.Game.m.t); await wait(300);
  ok(await G(t => window.__bump.Game.m.t === t, t0), 'time stops while paused');
  await shot('06_pause');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === null, 'Esc resumes');
  // a hidden page pauses the match
  await G(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(100);
  ok(await screen() === 'pause', 'hiding the page pauses the match');
  await G(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await pg.keyboard.press('Escape'); await wait(150);

  // play the match out (fast-forwarded with your car standing still), then the result, stats and rematch
  await G(() => { const M = window.__bump.Game.m; while (!M.done) M.tick(); });
  await until(pg, () => window.__bump.UI.screen === 'result', null, 3000, 'the result screen');
  await wait(200); await shot('07_result');
  const res = await G(() => ({ rows: document.querySelectorAll('.trow').length, head: document.querySelector('.hd').textContent, st: JSON.parse(localStorage.getItem('bumper.stats')), w: window.__bump.Game.m.winner.wins }));
  ok(res.rows === 4 && res.w === 2 && res.st.played === 1, 'the result lists four cars, the winner has two rounds, and the match is counted ' + JSON.stringify(res));
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__bump.Game.m.round === 1 && !window.__bump.Game.m.done), 'Rematch starts a new match');
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=quit]'); await wait(150);
  ok(await screen() === 'main' && await G(() => document.querySelector('.foot').textContent.includes('of 1')), 'Quit goes to the main menu, which counts the match');
  await shot('08_menu');

  // two players: W A S D drive car 1 only, the arrows car 2 only, . boosts car 2
  await G(() => { const U = window.__bump.UI; U.setup.humans = 2; U.act_go(); });
  await until(pg, () => window.__bump.Game.m.phase === 'play', null, 15000, 'the two-player round');
  ok(await G(() => { const m = window.__bump.Game.m; return m.cars[0].name === 'Player 1' && m.cars[1].name === 'Player 2' && m.cars[1].human === 2; }), 'two players are Player 1 and Player 2');
  await pg.keyboard.down('KeyD'); await until(pg, () => window.__bump.Game.m.cars[0].speed > 2, null, 8000, 'car 1 to move');
  let sp = await G(() => window.__bump.Game.m.cars.slice(0, 2).map(c => c.speed));
  ok(sp[0] > 2 && sp[1] === 0, 'D drives only car 1 ' + sp.map(v => v.toFixed(1)));
  await pg.keyboard.up('KeyD');
  await pg.keyboard.down('ArrowLeft'); await until(pg, () => window.__bump.Game.m.cars[1].speed > 2, null, 8000, 'car 2 to move'); await pg.keyboard.press('Period'); await wait(40);
  sp = await G(() => { const c = window.__bump.Game.m.cars[1]; return [c.speed, c.cd]; });
  ok(sp[0] > 2 && sp[1] > 2, 'the arrows drive car 2 and . boosts it');
  await pg.keyboard.up('ArrowLeft');
  await shot('09_two');
  // key mashing in and out of menus
  for (let i = 0; i < 30; i++) await pg.keyboard.press(['Escape', 'ArrowDown', 'Enter', 'ArrowUp', 'Backspace'][i % 5]);
  await wait(300);
  ok(await G(() => { const U = window.__bump.UI; return U.screen === null || !!U.el.innerHTML; }), 'menus survive key mashing');

  // a phone in portrait: the stick under the left thumb drives, the Boost button boosts, the pause button pauses
  const ph = await br.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }); watch(ph);
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__bump);
  await ph.evaluate(() => { const U = window.__bump.UI; U.setup.humans = 1; U.act_go(); });
  ok(await ph.evaluate(() => !document.getElementById('touch').hidden && !document.getElementById('pause').hidden), 'touch controls and the pause button show');
  await ph.waitForFunction(() => window.__bump.Game.m.phase === 'play', null, { timeout: 15000 });
  const touch = async (id, x, y, type) => ph.evaluate(([id, x, y, type]) => {
    const c = document.getElementById('game'); c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0 }));
  }, [id, x, y, type]);
  await touch(1, 100, 600, 'pointerdown'); await touch(1, 100, 680, 'pointermove'); await until(ph, () => window.__bump.Game.m.cars[0].vy > 2, null, 8000, 'the car to drive down').catch(() => { });
  const pc = await ph.evaluate(() => { const c = window.__bump.Game.m.cars[0]; return { vy: c.vy, stick: window.__bump.Input.stick.on }; });
  ok(pc.stick && pc.vy > 2, 'dragging down on the left drives down ' + JSON.stringify(pc));
  await ph.screenshot({ path: `${out}/flow_10_phone_stick.png` });
  await ph.tap('#touch [data-a=act]'); await wait(60);
  ok(await ph.evaluate(() => window.__bump.Game.m.cars[0].cd > 1.5), 'the Boost button boosts');
  await touch(1, 100, 680, 'pointerup'); await wait(50);
  ok(await ph.evaluate(() => !window.__bump.Input.stick.on), 'lifting the thumb lets go of the stick');
  await ph.tap('#pause'); await wait(100);
  ok(await ph.evaluate(() => window.__bump.UI.screen === 'pause' && document.getElementById('touch').hidden), 'the pause button pauses and hides the touch controls');
  await ph.setViewportSize({ width: 844, height: 390 }); await wait(300);
  await ph.tap('[data-act=resume]'); await wait(300);
  await ph.screenshot({ path: `${out}/flow_11_phone_landscape.png` });
  ok(await ph.evaluate(() => window.__bump.UI.screen === null), 'resumed in landscape');

  // the copy inside the resort shows the way back
  const p2 = await br.newPage(); watch(p2);
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__bump);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link on the title in the resort copy');
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link in the menu in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
