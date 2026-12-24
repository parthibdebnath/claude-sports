// airhockey/tests/flows.js: menus, a real keyboard match, mouse control, pause, a won match and its record, two players
// on one keyboard, a phone in portrait with touch (one and two players), a hidden page and the resort link
// Run from airhockey/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } }); watch(pg);
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__puck);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const screen = () => pg.evaluate(() => window.__puck.UI.screen);
  const G = (f, a) => pg.evaluate(f, a);
  await wait(300); await shot('01_title');

  // title, main menu, no resort link on the standalone page
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');

  // settings: turn effects off with the keyboard, saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowRight'); await wait(100);
  ok(await G(() => JSON.parse(localStorage.getItem('airhockey.settings')).fx === 0), 'effects turned off and saved');
  await pg.keyboard.press('ArrowLeft'); await wait(50);
  ok(await G(() => JSON.parse(localStorage.getItem('airhockey.settings')).fx === 1), 'effects back on');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('02_help');
  ok(await G(() => document.querySelector('.help').textContent.includes(window.__puck.Input.label('act'))), 'help names the real dash key');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the help');

  // setup: against the CPU at Easy, started from the keyboard
  await pg.click('[data-act=setup]'); await wait(100);
  ok(await G(() => window.__puck.UI.setup.level === 0), 'the first match is on Easy');
  await pg.click('[data-k=level] [data-lr="1"]'); await wait(50); ok(await G(() => window.__puck.UI.setup.level === 1), 'CPU level set to Medium');
  await pg.click('[data-k=level] [data-lr="-1"]'); await wait(50); ok(await G(() => window.__puck.UI.setup.level === 0), 'and back to Easy');
  await shot('03_setup');
  const nItems = await G(() => window.__puck.UI.items().length);
  for (let i = 0; i < nItems - 1; i++) { await pg.keyboard.press('ArrowDown'); await wait(110); }
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__puck.Game.live && window.__puck.Game.M.cpu === 0), 'Start match from the keyboard begins an Easy match');
  ok(await G(() => window.__puck.Game.M.phase === 'count' && window.__puck.Game.M.p.x < 0), 'countdown, and you serve first from your half');
  await shot('04_countdown');
  await until(pg, () => window.__puck.Game.M.phase === 'play', null, 5000, 'the countdown to end');

  // keyboard: W moves the mallet away from you, towards the centre line, and it stops at the line
  const x0 = await G(() => window.__puck.Game.M.m[0].x);
  await pg.keyboard.down('KeyW'); await wait(400);
  const x1 = await G(() => window.__puck.Game.M.m[0].x);
  ok(x1 > x0 + 0.3, `holding W moves your mallet towards the centre (${x0.toFixed(2)} to ${x1.toFixed(2)})`);
  await wait(600);
  ok(await G(() => window.__puck.Game.M.m[0].x <= -window.__puck.MR + 1e-9), 'your mallet stops at the centre line');
  await pg.keyboard.up('KeyW');
  await pg.keyboard.press('Space'); await wait(30);
  ok(await G(() => window.__puck.Game.M.m[0].dash > 0 || window.__puck.Game.M.m[0].cap === window.__puck.M_DASH), 'Space dashes');
  await shot('05_keys');

  // mouse: move over your half and the mallet follows
  await pg.mouse.move(620, 560); await wait(40); await pg.mouse.move(700, 520, { steps: 3 }); await wait(400);
  const mp = await G(() => { const { Game, View } = window.__puck, m = Game.M.m[0]; proj(m.x, m.y); return { x: PX, y: PY, ptr: Game.ctl[0].ptr }; });
  ok(mp.ptr && Math.hypot(mp.x - 700, mp.y - 520) < 12, `the mallet follows the mouse (at ${mp.x.toFixed(0)}, ${mp.y.toFixed(0)})`);
  await shot('06_mouse');

  // pause freezes the match, resume carries on
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses');
  const t0 = await G(() => window.__puck.Game.M.t); await wait(300);
  ok(await G(t => window.__puck.Game.M.t === t, t0), 'the match stands still while paused');
  await shot('07_pause');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === null, 'Esc resumes');
  await wait(200);
  ok(await G(t => window.__puck.Game.M.t > t, t0), 'the match runs again');

  // a hidden page pauses the match
  await G(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await screen() === 'pause', 'hiding the page pauses the match');
  await G(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await pg.keyboard.press('Escape'); await wait(150);

  // win the match: one goal short, then send the puck into the CPU's slot
  await G(() => { const M = window.__puck.Game.M; M.score[0] = M.goals - 1; M.phase = 'play'; M.place(0.5, 0, false); M.p.vx = 6; M.m[1].x = M.m[1].tx = 0.6; M.m[1].y = M.m[1].ty = 0.45; });
  await until(pg, () => window.__puck.Game.M.phase === 'goal', null, 3000, 'the goal');
  await wait(300); await shot('08_goal');
  await until(pg, () => window.__puck.UI.screen === 'result', null, 6000, 'the result screen');
  await shot('09_result');
  ok(await G(() => /You win/.test(document.querySelector('.menu').textContent)), 'the result says you win');
  ok(await G(() => JSON.parse(localStorage.getItem('airhockey.record')).w[0] === 1), 'the win against Easy is recorded');
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__puck.Game.M.score.join() === '0,0' && window.__puck.Game.M.phase === 'count'), 'Rematch starts a fresh match');

  // quit to the menu, then two players on one keyboard
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=quit]'); await wait(100);
  ok(await screen() === 'main' && await G(() => !window.__puck.Game.live), 'Quit returns to the menu');
  await pg.click('[data-act=setup]'); await wait(100);
  await pg.click('[data-k=mode] [data-lr="1"]'); await wait(50);
  ok(await G(() => window.__puck.UI.setup.mode === 1 && !document.querySelector('[data-k=level]')), 'two players, no CPU level row');
  await pg.click('[data-act=go]'); await wait(100);
  ok(await G(() => window.__puck.Game.M.cpu === -1 && !window.__puck.Game.M.ai), 'a two-player match has no CPU');
  await until(pg, () => window.__puck.Game.M.phase === 'play', null, 5000, 'the countdown to end');
  const before = await G(() => window.__puck.Game.M.m.map(m => [m.x, m.y]));
  await pg.keyboard.down('KeyS'); await pg.keyboard.down('ArrowLeft'); await wait(350); await pg.keyboard.up('KeyS'); await pg.keyboard.up('ArrowLeft');
  const after = await G(() => window.__puck.Game.M.m.map(m => [m.x, m.y]));
  ok(after[0][1] > before[0][1] + 0.2 && Math.abs(after[0][0] - before[0][0]) < 0.05, 'S moves player 1 down only');
  ok(after[1][0] < before[1][0] - 0.2 && Math.abs(after[1][1] - before[1][1]) < 0.05, 'Left moves player 2 towards the centre only');
  await pg.keyboard.press('Period'); await wait(30);
  ok(await G(() => window.__puck.Game.M.m[1].dash > 0 && window.__puck.Game.M.m[0].dash <= 0), '. dashes player 2 only');
  await shot('10_two_players');

  // rapid key mashing in menus does not throw or desync
  await pg.keyboard.press('Escape'); await wait(80);
  for (let i = 0; i < 30; i++) await pg.keyboard.press(['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Backspace'][i % 5]);
  await wait(200);
  ok(await G(() => { const U = window.__puck.UI; return U.screen === null || !!U.el.innerHTML; }), 'menus survive key mashing');

  // a phone in portrait: the table turns, a finger drives your mallet, and in two players the top half drives player 2
  const ph = await br.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }); watch(ph);
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__puck);
  await ph.evaluate(() => { const P = window.__puck; P.UI.setup.mode = 0; P.UI.act_go(); });
  ok(await ph.evaluate(() => window.__puck.View.rot), 'portrait turns the table');
  await ph.waitForFunction(() => window.__puck.Game.M.phase === 'play', null, { timeout: 5000 });
  const touch = async (p, id, x, y, type) => p.evaluate(([id, x, y, type]) => {
    const c = document.getElementById('game'); c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', isPrimary: id === 1, bubbles: true, button: 0 }));
  }, [id, x, y, type]);
  await touch(ph, 1, 195, 700, 'pointerdown'); await touch(ph, 1, 150, 650, 'pointermove'); await wait(300);
  const pm = await ph.evaluate(() => { const m = window.__puck.Game.M.m[0]; proj(m.x, m.y); return [PX, PY]; });
  ok(Math.hypot(pm[0] - 150, pm[1] - 650) < 10, `on a phone your mallet follows your finger (${pm.map(v => v.toFixed(0))})`);
  await touch(ph, 1, 150, 650, 'pointerup');
  await ph.screenshot({ path: `${out}/flow_11_phone.png` });
  ok(await ph.evaluate(() => !document.getElementById('pause').hidden), 'the pause button shows on the phone');
  await ph.evaluate(() => { const P = window.__puck; P.UI.act_quit(); P.UI.setup.mode = 1; P.UI.act_go(); });
  await ph.waitForFunction(() => window.__puck.Game.M.phase === 'play', null, { timeout: 5000 });
  await touch(ph, 1, 120, 700, 'pointerdown'); await touch(ph, 2, 230, 330, 'pointerdown');
  await touch(ph, 1, 140, 680, 'pointermove'); await touch(ph, 2, 215, 350, 'pointermove'); await wait(300);
  const two = await ph.evaluate(() => window.__puck.Game.M.m.map(m => { proj(m.x, m.y); return [Math.round(PX), Math.round(PY)]; }));
  ok(Math.hypot(two[0][0] - 140, two[0][1] - 680) < 10 && Math.hypot(two[1][0] - 215, two[1][1] - 350) < 10, 'two fingers drive the two mallets, one in each half: ' + JSON.stringify(two));
  await ph.screenshot({ path: `${out}/flow_12_phone_two.png` });
  // landscape phone
  await ph.setViewportSize({ width: 844, height: 390 }); await wait(300);
  ok(await ph.evaluate(() => !window.__puck.View.rot), 'two people sit left and right on a wide screen');
  await ph.screenshot({ path: `${out}/flow_13_phone_landscape.png` });

  // the copy inside the resort shows the way back
  const p2 = await br.newPage(); watch(p2);
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__puck);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link on the title in the resort copy');
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link in the menu in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
