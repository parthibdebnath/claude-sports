// Builds a minified, multi-file copy of the game for static hosting in web/
const fs = require('fs'), path = require('path');
const T = ''; // terser + clean-css come from devDependencies (npm install)
const { minify } = require(T + 'terser');
const CleanCSS = require(T + 'clean-css');
(async () => {
  const out = path.join(__dirname, 'web');
  // Clear old build files but keep dotfiles (web/.vercel links the Vercel project, web/.gitignore).
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (!f.startsWith('.')) fs.rmSync(path.join(out, f), { recursive: true, force: true });
  // net.js and the drawing kit are shared with the other resort games and have to load first
  const shared = ['net', 'stage', 'art', 'figure', 'people'], names = [...shared, 'engine', 'sim', 'arena', 'render', 'online', 'ui'], tags = [];
  for (const n of names) {
    const src = fs.readFileSync(shared.includes(n) || n === 'arena' ? path.join(__dirname, '..', 'shared', n + '.js') : path.join(__dirname, 'src', n + '.js'), 'utf8');
    const r = await minify(src, { compress: { passes: 2 }, mangle: true, format: { ascii_only: false, max_line_len: 480, quote_style: 1 } });
    fs.writeFileSync(path.join(out, n + '.js'), r.code);
    tags.push(`<script src="${n}.js"></script>`);
  }
  // the light, the first-play card and medals (shared/pack.js), after the kit they draw with and before the game
  const kit = require('../shared/pack').parts('sevens-rush', shared.map(n => fs.readFileSync(path.join(__dirname, '../shared', n + '.js'), 'utf8')).join('\n'));
  fs.writeFileSync(path.join(out, 'resort.js'), (await minify(kit.js, { compress: { passes: 2 }, mangle: true, format: { max_line_len: 480, quote_style: 1 } })).code); tags.splice(shared.length, 0, '<script src="resort.js"></script>');
  let html = fs.readFileSync(path.join(__dirname, 'src', 'shell.html'), 'utf8').replace('</style>', () => kit.css + '\n</style>');
  html = html.replace(/<style>([\s\S]*?)<\/style>/, (m, css) => { fs.writeFileSync(path.join(out, 'style.css'), new CleanCSS({ level: 1 }).minify(css).styles.replace(/}/g, '}\n')); return '<link rel="stylesheet" href="style.css">'; });
  html = html.replace(/<script>\s*\/\*__GAME__\*\/\s*<\/script>/, () => tags.join('\n'));
  html = html.replace(/\n\s+/g, '\n');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  for (const f of ['index.html', 'style.css']) { const p = path.join(out, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/"/g, "'")); }
  for (const f of fs.readdirSync(out)) if (!f.startsWith('.')) console.log(f, fs.statSync(path.join(out, f)).size);
})();
