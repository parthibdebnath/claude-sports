// world/src/ui.js: walking about: the prompt, the map, the passport, the wardrobe, touch, going in and out of games, and the main loop
const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js): there is a page of game cards to go back to
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mod = (a, n) => ((a % n) + n) % n;
const lab = a => Input.label(a), hintA = () => Input.last === 'pad' ? 'A' : Input.last === 'touch' ? '' : 'Space';

// ---------- the iris: a circle that closes on a door and opens again. k: 0 shut, 1 open
const Iris = {
  k: 0, to: 1, v: null, x: 0, y: 0, wait: 0, then: null, label: '',
  open(label = '') { this.k = 0; this.to = 1; this.then = null; this.label = label; },
  shut(label, then) { this.to = 0; this.then = then; this.label = label; },
  busy() { return this.k !== this.to || !!this.then; },
  draw(dt) {
    if (this.k === 1 && this.to === 1) return; this.k = clamp(this.k + Math.sign(this.to - this.k) * Math.min(dt, 0.034) * 2.1, 0, 1); const e = this.k * this.k * (3 - 2 * this.k), s = at(Sim.p.x, Sim.p.y, 1), x = s[0], y = s[1], R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * e, g = ctx;
    g.fillStyle = '#16183a'; g.beginPath(); g.rect(0, 0, W, H); if (R > 0.5) g.arc(x, y, R, 0, TAU, true); g.fill(); if (R > 0.5) { g.strokeStyle = '#ffd23f'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, R + 2, 0, TAU); g.stroke(); }
    if (this.label && this.k < 0.3) { g.globalAlpha = clamp(1.2 - this.k * 4, 0, 1); Art.banner(g, W, H, this.label, '', 1, '#ffd23f', g.globalAlpha, 0.5, 84); g.globalAlpha = 1; }
    if (this.k === 0 && this.then) { const f = this.then; this.then = null; f(); }
  },
};

const UI = {
  screen: null, el: null, sel: 0, area: -1, areaT: 0, areaN: 0, hideT: 0, toastQ: [], toastT: 0, leaving: null, going: 0, nearT: 0, hintT: 0, moved: 0, promptKey: '-',
  show(name) {
    this.screen = name; this.sel = 0; this.still = false; this.el.hidden = !name; $('hud').hidden = !!name; Touch.end(); Input.clear(); for (const a of Input.actions) if (Input.pd[a]) Input.s[a] = Input.p[a] = true;   // a pad button still down from the last screen is not a new press
    Input.pb1 = Input.pb2 = true; if (!name) { this.el.innerHTML = ''; this.promptKey = '-'; View.last = 0; return; }
    this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name](); this.el.scrollTop = 0; if (this['after_' + name]) this['after_' + name](); this.focus();
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { this.items().forEach((e, i) => { e.classList.toggle('on', i === this.sel); if (i === this.sel && i && e.scrollIntoView) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); },
  click(e) { Sfx.unlock(); const lr = e.target.closest('[data-lr]'), row = e.target.closest('[data-k]'), b = e.target.closest('[data-act]'); if (row) { this.sel = this.items().indexOf(row); this.ch(row.dataset.k, lr ? +lr.dataset.lr : 1); } else if (b) this['act_' + b.dataset.act](b); },
  nav() {
    if (this.screen === 'map') return Maps.nav(); const it = this.items(), I = Input; if (!it.length) return;
    if (I.rep('down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); } if (I.rep('up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel], l = I.rep('left'), r = I.rep('right'); if (cur && cur.dataset.k && (l || r)) this.ch(cur.dataset.k, l ? -1 : 1);
    if (I.pr('act') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else this['act_' + cur.dataset.act](cur); } else if (I.pr('alt') || I.pr('pause') || I.pr('back')) this.back();
  },
  back() { Sfx.blip(0.7); if (this.screen === 'pause' || !this.from) this.act_resume(); else this.show(this.from); },
  row(k, n, v) { return `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`; },
  list(it) { return `<nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</nav>`; },
  // ---------- pause
  pause() { if (this.screen || Iris.busy()) return; this.from = 'pause'; Sfx.blip(); this.show('pause'); },
  render_pause() { const it = [['resume', 'Keep walking'], ['map', 'Map', 'See the island, and ride to any door'], ['surprise', 'Surprise me', 'A ride to a game you have not tried'], ['passport', 'Passport', `${Me.stamps.size} of 27 stamps, ${Sim.found.size} of 12 lost balls`], ['look', 'Your look'], ['help', 'How to get about'], ['settings', 'Settings']]; if (FROM_RESORT) it.push(['resort', 'Back to the list of games']); return `<div class="side"><h2 class="hd">The Resort</h2>${this.list(it)}</div>`; },
  act_resume() { this.from = null; Sfx.blip(); this.show(null); }, act_help() { this.show('help'); }, act_settings() { this.show('settings'); }, act_passport() { this.show('passport'); }, act_map() { this.show('map'); }, act_back() { this.back(); },
  act_look() { this.show('look'); },
  act_resort() { this.keep(); location.href = '../index.html'; },
  act_surprise() { const o = VENUES.filter(v => !Me.stamps.has(v.id)), l = o.length ? o : VENUES; this.ride(l[Math.random() * l.length | 0]); },
  // ---------- help and settings
  render_help() {
    return `<div class="side wide"><h2 class="hd">How to get about</h2><div class="help"><p><b>Walk.</b> W A S D or the arrow keys. Hold Shift to run, ${Input.keys.KeyK === 'alt' ? 'K' : lab('alt')} hops. Or click where you want to go: click a building and you walk to its door.</p><p><b>Go in.</b> Every place with a yellow arrow is a game. Walk to the door and press Space. When you have had enough, pick “Back to the resort” in the game’s menu or pause menu, and you step out of the same door.</p><p><b>Find your way.</b> M opens the map, with a ride to any door. Esc has everything else.</p><p><b>Look around.</b> Each game stamps your passport. Twelve lost balls are hidden about the island, and the passport has a clue for each. Stamps and balls earn hats, which you wear at the Grand Hotel. Guests like a chat, the dog likes a pat.</p><p><b>Gamepad.</b> Stick walks, A goes in, B hops, X is the map, RB runs, Start pauses. <b>Touch:</b> drag on the left to walk, and further to run. Tap a place to walk there.</p></div><button data-i data-act="back" class="go">Got it</button></div>`;
  },
  render_settings() { return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${this.row('time', 'Time of day', ['By the clock', 'Day', 'Sunset', 'Night'][SETTINGS.time])}${this.row('sound', 'Sound', SETTINGS.sound ? 'On' : 'Off')}${this.row('map', 'Small map', SETTINGS.map ? 'On' : 'Off')}<button data-i data-act="back" class="go">Done</button></div></div>`; },
  ch(k, d) {
    Sfx.blip(0.9); if (this.screen === 'look') return this.chLook(k, d);
    SETTINGS[k] = mod(SETTINGS[k] + d, k === 'time' ? 4 : 2); save('settings', SETTINGS); if (k === 'sound') Sfx.setOn(SETTINGS.sound); if (k === 'map') $('mini').hidden = !SETTINGS.map; if (k === 'time') { Scene.setup(Cam.K * DPR, timeNow()); People.clear(); Hero.dress(); this.still = false; }
    const sel = this.sel; this.el.innerHTML = this.render_settings(); this.sel = sel; this.focus();
  },
  // ---------- the wardrobe
  render_look() { const L = Me.look, h = HATS[this.hat === undefined ? L.hat : this.hat], sw = c => `<i class="sw" style="background:${c}"></i>`; return `<div class="center look"><h2 class="hd">Your look</h2><div class="lookbox"><canvas id="me" width="1" height="1" aria-label="You"></canvas><div class="list set">${this.row('shirt', 'Shirt', sw(SHIRTS[L.shirt]))}${this.row('shorts', 'Shorts', sw(SHORTS[L.shorts]))}${this.row('skin', 'Skin', sw(SKINS[L.skin]))}${this.row('style', 'Hair', STYLES[L.style][0])}${this.row('hair', 'Hair colour', sw(HAIRS[L.hair]))}${this.row('hat', 'Hat', h[2]() ? h[0] : `<span class="lock">${h[0]}: ${h[1]}</span>`)}<button data-i data-act="back" class="go">Looking good</button></div></div></div>`; },
  after_look() { this.mirror(); },
  chLook(k, d) { const L = Me.look, n = { shirt: SHIRTS, shorts: SHORTS, skin: SKINS, hair: HAIRS, style: STYLES, hat: HATS }[k].length; if (k === 'hat') { this.hat = mod((this.hat === undefined ? L.hat : this.hat) + d, n); if (HATS[this.hat][2]()) L.hat = this.hat; } else L[k] = mod(L[k] + d, n); save('look', L); Hero.dress(); const sel = this.sel; this.el.innerHTML = this.render_look(); this.sel = sel; this.focus(); this.mirror(); },
  mirror() {   // the walker, large, on a little stage
    const c = $('me'); if (!c) return; const w = c.clientWidth || 200, h = c.clientHeight || 280, d = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d); g.fillStyle = Art.grad(g, 0, 0, 0, h, '#3a3f8a', '#6a4a9a', '#e08a6a'); g.fillRect(0, 0, w, h); E(g, w / 2, h * 0.88, w * 0.4, h * 0.06, 'rgba(30,14,60,.45)'); E(g, w / 2, h * 0.865, w * 0.4, h * 0.055, '#f1dfc0');
    const f = Art.person(Hero.look, Hero.kit, 1), k = h * 0.4; f.h = -Math.PI / 2 + 0.35; Object.assign(f, { lo: 1 }); f.pose = [...Art.POSE.stand]; f.q.set(f.pose); Art.solve(f, 0); const pt = (x, y, z, o) => { o[0] = w / 2 + x * k; o[1] = h * 0.86 - y * k * 0.3 - z * k * 0.98; o[2] = y; o[3] = k; }; Art.fig(g, f, pt); hat(g, f, this.hat === undefined ? Me.look.hat : this.hat);
  },
  // ---------- the passport
  render_passport() {
    const n = Me.stamps.size, b = Sim.found.size, M = Pass.all(), md = VENUES.reduce((q, v) => q + (M[v.id] | 0), 0), next = HATS.find(h => h[1] && !h[2]());
    return `<div class="center pass"><h2 class="hd">Passport</h2><p class="foot">${n} of 27 games stamped, ${b} of 12 lost balls found, ${md} of ${VENUES.length * 3} medal points won.${next ? ` Next hat: <b>${next[0]}</b> for ${next[1].toLowerCase()}.` : ' You have earned every hat.'}</p><div class="stamps">${VENUES.map((v, i) => `<span class="st${Me.stamps.has(v.id) ? ' got' : ''}" style="--r:${(i * 37 % 13) - 6}deg;--c:${['#ff8a6a', '#7ad4ff', '#a9ff8a', '#ffd23f', '#ff9ad0'][i % 5]}">${esc(v.name)}${M[v.id] ? Pass.medal(M[v.id]) : ''}</span>`).join('')}</div><h3>Lost balls</h3><div class="clues">${LOST.map((l, i) => `<span class="${Sim.found.has(i) ? 'got' : ''}">${Sim.found.has(i) ? '✓ ' : ''}${esc(l[3])}</span>`).join('')}</div><button data-i data-act="back" class="go">Close</button></div>`;
  },
  render_map() { return Maps.html(); }, after_map() { Maps.after(); },
  act_ride() { this.ride(Maps.at); }, act_pin(b) { const v = venue(b.dataset.v); if (Maps.at === v) this.ride(v); else Maps.pick(v); },
  // ---------- going places
  keep(at) { save('at', at || { x: Math.round(Sim.p.x * 10) / 10, y: Math.round(Sim.p.y * 10) / 10 }); for (const i of load('found', [])) Sim.found.add(i); save('found', [...Sim.found]); },
  // the shuttle: shut the iris, move, open it again
  ride(v) { this.from = null; this.show(null); Sfx.blip(1.3); Iris.shut(v.name, () => { Sim.atDoor(v); look(1); this.area = districtAt(Sim.p.x, Sim.p.y); this.banner(this.area); Iris.open(); Sfx.out(); }); },
  enter(v) {
    if (Iris.busy()) return; Sim.path = Sim.goal = null; if (v.id === 'hotel') { Sfx.door(); this.from = null; this.hat = undefined; return this.show('look'); }
    this.leaving = v; Sfx.door(); $('prompt').hidden = true; Sim.p.vx = Sim.p.vy = 0;
    Iris.shut(v.name, () => { const fresh = Me.stamp(v.id); save('back', fresh ? v.id : ''); this.keep({ v: v.id }); location.href = '../' + v.href + '#world=' + v.id; });
  },
  act() {
    const n = Sim.near; if (!n) return false; if (n.k === 'door') { this.enter(n.v); return true; }
    if (n.k === 'dog') { n.v.pal = 60; n.v.w = 0.8; Sfx.dog(); Hero.wave = 0.5; return true; }
    const g = n.v; g.w = 5; g.h = Math.atan2(Sim.p.y - g.y, Sim.p.x - g.x); g.st = 0; Sim.p.h = g.h + Math.PI; Sfx.talk(); let b = null, bd = 26; for (const v of VENUES) { const d = Math.hypot(v.x - g.x, v.y - g.y); if (d < bd) { bd = d; b = v; } } g.say = (g.say < 0 ? g.id : g.say) + 1; Bubble.say(g, b && g.say % 2 ? NEARBY[b.id] : LINES[(g.say * 5 + g.id) % LINES.length]); return true;
  },
  banner(i) { const d = DISTRICTS[i], e = $('area'); e.innerHTML = `<b>${d[0]}</b><small>${d[6 - 1]}</small>`; e.classList.add('on'); this.areaT = 2.8; },
  toast(t) { this.toastQ.push(t); },
  hud(dt) {
    const aw = Iris.busy() && Iris.k < 0.8; if (aw !== this.aw) { this.aw = aw; $('hud').classList.toggle('away', aw); }
    const n = Sim.near, I = Iris.busy() ? null : n; let key = '', html = ''; if (I) { key = I.k + (I.k === 'door' ? I.v.id : '') + Input.last; const b = hintA(), kb = b ? `<kbd>${b}</kbd>` : ''; html = I.k === 'door' ? `${kb}<span><b>${I.v.id === 'hotel' ? 'Go into the Grand Hotel' : 'Play ' + esc(I.v.name)}</b><small>${esc(I.v.sub)}</small></span>${I.v.id !== 'hotel' && Pass.tier(I.v.id) ? Pass.medal(Pass.tier(I.v.id)) : ''}` : I.k === 'dog' ? `${kb}<span><b>Pat the dog</b></span>` : `${kb}<span><b>Say hello</b></span>`; if (Bubble.g && I.k === 'guest' && Bubble.g === I.v) { key = ''; } }
    if (key !== this.promptKey) { this.promptKey = key; const e = $('prompt'); e.hidden = !key; if (key) { e.innerHTML = html; e.className = I.k; } Touch.name(key ? (I.k === 'door' ? 'Go in' : I.k === 'dog' ? 'Pat' : 'Talk') : ''); }
    const d = districtAt(Sim.p.x, Sim.p.y); if (d !== this.area) { this.areaN += dt; if (this.areaN > 0.5) { this.area = d; this.areaN = 0; this.banner(d); Sfx.area(); } } else this.areaN = 0; if (this.areaT > 0) { this.areaT -= dt; if (this.areaT <= 0) $('area').classList.remove('on'); }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('on'); } else if (this.toastQ.length && !Iris.busy()) { $('toast').innerHTML = this.toastQ.shift(); $('toast').classList.add('on'); this.toastT = 3.4; }
    if (this.hintT > 0) { this.moved += Math.hypot(Sim.p.vx, Sim.p.vy) * dt; if (this.moved > 16) { this.hintT = 0; $('hint').classList.remove('on'); save('knows', 1); } }
    // the game behind this door starts loading while you stand at it
    if (I && I.k === 'door' && I.v.id !== 'hotel') { this.nearT += dt; if (this.nearT > 0.35 && !I.v.warm && /^http/.test(location.protocol)) { I.v.warm = 1; const l = document.createElement('link'); l.rel = 'prefetch'; l.href = '../' + I.v.href; document.head.appendChild(l); } } else this.nearT = 0;
  },
};

// ---------- the map: the whole island in one small picture, with a pin on every door
const Maps = {
  pic: null, k: 0, time: -1, at: null, box: [-10, 0, 232, 166],
  bake() {
    const [x0, y0, x1, y1] = this.box, w = Math.max(H > W ? 1000 : 720, Math.min(W, (H - 84) * (x1 - x0) / ((y1 - y0) * TY))), d = Math.min(1.5, devicePixelRatio || 1), k = w * d / (x1 - x0); this.w = w; if (this.pic && Math.abs(this.k - k) < 0.01 && this.time === Scene.time) return; if (this.pic) this.pic.width = 0;
    this.k = k; this.time = Scene.time; const c = this.pic = Scene.picture(x0, y0, x1, y1, k, Scene.time), g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0); const P = (x, y) => [(x - x0) * k / d, (y - y0) * k * TY / d]; for (const [n, x, y] of [['SNOW PEAK', 47, 49], ['STADIUM PARK', 160, 49], ['OLD TOWN', 56, 82.5], ['ARCADE STREET', 160, 82], ['THE GARDENS', 60, 117], ['SHOWTOWN', 146, 117], ['MOTOR PARK', 197, 117], ['THE BEACH', 100, 131]]) { const q = P(x, y); Art.txt(g, n, q[0], q[1], Math.max(9, w / 108), '#fff6dc', 'center', true, 800); }
  },
  html() { this.bake(); const [x0, y0, x1, y1] = this.box, p = Sim.p, pos = (x, y) => `left:${((x - x0) / (x1 - x0) * 100).toFixed(2)}%;top:${((y - y0) / (y1 - y0) * 100).toFixed(2)}%`; return `<div class="mapwrap"><div class="isle" style="width:${this.w | 0}px">${VENUES.map(v => `<button class="pin${Me.stamps.has(v.id) ? ' got' : ''}" data-act="pin" data-v="${v.id}" aria-label="${esc(v.name)}" style="${pos(v.gx, v.gy)}"></button>`).join('')}<i class="me" style="${pos(p.x, p.y)}"></i><span id="maptag"></span></div></div><div class="mapbar"><span class="mi"><b id="mapn"></b><small id="maps"></small></span><button class="go" data-act="ride">Ride there</button><button class="soft" data-act="surprise">Surprise me</button><button class="soft" data-act="resume" aria-label="Close the map">Close</button></div>`; },
  after() { const m = UI.el.querySelector('.isle'); this.pic.className = 'mappic'; m.prepend(this.pic); let b = null, bd = 1e9; for (const v of VENUES) { const d = Math.hypot(v.gx - Sim.p.x, v.gy - Sim.p.y); if (d < bd) { bd = d; b = v; } } this.pick(b); },
  pick(v) { this.at = v; for (const e of UI.el.querySelectorAll('.pin')) { const on = e.dataset.v === v.id; e.classList.toggle('on', on); if (on) { e.scrollIntoView({ block: 'nearest', inline: 'center' }); const t = $('maptag'); t.textContent = v.name; t.style.left = clamp(parseFloat(e.style.left), 7, 93) + '%'; t.style.top = e.style.top; } } $('mapn').textContent = v.name; $('maps').textContent = v.sub + (Me.stamps.has(v.id) ? ' · stamped' : ''); },
  nav() {
    const I = Input, dx = (I.rep('right') ? 1 : 0) - (I.rep('left') ? 1 : 0), dy = (I.rep('down') ? 1 : 0) - (I.rep('up') ? 1 : 0);
    if (dx || dy) { let b = null, bd = 1e9; for (const v of VENUES) { if (v === this.at) continue; const x = v.gx - this.at.gx, y = v.gy - this.at.gy, al = x * dx + y * dy, sd = Math.abs(x * dy) + Math.abs(y * dx); if (al <= 1) continue; const d = al + sd * 2.4; if (d < bd) { bd = d; b = v; } } if (b) { this.pick(b); Sfx.blip(0.9); } }
    if (I.pr('act')) UI.ride(this.at); else if (I.pr('alt') || I.pr('pause') || I.pr('back') || I.pr('map')) UI.back();
  },
  // the small map in the corner: a cheap flat picture of the island, turned into a disc round the walker
  small: null, mg: null, t: 0,
  mini() {
    const c = $('mini'); if (!SETTINGS.map) return; const q = 2, S = c.clientWidth || 120, d = Math.min(1.5, devicePixelRatio || 1);
    if (!this.small) { const m = this.small = Scene.canvas(GW * q, GH * q * TY), g = m.getContext('2d'); g.setTransform(q, 0, 0, q * TY, -X0 * q, -Y0 * q * TY); Rc(g, X0, Y0, GW, GH, '#1f6f9f'); g.fillStyle = '#eed29a'; g.fill(GP.coast); g.fillStyle = '#5da653'; g.fill(GP.grass); g.fillStyle = '#e9f0fb'; g.fill(GP.snow); for (const [a, b, e, f] of [PIER, PIER2]) Rc(g, a, b, e - a, f - b, '#b07a52'); g.lineCap = 'round'; for (const s of STREETS) { g.lineWidth = s.w; g.strokeStyle = s.k === 'neon' ? '#5d5288' : s.k === 'wood' ? '#c08a5a' : '#d8c9ae'; g.stroke(s.path); } E(g, PLAZA.x, PLAZA.y, 13, 13, '#d8c9ae'); E(g, PLAZA.x, PLAZA.y, 4, 4, '#3cb0d0'); for (const v of PLACES) { Rc(g, v.x - v.w / 2, v.y - v.d, v.w, v.d, v === HOTEL ? '#c23b4e' : v.open ? '#3f7a48' : '#5a3a78'); } }
    const w = Math.round(S * d); if (c.width !== w) { c.width = c.height = w; this.mg = c.getContext('2d'); } const g = this.mg, z = S / 74, p = Sim.p; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#1f6f9f'; g.fillRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2); g.scale(z / q, z / q); g.drawImage(this.small, -(p.x - X0) * q, -(p.y - Y0) * q * TY); g.restore();
    for (const v of VENUES) { const x = S / 2 + (v.gx - p.x) * z, y = S / 2 + (v.gy - p.y) * z * TY; if (x < -5 || y < -5 || x > S + 5 || y > S + 5) continue; g.fillStyle = OUT; g.beginPath(); g.arc(x, y, 4.2, 0, TAU); g.fill(); g.fillStyle = Me.stamps.has(v.id) ? '#8df29a' : '#ffd23f'; g.beginPath(); g.arc(x, y, 2.9, 0, TAU); g.fill(); }
    g.save(); g.translate(S / 2, S / 2); g.rotate(p.h); g.fillStyle = '#fff'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, 5.5); g.lineTo(-3, 0); g.lineTo(-6, -5.5); g.closePath(); g.stroke(); g.fill(); g.restore();
  },
};

// ---------- touch and mouse: a floating stick on the left, a tap or a click walks there
const Touch = {
  id: -1, on: false, x: 0, y: 0, ox: 0, oy: 0, cx: 0, cy: 0, t0: 0, far: 0, label: '-', hop: false, act: false,
  init() {
    cv.addEventListener('pointerdown', e => { Sfx.unlock(); if (UI.screen || Iris.busy()) return; if (e.pointerType === 'mouse') { if (e.button === 0) { Input.last = 'kb'; this.tap(e.clientX, e.clientY); } return; } Input.last = 'touch'; if (this.id >= 0) return; this.id = e.pointerId; this.ox = this.cx = e.clientX; this.oy = this.cy = e.clientY; this.t0 = performance.now(); this.far = 0; this.x = this.y = 0; this.on = false; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointermove', e => { if (e.pointerId !== this.id) return; const R = this.R(); let dx = e.clientX - this.ox, dy = e.clientY - this.oy; const m = Math.hypot(dx, dy); this.far = Math.max(this.far, m); if (this.far > 10) this.on = true; if (m > R * 1.25) { const k = 1 - R * 1.25 / m; this.ox += dx * k; this.oy += dy * k; dx = e.clientX - this.ox; dy = e.clientY - this.oy; } this.cx = e.clientX; this.cy = e.clientY; this.x = clamp(dx / R, -1.25, 1.25); this.y = clamp(dy / R, -1.25, 1.25); });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { if (e.pointerId !== this.id) return; if (t === 'pointerup' && this.far <= 10 && performance.now() - this.t0 < 450) this.tap(e.clientX, e.clientY); this.end(); });
    const b = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); Sfx.unlock(); Input.last = 'touch'; f(); }); b('bact', () => { this.act = true; }); b('bhop', () => { this.hop = true; }); $('prompt').addEventListener('click', () => { Sfx.unlock(); if (!UI.screen) UI.act(); }); $('bmenu').addEventListener('click', () => { Sfx.unlock(); UI.pause(); }); for (const i of ['bmap', 'mini']) $(i).addEventListener('click', () => { Sfx.unlock(); if (!UI.screen && !Iris.busy()) { UI.from = null; UI.show('map'); } }); $('touch').hidden = !isTouch;
  },
  R: () => clamp(Math.min(W, H) * 0.12, 40, 80), end() { this.id = -1; this.on = false; this.x = this.y = 0; },
  name(s) { if (s === this.label) return; this.label = s; $('bact').textContent = s; $('bact').style.visibility = s ? '' : 'hidden'; },
  tap(sx, sy) {   // what is under the finger: the front-most building whose picture covers it, or the ground
    const x = (sx * DPR + Cam.px) / (Cam.K * DPR) + X0, y = (sy * DPR + Cam.py) / (Cam.K * DPR * TY) + Y0; let hit = null; for (const v of PLACES) if (Math.abs(x - v.x) < v.w / 2 + 0.3 && y < v.y + 0.6 && y > v.y - v.d - (v.open ? 3 : v.h * TZ / TY)) if (!hit || v.y > hit.y) hit = v;
    for (const v of PLACES) if (Math.hypot(x - v.gx, y - v.gy - v.out * 1.4) < 1.7) hit = v; const n = Sim.near; if (hit && n && n.v === hit) return UI.enter(hit); if (n && n.k !== 'door' && Math.abs(x - n.v.x) < 1 && y > n.v.y - 2.6 && y < n.v.y + 0.5) return UI.act();
    if (!Sim.walkTo(x, y, hit)) Sfx.blip(0.5); else Sfx.blip(1.1);
  },
  draw(g) { if (!this.on) return; const R = this.R(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.4)'; g.fillStyle = 'rgba(16,10,34,.25)'; g.beginPath(); g.arc(this.ox, this.oy, R, 0, TAU); g.fill(); g.stroke(); g.fillStyle = Math.hypot(this.x, this.y) > 0.98 ? 'rgba(255,210,63,.75)' : 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(this.ox + this.x * R, this.oy + this.y * R, R * 0.42, 0, TAU); g.fill(); },
};

// ---------- a frame
const inp = { x: 0, y: 0, run: false, hop: false }, steps = new Stepper(1 / 60, 5);
const ground = (x, y) => onPier(x, y) ? 'wood' : shore(x, y) < 0.3 ? 'water' : near(x, y).d < 3.2 ? (Math.abs(y - 117) < 5 || y > 119 ? 'wood' : 'stone') : inside(SNOW, x, y) ? 'snow' : inside(GRASS, x, y) ? 'grass' : 'sand';
function input() {
  const I = Input, T = Touch; inp.x = (I.s.right ? 1 : 0) - (I.s.left ? 1 : 0); inp.y = (I.s.down ? 1 : 0) - (I.s.up ? 1 : 0); inp.run = !!I.s.run; inp.hop = inp.hop || I.pr('alt') || T.hop; T.hop = false;
  if (I.gp) for (const g of I.gp) { if (!g || !g.connected) continue; const x = g.axes[0] || 0, y = g.axes[1] || 0, m = Math.hypot(x, y), b = i => g.buttons[i] && g.buttons[i].pressed; if (m > 0.2) { const k = Math.min(1, (m - 0.2) / 0.7) / m; inp.x = x * k; inp.y = y * k; } if (b(5) || b(7)) inp.run = true; if (b(1) && !this.pb1) inp.hop = true; this.pb1 = b(1); if (b(2) && !this.pb2) I.padMap = true; this.pb2 = b(2); break; }
  if (T.on) { const m = Math.hypot(T.x, T.y); if (m > 0.16) { const k = Math.min(1, m) / m; inp.x = T.x * k; inp.y = T.y * k; inp.run = m > 0.98; } else inp.x = inp.y = 0; }
  if (Iris.busy()) { inp.x = inp.y = 0; inp.run = inp.hop = false; }
}
function events() {
  for (const [k, x, y, v] of Sim.ev) {
    if (k === 'foot') { const s = ground(x, y); Sfx.step(s, v); if (s === 'water') Fx.burst(x, y, 0.1, 5, 1.6, ['#ffffff', '#bff0ff'], 2, 0.4); else if (v && (s === 'sand' || s === 'snow')) Fx.burst(x, y, 0.05, 3, 1, [s === 'sand' ? '#e9cf98' : '#ffffff'], 2.4, 0.4); }
    else if (k === 'hop') Sfx.hop(); else if (k === 'land') { Sfx.land(v); if (v > 0.2) { Fx.ring(x, y, 0, 1.6, '#ffffff', 0.5); Fx.burst(x, y, 0.1, 12, 3, ['#ffffff', '#bff0ff'], 2.4, 0.5); } } else if (k === 'kick') { Sfx.kick(v); Fx.burst(x, y, 0.1, 3, 1.2, ['#fff2cf'], 1.8, 0.3); } else if (k === 'bonk') Sfx.bonk(v); else if (k === 'gull') Sfx.gull();
    else if (k === 'goal') { Sfx.goal(); Hero.wave = 1.6; UI.toast(v === 1 ? '<b>Goal!</b> The hotel guests go wild' : `<b>Goal!</b> That is ${v} today`); Fx.burst(x, y + 1, 1, 34, 6, ['#ffd23f', '#ff5a7a', '#38b8ff', '#7cf25a', '#ffffff'], 3, 1); }
    else if (k === 'found') { Sfx.found(); Hero.wave = 1.6; Fx.burst(x, y, 0.4, 26, 5, ['#ffd23f', '#ffffff', '#ffe99a'], 2.8, 0.9); Fx.ring(x, y, 0, 2.4, '#ffd23f', 0.6); UI.keep(); UI.toast(`<b>Lost ball found!</b> ${Sim.found.size} of 12`); unlocked(() => Sim.found.size, 1); }
  }
  Sim.ev.length = 0;
}
// a hat that has just been earned gets a word
function unlocked() { const had = load('hats', 4), n = HATS.reduce((m, h, i) => m | (h[2]() ? 1 << i : 0), 0); if (typeof had === 'number') HATS.forEach((h, i) => { if (h[1] && n & 1 << i && !(had & 1 << i)) UI.toast(`<b>New hat: ${h[0]}</b> Try it on at the Grand Hotel`); }); save('hats', n); }
const moving = f => { f(Sim); f(Sim.p); Sim.guests.forEach(f); Sim.balls.forEach(f); f(Sim.dog); Sim.gulls.forEach(f); };   // drawn between two steps, see Blend
let airT = 0, sky = 6;
function frame(dt) {
  Post.dim = [1, 0.55, 0][Scene.time];   // the clouds' shade is faint at sunset, and gone at night
  Input.poll(dt); const I = Input;
  if (UI.screen) { UI.nav(); if (UI.screen) { if (UI.still) return; UI.still = true; draw(0); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = `blur(${2 * DPR}px)`; ctx.drawImage(cv, 0, 0); ctx.restore(); return; } }
  if (!Iris.busy()) { if (I.pr('pause')) return UI.pause(); if (I.pr('map') || I.padMap) { I.padMap = false; UI.from = null; return UI.show('map'); } if (I.pr('act') || Touch.act) { Touch.act = false; Sfx.unlock(); if (!UI.act()) inp.hop = true; if (UI.screen) return; } } Touch.act = false;
  input.call(Input); steps.run(dt, () => { moving(Blend.keep); Sim.step(1 / 60, inp); inp.hop = false; });
  if (UI.leaving) { const v = UI.leaving, p = Sim.p; p.h = -v.out * Math.PI / 2; p.x += (v.gx - p.x) * Math.min(1, dt * 7); p.y += (v.gy - v.out * 0.1 - p.y) * Math.min(1, dt * 4); p.ph += dt * 10; p.run = 0.7; }
  events(); Blend.a = steps.alpha; moving(Blend.show); look(1 - Math.exp(-dt * 7)); if (Bubble.g) { Bubble.t -= dt; if (Bubble.t <= 0 || Math.hypot(Bubble.g.x - Sim.p.x, Bubble.g.y - Sim.p.y) > 9) Bubble.g = null; } Fx.step(dt);
  if (Scene.time === 2) { sky -= dt; if (sky <= 0) { sky = 5 + Math.random() * 9; const x = Cam.x + (Math.random() - 0.5) * W / Cam.K * 0.8, y = Cam.y - H / Cam.K * 0.3, c = [['#ff5a8a', '#ffd0e0'], ['#54e0ff', '#e0faff'], ['#ffd23f', '#fff6c8'], ['#9aff7a', '#eaffdc']][Math.random() * 4 | 0]; Fx.burst(x, y, 8, 34, 7, c, 2.6, 1.3); Sfx.boom(); } }
  pace(); draw(dt); Touch.draw(ctx); Iris.draw(dt); moving(Blend.hide); UI.hud(dt); airT -= dt; if (airT <= 0) { airT = 0.12; Maps.mini(); Sfx.air(clamp(1 - shore(Sim.p.x, Sim.p.y) / 16, 0, 1)); }
}
// ---------- arriving: out of the door of the game you left, back where you were, or on the plaza for the first time
function arrive() {
  // a game names its door in the address, so this works even where pages do not share storage (some browsers, from disk)
  const from = venue(location.hash.slice(1)), a = from ? { v: from.id } : load('at', null), v = a && a.v && PLACES.find(q => q.id === a.v); if (from) { if (Me.stamp(from.id)) save('back', from.id); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } } UI.leaving = null; Sim.hidden = false; if (v) Sim.atDoor(v); else if (a && Sim.safe(a.x, a.y)) Sim.place(a.x, a.y); else Sim.place(110, 96, -Math.PI / 2); look(1); UI.area = -1; UI.areaN = 0.4; Iris.open();
  const b = load('back', ''), s = venue(b); if (s) { UI.toast(`<b>Passport stamped: ${esc(s.name)}</b> ${Me.stamps.size} of 27`); save('back', ''); } unlocked(); if (v) save('at', { x: Sim.p.x, y: Sim.p.y });
  if (!load('knows', 0)) { UI.hintT = 1; UI.moved = 0; $('hint').innerHTML = isTouch ? 'Drag to walk, or tap a place. Go in where you see a <b>yellow arrow</b>' : '<kbd>W A S D</kbd> or arrows walk <kbd>Shift</kbd> run <kbd>Space</kbd> go in <kbd>M</kbd> map'; $('hint').classList.add('on'); }
}
(function boot() {
  cv = $('game'); ctx = cv.getContext('2d', { alpha: false }); UI.el = $('menu'); Sim.init(1 + Date.now() % 99991); Sim.found = new Set(load('found', []).filter(i => i >= 0 && i < LOST.length)); resize(); Hero.dress(); addEventListener('resize', () => { resize(); if (UI.screen) UI.show(UI.screen); }); Input.init(); Touch.init(); if (isTouch) Input.last = 'touch'; UI.el.addEventListener('click', e => UI.click(e)); $('mini').hidden = !SETTINGS.map;
  arrive(); const leave = () => { if (!UI.leaving) UI.keep(); }; addEventListener('pagehide', leave); addEventListener('pageshow', e => { if (e.persisted) { Me.stamps = new Set(load('stamps', [])); arrive(); UI.show(null); Loop.poke(); } });
  window.__world = { Sim, UI, Me, Cam, Scene, View, Iris, Maps, Touch, Input, SETTINGS, VENUES, PLACES, LOST, People, Hero, STAND, steps, Loop, HATS, districtAt, PROPS };
  // an untouched world keeps moving at full rate for a while, then slows to a few frames a second
  Loop.start({ frame, busy: () => !UI.screen && (Iris.busy() || Input.active || !!Sim.path || Touch.id >= 0 || performance.now() < Loop.until + 25000), hide() { leave(); Sfx.hold(true); }, show() { Sfx.hold(false); if (timeNow() !== Scene.time) { Scene.setup(Cam.K * DPR, timeNow()); People.clear(); Hero.dress(); } } });
})();
