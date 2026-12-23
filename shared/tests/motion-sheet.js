// shared/tests/motion-sheet.js OUT.png [figure.js]: the shared figure as rows of frames, for the eye: run and walk from the side and at an angle,
// standing over twelve seconds, close up, and the four shared poses. Give another figure.js to draw an older one. Checks in numbers: motion.js
const { chromium } = require('./pw.js'), fs = require('fs'), R = require('path').join(__dirname, '../'), fj = process.argv[3] || R + 'figure.js';
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1500,height:1660},deviceScaleFactor:1});p.on('pageerror',e=>console.log(e.stack));p.on('console',m=>console.log(m.text()));
await p.setContent('<canvas id=c width=1500 height=1660></canvas>');for(const f of [R+'art.js',fj])await p.addScriptTag({content:fs.readFileSync(f,'utf8').replace(/^const Art\b/m,'var Art')});
await p.evaluate(()=>{const g=document.getElementById('c').getContext('2d');g.fillStyle='#6fae5c';g.fillRect(0,0,1500,1660);const S=Art.SKIN,H=Art.HAIR;
const mk=(i,kit)=>Art.person({skin:S[i%S.length],hair:H[i%H.length],style:['short','pony','curls','bun'][i%4]},Object.assign({shirt:'#ff6a3a',shorts:'#2b2f72',sock:'#fff',shoe:'#fff',trim:'#fff',num:'7'},kit));
const draw=(f,x,y,k)=>{f.x=f.y=0;const pt=(a,b,z,o)=>{o[0]=x+a*k;o[1]=y-b*k*.45-z*k*.9;o[2]=b;o[3]=k};Art.shadow(g,f,pt);Art.fig(g,f,pt)};
let y=170;for(const [run,h,n] of [[1,0,'run side'],[1,-.8,'run 3/4'],[.45,0,'walk side'],[.45,-1.1,'walk 3/4']]){for(let i=0;i<10;i++){const f=mk(0);f.h=h;f.run=run;f.phase=i/10*Math.PI*2;for(let j=0;j<30;j++)Art.solve(f,.03);draw(f,80+i*148,y,92)}g.fillStyle='#222';g.font='16px sans-serif';g.fillText(n,4,y+22);y+=195}
{const f=mk(1);f.h=-1.2;f.run=0;for(let i=0;i<10;i++){for(let j=0;j<40;j++)Art.solve(f,.03);draw(f,80+i*148,y,92)}y+=190}
for(let i=0;i<20;i++){const f=mk(i);f.h=-i*.62;f.run=i%3?0:.9;f.phase=i;f.pose=[Art.POSE.stand,Art.POSE.ready,Art.POSE.cheer,Art.POSE.sad][i%4];for(let j=0;j<30;j++)Art.solve(f,.03);draw(f,50+i*74,y,46)}y+=300;for(let i=0;i<6;i++){const f=mk(i);f.h=-1.57+(i-2.5)*.4;f.run=i==1?.45:i==4?1:0;f.phase=i*1.3;for(let j=0;j<30;j++)Art.solve(f,.03);draw(f,130+i*245,y,150)}});
await p.screenshot({path:process.argv[2]});await b.close()})()
