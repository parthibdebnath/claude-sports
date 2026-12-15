const fs=require('fs');
const js=['engine','sim','render','ui'].map(f=>fs.readFileSync(`src/${f}.js`,'utf8')).join('\n');
const html=fs.readFileSync('src/shell.html','utf8').replace('/*__GAME__*/',()=>js);
fs.writeFileSync('index.html',html);
console.log('built',html.length,'bytes');
