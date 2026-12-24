// shared/coach.js: the first-play card (what the game is about, how it is played, the controls for the device in use), the same card on the
// How to play screen, and a checklist of the controls during the first match. The words come from shared/lessons.js through window.LESSONS
// Coach.first({ id, two, skip }, go): calls go() at once when this game has been explained before, else after the card
// Coach.html(id, { two, tips }): the card's inside for a help screen. tips: more paragraphs of HTML under it. The picture paints itself
const Coach = (() => {
  const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'Shift', Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'", Enter: 'Enter', Backspace: '⌫' };
  const name = c => NAMES[c] || c.replace(/^(Key|Digit)/, ''), dirs = (u, l, d, r) => ({ move: [u, l, d, r], lr: [l, r], ud: [u, d], up: [u], down: [d] });
  const ARR = dirs('ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'), WASD = dirs('KeyW', 'KeyA', 'KeyS', 'KeyD');
  // the keys of each role, as in CONTROLS.md. solo: one player. The first is the one to learn, the second also works
  const SOLO = { a: ['Space', 'KeyJ'], b: ['KeyK'], x: ['KeyL'], y: ['KeyI'], hold: ['ShiftLeft'], l: ['KeyQ'], r: ['KeyE'], lrs: ['KeyQ', 'KeyE'], 'r!': ['KeyR'], enter: ['Enter'], bksp: ['Backspace'] };
  const TWO = [Object.assign({ a: ['Space'], b: ['KeyG'], x: ['KeyR'], y: ['KeyT'], hold: ['ShiftLeft'], l: ['KeyQ'], 'r!': ['KeyR'] }, WASD), Object.assign({ a: ['Enter'], b: ['Slash'], x: ['Comma'], y: ['Semicolon'], hold: ['ShiftRight'], l: ['Quote'], 'r!': ['Semicolon'] }, ARR)];
  const PAD = { move: 'stick', lr: 'stick', ud: 'stick', up: 'stick', down: 'stick', a: 'A', b: 'B', x: 'X', y: 'Y', hold: 'RB', l: 'LB', r: 'RB', lrs: 'LB RB', mouse: '' };
  const k = (t, c = '') => `<kbd class="${c}">${t}</kbd>`, keys = l => l.map(c => k(name(c), c === 'Space' ? 'sp' : '')).join('');
  const cross = d => `<span class="cross">${k(name(d.move[0]), 'u')}${d.move.slice(1).map(c => k(name(c))).join('')}</span>`, STICK = '<i class="stick"></i>', MOUSE = '<i class="mouse"></i>', FINGER = '<i class="finger"></i>', or = '<em>or</em>';
  const dirCaps = (r, d) => r === 'move' ? cross(d) : keys(d[r]);
  const kb = (r, two) => r === 'mouse' ? MOUSE : r === 'type' ? k('A') + '<em>to</em>' + k('Z') : two ? TWO.map((T, i) => `<span class="pn">P${i + 1}</span>${ARR[r] ? dirCaps(r, T) : keys(T[r] || [])}`).join('') : ARR[r] ? dirCaps(r, ARR) + or + dirCaps(r, WASD) : r.length > 2 && r !== 'hold' ? keys(SOLO[r]) : (C.keys && C.keys(r) ? k(C.keys(r)) : SOLO[r].map(c => k(name(c), c === 'Space' ? 'sp' : '')).join(or));
  const pad = p => p === 'stick' ? STICK : p.split(' ').filter(Boolean).map(q => k(q, /^[ABXY]$/.test(q) ? 'pb ' + q : 'pb')).join('');
  const tch = t => t === 'stick' ? STICK : t === 'drag' || t === 'tap' ? FINGER : `<kbd class="tk">${t}</kbd>`;
  const load = () => { try { return JSON.parse(localStorage.getItem('resort.coach')) || {}; } catch (e) { return {}; } };
  const touchy = matchMedia('(pointer: coarse)').matches, DEV = [['kb', 'Keyboard'], ['pad', 'Gamepad'], ['touch', 'Touch']];
  const C = {
    open: false, last: touchy ? 'touch' : 'kb', keys: null, el: null, go: null, eat: {}, pads: 1, opt: null, bar: null,
    L: id => (window.LESSONS || {})[id], seen: id => !!load()[id], mark(id) { const s = load(); s[id] = 1; try { localStorage.setItem('resort.coach', JSON.stringify(s)); } catch (e) { } },
    first(o, go) { if (this.open) return; const L = this.L(o.id); if (!L || o.skip || this.seen(o.id)) { go(); return; } this.show(o, () => { this.mark(o.id); go(); this.list(o); }); },
    ctl(id, two, dev) { const L = this.L(id); return L.ctl.filter(c => dev === 'touch' ? c[2] : dev === 'pad' ? c[3] || PAD[c[0]] : !(two && /mouse|type/.test(c[0]))).map(c => ({ c, caps: dev === 'touch' ? tch(c[2]) : dev === 'pad' ? pad(c[3] || PAD[c[0]]) : kb(c[0], two), t: dev === 'touch' && c[0] === 'mouse' ? c[1].replace('Aim. Hold the button for power, let go', 'Drag on the table to aim').replace('Your mallet follows the mouse', 'Your mallet follows your finger').replace('Click', 'Tap') : c[1] })); },
    rows(id, two, dev) { const h = this.ctl(id, two, dev).map(r => `<li><span class="caps">${r.caps}</span><span>${r.t}</span></li>`).join(''), p = dev === 'kb' ? k('Esc') : dev === 'pad' ? k('Start', 'pb') : '<kbd class="tk">II</kbd>'; return h + `<li class="dim"><span class="caps">${p}</span><span>Pause. How to play is there too</span></li>`; },
    html(id, o = {}) {
      const L = this.L(id), dev = this.last; if (!L) return ''; this.opt = Object.assign({ id }, o); const nm = o.name || L.name || document.title;
      return `<div class="coach-top"><canvas data-art="${id}" aria-hidden="true"></canvas><div><small>${o.first ? 'First time? This is' : 'How to play'}</small><h2>${nm}</h2><p>${L.goal}</p></div></div>
        <div class="coach-mid"><section><h3>How it works</h3><ol>${L.how.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ol></section>
        <section><h3>Controls</h3><div class="devs" role="group" aria-label="Controls for">${DEV.map(([d, n]) => `<button data-dev="${d}" class="${d === dev ? 'is' : ''}">${n}</button>`).join('')}</div><ul class="ctl">${this.rows(id, o.two, dev)}</ul></section></div>${o.tips ? `<details class="more"><summary>More rules and tricks</summary>${o.tips.map(p => `<p>${p}</p>`).join('')}</details>` : ''}`;
    },
    show(o, go) {
      const e = this.el = document.createElement('div'); this.open = true; this.go = go; this.pads = 1; e.className = 'coach'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'How to play'); e.innerHTML = `<div class="coach-card">${this.html(o.id, Object.assign({ first: true }, o))}<div class="coach-end"><button class="coach-go">Let’s play</button><small>${touchy ? '' : 'Enter, Space or A'}</small></div></div>`; document.body.appendChild(e);
      e.querySelector('.coach-go').addEventListener('click', () => this.done()); this.poll();
    },
    done() { if (!this.open) return; this.open = false; const e = this.el, go = this.go; this.el = null; e.classList.add('out'); setTimeout(() => e.remove(), 260); go(); },
    // a gamepad while the card is open: the buttons must be up once before A counts, and go() waits until A is up again
    poll() { if (!this.open) return; const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean), a = g.some(p => p.buttons[0] && p.buttons[0].pressed); if (g.length) { const s = this.el.querySelector('.coach-card'), y = g[0].axes[1] || 0; if (Math.abs(y) > 0.3) s.scrollTop += y * 14; } if (this.pads === 1 && !a) this.pads = 0; else if (this.pads === 0 && a) { this.pads = 2; this.dev('pad'); } else if (this.pads === 2 && !a) { this.done(); return; } requestAnimationFrame(() => this.poll()); },
    dev(d) { this.last = d; for (const u of document.querySelectorAll('.ctl')) { u.innerHTML = this.rows(this.opt.id, this.opt.two, d); for (const b of u.parentNode.querySelectorAll('[data-dev]')) b.classList.toggle('is', b.dataset.dev === d); } },
    // the checklist: a chip per control, ticked off when it is used
    list(o) {
      const dev = this.last, two = o.two; this.unlist(); if (dev === 'touch') return; const e = document.createElement('div'), it = this.ctl(o.id, two, dev).filter(r => r.c[0] !== 'mouse' && r.c[0] !== 'type').slice(0, 5); if (!it.length) return; e.className = 'coach-bar'; e.innerHTML = it.map(r => `<span class="chip"><span class="caps">${r.caps}</span>${r.t.split(/[.,(]/)[0]}</span>`).join('');
      document.body.appendChild(e); const chips = [...e.children], menu = document.getElementById('menu'), T = two ? TWO : null, has = r => c => T ? T.some(t => (t[r] || []).includes(c)) : ARR[r] ? ARR[r].includes(c) || WASD[r].includes(c) : (SOLO[r] || []).includes(c) || (r === 'a' && (c === 'KeyF' || c === 'Enter')) || (r === 'b' && c === 'KeyG');
      const B = this.bar = { e, t: 0, left: it.length, use: f => { it.forEach((r, i) => { if (!r.ok && f(r.c[0])) { r.ok = true; chips[i].classList.add('ok'); B.left--; } }); if (!B.left && B.t < 44) B.t = 44; } };
      B.key = ev => { if (e.hidden || e.style.opacity === '0') return; B.use(r => has(r)(ev.code)); }; addEventListener('keydown', B.key, true);
      B.timer = setInterval(() => { const off = menu && !menu.hidden; e.style.opacity = off ? '0' : ''; if (!off && !document.hidden) B.t += 0.25; if (dev === 'pad' && !off) for (const p of navigator.getGamepads()) if (p) B.use(r => { const q = PAD[r]; return q === 'stick' ? Math.hypot(p.axes[0], p.axes[1]) > 0.5 : p.buttons[{ A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5 }[q]]?.pressed; }); if (B.t > 45) this.unlist(); }, 250);
    },
    unlist() { const B = this.bar; if (!B) return; this.bar = null; clearInterval(B.timer); removeEventListener('keydown', B.key, true); B.e.classList.add('out'); setTimeout(() => B.e.remove(), 400); },
    // connects a game with menus of its own: the card before act_go(), the card on the help screen with the game's own paragraphs under it, the light
    // switch in the settings and the next medal at the foot of the menu. o: { id(), name?(), two?(), skip?(), medals: [three ways to win] }
    wire(UI, o) {
      const go = UI.act_go, help = UI.render_help, set = UI.render_settings, main = UI.render_main, ch = UI.ch, opt = () => ({ id: o.id(), name: o.name ? o.name() : null, two: !!o.two && o.two(), skip: !!o.skip && o.skip() }), me = this;
      UI.act_go = function (...a) { me.first(opt(), () => go.apply(this, a)); };
      UI.render_help = function () { const t = /<div class="help">([^]*?)<\/div>/.exec(help.call(this)), q = opt(); return `<div class="side coach-help"><div class="coach-card">${me.html(q.id, { name: q.name, two: q.two, tips: t ? t[1].match(/<p[^>]*>[^]*?<\/p>/g).map(p => p.replace(/^<p[^>]*>|<\/p>$/g, '')) : null })}</div><button data-i data-act="back" class="go">Got it</button></div>`; };
      if (set) UI.render_settings = function () { return set.call(this).replace('<button data-i data-act="back"', `<div class="srow" data-i data-k="light"><span>Graphics</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${Post.want ? 'Full' : 'Simple'}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div><button data-i data-act="back"`); };
      UI.ch = function (k, d) { if (k !== 'light') return ch.call(this, k, d); Post.set(!Post.want); const s = this.sel; this.show('settings'); this.sel = s; if (this.focus) this.focus(); };
      UI.render_main = function () { return main.call(this).replace('<p class="foot">', `<p class="foot">${Pass.line(o.id(), o.medals)}. `); };
    },
    // the place as it was last seen behind the title. A window as wide as the card, from the middle of the picture, where the play is
    paint(c) { const p = Stage.shot, w = c.clientWidth, h = c.clientHeight; if (!p || !w || c.done) return; c.done = true; const k = Math.min(1.5, devicePixelRatio || 1), q = Math.max(w / p.width, h / p.height); c.width = w * k; c.height = h * k; c.getContext('2d').drawImage(p, (w - p.width * q) / 2 * k, (h - p.height * q) * 0.42 * k, p.width * q * k, p.height * q * k); },
  };
  // the card takes every key while it is open. A key that was down when it closed stays silent until it is let go
  addEventListener('keydown', e => {
    if (C.open) { e.preventDefault(); e.stopImmediatePropagation(); C.eat[e.code] = 1; if (e.repeat) return; if (C.last !== 'kb') C.dev('kb'); const s = C.el.querySelector('.coach-card'); if (e.code === 'ArrowDown' || e.code === 'KeyS') s.scrollTop += 90; else if (e.code === 'ArrowUp' || e.code === 'KeyW') s.scrollTop -= 90; else if (/^(Enter|NumpadEnter|Space|KeyJ|Escape|Backspace|Period)$/.test(e.code)) C.done(); return; }
    if (e.repeat && C.eat[e.code]) { e.preventDefault(); e.stopImmediatePropagation(); return; } delete C.eat[e.code]; C.last = 'kb';
  }, true);
  addEventListener('keyup', e => { delete C.eat[e.code]; }, true);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') C.last = 'touch'; const b = e.target.closest && e.target.closest('[data-dev]'); if (b) C.dev(b.dataset.dev); }, true);
  new MutationObserver(() => { for (const c of document.querySelectorAll('canvas[data-art]')) C.paint(c); for (const e of document.querySelectorAll('.logo span:not([data-t])')) e.dataset.t = e.textContent; }).observe(document.documentElement, { childList: true, subtree: true });
  return C;
})();
