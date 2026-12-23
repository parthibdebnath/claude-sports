// ui.js: the match flow for shared/sport.js: starting, aiming with the pointer, banners, sounds and the hints for the moment
const Game = {
  fresh: true, build() { buildScene(); },
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1, kick: 0, drag: -1, hold: false,
  start(s, watch) { const md = GAME.modes[s.mode]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names; this.m = new Match({ people: watch ? 0 : md.people, level: s.level, nine: s.nine, to: FRAMES[s.len], seed: (Math.random() * 1e9) | 0 }); this.st.acc = 0; this.fresh = true; this.banner = null; this.kick = 0; this.drag = -1; this.hold = false; Cam.sh = 0; resetBalls(); if (!watch) this.say(this.m.human() ? this.names[this.m.turn] === 'You' ? 'You break' : this.names[this.m.turn] + ' breaks' : 'The CPU breaks', '', TEAMS[this.m.turn].col, 1.4); },
  startDemo() { this.m = null; this.fresh = true; this.banner = null; resetBalls(); const D = this.demo = new Match({ people: 0, level: 2, seed: 77 + (Math.random() * 1e6 | 0) }); let n = 0; for (let i = 0; i < 120 * 90 && n < 4; i++) { D.tick(); for (const e of D.ev) if (e.k === 'keep' || e.k === 'turn' || e.k === 'foul') n++; D.ev.length = 0; } },
  // the mouse or a finger on the table points the cue. A mouse button held builds power, like the Shoot button
  ptr(type, X, Y, e) {
    const M = this.m, mouse = e.pointerType === 'mouse'; if (type === 'up') { if (e.pointerId === this.drag) this.drag = -1; if (mouse && this.hold) { this.hold = false; Input.tb.act = false; } return true; } if (!M.human()) return true; const [x, y] = unpx(X, Y);
    if (type === 'down') { this.drag = e.pointerId; Input.last = mouse ? 'mouse' : 'touch'; if (M.phase === 'place') { M.moveCue(x, y); if (mouse) Input.tb.tact = true; return true; } if (mouse && M.phase === 'aim' && e.button === 0) { this.point(x, y); this.hold = Input.tb.act = Input.tb.tact = true; return true; } if (mouse && e.button === 2) Input.tb.talt = true; }
    if (type === 'move' && (mouse || e.pointerId === this.drag)) { if (M.phase === 'place') M.moveCue(x, y); else if (M.phase === 'aim' && M.charge < 0) this.point(x, y); } return true;
  },
  point(x, y) { const M = this.m, dx = x - M.T.x[0], dy = y - M.T.y[0]; if (Math.hypot(dx, dy) > R * 1.5) M.a = Math.atan2(dy, dx); },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    this.help = ''; const me = M.human(); if (me && M.phase === 'aim') Touch.name(M.charge >= 0 ? 'Let go' : 'Shoot', M.charge >= 0 ? 'Cancel' : 'Spin'); else Touch.name(me && M.phase === 'place' ? 'Put down' : '', ''); if (!me) return; const t = Input.last === 'touch', m = Input.last === 'mouse', a = lab('act');
    if (M.phase === 'place') this.help = t ? 'Drag the cue ball, then tap Put down' : m ? 'Click where the cue ball goes' : `Move the cue ball, ${a} puts it down`; else if (M.phase === 'aim' && M.stats.shots[M.turn] < 3 && M.charge < 0) this.help = t ? 'Drag to aim, hold Shoot and let go' : m ? 'Point to aim, hold the button and let go' : `Arrows aim · hold ${a} and let go · K changes the spin`;
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  who(t) { const n = this.names[t]; return n === 'You' ? 'Your turn' : n === 'CPU' ? 'The CPU’s turn' : n + '’s turn'; },
  event(e) {
    const M = this.m, k = e.k;
    if (k === 'hit') { Sfx.click(e.v); if (e.v > 1.6) Fx.ring(e.x, e.y, 0, 0.09, '#ffffff', 0.18); if (e.v > 3.6 && M.shotP > 0.8) Cam.sh = Math.max(Cam.sh, 0.1); } else if (k === 'rail') Sfx.rail(e.v); else if (k === 'cue') { Sfx.cue(e.v); this.kick = 0.16; Fx.burst(e.x, e.y, 0, 5, 0.25, ['#a8d0ff', '#ffffff'], 1.6, 0.4); }
    else if (k === 'pot') { Sfx.pot(); DROP.push({ i: e.i, p: e.p, x: e.x, y: e.y, t: 0 }); if (e.i) { Fx.ring(POCK[e.p][0], POCK[e.p][1], 0, 0.14, ballCol(e.i), 0.4); Fx.burst(POCK[e.p][0], POCK[e.p][1], 0, 9, 0.5, [ballCol(e.i), '#fff4d8'], 2.2, 0.5); } }
    else if (k === 'spin') Sfx.blip(1.2); else if (k === 'set') Sfx.click(1); else if (k === 'group') this.say(e.g === 1 ? 'SOLIDS' : 'STRIPES', this.names[e.t] === 'You' ? 'Your group' : this.names[e.t], TEAMS[e.t].col, 1.5); else if (k === 'keep') { if (e.n > 1) this.say(e.n === 2 ? 'TWO AT ONCE!' : e.n + ' AT ONCE!', '', '#ffd23f', 1.2); Sfx.clap(0.6); } else if (k === 'foul') { Sfx.foul(); this.say('FOUL', e.why, '#ff6a5a', 1.6); } else if (k === 'turn') { if (this.mode === 1 || M.human()) this.say(this.who(e.t), '', TEAMS[e.t].col, 0.9); }
    else if (k === 'frame') { Sfx.fanfare(); Sfx.clap(1.4); const n = this.names[e.t]; this.say(n === 'You' ? 'YOUR FRAME!' : n === 'CPU' ? 'CPU’S FRAME' : n + '’S FRAME!', e.why, TEAMS[e.t].col, 2.3); for (let i = 0; i < 4; i++) Fx.burst((i - 1.5) * 0.5, 0, 0, 8, 0.7, [TEAMS[e.t].col, '#ffd23f', '#ffffff'], 3, 1); } else if (k === 'rack') resetBalls();
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this); },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats; return { won: this.mode === 0 ? w === 0 : null, head: n === 'You' ? 'You win!' : n === 'CPU' ? 'The CPU wins' : n + ' wins!', rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Balls potted ${S.pots.join('–')} from ${S.shots.join('–')} shots, best run ${S.best.join('–')}, fouls ${S.fouls.join('–')}. ${this.mode === 1 ? '' : 'CPU: ' + LEVELS[M.level].name + '.'}` }; },
};
addEventListener('contextmenu', e => { if (e.target.id === 'game') e.preventDefault(); });
boot({ Match, LEVELS, STEP, Cam, px, unpx, View2 });
