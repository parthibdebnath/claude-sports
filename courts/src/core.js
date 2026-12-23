'use strict';
// Tennis and Badminton: tennis and badminton for the Claude sports resort
// core.js: helpers, settings, input (keyboard, gamepad, touch) and synthesised audio

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- persistence (every access guarded: storage can be blocked)
function load(k, d) { try { const v = JSON.parse(localStorage.getItem('rallypoint.' + k)); return v == null ? d : v; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem('rallypoint.' + k, JSON.stringify(v)); } catch (e) { } }

// sport: 0 tennis, 1 badminton. cpu: 0-2. tlen/blen: match length index. surf: tennis surface. assist: auto swing
const SETTINGS = Object.assign({ sound: 1, sport: 0, cpu: 0, tlen: 0, blen: 0, surf: 0, assist: 1 }, load('settings', {}));
const saveSettings = () => save('settings', SETTINGS);

// ---------- keyboard: one shared set of held keys, plus taps latched until the next frame
const KB = new Set(), TAPS = new Set();
const KEYMAPS = {
  // the resort's control standard (CONTROLS.md): hit is the main action (A), lob the second (B)
  // solo: every key works. Two players on one keyboard split it in two
  kb: { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], hit: ['Space', 'KeyJ', 'KeyF', 'Period', 'Enter', 'NumpadEnter', 'Numpad1'], lob: ['KeyK', 'KeyG', 'Slash', 'Numpad2'] },
  kbA: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], hit: ['Space', 'KeyF', 'KeyJ'], lob: ['KeyG', 'KeyK'] },
  kbB: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], hit: ['Period', 'Enter', 'NumpadEnter', 'Numpad1'], lob: ['Slash', 'Numpad2'] },
};
const MENU_KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back' };
const GAME_CODES = new Set([...Object.values(KEYMAPS).flatMap(m => Object.values(m).flat()), 'Escape', 'KeyP', 'Enter', 'Backspace', 'Tab']);
const KEY_NAMES = { Space: 'Space', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Period: '.', Slash: '/', Numpad1: 'Num 1', Numpad2: 'Num 2' };
const keyLabel = c => KEY_NAMES[c] || (c.startsWith('Key') ? c.slice(3) : c);
// the first key of an action, for on-screen hints
function keyFor(type, a) {
  if (type === 'pad') return { hit: 'A', lob: 'B' }[a] || a;
  if (type === 'touch') return { hit: 'Hit', lob: 'Lob' }[a] || a;
  return keyLabel(KEYMAPS[type][a][0]);
}
const moveLabel = type => type === 'kbA' ? 'W A S D' : type === 'kbB' ? 'Arrows' : type === 'kb' ? 'Arrows' : type === 'pad' ? 'Stick' : 'Joystick';
addEventListener('keydown', e => {
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
  if (GAME_CODES.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  KB.add(e.code); TAPS.add(e.code); Input.last = 'kb';
});
addEventListener('keyup', e => KB.delete(e.code));
addEventListener('blur', () => { KB.clear(); TAPS.clear(); Touch.reset(); });

// ---------- devices. Each player owns one or more; every device is polled once per frame
const pads = () => { try { return navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : []; } catch (e) { return []; } };
class Device {
  // type: kb | kbA | kbB | pad | touch. idx: gamepad index (pad), -1 = any pad
  constructor(type, idx = -1) { this.type = type; this.idx = idx; this.s = {}; this.p = {}; this.x = 0; this.y = 0; }
  poll(down, gp) {
    this.p = this.s; const s = {}; let x = 0, y = 0;
    if (this.type === 'touch') { x = Touch.x; y = Touch.y; s.hit = Touch.snap.hit; s.lob = Touch.snap.lob; }
    else if (this.type === 'pad') {
      for (const [i, g] of gp.entries()) {
        if (this.idx >= 0 && i !== this.idx) continue;
        const b = n => g.buttons[n] && g.buttons[n].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        if (Math.hypot(ax, ay) > 0.22) { x += ax; y += ay; }
        x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); y += (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
        s.hit = s.hit || b(0); s.lob = s.lob || b(1);
      }
    } else {
      const m = KEYMAPS[this.type], on = a => m[a].some(c => down.has(c));
      x = (on('right') ? 1 : 0) - (on('left') ? 1 : 0); y = (on('down') ? 1 : 0) - (on('up') ? 1 : 0);
      s.hit = on('hit'); s.lob = on('lob');
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    this.x = x; this.y = y; this.s = s;
  }
  pr(a) { return !!this.s[a] && !this.p[a]; }
}

// ---------- menus read every keyboard, every gamepad and taps on buttons (handled by the DOM)
const Input = {
  last: isTouch ? 'touch' : 'kb', s: {}, p: {}, held: {}, down: new Set(), gp: [], dt: 0,
  // once per frame: a snapshot of held keys plus taps since the last frame, then menu state
  frame(dt) {
    this.dt = dt; this.down = new Set([...KB, ...TAPS]); TAPS.clear(); this.gp = pads();
    // a touch button tapped and released between two frames still counts once
    Touch.snap = { hit: Touch.b.hit || Touch.tap.hit, lob: Touch.b.lob || Touch.tap.lob }; Touch.tap = {};
    const s = {};
    for (const c of this.down) { const a = MENU_KEYS[c]; if (a) s[a] = true; if (c === 'KeyP') s.pause = true; if (c === 'Escape') s.pause = true; }
    for (const g of this.gp) {
      const b = n => g.buttons[n] && g.buttons[n].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
      if (b(12) || ay < -0.5) s.up = true; if (b(13) || ay > 0.5) s.down = true; if (b(14) || ax < -0.5) s.left = true; if (b(15) || ax > 0.5) s.right = true;
      if (b(0)) s.ok = true; if (b(1)) s.back = true; if (b(9)) { s.pause = true; s.back = true; }
      if (g.buttons.some(x => x.pressed) || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5) this.last = 'pad';
    }
    this.p = this.s; this.s = s;
    for (const a of ['up', 'down', 'left', 'right', 'ok', 'back', 'pause']) this.held[a] = s[a] ? (this.held[a] || 0) + dt : 0;
  },
  pr(a) { return !!this.s[a] && !this.p[a]; },
  // a press, then auto-repeat while held
  rep(a) { const h = this.held[a]; return this.pr(a) || (h > 0.35 && Math.floor((h - 0.35) / 0.08) !== Math.floor((h - 0.35 - this.dt) / 0.08)); },
  // after a menu closes, ignore what is still held so it does not leak into play
  clear() { this.p = { ...this.s }; },
};

// ---------- touch: a floating joystick on the left half, Hit and Lob buttons on the right
const Touch = {
  x: 0, y: 0, b: { hit: false, lob: false }, tap: {}, snap: {}, el: null, stick: null, id: null, ox: 0, oy: 0,
  init() {
    this.el = document.getElementById('touch'); this.stick = document.getElementById('stick');
    const pad = document.getElementById('tpad');
    pad.addEventListener('pointerdown', e => {
      e.preventDefault(); Sfx.unlock(); Input.last = 'touch';
      this.id = e.pointerId; this.ox = e.clientX; this.oy = e.clientY; try { pad.setPointerCapture(e.pointerId); } catch (x) { }
      this.stick.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`; this.stick.hidden = false; this.move(e);
    });
    pad.addEventListener('pointermove', e => { if (e.pointerId === this.id) this.move(e); });
    const end = e => { if (e.pointerId !== this.id) return; this.id = null; this.x = this.y = 0; this.stick.hidden = true; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    for (const btn of this.el.querySelectorAll('[data-b]')) {
      const k = btn.dataset.b;
      const on = e => { e.preventDefault(); Sfx.unlock(); Input.last = 'touch'; this.b[k] = true; this.tap[k] = true; btn.classList.add('down'); try { btn.setPointerCapture(e.pointerId); } catch (x) { } };
      const off = e => { e.preventDefault(); this.b[k] = false; btn.classList.remove('down'); };
      btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('lostpointercapture', off);
    }
  },
  move(e) {
    const R = 46, dx = e.clientX - this.ox, dy = e.clientY - this.oy, l = Math.hypot(dx, dy);
    const k = l > R ? R / l : 1; this.x = dx * k / R; this.y = dy * k / R;
    if (Math.hypot(this.x, this.y) < 0.18) this.x = this.y = 0;
    this.stick.firstElementChild.style.transform = `translate(${dx * k}px,${dy * k}px)`;
  },
  reset() { this.x = this.y = 0; this.b.hit = this.b.lob = false; this.id = null; if (this.stick) this.stick.hidden = true; },
  show(v) { this.el.hidden = !(v && isTouch); document.getElementById('pause').hidden = !v; if (!v) this.reset(); },
};

// ---------- audio (Web Audio, all synthesised)
const Sfx = (() => {
  let ac = null, out = null, noiseBuf = null;
  function init() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = SETTINGS.sound ? 0.7 : 0;
    comp.connect(out); out.connect(ac.destination); out.c = comp;
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const live = () => ac && ac.state === 'running' && SETTINGS.sound;
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function noise(t, dur, freq, q, peak, type = 'bandpass') {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.002, peak, dur);
    s.connect(f); f.connect(g); g.connect(out.c); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function tone(t, freq, dur, peak, type = 'sine', slide = 0) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = ac.createGain(); env(g, t, 0.004, peak, dur); o.connect(g); g.connect(out.c); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    unlock() { init(); if (ac && ac.state === 'suspended') ac.resume(); },
    setOn(v) { if (out) out.gain.value = v ? 0.7 : 0; },
    blip(h = 1) { if (!live()) return; tone(ac.currentTime, 520 * h, 0.06, 0.07, 'triangle'); },
    // racket on ball: a hollow pock. Shuttle: a lighter, papery tick
    hit(v, shuttle) {
      if (!live()) return; const t = ac.currentTime, k = clamp(v, 0.2, 1.2);
      if (shuttle) { noise(t, 0.05, 3200, 1.2, 0.22 * k); tone(t, 1400, 0.03, 0.05 * k, 'triangle', 0.7); }
      else { tone(t, 380 + k * 120, 0.08, 0.22 * k, 'sine', 0.55); noise(t, 0.05, 1800, 1.4, 0.18 * k); }
    },
    bounce(v) { if (!live()) return; const t = ac.currentTime, k = clamp(v / 12, 0.1, 1); tone(t, 170, 0.07, 0.16 * k, 'sine', 0.6); noise(t, 0.04, 900, 1, 0.06 * k); },
    net() { if (!live()) return; noise(ac.currentTime, 0.18, 500, 0.8, 0.2, 'lowpass'); },
    land() { if (!live()) return; noise(ac.currentTime, 0.07, 1400, 1, 0.12); },
    toss() { if (!live()) return; noise(ac.currentTime, 0.05, 2400, 2, 0.04); },
    call() { if (!live()) return; const t = ac.currentTime; tone(t, 330, 0.18, 0.09, 'square', 1.02); },
    // crowd applause: filtered noise swelling and fading
    cheer(k = 1) { if (!live()) return; const t = ac.currentTime; for (let i = 0; i < 4; i++) noise(t + i * 0.12, 0.9 + k * 0.6, 1400 + i * 500, 0.5, 0.05 * k); },
    point() { if (!live()) return; const t = ac.currentTime; [659, 880].forEach((f, i) => tone(t + i * 0.09, f, 0.16, 0.07, 'triangle')); },
    win() { if (!live()) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.12, f, 0.3, 0.1, 'triangle')); },
  };
})();
