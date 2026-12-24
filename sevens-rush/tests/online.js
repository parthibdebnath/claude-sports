// tests/online.js: three pages (a host and two guests) link through the online lobby and play
// Run: node tests/online.js OUTDIR   Nothing leaves the machine: STUN is off, mDNS hiding is disabled and the tracker is local
// Checks: the lobby flow, guest input moving its player on the host, the guest mirror matching the
// host's snapshots, events arriving, host pause, a guest dropping (CPU takes over) and the host dropping
const { chromium } = require('../../shared/tests/pw');
const path = require('path'), fs = require('fs');
const tracker = require('../../shared/tests/tracker');
const URL = process.env.GAME_URL || 'file://' + path.resolve(__dirname, '../index.html');
const OUT = process.argv[2] || '.';
(async () => {
  const tr = await tracker();
  const br = await chromium.launch({ blind: true, args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  let ok = true; const check = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) ok = false; };
  const open = async (name, ctx) => {
    const c = await br.newContext(ctx || { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto(URL); await p.waitForTimeout(400); await p.evaluate(() => { Stage.blind = true; });   // these pages test the link, and three of them on one processor would draw at a few frames a second
    await p.evaluate(url => { Net.cfg.ice = []; Net.cfg.trackers = [url]; Net.cfg.retryMs = 500; Net.cfg.timeoutMs = 2500; SETTINGS.minutes = 2; SETTINGS.helpSeen = 3; }, tr.url);
    await p.click('[data-act=start]', { force: true }); await p.click('[data-act=online]');
    return p;
  };
  const host = await open('host');
  const g1 = await open('ann');
  const g2 = await open('bo', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const shot = (p, f) => p.screenshot({ path: path.join(OUT, f) });

  // ---------- lobby: the host opens a room, each guest types its 6-digit code
  await host.click('[data-act=host]');
  await host.waitForFunction(() => __game.Online.inv && __game.Online.inv.code, null, { timeout: 15000 });
  const code = await host.evaluate(() => __game.Online.inv.code);
  check(/^\d{6}$/.test(code) && (await host.$eval('#rcode', e => e.textContent)).replace(/\D/g, '') === code, 'host shows a 6-digit room code ' + code);
  // a wrong code fails with a message and leaves the form usable
  await g1.click('[data-act=join]');
  await g1.evaluate(() => { Net.cfg.joinMs = 2000; });
  await g1.fill('#jcode', code === '111111' ? '222222' : '111111'); await g1.click('[data-act=jgo]');
  await g1.waitForFunction(() => __game.Online.j && __game.Online.j.err, null, { timeout: 8000 });
  check(/No open game/.test(await g1.evaluate(() => __game.Online.j.err)) && await g1.evaluate(() => __game.Online.role === null), 'a wrong code shows an error');
  await g1.evaluate(() => { Net.cfg.joinMs = 20000; });
  // typing in a code box must not reach the game's keys
  await g1.focus('#jcode'); await g1.keyboard.press('KeyK'); await g1.keyboard.press('Escape');
  check(await g1.evaluate(() => __game.UI.screen === 'join' && !KB.size), 'typing in a code box does not drive the menus');
  const link = async (g, name) => {
    if (await g.evaluate(() => __game.UI.screen !== 'join')) await g.click('[data-act=join]');
    await g.fill('#gname', name); await g.fill('#jcode', code.slice(0, 3) + ' ' + code.slice(3));
    if (name === 'Bo') await shot(g, 'online_lobby_phone_code.png');
    await g.click('[data-act=jgo]');
    await host.waitForFunction(n => [...__game.Online.guests.values()].some(x => x.name === n), name, { timeout: 15000 });
    await g.waitForFunction(() => __game.Online.j && __game.Online.j.open, null, { timeout: 15000 });
    console.log(name, 'linked with code', code);
  };
  await link(g1, 'Ann'); await link(g2, 'Bo');
  await host.waitForTimeout(1300);
  await shot(host, 'online_lobby_host.png'); await shot(g2, 'online_lobby_phone_waiting.png');
  const pings = await host.$$eval('.gl small', l => l.map(e => e.textContent));
  check(pings.length === 2 && pings.every(t => /ms/.test(t)), 'host lobby lists both guests with ping ' + JSON.stringify(pings));

  // ---------- teams and sides: host on kbA at home, Ann at home with the host, Bo away
  await host.click('[data-act=hteams]'); await host.click('[data-act=omode][data-m=exhibition]'); await host.click('[data-act=toctrl]');
  const ids = await host.evaluate(() => [...__game.Online.guests.values()].map(g => g.dev.id));
  await host.click(`.dev[data-dev="${ids[0]}"] [data-slot="0"]`);
  await host.click(`.dev[data-dev="${ids[1]}"] [data-slot="2"]`);
  await shot(host, 'online_sides.png');
  await host.click('[data-go]');
  await g1.waitForFunction(() => __game.M && __game.M.mirror, null, { timeout: 5000 });
  await g2.waitForFunction(() => __game.M && __game.M.mirror, null, { timeout: 5000 });
  const setup = await host.evaluate(() => __game.M.ctrls.map(c => [c.dev.type === 'net' ? c.dev.label : c.dev.id, c.team.side]));
  check(JSON.stringify(setup) === JSON.stringify([['kbA', 0], ['Ann', 0], ['Bo', 1]]),'host match controllers ' + JSON.stringify(setup));
  const gctl = await g1.evaluate(() => __game.M.ctrls.map(c => c.dev.id));
  check(gctl.join() === 'ghost0,me,ghost2', 'guest mirror has its own controller in the right slot ' + gctl.join());

  // ---------- scripted play: each human runs at the ball and shoots, takes set pieces with pass
  const pages = { h: host, [ids[0].slice(4)]: g1, [ids[1].slice(4)]: g2 };
  const held = new Map([[host, new Set()], [g1, new Set()], [g2, new Set()]]);
  const setKeys = async (p, want) => { const d = held.get(p); for (const k of [...d]) if (!want.has(k)) { await p.keyboard.up(k); d.delete(k); } for (const k of want) if (!d.has(k)) { await p.keyboard.down(k); d.add(k); } };
  const hostState = () => host.evaluate(() => {
    const m = __game.M; if (!m) return null;
    return { ph: m.phase, sc: m.teams.map(t => t.score), bx: m.ball.x, by: m.ball.y, c: m.ctrls.map(c => { const p = c.player; return { who: c.dev.type === 'net' ? c.dev.gid : 'h', x: p && p.x, y: p && p.y, vx: p && p.vx, dir: c.team.dir, has: !!p && m.ball.owner === p, tk: !!p && m.phase === 'set' && m.set && m.set.ready && m.set.taker === p }; }) };
  });
  const drive = async (st, only) => {
    for (const c of st.c) {
      const p = pages[c.who]; if (!p || (only && only !== c.who) || c.x == null) continue;
      const want = new Set();
      // key taps are held for a few frames: an instant down-up can fall between two polls
      if (c.tk) { await setKeys(p, want); await p.keyboard.down('KeyJ'); await p.waitForTimeout(80); await p.keyboard.up('KeyJ'); continue; }
      const tx = c.has ? c.dir * 32 : st.bx, ty = c.has ? 0 : st.by, dx = tx - c.x, dy = ty - c.y;
      if (dx > 0.4) want.add('KeyD'); if (dx < -0.4) want.add('KeyA'); if (dy > 0.4) want.add('KeyS'); if (dy < -0.4) want.add('KeyW');
      if (c.has && Math.hypot(dx, dy) < 18) { await setKeys(p, want); await p.keyboard.down('KeyK'); await p.waitForTimeout(200); await p.keyboard.up('KeyK'); continue; }
      if (Math.hypot(dx, dy) > 8) want.add('ShiftLeft');
      await setKeys(p, want);
    }
  };
  // reach open play
  for (let i = 0; i < 200; i++) { const st = await hostState(); if (st.ph === 'play') break; await drive(st); await host.waitForTimeout(50); }
  // guest input moves its player on the host
  for (const p of [host, g1, g2]) await setKeys(p, new Set());
  const annWho = ids[0].slice(4);
  // the host's view of Ann: her stick as received, her player's velocity, and what that player is doing
  const annNow = () => host.evaluate(id => { const m = __game.M, c = m.ctrls.find(c => c.dev.gid === id), p = c.player; return { rx: c.dev.remote.x, vx: p.vx, st: p.state, ph: m.phase, n: p.num }; }, annWho);
  const vxAfter = async keys => { await setKeys(g1, new Set(keys)); await g1.waitForTimeout(700); return annNow(); };
  let vR, vL;
  for (let t = 0; t < 4; t++) {
    vR = await vxAfter(['KeyD']); vL = await vxAfter(['KeyA']);
    if (vR.vx > 1 && vL.vx < -1) break;
    console.log('     retry, a phase change or tackle can interfere:', JSON.stringify([vR, vL]));
  }
  await setKeys(g1, new Set());
  check(vR.vx > 1 && vL.vx < -1, `guest keys move Ann's player on the host (vx ${vR.vx.toFixed(2)} right, ${vL.vx.toFixed(2)} left)`);
  const remote = await host.evaluate(id => { const g = __game.Online.guests.get(id); return { seq: g.dev.seq, c: g.dev.remote.c }; }, annWho);
  check(remote.seq > 30, 'host received guest input packets, seq ' + remote.seq);

  // ~20 s of play, sampling the mirror error against the host's own snapshots
  const errsM = [], lags = []; let heldN = 0, gapN = 0; const t0 = Date.now(); let n = 0, sideShot = false;
  while (Date.now() - t0 < 20000) {
    const st = await hostState(); if (!st || st.ph === 'end') break;
    await drive(st);
    if (++n % 6 === 0) {
      const gs = await g1.evaluate(() => { const m = __game.M, O = __game.Online; return { pair: O.pair, held: O.held, b: [m.ball.x, m.ball.y], p: m.players.map(p => [p.x, p.y]), live: [m.ball.x, m.ball.y] }; });
      // a held frame (render time past the newest snapshot) is counted apart: it measures packet timing, not the mirror
      if (gs.held) { heldN++; continue; }
      // the guest's pose is checked against the two snapshots the host sent with the times the guest used
      const hs = await host.evaluate(([ka, kc]) => { const S = __game.Online.sent, a = S.find(s => s.k === ka), c = S.find(s => s.k === kc); if (!a || !c) return null; return { a: { k: a.k, b: a.b, p: a.p }, c: { k: c.k, b: c.b, p: c.p }, live: [__game.M.ball.x, __game.M.ball.y] }; }, gs.pair);
      if (hs) {
        if (hs.c.k - hs.a.k > 50) gapN++;
        const f = gs.pair[2], L = (u, v) => u + (v - u) * f;
        // across a jump (a replay starting, players placed for a set piece) the guest snaps, so skip those
        const far = (a, c, o, lim) => Math.abs(c[o] - a[o]) + Math.abs(c[o + 1] - a[o + 1]) > lim;
        let e = far(hs.a.b, hs.c.b, 0, 6) ? 0 : Math.hypot(L(hs.a.b[0], hs.c.b[0]) - gs.b[0], L(hs.a.b[1], hs.c.b[1]) - gs.b[1]);
        for (let i = 0; i < gs.p.length; i++) { const o = i * 15; if (Math.abs(hs.c.p[o]) > 900 || far(hs.a.p, hs.c.p, o, 4)) continue; e = Math.max(e,Math.hypot(L(hs.a.p[o], hs.c.p[o]) - gs.p[i][0], L(hs.a.p[o + 1], hs.c.p[o + 1]) - gs.p[i][1])); }
        errsM.push(e); lags.push(Math.hypot(hs.live[0] - gs.live[0], hs.live[1] - gs.live[1]));
      }
    }
    if (!sideShot && Date.now() - t0 > 9000) {
      sideShot = true;
      const imgs = await Promise.all([host, g1, g2].map(p => p.screenshot().then(b => b.toString('base64'))));
      const cmp = await (await br.newContext({ viewport: { width: 1920, height: 560 } })).newPage();
      await cmp.setContent(`<body style="margin:0;background:#111;display:flex;gap:8px;align-items:flex-start;font:14px sans-serif;color:#fff">${imgs.map((b, i) => `<figure style="margin:0;width:${i === 2 ? 420 : 740}px"><img style="width:100%" src="data:image/png;base64,${b}"><figcaption>${['host', 'guest Ann (desktop)', 'guest Bo (phone)'][i]}</figcaption></figure>`).join('')}</body>`);
      await cmp.screenshot({ path: path.join(OUT, 'online_side_by_side.png') }); await cmp.close();
    }
    await host.waitForTimeout(40);
  }
  for (const p of [host, g1, g2]) await setKeys(p, new Set());
  errsM.sort((a, b) => a - b); lags.sort((a, b) => a - b);
  const med = a => a.length ? a[a.length >> 1] : NaN;
  check(errsM.length >= 10 && errsM[errsM.length - 1] < 0.25, `mirror matches the host's snapshots: ${errsM.length} samples, max error ${(errsM[errsM.length - 1] || 0).toFixed(3)} m`);
  console.log(`     ball distance guest vs host live (lag): median ${med(lags).toFixed(2)} m, max ${(lags[lags.length - 1] || 0).toFixed(2)} m`);
  const nheld = await g1.evaluate(() => __game.Online.nheld || 0);
  console.log(`     held samples skipped ${heldN}, samples across a missing snapshot ${gapN}, guest frames held on the newest snapshot ${nheld}`);
  await host.waitForTimeout(400);
  const hEnd = await host.evaluate(() => { const m = __game.M; return { sc: m.teams.map(t => t.score), goals: m.goals.length, clock: m.clock, half: m.half, shots: m.teams.map(t => t.stats.shots), dbg: m.dbg }; });
  const gEnd = await g1.evaluate(() => { const m = __game.M; return { sc: m.teams.map(t => t.score), goals: m.goals.length, clock: m.clock, half: m.half, nfx: __game.Online.nfx, bytes: JSON.stringify(__game.Online.buf[__game.Online.buf.length - 1]).length }; });
  check(hEnd.sc.join() === gEnd.sc.join() && hEnd.goals === gEnd.goals && Math.abs(hEnd.clock - gEnd.clock) < 1, `score, goals and clock agree: host ${JSON.stringify(hEnd)} guest ${JSON.stringify(gEnd)}`);
  check(gEnd.nfx > 20, 'guest received events (sounds, banners, particles): ' + gEnd.nfx);
  console.log('     snapshot size about', gEnd.bytes, 'bytes');

  // ---------- host pause reaches the guests (start skips a replay instead, so wait for one to end)
  await host.waitForFunction(() => ['play', 'set', 'stop'].includes(__game.M.phase), null, { timeout: 20000 }).catch(() => { });
  await host.keyboard.down('Escape'); await host.waitForTimeout(80); await host.keyboard.up('Escape'); await host.waitForTimeout(500);
  const pz = await g1.evaluate(() => { const e = document.querySelector('#netbar'); return !e.hidden && e.textContent; });
  check(pz === 'Host paused', 'guest sees the host pause: ' + pz);
  await shot(g1, 'online_guest_host_paused.png');
  await host.click('[data-act=resume]'); await host.waitForTimeout(400);
  check(await g1.evaluate(() => document.querySelector('#netbar').hidden), 'pause notice clears on resume');

  // ---------- a guest's page dies: the CPU takes Bo's player and the host is told
  const boWho = ids[1].slice(4);
  await g2.context().close();
  await host.waitForFunction(() => __game.Online.guests.size === 1, null, { timeout: 8000 }).catch(() => { });
  const afterDrop = await host.evaluate(() => ({ ctrls: __game.M.ctrls.map(c => c.dev.type === 'net' ? c.dev.label : c.dev.id), humans: __game.M.teams[1].humans.length, msg: document.querySelector('#msg').textContent, toast: __game.M.toast && __game.M.toast.text }));
  check(afterDrop.ctrls.join() === 'kbA,Ann' && afterDrop.humans === 0 && /Bo left/.test(afterDrop.msg), 'guest drop: ' + JSON.stringify(afterDrop));
  await host.waitForTimeout(500);
  const g1ctl = await g1.evaluate(() => __game.M.ctrls.map(c => c.dev.id).join());
  check(g1ctl === 'ghost0,me', 'the other guest drops Bo\'s ring too: ' + g1ctl);
  await shot(host, 'online_guest_dropped.png');
  for (let i = 0; i < 40; i++) { const st = await hostState(); if (!st) break; await drive(st, 'h'); await drive(st, annWho); await host.waitForTimeout(50); }
  for (const p of [host, g1]) await setKeys(p, new Set());

  // ---------- the host's page dies: Ann is told and goes back to the menu
  await host.context().close();
  await g1.waitForFunction(() => __game.UI.screen === 'online', null, { timeout: 8000 }).catch(() => { });
  const gone = await g1.evaluate(() => ({ screen: __game.UI.screen, M: !!__game.M, role: __game.Online.role, msg: document.querySelector('#msg').textContent }));
  check(gone.screen === 'online' && !gone.M && !gone.role && /host/i.test(gone.msg), 'host drop: ' + JSON.stringify(gone));
  await shot(g1, 'online_host_left.png');

  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no errors');
  console.log(ok && !errs.length ? 'online ok' : 'online FAILED');
  await br.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
