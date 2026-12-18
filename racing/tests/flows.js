// racing/tests/flows.js: menus and a real keyboard race, then pause, reset, results, settings, the resort link and a phone
// Run from racing/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch(), ok = checker(), errs = [];
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__race);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const screen = () => pg.evaluate(() => window.__race.UI.screen);
  await wait(500); await shot('01_title');

  // title -> main with the keyboard
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');
  await shot('02_main');

  // settings: change the speed unit with the arrow keys and check it is saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowRight'); await wait(100);
  const units = await pg.evaluate(() => JSON.parse(localStorage.getItem('racing.settings')).units);
  ok(units === 1, 'speed unit changed to mph and saved, got ' + units);
  await shot('03_settings');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('04_help');
  ok(await pg.evaluate(() => /Accelerate/.test(document.querySelector('.help').textContent)), 'help describes the controls');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the help');

  // setup: second track, two laps, Rookie rivals
  await pg.click('[data-act=setup]'); await wait(100);
  await pg.click('[data-k=track] [data-lr="1"]'); await pg.click('[data-k=laps] [data-lr="-1"]'); await pg.click('[data-k=level] [data-lr="-1"]'); await wait(100);
  const su = await pg.evaluate(() => JSON.stringify(window.__race.UI.setup));
  ok(su === '{"track":1,"laps":0,"level":0}', 'setup after the clicks: ' + su);
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('racing.setup')).track === 1), 'the setup is saved');
  await shot('05_setup');
  await pg.click('[data-act=go]');
  await until(pg, () => window.__race.Game.race && window.__race.Game.race.phase === 'count', null, 5000, 'the countdown');
  await wait(600); await shot('06_count');
  await until(pg, () => window.__race.Game.race.phase === 'race', null, 8000, 'the race start');
  const info = await pg.evaluate(() => { const R = window.__race.Game.race; return { track: R.T.id, laps: R.laps, level: R.level, cars: R.cars.length }; });
  ok(info.track === 'pine' && info.laps === 2 && info.level === 0 && info.cars === 6, 'the race uses the chosen setup ' + JSON.stringify(info));

  // drive with the keyboard: gas, then steer
  const car = () => pg.evaluate(() => { const P = window.__race.Game.race.human; return { v: P.speed, a: P.a, resets: P.resets, d: P.d }; });
  await pg.keyboard.down('ArrowUp'); await wait(2000);
  const c1 = await car(); ok(c1.v > 12, 'holding Up accelerates the car: ' + c1.v.toFixed(1));
  await shot('07_race');
  await pg.keyboard.down('ArrowRight'); await wait(700); await pg.keyboard.up('ArrowRight');
  const c2 = await car(); ok(Math.abs(c2.a - c1.a) > 0.1, 'steering turns the car: ' + c1.a.toFixed(2) + ' to ' + c2.a.toFixed(2));
  await pg.keyboard.up('ArrowUp');
  await pg.keyboard.press('r'); await wait(200);
  const c3 = await car(); ok(c3.resets === 1, 'R puts the car back on the road, resets ' + c3.resets);

  // pause freezes the race, Enter resumes
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses the race');
  const t1 = await pg.evaluate(() => window.__race.Game.race.t); await wait(500);
  const t2 = await pg.evaluate(() => window.__race.Game.race.t);
  ok(t1 === t2, 'the race clock stands still while paused');
  await shot('08_pause');
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === null, 'Enter on Resume returns to the race');
  await wait(400);
  ok(await pg.evaluate(t => window.__race.Game.race.t > t, t2), 'the clock runs again after resuming');

  // restart from the pause menu gives a fresh race
  await pg.keyboard.press('Escape'); await wait(100); await pg.click('[data-act=restart]'); await wait(200);
  ok(await pg.evaluate(() => window.__race.Game.race.t < 0 && window.__race.UI.screen === null), 'Restart starts a new countdown');

  // finish the race: the human car drives itself, the clock is fast-forwarded
  await until(pg, () => window.__race.Game.race.phase === 'race', null, 8000, 'the restarted race');
  await pg.evaluate(() => { const R = window.__race.Game.race; R.human.auto = true; R.advance(900); });
  await until(pg, () => window.__race.UI.screen === 'result', null, 5000, 'the results screen');
  await shot('09_results');
  const res = await pg.evaluate(() => ({ rows: document.querySelectorAll('.trow').length, me: document.querySelectorAll('.trow.me').length, best: JSON.parse(localStorage.getItem('racing.best') || '{}') }));
  ok(res.rows === 6 && res.me === 1, 'the results list six cars with one marked as the player ' + JSON.stringify(res));
  ok(res.best.pine > 20 && res.best.pine < 150, 'the best lap is saved for the track: ' + res.best.pine);

  // race again, then quit
  await pg.click('[data-act=go]'); await wait(200);
  ok(await screen() === null && await pg.evaluate(() => window.__race.Game.race.t < 0), 'Race again starts a new race');
  await pg.keyboard.press('Escape'); await wait(100); await pg.click('[data-act=quit]'); await wait(200);
  ok(await screen() === 'main' && await pg.evaluate(() => window.__race.Game.race === null), 'Quit returns to the main menu with the demo race behind');
  await shot('10_main_after');
  ok(await pg.evaluate(() => /Pine Ridge/.test(document.querySelector('.foot').textContent)), 'the main menu lists the best lap');

  // the copy inside the resort (window.RESORT, set by resort/build.js): the menu offers the way back
  const p2 = await br.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__race);
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link shows in the resort copy');

  // a landscape phone: touch buttons appear in a race and Gas drives the car
  const ctx = await br.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage(); m.on('pageerror', e => errs.push(e.message));
  await m.goto(url('index.html')); await m.waitForFunction(() => window.__race);
  await m.evaluate(() => { window.__race.UI.act_play(); window.__race.UI.act_go(); });
  await until(m, () => window.__race.Game.race.phase === 'race', null, 8000, 'the phone race start');
  ok(await m.evaluate(() => !document.getElementById('touch').hidden), 'touch buttons show during a race on a phone');
  await m.evaluate(() => document.querySelector('[data-a=up]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })));
  await wait(1800);
  const mv = await m.evaluate(() => window.__race.Game.race.human.speed);
  await m.screenshot({ path: `${out}/flow_11_phone.png` });
  ok(mv > 8, 'the Gas button drives the car: ' + mv.toFixed(1));

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
