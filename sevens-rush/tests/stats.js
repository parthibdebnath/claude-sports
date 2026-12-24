const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const N=+process.argv[2]||8, diff=process.argv[3]!=null?+process.argv[3]:2;
 const res = await p.evaluate(([N,diff])=>{
   SETTINGS.difficulty=diff;
   const A={goals:0,shots:0,onT:0,saves:0,fouls:0,yel:0,red:0,corners:0,set:0,play:0,stop:0,pass:0,passOk:0,draws:0};
   for(let g=0; g<N; g++){
     const m = new Match({home:g%12, away:(g+5)%12, ctrls:[], mode:'exhibition', minutes:4, polls:false});
     let ticks=0;
     while(!m.result && ticks< 120*60*8){ if(m.phase==='replay') m.endReplay(); m.tick(); ticks++; A[m.phase]=(A[m.phase]||0)+1/120; }
     for(const t of m.teams){ A.goals+=t.score; A.shots+=t.stats.shots; A.onT+=t.stats.onT; A.saves+=t.stats.saves; A.fouls+=t.stats.fouls; A.yel+=t.stats.yel; A.red+=t.stats.red; A.corners+=t.stats.corners; }
     for(const k in m.dbg) A[k]=(A[k]||0)+m.dbg[k]; if(m.teams[0].score===m.teams[1].score)A.draws++;
   }
   for(const k in A) A[k]=+(A[k]/N).toFixed(2);
   return A;
 },[N,diff]);
 console.log(JSON.stringify(res)); console.log(errs.join('\n')||'no errors'); await b.close();
})();
