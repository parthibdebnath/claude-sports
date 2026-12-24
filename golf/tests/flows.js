// golf/tests/flows.js: menus, a real keyboard stroke, a mouse drag stroke, pause, scorecard, results, settings and the resort link
// Run from golf/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__golf);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const screen = () => pg.evaluate(() => window.__golf.UI.screen);
  const phase = () => pg.evaluate(() => window.__golf.Game.phase);
  await wait(400); await shot('01_title');

  // title to main with the keyboard
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');
  await shot('02_main');

  // settings: lower the aiming guide with the arrows and check it is saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowLeft'); await wait(100);
  const guide = await pg.evaluate(() => JSON.parse(localStorage.getItem('golf.settings')).guide);
  ok(guide === 1, 'aiming guide changed to Short and saved, got ' + guide);
  await shot('03_settings');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('04_help');
  ok(await pg.evaluate(() => /Space/.test(document.querySelector('.help').textContent)), 'help names the keyboard keys');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the help');

  // setup: one human and one Easy CPU
  await pg.click('[data-act=setup]'); await wait(100);
  await pg.click('[data-k=slot1] [data-lr="1"]'); await pg.click('[data-k=slot1] [data-lr="-1"]'); await wait(50);   // the first match is already on Easy
  const slots = await pg.evaluate(() => window.__golf.UI.slots.join());
  ok(slots === '0,1,4,4', 'setup slots after a click up and one down: ' + slots);
  await shot('05_setup');
  await pg.click('[data-act=go]');
  await until(pg, () => window.__golf.Game.phase === 'aim', null, 20000, 'the first turn');
  ok(await pg.evaluate(() => !document.getElementById('pause').hidden), 'pause button shows in the game');
  ok(await pg.evaluate(() => window.__golf.Game.players.length === 2 && window.__golf.Game.P.cpu < 0), 'two players and the human goes first on hole 1');
  await shot('06_aim');

  // a real keyboard stroke: turn the aim, raise the power, putt
  const a0 = await pg.evaluate(() => window.__golf.Game.ang);
  await pg.keyboard.down('ArrowLeft'); await until(pg, a => Math.abs(window.__golf.Game.ang - a) > 0.05, a0, 8000, 'the aim to turn').catch(() => { }); await pg.keyboard.up('ArrowLeft');
  ok(await pg.evaluate(a => Math.abs(window.__golf.Game.ang - a) > 0.05, a0), 'Left turns the aim');
  const p0 = await pg.evaluate(() => window.__golf.Game.pow);
  await pg.keyboard.down('ArrowUp'); await wait(250); await pg.keyboard.up('ArrowUp');
  ok(await pg.evaluate(p => window.__golf.Game.pow > p + 0.03, p0), 'Up raises the power');
  await shot('07_keys_aimed');
  await pg.keyboard.press('KeyK'); await wait(700); ok(await pg.evaluate(() => window.__golf.View.low === 1), 'K looks from behind the ball'); await shot('07b_behind'); await pg.keyboard.press('KeyK'); await wait(200);
  await pg.keyboard.press('Space');
  await until(pg, () => window.__golf.Game.phase === 'roll', null, 2000, 'the roll');
  ok(await pg.evaluate(() => window.__golf.Game.P.str === 1), 'the stroke is counted');
  await wait(500); await shot('08_roll');
  await until(pg, () => window.__golf.Game.phase !== 'roll', null, 15000, 'the ball to stop');

  // the CPU takes its turn on its own
  await until(pg, () => window.__golf.Game.phase === 'cpu', null, 20000, 'the CPU turn');
  await wait(300); await shot('09_cpu');
  await until(pg, () => window.__golf.Game.phase === 'aim', null, 40000, 'the human to be up again');

  // a mouse drag stroke: press, drag back 100 px, release
  const box = await (await pg.$('#game')).boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.mouse.move(cx - 60, cy, { steps: 4 }); await pg.mouse.move(cx - 100, cy, { steps: 4 });
  ok(await pg.evaluate(() => !!window.__golf.Game.drag && window.__golf.Game.drag.on), 'dragging back starts a slingshot');
  await shot('10_drag');
  await pg.mouse.up();
  await until(pg, () => window.__golf.Game.phase === 'roll', null, 2000, 'the dragged putt');
  const dp = await pg.evaluate(() => window.__golf.Game.pow);
  ok(dp > 0.35 && dp < 0.65, 'a 100 px drag on a 1280 x 720 screen gives about half power, got ' + dp.toFixed(2));
  await until(pg, () => window.__golf.Game.phase !== 'roll', null, 15000, 'the ball to stop');
  await until(pg, () => ['aim', 'cpu', 'intro'].includes(window.__golf.Game.phase), null, 20000, 'the next turn');
  ok(await pg.evaluate(() => window.__golf.Game.players[0].str >= 2 || window.__golf.Game.players[0].card[0] != null), 'the human has taken two strokes');

  // pause stops the game, the scorecard opens, resume carries on
  await until(pg, () => ['aim', 'cpu'].includes(window.__golf.Game.phase), null, 20000, 'a turn to pause in');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses');
  const pt = await pg.evaluate(() => window.__golf.Game.pt); await wait(300);
  ok(await pg.evaluate(p => window.__golf.Game.pt === p, pt), 'the game clock stops while paused');
  await shot('11_pause');
  await pg.click('[data-act=card]'); await wait(100);
  ok(await screen() === 'card' && await pg.evaluate(() => document.querySelectorAll('.tbl tr.par td').length === 11), 'the scorecard shows nine holes and a total');
  await shot('12_card');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'pause', 'Back from the scorecard returns to the pause menu');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === null, 'Esc again resumes');

  // fast-forward the rest: the human putts the Hard plan through the game's own stroke function
  await pg.evaluate(() => {
    const { Game, planNow, cpuShot } = window.__golf; Game.fast = true;
    let n = 0;
    while (Game.phase !== 'over' && n++ < 400000) {
      if (Game.phase === 'aim' && Game.P.cpu < 0) Game.shoot(cpuShot(2, planNow(Game.h, Game.P.x, Game.P.y, Game.ball.tick)));
      else Game.update(1 / 60);
    }
  });
  await until(pg, () => window.__golf.UI.screen === 'result', null, 3000, 'the result screen');
  await shot('13_final');
  const best = await pg.evaluate(() => +localStorage.getItem('golf.best'));
  const you = await pg.evaluate(() => window.__golf.cardTotal(window.__golf.Game.players[0].card));
  ok(best === you && you > 0, `best round saved for the human (${you}), got ${best}`);
  ok(await pg.evaluate(() => window.__golf.Game.players.every(p => p.card.length === 9 && p.card.every(v => v >= 1 && v <= 15))), 'every card is complete');

  // play again resets the cards
  await pg.click('[data-act=again]'); await wait(100);
  ok(await pg.evaluate(() => window.__golf.Game.players.every(p => p.card.every(v => v == null)) && window.__golf.UI.screen === null), 'Play again starts fresh cards');
  await pg.evaluate(() => { window.__golf.Game.fast = false; });
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=quit]'); await wait(100);
  ok(await screen() === 'main' && await pg.evaluate(() => window.__golf.Game.players.length === 0), 'Quit returns to the main menu');
  await shot('14_menu_again');

  // a phone in portrait: the course turns to fill the screen and nothing throws
  const ph = await br.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__golf);
  await wait(300); await ph.evaluate(() => { const g = window.__golf; g.UI.show(null); g.Game.fast = false; g.Game.start([{ k: 0, i: 0 }, { k: 2, i: 1 }]); });
  await ph.waitForFunction(() => window.__golf.Game.phase === 'aim', null, { timeout: 20000 });
  await wait(300); await ph.screenshot({ path: `${out}/flow_15_phone.png` });

  // the copy inside the resort (window.RESORT, set by resort/build.js): the menu offers the way back
  const p2 = await br.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__golf);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link shows on the title in the resort copy');
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link shows in the menu in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
