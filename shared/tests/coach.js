// shared/tests/coach.js: the first-play card, the controls checklist, medals and the light, in every game's built page
// Run from the repo root: node shared/tests/coach.js OUTDIR [GAME ...]   (tennis and badminton are two games). Expect "coach ok", then look at the cards
// For each game: the first match waits behind the card, the card names the goal, the steps and the controls for keys, gamepad and touch, the key that
// closes it does not leak into the game, the match starts, the second match starts at once, How to play shows the same card, and the light draws without errors
const fs = require('fs'), path = require('path'), { chromium, checker, wait, until } = require('./pw'), serve = require('./serve'), LESSONS = require('../lessons');
const out = process.argv[2] || '.', only = process.argv.slice(3); fs.mkdirSync(out, { recursive: true });
const root = path.resolve(__dirname, '../..'), ids = Object.keys(LESSONS).filter(i => !only.length || only.includes(i));
const href = id => id === 'tennis' || id === 'badminton' ? `courts/index.html?sport=${id}&` : id + '/index.html?';
(async () => {
  const { srv, url } = await serve(root), br = await chromium.launch({ first: true, args: ['--enable-unsafe-swiftshader'] }), ok = checker(), t0 = Date.now();
  const one = async id => {
    const c = await br.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), errs = [], say = m => `${id}: ${m}`; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load|CORS policy/.test(m.text())) errs.push(m.text()); });
    // opens the setup and presses its start button. Soccer goes through the teams and the controls
    const start = () => p.evaluate(async id => {
      const w = ms => new Promise(r => setTimeout(r, ms)), hit = s => { const b = document.querySelector(s); if (!b) throw new Error('no ' + s); b.click(); };
      if (id === 'sevens-rush') { hit('[data-act=quick]'); await w(60); hit('#menu .go'); await w(60); hit('#menu [data-go]'); } else { hit(id === 'chess' ? '.list [data-act=setup]' : '.list [data-act]'); await w(60); hit('[data-act=go]'); } await w(120);
    }, id);
    try {
      await p.goto(url + href(id) + 'light=on'); await p.waitForSelector('.press'); await wait(500);
      const stage = await p.evaluate(() => typeof Stage !== 'undefined'); if (stage) ok(await p.evaluate(() => Stage.ready && Stage.frames > 0 && getComputedStyle(document.getElementById('stage')).display !== 'none'), say('the 3D stage draws behind the title'));
      const li = stage ? { on: 1, n: 1, seen: 1 } : await p.evaluate(() => ({ on: Post.on, n: Post.frames, seen: getComputedStyle(document.getElementById('light')).display })); ok(li.on && li.n > 0 && li.seen !== 'none', say('the light draws over the title: ' + JSON.stringify(li)));
      await p.evaluate(() => document.querySelector('.press').click()); await wait(120); ok(/Next medal: bronze/.test(await p.textContent('.foot')), say('the menu names the next medal'));
      await start(); const card = () => p.evaluate(() => { const e = document.querySelector('.coach'); return e && !e.classList.contains('out') && { goal: e.querySelector('.coach-top p').textContent, how: e.querySelectorAll('.coach-mid ol li').length, rows: [...e.querySelectorAll('.ctl li')].map(l => l.textContent), art: !!e.querySelector('canvas').done, name: e.querySelector('h2').textContent, fits: e.querySelector('.coach-card').getBoundingClientRect().height <= innerHeight }; });
      const q = await card(); ok(q && q.goal === LESSONS[id].goal && q.how >= 3 && q.rows.length >= 3 && q.art && q.fits, say('the card is up with goal, steps, controls and picture: ' + JSON.stringify(q)));
      if (!q) throw new Error('no card'); await p.screenshot({ path: `${out}/coach_${id}.png` }); const kb = q.rows.join('|'), tab = async d => { await p.click(`.coach [data-dev=${d}]`); return (await card()).rows.join('|'); }; const pad = await tab('pad'), touch = await tab('touch'); ok(pad !== kb && touch !== kb && /Start/.test(pad) && /II/.test(touch) && (await tab('kb')) === kb, say('it shows gamepad and touch controls as well'));
      ok(await p.evaluate(() => { const m = document.getElementById('menu'); return !m.hidden; }), say('the match waits behind the card'));
      await p.keyboard.down('Space'); await wait(80); ok(await p.evaluate(() => { const I = typeof Input === 'object' && Input.kb; return !I || !I.act; }), say('the key that closes the card does not reach the game')); await wait(60); await p.keyboard.up('Space');
      await until(p, () => document.getElementById('menu').hidden && !Coach.open, null, 4000, 'the match'); ok(await p.evaluate(i => Coach.seen(i), id), say('it is remembered')); await wait(700);
      const bar = await p.evaluate(() => { const b = document.querySelector('.coach-bar'); return b ? b.children.length : 0; }); ok(id === 'wordbomb' || id === 'wikirace' ? true : bar >= 2, say('the checklist shows the controls: ' + bar)); await p.screenshot({ path: `${out}/first_${id}.png` });
      if (bar && id !== 'wordbomb') { await p.keyboard.press(id === 'curling' ? 'ArrowUp' : 'ArrowLeft'); await p.keyboard.press('Space'); await wait(350); ok(await p.evaluate(() => document.querySelectorAll('.chip.ok').length) >= 1, say('a used control is ticked off')); }
      // again from the start: no card
      await p.goto(url + href(id) + 'light=off'); await p.waitForSelector('.press'); await wait(200); ok(await p.evaluate(() => !Post.on && !document.querySelector('#light') && (typeof Stage === 'undefined' || Stage.q === 0)), say('light=off keeps the plain picture'));
      await p.evaluate(() => document.querySelector('.press').click()); await wait(120); await p.evaluate(() => document.querySelector('.list [data-act=help]').click()); await wait(120); ok(await p.evaluate(g => document.querySelector('#menu .coach-top p').textContent === g, LESSONS[id].goal), say('How to play shows the same card'));
      await p.evaluate(() => document.querySelector('#menu .coach-help > .go').click()); await wait(120); ok(!(await p.$('[data-k=sport]')), say('no menu switches the sport')); await start(); await wait(200); ok(await p.evaluate(() => !document.querySelector('.coach') && document.getElementById('menu').hidden), say('the second match starts at once'));
      const m = await p.evaluate(i => { const r = [Pass.award(i, 1, 'a'), Pass.award(i, 1, 'b'), Pass.award(i, 3, 'c'), Pass.award(i, 2, 'd')]; return { r, t: Pass.tier(i), e: !!document.querySelector('.medal-toast') }; }, id); ok(m.r.join() === 'true,false,true,false' && m.t === 3 && m.e, say('a medal is given once and only gets better: ' + JSON.stringify(m)));
    } catch (e) { ok(false, say(e.message.split('\n')[0])); await p.screenshot({ path: `${out}/fail_${id}.png` }).catch(() => { }); }
    ok(!errs.length, say(errs.slice(0, 3).join(' / '))); await c.close();
  };
  const q = [...ids]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
  await br.close(); srv.close(); console.log(ok.fails.length ? `${ok.fails.length} failed` : `coach ok: ${ids.length} games in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(ok.fails.length ? 1 : 0);
})();
