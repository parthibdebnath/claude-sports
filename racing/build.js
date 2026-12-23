// Racing build: src/ -> index.html (one self-contained file, no dependencies)
// core.js is shared with the other resort games and comes first. net.js (online play) comes before ui.js. online.js comes last and calls boot()
const fs = require('fs'), path = require('path');
const dir = __dirname;
const files = ['../shared/core.js', '../shared/art.js', 'src/base.js', 'src/sim.js', 'src/render.js', '../shared/net.js', 'src/ui.js', 'src/online.js'];
const js = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const html = require('../shared/pack')('racing', fs.readFileSync(path.join(dir, 'src', 'shell.html'), 'utf8'), js);
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('built', html.length, 'bytes');
