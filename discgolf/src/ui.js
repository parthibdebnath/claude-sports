// ui.js: the game flow (turns, holes, throws), pointer aiming, curve buttons, menus, the main loop and boot

const COLORS = ['#ff8a3d', '#4cc3ff', '#ff5d8f', '#c78bff'];
const CPU_NAMES = ['Juniper', 'Moss', 'Cedar', 'Fern'];
const SLOT_KINDS = ['Human', 'CPU · Easy', 'CPU · Medium', 'CPU · Hard', 'Off', 'CPU · Expert'], SLOT_ORDER = [0, 1, 2, 3, 5, 4], lvl = k => k === 5 ? 3 : k - 1;   // 4 stays Off, so saved setups keep their meaning
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const GUIDES = ['Off', 'Short', 'Full'];
const PHASES = ['idle', 'intro', 'aim', 'cpu', 'fly', 'settle', 'caught', 'water', 'ob', 'pick', 'holeend', 'over'];
const COURSE = HOLES.map(prepareHole);
const BACKDROP = 7;   // the hole shown behind the menus
const TRAIL_N = 48;   // trail dots kept during a flight
const CHARGE_UP = 1.2, CHARGE_MIN = 0.15;   // seconds for the wind-up meter to fill (then it falls again), and the shortest hold that throws
// the wind-up meter after holding t seconds: up to 1 over CHARGE_UP, back down to 0, and round again
const chargeLevel = t => 1 - Math.abs(((t / CHARGE_UP) % 2) - 1);

// ---------- one round of nine holes for 1 to 4 players
const Game = {
  players: [], order: [], cur: 0, hole: 0, h: COURSE[BACKDROP], disc: new Disc(COURSE[BACKDROP]), phase: 'idle', pid: 0, pt: 0, t: 0, fast: false, msg: null,
  ang: 0, pow: 0.5, curve: 0, charge: -1, tapHint: 0, plan: null, cpuS: null, cpuA: 0, cpuP: 0, cpuC: 0, cpuStart: 0, drag: null,
  pv: new Float32Array(PV_MAX * 3), pvN: 0, pvKey: NaN, pvS: { angle: 0, power: 0, curve: 0 }, stepper: new Stepper(STEP, 90),
  trail: new Float32Array(TRAIL_N * 3), trN: 0, trI: 0,
  // slots: [{k: 0 human, 1-3 CPU level + 1, i: setup slot (fixes the colour and CPU name)}]
  start(slots) {
    const humans = slots.filter(s => s.k === 0).length;
    this.players = slots.map(({ k, i }) => ({ name: k === 0 ? (humans > 1 ? 'Player ' + (i + 1) : 'You') : CPU_NAMES[i], cpu: k === 0 ? -1 : lvl(k), color: COLORS[i], card: Array(HOLE_COUNT).fill(null), str: 0, x: 0, y: 0, done: false, teed: false }));
    this.loadHole(0);
  },
  idle() { this.players = []; this.phase = 'idle'; this.pid = 0; this.h = COURSE[BACKDROP]; this.disc = new Disc(this.h); this.drag = null; this.trN = 0; View.snap = true; View.dirty = true; },
  loadHole(i) {
    const h = COURSE[i], prev = this.hole, ps = this.players;
    this.hole = i; this.h = h; this.disc = new Disc(h); this.msg = null; this.trN = 0;
    // tee order: setup order on the first hole, then the lowest score on the hole before goes first (ties keep their order)
    this.order = i === 0 ? ps.map((_, k) => k) : this.order.slice().sort((a, b) => ps[a].card[prev] - ps[b].card[prev]);
    for (const p of ps) { p.str = 0; p.done = false; p.teed = false; p.x = h.tee[0]; p.y = h.tee[1]; }
    this.cur = this.order[0]; View.snap = true; this.go('intro'); Sfx.wind(Math.hypot(h.wx, h.wy));
  },
  go(ph) { this.phase = ph; this.pid = PHASES.indexOf(ph); this.pt = 0; View.dirty = true; },
  get P() { return this.players[this.cur]; },
  aiming() { return this.phase === 'aim' || this.phase === 'cpu'; },
  startTurn() {
    const P = this.P, h = this.h;
    this.disc.reset(P.x, P.y); this.trN = 0; this.drag = null; this.pvKey = NaN; this.curve = 0; this.charge = -1;
    // on a dogleg the first throw points down the tee pad, not through the trees at the basket
    const tgt = h.def.aim && P.x === h.tee[0] && P.y === h.tee[1] ? h.def.aim : h.def.basket, dist = Math.hypot(tgt[0] - P.x, tgt[1] - P.y);
    this.ang = Math.atan2(tgt[1] - P.y, tgt[0] - P.x); this.pow = powerFor(dist, isPutt(h, P.x, P.y));
    if (P.cpu >= 0) {
      this.cpuS = null; this.cpuA = this.ang; this.cpuP = this.pow; this.cpuC = 0;
      this.plan = this.fast ? null : new Planner(h, P.x, P.y, P.cpu);
      this.go('cpu');
      if (this.fast) { this.cpuS = cpuThrow(P.cpu, planNow(h, P.x, P.y, P.cpu)); this.cpuStart = 0; }
    } else this.go('aim');
  },
  // the one entry point for a throw: a plain {angle, power, curve}. A later online mode can send exactly this
  throw(s) {
    const P = this.P;
    P.str++; P.teed = true; this.ang = s.angle; this.pow = s.power; this.curve = s.curve;
    applyThrow(this.disc, s); this.stepper.acc = 0; this.drag = null; this.trN = 0; this.trI = 0;
    Sfx.whoosh(s.power); this.go('fly');
  },
  bend(k) { if (this.phase !== 'aim') return; this.curve = clamp(Math.round((this.curve + k * 0.25) * 4) / 4, -1, 1); Sfx.blip(k > 0 ? 1.1 : 0.9); },
  aimInput(dt) {
    const I = Input, hx = (I.s.right ? 1 : 0) - (I.s.left ? 1 : 0), hy = (I.s.up ? 1 : 0) - (I.s.down ? 1 : 0);
    if (this.tapHint > 0) this.tapHint -= dt;
    // the throw: hold the main action to wind up, release at the mark. The power set with the arrows is only the mark,
    // the release decides the real power, so a throw takes timing as well as a plan
    if (this.charge >= 0) {
      if (I.pr('back')) { this.charge = -1; return; }
      if (I.s.act) { this.charge += dt; return; }
      const t = this.charge; this.charge = -1;
      // a tap shorter than CHARGE_MIN is not a throw: say how it works instead of throwing a dud
      if (t < CHARGE_MIN) { this.tapHint = 3; Sfx.blip(0.7); return; }
      this.humanThrow(chargeLevel(t), 0.03, 0);
      return;
    }
    if (hx) this.ang = wrapA(this.ang + hx * dt * (0.2 + Math.min(I.held.left + I.held.right, 1.5) * 0.9));
    if (hy) this.pow = clamp(this.pow + hy * dt * (0.2 + Math.min(I.held.up + I.held.down, 1.2) * 0.45), 0, 1);
    if (I.pr('cl')) this.bend(-1);
    if (I.pr('cr')) this.bend(1);
    if (I.pr('act')) { this.charge = 0; this.tapHint = 0; Sfx.blip(1.2); }
  },
  // a person's throw: the release wobbles a little, as a real arm does (sd of the angle in radians, relative sd of the power)
  humanThrow(power, aimSd, powSd) {
    const g = () => clamp(gauss(), -2.5, 2.5);
    this.throw({ angle: this.ang + g() * aimSd * (0.4 + 0.6 * power), power: clamp(power * (1 + g() * powSd), 0, 1), curve: this.curve });
  },
  // the CPU plans over several frames, turns to its line, then throws
  cpu() {
    const P = this.P;
    if (!this.cpuS && this.plan.run(6)) { this.cpuS = cpuThrow(P.cpu, this.plan.out); this.cpuStart = this.pt; }
    if (!this.cpuS) return;
    const k = clamp((this.pt - this.cpuStart) / 0.8, 0, 1), e = k * k * (3 - 2 * k), s = this.cpuS;
    this.ang = this.cpuA + wrapA(s.angle - this.cpuA) * e; this.pow = lerp(this.cpuP, s.power, e); this.curve = lerp(this.cpuC, s.curve, e);
    if (this.fast || this.pt - this.cpuStart >= 1.1) this.throw(s);
  },
  pushTrail() {
    const d = this.disc, T = this.trail, i = this.trI * 3;
    T[i] = d.x; T[i + 1] = d.y; T[i + 2] = d.z; this.trI = (this.trI + 1) % TRAIL_N; if (this.trN < TRAIL_N) this.trN++;
  },
  fly(dt) {
    const d = this.disc;
    if (this.fast) while (d.live) d.step();
    else this.stepper.run(dt, flyStep);
    if (d.ev & EV_TREE) { Sfx.thunk(d.hitV); if (!this.fast) Fx.burst(d.x, d.y, d.z, 12, 3, ['#4f9a5c', '#92c46a', '#2f7d5a'], 2.6, 0.8); }
    if (d.ev & EV_CLANK) Sfx.clank();
    if (d.ev & EV_LAND && d.state === 0) { Sfx.land(); if (!this.fast) { Fx.ring(d.x, d.y, 0, 1.4, '#fff3c4'); Fx.burst(d.x, d.y, 0, 6, 1.6, ['#c9e08a', '#7ab85c', '#d9b48a'], 2.2, 0.5); } }
    d.ev = 0; d.hitV = 0;
    if (!d.live) this.throwEnd();
  },
  update(dt) {
    const ph = this.phase, P = this.P;
    this.t += dt; this.pt += dt;
    if (ph === 'fly') this.fly(dt);
    else if (ph === 'cpu') this.cpu();
    else if (ph === 'aim') this.aimInput(dt);
    else if (ph === 'intro') { if (this.pt > 2.3 || this.fast || this.pt > 0.3 && Input.pr('act')) this.startTurn(); }
    else if (ph === 'settle') { if (this.pt > 0.6 || this.fast) this.turnDone(); }
    else if (ph === 'caught') { if (this.pt > (this.msg.big ? 2.2 : 1.6) || this.fast) this.nextTurn(); }
    else if (ph === 'water' || ph === 'ob') { if (this.pt > 1.4 || this.fast) { this.disc.reset(P.x, P.y); this.turnDone(); } }
    else if (ph === 'pick') { if (this.pt > 1.3 || this.fast) this.nextTurn(); }
    else if (ph === 'holeend') {
      if (this.pt > 1.6 || this.fast) { if (this.hole + 1 < HOLE_COUNT) this.loadHole(this.hole + 1); else { this.go('over'); UI.gameOver(); } }
    }
    if (this.aiming()) this.preview();
  },
  // the guide is worked out again only when the throw or the lie changes
  preview() {
    const P = this.P, key = this.ang * 1013 + this.pow * 331 + this.curve * 97 + P.x * 17 + P.y * 29 + this.hole * 7;
    if (key === this.pvKey) return;
    const s = this.pvS; s.angle = this.ang; s.power = this.pow; s.curve = this.curve;
    this.pvN = previewPath(this.h, P.x, P.y, s, this.pv); this.pvKey = key;
  },
  // the throw is over: in the basket, in the water, out of bounds or lying in play
  throwEnd() {
    const d = this.disc, P = this.P, h = this.h;
    if (d.state === 1) {
      P.done = true; P.card[this.hole] = P.str;
      const df = P.str - h.par, big = P.str === 1 || df <= -2;
      this.msg = { text: holeResult(h.par, P.str), sub: `${P.name} · ${P.str} ${P.str === 1 ? 'throw' : 'throws'}`, col: df < 0 ? '#ffd23f' : df === 0 ? '#ffffff' : '#ff9a8a', big };
      Sfx.chains(); if (big) Sfx.cheer();
      if (!this.fast) { proj(h.bx, h.by, 1.4); Confetti.burst(big ? 80 : df < 0 ? 40 : 14, ['#ffd23f', '#ff8a3d', '#9fe0ff', '#ffffff'], PX, PY - 30); }
      this.go('caught');
    } else if (d.state === 2) {
      P.str++; this.msg = { text: 'Splash!', sub: '+1 throw, back to the last lie', col: '#6cc4ff' };
      Sfx.splash(); if (!this.fast) { Fx.ring(d.x, d.y, 0, 2.4, '#effcf4', 0.6); Fx.ring(d.x, d.y, 0, 1.5, '#bfe6ff', 0.9); proj(d.x, d.y); Confetti.burst(18, ['#6cc4ff', '#bfe6ff', '#ffffff'], PX, PY); }
      this.go('water');
    } else if (d.state === 3) {
      P.str++; this.msg = { text: 'Out of bounds', sub: '+1 throw, back to the last lie', col: '#ff9a8a' };
      Sfx.out(); this.go('ob');
    } else { P.x = d.x; P.y = d.y; this.go('settle'); }
  },
  // after a throw that did not hole out: pick up at the limit, otherwise the next player
  turnDone() {
    const P = this.P, lim = strokeLimit(this.h.par);
    if (P.str >= lim) {
      P.done = true; P.str = lim; P.card[this.hole] = lim;
      this.msg = { text: 'Picked up', sub: `${P.name} takes ${lim}`, col: '#ff9a8a' }; Sfx.pick(); this.go('pick');
    } else this.nextTurn();
  },
  // everyone tees off in the tee order, then whoever is farthest from the basket throws next
  nextTurn() {
    const ps = this.players, h = this.h;
    let j = -1;
    for (const k of this.order) if (!ps[k].done && !ps[k].teed) { j = k; break; }
    if (j < 0) {
      let far = -1;
      for (const k of this.order) { const p = ps[k]; if (p.done) continue; const dd = Math.hypot(h.bx - p.x, h.by - p.y); if (dd > far) { far = dd; j = k; } }
    }
    if (j >= 0) { this.cur = j; this.startTurn(); return; }
    this.msg = { text: `Hole ${this.hole + 1} done`, sub: this.hole + 1 < HOLE_COUNT ? 'Next: ' + COURSE[this.hole + 1].name : '', col: '#ffd23f' };
    this.go('holeend');
  },
  // a number that changes whenever the picture would, so an idle aim screen is not redrawn
  key() { const d = this.disc; return this.ang * 1013 + this.pow * 331 + this.curve * 53 + this.cur * 7 + this.pid * 3 + d.x * 17 + d.y * 29 + d.z * 13 + (this.drag && this.drag.on ? 5 : 0) + this.players.length * 11 + (SETTINGS.guide + 1) * 101 + (this.charge >= 0 ? this.charge * 977 : 0) + (this.tapHint > 0 ? 3 : 0); },
  animating() {
    if (UI.screen) return Confetti.list.length > 0;
    const ph = this.phase;
    return (ph !== 'aim' && ph !== 'idle') || !this.rest || this.charge >= 0 || this.tapHint > 0 || Confetti.list.length > 0;
  },
};

// one physics step of the live throw, made once so a flight allocates nothing per frame. Returns true when the throw is over
const flyStep = () => { const d = Game.disc; d.step(); if (d.t % 5 === 0) Game.pushTrail(); return !d.live; };

// ---------- aiming with a mouse or finger: press anywhere and drag back (a slingshot), release to throw
const Aim = {
  id: -1,
  init(c) {
    c.addEventListener('pointerdown', e => this.down(e)); c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e)); c.addEventListener('pointercancel', e => { if (e.pointerId === this.id) this.end(); });
  },
  ok() { return !UI.screen && Game.phase === 'aim'; },
  down(e) {
    Sfx.unlock();
    if (!this.ok() || this.id >= 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    Input.last = e.pointerType === 'mouse' ? 'mouse' : 'touch'; this.id = e.pointerId; View.base = View.yaw;
    Game.drag = { ax: e.clientX, ay: e.clientY, cx: e.clientX, cy: e.clientY, on: false };
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  },
  move(e) {
    const g = Game.drag; if (!g || e.pointerId !== this.id) return;
    g.cx = e.clientX; g.cy = e.clientY;
    const dx = g.ax - g.cx, dy = g.ay - g.cy, d = Math.hypot(dx, dy), max = clamp(Math.min(W, H) * 0.3, 90, 200);
    g.on = d >= 14;
    if (g.on) { dirToWorld(dx, dy); Game.ang = Math.atan2(WY, WX); Game.pow = clamp(d / max, 0, 1); }
  },
  up(e) {
    if (e.pointerId !== this.id) return;
    const g = Game.drag; this.end();
    if (g && g.on && this.ok()) Game.humanThrow(Game.pow, 0.03, 0.04);
  },
  end() { this.id = -1; Game.drag = null; },
};
// the two curve buttons show only while a person aims with a finger or a mouse
let curveShown = false;
function curveButtons() {
  const on = !UI.screen && Game.phase === 'aim' && (Input.last === 'touch' || Input.last === 'mouse');
  if (on !== curveShown) { curveShown = on; document.getElementById('curve').hidden = !on; }
}

// ---------- menus
const UI = {
  screen: 'title', paused: false, el: null, sel: 0, newBest: false,
  slots: load('setup', [0, 1, 4, 4]),
  init() { this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title'); },
  show(name) {
    this.screen = name; this.sel = 0; View.dirty = true;
    const pb = document.getElementById('pause');
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; pb.hidden = !(Game.players.length && !this.paused); return; }
    pb.hidden = true; this.el.hidden = false; this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name](); this.focus();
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
    if (k.startsWith('slot')) {
      const i = +k.slice(4), n = SLOT_ORDER.length, at = SLOT_ORDER.indexOf(this.slots[i]);
      let v = SLOT_ORDER[(at + d + n) % n]; if (i === 0 && v === 4) v = SLOT_ORDER[(at + 2 * d + n) % n];
      this.slots[i] = v; save('setup', this.slots);
    } else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'guide') { SETTINGS.guide = (SETTINGS.guide + d + 3) % 3; saveSettings(); View.dirty = true; }
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  // menu navigation by keyboard and gamepad (one poll per frame, done in frame())
  nav() {
    const it = this.items(); if (!it.length) return;
    if (Input.rep('down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (Input.rep('up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel];
    if (cur && cur.dataset.k && (Input.pr('left') || Input.pr('right'))) this.ch(cur.dataset.k, Input.pr('left') ? -1 : 1);
    if (Input.pr('act') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    if ((Input.pr('back') || Input.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Disc</span><span>Golf</span></h1>
      <p class="tag">Nine holes through one day in the spruces, from dawn mist to dusk. One to four players.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Drag back and release to throw' : `Click, press ${Input.label('act')} or press A on a gamepad`}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'New game', 'Up to four players, nine holes'], ['help', 'How to play', 'Controls, curves, wind and scoring'], ['settings', 'Settings', 'Sound and the flight guide']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const best = load('best', 0);
    return `<div class="side"><h1 class="logo small"><span>Disc</span><span>Golf</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${best ? 'Best round on this device: ' + best + ' throws' : 'No rounds finished yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const rows = this.slots.map((v, i) => `<div class="srow" data-i data-k="slot${i}"><span><i class="dot" style="background:${COLORS[i]}"></i>Player ${i + 1}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${SLOT_KINDS[v]}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`).join('');
    return `<div class="side wide"><h2 class="hd">Players</h2><div class="list set">${rows}
      <button data-i data-act="go" class="go">Start round</button></div>
      <p class="foot">Everyone tees off in turn, then whoever is farthest from the basket throws next. Humans share the keyboard, gamepads or the screen.</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() {
    const s = this.slots.map((k, i) => ({ k, i })).filter(o => o.k !== 4);
    Game.fast = false; Game.start(s); this.paused = false; Input.clear(); this.show(null);
  },
  render_help() {
    const L = a => Input.label(a);
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Goal.</b> Land your disc in the basket in as few throws as you can over nine holes. A disc still out at ${OVER} throws over par is picked up and scores par plus ${OVER}.</p>
      <p><b>${isTouch ? 'Touch' : 'Mouse'}.</b> Press anywhere and drag back, like a slingshot. The disc flies the opposite way and a longer drag is a harder throw. Release to throw, or drag back to where you started to cancel. The two curve buttons bend the flight.</p>
      <p><b>Keyboard.</b> ${L('left')} ${L('right')} aim, ${L('up')} ${L('down')} set the power, ${L('cl')} and ${L('cr')} bend the flight left and right. To throw, hold ${L('act')}: the power bar swings up and back down, and you let go when it reaches the dark mark, the power you set. Early or late is weaker or harder. ${L('back')} while winding up cancels. ${L('pause')} pauses.</p>
      <p><b>Gamepad.</b> D-pad aims and sets the power, LB and RB bend the flight, hold A and let go at the mark, Start pauses.</p>
      <p><b>Every throw wobbles a little.</b> Long throws wobble more than short ones, so a perfect line still needs some luck.</p>
      <p><b>Curve.</b> A curved disc bends one way while it is fast, then fades back the other way as it slows. Use it to go round trees.</p>
      <p><b>Wind.</b> The arrow under the pause button shows it: up is the way you look. It drifts the disc for as long as it flies.</p>
      <p><b>Putts.</b> Within ${PUTT_R} m of the basket every throw is a putt: low, flat and nearly straight. The disc must reach the chains at chain height and not too fast.</p>
      <p><b>Hazards.</b> Trees and bushes knock the disc down. Water, the road and anything past the white stakes cost one throw, and you throw again from your last lie. Young trees are low enough to throw over.</p>
      <p><b>The map.</b> The card at the top left shows the whole hole with the basket up: water is blue, trees are dark circles, pink ones are bushes.</p>
      <p><b>Dotted line.</b> Shows the flight in this hole's wind, ignoring trees. Change it in Settings.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['guide', 'Flight guide', GUIDES[SETTINGS.guide]]];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div><p class="foot">The flight guide shows the start of your throw (Short) or the whole flight to where it lands (Full).</p></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.players.length || Game.phase === 'over') return;
    this.paused = true; Aim.end(); Game.charge = -1; this.show('pause');   // a wind-up does not survive a pause
  },
  render_pause() {
    const it = [['resume', 'Resume'], ['card', 'Scorecard'], ['help', 'How to play'], ['settings', 'Settings'], ['restart', 'Restart round'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])];
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); },
  act_restart() { this.act_go(); },
  act_quit() { this.paused = false; Game.idle(); this.show('main'); },
  act_card() { this.show('card'); },
  render_card() { return `<div class="center"><h2 class="hd">Scorecard</h2>${this.cardHtml()}<button data-i data-act="back" class="go">Back</button></div>`; },
  back_card() { this.show(this.paused ? 'pause' : 'result'); },
  cardHtml() {
    const par = HOLES.reduce((s, h) => s + h.par, 0);
    const rows = Game.players.map(p => `<tr><td><i class="dot" style="background:${p.color}"></i> ${p.name}</td>${p.card.map((v, i) => `<td class="${v == null ? '' : v < HOLES[i].par ? 'u' : v > HOLES[i].par ? 'o' : ''}">${v == null ? '' : v}</td>`).join('')}<td class="t">${cardTotal(p.card)}</td></tr>`).join('');
    return `<div class="cardwrap"><table class="tbl"><tr><th>Hole</th>${HOLES.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Tot</th></tr>
      <tr class="par"><td>Par</td>${HOLES.map(h => `<td>${h.par}</td>`).join('')}<td>${par}</td></tr>${rows}</table></div>`;
  },
  gameOver() {
    const best = load('best', 0), me = Game.players.filter(p => p.cpu < 0).map(p => cardTotal(p.card));
    this.newBest = me.length > 0 && (!best || Math.min(...me) < best);
    if (this.newBest) save('best', Math.min(...me));
    this.prize = () => { const hum = Game.players.filter(p => p.cpu < 0), cpu = Game.players.filter(p => p.cpu >= 0); if (hum.length === 1) { const mine = cardTotal(hum[0].card); const beat = cpu.length && cpu.every(p => cardTotal(p.card) > mine) ? Math.max(...cpu.map(p => p.cpu)) + 1 : 0, d = mine - HOLES.reduce((s, h) => s + h.par, 0), pts = d <= -8 ? 4 : d <= -5 ? 3 : d <= 0 ? 2 : d <= 6 ? 1 : 0; Pass.award('discgolf', Math.max(beat, pts), pts >= beat ? `${mine} throws for nine holes` : `Beat the ${CPU_LEVELS[beat - 1].name} CPU`); } };
    setTimeout(() => { if (Game.phase === 'over') { this.show('result'); this.prize(); } }, Game.fast ? 0 : 900);
  },
  render_result() {
    const par = HOLES.reduce((s, h) => s + h.par, 0);
    const ps = Game.players.map(p => ({ p, s: cardTotal(p.card) })).sort((a, c) => a.s - c.s), solo = ps.length === 1, w = ps[0];
    const head = solo ? `${w.s} throws` : ps[1].s === w.s ? 'A tie!' : w.p.name === 'You' ? 'You win!' : `${w.p.name} wins!`;
    return `<div class="center"><h2 class="hd">${head}</h2>
      ${this.newBest ? '<p class="best">New best round on this device!</p>' : ''}
      <div class="table">${ps.map(({ p, s }, i) => `<div class="trow"><span class="rk">${i + 1}</span><i class="dot" style="background:${p.color}"></i><span class="nm">${p.name}</span><b>${s}</b><small>${relText(s - par)}</small></div>`).join('')}</div>
      ${this.cardHtml()}
      <nav class="list row"><button data-i data-act="again"><b>Play again</b></button><button data-i data-act="setup"><b>Change players</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`;
  },
  act_again() { this.act_go(); },
  back_result() { this.act_quit(); },
};

// ---------- main loop
// frames run at the idle rate (see Loop in shared/core.js) when nothing on screen moves or is being aimed
let lastKey = NaN;
Coach.wire(UI, { id: () => GAME_ID, medals: ['beat the Easy CPU or finish within 6 over par', 'beat the Medium CPU or finish at par', 'beat the Hard CPU or finish 5 under par', 'beat the Expert CPU or finish 8 under par'] });
const showing = () => !Game.players.length && UI.screen === 'title' && Loop.attract();
const busy = () => View.dirty || Game.animating() || showing() || Input.active || !!Game.drag || Confetti.list.length > 0;
let idleT = 0;
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav();
  else if (Input.pr('pause')) UI.pause();
  else if (Game.players.length && !UI.paused) Game.update(dt);
  curveButtons(); const show = showing(), key = Game.key(), touched = key !== lastKey || Input.active || View.dirty; lastKey = key; if (show) Game.t += dt;
  // somebody who takes long over a throw: the picture rests until they move
  idleT = touched || Game.phase !== 'aim' ? 0 : idleT + dt; Game.rest = idleT > 25;
  if (!show && !Game.animating() && !touched) return; View.dirty = false; const step = UI.screen && !show ? 0 : dt;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); Stage.blur = UI.screen && UI.screen !== 'title' ? 0.8 : 0;
  camera(step, Game); drawScene(Game, step); Stage.draw(step); if (!UI.screen && Game.players.length) hud(); Confetti.draw(dt);
}
function hud() {
  const G = Game, P = G.P, ph = G.phase, h = G.h;
  if (!G.players.length) return;
  const aiming = ph === 'aim' || ph === 'cpu';
  drawHoleInfo(G, aiming ? Math.hypot(h.bx - P.x, h.by - P.y) : null); drawChips(G); drawWind(h); if (aiming) drawTag(G, Math.hypot(h.bx - P.x, h.by - P.y));
  if (ph === 'intro') banner(h.name, `Hole ${G.hole + 1} · Par ${h.par} · ${Math.round(Math.hypot(h.bx - h.tee[0], h.by - h.tee[1]))} m`, G.pt, '#ffd23f');
  else if (G.msg && (ph === 'caught' || ph === 'water' || ph === 'ob' || ph === 'pick' || ph === 'holeend')) banner(G.msg.text, G.msg.sub, G.pt, G.msg.col);
  if (G.drag && G.drag.on) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(G.drag.ax, G.drag.ay); ctx.lineTo(G.drag.cx, G.drag.cy); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(G.drag.ax, G.drag.ay, 5, 0, TAU); ctx.fill();
  }
  if (!aiming) return;
  const dev = Input.last, compact = compactUI(), putt = isPutt(h, P.x, P.y), L = a => Input.label(a), what = putt ? 'putt' : 'throw';
  if (ph === 'cpu') prompt(`${P.name} (CPU ${CPU_LEVELS[P.cpu].name}) is lining up`);
  else if (dev === 'touch' || dev === 'mouse') prompt(`${P.name}: drag back to aim, release to ${what}`);
  else if (G.charge >= 0) prompt(`Release ${dev === 'pad' ? 'A' : L('act')} at the mark`);
  else if (G.tapHint > 0) prompt(`Hold ${dev === 'pad' ? 'A' : L('act')} to wind up, then let go at the mark`);
  else if (dev === 'pad') prompt(`${P.name}: D-pad aim and power · LB RB curve · hold A to ${what}`);
  else prompt(`${P.name}: ${L('left')} ${L('right')} aim · ${L('up')} ${L('down')} power · ${L('cl')} ${L('cr')} curve · hold ${L('act')} to ${what}`);
  const mw = compact ? Math.min(140, (W - 60) / 2) : 150, y = compact ? H - 66 : H - 30;
  const x1 = compact ? W / 2 - mw - 14 : 22, x2 = compact ? W / 2 + 14 : 22 + mw + 30;
  // while winding up the bar shows the swing, and the white mark the power that was set
  const ch = G.charge >= 0 ? chargeLevel(G.charge) : -1;
  meter(x1, y, mw, 10, ch >= 0 ? ch : G.pow, `${putt ? 'Putt' : 'Power'} ${Math.round(G.pow * 100)}%`, P.color, ph === 'aim' && (ch >= 0 || dev === 'kb' || dev === 'pad') ? G.pow : -1);
  curveMeter(x2, y, mw, 10, G.curve, putt);
}

// boot() runs at the end of this file, the last script
function boot() {
  initView(document.getElementById('game'));
  Input.init(); Aim.init(cv); UI.init();
  if (isTouch) Input.last = 'touch';
  document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  for (const [id, k] of [['cl', -1], ['cr', 1]]) document.getElementById(id).addEventListener('pointerdown', e => { e.preventDefault(); Sfx.unlock(); Game.bend(k); });
  window.__disc = {
    Game, UI, Input, SETTINGS, View, COURSE, HOLES, Disc, Planner, planNow, cpuThrow, applyThrow, prepareHole, previewPath, powerFor, isPutt,
    inWater, isOut, onFair, lineBlocked, CPU_LEVELS, strokeLimit, cardTotal, cardPar, holeResult, relText, DRIVE_D, PUTT_D,
    STEP, PUTT_R, CATCH_R, CZ0, CZ1, CATCH_V, OVER, HOLE_COUNT, MAXT,
  };
  // a hidden page runs nothing, and its audio is suspended
  Loop.start({ frame, busy, hide() { Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
