// base.js: Bumper Bash on top of shared/core.js: storage, settings, key map, input for two local drivers, seeded random numbers and the game's sounds

const ST = store('bumper.');
const { load, save } = ST;

const SETTINGS = ST.settings({ sound: 1, shake: 1 });
const saveSettings = () => save('settings', SETTINGS);

const mod = (a, n) => ((a % n) + n) % n;
const wrapPI = a => mod(a + Math.PI, TAU) - Math.PI;
// seeded random numbers (mulberry32): starting spots and CPU mistakes repeat for the same seed
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gaussOf = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };

// ---------- input
// Player 1 drives with W A S D and boosts with Space. Player 2 drives with the arrow keys and boosts with Enter
// In a one-player game player 1 may use either set. Menus accept both sets, so Enter and the arrows work there too
const KEYS = {
  KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right', Space: 'act', KeyF: 'act',
  ArrowUp: 'up2', ArrowLeft: 'left2', ArrowDown: 'down2', ArrowRight: 'right2', Enter: 'act2', NumpadEnter: 'act2', ShiftRight: 'act2', Slash: 'act2',
  Backspace: 'back', Escape: 'pause', KeyP: 'pause',
};
const Input = createInput(KEYS);
// pads[0] and pads[1]: the first two connected gamepads as a wanted direction (x, y, length 0..1) and a boost button
Input.pads = [{ x: 0, y: 0, b: false }, { x: 0, y: 0, b: false }];
// the floating touch stick for player 1 (Touch in ui.js). x and y are -1..1 in screen directions
Input.stick = { on: false, id: -1, x: 0, y: 0, ox: 0, oy: 0, cx: 0, cy: 0 };
// boost key presses latched since the last poll, so a tap shorter than one frame still boosts
Input.boostTap = [false, false];
const pollDigital = Input.poll;
Input.poll = dt => {
  Input.boostTap[0] = !!Input.tap.act; Input.boostTap[1] = !!Input.tap.act2;
  pollDigital.call(Input, dt);
  const P = Input.pads;
  for (const p of P) { p.x = 0; p.y = 0; p.b = false; }
  if (!Input.np) return;
  let k = 0;
  for (const g of navigator.getGamepads()) {
    if (!g || !g.connected || k > 1) continue;
    const p = P[k++], b = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0;
    const dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (dx || dy) { const m = Math.hypot(dx, dy); p.x = dx / m; p.y = dy / m; }
    else { const m = Math.hypot(ax, ay); if (m > 0.18) { const s = Math.min(1, (m - 0.18) / 0.82) / m; p.x = ax * s; p.y = ay * s; } }
    // A, RB or RT boosts
    p.b = !!(b(0) || b(5) || b(7));
    if (p.x || p.y || p.b) Input.last = 'pad';
  }
};
// fills a human car's input: the direction the driver wants to go (world axes, length 0..1) and the boost button
// Player 1: W A S D, Space, the touch stick and the first gamepad. Player 2: the arrow keys, Enter and the second gamepad
// solo: a one-player game, so player 1 also gets the arrow keys, Enter and the second gamepad
function playerInput(n, solo, out) {
  const k = Input.kb, P = Input.pads;
  let x = 0, y = 0, b = false;
  if (n === 1 || solo) { x += (k.right ? 1 : 0) - (k.left ? 1 : 0); y += (k.down ? 1 : 0) - (k.up ? 1 : 0); }
  if (n === 2 || solo) { x += (k.right2 ? 1 : 0) - (k.left2 ? 1 : 0); y += (k.down2 ? 1 : 0) - (k.up2 ? 1 : 0); }
  x = clamp(x, -1, 1); y = clamp(y, -1, 1);
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  if (n === 1) {
    b = !!(k.act || Input.touch.act || Input.boostTap[0] || P[0].b || (solo && (k.act2 || Input.boostTap[1] || P[1].b)));
    const S = Input.stick;
    if (S.on) { const sm = Math.hypot(S.x, S.y); x = sm > 1 ? S.x / sm : S.x; y = sm > 1 ? S.y / sm : S.y; }
    const p = P[0].x || P[0].y ? P[0] : solo ? P[1] : null;
    if (p && (p.x || p.y)) { x = p.x; y = p.y; }
  } else {
    b = !!(k.act2 || Input.boostTap[1] || P[1].b);
    if (P[1].x || P[1].y) { x = P[1].x; y = P[1].y; }
  }
  out.x = x; out.y = y; out.b = b;
  return out;
}

// ---------- audio: the motor hum of the human cars, bumps, boosts, falls and the round bell
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let hum = null, lastHit = 0, lastZap = 0;
  return {
    unlock: syn.unlock, hold: syn.hold,
    setOn(v) { syn.setOn(v); if (!v) this.silence(); },
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    beep(f, dur = 0.16) { if (!live()) return; tone(now(), f, dur, 0.13, 'square'); },
    // an electric buzz whose pitch follows speed. v < 0 stops it
    hum(v, th) {
      if (!live() || v < 0) { this.stopHum(); return; }
      if (!hum) {
        // the core's loop noise supplies the low-pass filter and the gain into the compressor. Its noise is stopped and a saw wave feeds the filter instead
        const n = syn.loopNoise(500), ac = n.s.context, o = ac.createOscillator();
        n.s.stop(); o.type = 'sawtooth'; n.f.Q.value = 2; o.connect(n.f); o.start();
        hum = { o, f: n.f, g: n.g };
      }
      const t = now(), k = clamp(v / 14, 0, 1);
      hum.o.frequency.setTargetAtTime(70 + 150 * k, t, 0.05); hum.f.frequency.setTargetAtTime(420 + 1300 * k, t, 0.06);
      hum.g.gain.setTargetAtTime(0.02 + 0.05 * Math.max(k, th * 0.5), t, 0.06);
    },
    stopHum() { if (hum) { hum.o.stop(); hum.g.disconnect(); hum = null; } },
    // a rubber bumper hit, v is the closing speed in m/s
    thud(v) {
      if (!live()) return; const t = now(); if (t - lastHit < 0.06) return; lastHit = t;
      const k = clamp(v / 14, 0.12, 1);
      noise(t, 0.1 + k * 0.18, 160 + 160 * (1 - k), 1, 0.4 * k, 'lowpass'); tone(t, 105 + 60 * k, 0.14, 0.2 * k, 'triangle', 0.5); noise(t, 0.04, 2600, 1.4, 0.12 * k);
    },
    zap() {
      if (!live()) return; const t = now(); if (t - lastZap < 0.08) return; lastZap = t;
      tone(t, 280, 0.24, 0.07, 'sawtooth', 3.4); noise(t, 0.18, 3400, 2, 0.06);
    },
    fall() { if (!live()) return; const t = now(); tone(t, 620, 0.7, 0.1, 'sine', 0.2); noise(t, 0.6, 600, 0.6, 0.12, 'lowpass'); },
    bell() { if (!live()) return; const t = now(); [880, 1320, 1760].forEach((f, i) => tone(t, f, 0.9 - i * 0.2, 0.09 - i * 0.02, 'sine')); },
    cheer() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.2 + i * 0.1, f, 0.28, 0.11, 'triangle')); noise(t + 0.3, 1, 1400, 0.4, 0.1); },
    silence() { this.stopHum(); },
  };
})();
