// ui.js: the game flow (turns, holes, strokes), pointer aiming, menus, the main loop and boot

const COLORS = ['#ff6f9c', '#5cc0f4', '#ffd04a', '#a98af0'];
const CPU_NAMES = ['Pip', 'Willow', 'Rusty', 'Clover'];
const SLOT_KINDS = ['Human', 'CPU · Easy', 'CPU · Medium', 'CPU · Hard', 'Off', 'CPU · Expert'], SLOT_ORDER = [0, 1, 2, 3, 5, 4], lvl = k => k === 5 ? 3 : k - 1;   // 4 stays Off, so saved setups keep their meaning
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const GUIDES = ['Off', 'Short', 'Full'];
const PHASES = ['idle', 'intro', 'aim', 'cpu', 'roll', 'settle', 'sunk', 'water', 'pick', 'holeend', 'over'];
const COURSE = HOLES.map(prepareHole);
const BACKDROP = 6; // the hole shown behind the menus
const lookKey = () => { for (const c in Input.keys) if (Input.keys[c] === 'back' && c !== 'Backspace') return keyName(c); return Input.label('back'); };   // Backspace belongs to the menus
const wrap = a => a - TAU * Math.round(a / TAU);

// ---------- one round of nine holes for 1 to 4 players
const Game = {
  players: [], cur: 0, hole: 0, h: COURSE[BACKDROP], ball: new Ball(COURSE[BACKDROP]), phase: 'idle', pid: 0, pt: 0, t: 0, acc: 0, fast: false, msg: null,
  ang: 0, pow: 0.5, plan: null, cpuS: null, cpuT: 0, cpuA: 0, cpuP: 0, cpuStart: 0, pv: new Float64Array(6), pvN: 0, drag: null, wasSandy: false,
  // slots: [{k: 0 human, 1-3 CPU level + 1, i: setup slot (fixes the colour and CPU name)}]
  start(slots) {
    const humans = slots.filter(s => s.k === 0).length;
    this.players = slots.map(({ k, i }) => ({ name: k === 0 ? (humans > 1 ? 'Player ' + (i + 1) : 'You') : CPU_NAMES[i], cpu: k === 0 ? -1 : lvl(k), color: COLORS[i], card: Array(HOLE_COUNT).fill(null), str: 0, x: 0, y: 0, done: false, pow: 0.5 }));
    this.loadHole(0);
  },
  idle() { this.players = []; this.phase = 'idle'; this.pid = 0; this.h = COURSE[BACKDROP]; this.ball = new Ball(this.h); this.drag = null; View.dirty = true; },
  loadHole(i) {
    const h = COURSE[i]; this.hole = i; this.h = h; this.ball = new Ball(h); this.msg = null;
    for (const p of this.players) { p.str = 0; p.done = false; p.x = h.tee[0]; p.y = h.tee[1]; }
    this.cur = i % this.players.length; this.fresh = !i; this.go('intro');
  },
  go(ph) { this.phase = ph; this.pid = PHASES.indexOf(ph); this.pt = 0; View.dirty = true; },
  get P() { return this.players[this.cur]; },
  aiming() { return this.phase === 'aim' || this.phase === 'cpu'; },
  startTurn() {
    const P = this.P, b = this.ball, h = this.h;
    b.reset(P.x, P.y, b.tick); this.ang = Math.atan2(h.cy - P.y, h.cx - P.x); this.pow = P.pow; this.drag = null;
    if (P.cpu >= 0) {
      // the plan is made for tick cpuT, and the shot is struck at cpuT or a whole number of mover cycles later
      this.cpuS = null; this.cpuA = this.ang; this.cpuP = this.pow; this.cpuT = b.tick + (this.fast ? 0 : 360);
      if (this.fast) { this.plan = null; this.cpuS = cpuShot(P.cpu, planNow(h, P.x, P.y, b.tick)); this.cpuStart = this.pt; }
      else this.plan = new Planner(h, P.x, P.y, this.cpuT);
      this.go('cpu');
    } else this.go('aim');
  },
  // the one entry point for a stroke: a plain {angle, power}. A later online mode can send exactly this
  shoot(s) {
    const P = this.P;
    P.str++; P.pow = s.power; this.ang = s.angle; this.pow = s.power;
    applyShot(this.ball, s); this.wasSandy = false; this.acc = 0; this.drag = null; Sfx.putt(s.power);
    this.go('roll');
  },
  aimInput(dt) {
    const hx = (Input.s.right ? 1 : 0) - (Input.s.left ? 1 : 0), hy = (Input.s.up ? 1 : 0) - (Input.s.down ? 1 : 0);
    if (hx) this.ang = wrap(this.ang + hx * dt * (0.25 + Math.min(Input.held.left + Input.held.right, 1.5) * 1.1));
    if (hy) this.pow = clamp(this.pow + hy * dt * (0.3 + Math.min(Input.held.up + Input.held.down, 1.2) * 0.5), 0.03, 1);
    if (Input.pr('back')) this.look();
    if (Input.pr('act')) this.shoot({ angle: this.ang, power: this.pow });
  },
  // from above, or from behind the ball
  look() { View.low = View.low ? 0 : 1; View.dirty = true; Sfx.blip(View.low ? 1.1 : 0.9); },
  // the CPU turns to its planned line, charges the power, then strikes. Returns how many idle ticks to add
  cpu(n) {
    const P = this.P, b = this.ball;
    if (!this.cpuS && this.plan.run(this.fast ? Infinity : 6)) { this.cpuS = cpuShot(P.cpu, this.plan.out); this.cpuStart = this.pt; }
    if (!this.cpuS) return n;
    const k = clamp((this.pt - this.cpuStart) / 0.8, 0, 1), e = k * k * (3 - 2 * k);
    this.ang = this.cpuA + wrap(this.cpuS.angle - this.cpuA) * e; this.pow = lerp(this.cpuP, this.cpuS.power, e);
    if (!this.fast && this.pt - this.cpuStart < 1.05) return n;
    const cyc = this.h.cycle; let wait = (((this.cpuT - b.tick) % cyc) + cyc) % cyc;
    if (wait && this.fast) { b.tick += wait; wait = 0; }
    if (wait === 0) { this.shoot(this.cpuS); return 0; }
    const m = Math.min(n, wait); this.acc += (n - m) * STEP; return m;
  },
  roll(n) {
    const b = this.ball; let k = this.fast ? 1e9 : n;
    while (b.live && k-- > 0) b.step();
    if (b.hitV > 0.35) Sfx.bump(b.hitV);
    b.hitV = 0;
    if (b.sandy && !this.wasSandy) Sfx.sand();
    this.wasSandy = b.sandy;
    if (!b.live) this.shotEnd();
  },
  update(dt) {
    const b = this.ball, ph = this.phase, P = this.P;
    this.t += dt; this.pt += dt;
    this.acc = Math.min(this.acc + dt, 0.25);
    const n = Math.floor(this.acc / STEP); this.acc -= n * STEP;
    let adv = n; // steps the movers advance while the ball is not rolling
    if (ph === 'roll') { this.roll(n); adv = 0; }
    else if (ph === 'cpu') adv = this.cpu(n);
    else if (ph === 'intro') { if (this.pt > 1.7 || this.fast) this.startTurn(); }
    else if (ph === 'aim') { if (P.cpu < 0) this.aimInput(dt); }
    else if (ph === 'settle') { if (this.pt > 0.4 || this.fast) this.turnDone(); }
    else if (ph === 'sunk') { if (this.pt > (this.msg.big ? 2 : 1.4) || this.fast) this.nextTurn(); }
    else if (ph === 'water') { if (this.pt > 1.3 || this.fast) { b.reset(P.x, P.y, b.tick); this.turnDone(); } }
    else if (ph === 'pick') { if (this.pt > 1.3 || this.fast) this.nextTurn(); }
    else if (ph === 'holeend') {
      if (this.pt > 1.4 || this.fast) { if (this.hole + 1 < HOLE_COUNT) this.loadHole(this.hole + 1); else { this.go('over'); UI.gameOver(); } }
    }
    this.ball.tick += adv;
    if (this.aiming()) this.pvN = previewPath(this.h, this.ball.x, this.ball.y, this.ang, this.pow, this.pv);
  },
  // the ball stopped, dropped in the cup or went into the water
  shotEnd() {
    const b = this.ball, P = this.P, h = this.h;
    if (b.state === 1) {
      P.done = true; P.card[this.hole] = P.str;
      const d = P.str - h.par, big = P.str === 1 || d <= -2;
      this.msg = { text: holeResult(h.par, P.str, false), sub: `${P.name} · ${P.str} ${P.str === 1 ? 'stroke' : 'strokes'}`, col: d < 0 ? '#ffd23f' : d === 0 ? '#ffffff' : '#ff9a8a', big };
      Sfx.sink(); if (big) Sfx.cheer();
      if (!this.fast) { proj(h.cx, h.cy); Confetti.burst(big ? 80 : d < 0 ? 40 : 14, ['#ffd76a', '#ff9ac0', '#8fd6b4', '#b79af0', '#ffffff'], PX, PY); }
      this.go('sunk');
    } else if (b.state === 2) {
      P.str++; this.msg = { text: 'Splash!', sub: '+1 stroke, back to your last spot', col: '#6cc4ff' };
      Sfx.splash();
      this.go('water');
    } else { P.x = b.x; P.y = b.y; this.go('settle'); }
  },
  // after a stroke that did not hole out: pick the ball up at the limit, otherwise the next player
  turnDone() {
    const P = this.P, lim = strokeLimit(this.h.par);
    if (P.str >= lim) {
      P.done = true; P.str = lim; P.card[this.hole] = lim;
      this.msg = { text: 'Picked up', sub: `${P.name} takes ${lim}`, col: '#ff9a8a' }; Sfx.pick(); this.go('pick');
    } else this.nextTurn();
  },
  nextTurn() {
    const n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const j = (this.cur + k) % n;
      if (!this.players[j].done) { this.cur = j; this.startTurn(); return; }
    }
    this.msg = { text: `Hole ${this.hole + 1} done`, sub: this.hole + 1 < HOLE_COUNT ? 'Next: ' + COURSE[this.hole + 1].name : '', col: '#7dffa8' };
    this.go('holeend');
  },
  // a number that changes whenever the picture would, so an idle aim screen is not redrawn
  key() { const b = this.ball; return this.ang * 1013 + this.pow * 331 + this.cur * 7 + this.pid * 3 + b.x * 17 + b.y * 29 + (this.drag && this.drag.on ? 5 : 0) + this.players.length * 11 + (SETTINGS.guide + 1) * 101 + View.low * 57; },
  animating() { return !!this.players.length && !UI.screen && !this.rest; },
};

// ---------- aiming with a mouse or finger: press anywhere and drag back (a slingshot), release to putt
const Aim = {
  id: -1,
  init(c) {
    c.addEventListener('pointerdown', e => this.down(e)); c.addEventListener('pointermove', e => this.move(e));
    c.addEventListener('pointerup', e => this.up(e)); c.addEventListener('pointercancel', e => { if (e.pointerId === this.id) this.end(); });
  },
  ok() { return !UI.screen && Game.phase === 'aim' && Game.P.cpu < 0; },
  down(e) {
    Sfx.unlock();
    if (!this.ok() || this.id >= 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    Input.last = e.pointerType === 'mouse' ? 'mouse' : 'touch'; this.id = e.pointerId;
    Game.drag = { ax: e.clientX, ay: e.clientY, cx: e.clientX, cy: e.clientY, on: false };
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  },
  move(e) {
    const g = Game.drag; if (!g || e.pointerId !== this.id) return;
    g.cx = e.clientX; g.cy = e.clientY;
    const dx = g.ax - g.cx, dy = g.ay - g.cy, d = Math.hypot(dx, dy), max = clamp(Math.min(W, H) * 0.3, 90, 200);
    g.on = d >= 14;
    if (g.on) { dirToWorld(dx, dy); Game.ang = Math.atan2(WY, WX); Game.pow = clamp(d / max, 0.03, 1); }
  },
  up(e) {
    if (e.pointerId !== this.id) return;
    const g = Game.drag; this.end();
    if (g && g.on && this.ok()) Game.shoot({ angle: Game.ang, power: Game.pow });
  },
  end() { this.id = -1; Game.drag = null; },
};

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
    return `<div class="title-wrap"><h1 class="logo"><span>Mini</span><span>Golf</span></h1>
      <p class="tag">Nine little holes in a garden of giant toys. Bank it, curl it, time it, and mind the ducks.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Drag back and release to putt' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'New game', 'One to four players, nine holes'], ['help', 'How to play', 'Controls, terrain and scoring'], ['settings', 'Settings', 'Sound and the aiming guide']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const best = load('best', 0);
    return `<div class="side"><h1 class="logo small"><span>Mini</span><span>Golf</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${best ? 'Best round on this device: ' + best + ' strokes' : 'No rounds finished yet on this device'}</p></div>`;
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
      <p class="foot">Players take turns, one stroke each, on the same course. Humans share the keyboard, gamepads or the screen.</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() {
    const s = this.slots.map((k, i) => ({ k, i })).filter(o => o.k !== 4);
    Game.fast = false; Game.start(s); this.paused = false; Input.clear(); this.show(null);
  },
  render_help() {
    const pt = isTouch;
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Goal.</b> Sink the ball in as few strokes as you can over nine holes. A ball still out at ${OVER} strokes over par is picked up and scores par plus ${OVER}.</p>
      <p><b>${pt ? 'Touch' : 'Mouse'}.</b> Press anywhere and drag back, like a slingshot. The ball goes the opposite way and a longer drag is a harder putt. Release to putt, or drag back to where you started to cancel.</p>
      <p><b>Keyboard or gamepad.</b> ${Input.label('left')} ${Input.label('right')} turn the aim, ${Input.label('up')} ${Input.label('down')} set the power, ${Input.label('act')} (A on a gamepad) putts, ${lookKey()} (B) looks from behind the ball. ${Input.label('pause')} (Start) pauses.</p>
      <p><b>Terrain.</b> Sand grips the ball. A slope pushes the ball the way its arrows point. Water costs one stroke and the ball goes back to where you last putted from. The turning arms and the little trains are timing shots.</p>
      <p><b>The cup.</b> A ball that rolls over the cup slowly drops in. A fast one skips across.</p>
      <p><b>Dotted line.</b> Shows your shot and its first bounce. It ignores slopes, sand and moving parts. Change it in Settings.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['guide', 'Aiming guide', GUIDES[SETTINGS.guide]]];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div><p class="foot">The aiming guide shows the start of your shot (Short) or the whole shot and its first bounce (Full).</p></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.players.length || Game.phase === 'over') return;
    this.paused = true; Aim.end(); this.show('pause');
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
    this.prize = () => { const hum = Game.players.filter(p => p.cpu < 0), cpu = Game.players.filter(p => p.cpu >= 0); if (hum.length === 1) { const mine = cardTotal(hum[0].card); const beat = cpu.length && cpu.every(p => cardTotal(p.card) > mine) ? Math.max(...cpu.map(p => p.cpu)) + 1 : 0, d = mine - HOLES.reduce((s, h) => s + h.par, 0), pts = d <= -7 ? 4 : d <= -4 ? 3 : d <= 0 ? 2 : d <= 6 ? 1 : 0; Pass.award('golf', Math.max(beat, pts), pts >= beat ? `${mine} strokes for nine holes` : `Beat the ${CPU_LEVELS[beat - 1].name} CPU`); } };
    setTimeout(() => { if (Game.phase === 'over') { this.show('result'); this.prize(); } }, Game.fast ? 0 : 900);
  },
  render_result() {
    const par = HOLES.reduce((s, h) => s + h.par, 0);
    const ps = Game.players.map(p => ({ p, s: cardTotal(p.card) })).sort((a, c) => a.s - c.s), solo = ps.length === 1, w = ps[0];
    const head = solo ? `${w.s} strokes` : ps[1].s === w.s ? 'A tie!' : w.p.name === 'You' ? 'You win!' : `${w.p.name} wins!`;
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
Coach.wire(UI, { id: () => GAME_ID, medals: ['beat the Easy CPU or finish within 6 over par', 'beat the Medium CPU or finish at par', 'beat the Hard CPU or finish 4 under par', 'beat the Expert CPU or finish 7 under par'] });
const showing = () => !Game.players.length && UI.screen === 'title' && Loop.attract();
const busy = () => View.dirty || Game.animating() || showing() || Input.active || !!Game.drag || Confetti.list.length > 0;
let idleT = 0;
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav();
  else if (Input.pr('pause')) UI.pause();
  else if (Game.players.length && !UI.paused) Game.update(dt);
  const show = showing(), key = Game.key(), touched = key !== lastKey || Input.active || View.dirty; lastKey = key; if (show) { Game.t += dt; Game.ball.tick += Math.round(dt / STEP); }
  // somebody who takes long over a putt: the picture rests until they move
  idleT = touched || Game.phase !== 'aim' ? 0 : idleT + dt; Game.rest = idleT > 25; const vb = document.getElementById('view'); vb.hidden = !!UI.screen || !Game.players.length;
  if (!View.dirty && !show && !Game.animating() && !Confetti.list.length && !touched) return; View.dirty = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); Stage.blur = UI.screen && UI.screen !== 'title' ? 0.8 : 0;
  drawScene(Game, UI.screen && !show ? 0 : dt); if (!UI.screen && Game.players.length) hud(); Confetti.draw(dt);
}
function hud() {
  const G = Game, P = G.P, ph = G.phase;
  if (!G.players.length) return;
  drawHoleInfo(G); drawChips(G);
  if (ph === 'intro') banner(G.h.name, `Hole ${G.hole + 1} · Par ${G.h.par}`, G.pt, '#ffd76a');
  else if (G.msg && (ph === 'sunk' || ph === 'water' || ph === 'pick' || ph === 'holeend')) banner(G.msg.text, G.msg.sub, G.pt, G.msg.col);
  if (G.drag && G.drag.on) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(G.drag.ax, G.drag.ay); ctx.lineTo(G.drag.cx, G.drag.cy); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(G.drag.ax, G.drag.ay, 5, 0, TAU); ctx.fill();
  }
  if (ph !== 'aim' && ph !== 'cpu') return;
  const dev = Input.last, compact = W < 700, mw = Math.min(150, W * 0.4);
  if (ph === 'cpu') prompt(`${P.name} (CPU ${CPU_LEVELS[P.cpu].name}) is lining up`);
  else if (dev === 'touch' || dev === 'mouse') prompt(`${P.name}: drag back, let go to putt`);
  else if (dev === 'pad') prompt(`${P.name}: D-pad aim and power · A to putt · B to look`);
  else prompt(`${P.name}: ${Input.label('left')} ${Input.label('right')} aim · ${Input.label('up')} ${Input.label('down')} power · ${Input.label('act')} to putt · ${lookKey()} to look`);
  meter(compact ? (W - mw) / 2 : 22, compact ? H - 64 : H - 26, mw, 10, G.pow, `Power ${Math.round(G.pow * 100)}%`, P.color);
}

// boot() runs at the end of this file, the last script
function boot() {
  initView(document.getElementById('game'));
  Input.init(); Aim.init(cv); UI.init();
  if (isTouch) Input.last = 'touch';
  document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); UI.pause(); });
  document.getElementById('view').addEventListener('click', () => { Sfx.unlock(); if (Game.phase === 'aim' || Game.phase === 'cpu') Game.look(); });
  window.__golf = {
    Game, UI, Input, SETTINGS, View, COURSE, HOLES, Ball, Planner, planNow, cpuShot, applyShot, prepareHole, pose, onCourse, inWater, sandAt, fieldOf, fieldAt, previewPath,
    CPU_LEVELS, strokeLimit, cardTotal, cardPar, holeResult, relText, R, CUP, STEP, VMAX, OVER, HOLE_COUNT, MAXT, frame, hz, S3: () => S3,
  };
  // a hidden page runs nothing, and its audio is suspended
  Loop.start({ frame, busy, hide() { Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
