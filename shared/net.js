// net.js: device-to-device play over WebRTC for the resort games
// One player's device is the host and runs the game. Up to 3 guests connect straight to it (a star)
// Each link has two data channels: 'r' is reliable and ordered (events, lobby, results), 'u' is unreliable and unordered (inputs, snapshots)
// Joining takes one 6-digit room code. Public WebTorrent trackers carry the handshake: the host waits in the room the code names,
// a guest announces a WebRTC offer there, the tracker passes it to the host, and the host's answer comes back the same way
// After that the devices talk directly. A guest closes its tracker links once connected. The host keeps them open so more guests can join
// Defines one global, Net. Messages are plain objects with a type field t. Types starting with _ are internal
const Net = (() => {
  const cfg = {
    // STUN finds each device's public address. Tests set ice to [] so nothing leaves the machine
    ice: [{ urls: 'stun:stun.l.google.com:19302' }],
    // all three relayed an offer and an answer when checked in December 2026. None promises uptime, so all are used at once
    trackers: ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev', 'wss://tracker.novage.com.ua'],
    app: 'resort',    // each game sets its own name, so a code only finds a host of the same game
    gatherMs: 4000,   // longest wait for address gathering before an offer or answer is sent anyway
    reachMs: 8000,    // longest wait for the first tracker reply
    joinMs: 20000,    // longest wait for a guest to find the host and connect
    retryMs: 3000,    // a guest repeats its offer this often until the host answers
    timeoutMs: 8000,  // a link with no message for this long is dropped
    pingMs: 1000,
    maxGuests: 3,
  };
  const peers = new Map(); // id -> {id, pc, r, u, open, last, rtt, name}
  const pending = new Map(); // host side: links still opening
  const answered = new Set(); // host side: offer ids already answered. Each offer arrives once per tracker
  const handlers = {};
  let role = null, myId = '', hostPeer = null, pingTimer = 0, nextId = 1, joining = null, myName = '';
  // tracker state: open sockets, this device's tracker id, the room and its code, a session number that stale callbacks check
  let socks = [], selfId = '', room = '', code = '', sess = 0, annTimer = 0, onReach = null, wait = null;

  const emit = (ev, ...a) => { for (const f of handlers[ev] || []) { try { f(...a); } catch (e) { console.error(e); } } };
  const supported = () => typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function';
  const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => AL[b % AL.length]).join('');
  // the only use of Math.random here, so a test can choose the code
  const newCode = () => String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
  // the tracker room for a code: 20 hex characters from FNV-1a, salted with the game name
  function roomOf(c) {
    const s = cfg.app + ':' + c; let o = '';
    for (let k = 0; o.length < 20; k++) { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); o += (h >>> 0).toString(16).padStart(8, '0'); }
    return o.slice(0, 20);
  }
  // wait until the browser has found its addresses (no trickle: the offer or answer must hold everything)
  function gathered(pc) {
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const t = setTimeout(res, cfg.gatherMs);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }

  // ---------- trackers
  function tsend(sk, m) { if (sk.ws.readyState === 1) sk.ws.send(JSON.stringify(Object.assign({ action: 'announce', info_hash: room, peer_id: selfId }, m))); }
  // open every tracker. hello(sk) runs when one opens, onMsg(sk, m) for each reply about the current room
  function track(hello, onMsg) {
    const s = sess;
    const dial = url => {
      if (s !== sess) return;
      let ws; try { ws = new WebSocket(url); } catch (e) { return; }
      const sk = { ws }; socks.push(sk);
      ws.onopen = () => { if (s === sess) hello(sk); };
      ws.onmessage = e => { if (s !== sess) return; let m; try { m = JSON.parse(e.data); } catch (er) { return; } if (m && m.info_hash === room) onMsg(sk, m); };
      // a host keeps its room open: try a lost tracker again later
      ws.onclose = () => { socks = socks.filter(x => x !== sk); if (s === sess && role === 'host') setTimeout(() => dial(url), 15000); };
    };
    cfg.trackers.forEach(dial);
  }
  function untrack() {
    sess++; onReach = null;
    if (annTimer) { clearInterval(annTimer); annTimer = 0; }
    for (const sk of socks) { try { sk.ws.close(); } catch (e) { } }
    socks = [];
  }
  // host: a reply from a tracker. The first one per room says how many devices are in it. Offers are guests asking to join
  async function hostMsg(sk, m) {
    if (!sk.seen && m.interval) { sk.seen = true; if (onReach) onReach((m.complete | 0) + (m.incomplete | 0)); }
    const o = m.offer;
    if (!o || o.type !== 'offer' || typeof o.sdp !== 'string' || typeof m.offer_id !== 'string' || typeof m.peer_id !== 'string' || answered.has(m.offer_id)) return;
    answered.add(m.offer_id);
    // a full room stays silent: the guest's join times out with a message that covers it
    if (peers.size + pending.size >= cfg.maxGuests) return;
    const id = 'g' + (nextId++) + rid(4), p = makePeer(id);
    pending.set(id, p);
    p.pc.addEventListener('datachannel', e => wire(p, e.channel));
    setTimeout(() => { if (!p.open) drop(p, 'timeout'); }, cfg.joinMs);
    try {
      await p.pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await gathered(p.pc);
    } catch (e) { drop(p, 'bad'); return; }
    if (!p.dead) tsend(sk, { to_peer_id: m.peer_id, offer_id: m.offer_id, answer: { type: 'answer', sdp: p.pc.localDescription.sdp } });
  }

  // ---------- one link
  function makePeer(id) {
    const pc = new RTCPeerConnection({ iceServers: cfg.ice });
    const p = { id, pc, r: null, u: null, open: false, last: performance.now(), rtt: 0, name: '' };
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(p, 'lost'); });
    return p;
  }
  function wire(p, ch) {
    ch.binaryType = 'arraybuffer';
    if (ch.label === 'r') p.r = ch; else p.u = ch;
    ch.onmessage = e => recv(p, e.data);
    ch.onopen = () => checkOpen(p);
    ch.onclose = () => drop(p, 'closed');
    if (ch.readyState === 'open') checkOpen(p);
  }
  function checkOpen(p) {
    if (p.open || !p.r || !p.u || p.r.readyState !== 'open' || p.u.readyState !== 'open') return;
    p.open = true; p.last = performance.now();
    if (role === 'host') { pending.delete(p.id); peers.set(p.id, p); raw(p, { t: '_hi', id: p.id }); }
    else { hostPeer = p; raw(p, { t: '_name', name: myName }); }
    startPing();
    if (p.q) { const q = p.q; p.q = null; q.forEach(d => recv(p, d)); }
  }
  function recv(p, data) {
    // the other side can open both channels and send before this side has seen its second channel open: hold those messages
    if (!p.open) { (p.q || (p.q = [])).push(data); return; }
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    p.last = performance.now();
    switch (m.t) {
      case '_ping': raw(p, { t: '_pong', s: m.s }); return;
      case '_pong': p.rtt = performance.now() - m.s; return;
      case '_hi': myId = m.id; emit('open', m.id); if (wait) wait.ok(); return;
      case '_name': p.name = String(m.name || '').slice(0, 16); emit('peer', p.id, p.name); return;
      case '_bye': drop(p, 'left'); return;
    }
    emit('msg', m, p.id);
  }
  function raw(p, m, fast) {
    const ch = fast ? p.u : p.r;
    if (!ch || ch.readyState !== 'open') return false;
    // a congested unreliable channel would only delay newer snapshots: skip instead
    if (fast && ch.bufferedAmount > 64 * 1024) return false;
    try { ch.send(JSON.stringify(m)); return true; } catch (e) { return false; }
  }
  function drop(p, why) {
    if (p.dead) return; p.dead = true;
    try { p.pc.close(); } catch (e) { }
    pending.delete(p.id);
    const was = peers.delete(p.id) || p === hostPeer;
    if (p === hostPeer) hostPeer = null;
    if (was && p.open) emit('leave', p.id, why);
    else if (p === joining && wait) wait.no('Could not connect to the host. Some networks block direct links between devices');
  }
  function startPing() {
    if (pingTimer) return;
    pingTimer = setInterval(() => {
      const now = performance.now();
      for (const p of all()) { if (now - p.last > cfg.timeoutMs) { drop(p, 'timeout'); continue; } raw(p, { t: '_ping', s: now }); }
    }, cfg.pingMs);
  }
  const all = () => role === 'host' ? [...peers.values()] : hostPeer ? [hostPeer] : [];
  const NO_REACH = 'Could not reach the game servers. Check the internet connection and try again';

  return {
    cfg, supported,
    get role() { return role; },
    get id() { return myId; },
    get code() { return code; },
    get count() { return peers.size; },
    peers: () => [...peers.values()].map(p => ({ id: p.id, name: p.name, rtt: Math.round(p.rtt) })),
    rtt(id) { const p = role === 'host' ? peers.get(id) : hostPeer; return p ? p.rtt : 0; },
    on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); return () => this.off(ev, f); },
    off(ev, f) { handlers[ev] = (handlers[ev] || []).filter(g => g !== f); },
    // ---------- host
    // open a room. Resolves with its 6-digit code once a tracker has it. A code already in use is swapped for another
    async host() {
      this.close(); role = 'host'; myId = 'h'; selfId = rid(20);
      const s = sess, hello = sk => tsend(sk, { numwant: 1, offers: [] });
      for (let tries = 0; tries < 4; tries++) {
        code = newCode(); room = roomOf(code);
        const n = await new Promise(res => {
          const t = setTimeout(() => res(-1), cfg.reachMs);
          onReach = k => { clearTimeout(t); onReach = null; res(k); };
          if (!socks.length) track(hello, hostMsg);
          else for (const sk of socks) { sk.seen = false; hello(sk); }
        });
        if (s !== sess) throw new Error('Stopped hosting');
        if (n < 0) { this.close(); throw new Error(NO_REACH); }
        if (n <= 1) break; // only this device is in the room
      }
      // trackers forget a device that stays quiet for a few minutes
      annTimer = setInterval(() => { for (const sk of socks) hello(sk); }, 60000);
      return code;
    },
    kick(id) { const p = peers.get(id); if (p) { raw(p, { t: '_bye' }); setTimeout(() => drop(p, 'kicked'), 100); } },
    // ---------- guest
    // find the host with this code and connect. Resolves once the link is open
    async join(c, name) {
      c = String(c || '').replace(/\D/g, '');
      if (c.length !== 6) throw new Error('Enter the 6-digit code from the host');
      this.close(); role = 'guest'; myName = name || ''; selfId = rid(20); code = c; room = roomOf(c);
      const s = sess, p = makePeer('h'); joining = p;
      wire(p, p.pc.createDataChannel('r', { ordered: true }));
      wire(p, p.pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      await p.pc.setLocalDescription(await p.pc.createOffer());
      await gathered(p.pc);
      if (s !== sess) throw new Error('Stopped joining');
      const oid = rid(20), offer = { type: 'offer', sdp: p.pc.localDescription.sdp };
      const hello = sk => tsend(sk, { numwant: 1, offers: [{ offer_id: oid, offer }] });
      return new Promise((ok, no) => {
        let reached = false, got = false;
        const timers = [
          // the tracker passes each offer to one random device in the room, which may be another guest still joining: so repeat it
          setInterval(() => { if (!got) for (const sk of socks) hello(sk); }, cfg.retryMs),
          setTimeout(() => { if (!reached) wait.no(NO_REACH); }, cfg.reachMs),
          setTimeout(() => wait.no(got ? 'Could not connect to the host. Some networks block direct links between devices' : 'No open game with that code. Check the code with the host. The game may also be full'), cfg.joinMs),
        ];
        const end = () => { timers.forEach(clearTimeout); timers.forEach(clearInterval); wait = null; sess++; for (const sk of socks) { try { sk.ws.close(); } catch (e) { } } socks = []; };
        wait = {
          ok: () => { end(); ok(); },
          no: msg => { end(); this.close(); no(new Error(msg)); },
          stop: end,
        };
        track(hello, (sk, m) => {
          reached = true;
          const a = m.answer;
          if (got || !a || m.offer_id !== oid || a.type !== 'answer' || typeof a.sdp !== 'string') return;
          got = true;
          p.pc.setRemoteDescription({ type: 'answer', sdp: a.sdp }).catch(() => { if (wait) wait.no('Could not connect to the host. Try again'); });
        });
      });
    },
    // ---------- both
    // guests always send to the host. The host sends to one guest (to) or all of them
    send(m, opts) {
      const fast = opts && opts.fast, to = opts && opts.to;
      if (role === 'guest') return hostPeer ? raw(hostPeer, m, fast) : false;
      if (role !== 'host') return false;
      if (to) { const p = peers.get(to); return p ? raw(p, m, fast) : false; }
      for (const p of peers.values()) raw(p, m, fast);
      return true;
    },
    // leave or stop hosting. A join still in progress never settles
    close() {
      for (const p of all()) { raw(p, { t: '_bye' }); }
      const list = [...all(), ...pending.values()]; if (joining) list.push(joining);
      if (wait) { wait.stop(); wait = null; }
      untrack();
      setTimeout(() => { for (const p of list) drop(p, 'closed'); }, 50);
      peers.clear(); pending.clear(); answered.clear(); hostPeer = null; joining = null; role = null; myId = ''; code = ''; room = '';
      if (pingTimer) { clearInterval(pingTimer); pingTimer = 0; }
    },
  };
})();
