// ============================================================
//  SEVENS RUSH: online play over shared/net.js (host-authoritative)
// ============================================================
// The host runs the real Match. Each guest sends its controller state and draws a mirror Match
// that is never ticked: host snapshots (about 30 a second) overwrite it, drawn BUF_MS behind with
// interpolation. One-off things (sounds, banners, particles, goals) travel as timed events
// Message types (t): in (guest input), s (snapshot), fx (events), start, end, quit. See handoff.md
const SNAP_HZ = 30, IN_HZ = 60, BUF_MS = 100, PN = 15;
const SET_TYPES = ['kickoff', 'throw', 'corner', 'goalkick', 'free', 'pen'];
const POSES = [null, 'plane', 'knee'];
// sounds and match effects a guest replays. Crowd and chants are not here: guests make their own
const FX_SFX = ['kick', 'thud', 'bounce', 'post', 'catch_', 'whistle', 'card', 'roar', 'ooh', 'silence'];
const FX_M = ['burst', 'confetti', 'netHit'];
const r2 = v => Math.round((+v || 0) * 100) / 100;

const Online = {
  role: null,           // null, 'host' or 'guest'
  guests: new Map(),    // host: id -> { id, name, dev }
  inv: null,            // host: the invite on screen { id, code } or { busy } or { err }
  j: null,              // guest: lobby state { busy, reply, open, err, msg }
  mid: 0,               // match number: snapshots and events of an older match are ignored
  name: 'Player',
  ok() { return typeof Net === 'object' && Net.supported(); },
  get cap() { return this.role === 'host' && !!M && !!M.online; },

  // ---------------------------------------------------------- host
  startHosting() { Net.host(); this.role = 'host'; this.guests.clear(); this.inv = null; this.sent = []; },
  stopHosting() { if (this.role) Net.close(); this.role = null; this.guests.clear(); this.inv = null; },
  devs() { return this.role === 'host' ? [...this.guests.values()].map(g => g.dev) : []; },
  async invite() {
    if (this.inv && this.inv.id) Net.cancelInvite(this.inv.id);
    this.inv = { busy: true }; this.rerender('invite');
    try { const r = await Net.invite(); if (this.role === 'host') this.inv = { id: r.id, code: r.code }; else Net.cancelInvite(r.id); }
    catch (e) { this.inv = { err: e.message || 'Could not make an invite' }; }
    this.rerender('copy');
  },
  async accept() {
    const el = $('#rcode'), code = el ? el.value.trim() : '';
    if (!this.inv || !this.inv.code) return;
    if (!code) { this.status('Paste the reply code first', true); return; }
    this.status('Connecting…');
    try { await Net.accept(code); this.inv.msg = 'Connecting…'; }
    catch (e) { this.status(e.message || 'That code did not work', true); }
  },
  // a new match on the host: tell every guest what to build
  broadcastStart(m) {
    this.mid++; m.online = true; m.mid = this.mid; this.sacc = 1; this.fx = []; this.lastB = null; this.lastT = null; this.ng = 0; this.sent = [];
    m.ctrls.forEach((c, i) => { c.nid = i; if (c.dev.type === 'net') c.dev.seen = c.dev.remote.c.slice(); });
    const o = { home: m.teams[0].ti, away: m.teams[1].ti, forms: m.teams.map(t => FORMATIONS.indexOf(t.form)), minutes: m.halfLen / 30, offside: m.offOn, weather: m.weather, ctrls: m.ctrls.map(c => ({ side: c.team.side, who: c.dev.type === 'net' ? c.dev.gid : 'h' })) };
    Net.send({ t: 'start', mid: this.mid, o });
  },
  // called every frame while the host's online match exists, paused or not
  hostStep(m, dt) {
    if (m.result && !m.endSent) {
      m.endSent = true; const P = m.players;
      Net.send({ t: 'end', mid: m.mid, r: { score: m.result.score, pens: m.result.pens, winner: m.result.winner, potm: P.indexOf(m.result.potm) }, st: m.teams.map(t => t.stats), g: m.goals });
    }
    this.sacc += dt;
    if (this.sacc < 1 / SNAP_HZ) return;
    this.sacc = Math.min(this.sacc - 1 / SNAP_HZ, 1 / SNAP_HZ);
    const s = this.snap(m);
    // banners, toasts and goals are spotted by change, so every source in sim.js is covered
    if (m.banner !== this.lastB) { const b = m.banner; this.fx.push(b ? ['say', b.text, b.sub, b.col, b.dur, b.big, r2(b.t)] : ['say0']); this.lastB = b; }
    if (m.toast !== this.lastT) { const t = m.toast; this.fx.push(t ? ['toast', t.text, t.sub, t.col, t.dur, r2(t.t)] : ['toast0']); this.lastT = t; }
    while (this.ng < m.goals.length) this.fx.push(['goal', m.goals[this.ng++]]);
    if (this.fx.length) { Net.send({ t: 'fx', mid: m.mid, k: s.k, e: this.fx }); this.fx = []; }
    Net.send(s, { fast: true });
    this.sent.push(s); if (this.sent.length > 90) this.sent.shift();
  },
  snap(m) {
    const P = m.players, ix = p => p ? P.indexOf(p) : -1, b = m.ball, r = m.ref, st = m.set, pl = [];
    for (const p of P) pl.push(r2(p.x), r2(p.y), r2(p.z), r2(p.face), p.gone ? 10 : ST_CODE[p.state] || 0, r2(p.anim), r2(p.diveDir), r2(p.kickT),
      (p.off ? 1 : 0) | (p.gone ? 2 : 0) | (p.rgone ? 4 : 0) | (p.yellow ? 8 : 0), r2(p.st), Math.round((p.hurtT || 0) * 10) / 10, r2(p.charge), p.chargeK || '', Math.max(0, POSES.indexOf(p.pose || null)), r2(p.stamina));
    return {
      t: 's', mid: m.mid, k: Math.round(performance.now()), ph: m.phase, pt: r2(m.pt), c: r2(m.clock), h: m.half, am: m.addedMin, sc: [m.teams[0].score, m.teams[1].score],
      pz: UI.paused ? 1 : 0, ex: r2(m.excite), sh: r2(m.shake), fl: r2(m.flash), sco: ix(m.scorer),
      b: [r2(b.x), r2(b.y), r2(b.z), r2(b.rot), r2(b.vx), r2(b.vy), b.hot ? 1 : 0, ix(b.owner), ix(b.held)],
      r: [r2(r.x), r2(r.y), r2(r.anim), r2(r.face), r.card === 'Y' ? 1 : r.card === 'R' ? 2 : 0],
      st: st ? [SET_TYPES.indexOf(st.type), st.team.side, st.ready ? 1 : 0, ix(st.taker)] : 0,
      so: m.so ? [m.so.k, m.so.turn] : 0,
      ol: m.offLine ? [r2(m.offLine.x), r2(m.offLine.px), r2(m.offLine.py), r2(m.offLine.t)] : 0,
      cp: m.ctrls.map(c => [c.nid, ix(c.player)]), p: pl,
    };
  },
  // a guest's controller goes back to the CPU (guest left, or the host's match dropped it)
  dropCtrl(m, dev) {
    const c = m.ctrls.find(c => c.dev === dev); if (!c) return null;
    if (c.player && c.player.ctrl === c) c.player.ctrl = null;
    m.ctrls.splice(m.ctrls.indexOf(c), 1);
    const h = c.team.humans; if (h.indexOf(c) >= 0) h.splice(h.indexOf(c), 1);
    m.ndevs = m.ndevs.filter(d => d !== dev);
    return c;
  },
  guestJoined(id, name) {
    const nm = String(name || '').trim() || 'Guest ' + (this.guests.size + 1);
    const dev = new Device('net-' + id, 'net', nm); dev.gid = id;
    this.guests.set(id, { id, name: nm, dev });
    if (this.inv && this.inv.id === id) this.inv = null;
    UI.toastMsg(nm + ' joined');
    this.rerender('invite');
  },
  guestLeft(id) {
    const g = this.guests.get(id); if (!g) return;
    this.guests.delete(id); g.dev.gone = true;
    if (M && M.online && this.dropCtrl(M, g.dev)) M.toast = { text: g.name + ' left', sub: 'the CPU takes over', t: 0, dur: 3, col: '#ff5a4e' };
    UI.toastMsg(g.name + ' left' + (M && M.online ? ' · the CPU takes over' : ''));
    this.rerender();
  },
  hostIn(m, from) {
    const g = this.guests.get(from); if (!g || !(m.s > g.dev.seq)) return;
    const r = g.dev.remote; g.dev.seq = m.s;
    r.x = clamp(+m.x || 0, -1, 1); r.y = clamp(+m.y || 0, -1, 1); r.b = m.b | 0;
    if (Array.isArray(m.c)) r.c = m.c.slice(0, 6).map(v => v | 0);
  },

  // ---------------------------------------------------------- guest
  async join() {
    const code = ($('#jcode') || {}).value || '', nm = (($('#gname') || {}).value || '').trim().slice(0, 12);
    if (!code.trim()) { this.j = { err: 'Paste the invite code from the host first' }; return this.rerender('jreply'); }
    if (nm) { this.name = nm; try { localStorage.setItem('sevensrush.name', nm); } catch (e) { } }
    this.j = { busy: true }; this.rerender('jreply');
    try { const reply = await Net.join(code, this.name); this.role = 'guest'; this.j = { reply }; }
    catch (e) { this.role = null; this.j = { err: e.message || 'That code did not work' }; }
    this.rerender('copy');
  },
  leave() { if (this.role) Net.close(); this.role = null; this.j = null; this.bar(''); },
  me() {
    if (!this.mdev) { this.mdev = new Device('me', isTouch ? 'touch' : 'kbA', 'You'); this.cnt = [0, 0, 0, 0, 0, 0]; this.seq = 0; this.iacc = 0; }
    return this.mdev;
  },
  buildMirror(o, mid) {
    const me = this.me(); if (isTouch) touchDevice();
    const ctrls = o.ctrls.map((c, i) => ({ side: c.side, dev: c.who === Net.id ? me : new Device('ghost' + i, 'net', '') }));
    DEMO = null; Sfx.quiet = false;
    M = new Match({ home: o.home, away: o.away, forms: o.forms, minutes: o.minutes, offside: o.offside, weather: o.weather, ctrls, mode: 'exhibition', polls: false });
    M.mirror = true; M.mid = mid; M.banner = null; M.toast = null; M.ctrls.forEach((c, i) => c.nid = i);
    if (M.ctrls.some(c => c.dev === me) && SETTINGS.helpSeen < 3) { M.helpCard = 9; SETTINGS.helpSeen++; saveSettings(); }
    this.mid = mid; this.buf = []; this.fxq = []; this.off = null; this.lastAt = performance.now(); this.pz = 0;
    View.snap = true; UI.paused = false; UI.fromPause = false; UI.hide();
  },
  // merge every local controller into one: any keyboard, pad or the touch screen drives the guest's player
  pollMe(dt) {
    const me = this.me(), s = me.s, p = me.p;
    for (const b of BTN) { p[b] = s[b]; s[b] = 0; } p.x = s.x; p.y = s.y;
    let x = 0, y = 0, best = 0;
    for (const d of Devices) {
      d.poll(PADS, dt);
      if (d.type === 'pad' && !d.connected) continue;
      const l = Math.hypot(d.s.x, d.s.y); let any = l > 0;
      for (const b of NET_BTN) if (d.s[b]) { s[b] = 1; any = true; }
      if (l > best) { best = l; x = d.s.x; y = d.s.y; }
      // on-screen key hints follow whichever controller was used last
      if (any && me.type !== d.type) { me.type = d.type; me.pad = d.pad; }
    }
    s.x = x; s.y = y;
    for (const b of BTN) me.hold[b] = s[b] ? me.hold[b] + dt : 0;
    NET_BTN.forEach((b, i) => { if (me.pr(b)) this.cnt[i]++; });
  },
  sendIn(live) {
    const s = this.me().s; let b = 0;
    if (live) NET_BTN.forEach((k, i) => { if (s[k]) b |= 1 << i; });
    Net.send({ t: 'in', s: ++this.seq, x: live ? r2(s.x) : 0, y: live ? r2(s.y) : 0, b, c: this.cnt }, { fast: true });
  },
  guestSnap(s) {
    if (!M || !M.mirror || s.mid !== this.mid || !Array.isArray(s.p) || s.p.length !== M.players.length * PN) return;
    const now = performance.now(), o = now - s.k;
    // clock offset: the lowest delay seen, allowed to creep up slowly so drift cannot strand it
    this.off = this.off == null || o < this.off ? o : this.off + (o - this.off) * 0.01;
    const B = this.buf; if (B.length && s.k <= B[B.length - 1].k) return;
    B.push(s); if (B.length > 40) B.shift();
    this.lastAt = now; this.pz = s.pz;
  },
  // per frame on a guest: send input, then pose the mirror from the snapshots around the render time
  guestStep(m, dt) {
    const now = performance.now();
    if (!UI.screen) { this.pollMe(dt); if (Devices.some(d => d.pr('start'))) UI.pause(); }
    this.iacc += dt; if (this.iacc >= 1 / IN_HZ) { this.iacc = Math.min(this.iacc - 1 / IN_HZ, 1 / IN_HZ); this.sendIn(!UI.screen); }
    m.time += dt; m.fxUpdate(dt);
    const B = this.buf;
    if (B.length) {
      const rt = now - this.off - BUF_MS; this.rt = rt;
      while (this.fxq.length && this.fxq[0].k <= rt) this.applyFx(m, this.fxq.shift().e);
      let j = -1; for (let i = B.length - 1; i >= 0; i--) if (B[i].k <= rt) { j = i; break; }
      let A, C, a = 0;
      if (j < 0) A = C = B[0]; else if (j === B.length - 1) A = C = B[j]; else { A = B[j]; C = B[j + 1]; a = clamp((rt - A.k) / (C.k - A.k), 0, 1); }
      if (j > 2) B.splice(0, j - 2);
      // held: the render time ran past the newest snapshot (late packets), so the picture stands still
      this.held = A === C; if (this.held) this.nheld = (this.nheld || 0) + 1;
      this.pair = [A.k, C.k, a];
      this.applySnap(m, A, C, a);
    }
    this.bar(UI.screen ? '' : this.pz ? 'Host paused' : now - this.lastAt > 1500 ? 'Waiting for the host…' : '');
    return 1;
  },
  applySnap(m, A, C, a) {
    const D = a < 0.5 ? A : C, L = (u, v) => u + (v - u) * a, P = m.players, dts = Math.max(0.001, (C.k - A.k) / 1000), pa = A.p, pc = C.p, pd = D.p;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], o = i * PN, jump = Math.abs(pc[o] - pa[o]) + Math.abs(pc[o + 1] - pa[o + 1]) > 4;
      p.x = p.px = jump ? pd[o] : L(pa[o], pc[o]); p.y = p.py = jump ? pd[o + 1] : L(pa[o + 1], pc[o + 1]); p.z = L(pa[o + 2], pc[o + 2]);
      p.face = pa[o + 3] + angNorm(pc[o + 3] - pa[o + 3]) * a;
      p.state = ST_NAME[pd[o + 4]] || 'run';
      p.anim = Math.abs(pc[o + 5] - pa[o + 5]) < 6 ? L(pa[o + 5], pc[o + 5]) : pd[o + 5];
      p.diveDir = pd[o + 6]; p.kickT = L(pa[o + 7], pc[o + 7]);
      const f = pd[o + 8]; p.off = !!(f & 1); p.gone = !!(f & 2); p.rgone = !!(f & 4); p.yellow = f & 8 ? 1 : 0;
      p.st = pa[o + 4] === pc[o + 4] ? L(pa[o + 9], pc[o + 9]) : pd[o + 9];
      p.hurtT = pd[o + 10]; p.charge = L(pa[o + 11], pc[o + 11]); p.chargeK = pd[o + 12] || ''; p.pose = POSES[pd[o + 13]] || null; p.stamina = pd[o + 14];
      if (A !== C && !jump) { p.vx = (pc[o] - pa[o]) / dts; p.vy = (pc[o + 1] - pa[o + 1]) / dts; }
    }
    const b = m.ball, ba = A.b, bc = C.b, bd = D.b, bj = Math.abs(bc[0] - ba[0]) + Math.abs(bc[1] - ba[1]) > 6;
    b.x = b.px = bj ? bd[0] : L(ba[0], bc[0]); b.y = b.py = bj ? bd[1] : L(ba[1], bc[1]); b.z = b.pz = bj ? bd[2] : L(ba[2], bc[2]);
    b.rot = bd[3]; b.vx = bd[4]; b.vy = bd[5]; b.hot = !!bd[6]; b.owner = P[bd[7]] || null; b.held = P[bd[8]] || null;
    const r = m.ref, ra = A.r, rc = C.r;
    r.x = r.px = L(ra[0], rc[0]); r.y = r.py = L(ra[1], rc[1]); r.anim = Math.abs(rc[2] - ra[2]) < 6 ? L(ra[2], rc[2]) : rc[2];
    r.face = D.r[3]; r.card = D.r[4] === 1 ? 'Y' : D.r[4] === 2 ? 'R' : null;
    if (A !== C) { r.vx = (rc[0] - ra[0]) / dts; r.vy = (rc[1] - ra[1]) / dts; }
    m.phase = D.ph; m.pt = L(A.pt, C.pt); m.clock = L(A.c, C.c); m.half = D.h; m.addedMin = D.am;
    m.teams[0].score = D.sc[0]; m.teams[1].score = D.sc[1];
    m.excite = D.ex; m.shake = D.sh; m.flash = D.fl; m.scorer = P[D.sco] || null;
    if (D.st) { const s = m.set || (m.set = {}); s.type = SET_TYPES[D.st[0]]; s.team = m.teams[D.st[1]]; s.ready = !!D.st[2]; s.taker = P[D.st[3]] || null; s.x = b.x; s.y = b.y; if (!s.taker) m.set = null; } else m.set = null;
    if (D.so) { const s = m.so || (m.so = { n: [0, 0] }); s.k = D.so[0]; s.turn = D.so[1]; } else m.so = null;
    m.offLine = D.ol ? { x: D.ol[0], px: D.ol[1], py: D.ol[2], t: D.ol[3] } : null;
    for (const p of P) p.ctrl = null;
    for (const c of m.ctrls.slice()) {
      const e = D.cp.find(e => e[0] === c.nid);
      if (!e) { this.dropCtrl(m, c.dev); continue; }
      c.player = P[e[1]] || null; if (c.player) c.player.ctrl = c;
    }
  },
  // only whitelisted effects run: a peer must not be able to call arbitrary methods
  applyFx(m, list) {
    this.nfx = (this.nfx || 0) + list.length;
    for (const e of list) {
      if (!Array.isArray(e)) continue;
      const k = e[0];
      if (k === 's' && FX_SFX.includes(e[1])) Sfx[e[1]](...e.slice(2));
      else if (k === 'm' && FX_M.includes(e[1])) m[e[1]](...e.slice(2));
      else if (k === 'say') { m.say(String(e[1]), e[2] ? String(e[2]) : '', e[3], +e[4] || 1.6, !!e[5]); m.banner.t = +e[6] || 0; }
      else if (k === 'say0') m.banner = null;
      else if (k === 'toast') m.toast = { text: String(e[1]), sub: e[2] ? String(e[2]) : '', col: e[3], dur: +e[4] || 1.6, t: +e[5] || 0 };
      else if (k === 'toast0') m.toast = null;
      else if (k === 'goal' && e[1]) m.goals.push({ side: e[1].side, name: String(e[1].name), min: e[1].min });
    }
  },
  guestEnd(msg) {
    const m = M; if (!m || !m.mirror || msg.mid !== this.mid) return;
    const r = msg.r || {};
    m.result = { score: r.score || [0, 0], pens: r.pens || null, winner: r.winner, potm: m.players[r.potm] || null };
    (msg.st || []).forEach((s, i) => { if (m.teams[i]) Object.assign(m.teams[i].stats, s); });
    if (Array.isArray(msg.g)) m.goals = msg.g.map(g => ({ side: g.side, name: String(g.name), min: g.min }));
    setTimeout(() => { if (M === m) { UI.lastMatch = m; UI.paused = true; m.banner = null; m.toast = null; this.bar(''); UI.show('result'); } }, 600);
  },
  // the host ended the match but is still hosting
  guestQuit() {
    if (M && M.mirror) { M = null; UI.paused = false; UI.ensureDemo(); }
    this.bar(''); this.j = { open: true, msg: 'The host ended the match. Waiting for the next one' }; UI.show('join');
  },
  hostGone(why) {
    const was = this.role === 'guest' && this.j && this.j.open;
    this.leave();
    if (M && M.mirror) { M = null; UI.paused = false; UI.fromPause = false; }
    UI.ensureDemo(); UI.show('online');
    UI.toastMsg(was ? 'The host left' : why);
  },
  bar(t) {
    const el = $('#netbar'); if (!el || this.barT === t) return; this.barT = t;
    el.textContent = t; el.hidden = !t;
  },

  // ---------------------------------------------------------- lobby screens
  status(t, err) { const el = $('#nstat'); if (el) { el.textContent = t; el.classList.toggle('err', !!err); } },
  // redraw the lobby without losing what the player typed or pasted
  rerender(act) {
    const sc = UI.screen; if (sc !== 'host' && sc !== 'join' && sc !== 'ctrl') return;
    const keep = {}; document.querySelectorAll('#menu textarea:not([readonly]), #menu input').forEach(e => { keep[e.id] = e.value; });
    const cur = UI.items[UI.focus], a = act || (cur && cur.dataset.act);
    UI.show(sc);
    for (const id in keep) { const e = document.getElementById(id); if (e) e.value = keep[id]; }
    const i = UI.items.findIndex(el => el.dataset.act === a); if (i >= 0) { UI.focus = i; UI.paint(true); }
  },
  pingT: 0,
  hostTick(dt) {
    if ((this.pingT -= dt) > 0 || UI.screen !== 'host') return;
    this.pingT = 1;
    for (const p of Net.peers()) { const el = document.getElementById('ping-' + p.id); if (el) el.textContent = p.rtt ? p.rtt + ' ms' : '…'; }
  },
  copy(id) {
    const el = document.getElementById(id); if (!el) return;
    const sel = () => { el.focus(); el.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } UI.toastMsg(ok ? 'Copied' : (isTouch ? 'Selected: copy it from the menu' : 'Selected: press Ctrl+C to copy')); };
    try { navigator.clipboard.writeText(el.value).then(() => UI.toastMsg('Copied'), sel); } catch (e) { sel(); }
  },
  // merged into UI (ui.js) before boot: these run with this = UI
  ui: {
    render_online() {
      const ok = Online.ok();
      return `<div class="side"><h2 class="hd">Online</h2><nav class="list">
        ${ok ? `<button data-i data-act="host"><b>Host a game</b><small>Your device runs the match · up to 3 friends join</small></button>
        <button data-i data-act="join"><b>Join a game</b><small>Paste an invite code from the host</small></button>` : ''}
        <button data-i data-act="tomain"><b>Back</b></button></nav>
        <p class="foot">${ok ? 'Everyone plays on their own device. Swap two codes through any chat app, then the devices talk directly. Works best on the same Wi-Fi or a good connection.' : 'This browser cannot make direct connections, so online play is not available here.'}</p></div>`;
    },
    act_online() { this.show('online'); },
    act_host() { Online.startHosting(); this.sel.mode = 'online'; this.show('host'); },
    act_join() { Online.leave(); Online.j = null; this.show('join'); },
    render_host() {
      const gs = [...Online.guests.values()], inv = Online.inv, full = gs.length >= Net.cfg.maxGuests, ms = id => { const r = Math.round(Net.rtt(id)); return r ? r + ' ms' : '…'; };
      const gl = gs.length ? gs.map(g => `<div><b>${esc(g.name)}</b><small id="ping-${esc(g.id)}">${ms(g.id)}</small><button data-i data-act="kick" data-id="${esc(g.id)}">Remove</button></div>`).join('') : '<p class="sub">No one has joined yet.</p>';
      let iv = '';
      if (inv && inv.busy) iv = '<p class="nstat">Making an invite code…</p>';
      else if (inv && inv.code) iv = `<label for="icode">1. Send this invite code to your friend</label>
        <div class="cbox"><textarea id="icode" readonly spellcheck="false">${esc(inv.code)}</textarea><button data-i data-act="copy" data-copy="icode">Copy</button></div>
        <label for="rcode">2. Paste the reply code they send back</label>
        <div class="cbox"><textarea id="rcode" placeholder="Reply code" spellcheck="false" autocomplete="off"></textarea><button data-i data-act="accept">Connect</button></div>`;
      const st = inv && (inv.err || inv.msg) || '';
      return `<div class="center"><h2 class="hd">Host a game</h2>
        <p class="sub">Your device runs the match. Up to ${Net.cfg.maxGuests} friends join from their own devices, one invite each. The codes are long: copy and paste the whole thing.</p>
        <div class="net"><div class="gl">${gl}</div>${iv}<p class="nstat${inv && inv.err ? ' err' : ''}" id="nstat">${esc(st)}</p></div>
        <div class="row-btns">${full ? '' : `<button data-i data-act="invite">${inv && inv.code ? 'New invite' : 'Invite a player'}</button>`}<button data-i data-act="hteams" class="go">Choose teams</button><button data-i data-act="hstop">Stop hosting</button></div></div>`;
    },
    act_invite() { Online.invite(); },
    act_accept() { Online.accept(); },
    act_copy(el) { Online.copy(el.dataset.copy); },
    act_kick(el) { Net.kick(el.dataset.id); },
    act_hteams() { this.sel.mode = 'online'; this.show('teams'); },
    act_hstop() { Online.stopHosting(); this.sel.mode = 'exhibition'; this.show('online'); },
    render_join() {
      const j = Online.j || {};
      const st = j.err || j.msg || (j.busy ? 'Reading the invite…' : j.open ? 'Connected. Waiting for the host to start the match' : j.reply ? 'Send the reply code to the host, then wait here' : '');
      const form = j.open ? '' : `<label for="gname">Your name</label><input id="gname" maxlength="12" value="${esc(Online.name)}" autocomplete="off" spellcheck="false">
        <label for="jcode">1. Paste the invite code from the host</label>
        <div class="cbox"><textarea id="jcode" placeholder="Invite code" spellcheck="false" autocomplete="off"></textarea><button data-i data-act="jreply">Make reply</button></div>
        ${j.reply ? `<label for="rcode">2. Send this reply code back to the host</label><div class="cbox"><textarea id="rcode" readonly spellcheck="false">${esc(j.reply)}</textarea><button data-i data-act="copy" data-copy="rcode">Copy</button></div>` : ''}`;
      return `<div class="center"><h2 class="hd">Join a game</h2>
        <div class="net">${form}<p class="nstat${j.err ? ' err' : ''}" id="nstat">${esc(st)}</p></div>
        <div class="row-btns"><button data-i data-act="jleave">${j.open ? 'Leave' : 'Back'}</button></div></div>`;
    },
    act_jreply() { Online.join(); },
    act_jleave() { Online.leave(); this.show('online'); },
    act_gleave() { Online.leave(); M = null; this.paused = false; this.fromPause = false; this.ensureDemo(); this.show('online'); },
  },
};

// the host forwards sounds and match effects to guests: wrap them once, record only during its online match
for (const n of FX_SFX) { const f = Sfx[n]; Sfx[n] = function (...a) { if (Online.cap && Online.fx) Online.fx.push(['s', n, ...a]); return f.apply(this, a); }; }
for (const n of FX_M) { const f = Match.prototype[n]; Match.prototype[n] = function (...a) { if (this === M && Online.cap && Online.fx) Online.fx.push(['m', n, ...a]); return f.apply(this, a); }; }
try { Online.name = (localStorage.getItem('sevensrush.name') || '').slice(0, 12) || 'Player'; } catch (e) { }

if (typeof Net === 'object') {
  Net.on('peer', (id, name) => { if (Online.role === 'host') Online.guestJoined(id, name); });
  Net.on('open', () => { if (Online.role === 'guest') { Online.j = { open: true }; Online.rerender(); } });
  Net.on('fail', id => {
    if (Online.role === 'host' && Online.inv && Online.inv.id === id) { Online.inv = { err: 'That link failed. Make a new invite and try again' }; Online.rerender('invite'); }
    if (Online.role === 'guest') { Online.leave(); Online.j = { err: 'Could not connect. Ask the host for a new invite' }; Online.rerender(); }
  });
  Net.on('leave', (id, why) => {
    if (Online.role === 'host') Online.guestLeft(id);
    else if (Online.role === 'guest') Online.hostGone(why === 'timeout' ? 'Lost the connection to the host' : 'The host left');
  });
  Net.on('msg', (m, from) => {
    if (!m || typeof m !== 'object') return;
    if (Online.role === 'host') { if (m.t === 'in') Online.hostIn(m, from); return; }
    if (Online.role !== 'guest') return;
    if (m.t === 's') Online.guestSnap(m);
    else if (m.t === 'fx' && M && M.mirror && m.mid === Online.mid && Array.isArray(m.e)) Online.fxq.push(m);
    else if (m.t === 'start' && m.o) Online.buildMirror(m.o, m.mid);
    else if (m.t === 'end') Online.guestEnd(m);
    else if (m.t === 'quit') Online.guestQuit();
  });
}
