const { chromium, devices } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const errs=[], bad=[];
 const dir=process.argv[2];
 const url=process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html');
 const check=(ok,msg)=>{ if(!ok) bad.push(msg); };
 const kickoff=async p=>{
  await p.tap('.press',{force:true}); await p.waitForTimeout(300);
  await p.tap('[data-act=quick]',{force:true}); await p.waitForTimeout(300);
  await p.tap('[data-act=toctrl]',{force:true}); await p.waitForTimeout(300);
  return p;
 };

 // landscape: menus, floating stick, two thumbs at once, button labels, pixel cap, still menu match
 const ctx=await b.newContext({...devices['iPhone 13 landscape']}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto(url); await p.waitForTimeout(600);
 // the title shows the match playing; the menus after it hold it still
 await p.evaluate(()=>__game.UI.show('main')); await p.waitForTimeout(300);
 const d0=await p.evaluate(()=>__game.DEMO.tick_); await p.waitForTimeout(1000);
 const demoTicks=await p.evaluate(t=>__game.DEMO.tick_-t,d0); await p.evaluate(()=>__game.UI.show('title')); await p.waitForTimeout(200);
 check(demoTicks===0,'the match behind the menus should be a still picture, got '+demoTicks+' steps in 1 s');
 await p.tap('.press',{force:true}); await p.waitForTimeout(300);
 await p.screenshot({path:dir+'/mob_main.png'});
 await p.tap('[data-act=quick]',{force:true}); await p.waitForTimeout(300);
 await p.tap('[data-act=toctrl]',{force:true}); await p.waitForTimeout(300);
 await p.screenshot({path:dir+'/mob_ctrl.png'});
 await p.tap('[data-go]',{force:true}).catch(e=>console.log('nogo',e.message));
 await p.waitForTimeout(2500);
 await p.screenshot({path:dir+'/mob_match.png'});
 console.log(await p.evaluate(()=>({M:!!__game.M, ctrls: __game.M&&__game.M.ctrls.map(c=>c.dev.id), dpr:__game.View.dpr, res:__game.View.res})));
 check(await p.evaluate(()=>__game.View.dpr<=1.5+1e-9),'canvas scale must be capped at 1.5 on a phone');

 const cdp=await ctx.newCDPSession(p);
 const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
 const rect=sel=>p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width};},sel);
 // the ring is clamped to stay inside the stick zone, so the thumb lands at the zone's middle height (y 300 is clamped on a 342 px tall screen)
 const ty=Math.round((await rect('#stick')).y);
 await touch('touchStart',[{x:200,y:ty,id:1}]);
 let ring=await rect('#ring');
 check(Math.abs(ring.x-200)<3&&Math.abs(ring.y-ty)<3,'the stick should appear under the thumb at 200,'+ty+', ring centre '+ring.x+','+ring.y);
 await touch('touchMove',[{x:230,y:ty,id:1}]); await p.waitForTimeout(100);
 const sx=await p.evaluate(()=>[Touch.x,Touch.y]);
 check(sx[0]>0.3&&sx[0]<0.7&&Math.abs(sx[1])<0.01,'a 30 px push should read about half, got '+sx);
 const sh=await rect('[data-b=shoot]'), pa=await rect('[data-b=pass]');
 console.log('button sizes (px) shoot',Math.round(sh.w),'pass',Math.round(pa.w));
 check(sh.w>=60&&pa.w>=60,'buttons should be at least 60 px wide');
 await touch('touchStart',[{x:230,y:ty,id:1},{x:sh.x,y:sh.y,id:2}]); await p.waitForTimeout(100);
 const both=await p.evaluate(()=>[Touch.x,Touch.b.shoot]);
 check(both[0]>0.3&&both[1]===1,'move and shoot should work together, got '+both);
 await p.screenshot({path:dir+'/mob_twothumbs.png'});
 await touch('touchEnd',[]); await p.waitForTimeout(100);
 check(await p.evaluate(()=>Touch.x===0&&Touch.y===0&&Touch.b.shoot===0&&document.querySelector('#ring').style.left===''),'releasing both thumbs should reset the stick and the button');

 // the buttons name what they do now
 await p.evaluate(()=>{ UI.paused=true; });
 const labels=async setup=>{ await p.evaluate(setup); await p.waitForTimeout(150); return p.evaluate(()=>['pass','shoot','lob'].map(k=>document.querySelector('[data-b='+k+']').textContent).join('/')); };
 const ctl='const M=__game.M,c=M.ctrls.find(c=>c.dev.type==="touch"),me=c.player,opp=M.players.find(q=>q.team!==me.team&&!q.gk),kp=M.players.find(q=>q.gk&&q.team===me.team);M.phase="play";';
 const l1=await labels(ctl+'M.ball.held=null;M.ball.owner=me;');
 const l2=await labels(ctl+'M.ball.owner=opp;');
 const l3=await labels(ctl+'M.ball.owner=null;M.ball.held=kp;');
 console.log('labels with the ball / without / keeper holds:',l1,l2,l3);
 check(l1==='Pass/Shoot/Lob'&&l2==='Tackle/Slide/Lob'&&l3==='Throw/Shoot/Kick','touch button labels are wrong: '+[l1,l2,l3]);
 await p.evaluate(()=>{ const M=__game.M; M.ball.held=null; M.ball.owner=null; });
 await ctx.close();

 // portrait: the match waits behind the rotate prompt, and carries on once the phone is turned
 const ctx2=await b.newContext({...devices['iPhone 13']}); const q=await ctx2.newPage();
 q.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await q.goto(url); await q.waitForTimeout(600);
 await kickoff(q);
 await q.screenshot({path:dir+'/mob_portrait_ctrl.png'});
 await q.tap('[data-go]',{force:true}).catch(e=>console.log('nogo',e.message));
 await q.waitForTimeout(1500);
 await q.screenshot({path:dir+'/mob_portrait_match.png'});
 const t0=await q.evaluate(()=>__game.M.time); await q.waitForTimeout(800);
 const t1=await q.evaluate(()=>__game.M.time);
 check(await q.evaluate(()=>!document.querySelector('#rotate').hidden),'portrait should show the rotate prompt');
 check(t1===t0,'the match must not run in portrait ('+t0+' to '+t1+')');
 await q.setViewportSize({width:844,height:390}); await q.waitForTimeout(800);
 const t2=await q.evaluate(()=>__game.M.time); await q.waitForTimeout(500);
 const t3=await q.evaluate(()=>__game.M.time);
 check(await q.evaluate(()=>document.querySelector('#rotate').hidden),'the rotate prompt should go away in landscape');
 check(t3>t2,'the match should run once the phone is turned');
 await q.screenshot({path:dir+'/mob_portrait_turned.png'});
 await ctx2.close();

 console.log(errs.join('\n')||'no errors'); console.log(bad.join('\n')||'mobile ok');
 await b.close(); if(errs.length||bad.length) process.exit(1);
})();
