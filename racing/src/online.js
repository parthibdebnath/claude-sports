// online.js: Apex Circuit between devices. One device hosts and runs the race (physics, laps, collisions, CPU drivers)
// Guests send their controls and draw the race from the host's snapshots, about 80 ms behind. Transport: Net, from shared/net.js
// Host to guests: hello, go (a race starts), s (every car, fast, 30 a second), lap (to the guest whose car completed a lap), over, note, lobby
// Guests to host: in (controls and a reset counter, fast, 30 a second). Every message except hello and lobby carries the race number g

const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const SNAP_HZ = 30, INTERP_DELAY = 0.08, QUIET_MS = 500, STALE_MS = 1000;

const Online = {
  guests: [],        // host: [{id, name, rs (last reset counter seen), seen (time of the last controls)}] in the order they joined
  inv: null,         // host: the room {code}, or {busy} while it opens, or {err}
  jn: { code: '', err: '', busy: false, open: false },   // guest: the join form
  name: load('name', ''), hostNm: 'Host', flash: '',
  gid: 0,            // the race number. Messages about another race are ignored
  sendT: 0, rs: 0, snaps: [], rt: 0, lastSnap: 0, hostPaused: false,

  init() {
    Net.cfg.app = 'racing';
    Net.on('peer', (id, name) => {
      if (Net.role !== 'host') return;
      const nm = (String(name || '').trim() || 'Guest').slice(0, 16);
      this.guests.push({ id, name: nm, rs: 0, seen: 0 });
      Net.send({ t: 'hello', name: this.myName() }, { to: id });
      if (Game.race) Game.notice = { text: nm + ' joined and races from the next start', t: 4 };
      this.refresh('lobby');
    });
    Net.on('open', () => { this.jn.open = true; this.refresh('joinscr'); });
    Net.on('leave', id => Net.role === 'guest' || id === 'h' ? this.hostGone() : this.guestGone(id));
    Net.on('msg', (m, from) => { if (!m || typeof m !== 'object') return; if (Net.role === 'host') this.hostRecv(m, from); else if (Net.role === 'guest') this.guestRecv(m); });
    // keep typed text when a menu redraws, and let Enter in the code field join
    UI.el.addEventListener('input', e => {
      const f = e.target.dataset && e.target.dataset.f; if (!f) return;
      if (f === 'name') { this.name = e.target.value.slice(0, 16); save('name', this.name); }
      else if (f === 'jcode') this.jn.code = e.target.value;
    });
    UI.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.f === 'jcode') UI.act_jgo(); });
    Object.assign(UI, this.screens);
  },
  myName() { return (this.name || '').trim().slice(0, 16) || (Net.role === 'guest' ? 'Guest' : 'Host'); },
  refresh(screen) { if (UI.screen === screen) { const sel = UI.sel; UI.el.innerHTML = UI['render_' + screen](); UI.sel = Math.max(0, Math.min(sel, UI.items().length - 1)); UI.focus(); } },
  // the car a guest drives in the current race, while a person drives it
  carOf(id) { const R = Game.race; if (R) for (const c of R.cars) if (c.human && c.rid === id) return c; return null; },
  // called by frame() every frame of an online race, behind menus too
  update(dt) {
    if (Net.role === 'guest') { this.guestTick(dt); if (!UI.screen) Game.update(dt); }
    else { if (!UI.screen) Game.update(dt); this.hostTick(dt); }
  },

  // ---------- host
  // a race with the host in car 0 and each guest (up to three) in the next cars. CPU drivers fill the rest
  start() {
    const S = UI.setup, seed = ((Math.random() * 1e9) | 0) || 1, gs = this.guests.slice(0, 3), now = performance.now();
    const names = [this.myName()].concat(gs.map(g => g.name)), rids = [''].concat(gs.map(g => g.id));
    for (const g of gs) { g.rs = 0; g.seen = now; }
    this.gid++; this.sendT = 0;
    Net.send({ t: 'go', g: this.gid, trk: S.track, laps: S.laps, lv: S.level, seed, n: names, rid: rids });
    Game.start(S, { names, rids, me: '', seed });
    UI.paused = false; Input.clear(); UI.show(null);
  },
  hostTick(dt) {
    const R = Game.race, now = performance.now();
    // a guest that has gone quiet (a hidden page or a stalled link) lets go of its controls
    for (const g of this.guests) if (now - g.seen > QUIET_MS) { const c = this.carOf(g.id); if (c) c.in.st = c.in.th = c.in.br = 0; }
    if ((this.sendT += dt) < 1 / SNAP_HZ || !Net.count) return;
    this.sendT = 0;
    // per car: x, y, heading, vx, vy, forward speed, slip, surface, brake, checkpoints, place, finish time, best lap, stuck time, hardest hit
    Net.send({
      t: 's', g: this.gid, rt: r3(R.t), p: UI.paused ? 1 : 0,
      c: R.cars.map(c => { const h = c.hitMax; c.hitMax = 0; return [r2(c.x), r2(c.y), r3(c.a), r2(c.vx), r2(c.vy), r1(c.fwd), r1(c.slip), c.surf, r2(c.in.br), c.cpn, c.place, r3(c.fin), c.best < Infinity ? r3(c.best) : 0, r1(c.stuckT), r1(h)]; }),
    }, { fast: true });
  },
  // controls from a guest: only for its own car in the current race, clamped. A changed reset counter is one press of reset
  hostRecv(m, from) {
    if (m.t !== 'in' || m.g !== this.gid) return;
    const g = this.guests.find(q => q.id === from), c = this.carOf(from), R = Game.race;
    if (!g || !c) return;
    const num = (v, a, b) => clamp(+v || 0, a, b);
    c.in.st = num(m.st, -1, 1); c.in.th = num(m.th, 0, 1); c.in.br = num(m.br, 0, 1); g.seen = performance.now();
    const rs = m.rs | 0;
    if (rs !== g.rs) { g.rs = rs; if (R.phase === 'race' && !c.fin && !UI.paused) R.reset(c); }
  },
  // a guest's car completed a lap or finished (from Game.event)
  lap(c, e, place) { Net.send({ t: 'lap', g: this.gid, k: e.k, time: r3(e.time), n: lapsDone(c, Game.race.T), place }, { to: c.rid }); },
  // the final order, from UI.finish. Per car: place, finish time (0 for none), best lap (0 for none), name
  over() { const R = Game.race; Net.send({ t: 'over', g: this.gid, c: R.cars.map(c => [c.place, r3(c.fin), c.best < Infinity ? r3(c.best) : 0, c.name]) }); },
  // a guest dropped: a CPU driver takes over its car for the rest of the race
  guestGone(id) {
    const g = this.guests.find(q => q.id === id), c = this.carOf(id);
    this.guests = this.guests.filter(q => q.id !== id);
    if (c) {
      c.human = false; c.rid = ''; c.name += ' (CPU)';
      const text = (g ? g.name : 'A driver') + ' left. The CPU drives for them';
      Game.notice = { text, t: 4 }; Net.send({ t: 'note', g: this.gid, text });
    }
    this.refresh('lobby');
  },
  leave() { Net.close(); this.guests = []; this.inv = null; this.jn = { code: '', err: '', busy: false, open: false }; this.snaps = []; this.hostPaused = false; Game.hold = ''; },

  // ---------- guest
  guestRecv(m) {
    const R = Game.race;
    if (m.t === 'hello') { this.hostNm = String(m.name || 'Host').slice(0, 16); this.refresh('joinscr'); }
    else if (m.t === 'go') this.begin(m);
    else if (m.t === 'lobby') { Sfx.silence(); Game.startDemo(UI.setup.track); UI.paused = false; this.jn.open = true; UI.show('joinscr'); }
    else if (!R || m.g !== this.gid) return;
    else if (m.t === 's') this.snap(m);
    else if (m.t === 'lap') Game.event({ k: m.k === 'finish' ? 'finish' : 'lap', car: R.human, time: +m.time || 0, n: m.n | 0, place: m.place | 0 });
    else if (m.t === 'note') Game.notice = { text: String(m.text || '').slice(0, 80), t: 4 };
    else if (m.t === 'over' && Array.isArray(m.c)) {
      m.c.forEach((q, k) => { const c = R.cars[k]; if (!c || !Array.isArray(q)) return; c.place = q[0] | 0; c.fin = +q[1] || 0; c.best = +q[2] || Infinity; c.name = String(q[3] || c.name).slice(0, 24); });
      R.order.sort((a, b) => a.place - b.place); R.done = true; R.phase = 'over';
      UI.paused = false; Sfx.silence(); UI.show('result');
    }
  },
  // a race starts: build the same grid as the host, with this device's car as the one it drives
  begin(m) {
    const names = Array.isArray(m.n) ? m.n.slice(0, HUMAN_SLOTS.length).map(s => String(s).slice(0, 16)) : [], rids = Array.isArray(m.rid) ? m.rid.map(String) : [];
    if (!names.length || !rids.slice(0, names.length).includes(Net.id)) return;
    const S = { track: clamp(m.trk | 0, 0, TRACKS.length - 1), laps: clamp(m.laps | 0, 0, LAP_OPTS.length - 1), level: clamp(m.lv | 0, 0, LEVELS.length - 1) };
    this.gid = m.g; this.snaps = []; this.rt = -COUNT; this.rs = 0; this.sendT = 0; this.hostPaused = false; this.lastSnap = performance.now();
    Game.start(S, { names, rids, me: Net.id, seed: (m.seed | 0) || 1 });
    UI.paused = false; Input.clear(); UI.show(null); Loop.poke();
  },
  snap(m) {
    if (!Array.isArray(m.c) || typeof m.rt !== 'number') return;
    const s = this.snaps, last = s[s.length - 1];
    if (last && m.rt < last.rt) return;   // an older snapshot that arrived late
    s.push(m); if (s.length > 90) s.splice(0, s.length - 60);
    this.hostPaused = !!m.p; this.lastSnap = performance.now();
    const R = Game.race, q = m.c[R.cars.indexOf(R.human)];
    if (q && q[14] > 2 && !UI.screen) Sfx.thud(q[14]);
  },
  // send this device's controls, then place every car from the snapshots
  guestTick(dt) {
    const R = Game.race, P = R.human;
    if (UI.screen) P.in.st = P.in.th = P.in.br = 0;
    else { playerInput(P.in); if (Input.pr('reset') || Input.pr('reset2')) this.rs++; }
    if ((this.sendT += dt) >= 1 / SNAP_HZ) { this.sendT = 0; Net.send({ t: 'in', g: this.gid, st: r2(P.in.st), th: r2(P.in.th), br: r2(P.in.br), rs: this.rs }, { fast: true }); }
    this.interp(dt);
    const stale = performance.now() - this.lastSnap > STALE_MS;
    Game.hold = this.hostPaused ? this.hostNm + ' paused the race' : stale ? 'Waiting for ' + this.hostNm : '';
  },
  // draw the race INTERP_DELAY behind the newest snapshot, blending the two either side
  // the cars' previous pose (ox, oy, oa) is set to the same values, so drawView's step blending has no effect here
  interp(dt) {
    const s = this.snaps; if (!s.length) return;
    const last = s[s.length - 1], target = last.rt - INTERP_DELAY;
    this.rt = Math.abs(this.rt + dt - target) > 0.3 ? target : this.rt + dt + (target - this.rt - dt) * 0.1;
    let i = 0; while (i < s.length - 2 && s[i + 1].rt <= this.rt) i++;
    const a = s[i], b = s[Math.min(i + 1, s.length - 1)], k = b.rt > a.rt ? clamp((this.rt - a.rt) / (b.rt - a.rt), 0, 1) : 1;
    if (i > 2) s.splice(0, i - 2);
    const R = Game.race, cars = R.cars;
    R.t = this.rt; R.phase = this.rt < 0 ? 'count' : 'race';
    for (let j = 0; j < cars.length; j++) {
      const A = a.c[j], B = b.c[j], c = cars[j]; if (!A || !B) continue;
      c.x = c.ox = lerp(A[0], B[0], k); c.y = c.oy = lerp(A[1], B[1], k); c.a = c.oa = A[2] + wrapPI(B[2] - A[2]) * k;
      c.vx = B[3]; c.vy = B[4]; c.fwd = B[5]; c.slip = B[6]; c.surf = B[7]; if (!c.local) c.in.br = B[8];
      c.cpn = B[9]; c.place = B[10]; c.fin = B[11]; c.best = B[12] || Infinity; c.stuckT = B[13];
    }
    // its own car's place on the track, for the wrong-way warning (refresh also sets its speed)
    R.human.refresh(R.T);
    for (const c of cars) if (c !== R.human) c.speed = Math.hypot(c.vx, c.vy);
  },
  // the host closed the race, left or removed this device
  hostGone() {
    if (Net.role === 'host') return;
    const was = !!Game.race || this.jn.open;
    this.leave();
    if (!was) return;
    UI.paused = false; Sfx.silence(); Game.startDemo(UI.setup.track); this.flash = 'The host left the race'; UI.show('main');
  },

  // ---------- menus (merged into UI)
  screens: {
    // open a room on the trackers. Friends join with its code until the host closes the lobby
    async act_host() {
      Online.guests = []; Online.inv = Net.supported() ? { busy: true } : { err: 'This browser cannot connect to other devices' }; this.show('lobby');
      if (!Net.supported()) return;
      try { const code = await Net.host(); if (Net.role === 'host') Online.inv = { code }; }
      catch (e) { if (Online.inv) Online.inv = { err: e.message }; }
      Online.refresh('lobby');
    },
    render_lobby() {
      const O = Online, S = this.setup, I = O.inv || {};
      const rows = [`<div class="srow"><span><i class="dot" style="background:${COLORS[0]}"></i>${esc(O.myName())}</span><span class="val"><b>Host</b></span></div>`];
      O.guests.slice(0, 3).forEach((g, j) => rows.push(`<div class="srow"><span><i class="dot" style="background:${COLORS[j + 1]}"></i>${esc(g.name)}</span><span class="val"><small class="ping">${Math.round(Net.rtt(g.id))} ms</small><button class="arr" data-i data-act="kick" data-id="${esc(g.id)}" aria-label="Remove ${esc(g.name)}">×</button></span></div>`));
      const set = [['track', 'Circuit', TRACKS[S.track].name], ['laps', 'Laps', LAP_OPTS[S.laps] + ' laps'], ['level', 'CPU drivers', LEVELS[S.level].name]];
      const inv = I.code ? `<div class="code"><p>Friends choose Join with code and enter this code${O.guests.length >= 3 ? '. The race is full' : ''}</p><p class="room">${esc(I.code.slice(0, 3) + ' ' + I.code.slice(3))}</p></div>`
        : I.busy ? '<p class="wait">Opening a room…</p>' : I.err ? `<p class="err">${esc(I.err)}</p>` : '';
      return `<div class="side wide"><h2 class="hd">Host online race</h2>${inv}
        <label class="fld"><span>Your name</span><input data-f="name" maxlength="16" autocomplete="off" placeholder="Driver" value="${esc(O.name)}"></label>
        <div class="list set">${rows.join('')}${set.map(srow).join('')}</div>
        <nav class="list">${I.err && Net.supported() ? '<button data-i data-act="host"><b>Try again</b></button>' : ''}
        ${I.code ? '<button data-i data-act="ostart" class="go"><b>Start race</b></button>' : ''}
        <button data-i data-act="omain"><b>Close</b></button></nav>
        <p class="foot">CPU drivers fill the empty cars. Devices on the same Wi-Fi connect most easily. Some mobile and office networks block direct links.</p></div>`;
    },
    back_lobby() { this.act_omain(); },
    act_kick(btn) { Net.kick(btn.dataset.id); },
    act_ostart() { Online.start(); },
    act_omain() { if (Net.role) Online.leave(); this.show('main'); },
    // from the host's results: everyone goes back to waiting while the host changes the circuit
    act_lobby() { Net.send({ t: 'lobby' }); Sfx.silence(); Game.startDemo(this.setup.track); this.paused = false; this.show('lobby'); },
    act_join() { Online.jn = { code: '', err: '', busy: false, open: false }; this.show('joinscr'); },
    render_joinscr() {
      const J = Online.jn;
      if (!Net.supported()) return `<div class="side wide"><h2 class="hd">Join with code</h2><p class="err">This browser cannot connect to other devices</p><nav class="list"><button data-i data-act="omain"><b>Back</b></button></nav></div>`;
      const body = J.open ? `<p class="ok">Connected to ${esc(Online.hostNm)}. Waiting for them to start the race.</p>`
        : `<label class="fld"><span>Your name</span><input data-f="name" maxlength="16" autocomplete="off" placeholder="Driver" value="${esc(Online.name)}"></label>
          <div class="code"><p>The host's 6-digit code</p><input data-f="jcode" class="room" inputmode="numeric" maxlength="7" placeholder="000 000" autocomplete="off" spellcheck="false" value="${esc(J.code)}">
          <button data-i data-act="jgo" class="small"><b>${J.busy ? 'Joining…' : 'Join'}</b></button></div>`;
      return `<div class="side wide"><h2 class="hd">Join with code</h2>${body}${J.err ? `<p class="err">${esc(J.err)}</p>` : ''}
        <nav class="list"><button data-i data-act="omain"><b>Leave</b></button></nav></div>`;
    },
    back_joinscr() { this.act_omain(); },
    // resolves once linked. The 'open' event has already switched the screen to "Connected"
    async act_jgo() {
      const J = Online.jn; if (J.busy || J.open) return;
      J.busy = true; J.err = ''; Online.refresh('joinscr');
      try { await Net.join(J.code, Online.myName()); } catch (e) { J.err = e.message; }
      J.busy = false; Online.refresh('joinscr');
    },
  },
};

// boot() runs here, at the end of the last script
function boot() {
  initView(document.getElementById('game'));
  Input.init(); Touch.init(); UI.init(); Online.init();
  Game.startDemo(UI.setup.track);
  window.__race = { Game, UI, Online, Net, Race, Car, Track, TRACKS, getTrack, buildLine, cpAdvance, lapsDone, progOf, wrapHalf, LEVELS, CAR, STEP, COUNT, NCARS, SETTINGS, Input, Cam, playerInput };
  // a hidden page pauses a running race and its audio and runs nothing else. Online, a guest's car coasts meanwhile
  Loop.start({ frame, busy, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
