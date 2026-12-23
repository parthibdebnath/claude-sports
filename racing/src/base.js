// base.js: Racing on top of shared/core.js: storage, settings, key map, input, seeded random numbers and the game's sounds

const ST = store('racing.');
const { load, save } = ST;

const SETTINGS = ST.settings({ sound: 1, units: 0, view: 0 });   // view: which camera (VIEWS in render.js)
SETTINGS.view = clamp(SETTINGS.view | 0, 0, 2);
const saveSettings = () => save('settings', SETTINGS);

const mod = (a, n) => ((a % n) + n) % n;
const wrapPI = a => mod(a + Math.PI, TAU) - Math.PI;
// seeded random numbers (mulberry32): scenery, grids and CPU personalities repeat for the same seed
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gaussOf = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// ---------- input
// Menus use the digital actions. Driving reads the keyboard and touch state plus the gamepad's analog values (Input.pad)
// W A S D and R (reset) belong to player 1, the arrow keys and ; (reset) to player 2. With one player on the device both sets drive the car,
// and the menus take both sets too (dirPr, dirRep)
// keys follow the resort's control standard (CONTROLS.md, KEYSET in shared/core.js)
// R is the mnemonic reset key for player 1 (the standard X key, which racing leaves unused)
const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', reset: 'y', act: 'a', back: 'b' }, a => a + '2', ['act', 'back'], { KeyR: 'reset', KeyV: 'view' });
const Input = createInput(KEYS);
const dirPr = a => Input.pr(a) || Input.pr(a + '2');
const dirRep = a => Input.rep(a) || Input.rep(a + '2');
// the key name for on-screen hints. The core spells the slash key as a word
const keyLab = a => { const s = Input.label(a); return s === 'Slash' ? '/' : s; };
// pad: every gamepad together (one player). pads[0] and pads[1]: the first and second gamepad (two players)
Input.pad = { ax: 0, th: 0, br: 0 };
Input.pads = [{ ax: 0, th: 0, br: 0 }, { ax: 0, th: 0, br: 0 }];
const pollDigital = Input.poll;
// one gamepad's reading added to q: the D-pad wins over the stick, otherwise the stick furthest from centre
function padAdd(q, dp, st, th, br) {
  if (dp) q.ax = dp; else if (Math.abs(st) > Math.abs(q.ax)) q.ax = st;
  q.th = Math.max(q.th, th); q.br = Math.max(q.br, br);
}
// on top of the core's digital poll: Y resets the car, and the stick and triggers steer, accelerate and brake
// D-pad is full lock, RT or A is the throttle, LT or B the brake. Y on the second gamepad is player 2's reset
Input.poll = dt => {
  pollDigital.call(Input, dt);
  const an = Input.pad, ps = Input.pads;
  an.ax = an.th = an.br = 0; ps[0].ax = ps[0].th = ps[0].br = ps[1].ax = ps[1].th = ps[1].br = 0;
  let reset = false, reset2 = false, k = 0;
  if (Input.np) for (const g of navigator.getGamepads()) {
    if (!g || !g.connected) continue;
    const b = i => g.buttons[i] && g.buttons[i].pressed, v = i => g.buttons[i] ? g.buttons[i].value : 0, ax = g.axes[0] || 0;
    if (b(3)) { if (k) reset2 = true; else reset = true; }
    const dp = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), st = Math.abs(ax) > 0.12 ? Math.sign(ax) * (Math.abs(ax) - 0.12) / 0.88 : 0;
    const th = Math.max(v(7), b(0) ? 1 : 0), br = Math.max(v(6), b(1) ? 1 : 0);
    padAdd(an, dp, st, th, br); padAdd(ps[Math.min(k, 1)], dp, st, th, br);
    k++;
  }
  if (reset) Input.s.reset = true;
  if (reset2) Input.s.reset2 = true;
  if (reset || reset2 || an.ax || an.th || an.br) Input.last = 'pad';
};
// the small per-step object a car is driven with: steer -1..1 (right is positive), throttle 0..1, brake 0..1
// who: left out for the only player on the device (every key set, touch and every gamepad),
// 0 for player 1 of two (W A S D, touch, first gamepad), 1 for player 2 (arrow keys, second gamepad)
const NO_TOUCH = {};
function playerInput(out, who) {
  const I = Input, k = I.kb, t = who === 1 ? NO_TOUCH : I.touch, p = who == null ? I.pad : I.pads[who];
  const key = a => who === 1 ? k[a + '2'] : who === 0 ? k[a] : k[a] || k[a + '2'];
  let st = ((key('right') || t.right) ? 1 : 0) - ((key('left') || t.left) ? 1 : 0);
  if (p.ax) st = p.ax;
  out.st = st; out.th = Math.max((key('up') || t.up) ? 1 : 0, p.th); out.br = Math.max((key('down') || t.down) ? 1 : 0, p.br);
  return out;
}

// ---------- audio: one engine voice and one tyre voice for the player's car
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let eng = null, sq = null, lastHit = 0;
  return {
    unlock: syn.unlock, hold: syn.hold,
    setOn(v) { syn.setOn(v); if (!v) this.silence(); },
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    beep(f, dur = 0.16) { if (!live()) return; tone(now(), f, dur, 0.14, 'square'); },
    // engine pitch follows speed with five gears, so it rises and drops on each shift. v < 0 stops it
    engine(v, th) {
      if (!live() || v < 0) { this.stopEngine(); return; }
      if (!eng) {
        // the core's loop noise supplies the low-pass filter and the gain into the compressor. Its noise is stopped and two oscillators feed the filter instead
        const n = syn.loopNoise(380), ac = n.s.context, o1 = ac.createOscillator(), o2 = ac.createOscillator(), g2 = ac.createGain();
        n.s.stop();
        o1.type = 'sawtooth'; o2.type = 'square'; n.f.Q.value = 1.2; g2.gain.value = 0.35;
        o1.connect(n.f); o2.connect(g2); g2.connect(n.f); o1.start(); o2.start();
        eng = { o1, o2, f: n.f, g: n.g };
      }
      const gear = Math.min(4, Math.floor(v / 12)), rpm = clamp(0.12 + 0.68 * (v - gear * 12) / 12 + 0.2 * th, 0, 1), t = now(), fr = 38 + 120 * rpm;
      eng.o1.frequency.setTargetAtTime(fr, t, 0.04); eng.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.04);
      eng.f.frequency.setTargetAtTime(380 + 1500 * rpm, t, 0.05); eng.g.gain.setTargetAtTime(0.05 + 0.06 * th, t, 0.05);
    },
    stopEngine() { if (eng) { eng.o1.stop(); eng.o2.stop(); eng.g.disconnect(); eng = null; } },
    // tyre squeal: level 0..1
    squeal(level) {
      if (!live() || (!sq && level < 0.02)) { if (sq && !live()) this.stopSqueal(); return; }
      if (!sq) { sq = syn.loopNoise(1900); sq.f.type = 'bandpass'; sq.f.Q.value = 4; }
      sq.g.gain.setTargetAtTime(level * 0.13, now(), 0.04);
    },
    stopSqueal() { if (sq) { sq.s.stop(); sq.g.disconnect(); sq = null; } },
    thud(v) {
      if (!live()) return; const t = now(); if (t - lastHit < 0.12) return; lastHit = t;
      const k = clamp(v / 25, 0.15, 1); noise(t, 0.12 + k * 0.2, 140 + 120 * (1 - k), 1, 0.35 * k, 'lowpass'); noise(t, 0.05, 2400, 1.5, 0.1 * k);
    },
    lap() { if (!live()) return; const t = now(); [659, 988].forEach((f, i) => tone(t + i * 0.1, f, 0.18, 0.1, 'triangle')); },
    finish() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.11, f, 0.3, 0.12, 'triangle')); noise(t + 0.2, 1.0, 1400, 0.4, 0.1); },
    silence() { this.stopEngine(); this.stopSqueal(); },
  };
})();
