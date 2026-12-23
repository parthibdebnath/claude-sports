// Chess build: src/ -> index.html (one self-contained file, no dependencies, no network code)
// core.js is shared with the other resort games and comes first. engine.js is pure (no DOM): ui.js also starts a Web Worker from its source.
// ui.js comes last and calls boot()
const fs = require('fs'), path = require('path');
const dir = __dirname;
const files = ['../shared/core.js', '../shared/stage.js', '../shared/art.js', '../shared/figure.js', '../shared/people.js', 'src/base.js', 'src/engine.js', '../shared/arena.js', 'src/render.js', 'src/ui.js'];
const js = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const html = require('../shared/pack')('chess', fs.readFileSync(path.join(dir, 'src', 'shell.html'), 'utf8'), js);
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('built', html.length, 'bytes');
