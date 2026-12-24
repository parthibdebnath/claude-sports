// shared/tests/controls.js: every game's real key map follows the resort's control standard (CONTROLS.md)
// Loads each built game and reads its key map, then checks the shared meanings: Space and J are the main action, K the second
// action or back, Shift only a held modifier, Esc pauses, the arrows and W A S D move, and in two-player games W A S D + Space/F/G
// is player 1 and the arrows + . / Enter is player 2. A new game must be added to GAMES below.
// Run from the repo root after building: node shared/tests/controls.js. Expect "controls ok"
const path = require('path');
const { chromium, checker } = require('./pw');
const root = path.resolve(__dirname, '../..');
// main: the main action (A). second: the second action or step back (B), null if the game has neither. two: player 2's name for an action
// keys(): how to read {code: action} for player 1 (or the one player), and player 2 if two
const core = () => Input.keys;
const GAMES = [
  { dir: 'bowling', main: 'act', second: 'back', keys: core },
  { dir: 'golf', main: 'act', second: 'back', keys: core },
  { dir: 'discgolf', main: 'act', second: 'back', pair: ['cl', 'cr'], keys: core },
  { dir: 'airhockey', main: 'act', second: 'back', two: a => 'p2' + a, keys: core },
  { dir: 'bumper', main: 'act', second: 'back', two: a => a + '2', keys: core },
  { dir: 'volleyball', main: 'act', second: 'jump', two: a => a + '2', keys: core },
  { dir: 'icehockey', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'football', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'frisbee', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'basketball', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'pool', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'tabletennis', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'curling', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'sumo', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'dodgeball', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'skiing', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'athletics', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'waterslides', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'carfootball', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'pinball', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'wordbomb', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'wikirace', main: 'act', second: 'alt', two: a => a + '2', keys: core },
  { dir: 'world', main: 'act', second: 'alt', hold: 'run', keys: core },
  { dir: 'chess', main: 'act', second: 'back', x: 'undo', y: 'hint', keys: core },
  { dir: 'racing', main: 'act', second: 'back', drive: true, two: a => a + '2', keys: core },
  // the games with their own engines keep per-device maps ({action: [codes]}); flatten them to {code: action}
  { dir: 'courts', main: 'hit', second: 'lob', two: true, own: true, keys: () => ({ solo: KEYMAPS.kb, p1: KEYMAPS.kbA, p2: KEYMAPS.kbB }) },
  { dir: 'sevens-rush', main: 'pass', second: 'shoot', hold: 'sprint', pair: ['swit'], two: true, own: true, keys: () => ({ solo: KEYMAPS.kbA, p1: KEYMAPS.kbA, p2: KEYMAPS.kbB }) },
];
const flat = m => { const k = {}; for (const a in m) for (const c of m[a]) k[c] = a; return k; };
(async () => {
  const br = await chromium.launch({ blind: true }), ok = checker();
  for (const g of GAMES) {
    const pg = await br.newPage(), errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///' + path.join(root, g.dir, 'index.html').replace(/\\/g, '/'));
    await pg.waitForTimeout(300);
    const raw = await pg.evaluate(`(${g.keys.toString()})()`);
    const n = g.dir;
    if (g.own) {
      const solo = flat(raw.solo), p1 = flat(raw.p1), p2 = flat(raw.p2);
      ok(solo.Space === g.main && solo.KeyJ === g.main, `${n}: Space and J are the main action (${g.main}) for one player: ${solo.Space}, ${solo.KeyJ}`);
      ok(solo.KeyK === g.second, `${n}: K is the second action (${g.second}): ${solo.KeyK}`);
      ok(p1.KeyF === g.main && p1.KeyG === g.second, `${n}: player 1 uses F and G: ${p1.KeyF}, ${p1.KeyG}`);
      ok(p2.Period === g.main && p2.Slash === g.second, `${n}: player 2 uses . and /: ${p2.Period}, ${p2.Slash}`);
      ok(!solo.ShiftLeft || solo.ShiftLeft === g.hold, `${n}: Shift is only a held modifier: ${solo.ShiftLeft}`);
      if (g.pair) ok(solo.KeyQ === g.pair[0] && solo.KeyE === (g.pair[1] || g.pair[0]), `${n}: Q and E are the left/right pair: ${solo.KeyQ}, ${solo.KeyE}`);
      for (const [c, a] of [['KeyW', 'up'], ['KeyA', 'left'], ['KeyS', 'down'], ['KeyD', 'right']]) ok(p1[c] === a, `${n}: ${c} moves ${a} for player 1`);
      for (const [c, a] of [['ArrowUp', 'up'], ['ArrowLeft', 'left'], ['ArrowDown', 'down'], ['ArrowRight', 'right']]) ok(p2[c] === a, `${n}: ${c} moves ${a} for player 2`);
    } else {
      const k = raw, p2 = g.two ? new Function('return ' + g.two.toString())() : null, P2 = a => p2 ? p2(a) : a;
      ok(k.Space === g.main && k.KeyJ === g.main, `${n}: Space and J are the main action: ${k.Space}, ${k.KeyJ}`);
      ok(k.KeyK === g.second && k.Backspace === 'back', `${n}: K is the second action or back, Backspace is back: ${k.KeyK}, ${k.Backspace}`);
      ok(k.Escape === 'pause' && k.KeyP === 'pause', `${n}: Esc and P pause`);
      ok(k.ShiftLeft === g.hold && k.ShiftRight === g.hold, `${n}: Shift is the held modifier (${g.hold}), or unused: ${k.ShiftLeft}`);
      if (g.pair) ok(k.KeyQ === g.pair[0] && k.KeyE === g.pair[1], `${n}: Q and E are the left/right pair: ${k.KeyQ}, ${k.KeyE}`);
      if (g.x) ok(k.KeyL === g.x && k.KeyR === g.x, `${n}: L and R are the x action (${g.x}): ${k.KeyL}, ${k.KeyR}`);
      if (g.y) ok(k.KeyI === g.y && k.KeyT === g.y, `${n}: I and T are the y action (${g.y}): ${k.KeyI}, ${k.KeyT}`);
      for (const [c, a] of [['KeyW', 'up'], ['KeyA', 'left'], ['KeyS', 'down'], ['KeyD', 'right']]) ok(k[c] === a, `${n}: ${c} is ${a}`);
      for (const [c, a] of [['ArrowUp', 'up'], ['ArrowLeft', 'left'], ['ArrowDown', 'down'], ['ArrowRight', 'right']]) ok(k[c] === P2(a), `${n}: ${c} is ${P2(a)}`);
      if (p2 && !g.drive) {
        ok(k.KeyF === g.main, `${n}: F is player 1's main action: ${k.KeyF}`);
        ok(k.Period === P2(g.main) && k.Enter === P2(g.main), `${n}: . and Enter are player 2's main action: ${k.Period}, ${k.Enter}`);
      }
    }
    ok(!errs.length, `${n}: no page errors ${errs.join(' | ')}`);
    await pg.close();
  }
  await br.close();
  console.log(ok.fails.length ? `controls FAILED (${ok.fails.length})` : 'controls ok');
  process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
