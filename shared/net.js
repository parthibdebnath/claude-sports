// net.js: device-to-device play over WebRTC for the resort games
// One player's device is the host and runs the game. Up to 3 guests connect straight to it (a star)
// Each link has two data channels: 'r' is reliable and ordered (events, lobby, results), 'u' is unreliable and unordered (inputs, snapshots)
// The handshake (signalling) is pluggable. The built-in one is manual: the host makes an invite code, the guest pastes it and gets a reply code, the host pastes that back
// Defines one global, Net. Messages are plain objects with a type field t. Types starting with _ are internal
const Net = (() => {
  const cfg = {
    // STUN finds each device's public address. Tests set ice to [] so nothing leaves the machine
    ice: [{ urls: 'stun:stun.l.google.com:19302' }],
    gatherMs: 4000,   // longest wait for address gathering before a code is made anyway
    timeoutMs: 8000,  // a link with no message for this long is dropped
    pingMs: 1000,
    maxGuests: 3,
  };
  const peers = new Map(); // id -> {id, pc, r, u, open, last, rtt, name}
  const pending = new Map(); // host side: invite id -> peer, waiting for the reply code
  const handlers = {};
  let role = null, myId = '', hostPeer = null, pingTimer = 0, nextId = 1, joining = null, myName = '';

  const emit = (ev, ...a) => { for (const f of handlers[ev] || []) { try { f(...a); } catch (e) { console.error(e); } } };
  const supported = () => typeof RTCPeerConnection === 'function';
  const rid = () => Math.random().toString(36).slice(2, 8);

  // ---------- handshake codes: JSON, deflated when the browser can, then base64url
  async function pack(obj) {
    const txt = JSON.stringify(obj);
    let bytes = new TextEncoder().encode(txt), tag = 'j';
    if (typeof CompressionStream === 'function') {
      try {
        const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        bytes = new Uint8Array(await new Response(s).arrayBuffer()); tag = 'z';
      } catch (e) { bytes = new TextEncoder().encode(txt); tag = 'j'; }
    }
    let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return tag + btoa(bin).replace(/[+]/g, '-').replace(/[/]/g, '_').replace(/=+$/, '');
  }
  async function unpack(code) {
    code = String(code || '').replace(/\s+/g, '');
    const tag = code[0], b64 = code.slice(1).replace(/-/g, '+').replace(/_/g, '/');
    let bin; try { bin = atob(b64 + '==='.slice((b64.length + 3) % 4)); } catch (e) { throw new Error('That code is not complete. Copy all of it and try again') }
    let bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (tag === 'z') {
      if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot read that code. Try a newer browser');
      try { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(s).arrayBuffer()); }
      catch (e) { throw new Error('That code is not complete. Copy all of it and try again'); }
    } else if (tag !== 'j') throw new Error('That is not a game code');
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error('That is not a game code'); }
  }
  // wait until the browser has found its addresses (no trickle: the code must hold everything)
  function gathered(pc) {
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const t = setTimeout(res, cfg.gatherMs);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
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
  }
  function recv(p, data) {
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    p.last = performance.now();
    switch (m.t) {
      case '_ping': raw(p, { t: '_pong', s: m.s }); return;
      case '_pong': p.rtt = performance.now() - m.s; return;
      case '_hi': myId = m.id; emit('open', m.id); return;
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
    else if (!p.open && why === 'lost') emit('fail', p.id);
  }
  function startPing() {
    if (pingTimer) return;
    pingTimer = setInterval(() => {
      const now = performance.now();
      for (const p of all()) { if (now - p.last > cfg.timeoutMs) { drop(p, 'timeout'); continue; } raw(p, { t: '_ping', s: now }); }
    }, cfg.pingMs);
  }
  const all = () => role === 'host' ? [...peers.values()] : hostPeer ? [hostPeer] : [];

  return {
    cfg, supported, pack, unpack,
    get role() { return role; },
    get id() { return myId; },
    get count() { return peers.size; },
    peers: () => [...peers.values()].map(p => ({ id: p.id, name: p.name, rtt: Math.round(p.rtt) })),
    rtt(id) { const p = role === 'host' ? peers.get(id) : hostPeer; return p ? p.rtt : 0; },
    on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); return () => this.off(ev, f); },
    off(ev, f) { handlers[ev] = (handlers[ev] || []).filter(g => g !== f); },
    // ---------- host
    host() { this.close(); role = 'host'; myId = 'h'; },
    // make an invite code for one more guest
    async invite() {
      if (role !== 'host') throw new Error('Not hosting');
      if (peers.size + pending.size >= cfg.maxGuests) throw new Error('The game is full');
      const id = 'g' + (nextId++) + rid();
      const p = makePeer(id); pending.set(id, p);
      wire(p, p.pc.createDataChannel('r', { ordered: true }));
      wire(p, p.pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      await p.pc.setLocalDescription(await p.pc.createOffer());
      await gathered(p.pc);
      return { id, code: await pack({ v: 1, k: 'o', id, sdp: p.pc.localDescription.sdp }) };
    },
    // the guest's reply code completes the link. Resolves with the invite id
    async accept(code) {
      const m = await unpack(code);
      if (m.k !== 'a') throw new Error(m.k === 'o' ? 'That is an invite code. Paste the reply code from your friend' : 'That is not a game code');
      const p = pending.get(m.id);
      if (!p) throw new Error('That reply is for an old or used invite. Make a new invite');
      await p.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      return m.id;
    },
    cancelInvite(id) { const p = pending.get(id); if (p) drop(p, 'cancel'); },
    kick(id) { const p = peers.get(id); if (p) { raw(p, { t: '_bye' }); setTimeout(() => drop(p, 'kicked'), 100); } },
    // ---------- guest
    async join(code, name) {
      this.close(); role = 'guest'; myName = name || '';
      const m = await unpack(code);
      if (m.k !== 'o') { role = null; throw new Error(m.k === 'a' ? 'That is a reply code. Paste the invite code from the host' : 'That is not a game code'); }
      const p = makePeer('h'); hostPeer = null;
      p.pc.addEventListener('datachannel', e => wire(p, e.channel));
      await p.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await gathered(p.pc);
      // keep the link reachable for drop() before it opens
      joining = p;
      return await pack({ v: 1, k: 'a', id: m.id, sdp: p.pc.localDescription.sdp });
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
    close() {
      for (const p of all()) { raw(p, { t: '_bye' }); }
      const list = [...all(), ...pending.values()]; if (joining) list.push(joining);
      setTimeout(() => { for (const p of list) drop(p, 'closed'); }, 50);
      peers.clear(); pending.clear(); hostPeer = null; joining = null; role = null; myId = '';
      if (pingTimer) { clearInterval(pingTimer); pingTimer = 0; }
    },
  };
})();
