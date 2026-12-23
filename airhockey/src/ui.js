// ui.js: the match flow, pointer and key control of the mallets, menus, the main loop and boot

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const record = () => { const r = load('record', {}); return { w: [0, 1, 2, 3].map(i => (r.w && r.w[i]) | 0), l: [0, 1, 2, 3].map(i => (r.l && r.l[i]) | 0) }; };   // wins and losses per level
const MODES = ['1 player vs CPU', '2 players'];
const STUCK_TXT = ['', 'Shoot within 1', 'Shoot within 2', 'Shoot within 3'];

// ---------- the current match, or an idle table behind the menus
const Game = {
  M: new Match({ cpu: -1, goals: 7 }), live: false, stepper: new Stepper(STEP, 16),
  names: ['', ''], msg: null, flash: 0, flashCol: 0, done: false, hint: '', lastN: 0,
  // per side: kb (keys drive the mallet), dx, dy (world direction of the held keys), ptr (a pointer drives it), px, py
  ctl: [{ kb: false, dx: 0, dy: 0, ptr: false, px: 0, py: 0 }, { kb: false, dx: 0, dy: 0, ptr: false, px: 0, py: 0 }],
  start() {
    const s = UI.setup, cpu = s.mode === 0 ? s.level : -1;
    this.M = new Match({ cpu, goals: GOAL_OPTS[SETTINGS.goals] });
    this.names = cpu >= 0 ? ['You', 'CPU ' + CPU_LEVELS[cpu].name] : ['Player 1', 'Player 2'];
    this.live = true; this.done = false; this.msg = null; this.flash = 0; this.lastN = 0; this.stepper.acc = 0;
    for (const c of this.ctl) { c.kb = c.ptr = false; c.dx = c.dy = 0; }
    Ptr.release(); Fx.clear(); this.hint = this.controls(); View.dirty = true;
  },
  idle() { this.live = false; this.done = false; this.M = new Match({ cpu: -1, goals: 7 }); this.names = ['', '']; this.msg = null; this.flash = 0; Fx.clear(); Ptr.release(); View.dirty = true; },
  // the control hint shown during the countdown. Key names come from the current bindings
  controls() {
    const L = a => Input.label(a), k1 = L('up') + L('left') + L('down') + L('right'), k2 = L('p2up') + L('p2left') + L('p2down') + L('p2right');
    const solo = this.M.cpu >= 0, dev = Input.last;
    if (dev === 'touch') return solo ? 'Drag your mallet with a finger' : 'Each player drags the mallet in their own half';
    if (dev === 'pad') return solo ? 'Stick or D-pad to move · A to dash' : `Player 1: pad or ${k1} · Player 2: ${k2}, ${L('p2act')} to dash`;
    if (solo) return `Mouse, ${k1} or ${k2} to move · ${L('act')} to dash`;
    return `Player 1: ${k1}, ${L('act')} to dash · Player 2: ${k2}, ${L('p2act')} to dash`;
  },
  show(dt) { if (this.M.cpu !== 2 || this.M.phase === 'over') { this.M = new Match({ cpu: 2, cpu0: 2, goals: 7 }); this.M.phase = 'play'; } const M = this.M; this.stepper.run(dt, () => { M.step(); return false; }); for (const e of M.ev) if (e.k === 'hit' || e.k === 'wall') Fx.burst(e.x, e.y, e.v > 2 ? 5 : 2, e.k === 'hit' ? e.side : 2, 0.5); M.ev.length = 0; if (M.p.on) Fx.trail(M.p.x, M.p.y); else Fx.clearTrail(); },
  update(dt) {
    const M = this.M, two = M.cpu < 0, I = Input.s;
    // keys are read once per frame, then every step steers towards them
    for (let s = 0; s < (two ? 2 : 1); s++) {
      const c = this.ctl[s];
      let hx = 0, hy = 0;
      if (s === 0) { hx += (I.right ? 1 : 0) - (I.left ? 1 : 0); hy += (I.down ? 1 : 0) - (I.up ? 1 : 0); }
      if (s === 1 || !two) { hx += (I.p2right ? 1 : 0) - (I.p2left ? 1 : 0); hy += (I.p2down ? 1 : 0) - (I.p2up ? 1 : 0); }
      hx = clamp(hx, -1, 1); hy = clamp(hy, -1, 1);
      if (hx || hy) { dirToWorld(hx, hy); const l = Math.hypot(WX, WY); c.dx = WX / l; c.dy = WY / l; c.kb = true; c.ptr = false; }
      else c.dx = c.dy = 0;
      const dash = s === 0 ? Input.pr('act') || (!two && Input.pr('p2act')) : Input.pr('p2act'), m = M.m[s];
      if (dash && m.dash <= 0) { m.dash = DASH_T; c.kb = true; c.ptr = false; Sfx.dash(); }
    }
    this.stepper.run(dt, () => { this.control(); M.step(); return false; });
    for (const e of M.ev) this.event(e);
    M.ev.length = 0;
    if (M.phase === 'count') { const n = Math.ceil(COUNT_T - M.pt); if (n !== this.lastN && n > 0) { Sfx.beep(520); this.lastN = n; } }
    if (this.msg && (this.msg.t += dt) > this.msg.dur) this.msg = null;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.5);
    if (M.p.on && M.phase === 'play') Fx.trail(M.p.x, M.p.y);
  },
  // once per step: point each human mallet at its pointer, or along its keys
  control() {
    const M = this.M; M.keys = M.cpu >= 0 && !!this.ctl[0].kb;
    for (let s = 0; s < 2; s++) {
      if (s === 1 && M.ai) continue;
      const c = this.ctl[s], m = M.m[s];
      m.tau = 0; if (c.kb) {
        let dx = c.dx, dy = c.dy;
        if (m.dash > 0) {
          m.cap = M_DASH;
          // a dash with no direction held goes for the puck
          if (!dx && !dy && M.p.on) { dx = M.p.x - m.x; dy = M.p.y - m.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
        } else { c.run = dx || dy ? Math.min(RAMP, (c.run || 0) + STEP) : 0; m.cap = lerp(M_TAP, M_KEY, c.run / RAMP); }
        // keys cannot line a mallet up as finely as a hand can: with no key held across the table it drifts onto the puck's line by itself
        let vy = dy * m.cap; const p = M.p; if (Math.abs(dy) < 0.1 && p.on && M.phase === 'play' && p.x * m.sx > -0.35) {
          const v = p.vx * m.sx, gap = m.x * m.sx - p.x * m.sx, y = v > 0.3 && gap > 0 ? clamp(fold(p.y + p.vy * gap / v), -0.2, 0.2) : p.y; if (gap > 0) vy = clamp((y - m.y) * 9, -PULL, PULL);
        }
        const vx = dx * m.cap; m.cap = Math.hypot(vx, vy) || 1; m.aim(m.x + vx * STEP, m.y + vy * STEP);
      } else if (c.ptr) { m.cap = M_PTR; m.tau = PTR_TAU; m.aim(c.px, c.py); }
    }
  },
  event(e) {
    const M = this.M;
    if (e.k === 'go') { Sfx.beep(1040, 0.3); this.msg = { text: 'Go!', sub: '', col: '#fff6a8', t: 0, dur: 0.6 }; }
    else if (e.k === 'hit') { Sfx.clack(e.v); Fx.burst(e.x, e.y, e.v > 2.4 ? 8 : 4, e.side, 0.4 + e.v * 0.2); }
    else if (e.k === 'wall') { Sfx.tick(e.v); if (e.v > 1.8) Fx.burst(e.x, e.y, 3, 2, 0.4); }
    else if (e.k === 'goal') {
      const who = this.names[e.side];
      Sfx.horn(); View.kick = 1; proj(e.x, e.y); Stage.hit(PX, PY); this.flash = 1; this.flashCol = e.side; Fx.clearTrail(); Fx.burst(e.x, e.y, 20, e.side, 1.6);
      this.msg = { text: 'Goal!', sub: `${who === 'You' ? 'You score' : who + ' scores'} · ${M.score[0]} : ${M.score[1]}`, col: COL[e.side], t: 0, dur: GOAL_T };
    } else if (e.k === 'hand') {
      const who = this.names[e.side];
      Sfx.beep(330, 0.25); Fx.clearTrail();
      this.msg = { text: 'Too slow!', sub: `The puck goes to ${who === 'You' ? 'you' : who}`, col: '#ffd23f', t: 0, dur: 1.3 };
    } else if (e.k === 'over') this.finish(e.side);
  },
  finish(side) {
    if (this.done) return;
    const M = this.M; this.done = true;
    if (M.cpu >= 0) {
      const rec = record(); (side === 0 ? rec.w : rec.l)[M.cpu]++; save('record', rec);
      if (side === 0) Sfx.win(); else Sfx.lose();
    } else Sfx.win();
    setTimeout(() => { if (this.done && this.live && this.M === M && !UI.screen) { UI.show('result'); if (M.cpu >= 0 && M.win === 0) Pass.award('airhockey', M.cpu + 1, `Beat the ${CPU_LEVELS[M.cpu].name} CPU`); } }, 900);
  },
  // a live match runs at full frame rate, mallets follow pointers even while the puck rests
  animating() { return this.live && !UI.screen && !UI.paused; },
};

// ---------- pointers: each finger drives the mallet of the half it lands in. A mouse drives player 1 without a button
const Ptr = {
  own: [-1, -1],
  init(c) {
    c.addEventListener('pointerdown', e => this.down(e)); c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e)); c.addEventListener('pointercancel', e => this.up(e));
  },
  ok() { return Game.live && !UI.screen && !UI.paused && Game.M.phase !== 'over'; },
  set(s) { const c = Game.ctl[s]; c.ptr = true; c.kb = false; c.px = WX; c.py = WY; },
  down(e) {
    Sfx.unlock();
    if (!this.ok() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    Input.last = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    unproj(e.clientX, e.clientY);
    const s = Game.M.cpu >= 0 || WX < 0 ? 0 : 1;
    this.own[s] = e.pointerId; this.set(s);
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  },
  move(e) {
    if (!this.ok()) return;
    unproj(e.clientX, e.clientY);
    for (let s = 0; s < 2; s++) if (this.own[s] === e.pointerId) { this.set(s); return; }
    if (e.pointerType === 'mouse' && this.own[0] < 0) { Input.last = 'mouse'; this.set(0); }
  },
  up(e) { for (let s = 0; s < 2; s++) if (this.own[s] === e.pointerId) this.own[s] = -1; },
  release() { this.own[0] = this.own[1] = -1; },
};

// ---------- menus
const pr = a => Input.pr(a) || Input.pr('p2' + a), rep = a => Input.rep(a) || Input.rep('p2' + a);
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  setup: Object.assign({ mode: 0, level: 0 }, load('setup', {})),
  init() { this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title'); },
  show(name) {
    this.screen = name; this.sel = 0; View.dirty = true;
    const pb = document.getElementById('pause');
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; pb.hidden = !(Game.live && !this.paused); return; }
    pb.hidden = true; this.el.hidden = false; this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name](); this.focus();
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { const it = this.items(); this.sel = Math.min(this.sel, it.length - 1); it.forEach((e, i) => e.classList.toggle('on', i === this.sel)); },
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
    if (k === 'mode') { s.mode = 1 - s.mode; save('setup', s); }
    else if (k === 'level') { s.level = (s.level + d + 4) % 4; save('setup', s); }
    else if (k === 'goals') { SETTINGS.goals = (SETTINGS.goals + d + 3) % 3; saveSettings(); }
    else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'fx') { SETTINGS.fx = SETTINGS.fx ? 0 : 1; if (!SETTINGS.fx) Fx.clear(); saveSettings(); }
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  // menu navigation by either key set and the gamepad (one poll per frame, done in frame())
  nav() {
    const it = this.items(); if (!it.length) return;
    if (rep('down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (rep('up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel];
    if (cur && cur.dataset.k && (pr('left') || pr('right'))) this.ch(cur.dataset.k, pr('left') ? -1 : 1);
    if (pr('act') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    if ((Input.pr('back') || Input.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  row(k, name, val) { return `<div class="srow" data-i data-k="${k}"><span>${name}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${val}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`; },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Air</span><span>Hockey</span></h1>
      <p class="tag">Air hockey in the arcade. Play the CPU or a friend on the same screen, first to ${GOAL_OPTS[SETTINGS.goals]} wins.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Drag your mallet with a finger' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'New match', 'Against the CPU or a friend'], ['help', 'How to play', 'Controls and rules'], ['settings', 'Settings', 'Sound and effects']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const r = record();
    return `<div class="side"><h1 class="logo small"><span>Air</span><span>Hockey</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">Wins and losses against the CPU on this device: ${CPU_LEVELS.map((L, i) => `${L.name} ${r.w[i]}–${r.l[i]}`).join(', ')}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const s = this.setup;
    const rows = this.row('mode', 'Players', MODES[s.mode]) + (s.mode === 0 ? this.row('level', 'CPU level', CPU_LEVELS[s.level].name) : '') + this.row('goals', 'First to', GOAL_OPTS[SETTINGS.goals] + ' goals');
    return `<div class="side wide"><h2 class="hd">New match</h2><div class="list set">${rows}
      <button data-i data-act="go" class="go">Start match</button></div>
      <p class="foot">${s.mode === 0 ? 'You defend the near goal. The CPU plays the far end.' : 'Two players share this screen, its keyboard or a phone. Each player owns one half of the table.'}</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() { Game.start(); this.paused = false; Input.clear(); this.show(null); },
  render_help() {
    const L = a => Input.label(a), k1 = L('up') + L('left') + L('down') + L('right'), k2 = L('p2up') + L('p2left') + L('p2down') + L('p2right');
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Goal.</b> Knock the puck into the slot at the far end. The first player to the target score wins. A puck in your own slot counts for the other player.</p>
      <p><b>Touch.</b> Put a finger on your half and the mallet follows it. Two players can share one phone, one at each end.</p>
      <p><b>Mouse.</b> Move the mouse and player 1's mallet follows.</p>
      <p><b>Keyboard.</b> Player 1 moves with ${k1} and dashes with ${L('act')}. Player 2 moves with ${k2} and dashes with ${L('p2act')}. Against the CPU both sets move your mallet. A dash with no direction held goes for the puck. ${L('pause')} pauses.</p>
      <p><b>Gamepad.</b> The stick or D-pad moves player 1, A dashes and Start pauses.</p>
      <p><b>Rules.</b> Your mallet stays in your half. Hit the puck hard and it keeps its speed off the rails. A puck left slow in one half for ${STUCK_T} seconds goes to the other player.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${this.row('sound', 'Sound', SETTINGS.sound ? 'On' : 'Off')}${this.row('fx', 'Puck trail and sparks', SETTINGS.fx ? 'On' : 'Off')}
      <button data-i data-act="back" class="go">Done</button></div><p class="foot">Turning effects off saves a little power on older phones.</p></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.live || Game.done) return;
    this.paused = true; Ptr.release(); this.show('pause');
  },
  render_pause() {
    const it = [['resume', 'Resume'], ['help', 'How to play'], ['settings', 'Settings'], ['restart', 'Restart match'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])];
    return `<div class="side"><h2 class="hd">Paused</h2><p class="score">${Game.M.score[0]} : ${Game.M.score[1]}</p><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); },
  act_restart() { this.act_go(); },
  act_quit() { this.paused = false; Game.idle(); this.show('main'); },
  render_result() {
    const M = Game.M, w = M.win, n = Game.names, solo = M.cpu >= 0;
    const head = solo ? (w === 0 ? 'You win!' : `${n[1]} wins`) : `${n[w]} wins!`;
    const stats = [['Final score', `${M.score[0]} : ${M.score[1]}`], ['Fastest puck', `${Math.round(M.top * 3.6)} km/h`], ['Longest rally', `${M.bestRally} hits`], ['Hard shots', `${n[0]} ${M.shots[0]}, ${n[1]} ${M.shots[1]}`]];
    return `<div class="center"><h2 class="hd" style="color:${COL[w]}">${head}</h2>
      <div class="table">${stats.map(([k, v]) => `<div class="trow"><span class="nm">${k}</span><b>${v}</b></div>`).join('')}</div>
      <nav class="list row"><button data-i data-act="again"><b>Rematch</b></button><button data-i data-act="setup"><b>Change setup</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`;
  },
  act_again() { this.act_go(); },
  back_result() { this.act_quit(); },
};

// ---------- main loop
// frames run at the idle rate (see Loop in shared/core.js) when no match is live and no spark is fading
Coach.wire(UI, { id: () => GAME_ID, two: () => UI.setup.mode !== 0, medals: ['beat the Easy CPU', 'beat the Medium CPU', 'beat the Hard CPU', 'beat the Expert CPU'] });
const demo = () => UI.screen === 'title' && Loop.attract();
const busy = () => View.dirty || Game.animating() || Input.active || Fx.alive > 0;
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav();
  else if (Input.pr('pause')) UI.pause();
  else if (Game.live && !UI.paused) Game.update(dt);
  Fx.update(dt);
  // behind the title two of the arcade's regulars play each other
  const run = Game.animating() || demo(); if (run && !Game.live) Game.show(dt);
  if (View.dirty || run || Fx.alive > 0) {
    View.dirty = false;
    drawScene(Game, run ? Game.stepper.alpha : 1);
    if (!UI.screen && Game.live) hud();
  }
}
function hud() {
  const G = Game, M = G.M;
  if (M.phase === 'count') {
    const n = Math.ceil(COUNT_T - M.pt);
    if (n > 0) banner(NUM[n], '', M.pt - (COUNT_T - n), '#ffffff');
    pill(G.hint, W / 2, H - 34, 'rgba(16,10,34,.88)', '#f4f1ff');
  }
  if (G.msg) banner(G.msg.text, G.msg.sub, G.msg.t, G.msg.col);
  if (M.phase === 'play' && M.stuck > STUCK_T - 3) {
    const n = Math.ceil(STUCK_T - M.stuck); proj((M.stuckSide ? 1 : -1) * HL * 0.25, 0);
    pill(STUCK_TXT[clamp(n, 1, 3)], PX, PY, 'rgba(255,210,63,0.95)', '#1a1030');
  }
}

// boot() runs at the end of this file, the last script
function boot() {
  initView(document.getElementById('game'));
  Input.init(); Ptr.init(cv); UI.init();
  if (isTouch) Input.last = 'touch';
  document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  window.__puck = {
    Game, UI, Input, SETTINGS, View, Fx, Ptr, Match, Mallet, Cpu, Ghost, CPU_LEVELS, GOAL_OPTS, inHalf, fold,
    STEP, SUB, HL, HW, PR, MR, GW, CR, VMAX, M_TAP, RAMP, FRICTION, MREST, WREST, M_PTR, M_KEY, M_DASH, DASH_T, STUCK_V, STUCK_T, COUNT_T, GOAL_T,
  };
  // a hidden page runs nothing, its audio is suspended and a live match pauses
  Loop.start({ frame, busy, hide() { Sfx.hold(true); UI.pause(); }, show() { Sfx.hold(false); } });
}
boot();
