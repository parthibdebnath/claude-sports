// resort/build.js: assembles the whole resort into ../site/ for hosting
//   site/index.html          the resort hub (resort/src/index.html)
//   site/sevens-rush/        sevens-rush/web/ (the minified multi-file build)
//   site/bowling/index.html  bowling/index.html (one file)
//   site/courts/index.html   courts/index.html (Tennis and Badminton: tennis and badminton, one file)
//   site/golf/index.html     golf/index.html (one file)
//   site/racing/index.html   racing/index.html (one file)
//   site/world/index.html    world/index.html (the island you walk around, one file)
//   site/airhockey/, site/discgolf/, site/bumper/   one index.html each, the same way
// Each game is its own page, so the hub loads none of them and leaving a game frees all of its memory
// Run from anywhere: node resort/build.js [--no-games]   (--no-games copies the existing game builds without rebuilding them)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), site = path.join(root, 'site');
const games = !process.argv.includes('--no-games');
// games that their own build.js turns into one index.html
const ONE_FILE = ['bowling', 'courts', 'golf', 'racing', 'airhockey', 'discgolf', 'bumper', 'chess', 'volleyball', 'icehockey', 'football', 'frisbee', 'basketball', 'pool', 'tabletennis', 'curling', 'sumo', 'dodgeball', 'skiing', 'athletics', 'waterslides', 'carfootball', 'pinball', 'wordbomb', 'wikirace', 'world'];

if (games) {
  // sevens-rush/web needs terser and clean-css from sevens-rush/node_modules (npm install there)
  execFileSync(process.execPath, ['build-web.js'], { cwd: path.join(root, 'sevens-rush'), stdio: 'inherit' });
  for (const g of ONE_FILE) execFileSync(process.execPath, ['build.js'], { cwd: path.join(root, g), stdio: 'inherit' });
}

fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
// a game page copied into the site sets window.RESORT, so it shows the way back to the hub (FROM_RESORT in its ui.js)
// the standalone builds stay as they are, and the links need no query string
// '#world=ID' in the address means the player walked in from the island, so the way back is the island, at that door
const WAY = `<script>window.RESORT = /^#world=/.test(location.hash) ? '../world/index.html#' + location.hash.slice(7) : '../index.html'</script>`;
const copyGame = (from, to) => {
  const html = fs.readFileSync(from, 'utf8');
  if (!html.includes('<head>')) throw new Error(from + ' has no <head> to mark as a resort page');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, html.replace('<head>', () => '<head>\n' + WAY));
};
// the hub's own pictures and the drawing kit they use go into its one page
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
// the picture of the island is painted by the island's own code, kept in a function so that its names stay apart from the cards'
const ISLE = 'const Isle = (() => {\n' + ['map', 'paint', 'places', 'fountain', 'scene'].map(f => read(`world/src/${f}.js`)).join('\n') + '\nScene.TY = TY; return Scene; })();';
fs.writeFileSync(path.join(site, 'index.html'), read('resort/src/index.html').replace('/*__MEDAL__*/', () => read('shared/ui.css').split('\n').filter(l => l.startsWith('.medal{') || l.startsWith('.medal::') || l.startsWith('.medal i')).join('\n')).replace('/*__ART__*/', () => ['shared/pass.js', 'shared/art.js', 'shared/figure.js', 'resort/src/art.js'].map(read).join('\n') + '\n' + ISLE));
const web = path.join(root, 'sevens-rush/web');
// web/ also holds .gitignore and .vercel/ for the Vercel deploy, which the site does not need
for (const f of fs.readdirSync(web)) if (!f.startsWith('.')) (f === 'index.html' ? copyGame : copy)(path.join(web, f), path.join(site, 'sevens-rush', f));
for (const g of ONE_FILE) copyGame(path.join(root, g, 'index.html'), path.join(site, g, 'index.html'));

let total = 0;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else total += fs.statSync(p).size; });
walk(site);
console.log(`site built: ${(total / 1024).toFixed(0)} KB in ${path.relative(process.cwd(), site) || '.'}`);
