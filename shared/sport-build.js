// shared/sport-build.js: builds a game made on shared/sport.js. build(dir, name, desc) writes dir/index.html, one self-contained file
const fs = require('fs'), path = require('path');
module.exports = (dir, name, desc, data = []) => {   // data: more files of the game's own src/, loaded first
  const sh = f => path.join(__dirname, f + '.js'), own = f => path.join(dir, 'src', f + '.js');
  const js = [...['core', 'stage', 'art', 'figure', 'people'].map(sh), ...data.map(own), own('base'), own('sim'), sh('sport'), sh('arena'), own('render'), own('ui')].map(f => fs.readFileSync(f, 'utf8')).join('\n');
  const html = require('./pack')(path.basename(dir), fs.readFileSync(path.join(__dirname, 'sport.html'), 'utf8').split('__NAME__').join(name).replace('__DESC__', desc), js);
  fs.writeFileSync(path.join(dir, 'index.html'), html); console.log('built', html.length, 'bytes');
};
