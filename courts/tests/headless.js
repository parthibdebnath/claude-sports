// courts/tests/headless.js: loads sim.js in Node (no browser) for fast checks of physics, rules and the CPU
// Used by logic.js. Exposes the sim's globals through a vm context
const fs = require('fs'), path = require('path'), vm = require('vm');
function loadSim() {
  const ctx = { Math, console, Sfx: new Proxy({}, { get: () => () => { } }) };
  vm.createContext(ctx);
  vm.runInContext(`const TAU=Math.PI*2;const clamp=(v,a,b)=>v<a?a:v>b?b:v;const lerp=(a,b,t)=>a+(b-a)*t;const rnd=(a,b)=>a+Math.random()*(b-a);
    const gauss=()=>{let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(TAU*v);};`
    + fs.readFileSync(path.join(__dirname, '../src/sim.js'), 'utf8')
    + `;this.X={STEP,SPORTS,SURFACES,TLEN,BLEN,CPU_LV,flight,simFlight,solveShot,TennisScore,BadScore,Match,netH};`, ctx);
  return ctx.X;
}
// play a whole CPU-v-CPU match with fast phases. Returns stats
function cpuMatch(X, sport, lv = [1, 1], len = 0, surf = 0) {
  const m = new X.Match({ sport, surf, len, players: [{ name: 'A', color: '#f00', cpu: lv[0] }, { name: 'B', color: '#00f', cpu: lv[1] }] });
  m.fast = true; const whys = {}, kinds = {}, rallies = []; let steps = 0, nan = false;
  const fx = () => { for (const f of m.fx) { if (f.k === 'point') { whys[f.why] = (whys[f.why] || 0) + 1; rallies.push(f.shots); } if (f.k === 'hit') kinds[f.kind] = (kinds[f.kind] || 0) + 1; } m.fx.length = 0; };
  while (m.phase !== 'over' && steps < 240 * 60 * 90) {
    m.control(1 / 60); for (let i = 0; i < 4; i++) { m.step(); steps++; } fx();
    const b = m.ball; if (![b.x, b.y, b.z, ...m.players.flatMap(p => [p.x, p.y])].every(Number.isFinite)) { nan = true; break; }
  }
  return { over: m.phase === 'over', winner: m.score.winner, secs: Math.round(steps / 240), whys, kinds, avgRally: +(rallies.reduce((a, b) => a + b, 0) / rallies.length).toFixed(2), maxRally: Math.max(...rallies), pts: rallies.length, nan, score: m.score };
}
module.exports = { loadSim, cpuMatch };
if (require.main === module) {
  const X = loadSim();
  for (const sp of ['tennis', 'badminton']) for (let i = 0; i < 2; i++) { const r = cpuMatch(X, sp, [1, 1], 0); delete r.score; console.log(sp, JSON.stringify(r)); }
}
