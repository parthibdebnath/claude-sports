// ui.js: the game flow (setup, race, results), menus, touch controls and the main loop. boot() is at the end of online.js

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const LAP_OPTS = [2, 3, 5];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- the current race, and the CPU-only race that runs behind the menus
// locals: the cars driven from this device (one, two sharing the screen, or a guest's own car online)
// notice: a timed message such as a player leaving. hold: a message that stays while it applies (online: host paused, link stalled)
const Game = {
  race: null, demo: null, locals: [], banner: null, notice: null, hold: '', lastCount: 0, newBest: false, best: load('best', {}),
  bestLap(id) { return this.best[id] || 0; },
  // s: the setup {track, laps (LAP_OPTS index), level}
  // o: { players (people on this device, 1 or 2), names (online: one per person), rids (online: each person's guest id, '' for the host), me (this device's id), seed }
  start(s, o = {}) {
    Sfx.unlock(); const T = getTrack(s.track); setTrack(T);
    const n = o.names ? o.names.length : o.players || 1;
    this.demo = null;
    const R = this.race = new Race(T, { laps: LAP_OPTS[s.laps], level: s.level, humans: n, names: o.names || (n > 1 ? ['Player 1', 'Player 2'] : null), seed: o.seed || ((Math.random() * 1e9) | 0), sfx: true });
    if (o.rids) for (let k = 0; k < R.cars.length; k++) { const c = R.cars[k]; c.rid = o.rids[k] || ''; c.local = c.human && c.rid === (o.me || ''); }
    this.locals = R.cars.filter(c => c.local); R.human = this.locals[0];
    Cam.snap = true; this.banner = this.notice = null; this.hold = ''; this.lastCount = COUNT + 1; this.newBest = false;
  },
  startDemo(i) {
    const T = getTrack(i); setTrack(T);
    this.race = null; this.locals = []; this.demo = new Race(T, { laps: 999, level: 1, humans: 0, seed: (Math.random() * 1e9) | 0, count: false }); for (let i = 0; i < 480; i++) this.demo.update(1 / 60); this.demo.ev.length = 0;   // eight seconds in: the field has left the grid
    Cam.snap = true; Cam.still = false;
  },
  // one frame of the race. A guest only draws it: Online.guestTick has already placed the cars from the host's snapshots
  update(dt) {
    const R = this.race, L = this.locals, two = L.length > 1;
    if (Net.role !== 'guest') {
      if (two) { playerInput(L[0].in, 0); playerInput(L[1].in, 1); } else playerInput(L[0].in);
      if (R.phase === 'race') {
        if ((Input.pr('reset') || (!two && Input.pr('reset2'))) && !L[0].fin) R.reset(L[0]);
        if (two && Input.pr('reset2') && !L[1].fin) R.reset(L[1]);
      }
      R.update(dt);
      for (const e of R.ev) this.event(e);
      R.ev.length = 0;
    }
    const cnt = R.t < 0 ? Math.ceil(-R.t) : 0;
    if (cnt !== this.lastCount) { if (cnt > 0) Sfx.beep(520); else if (Net.role === 'guest') Sfx.beep(1040, 0.5); this.lastCount = cnt; }
    if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    if (this.notice && (this.notice.t -= dt) <= 0) this.notice = null;
    // one engine voice and one tyre voice. With two people they follow the faster car still racing
    let P = L[0]; if (two && !L[1].fin && (L[0].fin || L[1].speed > L[0].speed)) P = L[1];
    Sfx.engine(P.fin ? -1 : P.speed, P.in.th);
    Sfx.squeal(P.surf !== 2 && P.speed > 7 ? clamp((P.slip - 2) / 5, 0, 1) : 0);
    if (R.phase === 'over') UI.finish();
  },
  // e.place and e.n (laps done) come with a guest's lap message, because its snapshots trail the host
  event(e) {
    const R = this.race, c = e.car;
    if (e.k === 'go') Sfx.beep(1040, 0.5);
    else if (e.k === 'bump' || e.k === 'wall') Sfx.thud(e.v);
    else if (e.k === 'lap' || e.k === 'finish') {
      const place = e.place || R.cars.filter(q => q.fin).length, done = e.n || lapsDone(c, R.T);
      if (c.rid && Net.role === 'host') Online.lap(c, e, place);
      if (!c.local) return;
      const id = R.T.id, prev = this.best[id] || 0, improved = e.time < (prev || Infinity), record = improved && prev > 0;
      if (improved) { this.best[id] = e.time; save('best', this.best); }
      if (record) this.newBest = true;
      const who = this.locals.length > 1 ? c.name + '  ' : '';
      if (e.k === 'finish') {
        this.banner = { text: place === 1 ? 'Winner!' : 'Finish!', sub: who + ordinal(place) + ' place', col: place === 1 ? '#ffd23f' : '#ffffff', age: 0, dur: 4 }; Sfx.finish();
      } else {
        const left = R.laps - done;
        this.banner = { text: left === 1 ? 'Final lap' : 'Lap ' + done, sub: who + fmtLap(e.time) + (record ? '  New best lap!' : ''), col: record ? '#6ee37a' : '#46e6ff', age: 0, dur: 2.4 }; Sfx.lap();
      }
    }
  },
  draw(dt) {
    const R = this.race || this.demo, L = this.locals;
    if (!this.race) drawView(R, R.cars[0], R.st.alpha, dt);
    else if (L.length > 1) {
      drawView(R, L[0], R.st.alpha, dt, L[1]);   // each has half the screen, player 1 at the top
    } else drawView(R, L[0], R.st.alpha, dt);
    if (this.race && !UI.screen) hud(this);
  },
};

// ---------- menus
const srow = ([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`;
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  setup: (() => {
    const s = Object.assign({ track: 0, laps: 1, level: 0 }, load('setup', {}));
    s.track = clamp(s.track | 0, 0, TRACKS.length - 1); s.laps = clamp(s.laps | 0, 0, LAP_OPTS.length - 1); s.level = clamp(s.level | 0, 0, LEVELS.length - 1); return s;
  })(),
  players: clamp(load('players', 1) | 0, 1, 2),   // people racing on this device, kept apart from the setup
  init() { this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title'); },
  show(name) {
    this.screen = name; this.sel = 0;
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; Touch.show(!!Game.race && !this.paused); return; }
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
    if (k === 'track') { this.setup.track = mod(this.setup.track + d, TRACKS.length); clearTimeout(this.tt); this.tt = setTimeout(() => { if (Game.demo && (this.screen === 'setup' || this.screen === 'lobby')) Game.startDemo(this.setup.track); }, 250); }   // the circuit shows behind the menu
    else if (k === 'laps') this.setup.laps = mod(this.setup.laps + d, LAP_OPTS.length);
    else if (k === 'level') this.setup.level = mod(this.setup.level + d, LEVELS.length);
    else if (k === 'players') { this.players = 3 - this.players; save('players', this.players); }
    else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'view') { SETTINGS.view = mod(SETTINGS.view + d, VIEWS.length); saveSettings(); Cam.still = false; }
    else if (k === 'units') { SETTINGS.units = SETTINGS.units ? 0 : 1; saveSettings(); }
    if (k === 'track' || k === 'laps' || k === 'level') save('setup', this.setup);
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  // menu navigation by keyboard (both key sets) and gamepad (one poll per frame, done in frame())
  nav() {
    const it = this.items(); if (!it.length) return;
    if (dirRep('down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (dirRep('up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel];
    if (cur && cur.dataset.k && (dirPr('left') || dirPr('right'))) this.ch(cur.dataset.k, dirPr('left') ? -1 : 1);
    if (Input.pr('act') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    if ((Input.pr('back') || Input.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Racing</span></h1>
      <p class="tag">Open racers, five rivals, three circuits: a harbour, a mountain forest and the desert at sunset.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'Race', 'Pick a circuit, laps, CPU level and one or two players'], ['host', 'Host online race', 'Your device runs the race. Up to three friends join'],
      ['join', 'Join with code', 'Enter the 6-digit code from the host'], ['help', 'How to drive', 'Controls, grip and lap rules'], ['settings', 'Settings', 'Sound, speed units and camera']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const laps = TRACKS.map(t => [t.name, Game.bestLap(t.id)]).filter(x => x[1]), f = Online.flash; Online.flash = '';
    return `<div class="side"><h1 class="logo small"><span>Racing</span></h1>${f ? `<p class="flash">${esc(f)}</p>` : ''}
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${laps.length ? 'Best laps on this device: ' + laps.map(x => x[0] + ' ' + fmtLap(x[1])).join(' · ') : 'No laps set yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { Sfx.silence(); location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_menu() { this.show('main'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const s = this.setup, T = getTrack(s.track), best = Game.bestLap(T.id), two = this.players === 2;
    const rows = [['track', 'Circuit', TRACKS[s.track].name], ['laps', 'Laps', LAP_OPTS[s.laps] + ' laps'], ['level', 'CPU drivers', LEVELS[s.level].name], ['players', 'Players', two ? '2 players' : '1 player']];
    const foot = two ? `Player 1 drives with ${keyLab('up')} ${keyLab('left')} ${keyLab('down')} ${keyLab('right')} and resets with ${keyLab('reset')}. Player 2 drives with ${keyLab('up2')} ${keyLab('left2')} ${keyLab('down2')} ${keyLab('right2')} and resets with ${keyLab('reset2')}. With two gamepads, the second one drives player 2.`
      : 'You start fourth of six. The coloured arrow at the bottom of the screen shows a car close behind.';
    return `<div class="side wide"><h2 class="hd">Race</h2><div class="list set">${rows.map(srow).join('')}
      <button data-i data-act="go" class="go">Start race</button><button data-i data-act="menu" class="small">Back</button></div>
      <p class="info">${TRACKS[s.track].sub}. <b>${(T.L / 1000).toFixed(2)} km</b> a lap. ${best ? 'Your best lap: <b>' + fmtLap(best) + '</b>' : 'No lap time yet'}</p>
      <p class="foot">${foot}</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() {
    if (Net.role === 'host') { Online.start(); return; }
    this.paused = false; Game.start(this.setup, { players: this.players }); Input.clear(); this.show(null);
  },
  render_help() {
    const k = isTouch ? { st: 'the ◀ ▶ buttons', gas: 'Gas', brk: 'Brake', rst: '↺', pz: 'The pause button', cam: 'the Camera row in Settings' }
      : { st: `${keyLab('left')} ${keyLab('right')} or ${keyLab('left2')} ${keyLab('right2')}`, gas: `${keyLab('up')} or ${keyLab('up2')}`, brk: `${keyLab('down')} or ${keyLab('down2')}`, rst: keyLab('reset'), pz: keyLab('pause'), cam: keyLab('view') };
    return `<div class="side wide"><h2 class="hd">How to drive</h2><div class="help">
      <p><b>Steer</b> with ${k.st}. <b>Accelerate</b> with ${k.gas}. <b>Brake</b> with ${k.brk}, and keep holding it once stopped to reverse.</p>
      <p><b>Grip.</b> Tyres only hold so much. Brake before the corner, not in it. Too much speed or throttle mid-corner and the car slides wide. Ease off and it grips again.</p>
      <p><b>Kerbs</b> are fine to clip. <b>Grass</b> slows you to a crawl and the walls beyond it cost speed. ${k.rst} puts you back on the road, and the game does it for you if you stay stuck. Change the camera with ${k.cam}.</p>
      <p><b>Laps</b> count only when you pass every checkpoint in order. Cutting across or driving backwards gains nothing, and the Wrong way warning shows when you face the wrong direction.</p>
      <p><b>Two players</b> each get half the screen. Player 1 uses ${keyLab('up')} ${keyLab('left')} ${keyLab('down')} ${keyLab('right')} and ${keyLab('reset')}, player 2 the arrow keys and ${keyLab('reset2')}. <b>Online</b>, one device hosts and shows a 6-digit code, and up to three friends join with it.</p>
      <p>${k.pz} pauses. A gamepad works too: stick or D-pad to steer, RT or A for gas, LT or B for brake, Y to reset, Start to pause.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  // help and settings return to the pause menu during a race. A guest's race goes on under its menu, so it is not paused
  act_back() { this.show(this.paused || (Net.role === 'guest' && Game.race && Game.race.phase !== 'over') ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['units', 'Speed units', SETTINGS.units ? 'mph' : 'km/h'], ['view', 'Camera', VIEWS[SETTINGS.view]]];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div></div>`;
  },
  back_settings() { this.act_back(); },
  // the host's pause stops the race for everyone. A guest's menu leaves the race running and its car coasting
  pause() {
    if (this.screen || !Game.race || Game.race.phase === 'over') return;
    this.paused = Net.role !== 'guest'; Sfx.silence(); this.show('pause');
  },
  render_pause() {
    const g = Net.role === 'guest', it = g ? [['resume', 'Back to the race'], ['help', 'How to drive'], ['settings', 'Settings'], ['quit', 'Leave the race']]
      : [['resume', 'Resume'], ['restart', 'Restart race'], ['help', 'How to drive'], ['settings', 'Settings'], ['quit', Net.role === 'host' ? 'End the online race' : 'Quit to menu'], ...(FROM_RESORT && !Net.role ? [['resort', 'Back to the resort']] : [])];
    const foot = g ? 'The race goes on while this menu is open.' : Net.role === 'host' ? 'Everyone else is paused too.' : '';
    return `<div class="side"><h2 class="hd">${g ? 'Menu' : 'Paused'}</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav>${foot ? `<p class="foot">${foot}</p>` : ''}</div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); },
  act_restart() { this.act_go(); },
  act_quit() { if (Net.role) Online.leave(); this.paused = false; Sfx.silence(); Game.startDemo(this.setup.track); this.show('main'); },
  // the race is over: show the results (called once by Game.update, and by a guest's 'over' message)
  finish() { if (this.screen) return; if (Net.role === 'host') Online.over(); Sfx.silence(); this.show('result'); const L = Game.locals; if (!Net.role && L.length === 1 && L[0].fin && L[0].place === 1) Pass.award('racing', this.setup.level + 1, `Won a race against ${LEVELS[this.setup.level].name} drivers`); },
  render_result() {
    const R = Game.race, L = Game.locals, P = L[0], res = R.results(), best = Game.bestLap(R.T.id);
    let head;
    if (L.length > 1) { const top = L[0].place < L[1].place ? L[0] : L[1]; head = !top.fin ? 'Race over' : top.place === 1 ? top.name + ' wins!' : top.name + ' finishes ahead'; }
    else head = !P.fin ? 'Race over' : P.place === 1 ? 'You win!' : 'You finished ' + ordinal(P.place);
    const nav = Net.role === 'guest' ? `<p class="foot">Waiting for ${esc(Online.hostNm)} to start another race</p><nav class="list row"><button data-i data-act="quit"><b>Leave</b></button></nav>`
      : Net.role === 'host' ? '<nav class="list row"><button data-i data-act="go"><b>Race again</b></button><button data-i data-act="lobby"><b>Back to the lobby</b></button><button data-i data-act="quit"><b>End online race</b></button></nav>'
      : `<nav class="list row"><button data-i data-act="go"><b>Race again</b></button><button data-i data-act="setup"><b>Change circuit</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav>`;
    return `<div class="center"><h2 class="hd">${esc(head)}</h2>
      ${Game.newBest ? '<p class="best">New best lap on this circuit!</p>' : ''}
      <div class="table">${res.map(({ car, place, time, gap }) => `<div class="trow${car.local ? ' me' : ''}"><span class="rk">${place}</span><i class="dot" style="background:${car.color}"></i><span class="nm">${esc(car.name)}</span><small>${car.best < Infinity ? 'best ' + fmtLap(car.best) : ''}</small><b>${time ? (place === 1 ? fmtLap(time) : '+' + gap.toFixed(1)) : 'DNF'}</b></div>`).join('')}</div>
      <p class="foot">${R.T.name}, ${R.laps} laps. ${best ? 'Your best lap here: ' + fmtLap(best) : ''}</p>${nav}</div>`;
  },
  // Back on the results ends only an offline race. Online, leaving takes a button
  back_result() { if (!Net.role) this.act_quit(); },
};

// ---------- touch controls (player 1, or the only player)
const Touch = {
  el: null,
  init() {
    this.el = document.getElementById('touch');
    for (const b of this.el.querySelectorAll('[data-a]')) {
      const a = b.dataset.a;
      const on = e => { e.preventDefault(); Sfx.unlock(); Input.touch[a] = true; Input.tap[a] = true; Input.last = 'touch'; b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (x) { } };
      const off = e => { e.preventDefault(); Input.touch[a] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    }
    document.getElementById('pause').addEventListener('click', () => UI.pause());
  },
  show(v) { this.el.hidden = !(v && isTouch); document.getElementById('pause').hidden = !v; },
};

// ---------- main loop
// behind a menu the scene is a still picture with a light blur: the demo race (never simulated) or the paused or finished race
// it is drawn once, then again only after resize or startDemo. busy() is false behind a menu, so the loop drops to the idle rate (see Loop in shared/core.js)
// Online, the network work runs every frame, menus or not. A guest's race also keeps drawing behind its menu, because it goes on
const onlineRace = () => !!Net.role && !!Game.race && Game.race.phase !== 'over';
Coach.wire(UI, { id: () => GAME_ID, two: () => UI.players === 2, skip: () => !!Net.role, medals: ['win a race against Easy drivers', 'win against Medium drivers', 'win against Hard drivers', 'win against Expert drivers'] });
const busy = () => !UI.screen || (Net.role === 'guest' && onlineRace());
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav(); else if (Input.pr('pause')) UI.pause(); else if (Input.pr('view')) { SETTINGS.view = mod(SETTINGS.view + 1, VIEWS.length); saveSettings(); Cam.snap = true; Game.notice = { text: 'Camera: ' + VIEWS[SETTINGS.view].toLowerCase(), t: 1.6 }; }
  const live = onlineRace();
  if (live) Online.update(dt);
  if (UI.screen && !(live && Net.role === 'guest')) {
    if (Loop.attract() && Game.demo) { Game.demo.update(dt); Game.demo.ev.length = 0; Stage.blur = UI.screen === 'title' ? 0 : 1; ctx.clearRect(0, 0, W, H); Game.draw(dt); Cam.still = false; return; }
    if (Cam.still) return;
    Stage.blur = UI.screen === 'title' ? 0 : 1; ctx.clearRect(0, 0, W, H); Game.draw(0); Cam.still = true;
    return;
  }
  Cam.still = false; Stage.blur = 0; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
  if (!live) Game.update(dt);
  Game.draw(dt);
}
