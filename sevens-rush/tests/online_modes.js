// tests/online_modes.js: the online modes beyond the quick match, and joining a match under way
// Run: node tests/online_modes.js OUTDIR   Nothing leaves the machine: STUN is off, mDNS hiding is disabled and the tracker is local
// Covers: penalty shoot-out (mirror, tally, kicker direction), training (co-op, one half), cup (bracket on every device,
// a guest joining mid-match, finishing a match, the next round), a late guest dropping, the host ending the match
// Only link() depends on how devices find each other: change it alone if the join screens change
const { chromium } = require('../../shared/tests/pw');
const path = require('path');
const tracker = require('../../shared/tests/tracker');
const URL = process.env.GAME_URL || 'file://' + path.resolve(__dirname, '../index.html');
const OUT = process.argv[2] || '.';
(async () => {
  const tr = await tracker();
  const br = await chromium.launch({ blind: true, args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  let ok = true; const check = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) ok = false; };
  const open = async name => {
    const c = await br.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto(URL); await p.waitForTimeout(400); await p.evaluate(() => { Stage.blind = true; });   // these pages test the link, and three of them on one processor would draw at a few frames a second
    await p.evaluate(url => { Net.cfg.ice = []; Net.cfg.trackers = [url]; Net.cfg.retryMs = 500; Net.cfg.timeoutMs = 2500; SETTINGS.minutes = 2; SETTINGS.helpSeen = 3; }, tr.url);
    await p.click('[data-act=start]', { force: true }); await p.click('[data-act=online]');
    return p;
  };
  const shot = (p, f) => p.screenshot({ path: path.join(OUT, f) });
  const press = async (p, k, ms) => { await p.keyboard.down(k); await p.waitForTimeout(ms); await p.keyboard.up(k); };
  const host = await open('host'), ann = await open('ann'), bo = await open('bo');
  await host.click('[data-act=host]');
  await host.waitForFunction(() => __game.Online.inv && __game.Online.inv.code, null, { timeout: 15000 });

  // link a guest with the room code (the host may be anywhere: the room stays open while it hosts)
  const link = async (g, name) => {
    const code = await host.evaluate(() => __game.Net.code);
    await g.click('[data-act=join]');
    await g.fill('#gname', name); await g.fill('#jcode', code); await g.click('[data-act=jgo]');
    await host.waitForFunction(n => [...__game.Online.guests.values()].some(x => x.name === n), name, { timeout: 15000 });
  };
  // menus: from the host lobby to a running match in the given mode, everyone on the default sides
  const startMode = async mode => {
    await host.click('[data-act=hteams]'); await host.click(`[data-act=omode][data-m=${mode}]`);
    if (mode === 'training') await host.click('[data-act=toctrl]');
    else if (mode === 'cup') { await host.click('[data-act=cupstart]'); await host.click('[data-act=cupgo]'); }
    else await host.click('[data-act=toctrl]');
  };
  const hostSt = () => host.evaluate(() => {
    const m = __game.M; if (!m) return null;
    const s = m.set;
    return { ph: m.phase, mode: m.mode, set: s ? { type: s.type, side: s.team.side, ready: !!s.ready, tk: m.ctrls.map(c => c.player === s.taker ? (c.dev.type === 'net' ? c.dev.label : 'host') : null).find(Boolean) || null } : null, so: m.so ? m.so.k.map(a => a.slice()) : null, ctrls: m.ctrls.map(c => [c.dev.type === 'net' ? c.dev.label : 'host', c.team.side, c.nid]) };
  });
  const pageOf = { host, Ann: ann, Bo: bo };
  const waitMirror = (g, mode) => g.waitForFunction(m => __game.M && __game.M.mirror && __game.M.mode === m, mode, { timeout: 8000 });
  // set pieces wait for a human: tap pass on the page of whoever takes it
  const kickSets = async (until, ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const st = await hostSt(); if (!st || until(st)) return st;
      if (st.set && st.set.ready && st.set.tk && st.set.type !== 'pen') await press(pageOf[st.set.tk], 'KeyJ', 80);
      await host.waitForTimeout(60);
    }
    return hostSt();
  };
  const endMatch = async () => {
    await host.evaluate(() => __game.UI.pause()); await host.click('[data-act=quit]');
    await host.waitForFunction(() => __game.UI.screen === 'host', null, { timeout: 5000 });
  };

  await link(ann, 'Ann'); await ann.waitForFunction(() => __game.Online.j && __game.Online.j.open, null, { timeout: 15000 });
  await host.waitForTimeout(500);

  // ---------- shoot-out: the host (home) against Ann (away)
  await startMode('shootout');
  await host.click('[data-go]');
  await waitMirror(ann, 'shootout');
  await ann.waitForFunction(() => __game.M.so && Array.isArray(__game.M.so.k), null, { timeout: 5000 });
  check(true, 'shoot-out: the guest builds a shoot-out mirror with the tally');
  let st;
  for (let i = 0; i < 400; i++) {
    st = await hostSt();
    if (st.so[0].length + st.so[1].length >= 3) break;
    if (st.set && st.set.type === 'pen' && st.set.ready) await press(st.set.side === 0 ? host : ann, 'KeyK', 300);
    await host.waitForTimeout(100);
  }
  const kicks = st.so[0].length + st.so[1].length;
  check(kicks >= 3, 'shoot-out: three penalties taken, tally ' + JSON.stringify(st.so));
  await host.waitForTimeout(600);
  const hso = await host.evaluate(() => JSON.stringify(__game.M.so.k)), aso = await ann.evaluate(() => JSON.stringify(__game.M.so.k));
  check(hso === aso, `shoot-out: the guest's tally matches the host (${hso} / ${aso})`);
  const dirs = await ann.evaluate(() => { const m = __game.M; return m.so ? m.teams[m.so.turn].dir : null; });
  check(dirs === 1, 'shoot-out: the guest sees the kicking team attacking +x (' + dirs + ')');
  await shot(ann, 'modes_shootout_guest.png');
  await endMatch();
  await ann.waitForFunction(() => __game.UI.screen === 'join' && !__game.M, null, { timeout: 5000 });
  check(true, 'shoot-out: ending the match returns the guest to the lobby');

  // ---------- training: the host and Ann share the club, the other half is empty
  await startMode('training');
  const tctl = await host.evaluate(() => JSON.stringify(__game.UI.assign));
  await host.click('[data-go]');
  await waitMirror(ann, 'training');
  st = await hostSt();
  check(st.mode === 'training' && st.ctrls.length === 2 && st.ctrls.every(c => c[1] === 0), 'training: both humans on the club side ' + JSON.stringify(st.ctrls) + ' ' + tctl);
  const gone = await ann.evaluate(() => __game.M.players.filter(p => p.gone).length);
  check(gone === 6, 'training: the guest mirror has the other team removed except the keeper (' + gone + ' gone)');
  st = await kickSets(s => s.ph === 'play', 20000);
  check(st.ph === 'play', 'training: open play reached');
  const vx = async keys => { for (const k of keys) await ann.keyboard.down(k); await ann.waitForTimeout(700); const v = await host.evaluate(() => { const c = __game.M.ctrls.find(c => c.dev.type === 'net'); return c.player.vx; }); for (const k of keys) await ann.keyboard.up(k); return v; };
  let vr = 0, vl = 0;
  for (let t = 0; t < 4 && !(vr > 1 && vl < -1); t++) { vr = await vx(['KeyD']); vl = await vx(['KeyA']); }
  check(vr > 1 && vl < -1, `training: Ann's keys move her player on the host (${vr.toFixed(2)} / ${vl.toFixed(2)})`);
  await shot(ann, 'modes_training_guest.png');
  await endMatch();
  await ann.waitForFunction(() => __game.UI.screen === 'join' && !__game.M, null, { timeout: 5000 });

  // ---------- cup: the bracket reaches the guest, then a guest joins mid-match
  await startMode('cup');
  await ann.waitForFunction(() => __game.UI.cup && __game.UI.screen !== 'join', null, { timeout: 5000 }).catch(() => { });
  const br0 = [await host.evaluate(() => JSON.stringify(__game.UI.cup.rounds[0].map(m => [m[0], m[1]]))), await ann.evaluate(() => __game.UI.cup && JSON.stringify(__game.UI.cup.rounds[0].map(m => [m[0], m[1]])))];
  check(br0[0] === br0[1], 'cup: the guest received the same bracket ' + br0[1]);
  await host.click('[data-go]');
  await waitMirror(ann, 'cup');
  st = await hostSt();
  const side = await host.evaluate(() => __game.M.opts.userSide);
  check(st.mode === 'cup' && st.ctrls.length === 2 && st.ctrls.every(c => c[1] === side), 'cup: both humans play for the user club, side ' + side);

  // Bo connects while the match is running: pause, open the invite screen, link, resume
  await host.evaluate(() => __game.UI.pause()); await host.click('[data-act=pinvite]');
  await link(bo, 'Bo');
  await waitMirror(bo, 'cup');
  st = await hostSt();
  check(st.ctrls.length === 3 && st.ctrls.some(c => c[0] === 'Bo' && c[1] === side), 'mid-match join: Bo has a controller on the club side ' + JSON.stringify(st.ctrls));
  check(await host.evaluate(() => __game.UI.screen === 'host') && !(await host.evaluate(() => __game.M.result)), 'mid-match join: the host is on the lobby over the paused match');
  await host.evaluate(() => __game.UI.back());
  check(await host.evaluate(() => __game.UI.screen === 'pause'), 'mid-match join: back from the lobby returns to the pause menu');
  await host.click('[data-act=resume]');
  await host.waitForTimeout(800);
  const boCtl = await bo.evaluate(() => ({ n: __game.M.ctrls.length, mine: __game.M.ctrls.some(c => c.dev.id === 'me'), mode: __game.M.mode, mid: __game.M.mid, screen: __game.UI.screen }));
  const hostMid = await host.evaluate(() => __game.M.mid);
  check(boCtl.n === 3 && boCtl.mine && boCtl.mode === 'cup' && boCtl.mid === hostMid && boCtl.screen === null, 'mid-match join: Bo mirrors the running match ' + JSON.stringify(boCtl));
  const annCtl = await ann.evaluate(() => __game.M.ctrls.map(c => c.nid).join());
  check(annCtl.split(',').length === 3, "mid-match join: Ann's mirror gained Bo's controller (nids " + annCtl + ')');
  const boPl = await bo.evaluate(() => { const c = __game.M.ctrls.find(c => c.dev.id === 'me'); return !!c.player; });
  check(boPl, "mid-match join: Bo's controller has a player on the mirror");
  st = await kickSets(s => s.ph === 'play', 20000);
  const bvx = async keys => { for (const k of keys) await bo.keyboard.down(k); await bo.waitForTimeout(700); const v = await host.evaluate(() => { const c = __game.M.ctrls.find(c => c.dev.label === 'Bo'); return c.player.vx; }); for (const k of keys) await bo.keyboard.up(k); return v; };
  let bR = 0, bL = 0;
  for (let t = 0; t < 4 && !(bR > 1 && bL < -1); t++) { bR = await bvx(['KeyD']); bL = await bvx(['KeyA']); }
  check(bR > 1 && bL < -1, `mid-match join: Bo's keys move his player on the host (${bR.toFixed(2)} / ${bL.toFixed(2)})`);
  await shot(bo, 'modes_late_join_guest.png');

  // finish the match with a win for the user club: the result reaches everyone, then the bracket moves on
  await host.evaluate(() => { const m = __game.M, s = m.opts.userSide; m.teams[s].score = 1; m.teams[1 - s].score = 0; m.finish(); });
  for (const [n, p] of [['host', host], ['Ann', ann], ['Bo', bo]]) {
    await p.waitForFunction(() => __game.UI.screen === 'result', null, { timeout: 8000 }).catch(() => { });
    check(await p.evaluate(() => __game.UI.screen === 'result'), 'cup: ' + n + ' sees the result');
  }
  await host.click('[data-act=cupnext]');
  for (const [n, p] of [['host', host], ['Ann', ann], ['Bo', bo]]) {
    await p.waitForFunction(() => __game.UI.screen === 'bracket' && __game.UI.cup && __game.UI.cup.r === 1, null, { timeout: 5000 }).catch(() => { });
    check(await p.evaluate(() => __game.UI.screen === 'bracket' && __game.UI.cup.r === 1), 'cup: ' + n + ' sees the semi-final bracket');
  }
  const wins = p => p.evaluate(() => JSON.stringify(__game.UI.cup.rounds[0].map(m => m[2] && m[2].w)));
  check((await wins(host)) === (await wins(bo)), 'cup: round one results match on host and guest ' + await wins(bo));
  await shot(bo, 'modes_cup_bracket_guest.png');
  await host.click('[data-act=cupgo]'); await host.click('[data-go]');
  for (const [n, p] of [['Ann', ann], ['Bo', bo]]) { await waitMirror(p, 'cup'); check(await p.evaluate(() => __game.UI.screen === null), 'cup: ' + n + ' is in the next round'); }
  const mids = await Promise.all([host, ann, bo].map(p => p.evaluate(() => __game.M.mid)));
  check(new Set(mids).size === 1, 'cup: all three share the new match ' + mids);

  // ---------- a late guest drops: the CPU takes the player back
  await bo.context().close();
  await host.waitForFunction(() => __game.Online.guests.size === 1, null, { timeout: 8000 }).catch(() => { });
  st = await hostSt();
  check(st.ctrls.length === 2 && !st.ctrls.some(c => c[0] === 'Bo'), "late guest drop: Bo's controller is gone " + JSON.stringify(st.ctrls));
  await ann.waitForTimeout(500);
  check(await ann.evaluate(() => __game.M.ctrls.length) === 2, "late guest drop: Ann's mirror dropped it too");

  // ---------- the host abandons the cup: the guest goes back to the lobby
  await endMatch();
  await ann.waitForFunction(() => __game.UI.screen === 'join' && !__game.M && !__game.UI.cup, null, { timeout: 5000 }).catch(() => { });
  check(await ann.evaluate(() => __game.UI.screen === 'join' && !__game.M && !__game.UI.cup), 'cup: ending the match returns the guest to the lobby with no bracket');

  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no errors');
  console.log(ok && !errs.length ? 'online modes ok' : 'online modes FAILED');
  await br.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
