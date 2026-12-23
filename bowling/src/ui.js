// ui.js: the game flow (turns, frames, messages), menus, touch controls, main loop and boot

const COLORS = ['#ff4f8b', '#3fb6ff', '#ffd23f', '#6ee37a'];
const CPU_NAMES = ['Nova', 'Juniper', 'Orbit', 'Maple'];
const SLOT_KINDS = ['Human', 'CPU · Easy', 'CPU · Medium', 'CPU · Hard', 'Off'];
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const GUIDES = ['Off', 'Near', 'Full'];

const AIMING = new Set(['pos', 'aim', 'spin', 'power']);
// is this bowler controlled on this device? (online, the others are CPU or another device)
const mine = P => !!P && P.cpu < 0 && (P.rid || '') === (Net.role === 'guest' ? Net.id : '');

// ---------- one game of ten frames for 1 to 4 bowlers
const Game = {
  players: [], cur: 0, lane: new Lane(), phase: 'idle', pt: 0, t: 0, st: new Stepper(STEP, 16), camMoving: false, ents: [], gd: { y0: NaN, ang: 0, spin: 0, path: null }, msg: null, fast: false, meterT: 0, power: 0, before: null, frameBefore: 0,
  cpuShot: null, drop: 0, camX: -5.4, camZ: 2.3, gid: 0, sent: false, notice: null,
  // slots: [{k: 0 human, 1-3 CPU level + 1, i: setup slot (fixes the colour and CPU name), rid: online guest id, name}]
  start(slots) {
    const humans = slots.filter(s => s.k === 0).length;
    this.players = slots.map(({ k, i, rid, name }) => ({ name: name || (k === 0 ? (humans > 1 ? 'Player ' + (i + 1) : 'You') : CPU_NAMES[i]), cpu: k === 0 ? -1 : k - 1, rid: rid || '', color: COLORS[i], rolls: [], y0: 0.14, ang: -0.012, spin: -0.45, streak: 0 }));
    this.cur = 0; this.lane.rack(FULL); this.msg = null; this.camX = -5.4; this.camZ = CAM_Z; this.gid = (this.gid + 1) % 1e6;
    this.go('intro');
  },
  go(ph) { this.phase = ph; this.pt = 0; this.sent = false; if (Net.role === 'host') Online.pushState(); },
  get P() { return this.players[this.cur]; },
  beginTurn() {
    const P = this.P;
    this.frameBefore = frameState(P.rolls).frame;
    if (P.cpu >= 0) { this.cpuShot = cpuThrow(this.lane.standing(), P.cpu, -1); this.cpuFrom = { y0: P.y0, ang: P.ang, spin: P.spin }; }
    this.go(P.cpu >= 0 ? 'cpu' : 'pos');
  },
  // the four aiming steps, driven by this device's input
  aimInput(P, dt) {
    const ph = this.phase, v = (Input.s.right ? 1 : 0) - (Input.s.left ? 1 : 0), go = p => { if (Net.role === 'guest') { this.phase = p; this.pt = 0; } else this.go(p); };
    if (this.sent) return;
    if (ph === 'pos') {
      P.y0 = clamp(P.y0 + v * dt * (0.35 + Math.min(Input.held.left + Input.held.right, 1) * 0.35), -0.42, 0.42);
      if (Input.pr('act')) { Sfx.blip(); go('aim'); }
    } else if (ph === 'aim') {
      P.ang = clamp(P.ang + v * dt * (0.018 + Math.min(Input.held.left + Input.held.right, 1.2) * 0.03), -0.075, 0.075);
      if (Input.pr('act')) { Sfx.blip(1.2); go('spin'); }
      else if (Input.pr('back')) go('pos');
    } else if (ph === 'spin') {
      P.spin = clamp(P.spin + v * dt * 1.1, -1, 1);
      if (Math.abs(P.spin) < 0.04 && !v) P.spin = 0;
      if (Input.pr('act')) { Sfx.blip(1.4); go('power'); this.meterT = -1; }
      else if (Input.pr('back')) go('aim');
    } else if (ph === 'power') {
      // hold to swing: the meter rises to full and falls back. Let go to bowl
      if (this.meterT < 0) { if (Input.pr('act')) this.meterT = 0; else if (Input.pr('back')) go('spin'); }
      else {
        this.meterT += dt; this.power = (1 - Math.cos(this.meterT * Math.PI / 0.85)) / 2;
        if (!Input.s.act) {
          const pw = Math.max(0.05, this.power);
          if (Net.role === 'guest') { this.sent = true; Online.sendThrow(P, pw); } else this.release(P.y0, P.ang, P.spin, pw);
        }
      }
    }
  },
  update(dt) {
    if (Net.role === 'guest') return Online.guestUpdate(dt);
    this.t += dt; this.pt += dt;
    const P = this.P, ph = this.phase;
    if (ph === 'intro') { if (this.pt > 0.8) this.beginTurn(); }
    else if (AIMING.has(ph)) { if (mine(P)) this.aimInput(P, dt); }
    else if (ph === 'cpu') {
      // the CPU walks to its spot, lines up and swings, so a human can follow what it does
      const s = this.cpuShot, f = this.cpuFrom, k = clamp(this.pt / 0.9, 0, 1), e = k * k * (3 - 2 * k);
      P.y0 = lerp(f.y0, s.y0, e); P.ang = lerp(f.ang, s.ang, e); P.spin = lerp(f.spin, s.spin, e);
      this.power = clamp((this.pt - 1.0) / 0.5, 0, 1) * s.power;
      if (this.pt > 1.5 || this.fast) { P.y0 = s.y0; P.ang = s.ang; P.spin = s.spin; this.release(s.y0, s.ang, s.spin, s.power); }
    } else if (ph === 'roll') {
      // fast (tests) plays up to 4000 steps in one call
      this.st.run(this.fast ? 4000 * STEP : dt, () => { this.lane.step(); return this.lane.settled() || this.lane.t > 10; }, this.fast ? 4000 : undefined);
      this.sounds();
      const b = this.lane.ball;
      Sfx.roll(b && !b.done ? clamp(Math.hypot(b.vx, b.vy) / 9, 0, 1) : 0, b && b.gutter);
      if (this.lane.settled() || this.lane.t > 10) { Sfx.roll(0); this.go('settle'); }
    } else if (ph === 'settle') { if (this.pt > 0.45 || this.fast) this.score(); }
    else if (ph === 'result') { if (this.pt > (this.msg && this.msg.big ? 2.0 : 1.3) || this.fast) this.next(); }
    else if (ph === 'sweep') {
      this.sweep();
      if (this.pt > 0.55 || this.fast) { for (const p of this.lane.pins) p.z = 0; this.beginTurn(); }
    }
    this.camera(dt);
    if (Net.role === 'host') Online.hostTick(dt);
  },
  // the pinsetter lowers a fresh rack
  sweep() { this.drop = clamp(1 - this.pt / 0.45, 0, 1); for (const p of this.lane.pins) p.z = this.drop * 0.7; },
  release(y0, ang, spin, power) {
    this.before = this.lane.standing(); this.power = power;
    this.lane.throwBall(y0, ang, spin, power); Sfx.release(); this.st.acc = 0;
    this.go('roll');
  },
  sounds() {
    for (const e of this.lane.events) { this.sound(e); if (Net.role === 'host') Online.ev.push(e.k === 'gutter' ? ['g', 0] : [e.k === 'pin' ? 'p' : 'c', Math.round(e.v * 100) / 100]); }
    this.lane.events.length = 0;
  },
  sound(e) { if (e.k === 'pin') Sfx.pin(e.v * 3); else if (e.k === 'clack') Sfx.pin(Math.min(2, e.v)); else if (e.k === 'gutter') Sfx.thud(); },
  // sounds and confetti for a result banner (guests replay these from the host's message)
  effects(msg) {
    if (!msg) return;
    if (msg.fx === 'strike') { Sfx.strike(); if (!this.fast) Confetti.burst(70, ['#ffd23f', '#ff4fd8', '#46e6ff', '#ffffff']); }
    else if (msg.fx === 'spare') { Sfx.spare(); if (!this.fast) Confetti.burst(36, ['#46e6ff', '#ffffff']); }
    else if (msg.fx === 'gutter') Sfx.gutter();
  },
  score() {
    const P = this.P, after = this.lane.standing(), before = this.before;
    // a pin that wobbled and stayed up is still standing: settle() waited for it
    let knocked = 0; for (let i = 0; i < 10; i++) if (before[i] && !after[i]) knocked++;
    const fresh = before.every(Boolean), left = after.filter(Boolean).length, b = this.lane.ball;
    P.rolls.push(knocked);
    let msg;
    if (fresh && knocked === 10) {
      P.streak++;
      const words = ['STRIKE!', 'DOUBLE!', 'TURKEY!'];
      msg = { text: words[P.streak - 1] || P.streak + ' IN A ROW!', sub: P.name, col: '#ffd23f', big: true, fx: 'strike' };
    } else if (!fresh && left === 0 && knocked > 0) {
      msg = { text: 'SPARE!', sub: P.name, col: '#46e6ff', big: true, fx: 'spare' };
    } else {
      if (fresh) P.streak = 0;
      if (knocked === 0) msg = { text: b && b.gutter ? 'Gutter ball' : 'Missed', sub: '', col: '#ff8a8a', fx: b && b.gutter ? 'gutter' : '' };
      else if (fresh && isSplit(after)) msg = { text: 'Split!', sub: knocked + ' down', col: '#ff8a3d' };
      else msg = { text: String(knocked), sub: knocked === 1 ? 'pin' : 'pins', col: '#ffffff' };
    }
    if (!fresh && left > 0) P.streak = 0;
    this.msg = msg; this.effects(msg); this.go('result');
  },
  next() {
    const P = this.P, st = frameState(P.rolls);
    this.msg = null;
    if (!st.done && st.frame === this.frameBefore) {
      // same frame, same bowler: a fresh rack in the tenth after a strike or spare, else the leftovers
      this.lane.rack(st.fresh ? FULL : this.lane.standing());
      if (st.fresh) { Sfx.reset(); this.go('sweep'); } else this.beginTurn();
      return;
    }
    // next bowler who still has frames to play
    const n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const j = (this.cur + k) % n;
      if (!frameState(this.players[j].rolls).done) { this.cur = j; this.lane.rack(FULL); Sfx.reset(); this.go('sweep'); return; }
    }
    this.go('over'); UI.gameOver();
  },
  camera(dt) {
    const b = this.lane.ball, ph = this.phase;
    let tx = -5.4, tz = CAM_Z;
    if (ph === 'roll' && b) { tx = clamp(b.x - 5.2, -5.4, 11.6); tz = lerp(CAM_Z, 1.3, clamp(b.x / 14, 0, 1)); }
    else if (ph === 'settle' || ph === 'result') { tx = 11.6; tz = 1.3; }
    const k = this.fast ? 1 : 1 - Math.exp(-dt * (ph === 'roll' ? 6 : 3));
    this.camX += (tx - this.camX) * k; this.camZ += (tz - this.camZ) * k;
    this.camMoving = Math.abs(tx - this.camX) + Math.abs(tz - this.camZ) > 0.01;
    if (!this.camMoving) { this.camX = tx; this.camZ = tz; }   // settled: the alley can come from its cached picture
  },
  draw(dt) {
    setCam(this.camX, this.camZ, 18.6);
    const lane = this.lane, P = this.P, ph = this.phase;
    drawAlley(this.t, lane, ph === 'result' && this.msg && this.msg.fx === 'strike');
    if (lane.ball && ph === 'roll') { if (lane.ball.x < 17.9) this.met = false; else if (!this.met && !lane.ball.gutter) { this.met = true; Puffs.ring(18, lane.ball.y, 0.12, 0.8, '#fff3c4', 0.35); Puffs.burst(18.1, lane.ball.y, 0.15, 16, 2.6, ['#fff3c4', '#ffd23f', '#ffffff'], 3, 0.6); } }
    // pins and ball, far to near
    const ents = this.ents, b = lane.ball;
    ents.length = 0; for (const p of lane.pins) if (p.state !== 'gone') ents.push(p);
    // a ball in the pit is out of sight
    if (b && b.x < L.pit + 0.2) ents.push({ ball: b, x: b.x });
    ents.sort((a, c) => c.x - a.x);
    for (const e of ents) e.ball ? drawBall(e.ball, P ? P.color : '#3fb6ff') : drawPin(e);
    if (Puffs.live()) { Puffs.step(dt); Puffs.draw(ctx, PTL); }
    if (!P) return;
    const aiming = ph === 'pos' || ph === 'aim' || ph === 'spin' || ph === 'power' || ph === 'cpu' || ph === 'intro' || ph === 'sweep';
    // the bowler: holding the ball until the release, then following through
    const swing = ph === 'power' || ph === 'cpu' ? this.power : ph === 'roll' ? -0.35 : 0;
    const bx = ph === 'roll' || ph === 'settle' || ph === 'result' ? -0.75 : -1.0 + (ph === 'power' && this.meterT > 0 ? Math.min(0.25, this.meterT * 0.3) : 0);
    if (Cam.x < -2) {
      drawBowler(bx, P.y0 - 0.17, P.color, this.cur, swing, dt, aiming);
    }
    // the guide goes on top: it marks the floor in front of the bowler
    if (aiming && SETTINGS.guide && ph !== 'intro' && ph !== 'sweep' && (P.cpu < 0 || this.pt > 0.3)) {
      // the path is recomputed only when the aim changes
      const g = this.gd;
      if (g.y0 !== P.y0 || g.ang !== P.ang || g.spin !== P.spin) { g.y0 = P.y0; g.ang = P.ang; g.spin = P.spin; g.path = Lane.path(P.y0, P.ang, P.spin, 0.75, L.len, 12); }
      drawGuide(g.path, P.color, SETTINGS.guide === 2 ? L.len : 6.2);
    }
  },
};

// ---------- menus
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  slots: load('setup', [0, 2, 4, 4]),
  init() { this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title'); },
  show(name) {
    this.screen = name; this.sel = 0;
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; Touch.show(!!Game.players.length && !this.paused); return; }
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
    if (k.startsWith('slot')) {
      const i = +k.slice(4), n = SLOT_KINDS.length;
      let v = (this.slots[i] + d + n) % n; if (i === 0 && v === 4) v = (v + d + n) % n;
      this.slots[i] = v; save('setup', this.slots);
    } else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); saveSettings(); }
    else if (k === 'guide') { SETTINGS.guide = (SETTINGS.guide + d + 3) % 3; saveSettings(); }
    else if (k.startsWith('cpu')) Online.chCpu(+k.slice(3), d);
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
    return `<div class="title-wrap"><h1 class="logo"><span>Bowling</span></h1>
      <p class="tag">Ten-pin bowling under the neon. One to four bowlers, any mix of friends and CPU.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['setup', 'New game', 'Up to four bowlers, one lane'], ['online', 'Online', 'Bowl with friends on their own devices'], ['help', 'How to bowl', 'Controls, spin and scoring'], ['settings', 'Settings', 'Sound and aiming guide']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const best = load('best', 0);
    return `<div class="side"><h1 class="logo small"><span>Bowling</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${best ? 'Best game on this device: ' + best : 'No games bowled yet on this device'}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { Sfx.silence(); location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const rows = this.slots.map((v, i) => `<div class="srow" data-i data-k="slot${i}"><span><i class="dot" style="background:${COLORS[i]}"></i>Bowler ${i + 1}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${SLOT_KINDS[v]}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`).join('');
    return `<div class="side wide"><h2 class="hd">Bowlers</h2><div class="list set">${rows}
      <button data-i data-act="go" class="go">Start game</button></div>
      <p class="foot">Bowlers take turns on one lane, a frame each. Humans share the keyboard, gamepads or the screen.</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() {
    const s = this.slots.map((k, i) => ({ k, i })).filter(o => o.k !== 4);
    Game.fast = false; Game.start(s); this.paused = false; this.show(null);
  },
  render_help() {
    const k = isTouch ? { lr: '◀ ▶', ok: 'Roll', back: '↺' } : { lr: Input.label('left') + ' ' + Input.label('right'), ok: Input.label('act'), back: Input.label('back') };
    return `<div class="side wide"><h2 class="hd">How to bowl</h2><div class="help">
      <p><b>1. Stand.</b> ${k.lr} moves you across the approach. ${k.ok} to set.</p>
      <p><b>2. Aim.</b> ${k.lr} turns your line. The dots show where the ball starts out. ${k.ok} to set.</p>
      <p><b>3. Curve.</b> ${k.lr} sets the spin. The ball skids on the oily first part of the lane, then hooks on the dry end. ${k.ok} to set.</p>
      <p><b>4. Swing.</b> Hold ${k.ok}: the power meter rises and falls. Let go to bowl. Slower balls curve more.</p>
      <p>${k.back} steps back. ${isTouch ? 'The pause button' : Input.label('pause')} pauses. A gamepad works too: stick or D-pad, A, B and Start.</p>
      <p><b>Scoring.</b> Ten frames, two balls each. A strike (all ten with the first ball) scores 10 plus your next two balls. A spare (all ten with two) scores 10 plus your next ball. Strike or spare in the tenth frame and you get bonus balls. A perfect game is 300.</p>
      <p><b>Tip.</b> Aim for the pocket, just beside the head pin on the side your ball curves in from.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['guide', 'Aiming guide', GUIDES[SETTINGS.guide]]];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div><p class="foot">The aiming guide shows the start of your line (Near) or its whole path to the pins (Full).</p></div>`;
  },
  back_settings() { this.act_back(); },
  // a guest's menu does not stop the game: the host keeps it running for everyone
  pause() {
    if (this.screen || !Game.players.length || Game.phase === 'over') return;
    this.paused = Net.role !== 'guest'; Sfx.roll(0); this.show('pause');
    if (Net.role === 'host') Online.pushState();
  },
  render_pause() {
    const it = Net.role === 'guest' ? [['resume', 'Back to the game'], ['help', 'How to bowl'], ['settings', 'Settings'], ['quit', 'Leave the game']]
      : [['resume', 'Resume'], ['help', 'How to bowl'], ['settings', 'Settings'], ['restart', 'Restart game'], ['quit', Net.role === 'host' ? 'End the online game' : 'Quit to menu'], ...(FROM_RESORT && !Net.role ? [['resort', 'Back to the resort']] : [])];
    return `<div class="side"><h2 class="hd">${Net.role === 'guest' ? 'Menu' : 'Paused'}</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav>
      ${Net.role === 'host' ? '<p class="foot">Everyone else is paused too.</p>' : ''}</div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); if (Net.role === 'host') Online.pushState(); },
  act_restart() { if (Net.role === 'host') Online.restart(); else this.act_go(); },
  act_quit() { if (Net.role) Online.leave(); this.paused = false; Game.players = []; Game.phase = 'idle'; Game.lane.rack(FULL); Sfx.roll(0); this.show('main'); },
  gameOver() {
    const best = load('best', 0), me = Game.players.filter(mine);
    this.newBest = me.some(p => liveTotal(p.rolls) > best);
    if (this.newBest) save('best', Math.max(...me.map(p => liveTotal(p.rolls))));
    this.prize = () => { const hum = Game.players.filter(p => p.cpu < 0), cpu = Game.players.filter(p => p.cpu >= 0); if (hum.length === 1 && !Net.role) { const mine = liveTotal(hum[0].rolls); const beat = cpu.length && cpu.every(p => liveTotal(p.rolls) < mine) ? Math.max(...cpu.map(p => p.cpu)) + 1 : 0, pts = mine >= 200 ? 3 : mine >= 150 ? 2 : mine >= 100 ? 1 : 0; Pass.award('bowling', Math.max(beat, pts), pts >= beat ? `${mine} points in one game` : `Beat the ${CPU_LEVELS[beat - 1].name} CPU`); } };
    setTimeout(() => { if (Game.phase === 'over') { this.show('result'); this.prize(); } }, Game.fast ? 0 : 900);
  },
  render_result() {
    const ps = Game.players.map(p => ({ p, s: liveTotal(p.rolls) })).sort((a, c) => c.s - a.s);
    const solo = ps.length === 1, w = ps[0];
    const head = solo ? `${w.s} points` : (ps[1] && ps[1].s === w.s ? 'A tie!' : w.p.name === 'You' ? 'You win!' : `${w.p.name} wins!`);
    return `<div class="center"><h2 class="hd">${head}</h2>
      ${this.newBest ? '<p class="best">New best on this device!</p>' : ''}
      <div class="table">${ps.map(({ p, s }, i) => `<div class="trow"><span class="rk">${i + 1}</span><i class="dot" style="background:${p.color}"></i><span class="nm">${p.name}</span><b>${s}</b></div>`).join('')}</div>
      ${Net.role === 'guest' ? `<p class="foot">Waiting for ${Online.hostName()} to start another game</p><nav class="list row"><button data-i data-act="quit"><b>Leave</b></button></nav>`
      : Net.role === 'host' ? '<nav class="list row"><button data-i data-act="again"><b>Play again</b></button><button data-i data-act="lobby"><b>Change bowlers</b></button><button data-i data-act="quit"><b>End online game</b></button></nav>'
      : `<nav class="list row"><button data-i data-act="again"><b>Play again</b></button><button data-i data-act="setup"><b>Change bowlers</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav>`}</div>`;
  },
  act_again() { if (Net.role === 'host') Online.restart(); else this.act_go(); },
  back_result() { this.act_quit(); },
};

// ---------- touch controls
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
// frames run at the idle rate (see Loop in shared/core.js) when nothing on screen moves
const STILL = new Set(['pos', 'aim', 'spin']);
Coach.wire(UI, { id: () => GAME_ID, medals: ['beat the Easy CPU or score 100', 'beat the Medium CPU or score 150', 'beat the Hard CPU or score 200'] });
function busy() {
  if (Confetti.list.length) return true;
  if (UI.paused || !Game.players.length || Game.phase === 'over') return false;
  if (Net.role || Game.camMoving || Input.active) return true;
  return !STILL.has(Game.phase) && !(Game.phase === 'power' && Game.meterT < 0);
}
const Rest = { k: '', n: 0 };
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav();
  else {
    if (Input.pr('pause')) UI.pause();
    else if (Game.players.length && !UI.paused) Game.update(dt);
  }
  // behind a menu the alley is a still picture with a light blur. Online games keep drawing, because the host's game runs on
  // it is drawn once, then again after a resize, a change of players or phase (a quit, a new game) or while confetti falls
  const still = !!UI.screen && !Net.role && !Loop.attract(), sk = Game.players.length + Game.phase;
  if (still && Cam.still === sk && !Confetti.list.length) return;
  // a person lining up in thought: nothing moves, so after a few quiet frames the picture is left alone but for once a second. Any key or change draws at once
  const P = Game.P, rk = P && !UI.screen && !(Game.notice && Game.notice.t > 0) && !Puffs.live() && !busy() && performance.now() > Loop.until ? Game.phase + Game.cur + '|' + P.y0 + '|' + P.ang + '|' + P.spin + '|' + Input.last + W + '|' + H + '|' + DPR : '';
  Rest.n = rk && rk === Rest.k ? Rest.n + 1 : 0; Rest.k = rk; if (Rest.n > 8 && Rest.n % 15) return;
  Cam.still = still ? sk : null;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (Game.players.length) Game.draw(dt);
  else {
    Game.t += dt; setCam(-5.4 + Math.sin(Game.t * 0.15) * 0.6, CAM_Z, 18.6); drawAlley(Game.t, Game.lane);
    const pins = Game.lane.pins; for (let i = pins.length - 1; i >= 0; i--) drawPin(pins[i]);
  }
  // browsers without a canvas filter skip the blur and keep the sharp picture
  if (still && UI.screen !== 'title') { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = `blur(${2 * DPR}px)`; ctx.drawImage(cv, 0, 0); ctx.restore(); }
  else if (Game.players.length && !UI.screen) hud(dt);
  Confetti.draw(dt);
}
function hud(dt) {
  const G = Game, P = G.P, ph = G.phase;
  const bottom = drawScoreboard(G);
  const s = Math.max(9, Math.min(14, W / 70));
  drawRackIcon(W - s * 3.4, bottom + s * 3, s, G.lane.standing());
  if (G.msg && (ph === 'result')) banner(G.msg.text, G.msg.sub, G.pt, G.msg.col);
  if (G.notice && (G.notice.t -= dt) > 0) notice(G.notice.text);
  if (!P) return;
  const dev = Input.last, ok = dev === 'touch' ? 'Roll' : dev === 'pad' ? 'A' : Input.label('act'), lr = dev === 'touch' ? '◀ ▶' : dev === 'pad' ? 'D-pad' : Input.label('left') + ' ' + Input.label('right');
  const mw = Math.min(260, W * 0.5), mx = 18, my = H - (isTouch ? 190 : 92);
  if (Online.hostPaused) prompt(`${Online.hostName()} paused the game`);
  else if (P.cpu >= 0 && (ph === 'cpu')) prompt(`${P.name} (CPU ${CPU_LEVELS[P.cpu].name}) is bowling`);
  else if (AIMING.has(ph) && !mine(P)) prompt(`${P.name} is lining up`);
  else if (G.sent) prompt('Bowling…');
  else if (ph === 'pos') prompt(`${P.name}: ${lr} to move · ${ok} to set`);
  else if (ph === 'aim') prompt(`Aim ${lr} · ${ok} to set`);
  else if (ph === 'spin') { prompt(`Curve ${lr} · ${ok} to set`); meter(mx, my, mw, 12, P.spin, 'Curve  ◀ left · right ▶', P.color, true); }
  else if (ph === 'power') { prompt(G.meterT < 0 ? `Hold ${ok} to swing, let go to bowl` : 'Let go to bowl!'); meter(mx, my, mw, 12, G.meterT < 0 ? 0 : G.power, 'Power', P.color, false); }
  if (AIMING.has(ph) && ph !== 'spin') meter(mx, my - 54, mw, 8, P.spin, 'Curve', 'rgba(255,255,255,0.6)', true);
}

// boot() runs at the end of online.js, the last script
function boot() {
  initView(document.getElementById('game'));
  Input.init(); Touch.init(); UI.init(); Online.init();
  Game.lane.rack(FULL);
  window.__bowl = { Game, UI, Online, Net, Lane, L, scoreCard, frameState, isSplit, cpuThrow, cpuPlan, SETTINGS, Input, SPOTS, mine, Loop };
  // a hidden page pauses a running game and its audio and runs nothing else
  Loop.start({ frame, busy, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
