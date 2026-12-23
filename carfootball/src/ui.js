// ui.js: the match flow for shared/sport.js: starting, banners, sounds, sparks and the hints for the moment
const Game = {
  fresh: true, build() { buildScene(); },
  setting(k) { if (k === 'chase') this.fresh = true; },
  // behind the car the stick is turned with the camera: up is the way it looks
  turn(M, I) { if (!chasing(M) || !Chase.on) return; const c = Math.cos(Chase.a), s = Math.sin(Chase.a), x = I.x, y = I.y; I.x = -y * c + x * s; I.y = y * s + x * c; },
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1,
  start(s, watch) { const md = GAME.modes[s.mode]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names; this.banner = null; this.help = ''; this.fresh = true; Cam.sh = 0; this.m = new Match({ humans: watch ? [] : md.humans, level: s.level, size: s.mode === 1 && SIZES[s.size] === 1 ? 2 : SIZES[s.size], secs: LENGTHS[s.len], seed: (Math.random() * 1e9) | 0 }); this.st.acc = 0; },
  startDemo() { this.m = null; this.banner = null; this.fresh = true; const D = this.demo = new Match({ level: 2, secs: 600, seed: (Math.random() * 1e9) | 0 }); for (let i = 0; i < 120 * 60 && !(D.phase === 'play' && D.t > 6 && D.ball.x > 9 && D.ball.x < 18 && Math.abs(D.ball.y) < 8 && D.cars.filter(c => Math.hypot(c.x - D.ball.x, c.y - D.ball.y) < 10).length > 2); i++) D.tick(); D.ev.length = 0; },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null; const c = M.ctl[0], P = c ? c.cur : M.cars[0]; if (M.phase === 'play') Sfx.motor(P.v, P.on);
    this.help = ''; if (!c || M.ctl.length > 1 || M.phase !== 'play' || M.score[0] + M.score[1] > 1) return; if (M.t < 9) this.help = isTouch ? 'Drive with the left thumb. Get behind the ball and hit it' : 'Point where you want to go. Get behind the ball and hit it'; else if (M.t < 15) this.help = `Hold ${hint('act')} for a burst of speed. The golden cells refill it`; else if (M.ball.z > 3.6 && M.t < 60) this.help = `Drive to the ring and press ${hint('alt')} to jump`; else if (M.t < 21) this.help = `${hint('alt')} jumps. Jump into the ball to lift it`;
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  who(c) { const h = this.m.ctl.find(k => k.cur === c); return h ? this.m.ctl.length > 1 ? 'P' + h.n : 'You' : this.mode >= 0 && this.m.ctl.some(k => k.team === c.team) ? 'Your team-mate' : TEAMS[c.team].name; },
  ours() { return this.mode === 0 || this.mode === 1 ? 0 : -1; },
  event(e) {
    const M = this.m, k = e.k, b = M.ball, mine = e.c && e.c.human;
    if (k === 'count') { Sfx.count(); this.say(String(e.n), '', '#ffffff', 0.55); } else if (k === 'go') { Sfx.count(1); this.say('GO!', '', '#7cf25a', 0.5); } else if (k === 'tick') Sfx.tick(); else if (k === 'ot') this.say('OVERTIME', 'The next goal wins', '#ffd23f', 1);
    else if (k === 'hit') { Sfx.hit(e.v); if (e.v > 7) { Fx.burst(e.x, e.y, e.z, Math.min(14, e.v * 0.6 | 0), 4, ['#ffffff', '#fff3c0', '#c9a070'], 2.6, 0.4); Fx.ring(e.x, e.y, e.z, 1 + e.v * 0.06, '#ffffff', 0.28); if (mine) Cam.sh = Math.max(Cam.sh, Math.min(0.18, e.v * 0.008)); } } else if (k === 'pop') { Sfx.hit(14); Fx.ring(b.x, b.y, b.z, 2.6, '#ffd23f', 0.35); }
    else if (k === 'bounce') { Sfx.bounce(e.v); if (e.v > 6) Fx.burst(b.x, b.y, 0.1, 6, 2.4, ['#7fae5a', '#c9a070'], 2.4, 0.4); } else if (k === 'board') { Sfx.wall(e.v * 1.6); if (e.v > 9) Fx.burst(e.x, e.y, e.z, 8, 3, ['#e0806a', '#ffe2b0'], 2.4, 0.4); } else if (k === 'post') { Sfx.post(); Sfx.crowd(0.5); Fx.ring(e.x, e.y, e.z, 1.6, '#ffffff', 0.3); } else if (k === 'wall') { if (mine) Sfx.wall(e.v); }
    else if (k === 'boost') { if (mine) Sfx.boost(); } else if (k === 'jump') { if (mine) Sfx.jump(); Fx.burst(e.c.x, e.c.y, 0.1, 6, 2.2, ['#c9a070', '#e8d0a0'], 2.6, 0.4); } else if (k === 'land') Fx.burst(e.c.x, e.c.y, 0.1, 6, 2.6, ['#c9a070', '#7fae5a'], 2.6, 0.4); else if (k === 'pad') { if (mine) Sfx.pad(e.p.big); Fx.burst(e.p.x, e.p.y, 1, e.p.big ? 12 : 6, 3, ['#ffd23f', '#fff3c0'], 2.6, 0.5); }
    else if (k === 'ram') { Sfx.ram(); Fx.ring(e.x, e.y, 1, 2.2, '#ffd23f', 0.32); Fx.burst(e.x, e.y, 1, 14, 5, ['#ffd23f', '#ffffff', '#ff8a2a'], 2.6, 0.5); Cam.sh = Math.max(Cam.sh, 0.16); } else if (k === 'bump') Sfx.wall(e.v * 1.4); else if (k === 'save') { Sfx.crowd(0.45); if (mine && M.ctl.length === 1) this.say('SAVED!', '', '#7cf25a', 0.7); }
    else if (k === 'goal') { const T = TEAMS[e.t]; Sfx.goal(); Sfx.crowd(1.2); Cam.sh = 0.38; for (const r of [3, 5.5, 8]) Fx.ring(e.x, e.y, e.z, r, T.col, 0.3 + r * 0.05); Fx.burst(e.x, e.y, e.z, 46, 11, [T.col, T.second, '#ffd23f', '#ffffff'], 4, 1.2); this.say('GOAL!', `${e.own ? 'Own goal' : this.who(e.by)} · ${M.score[0]}–${M.score[1]}`, T.col, GOAL_T * 0.9); }
    else if (k === 'horn') { Sfx.horn(); this.say('FULL TIME', M.score[0] === M.score[1] ? 'All square' : '', '#ffd23f', 1.6); } else if (k === 'over') { if (M.winner === this.ours() || this.mode === 2) Sfx.fanfare(); }
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this); },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats, o = this.ours(); return { won: o < 0 ? null : w === o, head: n === 'You' ? 'You win!' : o === 0 && w ? 'The CPU wins' : n + (n.includes('&') ? ' win!' : ' wins!'), rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Shots ${S.shots.join('–')}, saves ${S.saves.join('–')}${M.ot ? '. Won in overtime' : ''}. CPU: ${LEVELS[M.level].name}.` }; },
};
boot({ Match, LEVELS, STEP, HX, HY, GW, Cam, LK, Chase });
