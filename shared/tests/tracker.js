// shared/tests/tracker.js: a tiny WebTorrent tracker on this machine, so online tests never use the public ones
// It does only what Net needs: announce into a room, pass each offer to a random other device in the room, pass answers back to the offerer
// Use: start it with await require('./tracker')(), then set Net.cfg.trackers to [t.url] in every page. Run alone: node shared/tests/tracker.js [port]
const http = require('http'), crypto = require('crypto');
function tracker(port = 0) {
  const rooms = new Map(); // info_hash -> Map(peer_id -> client)
  const frame = (op, data) => {
    const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127]), (b => (b.writeBigUInt64BE(BigInt(n)), b))(Buffer.alloc(8))]);
    return Buffer.concat([h, data]);
  };
  const sendJ = (c, m) => { if (!c.sock.destroyed) c.sock.write(frame(1, Buffer.from(JSON.stringify(m)))); };
  function onText(c, txt) {
    let m; try { m = JSON.parse(txt); } catch (e) { return; }
    if (!m || m.action !== 'announce' || typeof m.info_hash !== 'string' || typeof m.peer_id !== 'string') return;
    const room = rooms.get(m.info_hash) || new Map(); rooms.set(m.info_hash, room);
    room.set(m.peer_id, c); c.keys.add(m.info_hash + ' ' + m.peer_id);
    if (m.answer) {
      const to = room.get(m.to_peer_id);
      if (to) sendJ(to, { action: 'announce', answer: m.answer, offer_id: m.offer_id, peer_id: m.peer_id, info_hash: m.info_hash });
      return;
    }
    sendJ(c, { action: 'announce', info_hash: m.info_hash, complete: 0, incomplete: room.size, interval: 120 });
    const others = [...room.keys()].filter(k => k !== m.peer_id).sort(() => Math.random() - 0.5);
    (Array.isArray(m.offers) ? m.offers : []).slice(0, others.length).forEach((o, i) =>
      sendJ(room.get(others[i]), { action: 'announce', offer: o.offer, offer_id: o.offer_id, peer_id: m.peer_id, info_hash: m.info_hash }));
  }
  const srv = http.createServer((q, r) => { r.writeHead(426); r.end(); });
  srv.on('upgrade', (req, sock, head) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) return sock.destroy();
    const acc = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
    const c = { sock, keys: new Set() };
    let buf = Buffer.from(head || []), parts = [];
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return;
        const op = buf[0] & 15, fin = buf[0] & 128, masked = buf[1] & 128;
        let n = buf[1] & 127, o = 2;
        if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; }
        else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; }
        const mk = o; if (masked) o += 4;
        if (buf.length < o + n) return;
        const data = Buffer.from(buf.subarray(o, o + n));
        if (masked) for (let i = 0; i < n; i++) data[i] ^= buf[mk + (i & 3)];
        buf = buf.subarray(o + n);
        if (op === 8) { sock.end(frame(8, Buffer.alloc(0))); return; }
        if (op === 9) { sock.write(frame(10, data)); continue; }
        if (op === 0 || op === 1) { parts.push(data); if (fin) { const t = Buffer.concat(parts).toString(); parts = []; onText(c, t); } }
      }
    });
    // a closed socket leaves every room it was in, as on a real tracker
    sock.on('close', () => { for (const k of c.keys) { const [h, id] = k.split(' '), r = rooms.get(h); if (r && r.get(id) === c) r.delete(id); if (r && !r.size) rooms.delete(h); } });
    sock.on('error', () => { });
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ url: 'ws:' + '/'.repeat(2) + '127.0.0.1:' + srv.address().port, close: () => srv.close(), rooms })));
}
module.exports = tracker;
if (require.main === module) tracker(+process.argv[2] || 8090).then(t => console.log('tracker on ' + t.url));
