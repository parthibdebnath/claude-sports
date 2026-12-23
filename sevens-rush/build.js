const fs=require('fs');
// shared/net.js (online play) and the drawing kit (stage.js, art.js, figure.js, people.js) load first, arena.js just before the renderer. online.js needs UI-free globals only and goes before ui.js, which boots
const js=[...['net','stage','art','figure','people'].map(f=>fs.readFileSync(`../shared/${f}.js`,'utf8')),...['engine','sim'].map(f=>fs.readFileSync(`src/${f}.js`,'utf8')),fs.readFileSync('../shared/arena.js','utf8'),...['render','online','ui'].map(f=>fs.readFileSync(`src/${f}.js`,'utf8'))].join('\n');
const html=require('../shared/pack')('sevens-rush',fs.readFileSync('src/shell.html','utf8'),js);
fs.writeFileSync('index.html',html);
console.log('built',html.length,'bytes');
