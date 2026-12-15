const { chromium, devices } = require('playwright');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({...devices['iPhone 13 landscape']}); const p=await ctx.newPage();
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(600);
 const dir=process.argv[2];
 await p.tap('.press',{force:true}); await p.waitForTimeout(300);
 await p.screenshot({path:dir+'/mob_main.png'});
 await p.tap('[data-act=quick]',{force:true}); await p.waitForTimeout(300);
 await p.tap('[data-act=toctrl]',{force:true}); await p.waitForTimeout(300);
 await p.screenshot({path:dir+'/mob_ctrl.png'});
 await p.tap('[data-go]',{force:true}).catch(e=>console.log('nogo',e.message));
 await p.waitForTimeout(2500);
 await p.screenshot({path:dir+'/mob_match.png'});
 console.log(await p.evaluate(()=>({M:!!__game.M, ctrls: __game.M&&__game.M.ctrls.map(c=>c.dev.id)})));
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
