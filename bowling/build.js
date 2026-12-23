// Bowling build: src/ -> index.html (one self-contained file, no dependencies)
const fs = require('fs'), path = require('path');
const dir = __dirname;
// core.js and net.js are shared with the other resort games. core.js comes first, online.js last and calls boot()
const files = ['../shared/core.js', '../shared/stage.js', '../shared/art.js', '../shared/figure.js', '../shared/people.js', 'src/base.js', 'src/sim.js', '../shared/arena.js', 'src/render.js', '../shared/net.js', 'src/ui.js', 'src/online.js'];
const js = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const html = require('../shared/pack')('bowling', fs.readFileSync(path.join(dir, 'src', 'shell.html'), 'utf8'), js);
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('built', html.length, 'bytes');
