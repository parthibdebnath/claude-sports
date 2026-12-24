// Added time: every half shows a board of 1-9 minutes, the half ends only after it,
// stoppages raise it, and the clock and goal minutes read 45+m / 90+m. Expect "ok" and "no errors"
const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const N=+process.argv[2]||10;
 const r = await p.evaluate((N)=>{
   const out={halves:[], bad:[], texts:new Set(), injuries:0, stoppageGoals:[]};
   for(let g=0; g<N; g++){
     const m = new Match({home:g%12, away:(g+3)%12, ctrls:[], mode:'exhibition', minutes:4, polls:false});
     let half=1, ticks=0, sawBoard=false, hurt=false;
     while(!m.result && ticks<120*60*10){
       if(m.phase==='replay') m.endReplay();
       const before=m.phase; m.tick(); ticks++;
       if(m.players.some(q=>q.hurtT>0) && !hurt){ out.injuries++; hurt=true; } if(!m.players.some(q=>q.hurtT>0)) hurt=false;
       if(m.addedMin) sawBoard=true;
       if(m.addedMin && m.clock>=m.halfLen*m.half && ticks%60===0) out.texts.add(m.clockText().replace(/\d+:\d\d$/,'m:ss'));
       if((m.phase==='half'||m.phase==='end') && before!==m.phase && !m.so){
         const end=m.halfEnd(), lim=m.halfLen*m.half;
         const h={g, half:m.half, board:m.addedMin, addedGameSec:Math.round(m.added), overReal:+(m.clock-lim).toFixed(2), endReal:+(end-lim).toFixed(2)};
         out.halves.push(h);
         if(!sawBoard || m.addedMin<1 || m.addedMin>9) out.bad.push(['no/odd board',h]);
         if(m.clock < end - 1e-6) out.bad.push(['ended before added time',h]);
         if(m.clock > end + 7.5) out.bad.push(['ran too long',h]);
         sawBoard=false;
       }
     }
     for(const x of m.goals) if(typeof x.min==='string') out.stoppageGoals.push(x.min);
     if(!m.result) out.bad.push(['no result',g]);
   }
   out.texts=[...out.texts];
   const boards=out.halves.map(h=>h.board); out.avgBoard=+(boards.reduce((a,c)=>a+c,0)/boards.length).toFixed(2);
   out.boardHist=boards.reduce((a,c)=>(a[c]=(a[c]||0)+1,a),{});
   delete out.halves; return out;
 },N);
 console.log(JSON.stringify(r));
 console.log(r.bad.length? 'FAIL':'ok');
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
