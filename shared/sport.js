// shared/sport.js: everything around a two-button team game that is not the game: menus, two people's input, the touch stick and
// buttons, the canvas, the still picture behind menus and the main loop. Ice Hockey, American Football and Ultimate Frisbee use it.
// Load order: core, art, figure, the game's base.js (declares GAME, ST, SETTINGS and Sfx), sim, render, sport, ui (calls boot())
// Game.hide(): true while something covers the whole 3D picture, so that it need not be drawn
// Game.rest(): true while nothing moves in play (a page being read), so that the loop may idle until the next key or tap
// GAME.turns: one set of controls that people pass round (or a game for one). GAME.move, playSub, watchSub, best(): words for the help, the menu and its foot
// Game.ptr(type, x, y, e)? gets the pointer over the canvas in play first ('down', 'move', 'up') and returns true when it used it
// GAME: { name, tag, hook ('__puck'), act, alt (button names), modes [{name, sub, humans, names}] (humans: [team, slot] per person),
//   rows [{k, name, opts, def}] (setup choices), toggles [{k, name}], keys (from stdKeys), about, tips() (help paragraphs), resultFoot(M) }
// The game's ui.js gives Game: { m, start(setup, watch), startDemo(), update(dt), draw(dt), result(M) → {head, rows, won}, tap(x, y)? (true: a tap on the canvas was used) } and a debug object

const mod = (a, n) => ((a % n) + n) % n;
const LEVEL_NAMES = ['Easy', 'Medium', 'Hard', 'Expert'];
const SOLID = typeof Stage !== 'undefined';   // on the 3D stage (shared/stage.js, shared/arena.js): the game's canvas lies over it for words and marks
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
// ---------- canvas
let cv, ctx, W = 0, H = 0, DPR = 1;
// a game whose camera never rests (GAME.light) must repaint everything, every frame. If the device cannot keep up (under about 36 frames a
// second for a second), the picture drops once from 1.5 to 1 pixel per CSS pixel. pace() is told of each frame of play
const View = {
  still: false, onResize: null, cap: DPR_CAP, avg: 16, last: 0,
  pace() { if (SOLID) return; const t = performance.now(), d = t - this.last; this.last = t; if (Post.on || d > 200 || this.cap <= 1 || DPR <= 1) return; this.avg += (d - this.avg) * 0.05; if (this.avg > 27.5) { this.cap = 1; resize(); } },
};
function resize() { const r = fitCanvas(cv, View.cap); W = r.w; H = r.h; DPR = r.dpr; View.still = false; if (SOLID && Stage.ready) Stage.resize(); if (View.onResize) View.onResize(); }

// ---------- input: actions up, down, left, right, act, alt, back, pause, and the same with a 2 for the second person
const Input = createInput(GAME.keys);
Input.pads = [0, 1].map(() => ({ x: 0, y: 0, a: false, b: false }));
Input.stick = { on: false, id: -1, x: 0, y: 0, ox: 0, oy: 0, cx: 0, cy: 0 };
Input.tb = { act: false, alt: false, tact: false, talt: false };
const latch = {}; for (const a of ['act', 'alt', 'up', 'down', 'left', 'right']) latch[a] = latch[a + '2'] = false;
const on1 = a => Input.kb[a] || latch[a] ? 1 : 0;
const pollKeys = Input.poll;
Input.poll = dt => {
  for (const k in latch) latch[k] = !!Input.tap[k];   // a tap shorter than one frame still counts
  pollKeys.call(Input, dt);
  for (const p of Input.pads) { p.x = p.y = 0; p.a = p.b = false; }
  if (!Input.gp) return; let k = 0;
  for (const g of Input.gp) {
    if (!g || !g.connected || k > 1) continue;
    const p = Input.pads[k++], b = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0, m = Math.hypot(ax, ay);
    p.x = (b(15) ? 1 : 0) - (b(14) ? 1 : 0); p.y = (b(13) ? 1 : 0) - (b(12) ? 1 : 0); if (!p.x && !p.y && m > 0.2) { const q = Math.min(1, (m - 0.2) / 0.7) / m; p.x = ax * q; p.y = ay * q; }
    p.a = !!(b(0) || b(5)); p.b = !!(b(1) || b(2) || b(7)); if (p.x || p.y || p.a || p.b) Input.last = 'pad';
  }
};
const newIn = () => ({ x: 0, y: 0, a: false, ap: false, ar: false, b: false, bp: false, br: false });
const heldA = [false, false], heldB = [false, false];
// person n's (1 or 2) input. x, y: the stick, y down the screen. a, b: held. ap, ar, bp, br: pressed and released, kept until a step has
// seen them (clearIn), because a fast screen draws frames that run no step. solo: one person has the whole keyboard and both pads
function playerInput(n, solo, out) {
  const k = Input.kb, P = Input.pads, i = n - 1, one = n === 1 || solo, two = n === 2 || solo; let x = 0, y = 0, a = false, b = false;
  if (one) { x += on1('right') - on1('left'); y += on1('down') - on1('up'); a = !!k.act || latch.act; b = !!k.alt || latch.alt; }
  if (two) { x += on1('right2') - on1('left2'); y += on1('down2') - on1('up2'); a = a || !!k.act2 || latch.act2; b = b || !!k.alt2 || latch.alt2; }
  x = clamp(x, -1, 1); y = clamp(y, -1, 1);
  if (n === 1) { const S = Input.stick, T = Input.tb; if (S.on) { x = S.x; y = S.y; } a = a || T.act || T.tact; b = b || T.alt || T.talt; }
  for (let j = 0; j < 2; j++) if (solo || j === i) { const p = P[j]; if (p.x || p.y) { x = p.x; y = p.y; } a = a || p.a; b = b || p.b; }
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  out.x = x; out.y = y; out.a = a; out.b = b; if (a && !heldA[i]) out.ap = true; if (!a && heldA[i]) out.ar = true; if (b && !heldB[i]) out.bp = true; if (!b && heldB[i]) out.br = true;
  heldA[i] = a; heldB[i] = b; return out;
}
function clearIn(q) { q.ap = q.ar = q.bp = q.br = false; }
function clearHeld() { heldA[0] = heldA[1] = heldB[0] = heldB[1] = false; Input.tb.act = Input.tb.alt = false; }
const lab = a => Input.label(a), soloLab = (a, code) => Input.keys[code] === a ? keyName(code) : lab(a);
// 'Space', 'K' and so on for hints: what this person would press on the device in use. n: 0 for the only player
const hint = (a, n = 0) => Input.last === 'touch' ? GAME[a] : Input.last === 'pad' ? (a === 'act' ? 'A' : 'B') : n === 2 ? lab(a + '2') : a === 'alt' && !n ? soloLab('alt', 'KeyK') : lab(a);

// ---------- menus
// a long name stands on two lines of the title
const LOGO = GAME.name.length > 11 ? GAME.name.split(' ') : [GAME.name];
const UI = {
  screen: 'title', paused: false, watching: false, el: null, sel: 0, setup: null,
  init() {
    const s = this.setup = Object.assign({ mode: 0 }, load('setup', {})); s.mode = clamp(s.mode | 0, 0, GAME.modes.length - 1);
    for (const r of GAME.rows) s[r.k] = clamp((s[r.k] == null ? r.def : s[r.k]) | 0, 0, r.opts.length - 1);
    this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title');
  },
  show(name) {
    this.screen = name; this.sel = 0; View.still = false;
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; Touch.show(!!Game.m && !this.paused); return; }
    this.el.hidden = false; this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name](); this.el.scrollTop = 0; Touch.show(false); this.focus();
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { this.items().forEach((e, i) => { e.classList.toggle('on', i === this.sel); if (i === this.sel && i && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }); },
  click(e) { Sfx.unlock(); const lr = e.target.closest('[data-lr]'), row = e.target.closest('[data-k]'), b = e.target.closest('[data-act]'); if (row) this.ch(row.dataset.k, lr ? +lr.dataset.lr : 1); else if (b) this['act_' + b.dataset.act](b); },
  ch(k, d) {
    Sfx.blip(0.9); const s = this.setup, r = GAME.rows.find(q => q.k === k);
    if (k === 'mode') s.mode = mod(s.mode + d, GAME.modes.length); else if (r) s[k] = mod(s[k] + d, r.opts.length); else if (k === 'light') Post.set(!Post.want); else { SETTINGS[k] = SETTINGS[k] ? 0 : 1; save('settings', SETTINGS); if (k === 'sound') Sfx.setOn(SETTINGS.sound); if (Game.setting) Game.setting(k); }
    if (k === 'mode' || r) save('setup', s); const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  nav() {
    const it = this.items(), I = Input; if (!it.length) return;
    if (I.rep('down') || I.rep('down2')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); } if (I.rep('up') || I.rep('up2')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel], l = I.pr('left') || I.pr('left2'), r = I.pr('right') || I.pr('right2'); if (cur && cur.dataset.k && (l || r)) this.ch(cur.dataset.k, l ? -1 : 1);
    if ((I.pr('act') || I.pr('act2')) && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else this['act_' + cur.dataset.act](cur); }
    else if ((I.pr('back') || I.pr('alt') || I.pr('alt2') || I.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  row(k, n, v) { return `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`; },
  list(it) { return `<nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</nav>`; },
  render_title() { return `<div class="title-wrap"><h1 class="logo${LOGO.length > 1 ? ' two' : ''}">${LOGO.map(t => `<span>${t}</span>`).join('')}</h1><p class="tag">${GAME.tag}</p><button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}<p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`; },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'Play', GAME.playSub || 'Against the CPU, or two players'], ['watch', 'Watch', GAME.watchSub || 'Two CPU teams play'], ['help', 'How to play', 'Controls and rules'], ['settings', 'Settings', GAME.toggles.map(t => t.name).join(', ')]], st = load('stats', { played: 0, won: 0 });
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    return `<div class="side"><h1 class="logo small"><span>${GAME.name}</span></h1>${this.list(it)}<p class="foot">${Pass.line(GAME_ID, GAME.medals || (GAME.rows.find(r => r.k === 'level') || { opts: LEVEL_NAMES }).opts.map(n => `beat the ${n} CPU`))}. ${GAME.best ? GAME.best() : st.played ? `Won against the CPU on this device: ${st.won} of ${st.played}` : 'No games against the CPU yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  act_resort() { location.href = window.RESORT; },   // spelled out so that it also works from disk
  act_setup() { this.show('setup'); }, act_menu() { this.show('main'); }, act_help() { this.show('help'); }, act_settings() { this.show('settings'); },
  begin(watch) { this.paused = false; this.watching = watch; Fx.clear(); Input.clear(); clearHeld(); Game.start(this.setup, watch); this.show(null); },
  act_go() { const md = GAME.modes[this.setup.mode]; Coach.first({ id: GAME_ID, name: GAME.name, two: !GAME.turns && (md.humans || []).length > 1 }, () => this.begin(false)); }, act_watch() { this.begin(true); }, act_restart() { this.begin(this.watching); },
  render_setup() { const s = this.setup, md = GAME.modes[s.mode]; return `<div class="side wide"><h2 class="hd">Match</h2><div class="list set">${this.row('mode', 'Players', md.name)}${GAME.rows.map(r => this.row(r.k, r.name, r.opts[s[r.k]])).join('')}<button data-i data-act="go" class="go">Start</button><button data-i data-act="menu" class="small">Back</button></div><p class="foot">${md.sub}.${GAME.turns ? '' : md.humans.length > 1 ? ' Share the keyboard (W A S D side and arrow side), or take a gamepad each.' : ''}</p></div>`; },
  back_setup() { this.show('main'); },
  render_help() { return `<div class="side coach-help"><div class="coach-card">${Coach.html(GAME_ID, { name: GAME.name, two: !GAME.turns && (GAME.modes[this.setup.mode].humans || []).length > 1, tips: [...GAME.tips(), GAME.turns ? `<b>All the keys.</b> ${lab('act')} or ${lab('act2')} is ${GAME.act}, ${lab('alt')}, K or ${lab('alt2')} is ${GAME.alt}. People take turns on the same controls.` : `<b>Two players on one keyboard.</b> P1: W A S D, ${lab('act')}, ${lab('alt')}. P2: arrows, ${lab('act2')}, ${lab('alt2')}. Or a gamepad each.`] })}</div><button data-i data-act="back" class="go">Got it</button></div>`; },
  act_back() { this.show(this.paused ? 'pause' : 'main'); }, back_help() { this.act_back(); }, back_settings() { this.act_back(); },
  render_settings() { return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${GAME.toggles.map(t => this.row(t.k, t.name, SETTINGS[t.k] ? 'On' : 'Off')).join('')}${this.row('light', 'Light effects', Post.want ? 'On' : 'Off')}<button data-i data-act="back" class="go">Done</button></div></div>`; },
  pause() { if (this.screen || !Game.m) return; this.paused = true; clearHeld(); this.show('pause'); },
  render_pause() { return `<div class="side"><h2 class="hd">Paused</h2>${this.list([['resume', 'Resume'], ['help', 'How to play'], ['settings', 'Settings'], ['restart', 'Restart'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])])}</div>`; },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); clearHeld(); this.show(null); },
  act_quit() { this.paused = this.watching = false; Fx.clear(); Game.startDemo(); this.show('main'); },
  // the match is over: count it (one side of people against the CPU) and show the result
  finish() { if (this.screen) return; const r = this.res = Game.result(Game.m); if (r.won != null) { const st = load('stats', { played: 0, won: 0 }); st.played++; if (r.won) st.won++; save('stats', st); } this.show('result'); const m = GAME.medal ? GAME.medal(Game.m, r, this.setup) : r.won ? this.setup.level + 1 : 0; if (m && !this.watching) Pass.award(GAME_ID, m, GAME.medals ? GAME.medals[m - 1] : `Beat the ${LEVEL_NAMES[m - 1]} CPU`); },
  render_result() { const r = this.res; return `<div class="center"><h2 class="hd">${r.head}</h2><div class="table">${r.rows.map(q => `<div class="trow"><i class="dot" style="background:${q.col}"></i><span class="nm">${q.name}</span><b>${q.score}</b></div>`).join('')}</div><p class="foot">${r.foot}</p><nav class="list row"><button data-i data-act="restart"><b>${this.watching ? 'Watch again' : 'Play again'}</b></button><button data-i data-act="setup"><b>Change match</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`; },
  back_result() { this.act_quit(); },
};

// ---------- touch: a floating stick under the left thumb, two buttons on the right (their names follow GAME.act and GAME.alt)
const stickR = () => clamp(Math.min(W, H) * 0.12, 40, 80);
const Touch = {
  el: null, b: {}, names: ['', ''],
  init() {
    this.el = document.getElementById('touch');
    for (const b of this.el.querySelectorAll('.tb')) {
      const a = b.dataset.a, T = Input.tb; this.b[a] = b;
      const off = e => { e.preventDefault(); b.classList.remove('down'); T[a] = false; };
      b.addEventListener('pointerdown', e => { e.preventDefault(); Sfx.unlock(); Input.last = 'touch'; b.classList.add('down'); T[a] = T['t' + a] = true; try { b.setPointerCapture(e.pointerId); } catch (x) { } });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
    }
    this.name(GAME.act, GAME.alt); const on = (t, f) => cv.addEventListener(t, f);
    on('pointerdown', e => { Sfx.unlock(); const S = Input.stick; if (this.ptr('down', e)) { try { cv.setPointerCapture(e.pointerId); } catch (x) { } return; } if (!UI.screen && Game.m && Game.tap && Game.tap(e.clientX, e.clientY)) return; if (UI.screen || !Game.m || UI.watching || e.pointerType === 'mouse' || S.id >= 0 || e.clientX > W * 0.55) return; S.id = e.pointerId; S.on = true; S.ox = S.cx = e.clientX; S.oy = S.cy = e.clientY; S.x = S.y = 0; Input.last = 'touch'; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    on('pointermove', e => { if (this.ptr('move', e)) return; const S = Input.stick; if (e.pointerId !== S.id) return; const R = stickR(); let dx = e.clientX - S.ox, dy = e.clientY - S.oy; const m = Math.hypot(dx, dy); if (m > R) { S.ox += dx * (1 - R / m); S.oy += dy * (1 - R / m); dx *= R / m; dy *= R / m; } S.cx = e.clientX; S.cy = e.clientY; S.x = m < R * 0.15 ? 0 : dx / R; S.y = m < R * 0.15 ? 0 : dy / R; });
    for (const t of ['pointerup', 'pointercancel']) on(t, e => { this.ptr('up', e); if (e.pointerId === Input.stick.id) this.end(); });
    document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  },
  ptr(t, e) { if (UI.screen || !Game.m || UI.watching || !Game.ptr) return false; if (t === 'down') Input.last = e.pointerType === 'mouse' ? 'mouse' : 'touch'; return !!Game.ptr(t, e.clientX, e.clientY, e); },
  // rename the buttons for the moment (touching the page only on a change). An empty name hides the button
  name(a, b) { this.set(0, this.b.act, a); this.set(1, this.b.alt, b); },
  set(i, b, s) { if (this.names[i] === s) return; this.names[i] = b.textContent = s; b.style.visibility = s ? '' : 'hidden'; },
  end() { const S = Input.stick; S.id = -1; S.on = false; S.x = S.y = 0; },
  show(v) { this.el.hidden = !(v && isTouch && !UI.watching); document.getElementById('pause').hidden = !v; if (!v) { this.end(); clearHeld(); } },
  draw() { const S = Input.stick; if (!S.on) return; const R = stickR(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.fillStyle = 'rgba(16,10,34,.25)'; ctx.beginPath(); ctx.arc(S.ox, S.oy, R, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(S.ox + S.x * R, S.oy + S.y * R, R * 0.42, 0, TAU); ctx.fill(); },
};

// ---------- main loop. Behind a menu the scene is one still, blurred picture, so busy() is false and the loop idles
// the title plays the demo behind the name for a while, then rests. Any key or tap wakes it for as long again
const attract = () => !GAME.still && !!Game.demo && Loop.attract();
function playDemo(dt) { const over = Game.st.run(dt, () => { const D = Game.demo; if (GAME.moving) GAME.moving(D, Blend.keep); D.tick(); D.ev.length = 0; return D.phase === 'over'; }); if (Game.demo.phase === 'over') Game.startDemo(); return over; }
// GAME.moving(M, f) calls f for everything that moves in a game whose drawing does not blend steps by itself
function drawNow(dt) { const M = Game.m || Game.demo, f = GAME.moving; if (f) { Blend.a = Game.st.alpha; f(M, Blend.show); } if (SOLID) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); Stage.blur = UI.screen && UI.screen !== 'title' ? 0.8 : 0; Cast.ready(); } try { Game.draw(dt); if (SOLID && !(Game.hide && Game.hide())) Stage.draw(dt); } finally { if (f) f(M, Blend.hide); } }
function frame(dt) {
  Input.poll(dt); const T = Input.tb;
  if (UI.screen) UI.nav(); else if (Input.pr('pause')) UI.pause();
  if (UI.screen) {
    T.tact = T.talt = false; if (attract()) { View.still = false; playDemo(dt); drawNow(dt); return; } if (View.still) return; View.still = true; drawNow(0);
    if (UI.screen === 'title' || SOLID) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = `blur(${2 * DPR}px)`; ctx.drawImage(cv, 0, 0); ctx.restore(); return;
  }
  if (GAME.light) View.pace(); Game.update(dt); T.tact = T.talt = false; drawNow(dt); Touch.draw();
  if (Game.m && Game.m.phase === 'over') UI.finish();
}
// gives people's input to the match's controllers and runs its fixed steps. ctl: [{n, in}]
function runMatch(M, st, dt) {
  const solo = M.ctl.length === 1; for (const c of M.ctl) { playerInput(c.n, solo, c.in); if (Game.turn) Game.turn(M, c.in); }   // turn: a camera behind the player turns the stick with it
  st.run(dt, () => { if (GAME.moving) GAME.moving(M, Blend.keep); M.tick(); for (const c of M.ctl) clearIn(c.in); return M.phase === 'over'; });
}
function boot(debug) {
  cv = document.getElementById('game'); ctx = cv.getContext('2d', { alpha: SOLID }); if (SOLID && Stage.open(cv) && Game.build) Game.build(); resize(); addEventListener('resize', resize);
  Input.init(); Touch.init(); if (isTouch) Input.last = 'touch'; Game.startDemo(); UI.init();
  window[GAME.hook] = Object.assign({ Game, UI, SETTINGS, Input, View, Touch, playerInput, Fx }, debug);
  Loop.start({ frame, busy: () => !UI.screen && !(Game.rest && Game.rest()), hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}

// ---------- drawing the three games share
// the broadcast scoreboard: names left and right, the scores in the lit block, small text under it. cols: per team. mark: which team has a yellow dot
const NUM = Array.from({ length: 100 }, (_, i) => String(i));
// Its make-up belongs to the game: GAME.board = {bg, ink, num, numInk, mid, midInk, low, line, r: corners, skew: -0.2 leans like a jersey number}
const BOARD = Object.assign({ bg: '#16183a', ink: '#fff', num: '#2b2f72', num2: '#22265a', numInk: '#fff', mid: '#0f1130', midInk: '#ffd23f', low: '#aeb2e6', mark: '#ffd23f', line: '', r: 0, skew: 0 }, GAME.board);
// dark letters on paper need no outline
function boardText(t, x, y, s, col, al, it, wt = 800) { const n = parseInt(col.slice(1, 3) || 'ff', 16); if (col.length < 5 || n > 110) return Art.txt(ctx, t, x, y, s, col, al, it, wt); ctx.font = `${it === false ? '' : 'italic '}${wt} ${s}px ${Art.FONT}`; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(t, x, y); }
function scoreboard(names, cols, score, mid, mark = -1, low = '') {
  const B = BOARD, u = clamp(Math.min(W, H) / 22, 12, 21), top = W < 560 ? 64 : Math.max(10, H * 0.02), sw = u * 2.3, mw = mid ? u * 4.6 : 0, pw = Math.min((W - mw) / 2 - sw - 10, u * 8), ph = u * 2.3, cx = W / 2, all = (pw + sw) * 2 + mw, x0 = cx - all / 2, k = B.skew * ph;
  const shape = (x, y, w, h, r) => { ctx.beginPath(); if (k) { ctx.moveTo(x - k / 2, y); ctx.lineTo(x + w - k / 2, y); ctx.lineTo(x + w + k / 2, y + h); ctx.lineTo(x + k / 2, y + h); ctx.closePath(); } else if (r) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  ctx.fillStyle = 'rgba(10,6,30,.35)'; shape(x0 - 2, top + 4, all + 4, ph, B.r); ctx.fill(); ctx.save(); shape(x0, top, all, ph, B.r * u / 21); ctx.fillStyle = B.bg; ctx.fill(); ctx.clip();
  for (let t = 0; t < 2; t++) {
    const x = t ? cx + mw / 2 + sw : x0, sx = t ? cx + mw / 2 : cx - mw / 2 - sw; ctx.fillStyle = cols[t]; shape(t ? x + pw - u * 0.45 : x, top, u * 0.45, ph); ctx.fill();
    ctx.fillStyle = B.num === 'team' ? cols[t] : t ? B.num2 : B.num; shape(sx, top, sw, ph); ctx.fill(); boardText(NUM[Math.min(99, score[t])], sx + sw / 2, top + ph / 2, u * 1.35, B.numInk, 'center', B.numInk === '#fff', 900);
    boardText(names[t], t ? x + pw - u * 0.95 : x + u * 0.95, top + ph / 2, u * 0.85, B.ink, t ? 'right' : 'left', false); if (mark === t) { ctx.fillStyle = B.mark; ctx.beginPath(); ctx.arc(t ? x + u * 0.6 : x + pw - u * 0.6, top + ph / 2, u * 0.22, 0, TAU); ctx.fill(); }
  }
  if (mid) { ctx.fillStyle = B.mid; shape(cx - mw / 2, top, mw, ph); ctx.fill(); boardText(mid, cx, top + ph * 0.4, u * 1.02, B.midInk, 'center', false); if (low) boardText(low, cx, top + ph * 0.8, u * 0.56, B.low, 'center', false, 700); }
  ctx.restore(); if (B.line) { ctx.strokeStyle = B.line; ctx.lineWidth = Math.max(2, u * 0.16); shape(x0, top, all, ph, B.r * u / 21); ctx.stroke(); }
  return top + ph;
}
// a strip across the top of the screen, h high, painted by f() (which returns a number, like scoreboard) only when key changes. Text and arcs are slow
const Panel = { c: null, g: null, key: '', v: 0 };
function panel(key, h, f) {
  key += '|' + W + '|' + DPR; const P = Panel, w = Math.ceil(W * DPR), q = Math.ceil(h * DPR); if (!P.c) { P.c = document.createElement('canvas'); P.g = P.c.getContext('2d'); }
  if (P.key !== key) { P.key = key; if (P.c.width !== w || P.c.height !== q) { P.c.width = w; P.c.height = q; } P.g.setTransform(1, 0, 0, 1, 0, 0); P.g.clearRect(0, 0, w, q); P.g.setTransform(DPR, 0, 0, DPR, 0, 0); const keep = ctx; ctx = P.g; P.v = f(P.g); ctx = keep; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(P.c, 0, 0); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); return P.v;
}
// the arrow over a person's player at screen (x, y), kept on screen when the player is not
const PCOL = ['#ffd23f', '#7cf25a'];
function marker(c, x, y, t, two) {
  const u = clamp(Math.min(W, H) / 26, 10, 18), col = PCOL[c.n - 1], off = x < u || x > W - u ? (x < u ? -1 : 1) : 0; if (off) { x = off < 0 ? u : W - u; y = clamp(y + u * 2, u * 6, H - u * 4); } else y -= Math.abs(Math.sin(t * 5)) * u * 0.25;
  ctx.save(); ctx.translate(x, y); if (off) ctx.rotate(off < 0 ? Math.PI / 2 : -Math.PI / 2); ctx.fillStyle = col; ctx.strokeStyle = Art.OUT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-u * 0.5, -u * 0.7); ctx.lineTo(u * 0.5, -u * 0.7); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); if (two) Art.txt(ctx, c.n === 1 ? 'P1' : 'P2', x, y - u * 1.4, u * 0.9, col, 'center');
}
// a helmet over a figure just drawn by Art.fig (k: pixels per metre). cage: wires over the face, else a visor
function helmet(g, f, k, col, stripe, cage) {
  const x = f.P[52], r = k * 0.2, y = f.P[53] - r * 0.1, sx = Math.cos(f.h), to = -Math.sin(f.h); g.fillStyle = col; g.strokeStyle = Art.OUT; g.lineWidth = Math.max(1, k * 0.03); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = 'rgba(44,16,74,.3)'; g.beginPath(); g.arc(x, y, r * 0.95, Math.PI * 0.5, Math.PI * 1.45); g.fill();
  if (stripe) { g.strokeStyle = stripe; g.lineWidth = r * 0.3; g.beginPath(); g.moveTo(x - sx * r * 0.5, y - r * 0.9 + Math.abs(sx) * r * 0.2); g.quadraticCurveTo(x, y - r * (1.05 - Math.max(0, -to) * 0.6), x + sx * r * 0.6, y - r * 0.55); g.stroke(); }
  if (to > -0.45) { const w = r * (0.42 + 0.4 * Math.max(0, to)), cx = x + sx * r * 0.62; g.fillStyle = cage ? '#2b1a2f' : f.look.skin; g.beginPath(); g.ellipse(cx, y + r * 0.3, w, r * 0.5, 0, 0, TAU); g.fill(); if (cage) { g.strokeStyle = '#f4f1ff'; g.lineWidth = Math.max(1, r * 0.13); g.beginPath(); for (const v of [0.12, 0.45]) { g.moveTo(cx - w, y + r * v); g.lineTo(cx + w * 1.05, y + r * v); } g.stroke(); } else { g.fillStyle = 'rgba(150,215,255,.75)'; g.fillRect(cx - w, y + r * 0.02, w * 2, r * 0.3); } }
  if (r > 5) { g.fillStyle = 'rgba(255,252,240,.6)'; g.beginPath(); g.ellipse(x + r * 0.35, y - r * 0.5, r * 0.28, r * 0.16, 0.6, 0, TAU); g.fill(); }
}
// a canvas of w by h CSS px, painted once by f(g) at ratio d. solid: f covers all of it (a background), which makes copying it about a third cheaper
function baked(w, h, d, f, solid) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * d)); c.height = Math.max(1, Math.ceil(h * d)); const g = c.getContext('2d', { alpha: !solid }); g.scale(d, d); c.w = w; c.h = h; c.d = d; f(g, w, h); return c; }
// a baked picture at its own size on whole pixels: half a pixel off costs twice as much and is less sharp. sx, sy: the shift g is under (a shake)
function stamp(g, c, x, y, sx = 0, sy = 0) {
  const q = DPR / c.d; g.setTransform(1, 0, 0, 1, 0, 0); if (q === 1) g.drawImage(c, Math.round((x + sx) * DPR), Math.round((y + sy) * DPR)); else g.drawImage(c, (x + sx) * DPR, (y + sy) * DPR, c.width * q, c.height * q); g.setTransform(DPR, 0, 0, DPR, sx * DPR, sy * DPR);
}
// baked() for a picture that covers little of its canvas: only the box that holds paint is kept, at c.x, c.y. Draw it with stamp(g, c, c.x, c.y)
function cropped(w, h, d, f) {
  const a = baked(w, h, d, f), n = a.width, p = a.getContext('2d').getImageData(0, 0, n, a.height).data; let x0 = n, x1 = 0, y0 = a.height, y1 = 0;
  for (let i = 3, j = 0; i < p.length; i += 4, j++) if (p[i]) { const x = j % n, y = j / n | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) x0 = x1 = y0 = y1 = 0; const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(a, -x0, -y0); c.d = d; c.w = c.width / d; c.h = c.height / d; c.x = x0 / d; c.y = y0 / d; return c;
}
// ---------- the tilted camera: a pitch seen from high on one side. Cam.x: the middle of the view, k: pixels per unit, y0: the screen y of the
// pitch's long axis, sx, sy: the shake. TY and TZ: how much depth and height show on screen
const TY = 0.62, TZ = 0.86, PT = [0, 0, 0, 1];
const Cam = { x: 0, k: 40, y0: 0, sh: 0, sx: 0, sy: 0 };
function proj(x, y, z) { if (SOLID) { Stage.on(x, -y, z); PT[0] = SP.x; PT[1] = SP.y; PT[3] = SP.k; Cam.k = SP.k; return PT; } PT[0] = W / 2 + (x - Cam.x) * Cam.k + Cam.sx; PT[1] = Cam.y0 + y * Cam.k * TY - z * Cam.k * TZ + Cam.sy; return PT; }
// the same for the figure kit, whose y runs up the screen, and for the effects, whose y runs down
const fpt = (x, y, z, o) => { o[0] = W / 2 + (x - Cam.x) * Cam.k + Cam.sx; o[1] = Cam.y0 - y * Cam.k * TY - z * Cam.k * TZ + Cam.sy; o[2] = y; o[3] = Cam.k; };
const wpt = (x, y, z, o) => fpt(x, -y, z, o);
// follows tx without leaving a pitch lim units long each way (0 when it all fits), and shakes
function follow(tx, lim, dt, rate, snap) {
  const c = v => lim > 0 ? clamp(v, -lim, lim) : 0; tx = c(tx); Cam.x = c(snap ? tx : Cam.x + (tx - Cam.x) * Math.min(1, dt * rate)); Cam.sh = Math.max(0, Cam.sh - dt); const q = SETTINGS.shake ? Cam.sh * 26 : 0;
  Cam.sx = (Math.random() - 0.5) * q; Cam.sy = (Math.random() - 0.5) * q; if (!q) Cam.x = Math.round(Cam.x * Cam.k * DPR) / DPR / Cam.k;
}
// copies a wide baked layer, pixel for pixel when the ratios match: whole, because naming a part of it costs half as much again (a scaled copy, several times more)
function layer(c, x, y) {
  const g = ctx, q = DPR / c.d; g.setTransform(1, 0, 0, 1, 0, 0); if (q === 1) { g.drawImage(c, Math.round(x * DPR), Math.round(y * DPR)); g.setTransform(DPR, 0, 0, DPR, 0, 0); return; } let sx = Math.round(-x * c.d), dx = 0; if (sx < 0) { dx = Math.round(-sx * q); sx = 0; }
  const sw = Math.min(c.width - sx, Math.ceil((cv.width - dx) / q)); if (sw > 0) g.drawImage(c, sx, 0, sw, c.height, dx, Math.round(y * DPR), Math.round(sw * q), Math.round(c.height * q)); g.setTransform(DPR, 0, 0, DPR, 0, 0);
}
// Art.fig for a crowd of big figures: they share one sheet with a cell each. sprites() paints half of them per frame, sprite() copies one to
// its place, which moves every frame. f.P then holds places inside the sheet, so use onto() for the screen. r: how far a tilted figure reaches (m)
const SPR = { x: 0, y: 0, f: null, c: null, g: null, n: 0, on: 0, w: 0, h: 0, ox: 0, oy: 0, per: 4 }, spt = (x, y, z, o) => { const f = SPR.f; o[0] = SPR.x + (x - f.x) * Cam.k; o[1] = SPR.y - (y - f.y) * Cam.k * TY - z * Cam.k * TZ; o[2] = y; o[3] = Cam.k; };
function sprites(list, r = 1.95) {
  const k = Cam.k, S = SPR; S.ox = Math.ceil((r * k + 4) * DPR); S.oy = Math.ceil(2.45 * k * DPR); S.w = S.ox * 2; S.h = S.oy + Math.ceil(0.95 * k * DPR); const w = S.w * S.per, h = S.h * Math.ceil(list.length / S.per); if (!S.c) { S.c = document.createElement('canvas'); S.g = S.c.getContext('2d'); } if (S.c.width !== w || S.c.height !== h) { S.c.width = w; S.c.height = h; S.on = 0; } S.n++;
  for (let i = 0; i < list.length; i++) { const f = list[i], slim = !f.tilt && !f.roll; if (S.on && (S.n + i) % 2 && f.slim === slim) continue; const cx = i % S.per * S.w, cy = (i / S.per | 0) * S.h, p = S.g; f.slim = slim; p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(cx, cy, S.w, S.h); p.setTransform(DPR, 0, 0, DPR, 0, 0); S.x = (cx + S.ox) / DPR; S.y = (cy + S.oy) / DPR; S.f = f; Art.fig(p, f, spt); } S.on = 1;
}
function sprite(g, f, i) {
  const S = SPR, q = f.slim ? Math.min(S.ox, Math.ceil((1.05 * Cam.k + 4) * DPR)) : S.ox; fpt(f.x, f.y, 0, SO); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(S.c, i % S.per * S.w + S.ox - q, (i / S.per | 0) * S.h, q * 2, S.h, Math.round(SO[0] * DPR) - q, Math.round(SO[1] * DPR) - S.oy, q * 2, S.h); g.setTransform(DPR, 0, 0, DPR, 0, 0);
}
const SO = [0, 0, 0, 1], onto = (f, j) => { fpt(f.J[j * 3], f.J[j * 3 + 1], f.J[j * 3 + 2], SO); return SO; };
// back to front: fills ORDER so that KEY (one depth per thing drawn, set by the game) rises along it
function depthSort(ORDER, KEY) { for (let i = 1; i < ORDER.length; i++) { const v = ORDER[i]; let j = i - 1; for (; j >= 0 && KEY[ORDER[j]] > KEY[v]; j--) ORDER[j + 1] = ORDER[j]; ORDER[j + 1] = v; } }
// rows of fans over a box, from the back row down
function stands(g, x0, x1, y0, y1, s, r, dim, skip = 0.07) { for (let y = y0; y <= y1; y += s * 0.82) for (let x = x0 + r() * s * 0.4; x < x1; x += s * (0.5 + r() * 0.14)) if (r() > skip) Art.fan(g, x, y, s, r, typeof dim === 'function' ? dim(y) : dim); }
