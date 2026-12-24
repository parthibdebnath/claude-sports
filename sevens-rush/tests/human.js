const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(400);
 await p.evaluate(()=>{ SETTINGS.replays=0; __game.UI.startMatch({home:8,away:7,ctrls:[{side:0,dev:Devices[0]}],mode:'exhibition',minutes:4}); });
 const down=new Set();
 const setKeys=async(want)=>{ for(const k of [...down]) if(!want.has(k)){ await p.keyboard.up(k); down.delete(k);} for(const k of want) if(!down.has(k)){ await p.keyboard.down(k); down.add(k);} };
 let shots=0, snaps=0; const t0=Date.now();
 while(Date.now()-t0 < 45000){
   const s=await p.evaluate(()=>{ const m=__game.M; if(!m) return null; const c=m.ctrls[0], pl=c.player; if(!pl) return {none:1, phase:m.phase}; const b=m.ball; return {phase:m.phase, has:b.owner===pl, x:pl.x,y:pl.y, bx:b.x,by:b.y, dir:pl.team.dir, setTaker: m.set&&m.set.ready&&m.set.taker===pl, owner: b.owner? (b.owner.team===pl.team?'us':'them'):'none', score:m.teams.map(t=>t.score), shots:m.teams.map(t=>t.stats.shots), charge:pl.charge}; });
   if(!s || s.none){ await p.waitForTimeout(50); continue; }
   const want=new Set();
   if(s.phase==='set' && s.setTaker){ await setKeys(new Set()); await p.keyboard.press('j'); continue; }
   let tx, ty;
   if(s.has){ tx = s.dir*32; ty = 0; } else { tx=s.bx; ty=s.by; }
   const dx=tx-s.x, dy=ty-s.y;
   if(dx>0.4) want.add('d'); if(dx<-0.4) want.add('a'); if(dy>0.4) want.add('s'); if(dy<-0.4) want.add('w');
   if(s.has && Math.hypot(dx,dy)<20){ await setKeys(want); await p.keyboard.down('k'); await p.waitForTimeout(260); await p.keyboard.up('k'); shots++; await p.waitForTimeout(100); continue; }
   if(!s.has && s.owner==='them' && Math.hypot(s.bx-s.x,s.by-s.y)<1.4) { await p.keyboard.press('j'); }
   if(Math.hypot(dx,dy)>8) want.add('Shift');
   await setKeys(want);
   if(snaps<2 && s.has && Math.hypot(dx,dy)<24){ await p.screenshot({path:process.argv[2]+'/h'+snaps+'.png'}); snaps++; }
   await p.waitForTimeout(40);
 }
 const fin=await p.evaluate(()=>{ const m=__game.M; return {score:m.teams.map(t=>t.score), shots:m.teams.map(t=>t.stats.shots), onT:m.teams.map(t=>t.stats.onT), fouls:m.teams.map(t=>t.stats.fouls), clock:m.clockText(), phase:m.phase}; });
 console.log('attempted', shots, JSON.stringify(fin));
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
