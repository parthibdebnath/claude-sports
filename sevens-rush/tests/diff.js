const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const r=await p.evaluate(()=>{
   const out={};
   for(let lv=0; lv<4; lv++){
     let gf=0, ga=0, w=0, d=0, l=0; const N=8;
     for(let g=0; g<N; g++){
       const m=new Match({home:g%12, away:(g+6)%12, ctrls:[], mode:'exhibition', minutes:4, polls:false});
       m.teams[0].lvl=2; m.teams[1].lvl=lv;
       let i=0; while(!m.result && i<120*60*8){ if(m.phase==='replay') m.endReplay(); m.tick(); i++; }
       const [a,c]=m.teams; gf+=c.score; ga+=a.score; if(c.score>a.score)w++; else if(c.score===a.score)d++; else l++;
     }
     out['cpuLevel'+lv]={cpuGoals:(gf/N).toFixed(2), vsGoals:(ga/N).toFixed(2), w,d,l};
   }
   return out;
 });
 console.log(JSON.stringify(r,null,1)); await b.close();
})();
