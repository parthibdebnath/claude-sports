const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage({viewport:{width:1280,height:720}});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(400);
 await p.evaluate(()=>{ const U=__game.UI; U.show('main'); });
 await p.click('[data-act=train]'); await p.waitForTimeout(200);
 await p.click('[data-act=toctrl]'); await p.waitForTimeout(200);
 await p.click('[data-go]'); await p.waitForTimeout(1500);
 await p.screenshot({path:process.argv[2]+'/train.png'});
 // fast-sim 3 minutes with idle human (AI teammates play)
 const r=await p.evaluate(()=>{ const m=__game.M; let i=0; const ph={}; while(i<120*180){ if(m.phase==='replay') m.endReplay(); m.tick(); i++; ph[m.phase]=(ph[m.phase]||0)+1; } return {mode:m.mode, score:m.teams.map(t=>t.score), phases:ph, clock:m.clockText()}; });
 console.log(JSON.stringify(r));
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
