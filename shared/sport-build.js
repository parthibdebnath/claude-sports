// shared/sport-build.js: builds a game made on shared/sport.js. build(dir, name, desc) writes dir/index.html, one self-contained file
const fs = require('fs'), path = require('path');
module.exports = (dir, name, desc, art = ['art', 'figure'], data = []) => {   // art '3d': the game stands on the 3D stage   // data: more files of the game's own src/, loaded first
  const solid = art === '3d'; if (solid) art = ['stage', 'art', 'figure', 'people']; const sh = f => path.join(__dirname, f + '.js'), own = f => path.join(dir, 'src', f + '.js');
  const js = [sh('core'), ...art.map(sh), ...data.map(own), own('base'), own('sim'), sh('sport'), ...(solid ? [sh('arena')] : []), own('render'), own('ui')].map(f => fs.readFileSync(f, 'utf8')).join('\n');
  const html = require('./pack')(path.basename(dir), fs.readFileSync(path.join(__dirname, 'sport.html'), 'utf8').split('__NAME__').join(name).replace('__DESC__', desc), js);
  fs.writeFileSync(path.join(dir, 'index.html'), html); console.log('built', html.length, 'bytes');
};
