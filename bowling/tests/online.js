// bowling/tests/online.js: a host and two guests (one on a phone) play over WebRTC in one browser
// Checks the lobby codes, guest turns bowled on the guest's own keyboard, the mirror matching the host,
// a guest dropping out (the CPU takes over), finishing the game, Play again and the host leaving
// Run from bowling/: node tests/online.js OUTDIR. Expect "online ok". STUN is off and the tracker is local, so nothing leaves the machine
const fs = require('fs');
const { chromium, url, checker, wait, until } = require('../../shared/tests/pw');
const tracker = require('../../shared/tests/tracker');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
const dbg = [];
(async () => {
  const tr = await tracker();
  const br = await chromium.launch({ blind: true, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const ok = checker(), errs = [];
  const open = async (name, opts) => {
    const pg = await br.newPage(opts);
    pg.on('pageerror', e => errs.push(name + ': ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(name + ': ' + m.text()); });
    await pg.goto(url('index.html')); await pg.waitForFunction(() => window.__bowl); await pg.evaluate(() => { Stage.blind = true; });   // three pages on one processor without a GPU: this test is about the link
    await pg.evaluate(u => { localStorage.clear(); const c = window.__bowl.Net.cfg; c.ice = []; c.trackers = [u]; c.retryMs = 500; c.timeoutMs = 3000; }, tr.url);
    return pg;
  };
  const host = await open('host', { viewport: { width: 1280, height: 720 } });
  const ann = await open('ann', { viewport: { width: 1280, height: 720 } });
  const bo = await open('bo', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  dbg.push(host, ann, bo);
  const st = pg => pg.evaluate(() => { const { Game, UI, Net } = window.__bowl; return { ph: Game.phase, cur: Game.cur, screen: UI.screen, role: Net.role, rolls: Game.players.map(p => p.rolls.join(',')), names: Game.players.map(p => p.name), cpu: Game.players.map(p => p.cpu) }; });

  // ---------- lobby
  const toOnline = async (pg, name) => {
    await pg.keyboard.press('Enter'); await wait(100);
    await pg.click('[data-act=online]'); await wait(100);
    await pg.fill('[data-f=name]', name);
  };
  await toOnline(host, 'Hana'); await toOnline(ann, 'Ann'); await toOnline(bo, 'Bo');
  await host.screenshot({ path: `${out}/online_01_menu.png` });
  await host.click('[data-act=host]');
  await until(host, () => window.__bowl.Online.inv && window.__bowl.Online.inv.code, null, 8000, 'room code');
  const code = await host.evaluate(() => window.__bowl.Online.inv.code);
  ok(/^\d{6}$/.test(code) && (await host.textContent('.room')).replace(/\D/g, '') === code, `host shows room code ${code}`);
  const link = async (g, n) => {
    await g.click('[data-act=join]'); await wait(100);
    await g.fill('[data-f=jcode]', code.slice(0, 3) + ' ' + code.slice(3));
    if (n === 1) { await g.screenshot({ path: `${out}/online_02_guest_code.png` }); await host.screenshot({ path: `${out}/online_03_host_room.png` }); }
    await g.click('[data-act=jgo]');
    await until(host, n => window.__bowl.Online.guests.length === n, n, 8000, 'guest ' + n + ' to join');
    await until(g, () => window.__bowl.Online.jn.open, null, 5000, 'guest open');
  };
  // a short code and an unknown code give readable errors
  await ann.click('[data-act=join]'); await wait(100);
  await ann.fill('[data-f=jcode]', '12'); await ann.click('[data-act=jgo]'); await wait(300);
  ok(/6-digit/.test(await ann.evaluate(() => window.__bowl.Online.jn.err)), 'a short code shows an error');
  await ann.evaluate(() => { window.__bowl.Net.cfg.joinMs = 2000; });
  await ann.fill('[data-f=jcode]', code === '111111' ? '222222' : '111111'); await ann.click('[data-act=jgo]');
  await until(ann, () => !window.__bowl.Online.jn.busy && window.__bowl.Online.jn.err, null, 12000, 'unknown code error'); // address gathering (up to cfg.gatherMs) comes before the join timer starts
  ok(/No open game/.test(await ann.evaluate(() => window.__bowl.Online.jn.err)), 'an unknown code shows an error');
  await ann.evaluate(() => { window.__bowl.Net.cfg.joinMs = 20000; });
  await ann.click('[data-act=omain]'); await wait(100); await ann.click('[data-act=online]'); await wait(100);
  await link(ann, 1); await link(bo, 2);
  await wait(300);
  ok(await bo.evaluate(() => /Connected to Hana/.test(document.querySelector('.ok').textContent)), 'guest sees the host by name');
  // one extra CPU bowler
  await host.click('[data-k=cpu0] [data-lr="1"]'); await wait(100);
  await host.screenshot({ path: `${out}/online_04_lobby.png` });
  await bo.screenshot({ path: `${out}/online_05_phone_waiting.png` });
  await host.click('[data-act=ostart]');
  await until(ann, () => window.__bowl.Game.players.length === 4 && window.__bowl.UI.screen === null, null, 5000, 'the game to start on a guest');
  await until(bo, () => window.__bowl.Game.players.length === 4, null, 5000, 'the game to start on the phone');
  ok(await bo.evaluate(() => !document.getElementById('pause').hidden && !document.getElementById('touch').hidden), 'the phone guest gets the pause button and touch controls');
  const s0 = await st(ann);
  ok(s0.names.slice(0, 3).join() === 'Hana,Ann,Bo' &&s0.cpu.join() === '-1,-1,-1,0', 'line-up on the guest: ' + s0.names + ' / ' + s0.cpu);

  // ---------- one real frame each: everyone bowls on their own device
  const pages = { '': host, [await ann.evaluate(() => window.__bowl.Net.id)]: ann, [await bo.evaluate(() => window.__bowl.Net.id)]: bo };
  const bowl = async (pg, hold, shotName) => {
    await until(pg, () => window.__bowl.Game.phase === 'pos' && window.__bowl.mine(window.__bowl.Game.P), null, 15000, 'my turn');
    await pg.keyboard.down('ArrowRight'); await wait(150); await pg.keyboard.up('ArrowRight');
    await pg.keyboard.press('Space'); await wait(120); await pg.keyboard.press('Space'); await wait(120); await pg.keyboard.press('Space'); await wait(120);
    await pg.keyboard.down('Space'); await wait(hold);
    if (shotName) await pg.screenshot({ path: `${out}/${shotName}.png` });
    await pg.keyboard.up('Space');
  };
  for (let turn = 0; turn < 4; turn++) {
    const cur = (await st(host)).cur;
    // each frame is one or two balls, every human bowls on their own device
    for (let ball = 0; ball < 2; ball++) {
      await until(host, c => window.__bowl.Game.cur !== c || ['pos', 'cpu', 'over'].includes(window.__bowl.Game.phase), cur, 20000, 'the next ball');
      if ((await st(host)).cur !== cur) break;
      const P = await host.evaluate(() => ({ rid: window.__bowl.Game.P.rid, cpu: window.__bowl.Game.P.cpu }));
      const n = (await st(host)).rolls[cur];
      if (P.cpu < 0) {
        const pg = pages[P.rid];
        if (P.rid && turn === 1 && ball === 0) {
          // watch a remote turn from both sides once
          await bowl(pg, 500, 'online_06_guest_aiming');
          await until(host, () => window.__bowl.Game.phase === 'roll', null, 3000, 'the host to roll the guest ball');
          await wait(700); await host.screenshot({ path: `${out}/online_07_host_sees_guest_roll.png` }); await pg.screenshot({ path: `${out}/online_08_guest_sees_own_roll.png` });
        } else await bowl(pg, 500 + turn * 60, turn === 2 && ball === 0 ? 'online_09_phone_aiming' : null);
      }
      await until(host, ([c, n]) => window.__bowl.Game.cur !== c || window.__bowl.Game.players[c].rolls.join() !== n, [cur, n], 20000, 'the ball to be scored');
    }
    await until(host, c => window.__bowl.Game.cur !== c, cur, 20000, 'the frame to finish');
    await wait(400);
    const [a, b, c] = [await st(host), await st(ann), await st(bo)];
    ok(a.rolls.join('|') === b.rolls.join('|') && a.rolls.join('|') === c.rolls.join('|'), `turn ${turn}: every device has the same score card ${a.rolls.join('|')} / ${b.rolls.join('|')} / ${c.rolls.join('|')}`);
  }

  // ---------- the guest mirror matches the host lane at a result
  await until(host, () => window.__bowl.Game.phase === 'pos' && window.__bowl.mine(window.__bowl.Game.P), null, 20000, 'host turn');
  await host.evaluate(() => window.__bowl.Game.release(0.12, -0.012, -0.5, 0.75));
  await until(ann, () => window.__bowl.Game.phase === 'result', null, 12000, 'guest result');
  await wait(500);
  const lanes = await Promise.all([host, ann].map(pg => pg.evaluate(() => window.__bowl.Game.lane.pins.map(p => [p.state === 'up' || p.state === 'wobble' ? 1 : 0, p.x, p.y]))));
  const same = lanes[0].every((p, i) => p[0] === lanes[1][i][0]);
  const err = Math.max(...lanes[0].map((p, i) => lanes[1][i][0] === 1 || p[0] === 1 ? 0 : Math.hypot(p[1] - lanes[1][i][1], p[2] - lanes[1][i][2])));
  ok(same && err < 0.05, `guest lane matches the host after a throw (same standing pins: ${same}, largest fallen-pin gap ${err.toFixed(3)} m)`);
  await ann.screenshot({ path: `${out}/online_10_guest_result.png` });

  // ---------- Bo's phone drops: the CPU takes Bo's turns
  await bo.close();
  await until(host, () => window.__bowl.Game.players[2].cpu >= 0, null, 8000, 'the CPU to take over');
  const nm = await host.evaluate(() => window.__bowl.Game.players[2].name);
  ok(nm === 'Bo (CPU)', 'dropped guest becomes a CPU bowler: ' + nm);
  await until(ann, () => window.__bowl.Game.players[2].cpu >= 0, null, 5000, 'the other guest to hear about it');

  // ---------- finish fast: the host bowls fixed lines, Ann's device sends hers
  await host.evaluate(() => { window.__bowl.Game.fast = true; });
  for (let n = 0; n < 2000; n++) {
    const s = await host.evaluate(() => { const { Game, mine } = window.__bowl; if (Game.phase === 'over') return 'over'; if (['pos', 'aim', 'spin', 'power'].includes(Game.phase) && Game.P.cpu < 0) { if (mine(Game.P)) { Game.release(0.15, -0.012, -0.5, 0.7); return 'h'; } return 'a'; } for (let i = 0; i < 30; i++) Game.update(1 / 60); return 'x'; });
    if (s === 'over') break;
    if (s === 'a') {
      await until(ann, () => ['pos', 'aim', 'spin', 'power'].includes(window.__bowl.Game.phase) && window.__bowl.mine(window.__bowl.Game.P), null, 5000, 'Ann turn on her device');
      // count rolls rather than watch the phase: in fast mode the host's own frame loop can finish the throw
      // and reach the next 'pos' between two polls
      const rolls = () => host.evaluate(() => window.__bowl.Game.players.reduce((n, p) => n + p.rolls.length, 0));
      const before = await rolls();
      await ann.evaluate(() => { const { Game, Online } = window.__bowl; Game.sent = true; Online.sendThrow({ y0: 0.1, ang: -0.01, spin: -0.4 }, 0.72); });
      await until(host, n => window.__bowl.Game.players.reduce((k, p) => k + p.rolls.length, 0) > n || window.__bowl.Game.phase === 'roll', before, 5000, 'the host to take the throw');
    }
  }
  await until(ann, () => window.__bowl.UI.screen === 'result', null, 8000, 'the result screen on the guest');
  const fin = [await st(host), await st(ann)];
  ok(fin[0].ph === 'over' && fin[0].rolls.join('|') === fin[1].rolls.join('|'), 'the game finishes with the same card on host and guest');
  ok(await ann.evaluate(() => /Waiting for Hana/.test(document.querySelector('.menu').textContent)), 'the guest waits for the host to start another game');
  await ann.screenshot({ path: `${out}/online_11_guest_final.png` });
  await host.evaluate(() => { window.__bowl.Game.fast = false; });
  await until(host, () => window.__bowl.UI.screen === 'result', null, 3000, 'host result');
  await host.click('[data-act=again]');
  await until(ann, () => window.__bowl.UI.screen === null && window.__bowl.Game.players.every(p => p.rolls.length === 0), null, 5000, 'Play again to reach the guest');

  // ---------- the host ends the game
  await host.keyboard.press('Escape'); await wait(150);
  await host.click('[data-act=quit]');
  await until(ann, () => window.__bowl.UI.screen === 'online', null, 8000, 'the guest to be told the host left');
  ok(await ann.evaluate(() => /The host left/.test(document.querySelector('.menu').textContent)), 'guest sees "The host left the game"');
  await ann.screenshot({ path: `${out}/online_12_host_left.png` });

  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `online FAILED (${ok.fails.length})` : 'online ok');
  await br.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(async e => {
  console.log('online FAILED', e.message);
  // show where each device was stuck
  for (const p of dbg) {
    try { console.log(JSON.stringify(await p.evaluate(() => { const { Game, UI, Net } = window.__bowl; return { role: Net.role, ph: Game.phase, cur: Game.cur, P: Game.P && [Game.P.name, Game.P.rid, Game.P.cpu], sent: Game.sent, screen: UI.screen, rolls: Game.players.map(p => p.rolls.join()) }; }))); } catch (x) { }
  }
  process.exit(1);
});
