'use strict';
// shared/core.js: what the resort's canvas games have in common
// helpers, storage under a per-game prefix, input (keyboard, gamepad, touch), Web Audio synth,
// a fixed-step accumulator, a low-power main loop and a canvas sizing helper
// Classic script with no dependencies. Load it first. Games add their own sounds and actions on top

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- storage (every access guarded because storage can be blocked)
// store('starlight.') gives load(key, default), save(key, value) and settings(defaults)
function store(prefix) {
  return {
    load(k, d) { try { const v = JSON.parse(localStorage.getItem(prefix + k)); return v == null ? d : v; } catch (e) { return d; } },
    save(k, v) { try { localStorage.setItem(prefix + k, JSON.stringify(v)); } catch (e) { } },
    // the defaults overlaid with what was saved under 'settings'. Save it back with save('settings', obj)
    settings(defaults) { return Object.assign({}, defaults, this.load('settings', {})); },
  };
}

// ---------- canvas
// 1.5 keeps text and edges clean on 2x and 3x phone screens while filling 44% fewer pixels than 2 and 75% fewer than 3
const DPR_CAP = 1.5;
// sets the backing size from the CSS size. Returns the CSS size and the pixel ratio used
function fitCanvas(cv, cap = DPR_CAP) {
  const dpr = Math.min(cap, devicePixelRatio || 1), w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  // assigning width clears the canvas even to the same value, so only do it on a change
  if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  return { w, h, dpr };
}

// ---------- input
// Poll once per frame. Actions are the values of the key map. Gamepad buttons map to the actions named
// left, right, up, down, act, back and pause (D-pad or left stick, A, B, Start)
const KEY_NAMES = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', NumpadEnter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'R-Shift',
  Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'", Backslash: '\\',
};
const keyName = code => KEY_NAMES[code] || code.replace(/^Numpad/, 'Num ').replace(/^(Key|Digit)/, '');

// ---------- the resort's control standard (CONTROLS.md at the repo root). Every game builds its key map from KEYSET with
// stdKeys(), so a key means the same thing in every game. Roles: a = main action (gamepad A), b = second action or step back (B),
// x and y = extra actions (X, Y), hold = held modifier such as sprint (RB), l and r = a left/right pair such as switch player or curve (LB, RB)
// solo: what a one-player game accepts (both halves of the keyboard plus the J K L I face-button cluster), in label order
const KEYSET = {
  p1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['Space', 'KeyF'], b: ['KeyG'], x: ['KeyR'], y: ['KeyT'], hold: ['ShiftLeft'], l: ['KeyQ'], r: ['KeyE'] },
  p2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['Period', 'Enter', 'NumpadEnter', 'Numpad1'], b: ['Slash', 'Numpad2'], x: ['Comma', 'Numpad3'], y: ['Semicolon', 'Numpad5'], hold: ['ShiftRight', 'Numpad0'], l: ['Quote'], r: ['Backslash'] },
  // the right-hand cluster, laid out like a gamepad's face buttons: player 1's in a two-player game, everyone's in a one-player game
  extra: { a: ['KeyJ'], b: ['KeyK'], x: ['KeyL'], y: ['KeyI'] },
};
KEYSET.solo = {};
for (const r of Object.keys(KEYSET.p1)) {
  const dir = ['up', 'down', 'left', 'right'].includes(r);
  // label order: Space for a, then the face-button cluster (J K L I), then player 1's and player 2's keys
  KEYSET.solo[r] = dir ? [...KEYSET.p2[r], ...KEYSET.p1[r]] : r === 'a' ? ['Space', 'KeyJ', 'KeyF', ...KEYSET.p2.a] : [...(KEYSET.extra[r] || []), ...KEYSET.p1[r], ...KEYSET.p2[r]];
}
// a game's key map from roles: {action: role}. two: player 2's action name (a => a + '2'), for games two people play on one keyboard.
// shared: actions both players' keys drive (menus). extra: {KeyCode: action} mnemonic additions such as R for reset, listed first so
// hints show them. A mnemonic may only use a key whose role the game leaves unused. Esc and P always pause, Backspace always goes back
function stdKeys(roles, two, shared = [], extra = {}) {
  const k = {}, add = (codes, a) => { for (const c of codes) if (!(c in k)) k[c] = a; };
  for (const c in extra) add([c], extra[c]);
  add(['Escape', 'KeyP'], 'pause'); add(['Backspace'], 'back');
  for (const [a, role] of Object.entries(roles)) {
    if (!two || shared.includes(a)) { add(KEYSET.solo[role], a); continue; }
    add(KEYSET.p1[role], a); add(KEYSET.extra[role] || [], a); add(KEYSET.p2[role], two(a));
  }
  return k;
}
// keys: {KeyCode: action}. st: a store, so that rebound keys are kept under 'keys'
function createInput(keys, st) {
  const I = {
    keys, actions: [...new Set(Object.values(keys))], over: st ? st.load('keys', {}) : {},
    // s: held now, p: held at the last poll, held: seconds held. tap latches a press until the next poll
    s: {}, p: {}, held: {}, kb: {}, touch: {}, tap: {}, pd: {}, last: 'kb', active: false, dtLast: 0, np: 0, gp: null,
    init() {
      for (const a in this.over) this.bind(a, this.over[a], false);
      addEventListener('keydown', e => {
        const a = this.keys[e.code]; if (!a) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        e.preventDefault(); if (!e.repeat) this.tap[a] = true; this.kb[a] = true; this.last = 'kb';
      });
      addEventListener('keyup', e => { const a = this.keys[e.code]; if (a) this.kb[a] = false; });
      addEventListener('blur', () => { this.kb = {}; this.touch = {}; });
      // getGamepads() allocates, so it is only called once a pad has announced itself
      addEventListener('gamepadconnected', () => this.np++);
      addEventListener('gamepaddisconnected', () => { this.np = Math.max(0, this.np - 1); });
    },
    // makes codes the only keys for an action
    bind(action, codes, save = true) {
      for (const c in this.keys) if (this.keys[c] === action || codes.includes(c)) delete this.keys[c];
      for (const c of codes) this.keys[c] = action;
      if (save && st) { this.over[action] = codes; st.save('keys', this.over); }
    },
    // the name of the first key bound to an action, for on-screen hints
    label(action) { for (const c in this.keys) if (this.keys[c] === action) return keyName(c); return '?'; },
    poll(dt) {
      const pad = this.pd; let any = false;
      for (const a of this.actions) pad[a] = false;
      const on = a => { pad[a] = true; any = true; };
      // the list read here is kept in this.gp, so a game that wants analog values reads it again without a second call
      this.gp = this.np ? navigator.getGamepads() : null;
      if (this.gp) for (const g of this.gp) {
        if (!g || !g.connected) continue;
        const b = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        if (b(14) || ax < -0.45) on('left');
        if (b(15) || ax > 0.45) on('right');
        if (b(12) || ay < -0.45) on('up');
        if (b(13) || ay > 0.45) on('down');
        if (b(0)) on('act');
        if (b(1)) on('back');
        if (b(9)) on('pause');
      }
      if (any) { this.last = 'pad'; Loop.poke(); }
      this.dtLast = dt; this.active = false;
      for (const a of this.actions) {
        this.p[a] = this.s[a];
        // a tap seen as released at the last poll forces one up-frame first, so pr() still fires
        if (this.tap[a] && this.p[a] && !this.kb[a] && !this.touch[a]) this.p[a] = false;
        this.s[a] = !!(this.kb[a] || this.touch[a] || pad[a] || this.tap[a]);
        if (this.s[a]) this.active = true;
        this.held[a] = this.s[a] ? (this.held[a] || 0) + dt : 0;
      }
      this.tap = {};
    },
    pr(a) { return this.s[a] && !this.p[a]; },
    // a press, then auto-repeat while held (menus and fine adjustment)
    rep(a) { const h = this.held[a]; return this.pr(a) || (h > 0.35 && Math.floor((h - 0.35) / 0.07) !== Math.floor((h - 0.35 - this.dtLast) / 0.07)); },
    clear() { this.kb = {}; this.touch = {}; this.tap = {}; for (const a of this.actions) { this.s[a] = this.p[a] = false; this.held[a] = 0; } },
  };
  return I;
}

// ---------- audio (Web Audio, all synthesised)
// isOn() says whether sound is enabled. A game builds its own named sounds from noise() and tone()
// Times t are AudioContext seconds, so pass now() or later
function createSynth(isOn) {
  let ac = null, out = null, comp = null, buf = null;
  const live = () => !!ac && ac.state === 'running' && isOn();
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  return {
    live,
    now: () => ac.currentTime,
    // call from a user gesture. Creates the context once, resumes it if the browser suspended it
    unlock() {
      if (!ac) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
        comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = isOn() ? 0.7 : 0;
        comp.connect(out); out.connect(ac.destination);
        buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = buf.getChannelData(0); let b = 0;
        for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 3 + w * 0.15; }
      }
      if (ac.state === 'suspended') ac.resume();
    },
    setOn(v) { if (out) out.gain.value = v ? 0.7 : 0; },
    // suspends or resumes the context, so a hidden page spends nothing on audio
    hold(v) { if (ac) v ? ac.suspend() : ac.resume(); },
    noise(t, dur, freq, q, peak, type = 'bandpass') {
      const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); env(g, t, 0.003, peak, dur);
      s.connect(f); f.connect(g); g.connect(comp); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    },
    tone(t, freq, dur, peak, type = 'sine', slide = 0) {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      const g = ac.createGain(); env(g, t, 0.006, peak, dur); o.connect(g); g.connect(comp); o.start(t); o.stop(t + dur + 0.05);
    },
    // a looping low-passed noise (rolling, engines, wind). Silent until its gain is set. Returns {s, f, g}
    loopNoise(freq) {
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(comp); s.start();
      return { s, f, g };
    },
  };
}

// ---------- fixed steps
// Runs a simulation at a fixed step. alpha (0 to 1) is how far the next step is under way, for interpolated drawing
// peak is the most steps ever run in one call, which the performance test reads
class Stepper {
  constructor(step, max) { this.step = step; this.max = max; this.acc = 0; this.peak = 0; }
  get alpha() { return this.acc / this.step; }
  // calls fn once per elapsed step, at most max times, and stops early when fn returns true
  // Time left over after that is dropped, so a slow frame cannot make the next one slower still
  run(dt, fn, max = this.max) {
    this.acc += dt; let n = 0;
    while (this.acc >= this.step && n < max) { this.acc -= this.step; n++; if (fn()) break; }
    if (this.acc >= this.step) this.acc = 0;
    if (n > this.peak) this.peak = n;
    return n;
  }
}

// ---------- drawing the moment between two steps
// A screen of 90, 100 or 144 Hz fits no step: it would show one step, then none, then two, and everybody would shake. A game calls keep(o) for each thing that
// moves before every step, show(o) before drawing (with a = stepper.alpha) and hide(o) after, which puts the true numbers back. Clocks (ph, t, pt) that were
// set back, and anything that went over 1.2 in one step (put somewhere else), are shown as they are
const Blend = {
  KEYS: ['x', 'y', 'z', 'd', 's', 'q', 'h', 'ph', 't', 'pt'], a: 1,
  // o may also be an array of places (pool balls)
  keep(o) { if (o.length) { const n = o.length, b = o._b || (o._b = new Float64Array(n * 2)); for (let i = 0; i < n; i++) b[i] = o[i]; return; } const K = Blend.KEYS, n = K.length, b = o._b || (o._b = new Float64Array(n * 2)); for (let i = 0; i < n; i++) b[i] = o[K[i]]; },
  show(o) {
    const K = Blend.KEYS, n = K.length, b = o._b; if (!b) return; if (o.length) { for (let i = 0, m = o.length; i < m; i++) { const v = b[m + i] = o[i], d = v - b[i]; if (Math.abs(d) < 1.2) o[i] = v - d * (1 - Blend.a); } return; }
    for (let i = 0; i < n; i++) { const v = o[K[i]]; b[n + i] = v; let d = v - b[i]; if (i === 6) d -= Math.round(d / TAU) * TAU; if (Math.abs(d) < 1.2 && (i < 7 || d > 0)) o[K[i]] = v - d * (1 - Blend.a); }
  },
  hide(o) { if (o.length) { if (o._b) for (let i = 0, m = o.length; i < m; i++) o[i] = o._b[m + i]; return; } const K = Blend.KEYS, n = K.length, b = o._b; if (b) for (let i = 0; i < n; i++) if (b[n + i] === b[n + i]) o[K[i]] = b[n + i]; },
};

// ---------- main loop
// start({frame(dt), busy(), hide(), show()})
// frame runs on requestAnimationFrame while busy() is true or for lingerMs after any key, tap or pad input
// Otherwise it runs on a timer every idleMs, which keeps menus and quiet moments near zero CPU
// A hidden page runs nothing. hide and show are optional hooks for pausing the game and audio
const Loop = {
  idleMs: 66, lingerMs: 1500, maxDt: 0.05, frames: 0,
  o: null, last: 0, until: 0, raf: 0, timer: 0,
  start(o) {
    this.o = o; this.until = performance.now() + this.lingerMs; if (typeof Post !== 'undefined') Post.start(document.getElementById('game'));   // the light (shared/post.js)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.raf = this.timer = 0; if (o.hide) o.hide(); }
      else { if (o.show) o.show(); this.last = 0; this.until = performance.now() + this.lingerMs; this.next(); }
    });
    for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, () => this.poke(), true);
    this.next();
  },
  // asks for full-rate frames for the next lingerMs, and wakes an idle timer now
  poke() {
    this.until = performance.now() + this.lingerMs;
    if (this.timer) { clearTimeout(this.timer); this.timer = 0; this.next(); }
  },
  // a title screen is alive for a while after it opens or anything is pressed: the demo plays, light moves. Then it rests like any menu
  attract() { return typeof UI !== 'undefined' && UI.screen === 'title' && performance.now() < this.until + 24000; },
  // menus blur the picture behind them and the title does not, so coming from one to the other paints it again
  turn() { if (typeof UI === 'undefined' || UI.screen === this.scr) return; this.scr = UI.screen; if (typeof View === 'object' && 'dirty' in View) View.dirty = true; if (typeof Cam === 'object' && 'still' in Cam) Cam.still = false; },
  next() {
    if (document.hidden || this.raf || this.timer) return;
    if (performance.now() < this.until || this.attract() || this.o.busy()) this.raf = requestAnimationFrame(now => this.tick(now));
    else this.timer = setTimeout(() => this.tick(performance.now()), this.idleMs);
  },
  tick(now) {
    this.raf = this.timer = 0;
    const dt = Math.min(this.maxDt, Math.max(0, (now - (this.last || now)) / 1000)); this.last = now;
    this.frames++;
    // a frame that throws must not stop the loop
    // while the first-play card is up the game underneath stands still
    try { if (typeof Coach === 'undefined' || !Coach.open) { this.turn(); this.o.frame(dt); if (typeof Post !== 'undefined') Post.tick(dt); } } finally { this.next(); }
  },
};
