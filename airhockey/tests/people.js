// airhockey/tests/people.js: N matches of one kind of person (tests/person.js) against one level, in plain Node. Used by logic.js, which runs all pairings side by side
// node tests/people.js newcomer 0 24 → {"win":…,"t": seconds a match,"top": fastest puck,"long": matches over ten minutes,"goals": the person's,"own": of those, off the CPU's own mallet}
const fs = require('fs'), path = require('path'), vm = require('vm'); let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;   // the same matches every time
const src = fs.readFileSync(path.join(__dirname, '../../shared/core.js'), 'utf8').match(/^const (TAU|clamp|lerp|rnd|gauss)\b.*$/gm).join('\n') + '\n' + fs.readFileSync(path.join(__dirname, '../src/sim.js'), 'utf8') + '\n;({ Match, fold, M_PTR, PTR_TAU })', Q = vm.runInThisContext(src);
const V = { fold: Q.fold, proj(x, y) { V.PX = x; V.PY = y; } }, { KINDS, bot } = require('./person.js')(V), [kind, level, n] = [process.argv[2], +process.argv[3], +process.argv[4] || 24], r = { win: 0, t: 0, top: 0, long: 0, goals: 0, own: 0 };
for (let k = 0; k < n; k++) {
  const M = new Q.Match({ cpu: level, goals: 5, first: k % 2 }), B = bot(KINDS[kind], 11 + k * 71), m = M.m[0]; let X = m.x, Y = m.y; const mouse = (_, x, y) => { X = x; Y = y; };
  for (let f = 0; f < 60 * 900 && M.phase !== 'over'; f++) { B(M, { now: f / 60, mouse }); m.cap = Q.M_PTR; m.tau = Q.PTR_TAU; for (let i = 0; i < 4; i++) { m.aim(X, Y); M.step(); } for (const e of M.ev) if (e.k === 'goal' && e.side === 0) { r.goals += 1 / n; if (M.last === 1) r.own += 1 / n; } M.ev.length = 0; }
  if (M.win === 0) r.win++; if (M.t > 600) r.long++; r.t += M.t / n; r.top = Math.max(r.top, M.top);
}
console.log(JSON.stringify(r));
