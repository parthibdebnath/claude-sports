const { chromium } = require('../../shared/tests/pw');
(async()=>{
 const b=await chromium.launch({ blind: true }); const p=await b.newPage({viewport:{width:1280,height:800}});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message+' '+e.stack));
 await p.goto((process.env.GAME_URL || 'file://' + require('path').resolve(__dirname, '../index.html'))); await p.waitForTimeout(400);
 await p.evaluate(()=>{ localStorage.removeItem('sevensrush.keys'); __game.UI.show('settings'); }); await p.waitForTimeout(200);
 await p.click('[data-act=keys]'); await p.waitForTimeout(200);
 await p.click('[data-act=bind][data-d=kbA][data-a=shoot]'); await p.waitForTimeout(150);
 await p.screenshot({path:process.argv[2]+'/keys_cap.png'});
 await p.keyboard.press('KeyN'); await p.waitForTimeout(200);
 await p.click('[data-act=bind][data-d=kbB][data-a=pass]'); await p.waitForTimeout(150);
 await p.keyboard.press('KeyN'); await p.waitForTimeout(200);  // conflict: N moves from P1 shoot to P2 pass
 const km=await p.evaluate(()=>({a:KEYMAPS.kbA.shoot, b:KEYMAPS.kbB.pass, saved: !!localStorage.getItem('sevensrush.keys')}));
 await p.screenshot({path:process.argv[2]+'/keys.png'});
 await p.click('[data-act=keyreset]'); await p.waitForTimeout(150);
 const km2=await p.evaluate(()=>({a:KEYMAPS.kbA.shoot, b:KEYMAPS.kbB.pass}));
 // escape cancels capture, then escape leaves screen
 await p.click('[data-act=bind][data-d=kbA][data-a=lob]'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
 const s1=await p.evaluate(()=>[__game.UI.screen, KEYMAPS.kbA.lob]);
 console.log(JSON.stringify(km), JSON.stringify(km2), JSON.stringify(s1));
 console.log(errs.join('\n')||'no errors'); await b.close();
})();
