// chess/tests/flows.js: menus and settings, a real game against the CPU with mouse clicks, a drag and the keyboard cursor,
// the CPU replying from its worker, take-back and hint, a promotion, a checkmate and its result, two players with the board turning,
// resigning, the saved game after a reload, a hidden page, a phone with taps in both orientations, and the resort link
// Run from chess/: node tests/flows.js OUTDIR. Expect "flows ok". Look at the screenshots in OUTDIR
const fs = require('fs');
const { chromium, checker, wait, until } = require('../../shared/tests/pw'), serve = require('../../shared/tests/serve');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  // over http: from disk the browser can hand a saved game to the reloaded page late
  const { url: base } = await serve(require('path').join(__dirname, '..')), url = (f, q = '') => (process.env.GAME_URL || base + f) + q;
  const br = await chromium.launch({ blind: true }), ok = checker(), errs = [];
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); };
  const ctxA = await br.newContext({ viewport: { width: 1280, height: 720 } });
  const pg = await ctxA.newPage(); watch(pg);
  await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__chess);
  await pg.evaluate(() => localStorage.clear());
  const shot = n => pg.screenshot({ path: `${out}/flow_${n}.png` });
  const G = (f, a) => pg.evaluate(f, a);
  const screen = () => G(() => window.__chess.UI.screen);
  // the middle of a square on screen, by name
  const sq = (name, p = pg) => p.evaluate(n => { const C = window.__chess; C.sqXY(C.Eng.sqOf(n)); return [C.SX + C.L.q / 2, C.SY + C.L.q / 2]; }, name);
  const click = async (name, p = pg) => { const [x, y] = await sq(name, p); await p.mouse.click(x, y); await wait(60); };
  // the camera comes down from the other player's face to the board at the start of a game
  const settle = p => p.waitForFunction(() => { const C = window.__chess; return C.View.shot === 'play' && !(C.View.glide > 0) && Math.abs(Eye.p - C.L.cam.pitch) < 0.002; }, null, { timeout: 20000 });
  const moves = () => G(() => window.__chess.Game.moves.map(m => m.uci).join(' '));
  await wait(300); await shot('01_title');

  // title, main menu, no resort link and no saved game yet
  await pg.keyboard.press('Enter'); await wait(150);
  ok(await screen() === 'main', 'Enter on the title opens the main menu');
  ok(!(await pg.$('[data-act=resort]')) && !(await pg.$('[data-act=continue]')), 'no resort link and no Continue on a fresh standalone page');

  // settings with the keyboard: move dots off, the board theme changes, all saved
  await pg.click('[data-act=settings]'); await wait(100);
  await pg.keyboard.press('ArrowDown'); await wait(40); await pg.keyboard.press('ArrowRight'); await wait(60);
  ok(await G(() => JSON.parse(localStorage.getItem('chess.settings')).dots === 0), 'Show moves off and saved');
  await pg.keyboard.press('ArrowLeft'); await wait(40);
  for (let i = 0; i < 2; i++) { await pg.keyboard.press('ArrowDown'); await wait(110); }
  await pg.keyboard.press('ArrowRight'); await wait(60);
  ok(await G(() => JSON.parse(localStorage.getItem('chess.settings')).theme === 1), 'board theme changed and saved');
  await shot('02_settings');
  await pg.keyboard.press('ArrowLeft'); await wait(40);
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'main', 'Esc leaves the settings');
  await pg.click('[data-act=help]'); await wait(100); await shot('03_help');
  ok(await G(() => { const t = document.querySelector('.help').textContent, I = window.__chess.Input; return t.includes(I.label('undo')) && t.includes(I.label('hint')) && t.includes(I.label('act')); }), 'help names the real keys');
  await pg.keyboard.press('Backspace'); await wait(100);

  // a game against Easy as White, started from the keyboard
  await pg.click('[data-act=setup]'); await wait(100);
  ok(await G(() => window.__chess.UI.setup.level === 0), 'the first game is on Easy');
  await pg.click('[data-k=level] [data-lr="-1"]'); await wait(50); ok(await G(() => window.__chess.UI.setup.level === 3), 'one step back from Easy is Expert');
  await pg.click('[data-k=level] [data-lr="1"]'); await wait(50);
  ok(await G(() => window.__chess.UI.setup.level === 0), 'CPU level set to Easy');
  await shot('04_setup');
  const nItems = await G(() => window.__chess.UI.items().length);
  for (let i = 0; i < nItems - 1; i++) { await pg.keyboard.press('ArrowDown'); await wait(110); }
  await pg.keyboard.press('Enter'); await settle(pg);
  ok(await screen() === null && await G(() => { const g = window.__chess.Game; return g.live && g.mode === 0 && g.level === 0 && g.human === 0 && !window.__chess.View.flip; }), 'Start game: you are White against Easy, White at the bottom');
  ok(await G(() => !document.getElementById('tools').hidden && document.getElementById('undo').disabled), 'Undo and Hint show, Undo off before any move');

  // clicks: pick up the e-pawn, see its two moves, put it on e4. The CPU answers from its worker
  await click('e2');
  ok(await G(() => window.__chess.Game.targets.length === 2), 'the e-pawn has two moves');
  await shot('05_pick');
  await click('e4');
  ok((await moves()).startsWith('e2e4'), 'clicking e4 plays e2e4');
  await until(pg, () => window.__chess.Game.moves.length === 2 && !window.__chess.Game.anim, null, 8000, 'the CPU to reply');
  ok(await G(() => !!window.__chess.Brain.w && !window.__chess.Brain.failed), 'the CPU thinks in a Web Worker');
  // an illegal square does nothing
  await click('e4'); await click('e6');
  ok(await G(() => window.__chess.Game.moves.length === 2 && window.__chess.Game.sel === -1), 'a pawn cannot move backwards, the pick is dropped');
  // a drag: the knight from g1 to f3
  { const [x0, y0] = await sq('g1'), [x1, y1] = await sq('f3'); await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await wait(30); await shot('06_drag'); await pg.mouse.move(x1, y1, { steps: 4 }); await pg.mouse.up(); await wait(60); }
  ok((await moves()).split(' ')[2] === 'g1f3', 'dragging the knight plays g1f3');
  await until(pg, () => window.__chess.Game.moves.length === 4 && !window.__chess.Game.anim, null, 8000, 'the CPU to reply again');
  // the keyboard cursor: start on e2 (shown by the first press), go to d2, pick it up, go up two squares, put it down
  await pg.keyboard.press('ArrowLeft'); await wait(40);
  ok(await G(() => window.__chess.Game.cursorOn && window.__chess.Game.cursor === window.__chess.Eng.sqOf('e2')), 'the first arrow press shows the cursor');
  await pg.keyboard.press('ArrowLeft'); await wait(40); await pg.keyboard.press('Space'); await wait(40);
  ok(await G(() => window.__chess.Game.sel === window.__chess.Eng.sqOf('d2')), 'Space picks up the piece under the cursor');
  await pg.keyboard.press('KeyK'); await wait(40);
  ok(await G(() => window.__chess.Game.sel === -1), 'K lets go of it');
  await pg.keyboard.press('Space'); await wait(30); await pg.keyboard.press('ArrowUp'); await wait(30); await pg.keyboard.press('ArrowUp'); await wait(30);
  await shot('07_cursor');
  await pg.keyboard.press('Space'); await wait(80);
  ok((await moves()).split(' ')[4] === 'd2d4', 'the cursor plays d2d4');
  await until(pg, () => window.__chess.Game.moves.length === 6 && !window.__chess.Game.anim, null, 8000, 'the CPU reply');
  // take-back: L takes back your move and the reply
  await pg.keyboard.press('KeyL'); await wait(100);
  ok(await G(() => window.__chess.Game.moves.length === 4 && window.__chess.Game.myTurn()), 'L takes back your move and the CPU reply');
  // hint: the button asks, an arrow appears
  await pg.click('#hint'); await until(pg, () => !!window.__chess.Game.hintMove, null, 6000, 'a hint');
  ok(await G(() => { const g = window.__chess.Game; return g.legal.includes(g.hintMove); }), 'the hint is a legal move, drawn as an arrow');
  await shot('08_hint');
  await pg.click('#undo'); await wait(100);
  ok(await G(() => window.__chess.Game.moves.length === 2), 'the Undo button takes back again');

  // pause: Esc, the menu, a hidden page, resume
  await pg.keyboard.press('Escape'); await wait(100);
  ok(await screen() === 'pause', 'Esc pauses');
  await shot('09_pause');
  await pg.keyboard.press('Escape'); await wait(100);
  await G(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(80);
  ok(await screen() === 'pause', 'hiding the page pauses');
  await G(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await pg.keyboard.press('Escape'); await wait(100);

  // the saved game survives a reload and Continue picks it up
  const before = await moves();
  ok(await G(() => JSON.parse(localStorage.getItem('chess.game')).uci.length === 2), 'the game is saved after each move');
  await pg.reload(); await pg.waitForFunction(() => window.__chess);
  await pg.keyboard.press('Enter'); await wait(150);
  ok(!!(await pg.$('[data-act=continue]')), 'Continue shows after a reload');
  await pg.click('[data-act=continue]'); await wait(200);
  ok(await moves() === before && await G(() => window.__chess.Game.myTurn()), 'Continue restores the moves and your turn');

  // resign: the result, and the loss counted
  await pg.keyboard.press('Escape'); await wait(100);
  await pg.click('[data-act=resign]'); await wait(200);
  ok(await screen() === 'result' && await G(() => document.querySelector('.hd').textContent.includes('Pip wins')), 'resigning shows Pip wins');
  ok(await G(() => JSON.parse(localStorage.getItem('chess.stats'))[0][2] === 1 && localStorage.getItem('chess.game') === 'null'), 'the loss is counted and the saved game cleared');
  await shot('10_resigned');

  // two players: fool's mate by clicks, the board turning for Black, the result
  await G(() => { const S = window.__chess.SETTINGS; S.turn = 1; });
  await G(() => { const U = window.__chess.UI; U.setup.mode = 1; U.act_go(); }); await settle(pg);
  ok(await G(() => window.__chess.Game.mode === 1 && !window.__chess.View.flip), 'two players: White at the bottom first');
  await click('f2'); await click('f3'); await wait(250);
  ok(await G(() => window.__chess.View.flip), 'with Turn the board on, Black moves from the bottom');
  await click('e7'); await click('e5'); await wait(250);
  await click('g2'); await click('g4');   // the next press comes while the pawn still slides
  await click('d8'); await click('h4'); await wait(300);
  ok(await G(() => window.__chess.Game.over && window.__chess.Game.over.kind === 'mate' && window.__chess.Game.over.winner === 1), 'Qh4 is mate, Black wins');
  await shot('11_mate');
  await until(pg, () => window.__chess.UI.screen === 'result', null, 3000, 'the result screen');
  ok(await G(() => document.querySelector('.hd').textContent.includes('Black wins')), 'the result says Black wins');
  await shot('12_result');
  // play again from the keyboard
  await pg.keyboard.press('Enter'); await wait(200);
  ok(await screen() === null && await G(() => window.__chess.Game.moves.length === 0 && window.__chess.Game.mode === 1), 'Play again starts a fresh game');

  // promotion: a saved two-player game where White takes on b7, then on a8 and becomes a knight, chosen with the keyboard
  await G(() => localStorage.setItem('chess.game', JSON.stringify({ mode: 1, level: 1, human: 0, uci: ['e2e4', 'd7d5', 'e4d5', 'c7c6', 'd5c6', 'g8f6', 'c6b7', 'b8d7'] })));
  await pg.keyboard.press('Escape'); await wait(80); await pg.click('[data-act=quit]'); await wait(100);
  await pg.click('[data-act=continue]'); await settle(pg);
  await click('b7'); await click('a8'); await wait(100);
  ok(await screen() === 'promo', 'reaching the last rank asks which piece');
  await shot('13_promo');
  for (let i = 0; i < 3; i++) { await pg.keyboard.press('ArrowRight'); await wait(40); }
  await pg.keyboard.press('Space'); await wait(250);
  ok(await G(() => { const C = window.__chess; return C.Game.pos.b[C.Eng.sqOf('a8')] === C.Eng.N && C.Game.moves.slice(-1)[0].san === 'bxa8=N'; }), 'the pawn becomes a knight: bxa8=N');
  // key mashing in and out of menus
  for (let i = 0; i < 30; i++) await pg.keyboard.press(['Escape', 'ArrowDown', 'Enter', 'ArrowUp', 'Backspace'][i % 5]);
  await wait(300);
  ok(await G(() => { const U = window.__chess.UI; return U.screen === null || !!U.el.innerHTML; }), 'menus survive key mashing');

  // a phone: tap a piece, tap a square, against Medium as Black
  const ph = await br.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }); watch(ph);
  await ph.goto(url('index.html')); await ph.waitForFunction(() => window.__chess);
  await ph.evaluate(() => { const U = window.__chess.UI; U.setup.mode = 0; U.setup.level = 1; U.setup.side = 1; U.act_go(); });
  ok(await ph.evaluate(() => window.__chess.View.flip), 'as Black the board is turned');
  await ph.waitForFunction(() => window.__chess.Game.moves.length === 1 && !window.__chess.Game.anim, null, { timeout: 8000 });
  await settle(ph);
  const tap = async n => { const [x, y] = await sq(n, ph); await ph.touchscreen.tap(x, y); await wait(80); };
  await tap('e7'); await tap('e5');
  ok(await ph.evaluate(() => window.__chess.Game.moves[1] && window.__chess.Game.moves[1].uci === 'e7e5'), 'two taps play e7e5 on a phone');
  await ph.waitForFunction(() => window.__chess.Game.moves.length === 3 && !window.__chess.Game.anim, null, { timeout: 8000 });
  await ph.screenshot({ path: `${out}/flow_14_phone.png` });
  ok(await ph.evaluate(() => !document.getElementById('pause').hidden && !document.getElementById('tools').hidden), 'pause, Undo and Hint show on the phone');
  await ph.setViewportSize({ width: 844, height: 390 }); await wait(300); await settle(ph);
  await ph.screenshot({ path: `${out}/flow_15_phone_landscape.png` });
  ok(await ph.evaluate(() => window.__chess.L.land), 'landscape puts the cards beside the board');
  await tap('g8'); await tap('f6');
  ok(await ph.evaluate(() => window.__chess.Game.moves[3] && window.__chess.Game.moves[3].uci === 'g8f6'), 'taps still land on the right squares in landscape');

  // the copy inside the resort shows the way back
  const p2 = await br.newPage(); watch(p2);
  await p2.addInitScript(() => { window.RESORT = 1; });
  await p2.goto(url('index.html')); await p2.waitForFunction(() => window.__chess);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link on the title in the resort copy');
  await p2.keyboard.press('Enter'); await wait(150);
  ok(!!(await p2.$('[data-act=resort]')), 'resort link in the menu in the resort copy');

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `flows FAILED (${ok.fails.length})` : 'flows ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('flows FAILED', e.message); process.exit(1); });
