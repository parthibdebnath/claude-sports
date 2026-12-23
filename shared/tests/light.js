// shared/tests/light.js: does the light (shared/post.js) belong to each place? Run from the repo root after building: node shared/tests/light.js [GAME…]
// Reads the air pass (what is added in rgb, the clouds' shade in alpha) straight from the graphics card, on the software renderer. Expect "light ok"
//   same: two places must not be lit by the same picture   corner: no fixed glow in the top right   moves: it changes in 4 seconds at 4 of 5 moments, but never jumps in a frame
//   stays: seen from above, cloud shadows lie on the ground when the camera moves   blocked: something in front of the sun cuts its beams
//   A game on the 3D stage (shared/stage.js) is checked by its picture at full quality instead: neither black nor burnt out, a real range of tones, colour
//   dark: nothing shines at night. DIR=folder reads <folder>/<page>.html instead, for an older build. About a minute for all of them
const path = require('path'), { chromium, url, wait } = require('./pw.js'), { PRESETS } = require('./perf.js'), root = path.join(__dirname, '../..');
const ABOVE = ['golf', 'racing', 'frisbee', 'discgolf', 'sevens', 'world', 'football'], SUN = ['volleyball', 'skiing', 'waterslides', 'athletics'];
const ALL = ['sevens', 'tennis', 'badminton', 'golf', 'racing', 'discgolf', 'chess', 'volleyball', 'icehockey', 'football', 'frisbee', 'basketball', 'pool', 'tabletennis', 'curling', 'sumo', 'dodgeball', 'skiing', 'athletics', 'waterslides', 'carfootball', 'pinball', 'wordbomb', 'wikirace', 'world', 'bowling', 'bumper', 'airhockey'];
const GW = 48, GH = 27;
const KIT = () => { window.__air = (t, dx, dim = 1) => {   // the air at second t as a small picture, [r g b shade] in 0..1, the top row first
  const gl = Post.gl; Post.t = t; if (Post.dim !== undefined) Post.dim = dim; Post.draw(); const b = Post.bufs[7], p = new Uint8Array(b.w * b.h * 4), o = []; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.readPixels(0, 0, b.w, b.h, gl.RGBA, gl.UNSIGNED_BYTE, p);
  for (let y = 0; y < 27; y++) for (let x = 0; x < 48; x++) { const i = ((Math.floor((26.5 - y) / 27 * b.h)) * b.w + Math.min(b.w - 1, Math.max(0, Math.floor((x + .5) / 48 * b.w + (dx || 0) / 4)))) * 4; o.push((p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255, p[i + 3] / 255); } return o; }; };
const near = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; }, most = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
const only = (a, k) => a.filter((v, i) => i % 2 === k), corr = (a, b) => { const n = a.length, m = a.reduce((x, y) => x + y) / n, q = b.reduce((x, y) => x + y) / n; let s = 0, u = 0, v = 0; for (let i = 0; i < n; i++) { s += (a[i] - m) * (b[i] - q); u += (a[i] - m) ** 2; v += (b[i] - q) ** 2; } return u < 1e-4 * n / 10 || v < 1e-4 * n / 10 ? 0 : s / Math.sqrt(u * v); };
// the finished picture of a 3D stage, read from a screenshot
async function stage3(p, id, err) {
  const buf = await p.locator('#stage').screenshot(), px = await p.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = 96; c.height = 54; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 54); return [...g.getImageData(0, 0, 96, 54).data]; }, buf.toString('base64'));
  const L = [], bad = err.length ? ['page error: ' + err[0]] : []; let sat = 0; for (let i = 0; i < px.length; i += 4) { const a = px[i], b = px[i + 1], c = px[i + 2]; L.push((a * .3 + b * .59 + c * .11) / 255); sat += (Math.max(a, b, c) - Math.min(a, b, c)) / 255; } sat /= L.length;
  const s = [...L].sort((a, b) => a - b), mean = L.reduce((a, b) => a + b) / L.length, lo = s[s.length * .05 | 0], hi = s[s.length * .95 | 0], white = L.filter(v => v > .985).length / L.length, black = L.filter(v => v < .012).length / L.length;
  if (mean < .07) bad.push('too dark'); if (mean > .82) bad.push('washed out'); if (hi - lo < .2) bad.push('flat'); if (white > .06) bad.push('burnt out'); if (black > .25) bad.push('black holes'); if (sat < .06) bad.push('no colour');
  return { id, bad, note: `3D  mean ${mean.toFixed(2)}  range ${lo.toFixed(2)}-${hi.toFixed(2)}  white ${(white * 100).toFixed(1)}%  black ${(black * 100).toFixed(1)}%  colour ${sat.toFixed(2)}` };
}
async function game(b, id) {
  const P = PRESETS[id] && PRESETS[id].file ? PRESETS[id] : { file: path.join(root, id === 'tennis' || id === 'badminton' ? 'courts' : id, 'index.html'), q: id === 'tennis' || id === 'badminton' ? '&sport=' + id : '' };
  const f = process.env.DIR ? path.join(process.env.DIR, path.basename(path.dirname(P.file)) + '.html') : P.file, p = await b.newPage({ viewport: { width: 960, height: 540 } }), err = [], bad = []; p.on('pageerror', e => err.push(e.message));
  const u = await url(f), q = (P.q || '').replace('?', '&'); await p.goto(u + (u.includes('?') ? '&' : '?') + 'light=on' + q); await wait(900); const three = await p.evaluate(() => typeof Stage !== 'undefined'); if (!three) await p.evaluate(KIT); if (P.start) await p.evaluate(P.start); await wait(1200); if (three) { const r = await stage3(p, id, err); await p.close(); return r; }
  const r = await p.evaluate(([above, sun]) => {
    if (!Post.on) return null; const o = { a: __air(20), b: __air(20 + 1 / 60), more: [40, 60, 80, 100].map(t => [__air(t), __air(t + 4)]), c: __air(24), night: __air(20, 0, 0), L: Post.L };
    if (above) {   // the game's own camera goes 80 px to the right, so the ground must go 80 px to the left
      const V = typeof View !== 'undefined' ? View : {}, C = typeof Cam !== 'undefined' ? Cam : {}; if (V.s && V.e === V.e) { V.e -= 80; o.moved = __air(20, -80); V.e += 80; } else if (V.F > 1) { const x = V.cx, k = V.F / Math.hypot(V.Dy, V.Hz); V.cx = x + 80 / k; o.moved = __air(20, -80); V.cx = x; } else { const x = C.x; C.x = x + 80 / (C.k || C.K || C.z); o.moved = __air(20, -80); C.x = x; } }
    if (sun) { const g = Post.cv.getContext('2d'), s = window.SUN_AT || [innerWidth * Post.L.sun[0], innerHeight * (1 - Post.L.sun[1])], k = Post.cv.width / innerWidth; o.sun = s; g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#000'; g.fillRect(s[0] - 300, s[1] - 60, 600, 200); g.restore(); o.cut = __air(20); }
    return o; }, [ABOVE.includes(id), SUN.includes(id)]);
  await p.close(); if (err.length) bad.push('page error: ' + err[0]); if (!r) return { id, bad: ['the light did not start'] };
  const lit = only(r.a, 0), sh = only(r.a, 1), sum = lit.reduce((x, y) => x + y) / lit.length, any = sum > .004 || Math.min(...sh) < .97, all = [[r.a, r.c], ...r.more].map(q => near(q[0], q[1])).sort((x, y) => x - y), mv = all[1], jump = most(r.a, r.b); let note = `light ${sum.toFixed(3)} shade ${(1 - Math.min(...sh)).toFixed(2)} moves ${mv.toFixed(4)} jump ${jump.toFixed(3)}`;
  if (any && mv < .002) bad.push('it stands still for long'); if (jump > .06) bad.push('it jumps');
  let cor = 0, rest = 0; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (x > 38 && y < 6) cor += lit[y * GW + x] / 54; else rest += lit[y * GW + x] / (GW * GH - 54); r.corner = cor > .05 && cor > rest * 2.5 && !r.sun && !(r.L.pane);
  if (id === 'sevens' || id === 'world') { if (Math.max(...only(r.night, 0)) > .04 || Math.min(...only(r.night, 1)) < .98) bad.push('sunlight at night'); }
  if (r.moved) { const w = [], z = []; for (let y = 0; y < GH; y++) for (let x = 6; x < GW - 6; x++) { w.push(sh[y * GW + x]); z.push(r.moved[(y * GW + x) * 2 + 1]); } if (Math.min(...sh) < .97) { const d = near(w, z); note += ` stays ${d.toFixed(3)}`; if (d > .012) bad.push('the shadows slide over the ground'); } }
  if (r.cut) { let was = 0, now = 0; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if ((y + .5) * 20 > r.sun[1] + 160) { was += lit[y * GW + x]; now += r.cut[(y * GW + x) * 2]; } note += ` blocked ${(100 - now / was * 100 || 0).toFixed(0)}%`; if (was / lit.length < .003) bad.push('no sunbeams'); else if (now > was * .6) bad.push('beams go through things'); }
  if (r.corner) bad.push('a glow in the top right corner'); return { id, bad, note, lit, sh, any, sum };
}
(async () => {
  const ids = process.argv.length > 2 ? process.argv.slice(2) : [...ALL], res = [], b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([0, 1, 2].map(async () => { for (let id; (id = ids.shift());) { try { res.push(await game(b, id)); } catch (e) { res.push({ id, bad: [e.message.split('\n')[0]] }); } } })); await b.close();
  // the added light of any two places next to each other in shape: spotlit halls share their lamps by right, a sky does not
  const day = res.filter(r => r.lit && r.sum > .006 && !['icehockey', 'football', 'basketball', 'pool', 'tabletennis', 'curling', 'sumo', 'dodgeball', 'carfootball', 'badminton', 'pinball', 'wordbomb', 'bowling', 'bumper', 'airhockey'].includes(r.id)); for (const r of day) { const like = day.filter(q => q !== r && corr(r.lit, q.lit) > .85).map(q => q.id); if (like.length) r.bad.push('the same light as ' + like.join(', ')); }
  let fail = 0; for (const r of res) { if (r.bad.length) fail++; console.log((r.bad.length ? 'FAIL ' : 'ok   ') + r.id.padEnd(12) + (r.note || '') + (r.bad.length ? '  <- ' + r.bad.join('; ') : '')); } console.log(fail ? `light FAILED (${fail})` : 'light ok'); process.exit(fail ? 1 : 0);
})();
