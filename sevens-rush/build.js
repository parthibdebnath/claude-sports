const fs=require('fs');
// shared/net.js (online play) and the drawing kit (art.js, figure.js) load first. online.js needs UI-free globals only and goes before ui.js, which boots
const js=[...['net','art','figure'].map(f=>fs.readFileSync(`../shared/${f}.js`,'utf8')),...['engine','sim','render','online','ui'].map(f=>fs.readFileSync(`src/${f}.js`,'utf8'))].join('\n');
const html=require('../shared/pack')('sevens-rush',fs.readFileSync('src/shell.html','utf8'),js);
fs.writeFileSync('index.html',html);
console.log('built',html.length,'bytes');
