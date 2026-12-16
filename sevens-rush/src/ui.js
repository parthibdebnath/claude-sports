// ============================================================
//  SEVENS RUSH — menus, flow, touch controls, main loop
// ============================================================
let M = null, DEMO = null, acc = 0, last = performance.now();
const TROPHY_SVG = `<svg viewBox="0 0 120 150" width="120" height="150" role="img" aria-label="Cup trophy"><defs><linearGradient id="gd" x1="0" x2="1"><stop offset="0" stop-color="#b8860b"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#c8961c"/></linearGradient></defs><path d="M24 14h72v20c0 26-16 44-36 44S24 60 24 34z" fill="url(#gd)"/><path d="M24 22H8c0 22 10 32 22 34M96 22h16c0 22-10 32-22 34" fill="none" stroke="url(#gd)" stroke-width="7" stroke-linecap="round"/><rect x="53" y="77" width="14" height="22" fill="url(#gd)"/><path d="M36 99h48l6 16H30z" fill="url(#gd)"/><rect x="24" y="115" width="72" height="20" rx="3" fill="#3a2a10"/><rect x="40" y="120" width="40" height="10" rx="2" fill="url(#gd)"/><path d="M40 22c0 18 6 32 14 40" stroke="#fff6c8" stroke-width="4" fill="none" opacity=".6" stroke-linecap="round"/></svg>`;
const $ = s => document.querySelector(s);
const FROM_RESORT = /[?&]from=resort\b/.test(location.search);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches;

const UI = {
  screen: null, items: [], focus: 0, sel: { home: 0, away: 1, mode: 'exhibition', forms: {} }, assign: {}, paused: false, cup: null,
  show(name, opts) {
    this.screen = name; this.focus = (opts && opts.focus) || 0;
    const el = $('#menu');
    el.className = 'menu ' + name;
    el.innerHTML = this['render_' + name]();
    el.hidden = false;
    $('#touch').hidden = true; $('#pausebtn').hidden = true;
    this.bind();
    this.paint(true);
    el.scrollTop = 0;
    this.lock = true;
  },
  hide() { this.screen = null; $('#menu').hidden = true; $('#menu').innerHTML = ''; if (M) { $('#pausebtn').hidden = false; if (M.ctrls.some(c => c.dev.type === 'touch')) $('#touch').hidden = false; } },
  bind() {
    this.items = Array.from(document.querySelectorAll('#menu [data-i]'));
    this.items.forEach((el, i) => {
      el.addEventListener('click', e => { this.focus = i; this.paint(); this.activate(el, e); });
      el.addEventListener('pointerenter', () => { if (!isTouch) { this.focus = i; this.paint(); } });
    });
    const go = $('#menu [data-go]'), bk = $('#menu [data-bk]');
    if (go) go.addEventListener('click', () => this.kickoff());
    if (bk) bk.addEventListener('click', () => this.back());
    document.querySelectorAll('#menu .dev').forEach(row => row.querySelectorAll('[data-slot]').forEach(sl => sl.addEventListener('click', () => { this.assign[row.dataset.dev] = +sl.dataset.slot; Sfx.ui(0); this.show('ctrl'); })));
    document.querySelectorAll('#menu [data-lr]').forEach(el => el.addEventListener('click', e => { e.stopPropagation(); const row = el.closest('[data-i]'); this.focus = this.items.indexOf(row); this.change(row, +el.dataset.lr); }));
  },
  paint(first) { this.items.forEach((el, i) => el.classList.toggle('on', i === this.focus)); const f = this.items[this.focus]; if (!first && f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); },
  activate(el) { Sfx.ui(1); const a = el.dataset.act; if (this['act_' + a]) this['act_' + a](el); },
  change(el, d) { const a = el.dataset.ch; if (a && this['ch_' + a]) { Sfx.ui(0); this['ch_' + a](el, d); } },
  update(dt) {
    if (!this.screen) return;
    for (const d of Devices) d.poll(PADS, dt);
    if (this.capture) return;
    if (this.lock) { if (Devices.some(d => d.s.ok || d.s.back || d.s.start || d.s.pass || d.s.shoot)) return; this.lock = false; }
    if (this.screen === 'title') { if (Devices.some(d => d.pr('ok') || d.pr('start') || d.pr('shoot') || d.pr('pass')) || KB.size) this.act_start(); return; }
    if (this.screen === 'ctrl') return this.ctrlInput(dt);
    for (const d of Devices) {
      const n = d.nav(dt);
      if (n === 'up' || n === 'down') { this.focus = (this.focus + (n === 'down' ? 1 : -1) + this.items.length) % this.items.length; this.paint(); Sfx.ui(0); }
      if (n === 'left' || n === 'right') { const el = this.items[this.focus]; if (el) this.change(el, n === 'right' ? 1 : -1); }
      if (d.pr('ok')) { const el = this.items[this.focus]; if (el) { if (el.dataset.ch && !el.dataset.act) this.change(el, 1); else this.activate(el); } return; }
      if (d.pr('back') || (d.pr('start') && this.screen === 'pause')) { this.back(); return; }
    }
  },
  back() {
    Sfx.ui(0);
    const s = this.screen;
    if (s === 'pause') return this.act_resume();
    if (s === 'keys') { if (this.capture) { this.capture = null; return this.show('keys', { focus: this.focus }); } return this.act_keydone(); }
    if (s === 'online') return this.show('main');
    // leaving the lobby ends the online game, so it takes the on-screen button once friends are connected
    if (s === 'host') { if (Online.guests.size) return this.toastMsg('Choose Stop hosting to end the game'); return this.act_hstop(); }
    if (s === 'join') { if (Online.j && Online.j.open) return this.toastMsg('Choose Leave to leave the game'); return this.act_jleave(); }
    if (s === 'teams' && this.sel.mode === 'online' && Online.role === 'host') return this.show('host');
    if (s === 'teams' || s === 'help' || s === 'settings' || s === 'cupteam') { if (this.fromPause) { this.fromPause = false; return this.show('pause'); } return this.show('main'); }
    if (s === 'ctrl') return this.show(this.sel.mode === 'cup' ? 'bracket' : this.sel.mode === 'training' ? 'cupteam' : 'teams');
    if (s === 'main') return this.show('title');
  },

  // ---------------- title
  // opened from the resort hub (it links here with ?from=resort): offer the way back on the title and main menu
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Sevens</span><span>Rush</span></h1>
      <p class="tag">Seven-a-side arcade football for up to four players on one screen</p>
      <button class="press" data-i data-act="start">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}<p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_start() { Sfx.unlock(); this.show('main'); },
  // ---------------- main
  render_main() {
    const it = [['quick', 'Quick match', 'Friendly against the CPU or a friend'], ['cup', 'Cup', 'Eight clubs, three rounds, one trophy'], ['shoot', 'Penalty shoot-out', 'Straight to the spot'], ['train', 'Training', 'Practise finishing against a keeper'], ['online', 'Online', 'Play together on different devices'], ['help', 'How to play', 'Controls and tricks'], ['settings', 'Settings', 'Match length, difficulty, weather…'], ['full', 'Full screen', 'Fill the whole display']];
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    return `<div class="side"><h1 class="logo small"><span>Sevens</span><span>Rush</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${Devices.filter(d => d.type === 'pad').length} gamepad(s) connected · keyboard ready${isTouch ? ' · touch ready' : ''}</p></div>`;
  },
  act_quick() { this.sel.mode = 'exhibition'; this.show('teams'); },
  act_shoot() { this.sel.mode = 'shootout'; this.show('teams'); },
  act_cup() { this.sel.mode = 'cup'; this.show('cupteam'); },
  act_train() { this.sel.mode = 'training'; this.show('cupteam'); },
  act_help() { this.show('help'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { Sfx.silence(); location.href = '../index.html'; },
  act_full() {
    const d = document, el = d.documentElement;
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => this.toastMsg('Full screen is not available here')); }
    } catch (e) { this.toastMsg('Full screen is not available here'); }
  },
  toastMsg(t) { const el = $('#msg'); el.textContent = t; el.hidden = false; clearTimeout(this._mt); this._mt = setTimeout(() => { el.hidden = true; }, 2200); },
  act_settings() { this.show('settings'); },
  // ---------------- team select
  formOf(ti) { const f = this.sel.forms[ti]; return f != null ? f : TEAMS[ti].form; },
  teamCard(side, ti) {
    const t = TEAMS[ti];
    const bars = ['Pace', 'Shooting', 'Passing', 'Defence', 'Keeper'].map((n, i) => `<div class="bar"><span>${n}</span><i style="--w:${(t.r[i] - 55) / 40 * 100}%"></i><em>${t.r[i]}</em></div>`).join('');
    const ovr = Math.round(t.r.reduce((a, b) => a + b, 0) / 5);
    return `<div class="tcard" style="--k1:${t.kit[0]};--k2:${t.kit[1]}">
      <canvas class="kit" width="160" height="200" data-team="${ti}"></canvas>
      <div class="tinfo"><small>${side}</small><h2>${esc(t.name)}</h2><p class="ovr">Overall <b>${ovr}</b> · ${FORMATIONS[this.formOf(ti)].name} · ${STYLES[t.style].name}</p>${bars}</div></div>`;
  },
  render_teams() {
    const s = this.sel, so = s.mode === 'shootout';
    return `<div class="center"><h2 class="hd">${so ? 'Penalty shoot-out' : s.mode === 'online' ? 'Online match' : 'Quick match'} · choose teams</h2>
      <div class="teams">
        <div class="trow" data-i data-ch="home"><button class="arr" data-lr="-1" aria-label="Previous team">‹</button>${this.teamCard('Home', s.home)}<button class="arr" data-lr="1" aria-label="Next team">›</button></div>
        <div class="vs">vs</div>
        <div class="trow" data-i data-ch="away"><button class="arr" data-lr="-1" aria-label="Previous team">‹</button>${this.teamCard('Away', s.away)}<button class="arr" data-lr="1" aria-label="Next team">›</button></div>
      </div>
      <div class="forms">${so ? '' : [['home', s.home], ['away', s.away]].map(([k, ti]) => `<div class="srow" data-i data-ch="form" data-t="${ti}"><span>${esc(TEAMS[ti].short)} formation</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous formation">‹</button><b>${FORMATIONS[this.formOf(ti)].name}</b><button class="arr" data-lr="1" aria-label="Next formation">›</button></span></div>`).join('')}</div>
      <div class="row-btns"><button data-i data-act="toctrl" class="go">Continue</button><button data-i data-act="tomain">Back</button></div>
      <p class="foot">↑ ↓ pick a row · ← → change team · Enter / A to confirm</p></div>`;
  },
  ch_form(el, d) { const ti = +el.dataset.t; this.sel.forms[ti] = (this.formOf(ti) + d + FORMATIONS.length) % FORMATIONS.length; this.refreshTeams(); },
  ch_home(el, d) { this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; if (this.sel.home === this.sel.away) this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  ch_away(el, d) { this.sel.away = (this.sel.away + d + TEAMS.length) % TEAMS.length; if (this.sel.home === this.sel.away) this.sel.away = (this.sel.away + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  ch_cupteam(el, d) { this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  refreshTeams() { const f = this.focus; this.show(this.screen, { focus: f }); },
  act_toctrl() { this.show('ctrl'); },
  act_tomain() { this.show(this.sel.mode === 'online' && Online.role === 'host' ? 'host' : 'main'); },
  // ---------------- controller assignment
  // local controllers, plus each connected guest when hosting online (guests are moved by clicking)
  ctrlDevs() { return [...Devices.filter(d => d.type !== 'pad' || d.connected), ...(this.sel.mode === 'online' ? Online.devs() : [])]; },
  render_ctrl() {
    const cup = this.sel.mode === 'cup' || this.sel.mode === 'training', online = this.sel.mode === 'online';
    const home = TEAMS[this.sel.home], away = cup ? null : TEAMS[this.sel.away];
    if (isTouch) touchDevice();
    const devs = this.ctrlDevs();
    for (const d of devs) if (this.assign[d.id] == null) this.assign[d.id] = d.type === 'net' ? 2 : ((d.id === 'kbA' && !isTouch) || d.type === 'touch') ? 0 : 1;
    if (cup) for (const d of devs) if (this.assign[d.id] === 2) this.assign[d.id] = 1;
    return `<div class="center"><h2 class="hd">Who's playing?</h2>
      <p class="sub">${online ? 'Move each player, on this device or online, to a team. Anyone left in the middle watches.' : 'Each player moves their own controller left or right. Two players on one side play as a team.'}</p>
      <div class="assign">
        <div class="cols"><span style="--k:${home.kit[0]}">${esc(home.name)}</span><span>${online ? 'CPU · watch' : 'CPU'}</span>${cup ? '' : `<span style="--k:${away.kit[0]}">${esc(away.name)}</span>`}</div>
        ${devs.map(d => `<div class="dev" data-dev="${esc(d.id)}"><div class="slots ${cup ? 'two' : ''}">${[0, 1, 2].slice(0, cup ? 2 : 3).map(s => `<button class="slot ${this.assign[d.id] === s ? 'here' : ''}" data-slot="${s}">${this.assign[d.id] === s ? `<span class="tok">${esc(d.label)}${d.type === 'net' ? ' · online' : ''}</span>` : ''}</button>`).join('')}</div></div>`).join('')}
      </div>
      <p class="foot">${online ? 'Click a slot to move an online player · ' : ''}Plug in or press a button on a gamepad to add it · press Enter, Space or A to kick off · Esc to go back</p>
      <div class="row-btns"><button class="go" data-go>Kick off</button><button data-bk>Back</button></div></div>`;
  },
  ctrlInput(dt) {
    let changed = false;
    const cup = this.sel.mode === 'cup' || this.sel.mode === 'training';
    for (const d of Devices) {
      if (d.type === 'pad' && !d.connected) continue;
      if (this.assign[d.id] == null) { this.assign[d.id] = 1; changed = true; }
      const n = d.nav(dt);
      if (n === 'left' || n === 'right') {
        const max = cup ? 1 : 2;
        const v = clamp(this.assign[d.id] + (n === 'right' ? 1 : -1), 0, max);
        if (v !== this.assign[d.id]) { this.assign[d.id] = v; changed = true; Sfx.ui(0); }
      }
      if (d.pr('ok')) { this.kickoff(); return; }
      if (d.pr('back')) { this.back(); return; }
    }
    if (changed || document.querySelectorAll('#menu .dev').length !== this.ctrlDevs().length) { this.show('ctrl'); }
  },
  kickoff() {
    Sfx.ui(1); Sfx.unlock();
    const keep = {}; for (const k in this.assign) if (!k.startsWith('net-')) keep[k] = this.assign[k];
    try { localStorage.setItem('sevensrush.sel', JSON.stringify({ home: this.sel.home, away: this.sel.away, assign: keep, forms: this.sel.forms })); } catch (e) { }
    const cup = this.sel.mode === 'cup' || this.sel.mode === 'training';
    const ctrls = [];
    for (const d of this.ctrlDevs()) { const a = this.assign[d.id]; if (a === 0) ctrls.push({ side: 0, dev: d }); else if (a === 2 && !cup) ctrls.push({ side: 1, dev: d }); }
    if (this.sel.mode === 'online') return this.startMatch({ home: this.sel.home, away: this.sel.away, ctrls, mode: 'exhibition', online: true, needWinner: false, forms: [this.formOf(this.sel.home), this.formOf(this.sel.away)] });
    if (this.sel.mode === 'training') return this.startMatch({ home: this.sel.home, away: (this.sel.home + 1) % TEAMS.length, ctrls: ctrls.length ? ctrls : [{ side: 0, dev: isTouch ? touchDevice() : Devices[0] }], mode: 'training', minutes: 99, forms: [this.formOf(this.sel.home), null] });
    if (cup) return this.cupPlay(ctrls);
    this.startMatch({ home: this.sel.home, away: this.sel.away, ctrls, mode: this.sel.mode, needWinner: false, forms: [this.formOf(this.sel.home), this.formOf(this.sel.away)] });
  },
  // ---------------- settings
  render_settings() {
    const rows = [
      ['minutes', 'Match length', SETTINGS.minutes + ' minutes'], ['difficulty', 'CPU difficulty', DIFFS[SETTINGS.difficulty]], ['speed', 'Game speed', SPEEDS[SETTINGS.speed][0]],
      ['assist', 'Movement assist', ASSISTS[SETTINGS.assist]], ['autoSwitch', 'Auto switch player', SETTINGS.autoSwitch ? 'On' : 'Off'], ['camera', 'Camera', CAMERAS[SETTINGS.camera]], ['weather', 'Pitch & weather', WEATHERS[SETTINGS.weather]],
      ['offside', 'Offside', SETTINGS.offside ? 'On' : 'Off'], ['radar', 'Radar', SETTINGS.radar ? 'On' : 'Off'], ['replays', 'Goal replays', SETTINGS.replays ? 'On' : 'Off'], ['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'],
    ];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-ch="set" data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Decrease">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Increase">›</button></span></div>`).join('')}
      <button data-i data-act="keys"><b>Keyboard controls</b></button>
      <button data-i data-act="setback" class="go">Done</button></div><p class="foot">Movement assist steers you toward the ball when you run roughly at it.</p></div>`;
  },
  ch_set(el, d) {
    const k = el.dataset.k, S = SETTINGS;
    const cyc = (v, n) => (v + d + n) % n;
    if (k === 'minutes') { const o = [2, 4, 6, 8, 10]; S.minutes = o[cyc(Math.max(0, o.indexOf(S.minutes)), o.length)]; }
    else if (k === 'difficulty') S.difficulty = cyc(S.difficulty, 4);
    else if (k === 'speed') S.speed = cyc(S.speed, 3);
    else if (k === 'assist') S.assist = cyc(S.assist, 3);
    else if (k === 'camera') { S.camera = cyc(S.camera, 3); setCamera(); }
    else if (k === 'weather') S.weather = cyc(S.weather, 5);
    else {
      S[k] = S[k] ? 0 : 1; if (k === 'sound') Sfx.setOn(S.sound);
      if (k === 'offside' && M && M.mode !== 'training' && M.mode !== 'shootout') { M.offOn = !!S.offside; M.offs = null; }
    }
    saveSettings(); this.refreshTeams();
  },
  act_setback() { this.back(); },
  // ---------------- key bindings
  render_keys() {
    const acts = [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'], ['pass', 'Pass · tackle'], ['shoot', 'Shoot · slide'], ['lob', 'Lob · cross'], ['thru', 'Through ball'], ['sprint', 'Sprint'], ['swit', 'Switch player']];
    const cap = this.capture;
    const cell = (d, a) => { const on = cap && cap.d === d && cap.a === a; return `<button data-i data-act="bind" data-d="${d}" data-a="${a}" class="key ${on ? 'cap' : ''}">${on ? 'Press a key…' : esc((KEYMAPS[d][a] || []).map(keyLabel).join(' · ') || '—')}</button>`; };
    return `<div class="center keys"><h2 class="hd">Keyboard controls</h2>
      <p class="sub">${cap ? 'Press the new key now, or Esc to cancel.' : 'Choose a key to change it. A key used elsewhere moves to the new action.'}</p>
      <div class="ktab"><span></span><b>Player 1</b><b>Player 2</b>${acts.map(([a, n]) => `<span>${n}</span>${cell('kbA', a)}${cell('kbB', a)}`).join('')}</div>
      <div class="row-btns"><button data-i data-act="keyreset">Reset to defaults</button><button data-i data-act="keydone" class="go">Done</button></div></div>`;
  },
  act_keys() { this.show('keys'); },
  act_keydone() { this.capture = null; this.show('settings', { focus: 9 }); },
  act_keyreset() { for (const d of ['kbA', 'kbB']) for (const a in DEFAULT_KEYS[d]) KEYMAPS[d][a] = DEFAULT_KEYS[d][a].slice(); saveKeys(); this.show('keys'); },
  act_bind(el) { this.capture = { d: el.dataset.d, a: el.dataset.a }; this.show('keys', { focus: this.focus }); },
  onCapture(e) {
    const c = this.capture; if (!c) return false;
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape') {
      for (const d of ['kbA', 'kbB']) for (const a in KEYMAPS[d]) KEYMAPS[d][a] = KEYMAPS[d][a].filter(k => k !== e.code);
      const old = KEYMAPS[c.d][c.a];
      KEYMAPS[c.d][c.a] = [e.code, ...old.slice(1)].slice(0, 2);
      saveKeys(); Sfx.ui(1);
    }
    const f = this.focus; this.capture = null; this.show('keys', { focus: f });
    return true;
  },
  // ---------------- help
  render_help() {
    const A = Devices[0], B = Devices[1], kb = (a, n) => [n, keyFor(A, a, true), keyFor(B, a, true)];
    const rows = [['Move', moveLabel(A), moveLabel(B), 'Left stick · D-pad'], [...kb('pass', 'Pass · tackle'), 'A'], [...kb('shoot', 'Shoot (hold) · slide tackle'), 'B'], [...kb('lob', 'Lob · cross (hold)'), 'X'], [...kb('thru', 'Through ball'), 'Y'], [...kb('sprint', 'Sprint'), 'RB · RT'], [...kb('swit', 'Switch player'), 'LB'], ['Pause', 'Esc or P', 'Backspace', 'Start']];
    const tips = ['Hold shoot for power. Overdo it and it flies over the bar.', 'After a shot or cross, steer to bend it. Pull back to lift it, push forward to dip it.', 'Press shoot before a pass or cross arrives for a first-time volley or header.', 'With a high ball behind you and your back to goal, shoot for a bicycle kick.', 'Hold sprint while you shoot for a hard low drive, or while you cross for a low cross.', 'Run into a dribbler to knock the ball loose. Slide tackles from behind give away fouls and cards.', 'Sprinting pushes the ball further ahead, and your sprint fades as you tire.', 'Your keeper holds the ball: press pass to throw it, lob to kick it long.', 'Without the ball, hold pass to chase down the ball carrier. A quick tap near the ball makes a standing tackle.', 'Missed something? Pause and choose Watch replay to see the last few seconds again.'];
    return `<div class="center help"><h2 class="hd">How to play</h2>
      <div class="scroll"><table><thead><tr><th>Action</th><th>Keyboard · player 1</th><th>Keyboard · player 2</th><th>Gamepad</th></tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td><kbd>${esc(c)}</kbd></td>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="sub">Two on one keyboard? Player 1 can use the second key in each list so both players have room. Change any key in Settings › Keyboard controls.</p>
      <ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="row-btns"><button data-i data-act="setback" class="go">Got it</button></div></div>`;
  },
  // ---------------- pause
  render_pause() {
    // an online guest cannot stop the match: this menu sits over the game, which keeps going
    if (M && M.mirror) return `<div class="side"><h2 class="hd">Menu</h2><nav class="list">
      <button data-i data-act="resume"><b>Back to the match</b><small>The match carries on while this is open</small></button>
      <button data-i data-act="phelp"><b>Controls</b></button>
      <button data-i data-act="full"><b>Full screen</b></button>
      <button data-i data-act="gleave"><b>Leave the game</b></button></nav></div>`;
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">
      <button data-i data-act="resume"><b>Resume</b></button>
      <button data-i data-act="watch"><b>Watch replay</b><small>The last few seconds again</small></button>
      <button data-i data-act="restart"><b>Restart match</b></button>
      <button data-i data-act="phelp"><b>Controls</b></button>
      <button data-i data-act="psettings"><b>Settings</b></button>
      <button data-i data-act="full"><b>Full screen</b></button>
      <button data-i data-act="quit"><b>${M && M.online ? 'End match' : 'Quit to menu'}</b>${M && M.online ? '<small>Everyone goes back to the lobby</small>' : ''}</button></nav></div>`;
  },
  pause() { if (!M || this.screen) return; this.paused = true; Sfx.silence(); this.show('pause'); },
  act_resume() { this.paused = false; this.fromPause = false; this.hide(); for (const d of Devices) { d.poll(PADS, 0); d.poll(PADS, 0); } },
  act_watch() { if (M && M.startManualReplay()) { this.paused = false; this.fromPause = false; this.hide(); } },
  act_restart() { const o = M.opts; this.paused = false; this.fromPause = false; this.startMatch(o); },
  act_phelp() { this.fromPause = true; this.show('help'); },
  act_psettings() { this.fromPause = true; this.show('settings'); },
  act_quit() { const on = M && M.online; this.paused = false; this.fromPause = false; M = null; this.cup = null; Sfx.silence(); this.ensureDemo(); if (on) { Net.send({ t: 'quit' }); return this.show('host'); } this.show('main'); },
  // ---------------- result
  render_result() {
    const m = this.lastMatch, r = m.result, [a, c] = m.teams;
    const tot = a.stats.poss + c.stats.poss || 1;
    const st = [['Possession', Math.round(a.stats.poss / tot * 100) + '%', Math.round(c.stats.poss / tot * 100) + '%'], ['Shots', a.stats.shots, c.stats.shots], ['On target', a.stats.onT, c.stats.onT], ['Saves', a.stats.saves, c.stats.saves], ['Corners', a.stats.corners, c.stats.corners], ['Fouls', a.stats.fouls, c.stats.fouls], ...(m.offOn ? [['Offside', a.stats.offs || 0, c.stats.offs || 0]] : []), ['Cards', a.stats.yel + a.stats.red, c.stats.yel + c.stats.red]];
    const sc = s => m.goals.filter(g => g.side === s).map(g => `${esc(g.name)} ${g.min}'`).join('<br>') || '&nbsp;';
    const cup = this.sel.mode === 'cup' && this.cup;
    const head = r.winner < 0 ? 'Draw' : `${esc(m.teams[r.winner].def.name)} win`;
    const potm = r.potm && m.mode !== 'shootout' ? `<p class="potm" style="--k:${r.potm.gk ? r.potm.team.gkCol : r.potm.team.kit[0]}"><small>Player of the match</small><b>${esc(r.potm.name)}</b><span>${esc(r.potm.team.def.name)}</span></p>` : '';
    return `<div class="center result"><h2 class="hd">${head}</h2>
      <div class="final"><div style="--k:${a.kit[0]}"><b>${esc(a.def.name)}</b><span class="sc">${sc(0)}</span></div><div class="big">${r.score[0]} – ${r.score[1]}${r.pens ? `<small>${r.pens[0]} – ${r.pens[1]} on penalties</small>` : ''}</div><div style="--k:${c.kit[0]}"><b>${esc(c.def.name)}</b><span class="sc">${sc(1)}</span></div></div>
      ${potm}
      ${m.mode === 'shootout' ? '' : `<div class="stats">${st.map(([n, x, y]) => `<div class="st"><b>${x}</b><span>${n}</span><b>${y}</b></div>`).join('')}</div>`}
      <div class="row-btns">${m.mirror ? `<p class="sub">Waiting for the host to choose what is next</p><button data-i data-act="gleave">Leave the game</button>` : cup ? `<button data-i data-act="cupnext" class="go">Continue</button>` : `<button data-i data-act="rematch" class="go">Rematch</button><button data-i data-act="tomenu">${m.online ? 'Back to the lobby' : 'Main menu'}</button>`}</div></div>`;
  },
  act_rematch() { const m = this.lastMatch; this.startMatch(m.opts); },
  act_tomenu() { const on = M && M.online; M = null; this.ensureDemo(); if (on && Online.role === 'host') { Net.send({ t: 'quit' }); return this.show('host'); } this.show('main'); },
  // ---------------- cup
  render_cupteam() {
    return `<div class="center"><h2 class="hd">${this.sel.mode === 'training' ? 'Training' : 'Cup'} · choose your club</h2><div class="teams one"><div class="trow" data-i data-ch="cupteam"><button class="arr" data-lr="-1" aria-label="Previous team">‹</button>${this.teamCard('Your club', this.sel.home)}<button class="arr" data-lr="1" aria-label="Next team">›</button></div></div>
      <div class="forms"><div class="srow" data-i data-ch="form" data-t="${this.sel.home}"><span>Formation</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous formation">‹</button><b>${FORMATIONS[this.formOf(this.sel.home)].name}</b><button class="arr" data-lr="1" aria-label="Next formation">›</button></span></div></div>
      <div class="row-btns">${this.sel.mode === 'training' ? '<button data-i data-act="toctrl" class="go">Continue</button>' : '<button data-i data-act="cupstart" class="go">Enter the cup</button>'}<button data-i data-act="tomain">Back</button></div></div>`;
  },
  act_cupstart() {
    const others = TEAMS.map((t, i) => i).filter(i => i !== this.sel.home).sort(() => Math.random() - 0.5).slice(0, 7);
    const ts = [this.sel.home, ...others].sort(() => Math.random() - 0.5);
    this.cup = { user: this.sel.home, rounds: [ts.map((t, i) => i % 2 ? null : [ts[i], ts[i + 1], null]).filter(Boolean)], r: 0, out: false, won: false };
    this.show('bracket');
  },
  render_bracket() {
    const c = this.cup, names = ['Quarter-finals', 'Semi-finals', 'Final'];
    const col = (ri) => {
      const r = c.rounds[ri];
      const n = [4, 2, 1][ri];
      const ms = r || Array.from({ length: n }, () => null);
      return `<div class="rnd"><h3>${names[ri]}</h3>${ms.map(mt => mt ? `<div class="mt ${mt.includes(c.user) ? 'you' : ''}">${[0, 1].map(k => `<div class="${mt[2] && mt[2].w === k ? 'w' : mt[2] ? 'l' : ''}"><i style="background:${TEAMS[mt[k]].kit[0]}"></i>${esc(TEAMS[mt[k]].name)}<b>${mt[2] ? mt[2].s[k] + (mt[2].p ? ` (${mt[2].p[k]})` : '') : ''}</b></div>`).join('')}</div>` : `<div class="mt tbd"><div>—</div><div>—</div></div>`).join('')}</div>`;
    };
    const done = c.out || c.won;
    const msg = c.won ? `<div class="trophy">${TROPHY_SVG}<p class="champ">Champions! ${esc(TEAMS[c.user].name)} lift the cup.</p></div><div class="confetti" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i * 0.13) % 2.4}s;background:${['#ffd23f', '#ff5a4e', '#27e0ff', '#fff', '#8dff5a', TEAMS[c.user].kit[0]][i % 6]}"></i>`).join('')}</div>` : c.out ? `<p class="sub">Knocked out. Better luck next time.</p>` : `<p class="sub">Next: ${names[c.r]}</p>`;
    return `<div class="center bracket"><h2 class="hd">Cup</h2><div class="br">${col(0)}${col(1)}${col(2)}</div>${msg}
      <div class="row-btns">${done ? `<button data-i data-act="tomain" class="go">Main menu</button>` : `<button data-i data-act="cupgo" class="go">Play ${names[c.r].replace(/s$/, '').replace('Quarter-final', 'quarter-final').replace('Semi-final', 'semi-final').toLowerCase()}</button><button data-i data-act="tomain">Abandon cup</button>`}</div></div>`;
  },
  act_cupgo() { this.show('ctrl'); },
  cupPlay(ctrls) {
    const c = this.cup, mt = c.rounds[c.r].find(m => m.includes(c.user));
    const userHome = mt[0] === c.user;
    const cs = ctrls.map(x => ({ side: userHome ? 0 : 1, dev: x.dev }));
    this.startMatch({ home: mt[0], away: mt[1], ctrls: cs, mode: 'cup', needWinner: true, forms: [this.formOf(mt[0]), this.formOf(mt[1])] });
  },
  act_cupnext() {
    const c = this.cup, m = this.lastMatch, r = m.result;
    const mt = c.rounds[c.r].find(x => x.includes(c.user));
    mt[2] = { s: r.score, p: r.pens, w: r.winner };
    for (const x of c.rounds[c.r]) if (!x[2]) x[2] = simResult(x[0], x[1]);
    const winners = c.rounds[c.r].map(x => x[x[2].w]);
    if (winners.indexOf(c.user) < 0) c.out = true;
    if (c.r === 2) { if (!c.out) c.won = true; }
    else { const nx = []; for (let i = 0; i < winners.length; i += 2) nx.push([winners[i], winners[i + 1], null]); c.rounds[c.r + 1] = nx; c.r++; }
    if (c.out) { while (c.r < 2 || !c.rounds[2] || !c.rounds[2][0][2]) { const cur = c.rounds[c.r]; for (const x of cur) if (!x[2]) x[2] = simResult(x[0], x[1]); if (c.r === 2) break; const w = cur.map(x => x[x[2].w]); const nx = []; for (let i = 0; i < w.length; i += 2) nx.push([w[i], w[i + 1], null]); c.rounds[c.r + 1] = nx; c.r++; } }
    M = null; this.ensureDemo(); this.show('bracket');
  },

  // ---------------- match control
  startMatch(opts) {
    // online: guests who have left since the last match are dropped, so the CPU plays for them
    if (opts.online) opts = Object.assign({}, opts, { ctrls: opts.ctrls.filter(c => !c.dev.gone) });
    DEMO = null; Sfx.quiet = false;
    M = new Match(Object.assign({ minutes: SETTINGS.minutes, onEnd: (res, m) => { setTimeout(() => { if (M === m) { this.lastMatch = m; this.paused = true; m.banner = null; m.toast = null; Sfx.silence(); this.show('result'); } }, 600); } }, opts));
    M.opts = opts; View.snap = true; acc = 0; this.paused = false;
    if (M.ctrls.some(c => c.dev.type !== 'net') && SETTINGS.helpSeen < 3) { M.helpCard = 9; SETTINGS.helpSeen++; saveSettings(); }
    if (opts.online && Online.role === 'host') Online.broadcastStart(M);
    this.hide();
  },
  ensureDemo() {
    if (DEMO) return;
    const a = Math.floor(Math.random() * TEAMS.length); let b = (a + 1 + Math.floor(Math.random() * (TEAMS.length - 1))) % TEAMS.length;
    DEMO = new Match({ home: a, away: b, ctrls: [], mode: 'demo', minutes: 60, polls: false });
    View.snap = true;
  },
};
function simResult(a, b) {
  const sa = TEAMS[a].r.reduce((x, y) => x + y, 0) / 5, sb = TEAMS[b].r.reduce((x, y) => x + y, 0) / 5;
  const pois = l => { let k = 0, p = Math.exp(-l), s = p, u = Math.random(); while (u > s && k < 9) { k++; p *= l / k; s += p; } return k; };
  const ga = pois(1.6 + (sa - sb) * 0.08), gb = pois(1.6 + (sb - sa) * 0.08);
  if (ga !== gb) return { s: [ga, gb], p: null, w: ga > gb ? 0 : 1 };
  let pa = 0, pb = 0; for (let i = 0; i < 5; i++) { pa += Math.random() < 0.75 ? 1 : 0; pb += Math.random() < 0.75 ? 1 : 0; } while (pa === pb) { pa += Math.random() < 0.75 ? 1 : 0; pb += Math.random() < 0.75 ? 1 : 0; }
  return { s: [ga, gb], p: [pa, pb], w: pa > pb ? 0 : 1 };
}
function drawKits() {
  document.querySelectorAll('canvas.kit').forEach(cv => {
    const g = cv.getContext('2d'), ti = +cv.dataset.team, t = TEAMS[ti], ros = ROSTERS[ti][5];
    g.clearRect(0, 0, cv.width, cv.height);
    const L = { shirt: t.kit[0], second: t.kit[1], shorts: t.kit[2], socks: t.kit[3], num: t.kit[4], pat: t.pat, skin: ros.skin, hair: ros.hair, hs: ros.hairStyle };
    const sv = [View.cosT]; View.cosT = 1;
    PX = 80; PY = 186; PK = 92;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(80, 186, 34, 9, 0, 0, TAU); g.fill();
    figure(g, null, 0, 0, -Math.PI / 2 + 0.0001, 0, 0, 'run', 0, 0, 0, L, ros.num, false);
    View.cosT = sv[0];
  });
}

// ---------------- touch controls
function setupTouch() {
  const pad = $('#touch'), stick = $('#stick'), knob = $('#knob');
  let sid = null, ox = 0, oy = 0;
  const R = 56;
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; mv(e); });
  const mv = e => { if (e.pointerId !== sid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; Touch.x = Math.abs(dx) > 8 ? dx / R : 0; Touch.y = Math.abs(dy) > 8 ? dy / R : 0; };
  stick.addEventListener('pointermove', mv);
  const up = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; Touch.x = Touch.y = 0; };
  stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
  pad.querySelectorAll('[data-b]').forEach(b => {
    const k = b.dataset.b;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); Touch.b[k] = 1; b.classList.add('down'); Sfx.unlock(); });
    const rel = () => { Touch.b[k] = 0; b.classList.remove('down'); };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
  });
  $('#pausebtn').addEventListener('click', () => UI.pause());
}

// ---------------- main loop
let perfAcc = 0, perfN = 0, perfT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1); last = now;
  pollPads();
  const g = M || DEMO;
  let alpha = 1;
  if (g) {
    const run = g === DEMO || !UI.paused;
    // an online guest never ticks its match: the host's snapshots pose it (online.js)
    if (g.mirror) { Sfx.quiet = false; alpha = Online.guestStep(g, dt); }
    else if (run) {
      Sfx.quiet = g === DEMO;
      if (g.phase === 'replay') g.replayStep(dt);
      else {
        let ts = SPEEDS[SETTINGS.speed][1];
        if (g.slowmo > 0) { g.slowmo -= dt; ts *= 0.3; }
        acc += dt * ts;
        let n = 0; while (acc >= STEP && n < 14) { g.tick(); acc -= STEP; n++; }
        if (n >= 14) acc = 0;
        alpha = acc / STEP;
      }
      if (g === DEMO && (g.phase === 'end' || g.result)) { DEMO = null; UI.ensureDemo(); }
    }
    if (g === M && g.online) Online.hostStep(g, dt);
    updateCamera(g, dt, alpha);
    drawWorld(g, alpha, dt);
    if (g === M) drawHUD(g, dt);
    const rot = $('#rotate'), showRot = !!M && isTouch && innerHeight > innerWidth && !UI.screen; if (rot.hidden === showRot) rot.hidden = !showRot;
    if (g === M) { const pb = $('#pausebtn'); const hideP = g.phase === 'replay' || !!UI.screen; if (pb.hidden !== hideP) pb.hidden = hideP; }
    if (g === M && g.wantPause) { g.wantPause = false; UI.pause(); }
  }
  if (Online.role === 'host') Online.hostTick(dt);
  UI.update(dt);
  if (UI.screen && document.querySelector('canvas.kit:not([data-drawn])')) { drawKits(); document.querySelectorAll('canvas.kit').forEach(c => c.dataset.drawn = 1); }
  // adaptive resolution
  perfAcc += dt; perfN++; perfT += dt;
  if (perfT > 2.5) {
    const avg = perfAcc / perfN;
    if (avg > 0.024 && View.res > 0.55) { View.res = Math.max(0.55, View.res - 0.15); resize(); }
    else if (avg < 0.0135 && View.res < 1) { View.res = Math.min(1, View.res + 0.1); resize(); }
    perfAcc = 0; perfN = 0; perfT = 0;
  }
}
window.addEventListener('gamepadconnected', () => { pollPads(); if (UI.screen === 'main') UI.show('main'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && M && !UI.screen) UI.pause(); });

addEventListener('keydown', e => { if (UI.capture && !e.repeat) UI.onCapture(e); }, true);
Object.assign(UI, Online.ui);
function boot() {
  try { const s = JSON.parse(localStorage.getItem('sevensrush.sel') || 'null'); if (s && TEAMS[s.home] && TEAMS[s.away] && s.home !== s.away) { UI.sel.home = s.home; UI.sel.away = s.away; Object.assign(UI.assign, s.assign || {}); if (s.forms) UI.sel.forms = s.forms; } } catch (e) { }
  initView($('#game'));
  setupTouch();
  UI.ensureDemo();
  UI.show('title');
  $('#menu').addEventListener('pointerdown', () => Sfx.unlock());
  requestAnimationFrame(frame);
  window.__game = { get M() { return M; }, get DEMO() { return DEMO; }, UI, View, SETTINGS, Online, Net: typeof Net === 'object' ? Net : null };
}
boot();
