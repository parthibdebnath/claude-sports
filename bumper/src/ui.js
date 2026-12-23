// ui.js: the match flow (rounds, banners, the knock-off feed), menus, touch controls, main loop and boot

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)

// the controls line shown during the first countdown, built from the current key bindings
function helpText(humans) {
  const I = Input, p1 = I.label('up') + I.label('left') + I.label('down') + I.label('right'), p2 = I.label('up2') + I.label('left2') + I.label('down2') + I.label('right2');
  if (I.last === 'touch') return 'Drag on the left side to drive, tap Boost to charge';
  if (I.last === 'pad') return humans > 1 ? 'Each gamepad: stick to drive, A to boost' : 'Stick to drive, A to boost';
  if (humans > 1) return `P1: ${p1} and ${I.label('act')} · P2: ${p2} and ${I.label('act2')}`;
  return `${p1} or ${p2} to drive, ${I.label('act')} to boost`;
}

// ---------- the current match, and the CPU-only arena shown behind the menus
const Game = {
  m: null, demo: null, feed: [], banner: null, lastCount: 0, help: '',
  start(s) {
    Sfx.unlock(); this.demo = null; Fx.clear();
    this.m = new Match({ humans: s.humans, level: s.level, need: ROUND_OPTS[s.rounds], seed: (Math.random() * 1e9) | 0, sfx: true });
    this.feed.length = 0; this.banner = null; this.lastCount = COUNT + 1; this.help = helpText(s.humans); Cam.snap = true; Cam.shake = 0;
  },
  // four CPU cars a few seconds into a round, drawn once as the still picture behind the menus
  startDemo() {
    this.m = null; Fx.clear();
    this.demo = new Match({ humans: 0, level: 1, need: 99, seed: (Math.random() * 1e9) | 0, count: false });
    this.demo.advance(2.5); Cam.snap = true; Cam.still = false;
  },
  update(dt) {
    const M = this.m, solo = M.humans === 1;
    for (const c of M.cars) if (c.human) playerInput(c.human, solo, c.in);
    M.update(dt);
    for (const e of M.ev) this.event(e);
    M.ev.length = 0;
    const cnt = M.phase === 'count' ? Math.ceil(-M.t) : 0;
    if (cnt !== this.lastCount) { if (cnt > 0) Sfx.beep(520); this.lastCount = cnt; }
    if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    for (const e of this.feed) e.age += dt;
    if (this.feed.length > 6) this.feed.shift();
    let v = -1, th = 0;
    if (M.phase === 'play') for (const c of M.cars) if (c.human && c.alive && c.speed > v) { v = c.speed; th = c.th; }
    Sfx.hum(v, th);
    if (M.done) UI.finish();
  },
  event(e) {
    const M = this.m;
    if (e.k === 'go') Sfx.beep(1040, 0.45);
    else if (e.k === 'bump') { Sfx.thud(e.v); Fx.hit(e.x, e.y, e.v); if (SETTINGS.shake && e.v > 7) Cam.shake = Math.min(1, Cam.shake + (e.v - 6) * 0.07); }
    else if (e.k === 'boost') Sfx.zap();
    else if (e.k === 'fall') {
      Sfx.fall();
      const c = e.car, you = c.name === 'You';
      this.feed.push({ text: e.by ? `${e.by.name} knocked ${you ? 'you' : c.name} off` : `${c.name} drove off the edge`, col: (e.by || c).color, age: 0 });
    } else if (e.k === 'shrink') {
      Sfx.beep(300, 0.4); this.banner = { text: 'EDGE MOVING', sub: 'The floor is getting smaller', col: '#ff5a5a', age: 0, dur: 1.8 };
    } else if (e.k === 'round') {
      Sfx.bell();
      const c = e.car, last = !!c && c.wins >= M.need, you = !!c && c.name === 'You';
      this.banner = !c ? { text: 'NO WINNER', sub: 'The last cars fell together', col: '#ffffff', age: 0, dur: END_T }
        : { text: last ? 'MATCH!' : you ? 'YOU WIN' : c.name.toUpperCase() + ' WINS', sub: last ? (you ? 'You win the match' : c.name + ' wins the match') : 'Round ' + M.round, col: c.color, age: 0, dur: END_T };
      if (last && c.human) Sfx.cheer();
    }
  },
  draw(dt) {
    const M = this.m || this.demo;
    drawView(M, M.st.alpha, dt);
    if (this.m && !UI.screen) hud(this);
  },
};

// ---------- menus
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  setup: (() => {
    const s = Object.assign({ humans: 1, level: 0, rounds: 0 }, load('setup', {}));
    s.humans = clamp(s.humans | 0, 1, 2); s.level = clamp(s.level | 0, 0, LEVELS.length - 1); s.rounds = clamp(s.rounds | 0, 0, ROUND_OPTS.length - 1); return s;
  })(),
  init() { this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title'); },
  show(name) {
    this.screen = name; this.sel = 0;
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; Touch.show(!!Game.m && !this.paused); return; }
    this.el.hidden = false; this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name]();
    Touch.show(false); this.focus();
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { const it = this.items(); it.forEach((e, i) => e.classList.toggle('on', i === this.sel)); },
  click(e) {
    Sfx.unlock();
    const lr = e.target.closest('[data-lr]'), row = e.target.closest('[data-k]'), b = e.target.closest('[data-act]');
    if (lr && row) { this.ch(row.dataset.k, +lr.dataset.lr); return; }
    if (row) { this.ch(row.dataset.k, 1); return; }
    if (b) this['act_' + b.dataset.act](b);
  },
  ch(k, d) {
    Sfx.blip(0.9);
    const s = this.setup;
    if (k === 'humans') s.humans = s.humans === 1 ? 2 : 1;
    else if (k === 'level') s.level = mod(s.level + d, LEVELS.length);
    else if (k === 'rounds') s.rounds = mod(s.rounds + d, ROUND_OPTS.length);
    else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'shake') { SETTINGS.shake = SETTINGS.shake ? 0 : 1; saveSettings(); }
    if (k === 'humans' || k === 'level' || k === 'rounds') save('setup', s);
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  // menu navigation by keyboard and gamepad (one poll per frame, done in frame()). Both players' keys work here
  nav() {
    const it = this.items(); if (!it.length) return;
    const I = Input;
    if (I.rep('down') || I.rep('down2')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (I.rep('up') || I.rep('up2')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel], left = I.pr('left') || I.pr('left2'), right = I.pr('right') || I.pr('right2');
    if (cur && cur.dataset.k && (left || right)) this.ch(cur.dataset.k, left ? -1 : 1);
    if ((I.pr('act') || I.pr('act2')) && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    if ((I.pr('back') || I.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Bumper</span><span>Cars</span></h1>
      <p class="tag">Four bumper cars, one shrinking platform. Shove the others off and be the last car standing.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'Play', 'One or two players against CPU cars'], ['help', 'How to play', 'Controls, boosts and the shrinking edge'], ['settings', 'Settings', 'Sound and screen shake']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const st = load('stats', { played: 0, won: 0 });
    return `<div class="side"><h1 class="logo small"><span>Bumper</span><span>Cars</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${st.played ? `Matches won on this device: ${st.won} of ${st.played}` : 'No matches played yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { Sfx.silence(); location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_menu() { this.show('main'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const s = this.setup;
    const rows = [['humans', 'Drivers', s.humans === 1 ? '1 player' : '2 players'], ['level', 'CPU cars', LEVELS[s.level].name], ['rounds', 'Match', 'Best of ' + (ROUND_OPTS[s.rounds] * 2 - 1)]];
    return `<div class="side wide"><h2 class="hd">Match</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`).join('')}
      <button data-i data-act="go" class="go">Start match</button><button data-i data-act="menu" class="small">Back</button></div>
      <p class="foot">Every round has four cars. CPU drivers fill the empty seats. Two players share the keyboard, or each takes a gamepad.</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() { this.paused = false; Game.start(this.setup); Input.clear(); this.show(null); },
  render_help() {
    const I = Input, p1 = I.label('up') + ' ' + I.label('left') + ' ' + I.label('down') + ' ' + I.label('right'), p2 = I.label('up2') + ' ' + I.label('left2') + ' ' + I.label('down2') + ' ' + I.label('right2');
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Goal.</b> Knock the other cars off the platform. A car whose middle goes over the edge falls out of the round. The last car left wins the round, and the first to the target number of round wins takes the match.</p>
      <p><b>Driving.</b> Push the way you want to go. The car turns to face that way and drives. Let go and it rolls to a stop.</p>
      <p><b>Boost.</b> A short burst of speed. It recharges in under three seconds, and the ring around your car fills up while it does.</p>
      <p><b>Hits.</b> Nose first hits shove hardest. A car hit on its side or tail flies further, spins and slides for a moment. A car that falls within four seconds of your hit counts as your knock-off.</p>
      <p><b>The edge.</b> After ${SHRINK_T} seconds the edge starts moving in, faster and faster, so every round ends.</p>
      <p><b>Keys.</b> Player 1: ${p1} to drive, ${I.label('act')} to boost. Player 2: ${p2} to drive, ${I.label('act2')} to boost. With one player either set works. ${I.label('pause')} pauses.</p>
      <p><b>Gamepad.</b> Stick or D-pad to drive, A, RB or RT to boost, Start to pause. <b>Touch.</b> Drag anywhere on the left side to drive and tap Boost on the right.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['shake', 'Screen shake', SETTINGS.shake ? 'On' : 'Off']];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.m || Game.m.done) return;
    this.paused = true; Sfx.silence(); this.show('pause');
  },
  render_pause() {
    const it = [['resume', 'Resume'], ['restart', 'Restart match'], ['help', 'How to play'], ['settings', 'Settings'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])];
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); },
  act_restart() { this.act_go(); },
  act_quit() { this.paused = false; Sfx.silence(); Game.startDemo(); this.show('main'); },
  // the match is over: count it and show the standings (called once by Game.update)
  finish() {
    if (this.screen) return;
    Sfx.silence();
    const st = load('stats', { played: 0, won: 0 }); st.played++; if (Game.m.winner.human) st.won++; save('stats', st);
    this.show('result'); if (Game.m.winner.human && this.setup.humans === 1) Pass.award('bumper', Game.m.level + 1, `Beat three ${LEVELS[Game.m.level].name} cars`);
  },
  render_result() {
    const M = Game.m, w = M.winner, list = M.standings();
    const head = w.name === 'You' ? 'You win!' : w.name + ' wins!';
    return `<div class="center"><h2 class="hd">${head}</h2>
      <div class="table">${list.map((c, i) => `<div class="trow${c.human ? ' me' : ''}"><span class="rk">${i + 1}</span><i class="dot" style="background:${c.color}"></i><span class="nm">${c.name}</span><small>${c.kos} knock-off${c.kos === 1 ? '' : 's'}</small><b>${c.wins}</b></div>`).join('')}</div>
      <p class="foot">Round wins on the right. CPU cars: ${LEVELS[M.level].name}.</p>
      <nav class="list row"><button data-i data-act="go"><b>Rematch</b></button><button data-i data-act="setup"><b>Change match</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`;
  },
  back_result() { this.act_quit(); },
};

// ---------- touch: a floating stick that appears under the thumb on the left side, and a Boost button on the right
const Touch = {
  el: null,
  init() {
    this.el = document.getElementById('touch');
    const b = this.el.querySelector('[data-a=act]');
    const on = e => { e.preventDefault(); Sfx.unlock(); Input.touch.act = true; Input.tap.act = true; Input.last = 'touch'; b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (x) { } };
    const off = e => { e.preventDefault(); Input.touch.act = false; b.classList.remove('down'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.move(e));
    cv.addEventListener('pointerup', e => this.up(e)); cv.addEventListener('pointercancel', e => this.up(e));
    document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  },
  down(e) {
    Sfx.unlock();
    const S = Input.stick;
    if (UI.screen || !Game.m || e.pointerType === 'mouse' || S.id >= 0 || e.clientX > W * 0.6) return;
    S.id = e.pointerId; S.on = true; S.ox = S.cx = e.clientX; S.oy = S.cy = e.clientY; S.x = S.y = 0; Input.last = 'touch';
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  },
  // the stick's base follows the thumb when it is dragged past the rim, so it never needs re-centring
  move(e) {
    const S = Input.stick; if (e.pointerId !== S.id) return;
    const rad = stickR(); let dx = e.clientX - S.ox, dy = e.clientY - S.oy; const d = Math.hypot(dx, dy);
    if (d > rad) { S.ox += dx * (1 - rad / d); S.oy += dy * (1 - rad / d); dx = e.clientX - S.ox; dy = e.clientY - S.oy; }
    S.cx = e.clientX; S.cy = e.clientY; S.x = dx / rad; S.y = dy / rad;
  },
  up(e) { if (e.pointerId === Input.stick.id) this.end(); },
  end() { const S = Input.stick; S.id = -1; S.on = false; S.x = S.y = 0; },
  show(v) { this.el.hidden = !(v && isTouch); document.getElementById('pause').hidden = !v; if (!v) { this.end(); Input.touch.act = false; } },
};

// ---------- main loop
// behind a menu the scene is a still picture with a light blur: the demo arena (never simulated after its start) or the paused or finished match
// it is drawn once, then again only after resize or startDemo. busy() is false behind a menu, so the loop drops to the idle rate (see Loop in shared/core.js)
Coach.wire(UI, { id: () => GAME_ID, two: () => UI.setup.humans === 2, medals: ['win a match against Easy cars', 'win against Medium cars', 'win against Hard cars'] });
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav(); else if (Input.pr('pause')) UI.pause();
  if (UI.screen) {
    if (Loop.attract() && Game.demo) { const D = Game.demo; D.update(dt); D.ev.length = 0; if (D.done) Game.startDemo(); Game.draw(dt); Cam.still = false; return; }
    if (Cam.still) return;
    Game.draw(0); Cam.still = true;
    // browsers without a canvas filter skip the blur and keep the sharp picture
    if (UI.screen !== 'title') { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = `blur(${2 * DPR}px)`; ctx.drawImage(cv, 0, 0); ctx.restore(); }
    return;
  }
  Cam.still = false;
  Game.update(dt);
  Game.draw(dt);
}

function boot() {
  initView(document.getElementById('game'));
  Input.init(); Touch.init(); UI.init();
  if (isTouch) Input.last = 'touch';
  Game.startDemo();
  window.__bump = { Game, UI, Match, Car, CAR, LEVELS, NAMES, COLORS, ROUND_OPTS, STEP, COUNT, NCARS, R0, SHRINK_T, END_T, FALL_T, CREDIT_T, SETTINGS, Input, Cam, Fx, playerInput, hitMass, helpText };
  // a hidden page pauses a running match and its audio and runs nothing else
  Loop.start({ frame, busy: () => !UI.screen, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
