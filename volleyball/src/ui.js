// ui.js: the match flow (banners, sounds, sand), menus, touch controls, main loop and boot

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
// who plays: one person with a CPU partner, two people on one team, two people against each other
const MODES = [
  { name: '1 player', sub: 'You and a CPU partner against the CPU', humans: [[0, -1]], names: ['You', 'CPU'] },
  { name: '2 players, one team', sub: 'Side by side against the CPU', humans: [[0, 0], [0, 1]], names: ['P1 & P2', 'CPU'] },
  { name: '2 players, head to head', sub: 'Each with a CPU partner', humans: [[0, -1], [1, -1]], names: ['P1', 'P2'] },
];
const WATCH = { humans: [], names: TEAM_NAME };

// a key's label, preferring the face-button cluster (J K) in a one-player game when it is bound to the action
const soloLab = (a, code) => Input.keys[code] === a ? keyName(code) : Input.label(a);
// the controls line shown for the first rallies, built from the current key bindings
function helpText(two) {
  const I = Input;
  if (I.last === 'touch') return 'Drag on the left to run · Hit as the ball arrives, hold it to serve · Jump to block';
  if (I.last === 'pad') return 'Stick to run · A to hit (hold to serve) · B to jump and block';
  if (two) return `P1: ${I.label('left')} ${I.label('right')} run, ${I.label('act')} hit, ${I.label('jump')} jump · P2: ${I.label('left2')} ${I.label('right2')} run, ${I.label('act2')} hit, ${I.label('jump2')} jump`;
  return `${I.label('left2')} ${I.label('right2')} to run · ${I.label('act')} to hit as the ball arrives (hold to serve) · ${soloLab('jump', 'KeyK')} or ${I.label('up2')} to jump and block`;
}

const WHY = {
  ace: ['ACE!', '#ffd23f'], kill: ['KILL!', '#ff5a5a'], stuff: ['STUFF BLOCK!', '#7c6cff'], out: ['OUT', '#ffffff'],
  in: ['IN', '#ffffff'], four: ['FOUR HITS', '#ffffff'], net: ['IN THE NET', '#ffffff'],
};

// ---------- the current match, and the CPU match shown still behind the menus
const Game = {
  m: null, demo: null, banner: null, help: '', helpT: 0, names: TEAM_NAME, mode: null, st: new Stepper(STEP, 14),
  start(s, watch) {
    Sfx.unlock(); this.demo = null; Fx.clear();
    const md = watch ? WATCH : MODES[s.mode];
    this.mode = watch ? -1 : s.mode; this.names = md.names;
    this.m = new Match({ humans: md.humans, level: s.level, len: s.len, seed: (Math.random() * 1e9) | 0, sfx: true, assist: !!SETTINGS.assist });
    this.banner = null; this.help = watch ? '' : helpText(md.humans.length > 1); this.helpT = watch ? 0 : 2; this.st.acc = 0; clearHeld();
  },
  startDemo() {
    this.m = null; Fx.clear(); this.names = TEAM_NAME;
    const D = this.demo = new Match({ humans: [], level: 2, len: 1, seed: (Math.random() * 1e9) | 0 });
    // a few seconds in, stopped while the ball is in the air
    for (let i = 0; i < 120 * 30 && !(D.phase === 'rally' && D.t > 6 && D.ball.y > 2.6); i++) D.tick();
  },
  update(dt) {
    const M = this.m, solo = M.ctl.length === 1;
    for (const c of M.ctl) playerInput(c.n, solo, c.in);
    let first = true;
    this.st.run(dt, () => {
      M.tick();
      // a press counts once: later steps of the same frame see it held, not pressed again
      if (first) { first = false; for (const c of M.ctl) { c.in.ap = c.in.ar = c.in.b = false; } }
      return M.phase === 'over';
    });
    for (const e of M.ev) this.event(e);
    M.ev.length = 0;
    Fx.step(dt);
    if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    if (this.helpT > 0 && M.phase === 'point') this.helpT -= dt / POINT_T;
    if (M.phase === 'over') UI.finish();
  },
  // the side the people play on, for cheers (-1 when there is no single side: head to head or watching)
  mine() { return this.mode === 0 || this.mode === 1 ? 0 : -1; },
  event(e) {
    const M = this.m;
    if (e.k === 'serve') { if (e.power > 0.6) Sfx.smack(0.8); else Sfx.bump(0.7); }
    else if (e.k === 'touch') { if (e.kind === 'spike') { Sfx.smack(1); Fx.hit(M.ball.x, M.ball.y, true); } else if (e.kind === 'set') Sfx.set(); else Sfx.bump(e.kind === 'shank' ? 1 : 0.6); }
    else if (e.k === 'block') { Sfx.block(); Fx.hit(M.ball.x, M.ball.y, false); }
    else if (e.k === 'net' || e.k === 'tape') Sfx.net();
    else if (e.k === 'land') { Sfx.sand(); Fx.puff(e.x, 0.05, 16, 4); if (M.lastKind === 'spike' && Math.abs(e.x) <= COURT) Cam.shake = 0.18; }
    else if (e.k === 'point') {
      Sfx.whistle(1);
      const w = WHY[e.why] || WHY.in, team = this.names[e.team];
      const ours = this.mine() === e.team;
      if (ours || this.mine() < 0 && e.why !== 'out' && e.why !== 'four') Sfx.cheer(e.why === 'kill' || e.why === 'ace' || e.why === 'stuff' ? 1 : 0.6);
      const sub = (team === 'You' ? 'Your point' : 'Point ' + team) + (e.team !== M.serveTeam ? '' : '');
      this.banner = { text: w[0], sub, col: e.team === 0 ? TEAM_COL[0][0] : TEAM_COL[1][0], age: 0, dur: POINT_T * 0.95 };
    } else if (e.k === 'set') {
      Sfx.whistle(2);
      this.banner = { text: 'SET ' + (M.setNo - 1), sub: this.names[e.team] + ' take it ' + M.lastSet[e.team] + '–' + M.lastSet[1 - e.team], col: TEAM_COL[e.team][0], age: 0, dur: SET_T };
    } else if (e.k === 'over') { Sfx.whistle(3); if (this.mine() === e.team || this.mode === 2) Sfx.fanfare(); }
  },
  draw(dt) {
    const M = this.m || this.demo;
    drawView(M, this.m ? this.st.alpha : 0, dt);
    if (this.m && !UI.screen) hud(this);
  },
};

// ---------- menus
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  setup: (() => {
    const s = Object.assign({ mode: 0, level: 1, len: 1 }, load('setup', {}));
    s.mode = clamp(s.mode | 0, 0, MODES.length - 1); s.level = clamp(s.level | 0, 0, LEVELS.length - 1); s.len = clamp(s.len | 0, 0, LENGTHS.length - 1); return s;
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
    if (k === 'mode') s.mode = mod(s.mode + d, MODES.length);
    else if (k === 'level') s.level = mod(s.level + d, LEVELS.length);
    else if (k === 'len') s.len = mod(s.len + d, LENGTHS.length);
    else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'assist') { SETTINGS.assist = SETTINGS.assist ? 0 : 1; saveSettings(); if (Game.m) Game.m.assist = !!SETTINGS.assist; }
    else if (k === 'marker') { SETTINGS.marker = SETTINGS.marker ? 0 : 1; saveSettings(); }
    if (k === 'mode' || k === 'level' || k === 'len') save('setup', s);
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
    else if ((I.pr('back') || I.pr('jump') || I.pr('jump2') || I.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  row(k, n, v) { return `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`; },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Volleyball</span></h1>
      <p class="tag">Two against two on the sand. Pass, set and spike, and block at the net.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'Play', 'Against the CPU, or two players'], ['watch', 'Watch', 'Two CPU teams play a set'], ['help', 'How to play', 'Controls, touches and scoring'], ['settings', 'Settings', 'Sound, assist and the landing marker']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const st = load('stats', { played: 0, won: 0 });
    return `<div class="side"><h1 class="logo small"><span>Volleyball</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${st.played ? `Matches won against the CPU on this device: ${st.won} of ${st.played}` : 'No matches against the CPU yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_menu() { this.show('main'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  act_watch() { this.paused = false; this.watching = true; Game.start(this.setup, true); Input.clear(); this.show(null); },
  render_setup() {
    const s = this.setup;
    return `<div class="side wide"><h2 class="hd">Match</h2><div class="list set">${this.row('mode', 'Players', MODES[s.mode].name)}${this.row('level', 'CPU', LEVELS[s.level].name)}${this.row('len', 'Length', LENGTHS[s.len].name)}
      <button data-i data-act="go" class="go">Start match</button><button data-i data-act="menu" class="small">Back</button></div>
      <p class="foot">${MODES[s.mode].sub}. Two players share the keyboard (W A S D side and arrow side), or each takes a gamepad.</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() { this.paused = false; this.watching = false; Game.start(this.setup); Input.clear(); this.show(null); },
  render_help() {
    const I = Input;
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>The rally.</b> Each team may touch the ball three times before it goes back over: a pass, a set to the net, and a spike. The ball landing in a court wins the point for the other team. Out of the court, the point goes against whoever touched it last.</p>
      <p><b>Hit.</b> Press ${I.label('act')} as the ball arrives. You pass with the first touch, set with the second, and on the third you send it over. Get under a high ball near the net and press Hit, and your player jumps to spike it at the top of the jump. Push towards the net while spiking to hit deep, away from it to hit short.</p>
      <p><b>Jump.</b> ${I.label('jump')} (or ${I.label('up')}) jumps. At the net it is a block: time it as their hitter swings.</p>
      <p><b>Serve.</b> Hold ${I.label('act')} to build power and let go. Low power floats high and safe, full power flies flat and hard but can go long or into the net. Push towards the net for a deep serve.</p>
      <p><b>Your player.</b> With a CPU partner you control whichever of you plays the ball next, marked by the arrow. When a spike comes at you, you keep the player you have, and your partner digs what lands nearer to them. In a two-player team each of you keeps your own player.</p>
      <p><b>Assist</b> (Settings) plays a low ball you did not press for, a little less cleanly. The ring on the sand shows where the ball comes down.</p>
      <p><b>Scoring.</b> Every rally scores a point. A set ends at the target with a two-point lead. The team that wins a rally serves, and partners take turns to serve.</p>
      <p><b>Keys.</b> One player: arrows or A D run, Space or J hits, K or ↑ jumps. Two players: P1 ${I.label('left')} ${I.label('right')}, ${I.label('act')}, ${I.label('jump')} · P2 ${I.label('left2')} ${I.label('right2')}, ${I.label('act2')}, ${I.label('jump2')}. ${I.label('pause')} pauses. <b>Gamepad:</b> stick, A hits, B jumps, Start pauses. <b>Touch:</b> drag on the left to run, Hit and Jump on the right.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${this.row('sound', 'Sound', SETTINGS.sound ? 'On' : 'Off')}${this.row('assist', 'Assist', SETTINGS.assist ? 'On' : 'Off')}${this.row('marker', 'Landing marker', SETTINGS.marker ? 'On' : 'Off')}
      <button data-i data-act="back" class="go">Done</button></div></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.m || Game.m.phase === 'over') return;
    this.paused = true; clearHeld(); this.show('pause');
  },
  render_pause() {
    const it = [['resume', 'Resume'], ['restart', this.watching ? 'Restart' : 'Restart match'], ['help', 'How to play'], ['settings', 'Settings'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])];
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); clearHeld(); this.show(null); },
  act_restart() { if (this.watching) this.act_watch(); else this.act_go(); },
  act_quit() { this.paused = false; Game.startDemo(); this.show('main'); },
  // the match is over: count it and show the score (called by Game.update)
  finish() {
    if (this.screen) return;
    const M = Game.m;
    if (Game.mine() === 0) { const st = load('stats', { played: 0, won: 0 }); st.played++; if (M.winner === 0) st.won++; save('stats', st); }
    this.show('result'); if (Game.mine() === 0 && M.winner === 0) Pass.award('volleyball', M.level + 1, `Beat the ${LEVELS[M.level].name} CPU`);
  },
  render_result() {
    const M = Game.m, w = M.winner, n = Game.names[w];
    const head = n === 'You' ? 'You win!' : Game.mine() === 0 ? 'The CPU wins' : n + ' win!';
    const sets = M.len.sets > 1 ? `Sets ${M.sets[0]}–${M.sets[1]} · last set ${M.lastSet[0]}–${M.lastSet[1]}` : `${M.lastSet[0]}–${M.lastSet[1]}`;
    const S = M.stats;
    return `<div class="center"><h2 class="hd">${head}</h2>
      <div class="table"><div class="trow"><i class="dot" style="background:${TEAM_COL[0][0]}"></i><span class="nm">${Game.names[0]}</span><b>${M.len.sets > 1 ? M.sets[0] : M.lastSet[0]}</b></div>
      <div class="trow"><i class="dot" style="background:${TEAM_COL[1][0]}"></i><span class="nm">${Game.names[1]}</span><b>${M.len.sets > 1 ? M.sets[1] : M.lastSet[1]}</b></div></div>
      <p class="foot">${sets}. ${[['rallies', 'rally'], ['kills', 'kill'], ['aces', 'ace'], ['blocks', 'block']].map(([k, one]) => S[k] + ' ' + (S[k] === 1 ? one : k)).join(', ')}. CPU: ${LEVELS[M.level].name}.</p>
      <nav class="list row"><button data-i data-act="${this.watching ? 'watch' : 'go'}"><b>${this.watching ? 'Watch again' : 'Play again'}</b></button><button data-i data-act="setup"><b>Change match</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`;
  },
  back_result() { this.act_quit(); },
};

// ---------- touch: a floating stick under the left thumb for running, Hit and Jump buttons on the right
const Touch = {
  el: null,
  init() {
    this.el = document.getElementById('touch');
    for (const b of this.el.querySelectorAll('.tb')) {
      const a = b.dataset.a, T = Input.tb;
      const on = e => { e.preventDefault(); Sfx.unlock(); Input.last = 'touch'; b.classList.add('down'); if (a === 'act') { T.act = true; T.tapAct = true; } else T.tapJump = true; try { b.setPointerCapture(e.pointerId); } catch (x) { } };
      const off = e => { e.preventDefault(); b.classList.remove('down'); if (a === 'act') T.act = false; };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    }
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.move(e));
    cv.addEventListener('pointerup', e => this.up(e)); cv.addEventListener('pointercancel', e => this.up(e));
    document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  },
  down(e) {
    Sfx.unlock();
    const S = Input.stick;
    if (UI.screen || !Game.m || e.pointerType === 'mouse' || S.id >= 0 || e.clientX > W * 0.55) return;
    S.id = e.pointerId; S.on = true; S.ox = S.cx = e.clientX; S.oy = S.cy = e.clientY; S.x = 0; Input.last = 'touch';
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  },
  move(e) {
    const S = Input.stick; if (e.pointerId !== S.id) return;
    const rad = stickR(); let dx = e.clientX - S.ox;
    if (Math.abs(dx) > rad) { S.ox += dx - Math.sign(dx) * rad; dx = e.clientX - S.ox; }
    S.cx = e.clientX; S.cy = e.clientY; S.x = Math.abs(dx) < rad * 0.15 ? 0 : dx / rad;
  },
  up(e) { if (e.pointerId === Input.stick.id) this.end(); },
  end() { const S = Input.stick; S.id = -1; S.on = false; S.x = 0; },
  show(v) { this.el.hidden = !(v && isTouch && !UI.watching); document.getElementById('pause').hidden = !v; if (!v) { this.end(); clearHeld(); } },
};

// ---------- main loop
// behind a menu the scene is a still picture with a light blur (the demo match, or the paused or finished one), drawn once
// busy() is false behind a menu, so the loop drops to the idle rate (Loop in shared/core.js)
Coach.wire(UI, { id: () => GAME_ID, two: () => MODES[UI.setup.mode].name[0] === '2', medals: ['beat the Easy CPU', 'beat the Medium CPU', 'beat the Hard CPU'] });
function frame(dt) {
  Input.poll(dt);
  // touch taps are latched until the step loop has seen them
  const T = Input.tb;
  if (UI.screen) UI.nav(); else if (Input.pr('pause')) UI.pause();
  if (UI.screen) {
    T.tapAct = T.tapJump = false;
    if (Loop.attract() && Game.demo) { Game.st.run(dt, () => { Game.demo.tick(); Game.demo.ev.length = 0; return Game.demo.phase === 'over'; }); if (Game.demo.phase === 'over') Game.startDemo(); Game.draw(dt); Cam.still = false; return; }
    if (Cam.still) return;
    Game.draw(0); Cam.still = true;
    if (UI.screen !== 'title') { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = `blur(${2 * DPR}px)`; ctx.drawImage(cv, 0, 0); ctx.restore(); }
    return;
  }
  Cam.still = false;
  Game.update(dt);
  T.tapAct = T.tapJump = false;
  Game.draw(dt);
}

function boot() {
  initView(document.getElementById('game'));
  Input.init(); Touch.init(); UI.init();
  if (isTouch) Input.last = 'touch';
  Game.startDemo();
  window.__volley = { Game, UI, Match, Player, LEVELS, LENGTHS, MODES, STEP, G, NET_H, COURT, BALL_R, JV, SPIKE_Y, READY_T, SETTINGS, Input, Cam, Fx, playerInput, helpText, tDown, lob, drive, heightAtNet };
  // a hidden page pauses a running match and its audio and runs nothing else
  Loop.start({ frame, busy: () => !UI.screen, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
