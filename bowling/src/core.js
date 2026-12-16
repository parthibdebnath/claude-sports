'use strict';
// Starlight Lanes: ten-pin bowling for the Claude sports resort
// core.js: helpers, settings, input (keyboard, gamepad, touch) and synthesised audio

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- persistence (every access guarded: storage can be blocked)
function load(k, d) { try { const v = JSON.parse(localStorage.getItem('starlight.' + k)); return v == null ? d : v; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem('starlight.' + k, JSON.stringify(v)); } catch (e) { } }

const SETTINGS = Object.assign({ sound: 1, guide: 1 }, load('settings', {}));
const saveSettings = () => save('settings', SETTINGS);

// ---------- input
// Bowling is turn based, so every device drives the same set of actions. Poll once per frame
const ACTIONS = ['left', 'right', 'up', 'down', 'act', 'back', 'pause'];
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'act', Enter: 'act', NumpadEnter: 'act', KeyJ: 'act', Backspace: 'back', KeyX: 'back', KeyK: 'back', Escape: 'pause', KeyP: 'pause',
};
const Input = {
  // tap latches a press until the next poll, so a key tapped and released between two frames still counts
  s: {}, p: {}, kb: {}, touch: {}, tap: {}, held: {}, last: 'kb',
  init() {
    addEventListener('keydown', e => {
      const a = KEYS[e.code]; if (!a) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      e.preventDefault(); if (!e.repeat) this.tap[a] = true; this.kb[a] = true; this.last = 'kb';
    });
    addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) this.kb[a] = false; });
    addEventListener('blur', () => { this.kb = {}; this.touch = {}; });
  },
  poll(dt) {
    const pad = {};
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) {
      if (!g || !g.connected) continue;
      const b = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
      if (b(14) || ax < -0.45) pad.left = true;
      if (b(15) || ax > 0.45) pad.right = true;
      if (b(12) || ay < -0.45) pad.up = true;
      if (b(13) || ay > 0.45) pad.down = true;
      if (b(0)) pad.act = true;
      if (b(1)) pad.back = true;
      if (b(9)) pad.pause = true;
      if (Object.keys(pad).length) this.last = 'pad';
    }
    for (const a of ACTIONS) {
      this.p[a] = this.s[a];
      // a tap seen as released at the last poll forces one up-frame first, so pr() still fires
      if (this.tap[a] && this.p[a] && !this.kb[a] && !this.touch[a]) this.p[a] = false;
      this.s[a] = !!(this.kb[a] || this.touch[a] || pad[a] || this.tap[a]);
      this.held[a] = this.s[a] ? (this.held[a] || 0) + dt : 0;
    }
    this.tap = {};
  },
  pr(a) { return this.s[a] && !this.p[a]; },
  rl(a) { return !this.s[a] && this.p[a]; },
  // a press, then auto-repeat while held (menus and fine adjustment)
  rep(a) { const h = this.held[a]; return this.pr(a) || (h > 0.35 && Math.floor((h - 0.35) / 0.07) !== Math.floor((h - 0.35 - this.dtLast) / 0.07)); },
  dtLast: 0,
  clear() { this.kb = {}; this.touch = {}; this.tap = {}; for (const a of ACTIONS) { this.s[a] = this.p[a] = false; this.held[a] = 0; } },
};

// ---------- audio (Web Audio, all synthesised)
const Sfx = (() => {
  let ac = null, out = null, noiseBuf = null, roll = null;
  function init() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = SETTINGS.sound ? 0.7 : 0;
    comp.connect(out); out.connect(ac.destination); out.c = comp;
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03; d[i] = b * 3 + w * 0.15; }
  }
  const live = () => ac && ac.state === 'running' && SETTINGS.sound;
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function noise(t, dur, freq, q, peak, type = 'bandpass') {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(out.c); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(t, freq, dur, peak, type = 'sine', slide = 0) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = ac.createGain(); env(g, t, 0.006, peak, dur); o.connect(g); g.connect(out.c); o.start(t); o.stop(t + dur + 0.05);
  }
  let lastPin = 0;
  return {
    unlock() { init(); if (ac && ac.state === 'suspended') ac.resume(); },
    setOn(v) { if (out) out.gain.value = v ? 0.7 : 0; },
    blip(h = 1) { if (!live()) return; tone(ac.currentTime, 520 * h, 0.07, 0.08, 'triangle'); },
    // the rolling rumble follows the ball's speed. level 0 stops it
    roll(level, gutter) {
      if (!live()) { if (roll) { roll.g.gain.value = 0; } return; }
      if (!roll) {
        const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
        const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(out.c); s.start();
        roll = { s, f, g };
      }
      const t = ac.currentTime;
      roll.g.gain.setTargetAtTime(level * 0.55, t, 0.05);
      roll.f.frequency.setTargetAtTime(gutter ? 420 : 110 + level * 90, t, 0.05);
    },
    release() { if (!live()) return; noise(ac.currentTime, 0.12, 180, 0.8, 0.35, 'lowpass'); },
    pin(v) {
      if (!live()) return; const t = ac.currentTime; if (t - lastPin < 0.012) return; lastPin = t;
      const k = clamp(v / 4, 0.1, 1);
      noise(t, 0.05 + k * 0.08, 2200 + Math.random() * 1600, 1.6, 0.25 * k);
      tone(t, 900 + Math.random() * 500, 0.05, 0.05 * k, 'square', 0.6);
    },
    thud() { if (!live()) return; noise(ac.currentTime, 0.18, 120, 1, 0.3, 'lowpass'); },
    strike() { if (!live()) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0.22, 0.12, 'triangle')); noise(t + 0.1, 1.1, 1400, 0.4, 0.12); },
    spare() { if (!live()) return; const t = ac.currentTime; [587, 880].forEach((f, i) => tone(t + i * 0.1, f, 0.2, 0.1, 'triangle')); },
    gutter() { if (!live()) return; const t = ac.currentTime; tone(t, 220, 0.35, 0.09, 'sawtooth', 0.5); },
    reset() { if (!live()) return; noise(ac.currentTime, 0.25, 700, 0.7, 0.08); },
    silence() { if (roll) roll.g.gain.value = 0; },
  };
})();
