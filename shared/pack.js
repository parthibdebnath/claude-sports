// shared/pack.js: what every game's page gets on top of the game: the first-play card (coach.js with the game's own lesson), medals (pass.js) and the shared look
// of titles and menus (ui.css) in the game's own colours (looks.js). pack(id, shell, js) → html, called by each game's build.js
// pack.parts(id) gives the same scripts and styles alone, for builds that write separate files. Comments and indents are dropped, the rest is left readable
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), LESSONS = require('./lessons'), LOOKS = require('./looks');
const slim = s => s.split('\n').filter(l => !/^\s*\/\//.test(l)).map(l => l.replace(/^\s+/, '')).join('\n');
const ids = id => id === 'courts' ? ['tennis', 'badminton'] : [id];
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
// id: the game's folder
function parts(id) {
  const look = Object.assign({}, LOOKS[id]), tone = look.tone || [262, 1], L = Object.fromEntries(ids(id).filter(i => LESSONS[i]).map(i => [i, LESSONS[i]])), w = id === 'world'; if (id === 'courts') look.by = { tennis: LOOKS.tennis, badminton: LOOKS.badminton };
  return {
    js: [`window.LOOK = ${JSON.stringify({ ...look, tone: undefined })};\nwindow.GAME_ID = '${id}';\nwindow.LESSONS = ${JSON.stringify(L)};`, ...[...(w ? [] : ['coach']), 'pass'].map(f => slim(rd(f + '.js')))].join('\n'),
    css: toned(slim(rd('ui.css').replace(/\/\*[^]*?\*\/\n?/g, '')), tone) + `\n:root{--c1:${look.c[0]};--c2:${look.c[1]}}`,
  };
}
// shell: the page with /*__GAME__*/ in its script tag. js: the game's scripts joined. Gives the finished page
module.exports = (id, shell, js) => {
  const p = parts(id), tag = /<script>\s*\/\*__GAME__\*\/\s*<\/script>/; if (!tag.test(shell) || !shell.includes('</head>')) throw new Error(id + ': the shell has no place for the game');
  return shell.replace('</head>', () => `<style>\n${p.css}\n</style>\n</head>`).replace(tag, () => `<script>\n${p.js}\n</script>\n<script>\n${js}\n</script>`);
};
module.exports.parts = parts;
