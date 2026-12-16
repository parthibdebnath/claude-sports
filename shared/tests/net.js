// shared/tests/net.js: two browser pages link through Net with the manual codes, then trade messages
// Run: node shared/tests/net.js   (needs Playwright, see CLAUDE.md). Nothing leaves the machine: STUN is turned off
const path = require('path');
const { chromium } = require('./pw');
const NET = path.resolve(__dirname, '..', 'net.js');
(async () => {
  const br = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const errs = [];
  const page = async () => {
    const pg = await br.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.setContent('<!doctype html><title>net</title>'); await pg.addScriptTag({ path: NET });
    await pg.evaluate(() => { Net.cfg.ice = []; window.got = []; window.ev = []; Net.on('msg', (m, from) => got.push([m, from])); for (const e of ['peer', 'open', 'leave', 'fail']) Net.on(e, (...a) => ev.push([e, ...a])); });
    return pg;
  };
  const host = await page(), g1 = await page(), g2 = await page();
  let ok = true; const check = (c, msg) => { if (!c) { ok = false; console.log('FAIL', msg); } };
  await host.evaluate(() => Net.host());
  const link = async (g, name) => {
    const inv = await host.evaluate(() => Net.invite());
    const reply = await g.evaluate(([c, n]) => Net.join(c, n), [inv.code, name]);
    await host.evaluate(c => Net.accept(c), reply);
    console.log(name, 'invite', inv.code.length, 'chars, reply', reply.length, 'chars');
  };
  await link(g1, 'Ann'); await link(g2, 'Bo');
  await host.waitForTimeout(1500);
  const hp = await host.evaluate(() => Net.peers());
  check(hp.length === 2 && hp.map(p => p.name).join() === 'Ann,Bo', 'host sees both guests ' + JSON.stringify(hp));
  // wrong-way codes give readable errors
  const bad = await g1.evaluate(async () => { try { await Net.accept('jabc'); return 'no error'; } catch (e) { return e.message; } });
  check(bad !== 'no error', 'bad code rejected: ' + bad);
  // messages both ways, on both channels
  await g1.evaluate(() => { Net.send({ t: 'in', v: 1 }); Net.send({ t: 'in', v: 2 }, { fast: true }); });
  await g2.evaluate(() => Net.send({ t: 'in', v: 3 }));
  await host.evaluate(() => { Net.send({ t: 'snap', n: 1 }, { fast: true }); Net.send({ t: 'ev', n: 2 }); const id = Net.peers()[0].id; Net.send({ t: 'only', n: 3 }, { to: id }); });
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
  console.log(errs.length ? 'ERRORS ' + JSON.stringify(errs) : ok ? 'net ok, no errors' : 'net FAILED');
  await br.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
