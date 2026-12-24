const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const r=await p.evaluate(()=>{
   const out={ended:0, stuck:[], so:0, maxSet:0, maxStop:0, maxPlayNoBall:0};
   for(let g=0; g<24; g++){
     SETTINGS.difficulty=g%4;
     const mode = g%6===5 ? 'shootout' : 'cup';
     const m=new Match({home:g%12, away:(g+1+g%5)%12, ctrls:[], mode, minutes:2+(g%3)*2, needWinner: mode==='cup', polls:false});
     let i=0, setT=0, stopT=0;
     while(!m.result && i<120*60*20){ if(m.phase==='replay') m.endReplay(); m.tick(); i++;
       if(m.phase==='set'){ setT+=1/120; out.maxSet=Math.max(out.maxSet,setT);} else setT=0;
       if(m.phase==='stop'){ stopT+=1/120; out.maxStop=Math.max(out.maxStop,stopT);} else stopT=0;
     }
     if(m.result) out.ended++; else out.stuck.push({g, phase:m.phase, set:m.set&&m.set.type, so:!!m.so});
     if(m.so) out.so++;
   }
   return out;
 });
 console.log(JSON.stringify(r)); console.log(errs.join('\n')||'no errors'); await b.close();
})();
