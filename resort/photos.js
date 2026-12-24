// resort/photos.js: takes the pictures of the hub (resort/pics/*.webp): one of every game while the computer plays it, and the island by day, at sunset and at night.
// They are photographs of our own games and nothing else, so take them again when a game changes its looks. The games must be built. From the repo root:
//   node resort/photos.js [ids…]              the pictures of SHOTS, into resort/pics/
//   node resort/photos.js --try 3 OUT [ids…]  three moments of each into OUT, to choose from. A game never goes the same way twice, so copy the best into resort/pics/ by hand
process.env.FULL = '1';
const fs = require('fs'), path = require('path'), { chromium, wait } = require('../shared/tests/pw'), root = path.resolve(__dirname, '..');
const watch = (v, lv = 2) => `(() => { const V = window.${v}; V.UI.setup.level = ${lv}; V.UI.act_watch(); })()`;
// id: [page, how a game starts, seconds into it, the part of the picture to keep: its middle and how much closer]
const SHOTS = {
  'sevens-rush': ['sevens-rush/index.html', '__game.SETTINGS.weather = 1; __game.UI.startMatch({ home: 0, away: 1, ctrls: [], mode: "exhibition" })', 14],
  bowling: ['bowling/index.html', '(() => { const b = window.__bowl; b.Game.fast = false; b.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); b.UI.show(null); })()', 5],
  tennis: ['courts/index.html?sport=tennis', '(() => { const V = window.__courts; V.UI.act_watch(); V.UI.act_go(); })()', 8, [0.5, 0.55, 1.25]], badminton: ['courts/index.html?sport=badminton', '(() => { const V = window.__courts; V.UI.act_watch(); V.UI.act_go(); })()', 8, [0.5, 0.5, 1.2]],
  golf: ['golf/index.html', '(() => { const g = window.__golf; g.Game.fast = false; g.UI.show(null); g.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); g.Game.loadHole(6); })()', 8],
  racing: ['racing/index.html', '(() => { const r = window.__race; r.UI.act_go(); r.Game.race.human.auto = true; })()', 9],
  airhockey: ['airhockey/index.html', '(() => { const P = window.__puck; P.UI.setup.mode = 0; P.UI.setup.level = 1; P.UI.act_go(); P.Game.M.ai0 = new P.Cpu(P.CPU_LEVELS[1], P.Game.M.m[0]); })()', 7, [0.5, 0.5, 1.12]],
  discgolf: ['discgolf/index.html', '(() => { const D = window.__disc; D.Game.fast = false; D.UI.show(null); D.Game.start([{ k: 2, i: 0 }, { k: 3, i: 1 }]); })()', 6],
  bumper: ['bumper/index.html', '(() => { const B = window.__bump; B.UI.setup.humans = 1; B.UI.setup.level = 1; B.UI.act_go(); const M = B.Game.m; M.cars[0].human = 0; M.cars[0].spd = 0.86; })()', 9],
  chess: ['chess/index.html', '', 6], volleyball: ['volleyball/index.html', watch('__volley'), 10, [0.5, 0.52, 1.15]], icehockey: ['icehockey/index.html', watch('__ice'), 10, [0.5, 0.45, 1.3]], football: ['football/index.html', watch('__foot'), 9, [0.55, 0.45, 1.3]], frisbee: ['frisbee/index.html', watch('__fris'), 10, [0.5, 0.36, 1.5]], basketball: ['basketball/index.html', watch('__hoop'), 10, [0.6, 0.5, 1.2]],
  pool: ['pool/index.html', watch('__pool'), 8, [0.6, 0.45, 1.3]], tabletennis: ['tabletennis/index.html', watch('__table'), 8, [0.5, 0.55, 1.25]], curling: ['curling/index.html', watch('__curl'), 9], sumo: ['sumo/index.html', watch('__sumo'), 7], dodgeball: ['dodgeball/index.html', watch('__dodge'), 9, [0.5, 0.5, 1.15]], skiing: ['skiing/index.html', watch('__ski'), 9, [0.5, 0.5, 1.25]], athletics: ['athletics/index.html', watch('__track'), 8, [0.5, 0.5, 1.3]],
  waterslides: ['waterslides/index.html', watch('__slide'), 9], carfootball: ['carfootball/index.html', watch('__carfoot'), 9], pinball: ['pinball/index.html', watch('__pinball'), 8, [0.5, 0.44, 1.75]], wordbomb: ['wordbomb/index.html', watch('__bomb'), 8, [0.62, 0.46, 1.3]], wikirace: ['wikirace/index.html', watch('__wiki'), 6, [0.6, 0.6, 1.15]],
};
const ISLE = ['isle-0', 'isle-1', 'isle-2'], CSS = 'body *{visibility:hidden!important}#stage{visibility:visible!important}';
const args = process.argv.slice(2), t = args.indexOf('--try'), tries = t < 0 ? 0 : +args[t + 1], out = tries ? args[t + 2] : path.join(__dirname, 'pics'), ids = args.slice(tries ? t + 3 : 0), list = ids.length ? ids : [...Object.keys(SHOTS), ...ISLE];
(async () => {
  fs.mkdirSync(out, { recursive: true }); const start = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // a PNG of the page, made smaller and packed as WebP by the browser itself
  const pack = async (br, p, file, w, h, c) => { const v = p.viewportSize(), z = c ? c[2] : 1, cl = (a, b) => Math.max(0, Math.min(b, a)), cw = v.width / z, ch = v.height / z, png = (await p.screenshot({ clip: { x: c ? cl(c[0] * v.width - cw / 2, v.width - cw) : 0, y: c ? cl(c[1] * v.height - ch / 2, v.height - ch) : 0, width: cw, height: ch } })).toString('base64'), q = await br.newPage(), b = await q.evaluate(async ([png, w, h]) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); return c.toDataURL('image/webp', 0.82).split(',')[1]; }, [png, w, h]); await q.close(); fs.writeFileSync(file, Buffer.from(b, 'base64')); };
  const see = async (p, on) => { await p.evaluate(on => { Stage.blind = !on; }, on); if (on) await p.evaluate(() => new Promise(r => { const f = Stage.frames; let n = 0; (function go() { if (Stage.frames > f + 2 || n++ > 100) return r(); dispatchEvent(new Event('pointermove')); setTimeout(go, 60); })(); })); };
  const one = async (br, id) => {
    const isle = ISLE.indexOf(id), s = SHOTS[id], size = isle < 0 ? { width: s[3] ? 1120 : 960, height: s[3] ? 630 : 540 } : { width: 1920, height: 820 }, p = await br.newPage({ viewport: size }), [file, q] = (s ? s[0] : 'world/index.html').split('?');
    await p.goto('file://' + path.join(root, file) + '?light=on' + (q ? '&' + q : ''), { waitUntil: 'domcontentloaded' }); await wait(1500); await p.addStyleTag({ content: CSS });
    if (isle >= 0) {   // from over the sea, south of the beach
      await p.evaluate(k => { Loop.next = () => { }; Loop.o.frame = () => { }; Scene.setup(k); Scene.grow(true); const S = Stage; S.resize(); S.S.lamps = []; S.S.box = [-30, -185, -4, 250, 20, 22]; S.S.fog = [S.S.fog[0], 160, 620, 0.7]; S.far = 900; S.near = 4; S.peep = [0, 0, 0, 0]; S.blur = 0; Cam.wide = true; Cam.box = [-60, -230, 300, 90]; const C = [84, -330, 104, 84, -93, 0, 23]; S.haze = Math.hypot(C[1] - C[4], C[2]); for (let i = 0; i < 3; i++) { S.look(...C); drawWorld(0); if (k) for (const q of K3.posts || []) S.spark(q[0], q[1], 3.6, 1.6, q[4], 0.5); Cast.ready(); S.draw(0); } }, isle); await wait(500); await pack(br, p, `${out}/${id}.webp`, 1920, 820);
    } else {
      if (s[1]) await p.evaluate(s[1]); await see(p, false); let at = 0; for (let i = 0; i < (tries || 1); i++) { const to = tries ? s[2] + i * 2.7 : s[2]; await wait((to - at) * 1000); at = to; await see(p, true); await pack(br, p, tries ? `${out}/${id}-${i}.webp` : `${out}/${id}.webp`, 640, 360, s[3]); await see(p, false); }
    }
    await p.close(); console.log(id);
  };
  const work = async () => { const br = await start(); while (list.length) { const id = list.shift(); await one(br, id).catch(e => { console.log('FAILED', id, e.message.split('\n')[0]); process.exitCode = 1; }); } await br.close(); }; await Promise.all([work(), work(), work(), work()]);
})();
