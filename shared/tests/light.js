// shared/tests/light.js: is every place well lit? Run from the repo root after building: node shared/tests/light.js [GAME…]. Expect "light ok"
// Reads the finished picture at full quality on the software renderer: neither black nor burnt out, a real range of tones, colour, and no two places alike. About a minute for all of them
const path = require('path'), { chromium, url, wait } = require('./pw.js'), { PRESETS } = require('./perf.js'), root = path.join(__dirname, '../..');
const ALL = ['sevens', 'tennis', 'badminton', 'golf', 'racing', 'discgolf', 'chess', 'volleyball', 'icehockey', 'football', 'frisbee', 'basketball', 'pool', 'tabletennis', 'curling', 'sumo', 'dodgeball', 'skiing', 'athletics', 'waterslides', 'carfootball', 'pinball', 'wordbomb', 'wikirace', 'world', 'bowling', 'bumper', 'airhockey'];
// the finished picture of a 3D stage, read from a screenshot
async function stage3(p, id, err) {
  const buf = await p.locator('#stage').screenshot(), px = await p.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = 96; c.height = 54; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 54); return [...g.getImageData(0, 0, 96, 54).data]; }, buf.toString('base64'));
  const L = [], bad = err.length ? ['page error: ' + err[0]] : []; let sat = 0; for (let i = 0; i < px.length; i += 4) { const a = px[i], b = px[i + 1], c = px[i + 2]; L.push((a * .3 + b * .59 + c * .11) / 255); sat += (Math.max(a, b, c) - Math.min(a, b, c)) / 255; } sat /= L.length;
  const s = [...L].sort((a, b) => a - b), mean = L.reduce((a, b) => a + b) / L.length, lo = s[s.length * .05 | 0], hi = s[s.length * .95 | 0], white = L.filter(v => v > .985).length / L.length, black = L.filter(v => v < .012).length / L.length;
  if (mean < .07) bad.push('too dark'); if (mean > .82) bad.push('washed out'); if (hi - lo < .2) bad.push('flat'); if (white > .06) bad.push('burnt out'); if (black > .25) bad.push('black holes'); if (sat < .06) bad.push('no colour');
  const thumb = []; for (let y = 0; y < 9; y++) for (let x = 0; x < 16; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let q = 0; q < 36; q++) v += px[((y * 6 + (q / 6 | 0)) * 96 + x * 6 + q % 6) * 4 + c]; thumb.push(v / 36); }
  return { id, bad, px: thumb, note: `mean ${mean.toFixed(2)}  range ${lo.toFixed(2)}-${hi.toFixed(2)}  white ${(white * 100).toFixed(1)}%  black ${(black * 100).toFixed(1)}%  colour ${sat.toFixed(2)}` };
}
async function game(b, id) {
  const P = PRESETS[id] && PRESETS[id].file ? PRESETS[id] : { file: path.join(root, id === 'tennis' || id === 'badminton' ? 'courts' : id, 'index.html'), q: id === 'tennis' || id === 'badminton' ? '&sport=' + id : '' };
  const f = process.env.DIR ? path.join(process.env.DIR, path.basename(path.dirname(P.file)) + '.html') : P.file, p = await b.newPage({ viewport: { width: 960, height: 540 } }), err = [], bad = []; p.on('pageerror', e => err.push(e.message));
  const u = await url(f), q = (P.q || '').replace('?', '&'); await p.goto(u + (u.includes('?') ? '&' : '?') + 'light=on' + q); await wait(900); if (P.start) await p.evaluate(P.start); await wait(1200); const r = await stage3(p, id, err); await p.close(); return r;
}
(async () => {
  const ids = process.argv.length > 2 ? process.argv.slice(2) : [...ALL], res = [], b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([0, 1, 2].map(async () => { for (let id; (id = ids.shift());) { try { res.push(await game(b, id)); } catch (e) { res.push({ id, bad: [e.message.split('\n')[0]] }); } } })); await b.close();
  // no two places may look alike: the same colours in the same parts of the picture
  let top = [0]; for (let i = 0; i < res.length; i++) for (let j = 0; j < i; j++) { const a = res[i], b = res[j]; if (!a.px || !b.px) continue; let d = 0; for (let k = 0; k < a.px.length; k++) d += Math.abs(a.px[k] - b.px[k]); d = d / a.px.length / 255; top.push([d, a.id, b.id]); if (d < 0.07) a.bad.push('looks like ' + b.id); }
  top = top.slice(1).sort((a, b) => a[0] - b[0]).slice(0, 3); if (top.length) console.log('most alike: ' + top.map(q => `${q[1]} and ${q[2]} ${q[0].toFixed(3)}`).join(', '));
  let fail = 0; for (const r of res) { if (r.bad.length) fail++; console.log((r.bad.length ? 'FAIL ' : 'ok   ') + r.id.padEnd(12) + (r.note || '') + (r.bad.length ? '  <- ' + r.bad.join('; ') : '')); } console.log(fail ? `light FAILED (${fail})` : 'light ok'); process.exit(fail ? 1 : 0);
})();
