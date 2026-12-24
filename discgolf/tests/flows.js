// discgolf/tests/flows.js: menus, settings, a real keyboard throw (hold to wind up, tap hint, cancel), a mouse drag throw,
// curve keys, pause and the scorecard, a fast-forwarded round to the result and the saved best, a phone with touch, the resort link
// Run from discgolf/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } }); watch(pg);
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__disc);
  await pg.evaluate(() => localStorage.clear());
  // the 3D picture is only drawn for the screenshots: software rendering is slow
  const eyes = (p, on) => p.evaluate(b => { Stage.blind = !b; window.__disc.View.dirty = true; }, on);
  const shot = async n => { await eyes(pg, true); await wait(260); await pg.screenshot({ path: `${out}/flow_${n}.png` }); await eyes(pg, false); };
  await eyes(pg, false);
  const G = (f, a) => pg.evaluate(f, a);
  const screen = () => G(() => window.__disc.UI.screen);
  await wait(300); await shot('01_title');

  // title, main menu, no resort link on the standalone page
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')), 'no resort link when the game is opened on its own');
  ok(await G(() => document.querySelector('.foot').textContent.includes('No rounds')), 'no best round yet');

  // settings: sound off and the guide changed with the keyboard, both saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowRight'); await wait(50);
  await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowLeft'); await wait(80);
  const st = await G(() => JSON.parse(localStorage.getItem('discgolf.settings')));
  ok(st.sound === 0 && st.guide === 0, 'sound off and the guide set to Off, saved: ' + JSON.stringify(st));
  for (const k of ['ArrowRight', 'ArrowUp', 'ArrowRight']) { await pg.keyboard.press(k); await wait(60); }
  ok(await G(() => { const s = JSON.parse(localStorage.getItem('discgolf.settings')); return s.sound === 1 && s.guide === 1; }), 'sound and guide back');
  await pg.keyboard.press('Backspace'); await wait(100);
  ok(await screen() === 'main', 'Back leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('02_help');
  ok(await G(() => { const t = document.querySelector('.help').textContent, I = window.__disc.Input; return t.includes(I.label('act')) && t.includes(I.label('cl')); }), 'help names the real throw and curve keys');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the help');

  // setup: you and one Medium CPU (the default), started from the keyboard
  await pg.click('[data-act=setup]'); await wait(100);
  ok(await G(() => window.__disc.UI.slots.join() === '0,1,4,4'), 'default players: you and an Easy CPU');
  await pg.click('[data-k=slot0] [data-lr="1"]'); await wait(50);
  ok(await G(() => window.__disc.UI.slots[0] === 1), 'player 1 can be a CPU');
  await pg.click('[data-k=slot0] [data-lr="-1"]'); await wait(50);
  await pg.click('[data-k=slot0] [data-lr="-1"]'); await wait(50);
  ok(await G(() => window.__disc.UI.slots[0] === 5), 'player 1 skips Off and gets to Expert');
  await pg.click('[data-k=slot0] [data-lr="1"]'); await wait(50);
  await shot('03_setup');
  const nItems = await G(() => window.__disc.UI.items().length);
  for (let i = 0; i < nItems - 1; i++) { await pg.keyboard.press('ArrowDown'); await wait(110); }
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__disc.Game.players.length === 2 && window.__disc.Game.phase === 'intro'), 'Start round shows hole 1');
  await shot('04_intro');
  await until(pg, () => window.__disc.Game.phase === 'aim', null, 4000, 'your turn to aim');

  // keyboard aim: arrows turn and set the power, the curve keys bend
  const a0 = await G(() => [window.__disc.Game.ang, window.__disc.Game.pow]);
  await pg.keyboard.down('ArrowLeft'); await wait(300); await pg.keyboard.up('ArrowLeft');
  await pg.keyboard.down('ArrowDown'); await wait(300); await pg.keyboard.up('ArrowDown');
  const a1 = await G(() => [window.__disc.Game.ang, window.__disc.Game.pow]);
  ok(a1[0] < a0[0] - 0.02 && a1[1] < a0[1] - 0.02, `Left turns the aim and Down lowers the power (${a0.map(v => v.toFixed(2))} to ${a1.map(v => v.toFixed(2))})`);
  await pg.keyboard.press('KeyE'); await wait(60);
  ok(await G(() => window.__disc.Game.curve === 0.25), 'the right curve key bends a quarter right');
  await pg.keyboard.press('KeyQ'); await wait(60); await pg.keyboard.press('KeyQ'); await wait(60);
  ok(await G(() => window.__disc.Game.curve === -0.25), 'the left curve key bends back left');
  await pg.keyboard.press('KeyE'); await wait(60);
  await shot('05_aim');

  // a tap is not a throw: it shows how to throw instead
  await pg.keyboard.press('Space'); await wait(150);
  ok(await G(() => window.__disc.Game.phase === 'aim' && window.__disc.Game.tapHint > 0 && window.__disc.Game.P.str === 0), 'a tap of Space shows the hint and does not throw');
  await shot('06_taphint');
  // hold, then Back cancels the wind-up
  await pg.keyboard.down('Space'); await wait(300);
  ok(await G(() => window.__disc.Game.charge > 0.1), 'holding Space winds up');
  await shot('07_charge');
  await pg.keyboard.press('Backspace'); await wait(60); await pg.keyboard.up('Space'); await wait(100);
  ok(await G(() => window.__disc.Game.phase === 'aim' && window.__disc.Game.charge < 0 && window.__disc.Game.P.str === 0), 'Back cancels the wind-up without a throw');
  // hold to the mark and let go
  await pg.keyboard.press('ArrowUp'); await wait(50);
  const mark = await G(() => window.__disc.Game.pow);
  await pg.keyboard.down('Space'); await wait(mark * 1200); await pg.keyboard.up('Space'); await wait(40);
  const thrown = await G(() => ({ ph: window.__disc.Game.phase, str: window.__disc.Game.P.str, pow: window.__disc.Game.pow }));
  ok(thrown.str === 1 && ['fly', 'settle', 'caught', 'water', 'ob'].includes(thrown.ph), 'releasing Space throws ' + JSON.stringify(thrown));
  ok(Math.abs(thrown.pow - mark) < 0.2, `released near the mark: power ${thrown.pow.toFixed(2)} for a mark of ${mark.toFixed(2)}`);
  await wait(500); await shot('08_flight');

  // the CPU takes its turn on its own
  await until(pg, () => window.__disc.Game.phase === 'cpu' || (window.__disc.Game.phase === 'aim' && window.__disc.Game.cur === 0 && window.__disc.Game.P.str > 0), null, 15000, 'the next turn');
  if (await G(() => window.__disc.Game.phase === 'cpu')) {
    await wait(400); await shot('09_cpu');
    await until(pg, () => window.__disc.Game.players[1].str > 0, null, 8000, 'the CPU to throw');
    ok(true, 'the CPU plans and throws');
  }

  // pause with Esc: time stops, the scorecard opens, resume
  await until(pg, () => window.__disc.Game.phase === 'aim', null, 20000, 'your turn again');
  await pg.keyboard.press('Escape'); await wait(150);
  ok(await screen() === 'pause', 'Esc pauses');
  const t0 = await G(() => window.__disc.Game.t); await wait(300);
  ok(await G(t => window.__disc.Game.t === t, t0), 'time stops while paused');
  await pg.click('[data-act=card]'); await wait(100); await shot('10_card');
  ok(await G(() => document.querySelectorAll('.tbl tr').length === 4), 'the scorecard has par and both players');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'pause', 'back from the scorecard to the pause menu');
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === null && await G(() => window.__disc.Game.phase === 'aim'), 'Esc resumes');
  // Esc while winding up cancels rather than pausing
  await pg.keyboard.down('Space'); await wait(200); await pg.keyboard.press('Escape'); await wait(80); await pg.keyboard.up('Space'); await wait(80);
  const s0 = await G(() => window.__disc.Game.P.str);
  ok(await screen() === 'pause' && await G(() => window.__disc.Game.charge < 0), 'Esc during a wind-up pauses and drops the wind-up');
  await pg.keyboard.press('Escape'); await wait(200);
  ok(await G(n => window.__disc.Game.phase === 'aim' && window.__disc.Game.P.str === n, s0), 'resuming after that does not throw');

  // a mouse drag throw: drag back from the middle, the disc flies the other way
  await until(pg, () => window.__disc.Game.phase === 'aim' && !window.__disc.UI.screen, null, 15000, 'aim');
  const before = await G(() => window.__disc.Game.P.str);
  await pg.mouse.move(640, 360); await pg.mouse.down(); await pg.mouse.move(600, 380, { steps: 4 }); await pg.mouse.move(560, 400, { steps: 4 }); await wait(80);
  ok(await G(() => !!window.__disc.Game.drag && window.__disc.Game.drag.on), 'dragging shows the slingshot');
  ok(await G(() => !document.getElementById('curve').hidden), 'curve buttons show for the mouse');
  await shot('11_drag');
  await pg.mouse.up(); await wait(60);
  ok(await G(n => window.__disc.Game.P.str === n + 1 || window.__disc.Game.phase !== 'aim', before), 'releasing the drag throws');
  // a tiny drag is not a throw
  await until(pg, () => window.__disc.Game.phase === 'aim', null, 20000, 'aim again');
  const b2 = await G(() => [window.__disc.Game.cur, window.__disc.Game.P.str]);
  await pg.mouse.move(640, 360); await pg.mouse.down(); await pg.mouse.move(645, 362); await pg.mouse.up(); await wait(80);
  ok(await G(b => window.__disc.Game.cur === b[0] && window.__disc.Game.P.str === b[1] && window.__disc.Game.phase === 'aim', b2), 'a click without a drag does not throw');

  // fast-forward the rest of the round with your turns played by a CPU plan, then the result screen and the best round
  await G(() => {
    const D = window.__disc, Gm = D.Game; Gm.fast = true;
    window.__ff = setInterval(() => {
      if (Gm.phase === 'aim') Gm.throw(D.cpuThrow(2, D.planNow(Gm.h, Gm.P.x, Gm.P.y, 2)));
      for (let i = 0; i < 40 && Gm.phase !== 'over'; i++) { Gm.update(1 / 60); if (Gm.phase === 'aim') break; }
    }, 5);
  });
  await until(pg, () => window.__disc.UI.screen === 'result', null, 90000, 'the result screen');
  await G(() => clearInterval(window.__ff));
  await wait(200); await shot('12_result');
  const res = await G(() => ({ cards: window.__disc.Game.players.map(p => p.card), best: localStorage.getItem('discgolf.best'), head: document.querySelector('.hd').textContent }));
  ok(res.cards.every(c => c.every(v => v >= 1 && v <= 9)), 'every hole has a score for both players ' + JSON.stringify(res.cards));
  ok(+res.best === res.cards[0].reduce((s, v) => s + v, 0), 'your round is saved as the best: ' + res.best);
  ok(await G(() => !!document.querySelector('.best')), 'the result says it is a new best');
  // play again from the keyboard
  await G(() => { window.__disc.Game.fast = false; });
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__disc.Game.hole === 0 && window.__disc.Game.players.every(p => p.card.every(v => v == null))), 'Play again starts a fresh round');
  // quit from the pause menu
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=quit]'); await wait(150);
  ok(await screen() === 'main' && await G(() => document.querySelector('.foot').textContent.includes('Best round')), 'Quit goes to the main menu, which shows the best round');
  // idle: an aim screen and a menu run at the idle rate
  ok(await G(() => !window.__disc.Game.animating()), 'nothing animates behind the menu');
  for (let i = 0; i < 30; i++) await pg.keyboard.press(['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Backspace'][i % 5]);
  await wait(300);
  ok(await G(() => { const U = window.__disc.UI; return U.screen === null || !!U.el.innerHTML; }), 'menus survive key mashing');

  // a phone in portrait: drag a finger back to throw, the curve buttons bend, the pause button pauses
  const ph = await br.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }); watch(ph);
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__disc);
  await ph.screenshot({ path: `${out}/flow_13_phone_title.png` });
  await ph.evaluate(() => { const U = window.__disc.UI; U.slots = [0, 4, 4, 4]; U.act_go(); });
  await ph.waitForFunction(() => window.__disc.Game.phase === 'aim', null, { timeout: 15000 });
  const touch = async (id, x, y, type) => ph.evaluate(([id, x, y, type]) => {
    const c = document.getElementById('game'); c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0 }));
  }, [id, x, y, type]);
  await touch(1, 195, 500, 'pointerdown'); await touch(1, 195, 600, 'pointermove'); await touch(1, 190, 650, 'pointermove'); await wait(100);
  ok(await ph.evaluate(() => !document.getElementById('curve').hidden), 'curve buttons show for touch');
  await ph.tap('#cr'); await wait(50);
  ok(await ph.evaluate(() => window.__disc.Game.curve === 0.25), 'the curve button bends the throw');
  await ph.screenshot({ path: `${out}/flow_14_phone_drag.png` });
  await touch(1, 190, 650, 'pointerup'); await wait(80);
  ok(await ph.evaluate(() => window.__disc.Game.P.str === 1), 'a finger drag throws on a phone');
  await ph.waitForFunction(() => window.__disc.Game.phase === 'aim' || window.__disc.Game.phase === 'holeend', null, { timeout: 15000 });
  await ph.screenshot({ path: `${out}/flow_15_phone_after.png` });
  ok(await ph.evaluate(() => !document.getElementById('pause').hidden), 'the pause button shows on the phone');
  await ph.tap('#pause'); await wait(100);
  ok(await ph.evaluate(() => window.__disc.UI.screen === 'pause'), 'the pause button pauses');
  await ph.setViewportSize({ width: 844, height: 390 }); await wait(300);
  await ph.tap('[data-act=resume]'); await wait(200);
  await ph.screenshot({ path: `${out}/flow_16_phone_landscape.png` });
  ok(await ph.evaluate(() => window.__disc.UI.screen === null), 'resumed in landscape');

  // the copy inside the resort shows the way back
  const p2 = await br.newPage(); watch(p2);
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__disc);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link on the title in the resort copy');
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link in the menu in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
