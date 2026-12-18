// resort/build.js: assembles the whole resort into ../site/ for hosting
//   site/index.html          the resort hub (resort/src/index.html)
//   site/sevens-rush/        sevens-rush/web/ (the minified multi-file build)
//   site/bowling/index.html  bowling/index.html (one file)
//   site/courts/index.html   courts/index.html (Rally Point: tennis and badminton, one file)
// Each game is its own page, so the hub loads none of them and leaving a game frees all of its memory
// Run from anywhere: node resort/build.js [--no-games]   (--no-games copies the existing game builds without rebuilding them)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), site = path.join(root, 'site');
const games = !process.argv.includes('--no-games');

if (games) {
  // sevens-rush/web needs terser and clean-css from sevens-rush/node_modules (npm install there)
  execFileSync(process.execPath, ['build-web.js'], { cwd: path.join(root, 'sevens-rush'), stdio: 'inherit' });
  execFileSync(process.execPath, ['build.js'], { cwd: path.join(root, 'bowling'), stdio: 'inherit' });
  execFileSync(process.execPath, ['build.js'], { cwd: path.join(root, 'courts'), stdio: 'inherit' });
}

fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
copy(path.join(root, 'resort/src/index.html'), path.join(site, 'index.html'));
const web = path.join(root, 'sevens-rush/web');
for (const f of fs.readdirSync(web)) if (!f.startsWith('.')) copy(path.join(web, f), path.join(site, 'sevens-rush', f));
copy(path.join(root, 'bowling/index.html'), path.join(site, 'bowling/index.html'));
copy(path.join(root, 'courts/index.html'), path.join(site, 'courts/index.html'));

let total = 0;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else total += fs.statSync(p).size; });
walk(site);
console.log(`site built: ${(total / 1024).toFixed(0)} KB in ${path.relative(process.cwd(), site) || '.'}`);
