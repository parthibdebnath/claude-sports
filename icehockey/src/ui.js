// ui.js: the match flow for shared/sport.js: starting, banners, sounds, sparks and the hints for the moment
const Game = {
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1, fresh: true, first: true, faces: 0,
  start(s, watch) {
    const md = GAME.modes[s.mode], [n, secs] = LENGTHS[s.len]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names;
    this.m = new Match({ humans: watch ? [] : md.humans, level: s.level, periods: n, secs, seed: (Math.random() * 1e9) | 0, assist: !!SETTINGS.assist }); this.st.acc = 0; this.faces = 0; this.banner = null; this.fresh = this.first = true; Cam.sh = 0; Cam.x = 0;
  },
  startDemo() { this.m = null; this.banner = null; this.fresh = this.first = true; const D = this.demo = new Match({ level: 1, secs: 600, seed: (Math.random() * 1e9) | 0 }); for (let i = 0; i < 120 * 40 && !(D.phase === 'play' && D.t > 7 && D.puck.own && !D.puck.own.gk && Math.abs(D.puck.x) > 6); i++) D.tick(); D.ev.length = 0; },
  setting(k) { if (k === 'assist' && this.m) this.m.assist = !!SETTINGS.assist; },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    const c = M.ctl[0]; if (!c) { this.help = ''; return; } const has = M.puck.own === c.cur; Touch.name(has || M.phase === 'face' ? 'Pass' : 'Switch', has || M.puck.to === c.cur ? 'Shoot' : 'Check');
    if (M.phase === 'face') this.help = M.pt >= M.drop ? 'Now!' : `Press ${hint('act', M.ctl.length > 1 ? 1 : 0)} when the puck drops`;
    else if (M.t < 45 && M.ctl.length === 1 && M.phase === 'play') this.help = has ? (isTouch ? 'Point and tap Pass · Hold Shoot to wind up' : `${hint('act')} passes · Hold ${hint('alt')} to wind up a shot`) : M.puck.own && M.puck.own.team !== c.team ? isTouch ? 'Check knocks them off the puck · Switch changes skater' : `${hint('alt')} checks · ${hint('act')} switches skater` : ''; else this.help = '';
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  ours() { return this.mode === 0 || this.mode === 1 ? 0 : -1; },
  event(e) {
    const M = this.m, p = M.puck;
    if (e.k === 'pass') Sfx.stick(0.7); else if (e.k === 'gain') Sfx.stick(0.35); else if (e.k === 'drop') Sfx.stick(1); else if (e.k === 'poke') { Sfx.stick(0.8); Fx.burst(p.x, p.y, 0.1, 5, 3, ['#ffffff', '#cfe4ff'], 2, 0.3); }
    else if (e.k === 'shot') { Sfx.slap(e.k === 'shot' ? 0.5 + (e.one ? 0.5 : 0.3) : 0.5); Fx.burst(p.x, p.y, 0.05, 8, 4, ['#ffffff', '#dcebff'], 2, 0.35); if (e.one) { Fx.ring(p.x, p.y, 0.1, 1.1, '#ffd23f', 0.3); Cam.sh = 0.1; } }
    else if (e.k === 'board') { Sfx.board(e.k2); if (e.k2 > 0.5) Cam.sh = Math.max(Cam.sh, 0.06); } else if (e.k === 'thud') Sfx.board(Math.min(1, e.k2)); else if (e.k === 'post') { Sfx.post(); Fx.ring(e.x, e.y, 0.6, 0.8, '#ffffff', 0.3); Sfx.crowd(0.5); }
    else if (e.k === 'save') { Sfx.save(); if (e.shot) { Fx.ring(e.p.x, e.p.y, 0.5, 1, '#ffffff', 0.28); if (e.v > 20) Sfx.crowd(0.5); } } else if (e.k === 'block') Sfx.save(); else if (e.k === 'lunge') Sfx.spray();
    else if (e.k === 'check') { Sfx.check(e.had ? 1 : 0.7); Fx.ring(e.x, e.y, 0.7, 1.4, '#ffd23f', 0.32); Fx.burst(e.x, e.y, 0.5, 14, 5, ['#ffffff', '#dcebff'], 2.4, 0.5); Cam.sh = 0.16; }
    else if (e.k === 'early') this.say('TOO EARLY', '', '#ff8a5a', 0.8);
    else if (e.k === 'goal') { const S = M.scorer, own = this.names[e.t]; Sfx.horn(); Sfx.crowd(1); Cam.sh = 0.3; Fx.burst(p.x, p.y, 0.6, 26, 6, [TEAMS[e.t].col, TEAMS[e.t].trim, '#ffffff'], 3, 0.8); this.say(e.one ? 'ONE-TIMER!' : 'GOAL!', `${own === 'You' ? 'You score' : own + ' score'}: number ${NUMS[S.team * 4 + S.i]}, ${M.score[0]}–${M.score[1]}`, TEAMS[e.t].col, GOAL_T * 0.95); }
    else if (e.k === 'horn') { Sfx.horn(); if (!M.final) this.say(M.period >= M.periods ? 'ALL SQUARE' : 'END OF ' + PERIOD[M.period - 1], M.period >= M.periods ? 'Sudden death next' : '', '#ffd23f', HORN_T); }
    else if (e.k === 'period') { Sfx.whistle(); if (M.ot) this.say('OVERTIME', 'The next goal wins', '#ffd23f', 1.4); } else if (e.k === 'over') { if (M.winner === this.ours() || this.mode === 2) Sfx.fanfare(); }
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this); else Art.vignette(ctx, W, H, 0.3); },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats, o = this.ours(); return { won: o < 0 ? null : w === o, head: n === 'You' ? 'You win!' : o === 0 && w ? 'The CPU wins' : n + ' win!', rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Shots ${S.shots.join('–')}, saves ${S.saves.join('–')}, checks ${S.checks.join('–')}${M.ot ? '. Won in overtime' : ''}. CPU: ${LEVELS[M.level].name}.` }; },
};
boot({ Match, LEVELS, STEP, GX, GW, HX, HY, Cam, Pic, FIG });
