// Starlight Lanes build: src/ -> index.html (one self-contained file, no dependencies)
const fs = require('fs'), path = require('path');
const dir = __dirname;
// net.js is shared with the other resort games. online.js comes last and calls boot()
const files = ['src/core.js', 'src/sim.js', 'src/render.js', '../shared/net.js', 'src/ui.js', 'src/online.js'];
const js = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const html = fs.readFileSync(path.join(dir, 'src', 'shell.html'), 'utf8').replace('/*__GAME__*/', () => js);
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('built', html.length, 'bytes');
