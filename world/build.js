// The resort world build: shared kit + src/ -> index.html (one self-contained file, no dependencies, no network code)
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const js = ['../shared/core.js', '../shared/stage.js', '../shared/art.js', '../shared/figure.js', '../shared/people.js', '../shared/arena.js', ...['map', 'sim', 'base', 'kit', 'places', 'fountain', 'scene', 'render', 'ui'].map(f => `src/${f}.js`)].map(rd).join('\n');
const html = require('../shared/pack')('world', rd('src/world.html').split('__NAME__').join('Claude Sports Resort').replace('__DESC__', 'A sunny island to walk around, with a building or a pitch for each of twenty-seven games. Keyboard, gamepad, mouse or touch.'), js);
fs.writeFileSync(path.join(__dirname, 'index.html'), html); console.log('built', html.length, 'bytes');
