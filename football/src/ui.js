// ui.js: the match flow for shared/sport.js: starting, banners, sounds, sparks, taps on the cards and the hints for the moment
const Game = {
  m: null, demo: null, st: new Stepper(STEP, 14), names: ['', ''], banner: null, help: '', mode: -1, fresh: true, first: true,
  start(s, watch) {
    const md = GAME.modes[s.mode]; this.demo = null; this.mode = watch ? -1 : s.mode; this.names = watch ? TEAMS.map(t => t.name) : md.names; this.m = new Match({ humans: watch ? [] : md.humans, level: s.level, drives: LENGTHS[s.len], seed: (Math.random() * 1e9) | 0, assist: !!SETTINGS.assist }); this.st.acc = 0; this.banner = null; this.fresh = this.first = true; Cam.sh = 0;
    // players start on their marks
    const M = this.m; M.flip = 1; for (const P of M.pl) { const [x, y] = M.spot(P); P.place(x, y); } M.ball.x = M.ball.ox = M.los;
  },
  startDemo() { this.m = null; this.banner = null; this.fresh = this.first = true; const D = this.demo = new Match({ level: 1, seed: (Math.random() * 1e9) | 0 }); for (let i = 0; i < 120 * 60 && !(D.phase === 'live' && D.ball.own && D.crossed && D.t > 8 && Math.abs(D.ball.x) < 14); i++) D.tick(); D.ev.length = 0; },
  setting(k) { if (k === 'assist' && this.m) this.m.assist = !!SETTINGS.assist; },
  // a tap or click on a card calls it
  tap(x, y) { const M = this.m; if (M.phase !== 'call') return false; for (const q of CARDS) if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) { q.c.sel = q.i; q.c.in.ap = true; return true; } return false; },
  update(dt) {
    const M = this.m; runMatch(M, this.st, dt); for (const e of M.ev) this.event(e); M.ev.length = 0; Fx.step(dt); if (this.banner && (this.banner.age += dt) > this.banner.dur) this.banner = null;
    const c = M.ctl[0]; this.help = ''; if (!c) return; const P = c.cur, b = M.ball, off = c.team === M.off, one = M.ctl.length === 1, A = n => hint('act', one ? 0 : n), early = M.idx < 2 && one;
    const passer = b.own === P && off && P.i === 0 && !M.crossed; let na = 'Switch', nb = 'Dive'; if (M.phase === 'call') { na = nb = ''; } else if (M.phase === 'set') { na = off ? 'Snap' : ''; nb = ''; } else if (M.phase === 'kick') { na = 'Kick'; nb = ''; } else if (passer) { na = 'Throw'; nb = 'Next'; } else if (b.own === P) { na = 'Burst'; nb = 'Juke'; } else if (b.air) nb = 'Jump'; Touch.name(na, nb);
    const me = M.person(M.off); if (M.phase === 'set' && me) this.help = `${isTouch ? 'Tap Snap' : A(me.n) + ' snaps the ball'}`; else if (M.phase === 'kick' && me && M.kick.at < 0) this.help = `${isTouch ? 'Tap Kick' : A(me.n)} in the green`;
    else if (M.phase === 'live' && early) { if (passer && !M.cur.run) this.help = isTouch ? 'Green ring: tap Throw. Hold for a lob' : `Green ring: ${hint('act')} throws (hold for a lob) · ${hint('alt')} next receiver`; else if (b.own === P && !M.cur.run | M.crossed && b.own === P) this.help = isTouch ? 'Juke just before a tackle' : `${hint('alt')} sidesteps a tackle · ${hint('act')} bursts`; else if (!off && b.own) this.help = isTouch ? 'Dive tackles · Switch changes player' : `${hint('alt')} dives · ${hint('act')} switches player`; else if (b.air) this.help = isTouch ? 'Jump as the ball arrives' : `${hint('alt')} jumps for the ball`; }
  },
  say(text, sub, col, dur) { this.banner = { text, sub, col, dur, age: 0 }; },
  who(t) { return this.names[t] === 'You' ? 'your' : 'the ' + (this.names[t] === 'CPU' ? 'CPU' : this.names[t]) + '’s'; },
  event(e) {
    const M = this.m, b = M.ball, P = e.p, blades = ['#6fae4a', '#a7d86a', '#8a6a3a'];
    if (e.k === 'card') Sfx.blip(0.9); else if (e.k === 'pick' || e.k === 'target') Sfx.blip(1.2); else if (e.k === 'snap') Sfx.snap(); else if (e.k === 'pass') Sfx.throw(e.lob); else if (e.k === 'hand') Sfx.blip(0.6); else if (e.k === 'juke' || e.k === 'burst') { Sfx.juke(); Fx.burst(P.x, P.y, 0.05, 6, 3, blades, 2, 0.35); } else if (e.k === 'dive' || e.k === 'leap') Sfx.juke();
    else if (e.k === 'catch') { Sfx.catch(); Fx.ring(P.x, P.y, 1.3, 1, '#ffd23f', 0.3); Sfx.crowd(0.4); } else if (e.k === 'miss') { Sfx.crowd(0.5); Fx.burst(P.x, P.y, 0.2, 10, 4, blades, 2.4, 0.5); this.say('JUKED!', '', '#7cf25a', 0.8); } else if (e.k === 'broken') { Sfx.hit(0.6); Fx.burst(P.x, P.y, 0.3, 8, 4, blades, 2.2, 0.4); }
    else if (e.k === 'tackle') { Sfx.hit(1); Cam.sh = 0.16; Fx.ring(P.x, P.y, 0.8, 1.6, '#ffffff', 0.3); Fx.burst(P.x, P.y, 0.4, 16, 5, blades, 2.6, 0.55); if (e.sack) this.sack = true; }
    else if (e.k === 'steal') { Sfx.catch(); Sfx.crowd(0.8); Fx.ring(P.x, P.y, 1.3, 1.6, '#ff8a5a', 0.4); this.say('INTERCEPTED!', '', TEAMS[P.team].col, 1.1); }
    else if (e.k === 'kick') Sfx.kick(); else if (e.k === 'fg') { Sfx.crowd(1); Sfx.fanfare(); this.say('IT’S GOOD!', 'Three points', TEAMS[e.t].col, 1.8); } else if (e.k === 'nofg') { Sfx.groan(); this.say('NO GOOD', 'Wide of the posts', '#ff8a5a', 1.8); }
    else if (e.k === 'td') { Sfx.fanfare(); Sfx.crowd(1); Cam.sh = 0.25; for (const x of [-1, 0, 1]) Fx.burst(P.x + x, P.y, 1, 14, 6, [TEAMS[e.t].col, TEAMS[e.t].trim, '#ffffff'], 3, 1); this.say('TOUCHDOWN!', `Seven points, ${M.score[0]}–${M.score[1]}`, TEAMS[e.t].col, 2.7); }
    else if (e.k === 'safety') { Sfx.whistle(1); this.say('SAFETY', 'Two points', TEAMS[e.t].col, 2.1); } else if (e.k === 'turn') { Sfx.whistle(1); if (M.result.why !== 'td') this.say('INTERCEPTED!', `It is ${this.who(e.t)} ball`, TEAMS[e.t].col, 1.9); } else if (e.k === 'downs') { Sfx.whistle(1); this.say('TURNOVER', `Four downs gone: ${this.who(e.t)} ball`, TEAMS[e.t].col, 1.9); }
    else if (e.k === 'end') { Sfx.whistle(0); const R = e, y = Math.round(R.gain); if (R.why === 'incomplete') { Sfx.groan(); this.say({ tipped: 'TIPPED', broken: 'BROKEN UP', dropped: 'DROPPED' }[R.how] || 'INCOMPLETE', '', '#ff8a5a', 1.4); } else if (this.sack && y < 0) this.say('SACKED!', `${-y} yards lost`, '#ff5a5a', 1.5); else if (R.next === 'first') { Sfx.crowd(0.5); this.say('FIRST DOWN', `${y} yards`, '#ffd23f', 1.5); } else this.say(y > 0 ? `+${y} YARD${y === 1 ? '' : 'S'}` : y ? `${y} YARD${y === -1 ? '' : 'S'}` : 'NO GAIN', '', y >= 6 ? '#7cf25a' : '#ffffff', 1.2); this.sack = false; }
    else if (e.k === 'drive' && M.ot && M.idx === M.drives * 2) this.say('OVERTIME', 'A drive each from fifteen yards', '#ffd23f', 1.8); else if (e.k === 'over' && (M.winner === 0 && this.mode >= 0 || this.mode === 2)) Sfx.fanfare();
  },
  draw(dt) { drawScene(this, dt); if (this.m && !UI.screen) hud(this); else Art.vignette(ctx, W, H, 0.3); },
  result(M) { const w = M.winner, n = this.names[w], S = M.stats, o = this.mode === 0 || this.mode === 1 ? 0 : -1, r = a => a.map(Math.round).join('–'); return { won: o < 0 ? null : w === o, head: n === 'You' ? 'You win!' : o === 0 && w ? 'The CPU wins' : n + ' win!', rows: [0, 1].map(t => ({ name: this.names[t], col: TEAMS[t].col, score: M.score[t] })), foot: `Yards ${r(S.yards)}, touchdowns ${r(S.tds)}, interceptions ${r(S.picks)}${M.ot ? '. Won in overtime' : ''}. CPU: ${LEVELS[M.level].name}.` }; },
};
boot({ Match, LEVELS, STEP, PLAYS, DEFS, Cam, Pic, FIG, CARDS });
