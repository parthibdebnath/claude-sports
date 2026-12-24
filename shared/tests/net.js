// shared/tests/net.js: pages link through Net with a 6-digit code over a local tracker, then trade messages
// Run: node shared/tests/net.js   (needs Playwright, see CLAUDE.md). Nothing leaves the machine: STUN is off and the tracker is local
const path = require('path');
const { chromium } = require('./pw');
const tracker = require('./tracker');
const NET = path.resolve(__dirname, '..', 'net.js');
(async () => {
  const tr = await tracker();
  const br = await chromium.launch({ blind: true, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errs = [];
  const page = async () => {
    const pg = await br.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.setContent('<!doctype html><title>net</title>'); await pg.addScriptTag({ path: NET });
    await pg.evaluate(url => { Net.cfg.ice = []; Net.cfg.trackers = [url]; Net.cfg.app = 'test'; Net.cfg.retryMs = 500; window.got = []; window.ev = []; Net.on('msg', (m, from) => got.push([m, from])); for (const e of ['peer', 'open', 'leave']) Net.on(e, (...a) => ev.push([e, ...a])); }, tr.url);
    return pg;
  };
  const tryJoin = (g, code, name) => g.evaluate(async ([c, n]) => { try { await Net.join(c, n); return 'ok'; } catch (e) { return e.message; } }, [code, name]);
  const host = await page(), g1 = await page(), g2 = await page();
  let ok = true; const check = (c, msg) => { if (!c) { ok = false; console.log('FAIL', msg); } };
  const code = await host.evaluate(() => Net.host());
  check(/^\d{6}$/.test(code) && code === await host.evaluate(() => Net.code), 'host code ' + code);
  // both guests join at once: an offer may reach the other guest first, so this also covers the repeat
  const t0 = Date.now();
  const [j1, j2] = await Promise.all([tryJoin(g1, code, 'Ann'), tryJoin(g2, code.slice(0, 3) + ' ' + code.slice(3), 'Bo')]);
  check(j1 === 'ok' && j2 === 'ok', 'both guests joined: ' + j1 + ' / ' + j2);
  console.log('two guests joined in', Date.now() - t0, 'ms');
  await host.waitForTimeout(800);
  const hp = await host.evaluate(() => Net.peers());
  check(hp.length === 2 && hp.map(p => p.name).sort().join() === 'Ann,Bo', 'host sees both guests ' + JSON.stringify(hp));
  // guests leave the tracker once linked: only the host is still in a room
  const inRooms = [...tr.rooms.values()].reduce((n, r) => n + r.size, 0);
  check(inRooms === 1, 'only the host stays on the tracker, devices in rooms: ' + inRooms);
  // bad codes give readable errors
  const g3 = await page();
  const short = await tryJoin(g3, '12', 'Cy');
  check(/6-digit/.test(short), 'short code rejected: ' + short);
  await g3.evaluate(() => { Net.cfg.joinMs = 2500; });
  const none = await tryJoin(g3, code === '999999' ? '999998' : '999999', 'Cy');
  check(/No open game/.test(none), 'unknown code: ' + none);
  // a full room stays silent, so the guest gets the same message
  await host.evaluate(() => { Net.cfg.maxGuests = 2; });
  const full = await tryJoin(g3, code, 'Cy');
  check(/No open game/.test(full) && await host.evaluate(() => Net.count) === 2, 'full room: ' + full);
  // messages both ways, on both channels
  await g1.evaluate(() => { Net.send({ t: 'in', v: 1 }); Net.send({ t: 'in', v: 2 }, { fast: true }); });
  await g2.evaluate(() => Net.send({ t: 'in', v: 3 }));
  await host.evaluate(() => { Net.send({ t: 'snap', n: 1 }, { fast: true }); Net.send({ t: 'ev', n: 2 }); const id = Net.peers().find(p => p.name === 'Ann').id; Net.send({ t: 'only', n: 3 }, { to: id }); });
  await host.waitForTimeout(500);
  const hg = await host.evaluate(() => got.map(g => g[0].v).sort().join());
  check(hg === '1,2,3', 'host got inputs ' + hg);
  const g1got = await g1.evaluate(() => got.map(g => g[0].t).sort().join()), g2got = await g2.evaluate(() => got.map(g => g[0].t).sort().join());
  check(g1got === 'ev,only,snap' && g2got === 'ev,snap', 'guests got ' + g1got + ' / ' + g2got);
  const opened = await g1.evaluate(() => ev.filter(e => e[0] === 'open').length);
  check(opened === 1, 'guest open event');
  await host.waitForTimeout(1200);
  const rtt = await g1.evaluate(() => Net.rtt());
  check(rtt > 0 && rtt < 200, 'ping measured ' + rtt);
  // a code already in use is swapped: Math.random picks the code, and only the code
  const hb = await page(), hc = await page();
  const cb = await hb.evaluate(() => { Math.random = () => 0.5; return Net.host(); });
  const cc = await hc.evaluate(() => { const q = [0.5, 0.25]; Math.random = () => q.length ? q.shift() : 0.75; return Net.host(); });
  check(cb === '500000' && cc === '250000', 'busy code swapped: ' + cb + ' then ' + cc);
  await hb.close(); await hc.close();
  // no tracker reachable
  const g4 = await page();
  const lost = await g4.evaluate(async () => { Net.cfg.trackers = ['ws:' + '/'.repeat(2) + '127.0.0.1:9']; Net.cfg.reachMs = 1500; try { await Net.host(); return 'no error'; } catch (e) { return e.message; } });
  check(/Could not reach/.test(lost) && await g4.evaluate(() => Net.role) === null, 'no tracker: ' + lost);
  // a guest leaves: the host hears about it
  await g2.evaluate(() => Net.close());
  await host.waitForTimeout(700);
  const left = await host.evaluate(() => ev.filter(e => e[0] === 'leave').length + ':' + Net.count);
  check(left === '1:1', 'leave seen ' + left);
  // a guest whose page dies times out
  await host.evaluate(() => { Net.cfg.timeoutMs = 2500; });
  await g1.close();
  await host.waitForTimeout(4000);
  const left2 = await host.evaluate(() => Net.count);
  check(left2 === 0, 'closed page dropped, count ' + left2);
  // the room stays open: a guest can still join after the others left
  await host.evaluate(() => { Net.cfg.maxGuests = 3; });
  await g3.evaluate(() => { Net.cfg.joinMs = 20000; });
  const late = await tryJoin(g3, code, 'Cy');
  check(late === 'ok', 'late join: ' + late);
  console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs) : ok ? 'net ok, no errors' : 'net FAILED');
  await br.close(); tr.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
