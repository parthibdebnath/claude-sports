const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(400);
 const coop = process.argv[3]==='coop';
 await p.evaluate((coop)=>{ SETTINGS.replays=0; __game.UI.startMatch({home:2,away:6,ctrls:[{side:0,dev:Devices[0]},{side:coop?0:1,dev:Devices[1]}],mode:'exhibition',minutes:2}); }, coop);
 const maps=[{u:'w',d:'s',l:'a',r:'d',shoot:'k',pass:'j',sprint:'ShiftLeft'},{u:'ArrowUp',d:'ArrowDown',l:'ArrowLeft',r:'ArrowRight',shoot:'Slash',pass:'Period',sprint:'ShiftRight'}];
 const down=new Set();
 const setKeys=async(want,mine)=>{ for(const k of [...down]) if(mine.has(k)&&!want.has(k)){ await p.keyboard.up(k); down.delete(k);} for(const k of want) if(!down.has(k)){ await p.keyboard.down(k); down.add(k);} };
 const t0=Date.now(); let shots=[0,0], snap=false;
 while(Date.now()-t0<40000){
   const st=await p.evaluate(()=>{ const m=__game.M; if(!m||m.result) return null; return m.ctrls.map(c=>{ const pl=c.player; if(!pl) return null; return {x:pl.x,y:pl.y,dir:pl.team.dir,has:m.ball.owner===pl, bx:m.ball.x, by:m.ball.y, taker: m.phase==='set'&&m.set.ready&&m.set.taker===pl}; }); });
   if(!st) break;
   for(let i=0;i<2;i++){
     const s=st[i], mp=maps[i]; if(!s) continue;
     const mine=new Set(Object.values(mp)), want=new Set();
     if(s.taker){ await p.keyboard.press(mp.pass); continue; }
     const tx = s.has? s.dir*32 : s.bx, ty = s.has? 0 : s.by;
     const dx=tx-s.x, dy=ty-s.y;
     if(dx>0.4) want.add(mp.r); if(dx<-0.4) want.add(mp.l); if(dy>0.4) want.add(mp.d); if(dy<-0.4) want.add(mp.u);
     if(s.has && Math.hypot(dx,dy)<18){ await setKeys(want,mine); await p.keyboard.down(mp.shoot); await p.waitForTimeout(220); await p.keyboard.up(mp.shoot); shots[i]++; continue; }
     if(Math.hypot(dx,dy)>8) want.add(mp.sprint);
     await setKeys(want,mine);
   }
   if(!snap && Date.now()-t0>15000){ await p.screenshot({path:process.argv[2]+'/twop_'+(coop?'coop':'vs')+'.png'}); snap=true; }
   await p.waitForTimeout(30);
 }
 const fin=await p.evaluate(()=>{ const m=__game.M; return {score:m.teams.map(t=>t.score), shots:m.teams.map(t=>t.stats.shots), ctrl:m.ctrls.map(c=>c.player&&c.player.name), clock:m.clockText()}; });
 console.log(coop?'coop':'versus', 'attempts', shots, JSON.stringify(fin)); console.log(errs.join('\n')||'no errors'); await b.close();
})();
