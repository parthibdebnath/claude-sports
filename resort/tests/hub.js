// resort/tests/hub.js: the built site end to end, served over HTTP like the real host
// Checks the hub loads no game code, keyboard picking, every game opens with its way back,
// a phone layout and the "Play again" memory. Run from the repo root after node resort/build.js:
//   node resort/tests/hub.js OUTDIR    expect "hub ok", then look at the screenshots
const fs = require('fs'), path = require('path');
const { chromium, checker, wait } = require('../../shared/tests/pw');
const serve = require('../../shared/tests/serve');
const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const { srv, url } = await serve(path.resolve(__dirname, '../../site'));
  // parts that do not depend on each other, each in a browser of its own, four at a time: without a GPU one browser draws one 3D game after another
  const ok = checker(), errs = [], jobs = [], part = f => jobs.push(async () => { const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1280, height: 800 } }); try { await f(pg, br); } catch (e) { ok(false, e.message.split('\n')[0]); } await br.close(); });
  const listen = pg => { pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); }); }, hub = async pg => { listen(pg); await pg.goto(url); await pg.waitForFunction(() => window.__resort); };
  part(async pg => {
  const reqs = [];
  listen(pg);
  pg.on('request', r => reqs.push(r.url()));
  await pg.goto(url); await pg.waitForFunction(() => window.__resort);
  await wait(300); await pg.screenshot({ path: `${out}/hub_01_desktop.png`, fullPage: true });
  const info = await pg.evaluate(() => ({ open: document.querySelectorAll('#open .card').length, world: document.querySelector('#world').getAttribute('href'), nOpen: window.__resort.GAMES.length, eager: [...document.querySelectorAll('#open img')].filter(i => i.loading !== 'lazy').length }));
  // Tennis and Badminton are one game on two cards
  ok(info.open === info.nOpen && info.open >= 27, `a card for every game: ${info.open}`);
  ok(info.world === 'world/index.html' && await pg.evaluate(() => document.querySelector('#world').getBoundingClientRect().bottom < innerHeight + 4), 'the way into the resort is on top, in full on the first screen');
  // the photographs are only fetched when they are scrolled to, and every game has one
  ok(!info.eager, 'the pictures of the games wait until they are near');
  const bad = await pg.evaluate(async () => { const o = []; for (const i of document.querySelectorAll('img')) { i.loading = 'eager'; await i.decode().catch(() => { }); if (!i.naturalWidth) o.push(i.src); } return o; }); ok(!bad.length, 'every card has its picture, missing ' + bad);
  ok(reqs.filter(u => /isle-/.test(u)).length === 1, 'one picture of the island, by the time of day');
  { const mp = fs.readFileSync(path.resolve(__dirname, '../../world/src/map.js'), 'utf8'), no = await pg.evaluate(t => window.__resort.GAMES.filter(g => !t.includes(`'${g.sub}'`)).map(g => g.id), mp); ok(!no.length, 'the island says the same about each game as this page, not so: ' + no); }
  ok(!reqs.filter(u => !/\/pics\//.test(u)).some(u => /sevens-rush|bowling|courts|golf|racing|airhockey|discgolf|bumper|chess|volleyball|world\/|wikirace|wordbomb|pinball|carfootball|waterslides|athletics|skiing|dodgeball|sumo|curling|tabletennis|pool|basketball|frisbee|football|icehockey/.test(u)), 'the hub loads no game files');

  // keyboard from a fresh load: the first press picks the resort on top, then arrows move by position
  await pg.reload(); await pg.waitForFunction(() => window.__resort);
  await pg.keyboard.press('ArrowRight'); await wait(50);
  const first = await pg.evaluate(() => document.querySelector('.card.sel') && document.querySelector('.card.sel').dataset.id);
  ok(first === 'world', 'the first arrow press selects the resort, got ' + first);
  await pg.keyboard.press('ArrowDown'); await wait(50); ok(await pg.evaluate(() => !!document.querySelector('.card.sel').closest('#open')), 'Down goes on to the games');
  for (let i = 0; i < 9; i++) { await pg.keyboard.press('ArrowDown'); await wait(40); }
  ok(await pg.evaluate(() => { const c = [...document.querySelectorAll('.card')].map(e => e.getBoundingClientRect().top); return document.querySelector('.card.sel').getBoundingClientRect().top > Math.max(...c) - 20; }), 'Down reaches the last row');
  await pg.keyboard.press('ArrowUp'); await wait(50);
  ok(!!(await pg.evaluate(() => document.querySelector('.card.sel').dataset.id)), 'Up picks a game above');
  await pg.reload(); await pg.waitForFunction(() => window.__resort);
  await pg.keyboard.press('ArrowRight'); await wait(50); await pg.keyboard.press('ArrowDown'); await wait(50); for (let i = 0; i < 4; i++) { await pg.keyboard.press('ArrowLeft'); await wait(40); } await pg.keyboard.press('ArrowRight'); await wait(50);
  ok(await pg.evaluate(() => document.querySelector('.card.sel').dataset.id) === 'football', 'American Football is the second game');
  });
  part(async pg => { await hub(pg);
  await pg.focus('[data-id=bowling]');
  await pg.keyboard.press('Enter');
  await pg.waitForURL(/bowling\/index\.html$/); await pg.waitForFunction(() => window.__bowl);
  await wait(300);
  ok(!!(await pg.$('.toresort')), 'Bowling shows "Resort" on its title screen');
  await pg.screenshot({ path: `${out}/hub_02a_bowling_title.png` });
  await pg.keyboard.press('Enter'); await wait(200);
  ok(!!(await pg.$('.list [data-act=resort]')), 'Bowling offers the way back in its main menu');
  await pg.screenshot({ path: `${out}/hub_02_bowling_menu.png` });
  await pg.click('.list [data-act=resort]');
  await pg.waitForFunction(() => window.__resort);
  ok(pg.url() === url + 'index.html', 'Back to the resort lands on the hub, at ' + pg.url());
  ok(await pg.evaluate(() => document.querySelector('[data-id=bowling]').classList.contains('last')), 'the hub remembers the last game');
  await pg.screenshot({ path: `${out}/hub_03_back.png` });

  });
  part(async pg => { await hub(pg);
  // the football game, by mouse
  await pg.click('[data-id=sevens-rush]');
  await pg.waitForURL(/sevens-rush\/index\.html$/); await pg.waitForFunction(() => window.__game);
  await wait(300);
  ok(!!(await pg.$('.toresort')), 'Soccer shows "Resort" on its title screen');
  await pg.screenshot({ path: `${out}/hub_04a_sevens_title.png` });
  // Soccer reads held keys once per frame, so click Play rather than send an instant key tap
  // the Play button pulses, so it is never "stable" for Playwright: force the click
  await pg.click('[data-act=start]', { force: true }); await pg.waitForSelector('.list [data-act=resort]', { timeout: 5000 }).catch(() => { });
  ok(!!(await pg.$('.list [data-act=resort]')), 'Soccer offers the way back in its main menu');
  await pg.screenshot({ path: `${out}/hub_04_sevens_menu.png` });
  await pg.click('.list [data-act=resort]');
  await pg.waitForFunction(() => window.__resort);
  ok(pg.url() === url + 'index.html', 'Soccer returns to the hub');

  });
  part(async pg => { await hub(pg);
  // the island: in from the top panel, into a game, out through the game's pause menu, and back to this page
  await pg.click('#world'); await pg.waitForURL(/world\/index\.html$/); await pg.waitForFunction(() => window.__world && !__world.Iris.busy()); ok(true, 'the panel opens the island'); await pg.screenshot({ path: `${out}/hub_08_world.png` });
  await pg.evaluate(() => __world.Sim.atDoor(__world.VENUES.find(v => v.id === 'pinball'))); await wait(200); await pg.keyboard.press('Space'); await pg.waitForFunction(() => window.__pinball); await wait(200);
  await pg.evaluate(() => { __pinball.UI.act_go(); }); await wait(400); await pg.keyboard.press('Escape'); await wait(200); ok(!!(await pg.$('.menu.pause [data-act=resort]')), 'a game\'s pause menu has the way back'); await pg.screenshot({ path: `${out}/hub_09_pause.png` });
  await pg.click('[data-act=resort]'); await pg.waitForFunction(() => window.__world && !__world.Iris.busy()); ok(await pg.evaluate(() => __world.Sim.near && __world.Sim.near.v.id === 'pinball'), 'which leads out of that game\'s door'); await pg.screenshot({ path: `${out}/hub_10_out.png` });
  await pg.keyboard.press('Escape'); await wait(150); await pg.click('[data-act=resort]'); await pg.waitForFunction(() => window.__resort); ok(pg.url() === url + 'index.html', 'and the island\'s menu leads back here');

  });
  part(async pg => { await hub(pg);
  // Tennis and Badminton: each card opens its own sport, and both ways back reach the hub
  for (const sp of ['tennis', 'badminton']) {
    await pg.click(`[data-id=${sp}]`);
    await pg.waitForURL(new RegExp(`courts/index\\.html\\?sport=${sp}$`)); await pg.waitForFunction(() => window.__courts);
    await wait(300);
    ok(await pg.evaluate(s => window.__courts.SPORTS[['tennis', 'badminton'][window.__courts.SETTINGS.sport]].id === s, sp), `the ${sp} card opens Tennis and Badminton on ${sp}`);
    await pg.screenshot({ path: `${out}/hub_07_${sp}_title.png` });
    await pg.click('.toresort');
    await pg.waitForFunction(() => window.__resort);
    ok(await pg.evaluate(s => document.querySelector(`[data-id=${s}]`).classList.contains('last'), sp), `back at the hub, ${sp} is remembered as the last game`);
  }

  });
  const DISK = [['sevens-rush', '__game'], ['bowling', '__bowl'], ['tennis', '__courts'], ['golf', '__golf'], ['racing', '__race'], ['airhockey', '__puck'], ['discgolf', '__disc'], ['bumper', '__bump'], ['chess', '__chess'], ['volleyball', '__volley'], ['wikirace', '__wiki'], ['wordbomb', '__bomb'], ['pinball', '__pinball'], ['carfootball', '__carfoot'], ['waterslides', '__slide'], ['athletics', '__track'], ['skiing', '__ski'], ['dodgeball', '__dodge'], ['sumo', '__sumo'], ['curling', '__curl'], ['tabletennis', '__table'], ['pool', '__pool'], ['basketball', '__hoop'], ['frisbee', '__fris'], ['football', '__foot'], ['icehockey', '__ice']];
  for (let q = 0; q < 5; q++) { const part_ = DISK.filter((_, i) => i % 5 === q); part(async fp => {
  // the site opened from disk (file://): folder links do not resolve there, so every link names index.html
  fp.on('pageerror', e => errs.push('file: ' + e.message));
  await fp.goto('file:///' + path.resolve(__dirname, '../../site/index.html').replace(/\\/g, '/')); await fp.waitForFunction(() => window.__resort);
  for (const [id, hook] of part_) {
    await fp.click(`[data-id=${id}]`);
    const loaded = await fp.waitForFunction(h => !!window[h], hook, { timeout: 8000 }).then(() => true, () => false);
    ok(loaded, `from disk, the ${id} card opens the game`);
    if (!loaded) continue;
    await wait(300); await fp.click('.toresort');
    ok(await fp.waitForFunction(() => !!window.__resort, null, { timeout: 8000 }).then(() => true, () => false), `from disk, ${id}'s "Resort" button returns to the hub`);
  }

  }); }
  part(async (pg, br) => {
  // phone, portrait and landscape
  const ph = await br.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  ph.on('pageerror', e => errs.push('phone: ' + e.message));
  await ph.goto(url); await ph.waitForFunction(() => window.__resort); await wait(300);
  const over = await ph.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!over, 'no sideways scrolling on a phone');
  await ph.screenshot({ path: `${out}/hub_05_phone.png`, fullPage: true });
  await ph.setViewportSize({ width: 844, height: 390 }); await wait(300);
  await ph.screenshot({ path: `${out}/hub_06_phone_landscape.png` });
  await ph.tap('[data-id=bowling]');
  await ph.waitForFunction(() => window.__bowl);
  ok(/bowling/.test(ph.url()), 'a tap opens a game on a phone');

  });
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  console.log(ok.fails.length ? `hub FAILED (${ok.fails.length})` : 'hub ok');
  srv.close(); process.exit(ok.fails.length ? 1 : 0);
})().catch(e => { console.log('hub FAILED', e.message); process.exit(1); });
