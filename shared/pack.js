// shared/pack.js: what every game's page gets on top of the game: the light (post.js; games on the 3D stage bring their own), the first-play card (coach.js with the game's own lesson
// and hub picture), medals (pass.js) and the shared look of titles and menus (ui.css). pack(id, shell, js) → html, called by each game's build.js
// pack.parts(id, js) gives the same scripts and styles alone, for builds that write separate files. Comments and indents are dropped, the rest is left readable
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), LESSONS = require('./lessons'), LOOKS = require('./looks');
const slim = s => s.split('\n').filter(l => !/^\s*\/\//.test(l)).map(l => l.replace(/^\s+/, '')).join('\n');
// the hub's picture of a game with just the helpers it needs: art.js is cut at its top-level statements, then names are followed
const ART = { 'sevens-rush': 'football', football: 'gridiron', icehockey: 'hockey' };   // a picture's function when it is not called after its game
const ids = id => id === 'courts' ? ['tennis', 'badminton'] : [id];
function cardArt(id, src) {
  const defs = {}, use = new Set(), out = new Set(); let top = [];
  for (const l of fs.readFileSync(path.join(__dirname, '../resort/src/art.js'), 'utf8').split('\n')) { if (/^\s*\/\//.test(l)) continue; if (/^[ })]/.test(l)) top[top.length - 1] += '\n' + l.trim(); else if (l) top.push(l); }
  for (const s of top) { const f = /^(?:function|const) (\w+)/.exec(s)[1]; defs[f] = s; if (f === 'TAU') defs.S = defs.FACE = s; }
  const add = n => { if (use.has(n) || !defs[n]) return; use.add(n); for (const m of defs[n].match(/[A-Za-z_]\w*/g)) if (m !== n) add(m); out.add(defs[n]); };
  const fns = ids(id).map(i => [i, ART[i] || i]); for (const [, f] of fns) { if (!defs[f]) throw new Error('no picture for ' + f); add(f); }
  const js = [...out].join('\n'), kit = /^const Art = /m.test(src) ? '' : slim(rd('art.js')) + '\n', fig = /actor\(|Art\.(person|fig|solve)/.test(js) && !/function solve\(f, dt/.test(src) ? slim(rd('figure.js')) + '\n' : '';
  // made on first use, because the kit it draws with is declared by the game's own script further down
  return `const CardArt = () => CardArt.v = CardArt.v || (() => {\n${kit}${fig}${js}\nreturn { ${fns.map(([i, f]) => `'${i}': ${f}`).join(', ')} }; })();`;
}
// ui.css is drawn in violet. For a game it is turned to that game's own hue: every violet keeps its brightness as the eye sees it, other colours stay
function toned(css, [hue, str]) {
  const lum = c => 0.2126 * (c[0] / 255) ** 2.2 + 0.7152 * (c[1] / 255) ** 2.2 + 0.0722 * (c[2] / 255) ** 2.2;
  const turn = c => {
    const a = Math.max(...c), b = Math.min(...c), d = a - b, l = (a + b) / 510; if (d < 6) return c; const h = 60 * (a === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : a === c[1] ? 2 + (c[2] - c[0]) / d : 4 + (c[0] - c[1]) / d); if (h < 235 || h > 285) return c;
    const s = Math.min(1, d / 255 / (1 - Math.abs(2 * l - 1))) * str, H = (h - 262 + hue + 360) % 360, make = L => [0, 8, 4].map(n => { const k = (n + H / 30) % 12; return 255 * (L - s * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }), Y = lum(c); let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; lum(make(m)) < Y ? lo = m : hi = m; }
    const e = l * 0.35 + hi * 0.65; return make(e).map(Math.round);
  };
  return css.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/g, x => { const q = x.length === 4 ? x.replace(/[0-9a-f]/g, '$&$&') : x, c = [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16)), t = turn(c); return t === c ? x : '#' + t.map(v => v.toString(16).padStart(2, '0')).join(''); })
    .replace(/(rgba\(|--night:)(\d+),(\d+),(\d+)/g, (m, a, r, g, b) => a + turn([+r, +g, +b]).join(','));
}
// id: the game's folder. src: its scripts joined, to see which parts of the drawing kit it brings itself
function parts(id, src) {
  const look = Object.assign({}, LOOKS[id]), tone = look.tone || [262, 1], L = Object.fromEntries(ids(id).filter(i => LESSONS[i]).map(i => [i, LESSONS[i]])), w = id === 'world'; if (id === 'courts') look.by = { tennis: LOOKS.tennis, badminton: LOOKS.badminton };
  return {
    js: [`window.LOOK = ${JSON.stringify({ ...look, tone: undefined })};\nwindow.GAME_ID = '${id}';\nwindow.LESSONS = ${JSON.stringify(L)};`, ...(w ? [] : [cardArt(id, src)]), ...(w ? ['post', 'pass'] : [...(/^const Stage = /m.test(src) ? [] : ['post']), 'coach', 'pass']).map(f => slim(rd(f + '.js')))].join('\n'),
    css: toned(slim(rd('ui.css').replace(/\/\*[^]*?\*\/\n?/g, '')), tone) + `\n:root{--c1:${look.c[0]};--c2:${look.c[1]}}`,
  };
}
// shell: the page with /*__GAME__*/ in its script tag. js: the game's scripts joined. Gives the finished page
module.exports = (id, shell, js) => {
  const p = parts(id, js), tag = /<script>\s*\/\*__GAME__\*\/\s*<\/script>/; if (!tag.test(shell) || !shell.includes('</head>')) throw new Error(id + ': the shell has no place for the game');
  return shell.replace('</head>', () => `<style>\n${p.css}\n</style>\n</head>`).replace(tag, () => `<script>\n${p.js}\n</script>\n<script>\n${js}\n</script>`);
};
module.exports.parts = parts;
