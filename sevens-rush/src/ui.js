// ============================================================
//  SEVENS RUSH — menus, flow, touch controls, main loop
// ============================================================
let M = null, DEMO = null, acc = 0, last = performance.now();
const TROPHY_SVG = `<svg viewBox="0 0 120 150" width="120" height="150" role="img" aria-label="Cup trophy"><defs><linearGradient id="gd" x1="0" x2="1"><stop offset="0" stop-color="#b8860b"/><stop offset=".45" stop-color="#ffe27a"/><stop offset="1" stop-color="#c8961c"/></linearGradient></defs><path d="M24 14h72v20c0 26-16 44-36 44S24 60 24 34z" fill="url(#gd)"/><path d="M24 22H8c0 22 10 32 22 34M96 22h16c0 22-10 32-22 34" fill="none" stroke="url(#gd)" stroke-width="7" stroke-linecap="round"/><rect x="53" y="77" width="14" height="22" fill="url(#gd)"/><path d="M36 99h48l6 16H30z" fill="url(#gd)"/><rect x="24" y="115" width="72" height="20" rx="3" fill="#3a2a10"/><rect x="40" y="120" width="40" height="10" rx="2" fill="url(#gd)"/><path d="M40 22c0 18 6 32 14 40" stroke="#fff6c8" stroke-width="4" fill="none" opacity=".6" stroke-linecap="round"/></svg>`;
const $ = s => document.querySelector(s);
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches;
// iPhone Safari has no Fullscreen API, so the menu item would only ever show an error
const CAN_FULL = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);

const UI = {
  screen: null, items: [], focus: 0, sel: { home: 0, away: 1, mode: 'exhibition', forms: {} }, assign: {}, paused: false, cup: null,
  show(name, opts) {
    this.screen = name; View.still = false; this.focus = (opts && opts.focus) || 0;
    const el = $('#menu');
    el.className = 'menu ' + name;
    el.innerHTML = this['render_' + name]();
    el.hidden = false;
    $('#touch').hidden = true; $('#pausebtn').hidden = true; releaseTouch();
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
    if (s === 'host') { if (M && M.online) return this.show('pause'); if (Online.guests.size) return this.toastMsg('Choose Stop hosting to end the game'); return this.act_hstop(); }
    if (s === 'omode') return this.show('host');
    if (s === 'join') { if (Online.j && Online.j.open) return this.toastMsg('Choose Leave to leave the game'); return this.act_jleave(); }
    if ((s === 'teams' || s === 'cupteam') && this.sel.online && Online.role === 'host') return this.show('omode');
    if (s === 'teams' || s === 'help' || s === 'settings' || s === 'cupteam') { if (this.fromPause) { this.fromPause = false; return this.show('pause'); } return this.show('main'); }
    if (s === 'ctrl') return this.show(this.sel.mode === 'cup' ? 'bracket' : this.sel.mode === 'training' ? 'cupteam' : 'teams');
    if (s === 'main') return this.show('title');
  },

  // ---------------- title
  // the copy inside the resort offers the way back on the title and main menu
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Soccer</span></h1>
      <p class="tag">Seven-a-side arcade football for up to four players on one screen</p>
      <button class="press" data-i data-act="start">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}<p class="hint">${isTouch ? 'Touch, keyboard or gamepad' : 'Click, press Enter or press A on a gamepad'}</p></div>`;
  },
  act_start() { Sfx.unlock(); this.show('main'); },
  // ---------------- main
  render_main() {
    const it = [['quick', 'Quick match', 'Friendly against the CPU or a friend'], ['cup', 'Cup', 'Eight clubs, three rounds, one trophy'], ['shoot', 'Penalty shoot-out', 'Straight to the spot'], ['train', 'Training', 'Practise finishing against a keeper'], ['online', 'Online', 'Play together on different devices'], ['help', 'How to play', 'Controls and tricks'], ['settings', 'Settings', 'Match length, difficulty, weather…']];
    if (CAN_FULL) it.push(['full', 'Full screen', 'Fill the whole display']);
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const pad = Devices.find(d => d.type === 'pad');
    return `<div class="side"><h1 class="logo small"><span>Soccer</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${Pass.line('sevens-rush', ['beat the Easy CPU', 'beat the Medium CPU', 'beat the Hard CPU'])}. ${Devices.filter(d => d.type === 'pad').length} gamepad(s) connected · keyboard ready${isTouch ? ' · touch ready' : ''}${pad ? ` · gamepad menus: stick or D-pad, ${keyFor(pad, 'pass')} select, ${keyFor(pad, 'shoot')} back` : ''}</p></div>`;
  },
  act_quick() { this.sel.mode = 'exhibition'; this.show('teams'); },
  act_shoot() { this.sel.mode = 'shootout'; this.show('teams'); },
  act_cup() { this.sel.mode = 'cup'; this.show('cupteam'); },
  act_train() { this.sel.mode = 'training'; this.show('cupteam'); },
  act_help() { this.show('help'); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { Sfx.silence(); location.href = window.RESORT; },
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
    return `<div class="center"><h2 class="hd">${s.online ? 'Online · ' : ''}${so ? 'Penalty shoot-out' : 'Quick match'} · choose teams</h2>
      <div class="teams">
        <div class="trow" data-i data-ch="home"><button class="arr" data-lr="-1" aria-label="Previous team">‹</button>${this.teamCard('Home', s.home)}<button class="arr" data-lr="1" aria-label="Next team">›</button></div>
        <div class="vs">vs</div>
        <div class="trow" data-i data-ch="away"><button class="arr" data-lr="-1" aria-label="Previous team">‹</button>${this.teamCard('Away', s.away)}<button class="arr" data-lr="1" aria-label="Next team">›</button></div>
      </div>
      <div class="forms">${so ? '' : [['home', s.home], ['away', s.away]].map(([k, ti]) => `<div class="srow" data-i data-ch="form" data-t="${ti}"><span>${esc(TEAMS[ti].short)} formation</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous formation">‹</button><b>${FORMATIONS[this.formOf(ti)].name}</b><button class="arr" data-lr="1" aria-label="Next formation">›</button></span></div>`).join('')}</div>
      <div class="row-btns"><button data-i data-act="toctrl" class="go">Continue</button><button data-i data-act="tomain">Back</button></div>
      <p class="foot">${isTouch ? 'Tap ‹ › to change a team or formation' : '↑ ↓ pick a row · ← → change team · Enter / A to confirm'}</p></div>`;
  },
  ch_form(el, d) { const ti = +el.dataset.t; this.sel.forms[ti] = (this.formOf(ti) + d + FORMATIONS.length) % FORMATIONS.length; this.refreshTeams(); },
  ch_home(el, d) { this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; if (this.sel.home === this.sel.away) this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  ch_away(el, d) { this.sel.away = (this.sel.away + d + TEAMS.length) % TEAMS.length; if (this.sel.home === this.sel.away) this.sel.away = (this.sel.away + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  ch_cupteam(el, d) { this.sel.home = (this.sel.home + d + TEAMS.length) % TEAMS.length; this.refreshTeams(); },
  refreshTeams() { const f = this.focus; this.show(this.screen, { focus: f }); },
  act_toctrl() { this.show('ctrl'); },
  // online, the lobby is home: leaving a cup there tells the guests it is over
  act_tomain() {
    const on = this.sel.online && Online.role === 'host';
    if (on && this.cup) Net.send({ t: 'quit' });
    this.cup = null;
    this.show(on ? 'host' : 'main');
  },
  // ---------------- controller assignment
  // local controllers, plus each connected guest when hosting online (guests are moved by clicking)
  ctrlDevs() { return [...Devices.filter(d => d.type !== 'pad' || d.connected), ...(this.sel.online ? Online.devs() : [])]; },
  render_ctrl() {
    const cup = this.sel.mode === 'cup' || this.sel.mode === 'training', online = !!this.sel.online;
    const home = TEAMS[this.sel.home], away = cup ? null : TEAMS[this.sel.away];
    if (isTouch) touchDevice();
    const devs = this.ctrlDevs();
    // a connected gamepad is a player who has already pressed something: it takes the home side, and the keyboard waits unless nothing else is plugged in
    const pad0 = devs.find(d => d.type === 'pad');
    for (const d of devs) if (this.assign[d.id] == null) this.assign[d.id] = d.type === 'net' ? (cup ? 0 : 2) : ((d.id === 'kbA' && !isTouch && !pad0) || d.type === 'touch' || d === pad0) ? 0 : 1;
    // cup and training have no away side: a guest who was there joins the club, a local controller waits
    if (cup) for (const d of devs) if (this.assign[d.id] === 2) this.assign[d.id] = d.type === 'net' ? 0 : 1;
    return `<div class="center"><h2 class="hd">Who's playing?</h2>
      <p class="sub">${online ? 'Move each player, on this device or online, to a team. Anyone left in the middle watches.' : 'Each player moves their own controller left or right. Two players on one side play as a team.'}</p>
      <div class="assign">
        <div class="cols"><span style="--k:${home.kit[0]}">${esc(home.name)}</span><span>${online ? 'CPU · watch' : 'CPU'}</span>${cup ? '' : `<span style="--k:${away.kit[0]}">${esc(away.name)}</span>`}</div>
        ${devs.map(d => `<div class="dev" data-dev="${esc(d.id)}"><div class="slots ${cup ? 'two' : ''}">${[0, 1, 2].slice(0, cup ? 2 : 3).map(s => `<button class="slot ${this.assign[d.id] === s ? 'here' : ''}" data-slot="${s}">${this.assign[d.id] === s ? `<span class="tok">${esc(d.label)}${d.type === 'net' ? ' · online' : ''}</span>` : ''}</button>`).join('')}</div></div>`).join('')}
      </div>
      <p class="foot">${online ? 'Click a slot to move an online player · ' : ''}${isTouch ? 'Tap a slot to move the touch screen' : 'Plug in or press a button on a gamepad to add it · press Enter, Space or A to kick off · Esc to go back'}</p>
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
    if (this.sel.mode === 'training') return this.startMatch({ home: this.sel.home, away: (this.sel.home + 1) % TEAMS.length, ctrls: ctrls.length ? ctrls : [{ side: 0, dev: isTouch ? touchDevice() : Devices[0] }], mode: 'training', online: !!this.sel.online, minutes: 99, forms: [this.formOf(this.sel.home), null] });
    if (cup) return this.cupPlay(ctrls);
    this.startMatch({ home: this.sel.home, away: this.sel.away, ctrls, mode: this.sel.mode, online: !!this.sel.online, needWinner: false, forms: [this.formOf(this.sel.home), this.formOf(this.sel.away)] });
  },
  // ---------------- settings
  render_settings() {
    const rows = [
      ['minutes', 'Match length', SETTINGS.minutes + ' minutes'], ['difficulty', 'CPU difficulty', DIFFS[SETTINGS.difficulty]], ['speed', 'Game speed', SPEEDS[SETTINGS.speed][0]],
      ['assist', 'Movement assist', ASSISTS[SETTINGS.assist]], ['autoSwitch', 'Auto switch player', SETTINGS.autoSwitch ? 'On' : 'Off'], ['camera', 'Camera', CAMERAS[SETTINGS.camera]], ['weather', 'Pitch & weather', WEATHERS[SETTINGS.weather]],
      ['offside', 'Offside', SETTINGS.offside ? 'On' : 'Off'], ['radar', 'Radar', SETTINGS.radar ? 'On' : 'Off'], ['replays', 'Goal replays', SETTINGS.replays ? 'On' : 'Off'], ['light', 'Light effects', Post.want ? 'On' : 'Off'], ['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'],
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
    else if (k === 'light') Post.set(!Post.want);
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
    // on a phone the two keyboard columns give way to a touch column
    const rows = isTouch
      ? [['Move', 'Stick, under your left thumb', 'Left stick · D-pad'], ['Pass · tackle', 'Pass · Tackle', 'A'], ['Shoot (hold) · slide tackle', 'Shoot · Slide', 'B'], ['Lob · cross (hold)', 'Lob · Kick', 'X'], ['Sprint', 'Sprint', 'RB · RT'], ['Switch player', 'Switch', 'LB'], ['Pause', 'II button', 'Start']]
      : [['Move', moveLabel(A), moveLabel(B), 'Left stick · D-pad'], [...kb('pass', 'Pass · tackle'), 'A'], [...kb('shoot', 'Shoot (hold) · slide tackle'), 'B'], [...kb('lob', 'Lob · cross (hold)'), 'X'], [...kb('thru', 'Through ball'), 'Y'], [...kb('sprint', 'Sprint'), 'RB · RT'], [...kb('swit', 'Switch player'), 'LB'], ['Pause', 'Esc or P', 'Backspace', 'Start']];
    const tips = ['Hold shoot for power. Overdo it and it flies over the bar.', 'After a shot or cross, steer to bend it. Pull back to lift it, push forward to dip it.', 'Press shoot before a pass or cross arrives for a first-time volley or header.', 'With a high ball behind you and your back to goal, shoot for a bicycle kick.', 'Hold sprint while you shoot for a hard low drive, or while you cross for a low cross.', 'Run into a dribbler to knock the ball loose. Slide tackles from behind give away fouls and cards.', 'Sprinting pushes the ball further ahead, and your sprint fades as you tire.', 'Your keeper holds the ball: press pass to throw it, lob to kick it long.', 'Without the ball, hold pass to chase down the ball carrier. A quick tap near the ball makes a standing tackle.', 'Missed something? Pause and choose Watch replay to see the last few seconds again.'];
    return `<div class="side coach-help"><div class="coach-card">${Coach.html('sevens-rush', { name: 'Soccer' })}<div class="coach-extra">
      <div class="scroll"><table><thead><tr>${(isTouch ? ['Action', 'Touch', 'Gamepad'] : ['Action', 'Keyboard · player 1', 'Keyboard · player 2', 'Gamepad']).map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td><kbd>${esc(c)}</kbd></td>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="sub">${isTouch ? 'The stick appears wherever your left thumb lands. The buttons rename themselves: Tackle and Slide without the ball, Throw and Kick when your keeper holds it.' : 'Two on one keyboard? Player 1 can use the second key in each list so both players have room. Change any key in Settings › Keyboard controls.'}</p>
      <ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      </div></div><button data-i data-act="setback" class="go">Got it</button></div>`;
  },
  // ---------------- pause
  render_pause() {
    // an online guest cannot stop the match: this menu sits over the game, which keeps going
    if (M && M.mirror) return `<div class="side"><h2 class="hd">Menu</h2><nav class="list">
      <button data-i data-act="resume"><b>Back to the match</b><small>The match carries on while this is open</small></button>
      <button data-i data-act="phelp"><b>Controls</b></button>
      ${CAN_FULL ? '<button data-i data-act="full"><b>Full screen</b></button>' : ''}
      <button data-i data-act="gleave"><b>Leave the game</b></button></nav></div>`;
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">
      <button data-i data-act="resume"><b>Resume</b></button>
      <button data-i data-act="watch"><b>Watch replay</b><small>The last few seconds again</small></button>
      <button data-i data-act="restart"><b>Restart match</b></button>
      ${M && M.online ? '<button data-i data-act="pinvite"><b>Invite players</b><small>Show the room code. Anyone who joins takes over a CPU player</small></button>' : ''}
      <button data-i data-act="phelp"><b>Controls</b></button>
      <button data-i data-act="psettings"><b>Settings</b></button>
      ${CAN_FULL ? '<button data-i data-act="full"><b>Full screen</b></button>' : ''}
      <button data-i data-act="quit"><b>${M && M.online ? 'End match' : 'Quit to menu'}</b>${M && M.online ? '<small>Everyone goes back to the lobby</small>' : ''}</button>
      ${FROM_RESORT && !(M && M.online) ? '<button data-i data-act="resort"><b>Back to the resort</b></button>' : ''}</nav></div>`;
  },
  pause() { if (!M || this.screen) return; this.paused = true; Sfx.silence(); this.show('pause'); },
  act_resume() { this.paused = false; this.fromPause = false; this.hide(); for (const d of Devices) { d.poll(PADS, 0); d.poll(PADS, 0); } },
  act_watch() { if (M && M.startManualReplay()) { this.paused = false; this.fromPause = false; this.hide(); } },
  act_restart() { const o = M.opts; this.paused = false; this.fromPause = false; this.startMatch(o); },
  act_pinvite() { this.show('host'); },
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
    this.show('bracket'); this.sendCup();
  },
  // online: guests see the bracket too, read only. to: one guest (a late joiner), else everyone
  sendCup(to) { if (this.sel.online && Online.role === 'host' && this.cup) Net.send({ t: 'cup', cup: this.cup }, to ? { to } : undefined); },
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
      <div class="row-btns">${Online.role === 'guest' ? `<p class="sub">Waiting for the host to choose what is next</p><button data-i data-act="gleave">Leave the game</button>` : done ? `<button data-i data-act="tomain" class="go">${this.sel.online ? 'Back to the lobby' : 'Main menu'}</button>` : `<button data-i data-act="cupgo" class="go">Play ${names[c.r].replace(/s$/, '').replace('Quarter-final', 'quarter-final').replace('Semi-final', 'semi-final').toLowerCase()}</button><button data-i data-act="tomain">Abandon cup</button>`}</div></div>`;
  },
  act_cupgo() { this.show('ctrl'); },
  cupPlay(ctrls) {
    const c = this.cup, mt = c.rounds[c.r].find(m => m.includes(c.user));
    const userHome = mt[0] === c.user;
    const cs = ctrls.map(x => ({ side: userHome ? 0 : 1, dev: x.dev }));
    this.startMatch({ home: mt[0], away: mt[1], ctrls: cs, mode: 'cup', online: !!this.sel.online, userSide: userHome ? 0 : 1, needWinner: true, forms: [this.formOf(mt[0]), this.formOf(mt[1])] });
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
    M = null; this.ensureDemo(); this.show('bracket'); this.sendCup();
  },

  // ---------------- match control
  startMatch(opts) {
    const kb = opts.ctrls.filter(c => /^kb/.test(c.dev.type)).length;
    Coach.first({ id: 'sevens-rush', name: 'Soccer', two: kb > 1, skip: !!opts.online || !opts.ctrls.length }, () => this.begin(opts));
  },
  begin(opts) {
    // online: guests who have left since the last match are dropped, so the CPU plays for them
    if (opts.online) opts = Object.assign({}, opts, { ctrls: opts.ctrls.filter(c => !c.dev.gone) });
    DEMO = null;
    M = new Match(Object.assign({ minutes: SETTINGS.minutes, onEnd: (res, m) => { setTimeout(() => { if (M === m) { this.lastMatch = m; this.paused = true; m.banner = null; m.toast = null; Sfx.silence(); this.show('result'); this.prize(m); } }, 600); } }, opts));
    M.opts = opts; View.snap = true; acc = 0; this.paused = false;
    if (M.ctrls.some(c => c.dev.type !== 'net') && opts.online && SETTINGS.helpSeen < 3) { M.helpCard = 9; SETTINGS.helpSeen++; saveSettings(); }
    if (opts.online && Online.role === 'host') Online.broadcastStart(M);
    this.hide();
  },
  // a win over the CPU by people who are all on one side
  prize(m) { const w = m.result.winner, c = m.ctrls; if (w < 0 || !c.length || m.online || m.mode === 'training' || c.some(q => q.side !== w)) return; const d = SETTINGS.difficulty; Pass.award('sevens-rush', d + 1, `Beat the ${DIFFS[d]} CPU`); },
  ensureDemo() {
    if (DEMO) return;
    const a = Math.floor(Math.random() * TEAMS.length); let b = (a + 1 + Math.floor(Math.random() * (TEAMS.length - 1))) % TEAMS.length;
    DEMO = new Match({ home: a, away: b, ctrls: [], mode: 'demo', minutes: 60, polls: false });
    View.snap = true; View.still = false;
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
    portrait(g, L, ros.num);
    View.cosT = sv[0];
  });
}

// ---------------- touch controls
// the stick is floating: it appears under the thumb anywhere in the left 46% of the touch area
// the 15% dead zone is radial, and the output is rescaled so it still starts at 0
const TB = {};
let stickId = null;
const TOUCH_LABELS = { play: { pass: 'Pass', shoot: 'Shoot', lob: 'Lob' }, tackle: { pass: 'Tackle', shoot: 'Slide', lob: 'Lob' }, keeper: { pass: 'Throw', shoot: 'Shoot', lob: 'Kick' } };
// the buttons name what they do right now: tackle and slide without the ball, throw and kick when the keeper holds it
function touchLabels(m) {
  const c = m.ctrls.find(c => c.dev.type === 'touch'), p = c && c.player, b = m.ball;
  const L = TOUCH_LABELS[!p || m.phase !== 'play' ? 'play' : b.held && b.held.gk && b.held.team === p.team ? 'keeper' : b.owner && b.owner.team === p.team ? 'play' : 'tackle'];
  for (const k in L) if (TB[k].textContent !== L[k]) TB[k].textContent = L[k];
}
// a menu or the pause button can appear under a held thumb: the release never arrives
function releaseTouch(stickOnly) {
  stickId = null; $('#ring').style.cssText = ''; $('#knob').style.transform = ''; Touch.x = Touch.y = 0;
  if (stickOnly) return;
  for (const k in Touch.b) Touch.b[k] = 0;
  document.querySelectorAll('#touch .down').forEach(b => b.classList.remove('down'));
}
function setupTouch() {
  const zone = $('#stick'), ring = $('#ring'), knob = $('#knob');
  let ox = 0, oy = 0, R = 1;
  zone.addEventListener('pointerdown', e => {
    stickId = e.pointerId; zone.setPointerCapture(stickId);
    const z = zone.getBoundingClientRect(), s = ring.offsetWidth;
    ox = clamp(e.clientX, z.left + s / 2, z.right - s / 2); oy = clamp(e.clientY, z.top + s / 2, z.bottom - s / 2);
    ring.style.left = ox - z.left - s / 2 + 'px'; ring.style.top = oy - z.top - s / 2 + 'px'; ring.style.bottom = 'auto';
    R = s * 0.38; mv(e);
  });
  const mv = e => {
    if (e.pointerId !== stickId) return;
    const dx = e.clientX - ox, dy = e.clientY - oy, l = Math.hypot(dx, dy) || 1, len = Math.min(l, R), m = clamp((len - 0.15 * R) / (0.85 * R), 0, 1);
    knob.style.transform = `translate(${dx / l * len}px,${dy / l * len}px)`;
    Touch.x = dx / l * m; Touch.y = dy / l * m;
  };
  zone.addEventListener('pointermove', mv);
  const up = e => { if (e.pointerId === stickId) releaseTouch(true); };
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
  $('#touch').querySelectorAll('[data-b]').forEach(b => {
    const k = b.dataset.b; TB[k] = b;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); Touch.b[k] = 1; b.classList.add('down'); Sfx.unlock(); });
    const rel = () => { Touch.b[k] = 0; b.classList.remove('down'); };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
  });
  $('#pausebtn').addEventListener('click', () => UI.pause());
}

// ---------------- main loop
let perfAcc = 0, perfN = 0, perfT = 0, idleTimer = 0;
function frame(now) {
  // a still picture behind a menu with no input for 1.5 s gets frames from a 66 ms timer (about 15 a second), as Loop in shared/core.js
  // a hidden page keeps requestAnimationFrame, which sends it nothing. The next frame is booked first, so a frame that throws keeps the loop
  idleTimer = 0;
  if (View.still && !document.hidden && performance.now() - lastInputAt > 1500) idleTimer = setTimeout(() => frame(performance.now()), 66);
  else requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1); last = now; if (Coach.open) return;
  pollPads();
  const g = M || DEMO;
  let alpha = 1;
  // a phone held upright cannot play: the match waits behind the rotate prompt
  const needRot = !!M && isTouch && innerHeight > innerWidth && !UI.screen;
  // behind a menu the pitch is a still picture with a light blur: the demo match (never ticked) or a paused offline match
  // it is drawn once, then again only after setCamera (resize or camera setting), ensureDemo or the page font loading
  // tests pause with UI.paused and no menu, and still need touchLabels and the HUD, so a paused match counts only under a menu
  const show = UI.screen === 'title' && g === DEMO && performance.now() - lastInputAt < 26000; if (show) { View.still = false; acc += dt; let n = 0; while (acc >= STEP && n < 14) { g.tick(); acc -= STEP; n++; } if (n >= 14) acc = 0; alpha = acc / STEP; }
  const still = (g === DEMO && !show) || (UI.paused && !!UI.screen && !g.mirror && !g.online);
  if (g && !(still && View.still)) {
    View.still = still;
    // an online guest never ticks its match: the host's snapshots pose it (online.js)
    if (g.mirror) alpha = Online.guestStep(g, dt);
    else if (g === M && !UI.paused && !needRot) {
      if (g.phase === 'replay') g.replayStep(dt);
      else {
        let ts = SPEEDS[SETTINGS.speed][1];
        if (g.slowmo > 0) { g.slowmo -= dt; ts *= 0.3; }
        acc += dt * ts;
        let n = 0; while (acc >= STEP && n < 14) { g.tick(); acc -= STEP; n++; }
        if (n >= 14) acc = 0;
        alpha = acc / STEP;
      }
    }
    if (g === M && g.online) Online.hostStep(g, dt);
    updateCamera(g, dt, alpha);
    drawWorld(g, alpha, dt);
    if (g === M) { drawHUD(g, dt); touchLabels(g); }
    // browsers without a canvas filter skip the blur and keep the sharp picture
    if (still && UI.screen !== 'title') { const c = View.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${2 * View.dpr}px)`; c.drawImage(View.cv, 0, 0); c.restore(); }
    const rot = $('#rotate'); if (rot.hidden === needRot) rot.hidden = !needRot;
    if (g === M) { const pb = $('#pausebtn'); const hideP = g.phase === 'replay' || !!UI.screen; if (pb.hidden !== hideP) pb.hidden = hideP; }
    if (g === M && g.wantPause) { g.wantPause = false; UI.pause(); }
  }
  Post.tick(dt);
  if (Online.role === 'host') Online.hostTick(dt);
  UI.update(dt);
  if (UI.screen && document.querySelector('canvas.kit:not([data-drawn])')) { drawKits(); document.querySelectorAll('canvas.kit').forEach(c => c.dataset.drawn = 1); }
  // adaptive resolution, measured only while the picture moves: a still picture's frames come from the 66 ms idle timer
  if (View.still) { perfAcc = 0; perfN = 0; perfT = 0; return; }
  perfAcc += dt; perfN++; perfT += dt;
  if (perfT > 2.5) {
    const avg = perfAcc / perfN;
    if (avg > 0.024 && View.res > 0.55) { View.res = Math.max(0.55, View.res - 0.15); resize(); }
    else if (avg < 0.0135 && View.res < 1) { View.res = Math.min(1, View.res + 0.1); resize(); }
    perfAcc = 0; perfN = 0; perfT = 0;
  }
}
window.addEventListener('gamepadconnected', () => { pollPads(); if (UI.screen === 'main') UI.show('main'); });
// a hidden page gets no frames, so the loop is already idle: pause the match and suspend the audio too
document.addEventListener('visibilitychange', () => { if (document.hidden && M && !UI.screen) UI.pause(); Sfx.hold(document.hidden); });

addEventListener('keydown', e => { if (UI.capture && !e.repeat) UI.onCapture(e); }, true);
// a key or a tap ends an idle timer at once and gives full-rate frames for 1.5 s. Gamepad input sets lastInputAt in Device.poll
const wake = () => { lastInputAt = performance.now(); if (idleTimer) { clearTimeout(idleTimer); idleTimer = 0; requestAnimationFrame(frame); } };
addEventListener('keydown', wake, true); addEventListener('pointerdown', wake, true);
Object.assign(UI, Online.ui);
function boot() {
  try { const s = JSON.parse(localStorage.getItem('sevensrush.sel') || 'null'); if (s && TEAMS[s.home] && TEAMS[s.away] && s.home !== s.away) { UI.sel.home = s.home; UI.sel.away = s.away; Object.assign(UI.assign, s.assign || {}); if (s.forms) UI.sel.forms = s.forms; } } catch (e) { }
  initView($('#game')); Post.start($('#game')); Coach.keys = r => { const a = { a: 'pass', b: 'shoot', x: 'lob', hold: 'sprint', l: 'swit' }[r]; return a ? keyFor(Devices[0], a) : null; };
  setupTouch();
  UI.ensureDemo();
  UI.show('title');
  $('#menu').addEventListener('pointerdown', () => Sfx.unlock());
  requestAnimationFrame(frame);
  window.__game = { get M() { return M; }, get DEMO() { return DEMO; }, UI, View, SETTINGS, Online, Net: typeof Net === 'object' ? Net : null };
}
boot();
