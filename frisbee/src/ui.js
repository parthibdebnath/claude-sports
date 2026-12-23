// ui.js: the match flow for shared/sport.js: starting, banners, sounds, sparks and the hints for the moment
const Game = {
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1, fresh: true, first: true, build() { buildScene(); },
  start(s, watch) { const md = GAME.modes[s.mode]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names; this.m = new Match({ humans: watch ? [] : md.humans, level: s.level, to: LENGTHS[s.len], seed: (Math.random() * 1e9) | 0, assist: !!SETTINGS.assist }); this.st.acc = 0; this.banner = null; this.fresh = this.first = true; Cam.sh = 0; },
  startDemo() { this.m = null; this.banner = null; this.fresh = this.first = true; const D = this.demo = new Match({ level: 1, seed: (Math.random() * 1e9) | 0 }); for (let i = 0; i < 120 * 60 && !(D.phase === 'live' && D.disc.air && !D.pulling && D.disc.air.t > 0.4 && D.t > 8 && Math.abs(D.disc.x) < 14); i++) D.tick(); D.ev.length = 0; },
  setting(k) { if (k === 'assist' && this.m) this.m.assist = !!SETTINGS.assist; },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    const c = M.ctl[0]; this.help = ''; if (!c) return; const P = c.cur, D = M.disc, off = c.team === M.off, has = D.own === P && M.phase === 'live', mine = D.air && D.air.to === P; Touch.name(has ? 'Throw' : mine ? 'Dive' : off ? '' : 'Switch', has ? 'Bend' : 'Dive');
    if (M.phase !== 'live' || M.ctl.length > 1 || M.score[0] + M.score[1] > 1) return; if (has) this.help = isTouch ? 'Point, tap Throw. Hold it to float. Bend goes round' : `Point · ${hint('act')} throws, hold to float · ${hint('alt')} bends it round`; else if (mine) this.help = isTouch ? 'Dive if it is out of reach' : `${hint('alt')} dives for it`; else if (!off && !M.pulling) this.help = isTouch ? 'Your player guards by itself. Dive at a throw' : `Hands off: they guard by themselves · ${hint('alt')} dives · ${hint('act')} switches`;
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  whose(t) { const n = this.names[t]; return n === 'You' ? 'Your disc' : n === 'CPU' ? 'The CPU’s disc' : n + (n === 'P1 & P2' ? ': your disc' : '’s disc'); },
  event(e) {
    const M = this.m, D = M.disc, P = e.p, grass = ['#7cc05a', '#b8e07a', '#8a6a3a'];
    if (e.k === 'throw') Sfx.throw(e.kind); else if (e.k === 'pull') { Sfx.throw(1); Sfx.crowd(0.3); } else if (e.k === 'catch') { Sfx.catch(); Fx.ring(P.x, P.y, 1.2, e.dive ? 1.4 : 0.8, e.dive ? '#ffd23f' : '#ffffff', 0.28); if (e.dive && M.phase !== 'goal') { Sfx.crowd(0.6); this.say('WHAT A CATCH!', '', '#ffd23f', 1); } } else if (e.k === 'pick') Sfx.catch(0.5); else if (e.k === 'dive') { Sfx.dive(); Fx.burst(P.x, P.y, 0.1, 8, 3.5, grass, 2.2, 0.5); }
    else if (e.k === 'block') { Sfx.knock(); Fx.ring(D.x, D.y, D.z, 1, '#ff8a5a', 0.3); Cam.sh = 0.1; this.word = 'KNOCKED DOWN'; } else if (e.k === 'steal') { Sfx.crowd(0.5); this.say('INTERCEPTED!', this.whose(P.team), TEAMS[P.team].col, 1.1); } else if (e.k === 'out') { Sfx.groan(); this.word = 'OUT'; } else if (e.k === 'drop') { Sfx.groan(); this.word = 'DROPPED'; } else if (e.k === 'stall') { Sfx.groan(); this.word = 'TOO SLOW'; } else if (e.k === 'turn') this.say(this.word || 'TURNOVER', this.whose(e.t), TEAMS[e.t].col, 1.2);
    else if (e.k === 'count') { if (D.own && D.own.human) Sfx.count(e.n); } else if (e.k === 'goal') { Sfx.fanfare(); Sfx.crowd(1); Cam.sh = 0.15; for (const x of [-1, 0, 1]) Fx.burst(P.x + x, P.y, 1.2, 14, 6, [TEAMS[e.t].col, TEAMS[e.t].trim, '#ffffff'], 3, 1); this.say(e.dive ? 'DIVING POINT!' : 'POINT!', `${M.score[0]}–${M.score[1]}`, TEAMS[e.t].col, 2.1); } else if (e.k === 'over' && (M.winner === 0 && this.mode >= 0 || this.mode === 2)) Sfx.fanfare();
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this); },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats, o = this.mode === 0 || this.mode === 1 ? 0 : -1, pc = t => Math.round(S.caught[t] / Math.max(1, S.throws[t]) * 100) + '%'; return { won: o < 0 ? null : w === o, head: n === 'You' ? 'You win!' : o === 0 && w ? 'The CPU wins' : n + ' win!', rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Throws caught ${pc(0)}–${pc(1)}, longest run of passes ${S.best.join('–')}, blocks ${S.blocks.join('–')}. CPU: ${LEVELS[M.level].name}.` }; },
};
boot({ Match, LEVELS, STEP, THROWS, Cam, FIG });
