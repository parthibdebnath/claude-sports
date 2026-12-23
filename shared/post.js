// shared/post.js: the light. A WebGL canvas laid over a game's 2D canvas shows the same picture with bloom, soft relief, sun shafts or
// spotlights, cloud shadows, floor reflections, dust, a colour grade and a shock wave on hard impacts. The game underneath is not touched:
// it draws, takes the pointer and is tested as before. Nothing is drawn here unless the game has drawn since the last frame
// window.LOOK (set by shared/pack.js from shared/looks.js) says how a game is lit. Post.hit(x, y, power) sends out a wave from a place in CSS px
// Without WebGL, on a software renderer, or when frames stay slow, the plain picture is shown instead. ?light=on or off in the address decides by hand
const Post = (() => {
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const HEAD = 'precision highp float;varying vec2 v;uniform sampler2D s;uniform vec2 d;';
  // the bright parts in rgb and the brightness of everything in alpha, which the relief reads once it is blurred
  const BRIGHT = HEAD + `uniform float thr;void main(){vec3 c=.25*(texture2D(s,v+d*vec2(-1.,-1.)).rgb+texture2D(s,v+d*vec2(1.,-1.)).rgb+texture2D(s,v+d*vec2(-1.,1.)).rgb+texture2D(s,v+d*vec2(1.,1.)).rgb);
float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)),q=m>0.?(m-n)/m:0.;float k=smoothstep(thr,1.02,m*(.8+.2*q)+.06*q);gl_FragColor=vec4(c*k,dot(c,vec3(.3,.59,.11)));}`;
  const BLUR = HEAD + 'void main(){vec4 c=texture2D(s,v)*.227;c+=(texture2D(s,v+d*1.385)+texture2D(s,v-d*1.385))*.316;c+=(texture2D(s,v+d*3.231)+texture2D(s,v-d*3.231))*.0703;gl_FragColor=c;}';
  // what hangs in the air: rays, beams and dust in rgb, the clouds' shade in alpha. All soft and full of noise, so it is worked out at a quarter
  // of the size each way, for a sixteenth of the cost
  const AIR = HEAD + `uniform vec2 res,cam;uniform float t,ray,cloud,dust;uniform vec4 sun,beam;uniform vec3 sunC;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){float asp=res.x/res.y,a=1.;vec3 c=vec3(0.);
if(cloud>0.){vec2 q=(v+cam)*vec2(asp,1.)*1.35+vec2(t*.018,t*.007);float k=n(q)*.62+n(q*2.3+7.)*.38;a=1.-cloud*smoothstep(.5,.72,k);}
vec2 sv=(v-sun.xy)*vec2(asp,1.);float sd=length(sv),an=atan(sv.x,-sv.y);
if(ray>0.){float f=n(vec2(an*7.+t*.05,t*.07))*.6+n(vec2(an*19.-t*.06,3.+t*.05))*.4;float k=smoothstep(.38,.95,f)*exp(-sd*1.15)*1.5+exp(-sd*2.6)*.7;c+=sunC*k*ray;}
if(beam.x>0.){float k=0.;for(int i=0;i<4;i++){float fi=float(i);vec2 p=vec2((fi+.5)/4.,1.12),q=(v-p)*vec2(asp,1.);float aa=atan(q.x,-q.y)-(sin(t*beam.y+fi*1.9)*beam.z+(1.5-fi)*.16);k+=smoothstep(beam.w,0.,abs(aa))*exp(-length(q)*1.25);}c+=sunC*k*beam.x;}
if(dust>0.){for(int j=0;j<2;j++){float fj=float(j);vec2 q=(v+cam*.5)*vec2(asp,1.)*(9.+fj*6.)+vec2(t*(.05+fj*.03),-t*.06);vec2 id=floor(q),f=fract(q)-.5;float r=h(id+fj*17.);if(r>.72){vec2 pp=vec2(sin(t*.4+r*40.),cos(t*.33+r*70.))*.3;float k=smoothstep(.055,0.,length(f-pp))*(.5+.5*sin(t*1.3+r*90.));c+=sunC*k*dust*(.25+exp(-sd*1.2));}}}
gl_FragColor=vec4(c,a);}`;
  const MIX = HEAD + `uniform sampler2D b1,b2,b3,at;uniform vec2 res;uniform float t,bloom,relief,sat,con,vig;uniform vec4 sun,gloss;uniform vec3 sunC,lo,hi;uniform vec4 w[3];
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){float asp=res.x/res.y;vec2 u=v,o=vec2(0.);float ring=0.;
for(int i=0;i<3;i++){if(w[i].w<=0.)continue;vec2 q=(u-w[i].xy)*vec2(asp,1.);float r=length(q)+1e-4,R=w[i].z*1.15,z=1.-w[i].z/.65;float e=exp(-pow((r-R)/.055,2.))*z*w[i].w;o+=q/r*e*.022/vec2(asp,1.);ring+=e;}
u-=o;vec2 e2=(v-.5);float ca=dot(e2,e2)*.0016+ring*.004;vec2 cd=e2*ca*2.;
vec3 c=vec3(texture2D(s,u+cd).r,texture2D(s,u).g,texture2D(s,u-cd).b);float L=dot(c,vec3(.3,.59,.11));
vec2 ld=normalize((sun.xy-v)*vec2(asp,1.)+1e-4)/vec2(asp,1.);vec4 a=texture2D(b1,u),b=texture2D(b2,u),g=texture2D(b3,u);
float s1=texture2D(b1,u+ld*.007).a,s2=texture2D(b2,u+ld*.02).a;
float rk=relief*smoothstep(1.,.86,v.y);c*=1.+clamp((L-s1)*rk*.8,-.14,.17)+clamp((L-s2)*rk*.5,-.13,.1);
if(gloss.z>0.){float m=smoothstep(gloss.x-.04,gloss.x+.04,1.-v.y)*(1.-smoothstep(gloss.y-.03,gloss.y+.03,1.-v.y));if(m>0.){vec3 r=vec3(0.);float gx=u.x+(n(vec2(v.y*90.,3.))-.5)*.006;for(int i=1;i<5;i++)r+=texture2D(b2,vec2(gx,min(.99,u.y+float(i)*gloss.w))).rgb/float(i);c+=r*m*gloss.z*(.35+.65*L);}}
vec4 air=texture2D(at,v);c*=air.a;
vec3 bl=a.rgb*.45+b.rgb*.5+g.rgb*.6;c+=bl*bloom*(1.-c*.55);

c+=air.rgb*(1.-c*.6);
c+=sunC*ring*.16;L=dot(c,vec3(.3,.59,.11));c*=mix(lo,vec3(1.),smoothstep(0.,.5,L));c*=mix(vec3(1.),hi,smoothstep(.45,1.,L));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,sat);c=mix(c,c*c*(3.-2.*c),con);
float vv=dot(e2*vec2(1.,1.1),e2*vec2(1.,1.1));c=mix(c,c*vec3(.34,.24,.5),clamp(vv*vig*1.7-.05,0.,.8));c+=(h(v*res+fract(t))-.5)*.008;gl_FragColor=vec4(c,1.);}`;
  const DEF = { bloom: 0.55, thr: 0.8, relief: 0.8, ray: 0, cloud: 0, sun: [0.86, 1.08], sunC: [1, 0.86, 0.6], lo: [0.93, 0.9, 1.08], hi: [1.03, 1, 0.95], sat: 1.1, con: 0.25, vig: 0.75, dust: 0, gloss: [0, 0, 0, 0], beam: [0, 0, 0, 0], shake: 1 };
  const P = {
    on: false, dirty: true, t: 0, L: null, cv: null, fx: null, gl: null, waves: [0, 1, 2].map(() => new Float32Array(4)), nw: 0, shk: 0, avg: 16, last: 0, slow: 0, frames: 0, was: false,
    // called once by the main loop with the game's canvas
    start(cv) {
      if (this.cv || !cv) return; this.cv = cv; this.L = Object.assign({}, DEF, window.LOOK || {}); let q = (/[?&]light=(on|off)/.exec(location.search) || [])[1], saved = null; try { saved = localStorage.getItem('resort.light'); } catch (e) { }
      this.pref = q || saved || 'auto'; if (this.pref !== 'off') this.open();
    },
    open() {
      const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: this.pref !== 'on' }); if (!gl) return;
      const i = gl.getExtension('WEBGL_debug_renderer_info'), name = i ? String(gl.getParameter(i.UNMASKED_RENDERER_WEBGL)) : ''; if (this.pref !== 'on' && /swiftshader|llvmpipe|software|basic render/i.test(name)) return;
      this.gl = gl; this.fx = c; c.id = 'light'; c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none'; this.cv.after(c);
      try { this.make(); } catch (e) { c.remove(); this.gl = null; return; }
      c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.off(); }); c.addEventListener('webglcontextrestored', () => { this.make(); this.on = true; this.dirty = true; });
      // the game's own drawing marks the picture as new. Every repaint uses at least one of these two
      const g = this.cv.getContext('2d'), me = this; for (const f of ['drawImage', 'fill']) { const old = g[f]; g[f] = function (...a) { me.dirty = true; return old.apply(g, a); }; }
      this.on = true;
    },
    make() {
      const gl = this.gl, sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = fs => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } return { p, u }; };
      this.bright = prog(BRIGHT); this.blur = prog(BLUR); this.mix = prog(MIX); this.air = prog(AIR); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tex = this.texture(); this.w = this.h = 0; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.disable(gl.BLEND);
      const L = this.L; let u = this.mix.u; const f = (n, v) => { const a = u[n]; if (a) Array.isArray(v) ? gl['uniform' + v.length + 'fv'](a, v) : gl.uniform1f(a, v); };
      gl.useProgram(this.mix.p); ['s', 'b1', 'b2', 'b3', 'at'].forEach((n, i) => gl.uniform1i(u[n], i)); for (const k of ['bloom', 'relief', 'ray', 'cloud', 'sat', 'con', 'vig', 'dust', 'gloss', 'beam', 'sunC', 'lo', 'hi']) f(k, L[k]); f('sun', [...L.sun, 0, 0]); u = this.air.u; gl.useProgram(this.air.p); for (const k of ['ray', 'cloud', 'dust', 'beam', 'sunC']) f(k, L[k]); f('sun', [...L.sun, 0, 0]); gl.useProgram(this.bright.p); gl.uniform1f(this.bright.u.thr, L.thr);
    },
    texture() { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; },
    size() {
      const gl = this.gl, w = this.cv.width, h = this.cv.height; if (w === this.w && h === this.h) return; this.w = this.fx.width = w; this.h = this.fx.height = h;
      for (const b of this.bufs || []) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
      // [quarter, then two of each smaller size: a blur goes across into one and down into the other, and the air]
      this.bufs = [4, 8, 8, 16, 16, 32, 32, 4].map(q => { const b = { w: Math.max(1, w / q | 0), h: Math.max(1, h / q | 0), t: this.texture(), f: gl.createFramebuffer() }; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, b.w, b.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.t, 0); return b; });
    },
    pass(from, to, dx, dy) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform2f(this.blur.u.d, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    // after every frame of the main loop
    tick(dt) {
      if (!this.on) return; const now = performance.now(), gap = now - this.last; this.last = now;
      let live = false; for (const w of this.waves) if (w[3] > 0) { w[2] += dt; if (w[2] > 0.65) w[3] = 0; live = true; }
      if (!this.dirty && !live && !(typeof Loop !== 'undefined' && Loop.attract())) return; this.dirty = false;
      // two frames in a row were drawn: is the device keeping up? (about 1.5 s of slow frames turns the light off for this visit)
      if (this.pref === 'auto' && this.was && gap < 200) { this.avg += (gap - this.avg) * 0.05; this.slow = this.avg > 27 ? this.slow + gap : 0; if (this.slow > 1500) { this.off(); return; } } this.was = true;
      // a hard shake in any game sends a wave from the middle of the picture
      if (this.L.shake && typeof Cam !== 'undefined') { const s = Cam.sh || Cam.shake || 0; if (s > this.shk + 0.16) this.hit(innerWidth / 2, innerHeight * 0.55, Math.min(1, s * 2)); this.shk = s; }
      this.t += dt; this.draw();
    },
    draw() {
      const gl = this.gl, B = (this.size(), this.bufs), w = this.w, h = this.h; if (this.fx.style.display) this.fx.style.display = ''; this.frames++;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.cv);
      gl.useProgram(this.bright.p); gl.bindFramebuffer(gl.FRAMEBUFFER, B[0].f); gl.viewport(0, 0, B[0].w, B[0].h); gl.uniform2f(this.bright.u.d, 1 / w, 1 / h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(this.blur.p); for (let i = 1; i < 7; i += 2) { const a = B[i ? i - 1 : 0]; this.pass(a.t, B[i], 1 / a.w, 0); this.pass(B[i].t, B[i + 1], 0, 1 / B[i].h); }
      let cx = 0; if (typeof Cam !== 'undefined' && Cam.k && Cam.x === Cam.x) cx = (Cam.x || 0) * Cam.k / innerWidth;
      const v = this.air.u; gl.useProgram(this.air.p); gl.bindFramebuffer(gl.FRAMEBUFFER, B[7].f); gl.viewport(0, 0, B[7].w, B[7].h); gl.uniform2f(v.res, w, h); gl.uniform1f(v.t, this.t); gl.uniform2f(v.cam, cx, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const u = this.mix.u; gl.useProgram(this.mix.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.uniform2f(u.res, w, h); gl.uniform1f(u.t, this.t);
      if (u.w) { for (let i = 0; i < 3; i++) WV.set(this.waves[i], i * 4); gl.uniform4fv(u.w, WV); }
      for (let i = 1; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, B[i * 2].t); } gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, B[7].t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    // a wave from (x, y) in CSS px. power: 0 to 1
    hit(x, y, power = 1) { if (!this.on) return; const w = this.waves[this.nw = (this.nw + 1) % 3]; w[0] = x / innerWidth; w[1] = 1 - y / innerHeight; w[2] = 0; w[3] = clamp(power, 0, 1.4); this.dirty = true; },
    off() { this.on = false; if (this.fx) this.fx.style.display = 'none'; },
    // the setting: on (automatic) or off, for every game on the device
    get want() { return this.pref !== 'off'; },
    set(v) { this.pref = v ? 'auto' : 'off'; try { localStorage.setItem('resort.light', this.pref); } catch (e) { } if (!v) this.off(); else if (this.gl) { this.on = true; this.dirty = true; this.slow = 0; this.avg = 16; } else if (this.cv) this.open(); },
  };
  const WV = new Float32Array(12); return P;
})();
