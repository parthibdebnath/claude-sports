// bowling/tests/flows.js: menus and a real keyboard game, then pause, restart, results, settings and the resort link
// Run from bowling/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__bowl);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const screen = () => pg.evaluate(() => window.__bowl.UI.screen);
  await wait(400); await shot('01_title');

  // title -> main with the keyboard
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');
  await shot('02_main');
  // settings: change the guide with arrows, check it is saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowRight'); await wait(100);
  const guide = await pg.evaluate(() => JSON.parse(localStorage.getItem('starlight.settings')).guide);
  ok(guide === 2, 'aiming guide changed to Full and saved, got ' + guide);
  await shot('03_settings');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('04_help');
  ok(await pg.evaluate(() => /Hold Space/.test(document.querySelector('.help').textContent)), 'help names the keyboard keys');
  await pg.keyboard.press('Escape'); await wait(100);

  // setup: one human and one Easy CPU
  await pg.click('[data-act=setup]'); await wait(100);
  await pg.click('[data-k=slot1] [data-lr="1"]'); await pg.click('[data-k=slot1] [data-lr="-1"]'); await wait(50);   // the first match is already on Easy
  const slots = await pg.evaluate(() => window.__bowl.UI.slots.join());
  ok(slots === '0,1,4,4', 'setup slots after a click up and one down: ' + slots);
  await shot('05_setup');
  await pg.click('[data-act=go]');
  await until(pg, () => window.__bowl.Game.phase === 'pos', null, 5000, 'the first turn');
  ok(await pg.evaluate(() => !document.getElementById('pause').hidden), 'pause button shows in the game');

  // a real keyboard turn: move, aim, curve, then hold and let go
  const x0 = await pg.evaluate(() => window.__bowl.Game.P.y0);
  await pg.keyboard.down('ArrowLeft'); await wait(300); await pg.keyboard.up('ArrowLeft');
  ok(await pg.evaluate(y => window.__bowl.Game.P.y0 < y - 0.05, x0), 'Left moves the bowler across the approach');
  await shot('06_position');
  await pg.keyboard.press('Space'); await wait(80); await pg.keyboard.press('Space'); await wait(80);
  ok(await pg.evaluate(() => window.__bowl.Game.phase) === 'spin', 'Space steps from position to aim to curve');
  await pg.keyboard.press('Backspace'); await wait(80);
  ok(await pg.evaluate(() => window.__bowl.Game.phase) === 'aim', 'Backspace steps back to aim');
  await pg.keyboard.press('Space'); await wait(80); await pg.keyboard.press('Space'); await wait(80);
  await pg.keyboard.down('Space'); await wait(420); await shot('07_power'); await wait(200); await pg.keyboard.up('Space');
  await until(pg, () => window.__bowl.Game.phase === 'roll', null, 2000, 'the roll');
  const pw = await pg.evaluate(() => window.__bowl.Game.power);
  ok(pw > 0.5, 'holding Space about 0.6 s gives a strong throw, power ' + pw.toFixed(2));
  await wait(900); await shot('08_roll');
  await until(pg, () => window.__bowl.Game.phase === 'result', null, 12000, 'the result');
  await wait(150); await shot('09_result_banner');
  const r1 = await pg.evaluate(() => window.__bowl.Game.players[0].rolls.slice());
  ok(r1.length === 1 && r1[0] >= 0 && r1[0] <= 10, 'the roll was scored: ' + r1);

  // pause stops the game, resume carries on
  await until(pg, () => ['pos', 'cpu'].includes(window.__bowl.Game.phase), null, 8000, 'the next turn');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses');
  const pt = await pg.evaluate(() => window.__bowl.Game.pt); await wait(300);
  ok(await pg.evaluate(p => window.__bowl.Game.pt === p, pt), 'the game clock stops while paused');
  await shot('10_pause');
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === null, 'Resume closes the menu');

  // fast-forward the rest: the human bowls a fixed line through the game's own release
  await pg.evaluate(() => {
    const { Game, mine } = window.__bowl; Game.fast = true;
    let n = 0; while (Game.phase !== 'over' && n++ < 400000) { if (['pos', 'aim', 'spin', 'power'].includes(Game.phase) && mine(Game.P)) Game.release(0.15, -0.012, -0.5, 0.7); else Game.update(1 / 60); }
  });
  await until(pg, () => window.__bowl.UI.screen === 'result', null, 3000, 'the result screen');
  await shot('11_final');
  const best = await pg.evaluate(() => +localStorage.getItem('starlight.best'));
  const you = await pg.evaluate(() => window.__bowl.scoreCard(window.__bowl.Game.players[0].rolls).frames[9].total);
  ok(best === you, `best score saved for the human (${you}), got ${best}`);
  // play again resets the card
  await pg.click('[data-act=again]'); await wait(100);
  ok(await pg.evaluate(() => window.__bowl.Game.players.every(p => p.rolls.length === 0) && window.__bowl.UI.screen === null), 'Play again starts a fresh card');
  await pg.evaluate(() => { window.__bowl.Game.fast = false; });
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=quit]'); await wait(100);
  ok(await screen() === 'main' && await pg.evaluate(() => window.__bowl.Game.players.length === 0), 'Quit returns to the main menu');

  // the copy inside the resort (window.RESORT, set by resort/build.js): the menu offers the way back
  const p2 = await br.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__bowl);
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link shows in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
