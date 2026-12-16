// online.js: Starlight Lanes between devices. One device hosts and runs the game (physics, scoring, CPU bowlers)
// Guests mirror it from the host's messages, and aim and bowl their own turns. Transport: Net, from shared/net.js
// Host to guests: st (state, reliable, on every phase change), aim (the bowler's line, fast, 30 a second), ln (ball and pins, fast, 30 a second while they move), hello, lobby
// Guests to host: aim (their own line while it is their turn, fast) and throw (reliable)

const ST_CODE = { up: 0, wobble: 1, fall: 2, down: 3, gone: 4 }, ST_NAME = ['up', 'wobble', 'fall', 'down', 'gone'];
const r3 = v => Math.round(v * 1000) / 1000;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const Online = {
  ev: [], snaps: [], rt: 0, sendT: 0, aimT: 0, hostPaused: false, lastGid: -1, hostNm: 'Host', flash: '',
  guests: [],        // host: [{id, name}] in the order they joined
  cpu: [4, 4, 4],    // host: extra CPU bowlers (SLOT_KINDS index, 4 is off)
  inv: null,         // host: the open invite {id, code, reply, err, busy}
  jn: { code: '', reply: '', err: '', busy: false, open: false }, // guest: the join steps
  name: load('name', ''),

  init() {
    Net.on('peer', (id, name) => {
      if (Net.role !== 'host') return;
      const nm = (name || 'Guest').trim() || 'Guest';
      this.guests.push({ id, name: nm });
      if (this.inv) this.inv = null;
      Net.send({ t: 'hello', name: this.myName() }, { to: id });
      if (Game.players.length) { Game.notice = { text: nm + ' is watching', t: 3 }; this.pushState(); }
      this.refresh('lobby');
    });
    Net.on('open', () => { this.jn.open = true; this.refresh('joinscr'); });
    Net.on('fail', () => { if (Net.role === 'guest') { this.jn.err = 'Could not connect. Check the codes, or try on the same Wi-Fi'; this.refresh('joinscr'); } else if (this.inv) { this.inv.err = 'Could not connect to that player. Make a new invite'; this.refresh('lobby'); } });
    Net.on('leave', id => Net.role === 'guest' || id === 'h' ? this.hostGone() : this.guestGone(id));
    Net.on('msg', (m, from) => Net.role === 'host' ? this.hostRecv(m, from) : this.guestRecv(m));
    // keep typed text when a menu redraws
    UI.el.addEventListener('input', e => {
      const f = e.target.dataset && e.target.dataset.f; if (!f) return;
      if (f === 'name') { this.name = e.target.value.slice(0, 16); save('name', this.name); }
      else if (f === 'reply' && this.inv) this.inv.reply = e.target.value;
      else if (f === 'jcode') this.jn.code = e.target.value;
    });
    Object.assign(UI, this.screens);
  },
  myName() { return (this.name || '').trim() || (Net.role === 'guest' ? 'Guest' : 'Host'); },
  hostName() { return Net.role === 'host' ? this.myName() : this.hostNm; },
  refresh(screen) { if (UI.screen === screen) { const sel = UI.sel; UI.el.innerHTML = UI['render_' + screen](); UI.sel = Math.min(sel, UI.items().length - 1); UI.focus(); } },
  chCpu(j, d) { const n = SLOT_KINDS.length; let v = this.cpu[j]; do { v = (v + d + n) % n; } while (v === 0); this.cpu[j] = v; },
  async copy(text, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { }
    if (!ok) { const ta = UI.el.querySelector('[data-copy]'); if (ta) { ta.focus(); ta.select(); try { ok = document.execCommand('copy'); } catch (e) { } } }
    if (btn) { btn.querySelector('b').textContent = ok ? 'Copied' : 'Select and copy it'; }
  },

  // ---------- host
  pushState() {
    if (Net.role !== 'host') return;
    const G = Game;
    Net.send({
      t: 'st', gid: G.gid, ph: G.phase, cur: G.cur, ps: UI.paused ? 1 : 0, msg: G.msg,
      pl: G.players.map(p => ({ n: p.name, c: p.color, cpu: p.cpu, rid: p.rid, r: p.rolls, sk: p.streak })),
      rk: G.lane.standing().map(s => s ? 1 : 0).join(''),
    });
  },
  hostTick(dt) {
    const G = Game, ph = G.phase, P = G.P;
    if ((this.sendT += dt) < 1 / 30 || !Net.count) return;
    this.sendT = 0;
    if (P && (AIMING.has(ph) || ph === 'cpu')) Net.send({ t: 'aim', ph, y0: r3(P.y0), ang: r3(P.ang * 100) / 100, spin: r3(P.spin), pw: r3(G.power), mt: r3(G.meterT) }, { fast: true });
    else if (ph === 'roll' || ph === 'settle' || ph === 'result') Net.send(this.snap(), { fast: true });
  },
  snap() {
    const L_ = Game.lane, b = L_.ball, ev = this.ev; this.ev = [];
    return {
      t: 'ln', lt: Math.round(L_.t * 1e4) / 1e4, ev,
      b: b ? [r3(b.x), r3(b.y), r3(b.z), Math.round(b.rot * 100) / 100, b.gutter, b.done ? 1 : 0, Math.round(Math.hypot(b.vx, b.vy) * 100) / 100] : 0,
      p: L_.pins.map(p => [ST_CODE[p.state], r3(p.x), r3(p.y), r3(p.tilt), r3(p.dx), r3(p.dy), r3(p.wob), r3(p.z)]),
    };
  },
  hostRecv(m, from) {
    const G = Game, P = G.P;
    if (!P || P.rid !== from || !AIMING.has(G.phase) || UI.paused) return;
    const num = (v, a, b) => clamp(+v || 0, a, b);
    if (m.t === 'aim') {
      P.y0 = num(m.y0, -0.42, 0.42); P.ang = num(m.ang, -0.075, 0.075); P.spin = num(m.spin, -1, 1);
      G.power = num(m.pw, 0, 1); G.meterT = num(m.mt, -1, 99);
      if (AIMING.has(m.ph) && m.ph !== G.phase) { G.go(m.ph); G.meterT = num(m.mt, -1, 99); }
    } else if (m.t === 'throw') {
      P.y0 = num(m.y0, -0.42, 0.42); P.ang = num(m.ang, -0.075, 0.075); P.spin = num(m.spin, -1, 1);
      G.release(P.y0, P.ang, P.spin, num(m.pw, 0.05, 1));
    }
  },
  guestGone(id) {
    const g = this.guests.find(q => q.id === id);
    this.guests = this.guests.filter(q => q.id !== id);
    const G = Game, p = G.players.find(q => q.rid === id);
    if (p) {
      p.rid = ''; p.cpu = 1; p.name += ' (CPU)';
      G.notice = { text: `${g ? g.name : 'A player'} left. The CPU bowls for them`, t: 4 };
      if (G.P === p && AIMING.has(G.phase)) G.beginTurn(); else this.pushState();
    } else if (g && G.players.length) G.notice = { text: g.name + ' left', t: 3 };
    this.refresh('lobby');
  },
  start() {
    if (this.inv) { Net.cancelInvite(this.inv.id); this.inv = null; }
    const slots = [{ k: 0, i: 0, name: this.myName() }];
    this.guests.slice(0, 3).forEach((g, j) => slots.push({ k: 0, i: j + 1, rid: g.id, name: g.name }));
    this.cpu.forEach((k, j) => { if (k !== 4 && slots.length < 4) slots.push({ k, i: slots.length }); });
    Game.fast = false; Game.start(slots); UI.paused = false; UI.show(null);
  },
  restart() {
    const slots = Game.players.map(p => ({ k: p.cpu < 0 ? 0 : p.cpu + 1, i: COLORS.indexOf(p.color), rid: p.rid, name: p.name }));
    Game.fast = false; Game.start(slots); UI.paused = false; UI.show(null);
  },
  leave() { Net.close(); this.guests = []; this.inv = null; this.jn = { code: '', reply: '', err: '', busy: false, open: false }; this.hostPaused = false; this.snaps = []; this.lastGid = -1; },

  // ---------- guest
  sendThrow(P, pw) { Net.send({ t: 'throw', y0: P.y0, ang: P.ang, spin: P.spin, pw }); },
  guestRecv(m) {
    const G = Game;
    if (m.t === 'hello') { this.hostNm = String(m.name || 'Host').slice(0, 16); this.refresh('joinscr'); }
    else if (m.t === 'st') this.applyState(m);
    else if (m.t === 'aim') {
      const P = G.P; if (!P || mine(P)) return;
      P.y0 = +m.y0 || 0; P.ang = +m.ang || 0; P.spin = +m.spin || 0; G.power = +m.pw || 0; G.meterT = +m.mt || 0;
    } else if (m.t === 'ln') {
      const s = this.snaps;
      if (s.length && m.lt < s[s.length - 1].lt - 1e-6) { if (m.lt < s[s.length - 1].lt - 0.5) this.snaps = []; else return; }
      this.snaps.push(m); if (s.length > 90) s.splice(0, s.length - 60);
      if (!UI.paused) for (const [k, v] of m.ev || []) G.sound({ k: k === 'p' ? 'pin' : k === 'c' ? 'clack' : 'gutter', v });
    } else if (m.t === 'lobby') {
      G.players = []; G.phase = 'idle'; G.lane.rack(FULL); Sfx.roll(0); UI.paused = false; this.lastGid = -1; UI.show('joinscr');
    }
  },
  applyState(m) {
    const G = Game;
    const fresh = m.gid !== this.lastGid;
    if (fresh) { this.lastGid = m.gid; G.players = []; this.snaps = []; G.camX = -5.4; G.camZ = CAM_Z; G.msg = null; G.phase = ''; }
    G.players = m.pl.map((q, i) => Object.assign(G.players[i] || { y0: 0.14, ang: -0.012, spin: -0.45 }, { name: q.n, color: q.c, cpu: q.cpu, rid: q.rid || '', rolls: q.r, streak: q.sk }));
    // hide the menus once the players exist, so the touch buttons and pause button come up
    if (fresh && UI.screen) { UI.paused = false; UI.show(null); }
    const turn = G.cur !== m.cur; G.cur = m.cur;
    this.hostPaused = !!m.ps;
    const P = G.P;
    // while it is this device's turn, its own aiming steps lead: the host's echo of them arrives late
    const local = !turn && mine(P) && AIMING.has(G.phase) && AIMING.has(m.ph);
    if (!local && (turn || G.phase !== m.ph)) {
      const prev = G.phase;
      G.phase = m.ph; G.pt = 0; G.sent = false;
      if (m.ph === 'intro' || m.ph === 'sweep' || m.ph === 'pos' || m.ph === 'cpu') { G.lane.rack([...m.rk].map(c => c === '1')); this.snaps = []; if (m.ph === 'sweep') G.sweep(); }
      if (m.ph === 'pos' && mine(P)) { G.meterT = -1; G.power = 0; }
      if (m.ph === 'roll' && prev !== 'roll') Sfx.release();
      if (m.ph === 'result') { G.msg = m.msg; G.effects(m.msg); }
      if (m.ph === 'over') { Sfx.roll(0); UI.gameOver(); }
    }
    G.msg = m.msg;
  },
  guestUpdate(dt) {
    const G = Game, P = G.P;
    G.t += dt; G.pt += dt;
    if (!P) return;
    if (AIMING.has(G.phase) && mine(P)) {
      if (!this.hostPaused) G.aimInput(P, dt);
      if ((this.aimT += dt) >= 1 / 30 && !G.sent) { this.aimT = 0; Net.send({ t: 'aim', ph: G.phase, y0: P.y0, ang: P.ang, spin: P.spin, pw: G.power, mt: G.meterT }, { fast: true }); }
    }
    if (G.phase === 'sweep') G.sweep();
    if (G.phase === 'roll' || G.phase === 'settle' || G.phase === 'result') this.interp(dt);
    else Sfx.roll(0);
    G.camera(dt);
  },
  // draw the lane about 80 ms behind the newest snapshot, blending the two either side
  interp(dt) {
    const s = this.snaps; if (!s.length) return;
    const last = s[s.length - 1], target = last.lt - 0.08;
    this.rt = Math.abs(this.rt + dt - target) > 0.3 ? target : this.rt + dt + (target - this.rt - dt) * 0.1;
    let i = 0; while (i < s.length - 2 && s[i + 1].lt <= this.rt) i++;
    const a = s[i], b = s[Math.min(i + 1, s.length - 1)], k = b.lt > a.lt ? clamp((this.rt - a.lt) / (b.lt - a.lt), 0, 1) : 1;
    if (i > 2) s.splice(0, i - 2);
    const lane = Game.lane;
    if (b.b) {
      const A = a.b || b.b, B = b.b, ball = lane.ball || (lane.ball = {});
      Object.assign(ball, { x: lerp(A[0], B[0], k), y: lerp(A[1], B[1], k), z: lerp(A[2], B[2], k), rot: lerp(A[3], B[3], k), gutter: B[4], done: !!B[5], vx: B[6], vy: 0 });
      Sfx.roll(B[5] || UI.paused ? 0 : clamp(B[6] / 9, 0, 1), B[4]);
    } else lane.ball = null;
    lane.pins.forEach((p, j) => {
      const A = a.p[j], B = b.p[j];
      p.state = ST_NAME[B[0]]; p.x = lerp(A[1], B[1], k); p.y = lerp(A[2], B[2], k); p.tilt = lerp(A[3], B[3], k);
      p.dx = B[4]; p.dy = B[5]; p.wob = lerp(A[6], B[6], k); p.z = lerp(A[7], B[7], k);
    });
  },
  hostGone() {
    if (Net.role !== 'guest' && Net.role !== null) return;
    const was = Game.players.length || this.jn.open;
    this.leave();
    Game.players = []; Game.phase = 'idle'; Game.lane.rack(FULL); Sfx.roll(0); UI.paused = false;
    if (was) { this.flash = 'The host left the game'; UI.show('online'); }
  },

  // ---------- menus (merged into UI)
  screens: {
    act_online() { Online.flash = ''; this.show('online'); },
    render_online() {
      const f = Online.flash; Online.flash = '';
      if (!Net.supported()) return `<div class="side wide"><h2 class="hd">Online</h2><p class="foot">This browser cannot connect to other devices.</p><button data-i data-act="omain" class="go">Back</button></div>`;
      return `<div class="side wide"><h2 class="hd">Online</h2>
        ${f ? `<p class="flash">${esc(f)}</p>` : ''}
        <label class="fld"><span>Your name</span><input data-f="name" maxlength="16" autocomplete="off" placeholder="Bowler" value="${esc(Online.name)}"></label>
        <nav class="list"><button data-i data-act="host"><b>Host a game</b><small>Your device runs the game. Invite up to three friends</small></button>
        <button data-i data-act="join"><b>Join a game</b><small>Paste the invite code a friend sent you</small></button>
        <button data-i data-act="omain"><b>Back</b></button></nav>
        <p class="foot">Each friend joins with a code you swap by message, one each way. Devices on the same Wi-Fi connect most easily. Some mobile and office networks block direct links.</p></div>`;
    },
    back_online() { this.act_omain(); },
    act_omain() { if (Net.role) Online.leave(); this.show('main'); },
    act_host() { Net.host(); Online.guests = []; Online.inv = null; this.show('lobby'); },
    render_lobby() {
      const O = Online, rows = [`<div class="srow"><span><i class="dot" style="background:${COLORS[0]}"></i>${esc(O.myName())}</span><span class="val"><b>Host</b></span></div>`];
      O.guests.slice(0, 3).forEach((g, j) => rows.push(`<div class="srow"><span><i class="dot" style="background:${COLORS[j + 1]}"></i>${esc(g.name)}</span><span class="val"><small class="ping">${Math.round(Net.rtt(g.id))} ms</small><button class="arr" data-i data-act="kick" data-id="${g.id}" aria-label="Remove ${esc(g.name)}">×</button></span></div>`));
      const free = 4 - rows.length;
      O.cpu.slice(0, free).forEach((v, j) => rows.push(`<div class="srow" data-i data-k="cpu${j}"><span><i class="dot" style="background:${COLORS[rows.length]}"></i>Extra bowler</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${SLOT_KINDS[v]}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`));
      const I = O.inv;
      let inv = '';
      if (I && I.code) inv = `<div class="code"><p>1. Send this invite code to your friend</p><textarea readonly data-copy rows="3">${I.code}</textarea>
          <button data-i data-act="copy" class="small"><b>Copy invite</b></button>
          <p>2. Paste the reply code they send back</p><textarea data-f="reply" rows="3" placeholder="Reply code">${esc(I.reply || '')}</textarea>
          <button data-i data-act="accept" class="small"><b>${I.busy ? 'Connecting…' : 'Connect'}</b></button>${I.err ? `<p class="err">${esc(I.err)}</p>` : ''}</div>`;
      else if (I && I.err) inv = `<p class="err">${esc(I.err)}</p>`;
      const canInvite = O.guests.length + (I && I.code ? 1 : 0) < 3;
      return `<div class="side wide"><h2 class="hd">Host a game</h2><div class="list set">${rows.join('')}</div>
        ${inv}
        <nav class="list">${canInvite && !(I && I.code) ? `<button data-i data-act="invite"><b>${I && I.busy ? 'Making an invite…' : 'Invite a player'}</b><small>Makes a code for one friend</small></button>` : ''}
        <button data-i data-act="ostart" class="go"><b>Start game</b></button>
        <button data-i data-act="omain"><b>Close</b></button></nav></div>`;
    },
    back_lobby() { this.act_omain(); },
    async act_invite() {
      if (Online.inv && Online.inv.busy) return;
      Online.inv = { busy: true }; Online.refresh('lobby');
      try { const r = await Net.invite(); Online.inv = { id: r.id, code: r.code, reply: '' }; }
      catch (e) { Online.inv = { err: e.message }; }
      Online.refresh('lobby');
    },
    act_copy(btn) { const ta = this.el.querySelector('[data-copy]'); if (ta) Online.copy(ta.value, btn); },
    async act_accept() {
      const I = Online.inv; if (!I || I.busy) return;
      I.busy = true; I.err = ''; Online.refresh('lobby');
      try { await Net.accept(I.reply); } catch (e) { I.err = e.message; I.busy = false; Online.refresh('lobby'); }
    },
    act_kick(btn) { Net.kick(btn.dataset.id); },
    act_ostart() { Online.start(); },
    // back to the lobby from the result screen: guests wait there too
    act_lobby() { Net.send({ t: 'lobby' }); Game.players = []; Game.phase = 'idle'; Game.lane.rack(FULL); this.paused = false; this.show('lobby'); },
    act_join() { Online.jn = { code: '', reply: '', err: '', busy: false, open: false }; this.show('joinscr'); },
    render_joinscr() {
      const J = Online.jn;
      let body;
      if (J.open) body = `<p class="ok">Connected to ${esc(Online.hostNm)}. Waiting for them to start the game.</p>`;
      else if (J.reply) body = `<div class="code"><p>Send this reply code back to the host</p><textarea readonly data-copy rows="3">${J.reply}</textarea>
          <button data-i data-act="copy" class="small"><b>Copy reply</b></button><p class="wait">Waiting for the host to connect…</p></div>`;
      else body = `<div class="code"><p>Paste the invite code from the host</p><textarea data-f="jcode" rows="3" placeholder="Invite code">${esc(J.code)}</textarea>
          <button data-i data-act="mkreply" class="small"><b>${J.busy ? 'Working…' : 'Make my reply'}</b></button></div>`;
      return `<div class="side wide"><h2 class="hd">Join a game</h2>${body}${J.err ? `<p class="err">${esc(J.err)}</p>` : ''}
        <nav class="list"><button data-i data-act="omain"><b>Leave</b></button></nav></div>`;
    },
    back_joinscr() { this.act_omain(); },
    async act_mkreply() {
      const J = Online.jn; if (J.busy) return;
      J.busy = true; J.err = ''; Online.refresh('joinscr');
      try { J.reply = await Net.join(J.code, Online.myName()); } catch (e) { J.err = e.message; }
      J.busy = false; Online.refresh('joinscr');
    },
  },
};

boot();
