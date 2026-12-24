// shared/tests/play.js: can a person play it? Run from the repo root after building: node shared/tests/play.js [GAME…]. Expect "play ok"
// The real page is opened, a match is started from its own menu with the settings a newcomer finds there, and somebody plays it with real key and mouse
// events: their hands follow their eyes LAG seconds late (practice makes it shorter), a stick is four arrow keys, and a mouse hand has a top speed. The clock is made up, so a match
// of three minutes takes a few seconds. Checked for every game: it starts, keys do something, it ends, a newcomer wins a fair share of the matches at the
// level they get first, and there is time to answer what comes at them (`threat`: from the rival's stroke until it has to be answered)
// N=12: matches a game. LEVEL=1 KIND=regular: another pairing (prints only, checks nothing). The people themselves are in <game>/tests/person.js
const fs = require('fs'), path = require('path'), { chromium, url } = require('./pw.js'), root = path.join(__dirname, '../..');
const N = +process.env.N || 12, KIND = process.env.KIND || 'newcomer', LEVEL = process.env.LEVEL == null ? null : +process.env.LEVEL, LAG = { newcomer: 0.12, regular: 0.09, expert: 0.06 }[KIND];
// seconds to answer something that comes at you: half of the time at least, and in the worst tenth. Seeing and choosing takes 0.35 to 0.45, the hand needs the rest
const TIME = [[0.85, 0.55], [0.65, 0.42], [0.5, 0.32]];
// a game: hook, m: the match, over(m), won(m), win: the least and most share of matches a newcomer should win at first, threat(m): an id while something is coming
const sport = (hook, o = {}) => ({ hook, m: 'H.Game.m', over: 'm.phase === "over"', won: 'm.winner === 0', win: [0.4, 0.95], lvl: 'H.UI.setup.level', ...o });
const OWN = { lag: 0.015 };   // this game's person has the whole delay from eye to hand in its own numbers (react, look), so only the keyboard's is added
const AHEAD = OWN;   // a beat or a power meter is seen coming and pressed ahead for, not reacted to: the person's own numbers say how far off the press is
const race = { win: [0.3, 0.95] };   // against three others
const COURT = { ...OWN, m: 'H.Game.m', over: 'm.score.done', won: 'm.score.winner === 0', points: 'm.stats.pts', lvl: 'H.SETTINGS.cpu', threat: 'm.phase === "rally" && m.ball.live && !m.ball.dead && m.ball.lastSide === 1 && !(m.ball.serve && m.S.bounce) ? m.opHitT : 0' };
const PUCK = { m: 'H.Game.M', over: 'm.phase === "over"', won: 'm.win === 0', threat: 'm.phase === "play" && m.p.vx < -0.4 && m.last === 1 && m.p.x > -0.76 ? m.hits1 : 0' };
const AIM = { ...AHEAD, m: 'H.Game', over: 'm.phase === "over"', won: 'P[0] <= P[1]', points: 'm.players.map(p => H.cardTotal(p.card))', lvl: 'H.UI.slots[1]', level0: 1, long: 16, n: +process.env.N || 8 };
const GAMES = {
  airhockey: sport('__puck', PUCK), airhockeyKeys: sport('__puck', { dir: 'airhockey', mix: { keys: 1 }, ...PUCK }),
  basketball: sport('__hoop', OWN), football: sport('__foot', OWN), frisbee: sport('__fris', OWN), icehockey: sport('__ice', OWN), pool: sport('__pool'), curling: sport('__curl', AHEAD), skiing: sport('__ski', OWN),
  sumo: sport('__sumo', { ...OWN, threat: 'm.pl[1].st === "load" ? m.pl[1].t0 : 0' }),
  tabletennis: sport('__table', { ...OWN, threat: 'm.phase === "rally" && m.ball.live && m.ball.last === 1 && m.ball.serve !== 1 && m.arrive(m.pl[0]).t > 0 && !m.arr.out && m.arr.t < 8 ? m.rally : 0' }),
  // a throw is seen coming: the arm goes back first, so the time counts from the wind-up to the ball's arrival
  dodgeball: sport('__dodge', { ...OWN, threat: '(() => { const P = m.ctl[0].cur; for (const b of m.balls) if (b.live === 1 && !P.out && (P.x - b.x) * b.vx > 0 && Math.abs(b.y + b.vy * (P.x - b.x) / b.vx - P.y) < 0.8) { if (b.seen !== b.id) { b.seen = b.id; b.eta = b.pow * WIND + (P.x - b.x) / b.vx; } return { id: b.id, eta: b.eta }; } return 0; })()' }),
  volleyball: sport('__volley', { ...OWN, over: 'm.phase === "over" || m.done' }),
  athletics: sport('__track', { ...race, ...AHEAD }), waterslides: sport('__slide', race), carfootball: sport('__carfoot'),
  bumper: sport('__bump', { ...OWN, n: +process.env.N || 24, over: 'm.done', won: 'm.standings()[0].human > 0', ...race }),
  pinball: sport('__pinball', { lag: 0.015 }),   // flippers are timed by eye along the ball's way, which its numbers hold already
  // three games of aim, nobody hurries anybody: the lowest round or the highest score wins
  bowling: sport('__bowl', { ...AIM, won: 'P[0] >= P[1]', points: 'm.players.map(p => H.scoreCard(p.rolls).total)' }), golf: sport('__golf', { ...AIM, q: '' }), discgolf: sport('__disc', AIM),
  wordbomb: sport('__bomb', race),
  tennis: sport('__courts', { dir: 'courts', q: '?sport=tennis', ...COURT }), badminton: sport('__courts', { dir: 'courts', q: '?sport=badminton', ...COURT }),
  racing: sport('__race', { m: 'H.Game.race', over: 'm.human.fin > 0', won: 'm.human.place === 1', ...race }),
  soccer: sport('__game', { dir: 'sevens-rush', m: 'H.M', over: '!!m.result', won: 'm.teams[0].score > m.teams[1].score', points: 'm.teams.map(t => t.score)', lvl: 'H.SETTINGS.difficulty', go: 'H.UI.startMatch({ home: 0, away: 1, ctrls: [{ side: 0, dev: Devices[0] }], mode: "exhibition", needWinner: false })', win: [0.25, 0.9], keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' }, n: 6 }),
};
const CLOCK = () => {   // a clock that only moves when the test says so
  let t = 1000, id = 1, raf = []; const due = new Map(), base = Date.now(); performance.now = () => t; Date.now = () => base + t; delete window.AudioContext; delete window.webkitAudioContext;
  window.requestAnimationFrame = f => { raf.push([id, f]); return id++; }; window.cancelAnimationFrame = i => { raf = raf.filter(r => r[0] !== i); };
  window.setTimeout = (f, d = 0, ...a) => { due.set(id, { at: t + d, f: () => f(...a) }); return id++; }; window.setInterval = (f, d) => { const me = id++; const go = () => { f(); if (due.has(me)) due.set(me, { at: t + d, f: go }); }; due.set(me, { at: t + d, f: go }); return me; }; window.clearTimeout = window.clearInterval = i => { due.delete(i); };
  let s = 7; Math.random = () => { s = s + 0x6D2B79F5 | 0; let q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }; window.__seed = v => { s = v; };
  window.__tick = d => { t += d; for (const [k, v] of [...due]) if (v.at <= t && due.get(k) === v) { v.once = 1; v.f(); if (due.get(k) === v) due.delete(k); } const q = raf; raf = []; for (const [, f] of q) f(t); };
  window.__blind = () => { const P = CanvasRenderingContext2D.prototype; for (const k of ['fill', 'stroke', 'fillRect', 'drawImage', 'fillText', 'strokeText', 'strokeRect', 'clearRect', 'clip']) P[k] = () => { }; try { (0, eval)('Stage').blind = true; } catch (e) { } };
};
const PLAY = ({ g, src, kind, level, n, LAG }) => {
  const H = window[g.hook], F = 1 / 60, get = new Function('H', 'return ' + g.m), over = new Function('H', 'm', 'return ' + g.over), won = (H, m) => new Function('H', 'm', 'P', 'return ' + g.won)(H, m, pts(m)), threat = g.threat && new Function('H', 'm', 'return ' + g.threat);
  const V = new Proxy({}, { get: (_, k) => (0, eval)(k) }), mod = { exports: null }; new Function('module', src)(mod); const { bot, KINDS } = mod.exports(V), el = document.getElementById('game') || document.body;
  let now = 0; const held = {}, q = []; const key = (code, on) => { if (!!held[code] === on) return; held[code] = on; (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true })); }, soon = (code, on, d) => q.push([now + d, code, on]);
  const mouse = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, bubbles: true, cancelable: true }));
  if (level != null) new Function('H', g.lvl + ' = ' + (g.level0 && level === 3 ? 5 : level + (g.level0 || 0)))(H); const out = { win: 0, n, len: [], ends: 0, keys: 0, score: [0, 0], threats: [], level: new Function('H', 'return ' + g.lvl)(H) - (g.level0 || 0), err: '' }, go = new Function('H', g.go || 'H.UI.act_go()'), pts = m => new Function('H', 'm', 'return ' + (g.points || 'm.score && m.score.length ? m.score : null'))(H, m), K = g.keys || { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }, HL = g.lag == null ? LAG : g.lag, type = k => { for (const e of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(e, { key: k, code: k === 'Enter' ? k : 'Key' + k.toUpperCase(), bubbles: true, cancelable: true })); out.keys++; }; let step = 1 / 120; try { step = (0, eval)('STEP'); } catch (e) { }
  for (let i = 0; i < n; i++) {
    __seed(100 + i * 77); go(H); const B = bot({ ...KINDS[kind], ...g.mix }, 11 + i * 71), was = { l: false, r: false, y: 0 }, T = {}, dn = {}, BL = HL;   // both hands move together, so a dodge goes where the stick points
    const done = new Set(); let t = 0, m = get(H), id = 0, from = 0, last = null;
    while (t < (g.long ? 1800 : 900)) {
      m = get(H); if (!m || over(H, m)) break; const c = m.ctl && m.ctl[0]; let I = { x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false }, ta = false, tb = false;
      if (B.view) { const r = B(m, { now: t, mouse, el, type }); if (r) { I = r; ta = r.ap; tb = r.bp; if (r.moved) out.keys++; } }
      else { const real = c.in; c.in = Object.assign(B.keep || (B.keep = { ...I }), {}); for (let k = Math.max(1, Math.round(F / step)); k-- > 0;) { B(m); ta = ta || c.in.ap; tb = tb || c.in.bp; c.in.ap = c.in.ar = c.in.bp = c.in.br = false; } I = { ...c.in }; if (I.mx != null && !I.x) I.x = I.mx; c.in = real; }
      // hands: a stick is four keys. A press is a tap of 70 ms, or lasts as long as it is held
      const X = Math.abs(I.x) > 0.38 ? Math.sign(I.x) : 0, Y = Math.abs(I.y) > 0.38 ? Math.sign(I.y) : 0;
      const lf = I.l || X < 0, rt = I.r || X > 0; if (lf !== was.l) { soon(K.left, lf, HL); was.l = lf; out.keys++; } if (rt !== was.r) { soon(K.right, rt, HL); was.r = rt; out.keys++; } if (Y !== was.y) { soon(K.up, Y < 0, HL); soon(K.down, Y > 0, HL); was.y = Y; out.keys++; } if (!!I.s !== !!was.s) { key('ShiftLeft', !!I.s); was.s = I.s; } if (I.swit) { key('KeyQ', true); soon('KeyQ', false, 0.07); }
      for (const [k, code, tap, on] of [['a', 'Space', ta, I.a], ['b', 'KeyK', tb, I.b]]) { if ((tap || on) && !dn[code]) { dn[code] = true; soon(code, true, BL); out.keys++; T[k] = now + 0.07; } else if (!on && dn[code] && now >= T[k]) { dn[code] = false; soon(code, false, BL); } }
      for (let k = 0; k < q.length;) if (q[k][0] <= now) { key(q[k][1], q[k][2]); q.splice(k, 1); } else k++;
      if (threat) { if (m.last === 1 && last !== 1) m.hits1 = (m.hits1 || 0) + 1; last = m.last; const E = threat(H, m) || 0, e = E.id || E; if (E.eta) { if (!done.has(e)) { done.add(e); out.threats.push(E.eta); } } else if (e !== id) { if (id) out.threats.push(t - from); id = e; from = t; } }
      __tick(F * 1000); now += F; t += F; if (t > 2 && H.UI.screen && !over(H, m)) { out.err = 'a menu opened in the middle: ' + H.UI.screen; break; }
    }
    if (m && over(H, m)) { out.ends++; if (won(H, m)) out.win++; } out.len.push(t); const S = m && pts(m); if (S) { out.score[0] += S[0] / n; out.score[1] += Math.max(...[...S].slice(1)) / n; }
    for (const k in held) key(k, false); q.length = 0; for (let k = 0; k < 150; k++) __tick(F * 1000);
  }
  return out;
};
async function game(b, id) {
  const g = GAMES[id], c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), err = [], bad = []; p.on('pageerror', e => err.push(e.message)); await p.addInitScript(CLOCK);
  await p.goto(await url(path.join(root, g.dir || id, 'index.html'), g.q || '')); await p.evaluate(() => { for (let i = 0; i < 30; i++) __tick(16.7); __blind(); });
  const r = await p.evaluate(PLAY, { g, src: fs.readFileSync(path.join(root, g.dir || id, 'tests/person.js'), 'utf8'), kind: KIND, level: LEVEL, n: g.n || N, LAG }); await c.close();
  const T = r.threats.sort((x, y) => x - y), mid = T[T.length >> 1], low = T[Math.floor(T.length * 0.1)], w = r.win / r.n, need = TIME[r.level] || TIME[0], len = r.len.reduce((x, y) => x + y, 0) / r.len.length / 60;
  if (err.length) bad.push('page error: ' + err[0]); if (r.err) bad.push(r.err); if (r.ends < r.n) bad.push(`${r.n - r.ends} never ended`); if (!r.keys) bad.push('no key did anything');
  if (LEVEL == null && KIND === 'newcomer') { if (r.level) bad.push('a newcomer starts on level ' + r.level); if (w < g.win[0]) bad.push('too hard for a newcomer'); if (w > g.win[1]) bad.push('too easy'); if (len > (g.long || 8)) bad.push('long'); }
  if (T.length > 5 && (mid < need[0] || low < need[1])) bad.push(`no time to react (wanted ${need.join(' and ')} s)`);
  return { bad, line: `wins ${(w * 100).toFixed(0).padStart(3)}% on level ${r.level}, ${r.score.map(v => v.toFixed(1)).join('-')}, ${len.toFixed(1)} min` + (T.length ? `, ${mid.toFixed(2)} s to answer (worst tenth ${low.toFixed(2)})` : '') };
}
if (require.main === module) (async () => {
  const want = process.argv.slice(2), ids = want.length ? want.filter(i => GAMES[i] || console.log('skip ' + i + ': not in this test')) : Object.keys(GAMES), b = await chromium.launch(); let fail = 0;
  await Promise.all([0, 1, 2].map(async () => { for (let id; (id = ids.shift());) { let r; try { r = await game(b, id); } catch (e) { r = { bad: [e.message.split('\n').slice(0, 2).join(' ')], line: '' }; } if (r.bad.length) fail++; console.log((r.bad.length ? 'FAIL ' : 'ok   ') + id.padEnd(14) + r.line + (r.bad.length ? '  <- ' + r.bad.join(', ') : '')); } }));
  await b.close(); console.log(fail ? `play FAILED (${fail})` : 'play ok'); process.exit(fail ? 1 : 0);
})();
