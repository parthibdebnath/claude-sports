const fs=require('fs');
// shared/net.js (online play) loads first so the game scripts can see Net. online.js needs UI-free globals only and goes before ui.js, which boots
const js=[fs.readFileSync('../shared/net.js','utf8'),...['engine','sim','render','online','ui'].map(f=>fs.readFileSync(`src/${f}.js`,'utf8'))].join('\n');
const html=fs.readFileSync('src/shell.html','utf8').replace('/*__GAME__*/',()=>js);
fs.writeFileSync('index.html',html);
console.log('built',html.length,'bytes');
