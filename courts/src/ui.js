// ui.js: the running match, DOM menus, the main loop and boot

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const SPORT_IDS = ['tennis', 'badminton'];
const COLORS = ['#ff4f8b', '#3fb6ff'];
const CPU_NAMES = ['Juniper', 'Orbit', 'Maple', 'Comet'], CPU_COLORS = ['#3cbf7e', '#3fa2ff', '#ff9a2e', '#9a6cff'];   // the opponents and their shirts
const LEVEL_SUB = ['Gentle rallies, slow to the corners', 'Steady, punishes short balls', 'Quick, sharp angles, comes to the net', 'Everywhere at once. Misses almost nothing'];
const sportId = () => SPORT_IDS[SETTINGS.sport] || 'tennis';
// Tennis and Badminton share this code and nothing else: the address says which one the page is, and no menu changes it
{ const q = /[?&]sport=(\w+)/.exec(location.search), i = q ? SPORT_IDS.indexOf(q[1]) : 0; SETTINGS.sport = Math.max(0, i); const c = window.LOOK && LOOK.by[sportId()].c; if (c) { document.documentElement.style.setProperty('--c1', c[0]); document.documentElement.style.setProperty('--c2', c[1]); } }
const TAGS = { tennis: 'Centre court. Time your swing, find the lines and take the set.', badminton: 'The fastest racket sport there is. Never let the shuttle land.' };

// ---------- the live match (Game.m), plus a muted CPU match that plays behind the menus (Game.demo)
const Game = {
  m: null, demo: null, mode: 'cpu',
  start(mode) {
    this.mode = mode;
    const sp = sportId(), tennis = sp === 'tennis', lv = SETTINGS.cpu;
    let players;
    if (mode === 'cpu') players = [{ name: 'You', color: COLORS[0], cpu: -1, devs: [new Device('kb'), new Device('pad', -1), new Device('touch')] }, { name: CPU_NAMES[lv], color: CPU_COLORS[lv], cpu: lv }];
    else if (mode === 'two') players = [{ name: 'Player 1', color: COLORS[0], cpu: -1, devs: [new Device('kbA'), new Device('pad', 0), new Device('touch')] }, { name: 'Player 2', color: COLORS[1], cpu: -1, devs: [new Device('kbB'), new Device('pad', 1)] }];
    else players = [{ name: CPU_NAMES[2], color: CPU_COLORS[2], cpu: 2 }, { name: CPU_NAMES[3], color: CPU_COLORS[3], cpu: 3 }];
    const m = new Match({ sport: sp, surf: tennis ? SETTINGS.surf : 0, len: tennis ? SETTINGS.tlen : SETTINGS.blen, assist: SETTINGS.assist, players });
    // devices start with what is held now, so the key that closed the menu does not swing
    for (const P of m.players) for (const d of P.devs) { d.poll(Input.down, Input.gp); d.p = d.s; }
    m.onOver = () => UI.gameOver();
    this.m = m; this.firstHit = false;
  },
  makeDemo() {
    const sp = sportId();
    this.demo = new Match({ sport: sp, surf: SETTINGS.surf, len: 3, players: [{ name: CPU_NAMES[2], color: CPU_COLORS[2], cpu: 2 }, { name: CPU_NAMES[3], color: CPU_COLORS[3], cpu: 3 }] });
    this.demo.onOver = () => this.makeDemo();
  },
  update(dt) {
    const m = this.m;
    for (const P of m.players) for (const d of P.devs) d.poll(Input.down, Input.gp);
    m.update(dt); this.effects(m, true);
  },
  // sounds for what happened this frame
  effects(m, loud) {
    for (const f of m.fx) {
      seeFx(m, f);
      if (!loud) continue;
      if (f.k === 'hit') { Sfx.hit(f.v, !m.S.bounce); if (m.players.some(P => P.cpu < 0) && m.lastShot && m.lastShot.P.cpu < 0) this.firstHit = true; }
      else if (f.k === 'bounce') Sfx.bounce(f.v);
      else if (f.k === 'land') Sfx.land();
      else if (f.k === 'net') Sfx.net();
      else if (f.k === 'call') Sfx.call();
      else if (f.k === 'point') { if (m.score.done) Sfx.win(); else Sfx.point(); if (f.big || f.shots > 8 || f.why === 'Ace') Sfx.cheer(f.big ? 1.2 : 0.7); if (/Out|Long|Wide|Fault/.test(f.why)) Sfx.call(); }
    }
    m.fx.length = 0;
  },
};

// ---------- menus (DOM). Every focusable item has data-i; rows with data-k change a setting with left and right
const UI = {
  el: null, screen: null, sel: 0, paused: false, mode: 'cpu', lock: 0,
  init() {
    this.el = document.getElementById('menu');
    this.el.addEventListener('click', e => this.click(e));
    this.el.addEventListener('pointerover', e => { const t = e.target.closest('[data-i]'); if (t) { const i = this.items().indexOf(t); if (i >= 0 && i !== this.sel) { this.sel = i; this.focus(); } } });
    document.getElementById('pause').addEventListener('click', () => this.pause());
    this.show('title');
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { this.items().forEach((b, i) => b.classList.toggle('on', i === this.sel)); },
  show(s) {
    this.screen = s; this.el.hidden = !s; this.lock = 0.15;
    if (s) { this.el.className = 'menu ' + s; this.el.innerHTML = this['render_' + s](); this.sel = Math.max(0, this.items().findIndex(e => !e.dataset.k || s === 'setup' || s === 'settings')); this.focus(); }
    Touch.show(!s && !!Game.m && Game.mode !== 'watch');
    document.getElementById('pause').hidden = !!s || !Game.m;
  },
  click(e) {
    Sfx.unlock();
    const arr = e.target.closest('[data-lr]'), row = e.target.closest('[data-k]'), b = e.target.closest('[data-act]');
    if (arr && row) { this.ch(row.dataset.k, +arr.dataset.lr); return; }
    if (row) { this.ch(row.dataset.k, 1); return; }
    if (b) this['act_' + b.dataset.act](b);
  },
  ch(k, d) {
    Sfx.blip(0.9);
    const n = { cpu: 4, tlen: TLEN.length, blen: BLEN.length, surf: SURFACES.length, sound: 2, assist: 2 }[k];
    SETTINGS[k] = (SETTINGS[k] + d + n) % n; saveSettings();
    if (k === 'sound') Sfx.setOn(SETTINGS.sound);
    if (k === 'surf') { Game.makeDemo(); Cam.still = false; }
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = sel; this.focus();
  },
  nav(dt) {
    if (this.lock > 0) { this.lock -= dt; return; }
    const it = this.items(); if (!it.length) return;
    if (Input.rep('down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (Input.rep('up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel];
    if (cur && cur.dataset.k && (Input.pr('left') || Input.pr('right'))) this.ch(cur.dataset.k, Input.pr('left') ? -1 : 1);
    if (Input.pr('ok') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    else if (Input.pr('back') && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  row(k, name, val) { return `<div class="srow" data-i data-k="${k}"><span>${name}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${val}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`; },
  btns(list) { return list.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join(''); },

  render_title() {
    document.title = SPORTS[sportId()].name;
    return `<div class="title-wrap"><h1 class="logo"><span>${SPORTS[sportId()].name}</span></h1>
      <p class="tag">${TAGS[sportId()]}</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  render_main() {
    const it = [['cpu', 'Play the CPU', 'One player against Juniper, Orbit, Maple or Comet'], ['two', 'Two players', 'Share the keyboard, or use two gamepads'], ['watch', 'Watch', 'Two CPUs play a match'], ['help', 'How to play', 'Controls, shots and scoring'], ['settings', 'Settings', 'Sound and swing assist']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const w = load('wins', {}), sp = sportId(), rec = w[sp] ? `Wins against the CPU in ${SPORTS[sp].name.toLowerCase()}: ${CPU_LV.map((l, i) => `${l.name} ${w[sp][i] || 0}`).join(', ')}` : 'No wins against the CPU yet on this device';
    document.title = SPORTS[sp].name;
    return `<div class="side"><h1 class="logo small"><span>${SPORTS[sp].name}</span></h1>
      <nav class="list">${this.btns(it)}</nav><p class="foot">${rec}</p></div>`;
  },
  back_main() { this.show('title'); },
  // the file name is spelled out so the link also works opened from disk (file:// has no folder index)
  act_resort() { location.href = window.RESORT; },
  act_cpu() { this.mode = 'cpu'; this.show('setup'); },
  act_two() { this.mode = 'two'; this.show('setup'); },
  act_watch() { this.mode = 'watch'; this.show('setup'); },
  act_help() { this.from = this.screen; this.show('help'); },
  act_settings() { this.from = this.screen; this.show('settings'); },
  render_setup() {
    const sp = sportId(), tennis = sp === 'tennis', rows = [];
    rows.push(tennis ? this.row('tlen', 'Match', TLEN[SETTINGS.tlen].name) : this.row('blen', 'Match', BLEN[SETTINGS.blen].name));
    if (tennis) rows.push(this.row('surf', 'Surface', SURFACES[SETTINGS.surf].name));
    if (this.mode === 'cpu') rows.push(this.row('cpu', 'Opponent', `${CPU_NAMES[SETTINGS.cpu]} · ${CPU_LV[SETTINGS.cpu].name}`));
    const foot = this.mode === 'two' ? 'Player 1 (near end): W A S D, Space or F to hit, G to lob, or gamepad 1. Player 2 (far end): arrows, . or Enter to hit, / to lob, or gamepad 2.'
      : this.mode === 'cpu' ? LEVEL_SUB[SETTINGS.cpu] + '.' + (tennis ? ' ' + surfNote() : '') : 'Maple (Hard) plays Comet (Expert).';
    return `<div class="side wide"><h2 class="hd">${this.mode === 'two' ? 'Two players' : this.mode === 'watch' ? 'Watch' : 'Play the CPU'}</h2><div class="list set">${rows.join('')}
      <button data-i data-act="go" class="go">Start match</button></div><p class="foot">${foot}</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() { Game.start(this.mode); this.paused = false; this.show(null); },
  render_help() {
    const t = sportId() === 'tennis';
    const k = isTouch ? { mv: 'the joystick (drag anywhere on the left)', hit: 'Hit', lob: 'Lob' } : { mv: 'the arrows or W A S D', hit: 'Space or J', lob: 'K' };
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Move</b> with ${k.mv}. A gamepad works too: stick, A to hit, B to lob, Start to pause.</p>
      <p><b>Swing early.</b> Press ${k.hit} before the ${t ? 'ball' : 'shuttle'} reaches you: your player gets ready and hits when it arrives. The longer you are ready, the more power (watch the meter), but you move slower while you wait.</p>
      <p><b>Aim</b> by holding a direction as you hit. Left and right pick the side. Towards the net hits deep, away from it hits short and angled.</p>
      <p><b>${k.lob}</b> plays ${t ? 'a lob, or a drop shot if you hold away from the net' : 'a clear to the back, or a drop shot if you hold away from the net. Low down it lifts or plays a net shot'}.${t ? ' A high ball near the net is smashed automatically.' : ' A high shuttle is smashed when you press ' + k.hit + '.'}</p>
      <p><b>Serve</b> with ${k.hit} (${t ? 'toss, then hit at the top; with swing assist on it hits itself' : 'a low, short serve'}) or ${k.lob} (${t ? 'a slower, safer serve' : 'a high, long serve'}). Left and right aim it.</p>
      <p><b>Scoring.</b> ${t ? 'Points go 15, 30, 40, game. At 40-all it is deuce: win two in a row. In a quick match the second deuce is one deciding point. Two faults lose the point. A tiebreak (first to 7) settles a set at all square.' : 'Every rally scores a point and the winner serves next. First to 11 or 21, two clear, with a cap.'}</p>
      <p><b>Swing assist</b> (Settings) swings for you when you forget, with less power and accuracy.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : this.from === 'setup' ? 'setup' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${this.row('sound', 'Sound', SETTINGS.sound ? 'On' : 'Off')}${this.row('assist', 'Swing assist', SETTINGS.assist ? 'On' : 'Off')}
      <button data-i data-act="back" class="go">Done</button></div><p class="foot">Swing assist hits the ball for you if you have not pressed in time (weaker, less accurate shots). It applies from the next match.</p></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.m || Game.m.phase === 'over') return;
    this.paused = true; this.show('pause');
  },
  render_pause() {
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">${this.btns([['resume', 'Resume'], ['help', 'How to play'], ['settings', 'Settings'], ['restart', 'Restart match'], ['quit', 'Quit to menu'], ...(FROM_RESORT ? [['resort', 'Back to the resort']] : [])])}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; this.show(null); },
  act_restart() { this.act_go(); },
  act_quit() { this.paused = false; Game.m = null; this.show('main'); },
  gameOver() {
    const m = Game.m;
    if (Game.mode === 'cpu' && m.score.winner === 0) { const w = load('wins', {}), sp = m.sport; w[sp] = w[sp] || [0, 0, 0, 0]; w[sp][SETTINGS.cpu] = (w[sp][SETTINGS.cpu] | 0) + 1; save('wins', w); }
    setTimeout(() => { if (Game.m === m) { this.show('result'); if (Game.mode === 'cpu' && m.score.winner === 0) Pass.award(m.sport, SETTINGS.cpu + 1, `Beat ${CPU_NAMES[SETTINGS.cpu]}, ${CPU_LV[SETTINGS.cpu].name}`); } }, m.fast ? 0 : 1400);
  },
  render_result() {
    const m = Game.m, sc = m.score, w = m.players[sc.winner], st = m.stats;
    const head = Game.mode === 'cpu' ? (sc.winner === 0 ? 'You win!' : `${w.name} wins`) : `${w.name} wins!`;
    const sets = m.S.bounce ? sc.hist.map(h => h.join('–')).join(', ') : sc.hist.map(h => h.join('–')).join(', ');
    const rows = [['Points won', st.pts], [m.S.bounce ? 'Aces' : 'Service winners', st.aces], ['Winners', st.winners], [m.S.bounce ? 'Double faults' : 'Service faults', st.dfs]];
    return `<div class="center"><h2 class="hd">${head}</h2><p class="best">${sets}</p>
      <div class="table"><div class="trow head"><span class="nm"></span>${m.players.map(p => `<b style="color:${p.color}">${p.name}</b>`).join('')}</div>
      ${rows.map(([n, v]) => `<div class="trow"><span class="nm">${n}</span><b>${v[0]}</b><b>${v[1]}</b></div>`).join('')}
      <div class="trow"><span class="nm">Longest rally</span><b class="wide">${st.longest} shots</b></div></div>
      <nav class="list row">${this.btns([['go', 'Play again'], ['setup', 'Change match'], FROM_RESORT ? ['resort', 'Resort'] : ['quit', 'Menu']])}</nav></div>`;
  },
  act_setup() { Game.m = null; this.show('setup'); },
  back_result() { this.act_quit(); },
};
function surfNote() { return ['A hard court gives a true, medium-pace bounce.', 'Clay slows the ball and kicks it up: longer rallies.', 'Grass skids low and fast: big serves win points.'][SETTINGS.surf]; }

Coach.wire(UI, { id: sportId, name: () => SPORTS[sportId()].name, two: () => UI.mode === 'two', medals: CPU_NAMES.map((n, i) => `beat ${n}, ${CPU_LV[i].name}`) });
// ---------- main loop (Loop in shared/core.js). The title plays two regulars behind the name for a while; other menus lie over one still, blurred picture
function frame(dt) {
  Input.frame(dt); const m = Game.m;
  if (UI.screen) {
    UI.nav(dt); if (!UI.screen) return;
    if (UI.screen === 'title' && Loop.attract()) { const d = Game.demo; d.update(dt); Game.effects(d, false); Cam.still = false; draw(d, d.acc / STEP, dt); return; }
    if (Cam.still) return; Cam.still = true; draw(m || Game.demo, 1, 0); return;
  }
  Cam.still = false; if (Input.pr('pause')) UI.pause(); else Game.update(dt); draw(m, m.acc / STEP, dt);
}
function draw(m, a, dt) { drawWorld(m, a, dt); if (m === Game.m && !UI.screen) hud(m); if (Stage.ready) Stage.draw(dt); }
function hud(m) {
  const bottom = scoreboard(m), ph = m.phase;
  if (m.pressure && (ph === 'intro' || ph === 'serve' || ph === 'toss')) tag(m.pressure.text + ' · ' + m.players[m.pressure.w].name, bottom + 8);
  if (m.msg && (ph === 'dead' || ph === 'fault')) banner(m.msg.text, m.msg.sub, m.pt, m.msg.col, m.msg.big);
  for (const P of m.players) chargeMeter(m, P, m.acc / STEP);
  const S = m.server;
  if (S.cpu < 0 && (ph === 'serve' || ph === 'toss')) {
    const type = Game.mode === 'two' ? (S.i ? 'kbB' : 'kbA') : (Input.last === 'pad' ? 'pad' : Input.last === 'touch' ? 'touch' : 'kb');
    const two = Game.mode === 'two' ? S.name + ': ' : '';
    if (ph === 'serve') prompt(`${two}${keyFor(type, 'hit')} to serve · ${keyFor(type, 'lob')} for a ${m.S.bounce ? 'safe' : 'high'} serve${m.second ? ' (second serve)' : ''}`);
    else if (!m.assist && m.S.bounce) prompt(`${keyFor(type, 'hit')} again at the top of the toss`);
  } else if (Game.mode === 'cpu' && !Game.firstHit && ph === 'rally' && m.ball.lastSide === 1) {
    const type = Input.last === 'pad' ? 'pad' : Input.last === 'touch' ? 'touch' : 'kb';
    prompt(`Press ${keyFor(type, 'hit')} before the ${m.S.bounce ? 'ball' : 'shuttle'} reaches you · hold a direction to aim`);
  }
}

function boot() {
  Game.makeDemo(); initView(document.getElementById('game')); { const d = Game.demo; for (let i = 0; i < 240 * 20 && !(d.phase === 'rally' && d.shots > 2); i++) { if (i % 4 === 0) d.control(1 / 60); d.step(); } d.fx.length = 0; }
  Touch.init(); UI.init();
  window.__courts = { Game, UI, SETTINGS, Match, SPORTS, SURFACES, TLEN, BLEN, CPU_LV, Input, Cam, solveShot, flight, TennisScore, BadScore };
  Loop.start({ frame, busy: () => !UI.screen, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
