// Offside: scripted positions must be called (or not) as the laws say, and CPU matches
// with offside on must stay healthy. Usage: node tests/offside.js [matches]
// Expect every line "ok" and "no errors"
const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const N=+process.argv[2]||6;
 // [name, passer x, receiver x, receiver y, defender line x, restart, expect offside]
 const cases=[
  ['clearly offside', 5, 15, 0, 10, null, true],
  ['behind the line', 5, 9.4, 0, 10, null, false],
  ['level (tolerance)', 5, 10.2, 0, 10, null, false],
  ['behind the ball', 16, 15, 6, 10, null, false],
  ['own half', -15, -2, 0, -5, null, false],
  ['from a throw-in', 5, 15, 0, 10, 'throw', false],
  ['from a free kick', 5, 15, 0, 10, 'free', true],
 ];
 let fails=0;
 for (const c of cases) {
  const r = await p.evaluate(([name,ax,rx,ry,lx,rs,want])=>{
   const m=new Match({home:3,away:9,ctrls:[],mode:'exhibition',minutes:4,polls:false,offside:1});
   let i=0; while(m.phase!=='play' && i<3000){ m.tick(); i++; }
   const T=m.teams[0], O=T.opp, d=T.dir, bl=m.ball;
   const put=(q,x,y)=>{ q.x=q.px=q.tx=x; q.y=q.py=q.ty=y; q.vx=q.vy=0; q.state='run'; q.noTouch=0; };
   const out=T.players.filter(q=>!q.gk), def=O.players.filter(q=>!q.gk);
   const A=out[0], R=out[1];
   // everyone else well out of the way, defenders on one line far from the passing lane
   out.slice(2).forEach((q,k)=>put(q,(ax-6)*d,(k%2?1:-1)*(8+k)));
   def.forEach((q,k)=>put(q,lx*d,(k%2?1:-1)*(14+k)));
   put(O.gkp,d*(P.HL-1),0); put(T.gkp,-d*(P.HL-1),0);
   put(A,ax*d,ry?0:-0.5); put(R,rx*d,ry);
   bl.held=null; bl.owner=null; bl.x=bl.px=A.x+d*0.5; bl.y=bl.py=A.y; bl.z=0; bl.vx=bl.vy=bl.vz=0;
   m.gain(A); m.restart=rs;
   m.doPassTo(A,R,'ground');
   const snap=m.offs?m.offs.list.map(q=>q.name):[];
   let k=0; while(m.phase==='play' && bl.owner!==R && k<600){ m.tick(); k++; }
   const called=m.phase==='stop' && !!m.pending && m.pending.team===O;
   return {name,called,snap,phase:m.phase,got:bl.owner===R,ok:called===want && (want || bl.owner===R)};
  },c);
  if(!r.ok) fails++;
  console.log(r.ok?'ok  ':'FAIL', JSON.stringify(r));
 }
 // CPU-v-CPU matches with offside on and off
 const agg = await p.evaluate((N)=>{
  const run=(off)=>{ const A={goals:0,shots:0,offs:0,stop:0}; for(let g=0;g<N;g++){
   const m=new Match({home:g%12,away:(g+5)%12,ctrls:[],mode:'exhibition',minutes:4,polls:false,offside:off});
   let t=0; while(!m.result && t<120*60*8){ if(m.phase==='replay') m.endReplay(); m.tick(); t++; if(m.phase==='stop') A.stop+=1/120; }
   for(const T of m.teams){ A.goals+=T.score; A.shots+=T.stats.shots; A.offs+=T.stats.offs||0; } }
   for(const k in A) A[k]=+(A[k]/N).toFixed(2); return A; };
  return {on:run(1), off:run(0)};
 },N);
 console.log('per match', JSON.stringify(agg));
 console.log(fails? fails+' failed' : 'all offside cases ok');
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
