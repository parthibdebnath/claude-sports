// shared/tests/serve.js: a tiny static file server for trying the built resort locally and for the resort test
// Run: node shared/tests/serve.js [folder, default site] [port, default 8080], then open http://localhost:8080/
// Folder URLs serve their index.html, the same as the real host. Only listens on this machine
const http = require('http'), fs = require('fs'), path = require('path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
function serve(dir, port = 0) {
  const base = path.resolve(dir);
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    let f = path.join(base, path.normalize(p));
    if (!f.startsWith(base)) { res.writeHead(403); return res.end(); }
    try { if (fs.statSync(f).isDirectory()) { if (!p.endsWith('/')) { res.writeHead(301, { Location: p + '/' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '') }); return res.end(); } f = path.join(f, 'index.html'); } } catch (e) { }
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(data);
    });
  });
  const local = () => 'http:' + '/'.repeat(2) + '127.0.0.1:' + srv.address().port + '/';
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ srv, url: local() })));
}
module.exports = serve;
if (require.main === module) serve(process.argv[2] || 'site', +process.argv[3] || 8080).then(s => console.log('serving on ' + s.url));
