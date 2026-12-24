// Set-piece aiming: the human can turn the aim, the arrow's plan is the kick that happens,
// and lofted balls land where the preview says. Expect every line "ok" and "no errors"
const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(300);
 const cases=[['corner','lob'],['corner','shoot'],['corner','pass'],['free','lob'],['free','shoot'],['free','pass'],['goalkick','lob'],['goalkick','pass'],['throw','lob'],['throw','pass'],['kickoff','pass']];
 let fails=0;
 for (const [type,kind] of cases) {
  const r = await p.evaluate(([type,kind])=>{
   SETTINGS.replays=0; __game.UI.startMatch({home:8,away:7,ctrls:[{side:0,dev:Devices[0]}],mode:'exhibition',minutes:4});
   __game.UI.paused=true;
   const m=__game.M, T=m.teams[0], d=T.dir;
   const pos={corner:[d*31.6,-20.6],goalkick:[-d*26.5,0],free:[d*10,6],throw:[d*4,-21.1],kickoff:[0,0]}[type];
   m.startSet(type,T,pos[0],pos[1]);
   let i=0; while(!m.set.ready && i<2000){ m.tick(); i++; }
   const tk=m.set.taker, c=m.setCtrl();
   if(!c) return {err:'no aiming controller'};
   // hold a direction: the aim must turn to it and stay there
   const want = type==='corner' ? Math.atan2(-Math.sign(pos[1])*0.9, -d*0.45) : type==='throw' ? Math.atan2(0.5, d) : type==='goalkick' ? Math.atan2(0.45, d) : Math.atan2(0.25, d);
   const dev=c.dev, orig=dev.poll.bind(dev);
   dev.poll=function(){ orig.apply(this, arguments); this.s.x=Math.cos(want); this.s.y=Math.sin(want); };
   for(let k=0;k<150 && m.phase==='set';k++) m.tick();
   dev.poll=orig;
   const err=Math.abs(angNorm(tk.face-want));
   for(let k=0;k<30 && m.phase==='set';k++) m.tick(); // released: aim must hold
   const drift=Math.abs(angNorm(tk.face-want));
   if(m.phase!=='set') return {err:'set piece taken by itself'};
   const ax=Math.cos(tk.face), ay=Math.sin(tk.face), pw=0.55;
   const pl=m.setPlan(kind,ax,ay,pw);
   // a shot's designed spread (gauss() in doShot) sometimes moves it more than 1.5 m off the arrow's line, so switch it off: this checks the aim, not the spread
   const g=window.gauss; if(pl.mode==='shot') window.gauss=()=>0;
   m.takeSet(kind,ax,ay,pw,false); window.gauss=g;
   const out={type,kind,mode:pl.mode,aimErr:+err.toFixed(3),drift:+drift.toFixed(3)};
   if(pl.mode==='pass') { out.target = m.ball.passTarget===pl.q || (!pl.q && !m.ball.passTarget); return out; }
   if(pl.mode==='shot') { const bl=m.ball; for(let k=0;k<600 && Math.abs(bl.x)<P.HL;k++) m.integrateBall(STEP); out.miss=+Math.abs(bl.y-pl.ty).toFixed(2); out.target = Math.sign(bl.x)===d && out.miss<1.5; return out; }
   // fly the ball on its own (no player touches) to the first bounce
   const bl=m.ball, sx=bl.x, sy=bl.y; let land=null;
   for(let k=0;k<120*5;k++){ m.integrateBall(STEP); if(bl.vz<0 && bl.z<0.15){ land=[bl.x,bl.y]; break; } }
   out.miss = land ? +Math.hypot(land[0]-pl.tx, land[1]-pl.ty).toFixed(2) : null;
   out.target = !!land && out.miss < Math.max(1.5, Math.hypot(pl.tx-sx,pl.ty-sy)*0.12);
   return out;
  },[type,kind]);
  const ok = !r.err && r.aimErr<0.05 && r.drift<0.05 && r.target!==false;
  if(!ok) fails++;
  console.log(ok?'ok  ':'FAIL', JSON.stringify(r));
 }
 console.log(fails? fails+' failed' : 'all set pieces ok');
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
