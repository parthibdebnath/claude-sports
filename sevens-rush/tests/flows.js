const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(500);
 const dir=process.argv[2];
 const key=async(k,n=1)=>{ for(let i=0;i<n;i++){ await p.keyboard.down(k); await p.waitForTimeout(60); await p.keyboard.up(k); await p.waitForTimeout(90);} };
 const scr=async()=>p.evaluate(()=>__game.UI.screen);
 await key('Enter'); console.log('after title:', await scr());
 // cup
 await key('s'); await key('Enter'); console.log('cup ->', await scr());
 await key('d',2); await key('s',2); await key('Enter'); console.log('cupstart ->', await scr());
 await p.screenshot({path:dir+'/f_bracket.png'});
 await key('Enter'); console.log('cupgo ->', await scr());
 await key('Enter'); console.log('kickoff ->', await scr(), await p.evaluate(()=>!!__game.M));
 // fast-forward match to end
 const r=await p.evaluate(()=>{ const m=__game.M; let i=0; while(!m.result && i<120*60*12){ if(m.phase==='replay') m.endReplay(); m.tick(); i++; } return {res:{score:m.result.score,pens:m.result.pens,winner:m.result.winner,potm:m.result.potm&&m.result.potm.name}, so:!!m.so}; });
 console.log('cup match:', JSON.stringify(r));
 await p.waitForTimeout(1200); console.log('screen:', await scr());
 await p.screenshot({path:dir+'/f_result.png'});
 await key('Enter'); console.log('continue ->', await scr());
 await p.screenshot({path:dir+'/f_bracket2.png'});
 // back to main, shootout
 await p.evaluate(()=>__game.UI.act_tomain());
 await key('s',2); await key('Enter'); console.log('shootout ->', await scr());
 await key('s',2); await key('Enter'); await key('Enter'); console.log('so kickoff', await p.evaluate(()=>__game.M && __game.M.mode));
 // P1 takes pens with K hold; simulate keeper dives too
 for(let k=0;k<40;k++){
   const st=await p.evaluate(()=>{ const m=__game.M; return m? {phase:m.phase, ready: m.set&&m.set.ready, mine: m.set && m.set.taker && !!m.set.taker.ctrl, res:!!m.result}: null; });
   if(!st || st.res) break;
   if(st.phase==='set' && st.ready && st.mine){ await p.keyboard.down('w'); await p.keyboard.down('k'); await p.waitForTimeout(350); await p.keyboard.up('k'); await p.keyboard.up('w'); }
   if(k===3) await p.screenshot({path:dir+'/f_pen.png'});
   await p.waitForTimeout(700);
 }
 const so=await p.evaluate(()=>{ const m=__game.M; return m? {k:m.so&&m.so.k, phase:m.phase, res:m.result&&m.result.score}:null; });
 console.log('shootout state', JSON.stringify(so));
 // pause test
 await p.evaluate(()=>__game.UI.startMatch({home:0,away:1,ctrls:[{side:0,dev:Devices[0]}],mode:'exhibition'}));
 await p.waitForTimeout(500); await key('Escape'); console.log('pause ->', await scr());
 await p.screenshot({path:dir+'/f_pause.png'});
 await key('Escape'); console.log('resume ->', await scr());
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
