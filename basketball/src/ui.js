// ui.js: the match flow for shared/sport.js: starting, banners, sounds, sparks and the hints for the moment
const Game = {
  build() { buildScene(); },
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1, fresh: true, first: true,
  start(s, watch) { const md = GAME.modes[s.mode]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names; this.m = new Match({ humans: watch ? [] : md.humans, level: s.level, time: TIMES[s.len], seed: (Math.random() * 1e9) | 0, assist: !!SETTINGS.assist }); this.st.acc = 0; this.banner = null; this.fresh = this.first = true; Cam.sh = Cam.x = 0; netT = [9, 9]; rimT = [9, 9]; },
  startDemo() { this.m = null; this.banner = null; this.fresh = this.first = true; const D = this.demo = new Match({ level: 2, time: 600, seed: (Math.random() * 1e9) | 0 }); for (let i = 0; i < 120 * 60 && !(D.phase === 'live' && D.t > 6 && (D.pl.some(P => P.dunk > 0.25) || D.ball.fly && D.ball.fly.kind === 'shot' && D.ball.fly.t > 0.15 && D.t > 25)); i++) D.tick(); D.ev.length = 0; },
  setting(k) { if (k === 'assist' && this.m) this.m.assist = !!SETTINGS.assist; },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    const c = M.ctl[0]; this.help = ''; if (!c) return; const P = c.cur, B = M.ball, has = B.own === P, us = B.own && B.own.team === c.team, near = B.own && far(P, B.own) < 3.2; Touch.name(has ? (M.canDunk(P) ? 'Dunk' : 'Shoot') : us ? 'Call' : near || !B.own ? 'Jump' : 'Switch', has ? 'Pass' : us ? '' : 'Steal');
    if (M.phase !== 'live' || M.ctl.length > 1 || M.time - M.clock > 40) return; if (has) this.help = isTouch ? 'Hold Shoot, let go in the green. Run at the hoop to dunk' : `Hold ${hint('act')} and let go in the green · ${hint('alt')} passes where you point`; else if (us) this.help = isTouch ? 'Get free and tap Call' : `Get free · ${hint('act')} calls for the ball`; else if (B.own) this.help = isTouch ? 'Stay between them and the hoop. Jump when they shoot' : `Stay between them and the hoop · ${hint('act')} jumps or switches · ${hint('alt')} steals`;
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  whose(t) { const n = this.names[t]; return n === 'You' ? 'Your ball' : n === 'CPU' ? 'The CPU’s ball' : n + ' ball'; },
  event(e) {
    const M = this.m, B = M.ball, P = e.p, k = e.k, T = e.t != null ? TEAMS[e.t] : null;
    if (k === 'bounce') Sfx.bounce(e.v); else if (k === 'pass') Sfx.pass(); else if (k === 'catch' || k === 'in') Sfx.catch(); else if (k === 'board') { Sfx.catch(); if (e.high) Fx.ring(P.x, P.y, 2.6, 0.8, '#ffffff', 0.25); } else if (k === 'tip') Sfx.crowd(0.4); else if (k === 'jump' || k === 'rise' || k === 'leap') { Sfx.squeak(); Fx.burst(P.x, P.y, 0.05, 3, 1.5, ['#f0d0a0'], 1.6, 0.3); }
    else if (k === 'shot') { Sfx.shot(); if (P.human && e.q > 0.92) Fx.ring(P.x, P.y, 2.6, 0.9, '#7cf25a', 0.35); } else if (k === 'rim') { Sfx.rim(); const q = B.x > 0 ? 0 : 1; rimT[q] = 0.15; } else if (k === 'reach') Sfx.pass();
    else if (k === 'steal') { Sfx.catch(); Sfx.crowd(0.4); this.say('STOLEN!', this.whose(P.team), TEAMS[P.team].col, 0.9); } else if (k === 'block') { Sfx.block(); Sfx.crowd(0.6); Cam.sh = 0.14; Fx.ring(B.x, B.y, B.z, 1.3, '#ff8a5a', 0.3); Fx.burst(B.x, B.y, B.z, 8, 4, ['#ffffff', '#ffd23f'], 2, 0.4); this.say('BLOCKED!', '', TEAMS[P.team].col, 0.9); }
    else if (k === 'basket') { const q = B.x > 0 ? 0 : 1; netT[q] = 0; Sfx.net(); Sfx.crowd(e.dunk ? 1.2 : 0.7); if (e.dunk) { rimT[q] = 0; Sfx.slam(); Cam.sh = 0.26; } Fx.burst(B.x, B.y, RIM - 0.4, e.dunk ? 22 : 12, e.dunk ? 6 : 4, [T.col, T.trim, '#ffffff'], 2.8, 0.8); this.say(e.dunk ? 'DUNK!' : e.pts === 3 ? 'THREE!' : 'GOOD!', `${M.score[0]}–${M.score[1]}`, T.col, 1.1); }
    else if (k === 'out') { Sfx.groan(); this.say('OUT', this.whose(e.t), T.col, 0.9); } else if (k === 'late') { Sfx.horn(); this.say('SHOT CLOCK', this.whose(e.t), T.col, 1.1); } else if (k === 'clock') Sfx.tick(); else if (k === 'ot') { Sfx.horn(); this.say('OVERTIME', 'One more minute', '#ffd23f', 1.6); } else if (k === 'over') { Sfx.horn(); if (M.winner === 0 && this.mode >= 0 || this.mode === 2) Sfx.fanfare(); }
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this);  },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats, o = this.mode === 0 || this.mode === 1 ? 0 : -1, pc = t => Math.round(S.made[t] / Math.max(1, S.shots[t]) * 100) + '%'; return { won: o < 0 ? null : w === o, head: n === 'You' ? 'You win!' : o === 0 && w ? 'The CPU wins' : n + ' win!', rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Shots in ${pc(0)}–${pc(1)}, threes ${S.threes.join('–')}, dunks ${S.dunks.join('–')}, blocks ${S.blocks.join('–')}, steals ${S.steals.join('–')}. CPU: ${LEVELS[M.level].name}.` }; },
};
boot({ Match, LEVELS, STEP, Cam, FIG });
