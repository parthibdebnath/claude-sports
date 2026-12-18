// base.js: Pinewind on top of shared/core.js: storage, settings, key map, input and the game's sounds

const ST = store('discgolf.');
const { load, save } = ST;

// guide: 0 off, 1 short, 2 full
const SETTINGS = ST.settings({ sound: 1, guide: 1 });
const saveSettings = () => save('settings', SETTINGS);

// Disc golf is turn based, so every device drives the same set of actions. cl and cr bend the throw left and right
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyQ: 'cl', KeyE: 'cr', Space: 'act', Enter: 'act', NumpadEnter: 'act', KeyJ: 'act', Backspace: 'back', KeyX: 'back', KeyK: 'back',
  Escape: 'pause', KeyP: 'pause',
};
const Input = createInput(KEYS, ST);
const pollCore = Input.poll;
// on top of the core's poll: the shoulder buttons LB and RB are the curve actions. Setting s after the core's poll
// keeps pr() working, because the next poll copies s into p before it reads the keys again
Input.poll = dt => {
  pollCore.call(Input, dt);
  if (!Input.np) return;
  for (const g of navigator.getGamepads()) {
    if (!g || !g.connected) continue;
    if (g.buttons[4] && g.buttons[4].pressed) { Input.s.cl = true; Input.last = 'pad'; Input.active = true; }
    if (g.buttons[5] && g.buttons[5].pressed) { Input.s.cr = true; Input.last = 'pad'; Input.active = true; }
  }
};

const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let lastThunk = 0;
  return {
    unlock: syn.unlock, setOn: syn.setOn, hold: syn.hold,
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // the release: an airy whoosh that is longer and brighter with power
    whoosh(p) { if (!live()) return; const t = now(), k = 0.3 + p * 0.7; noise(t, 0.12 + p * 0.25, 900 + p * 1600, 0.9, 0.18 * k); tone(t, 210 + p * 120, 0.08, 0.05 * k, 'triangle', 0.7); },
    // the disc clips branches or a trunk, v is the impact speed in m/s
    thunk(v) {
      if (!live()) return; const t = now(); if (t - lastThunk < 0.08) return; lastThunk = t;
      const k = clamp(v / 14, 0.2, 1); tone(t, 140 + Math.random() * 40, 0.12, 0.2 * k, 'triangle', 0.6); noise(t, 0.18, 600, 0.7, 0.14 * k);
    },
    land() { if (!live()) return; noise(now(), 0.16, 420, 0.6, 0.08, 'lowpass'); },
    // chains: a cluster of short bright metallic hits, then a settling rattle
    chains() {
      if (!live()) return; const t = now();
      for (let i = 0; i < 9; i++) { const dt = i * 0.035 + Math.random() * 0.02; tone(t + dt, 1800 + Math.random() * 1400, 0.09, 0.05, 'square', 0.8); noise(t + dt, 0.05, 5200, 3, 0.05); }
      noise(t + 0.3, 0.45, 4200, 2, 0.05);
    },
    // a disc that hits the basket but does not stay in
    clank() { if (!live()) return; const t = now(); tone(t, 620, 0.18, 0.12, 'square', 0.5); noise(t, 0.08, 3000, 2, 0.08); },
    splash() { if (!live()) return; const t = now(); noise(t, 0.5, 900, 0.5, 0.3); tone(t, 520, 0.3, 0.08, 'sine', 0.35); },
    out() { if (!live()) return; const t = now(); tone(t, 330, 0.2, 0.1, 'sawtooth', 0.6); tone(t + 0.18, 220, 0.3, 0.09, 'sawtooth', 0.6); },
    // a gust at the start of each hole, louder in a stronger wind
    wind(v) { if (!live() || v < 0.3) return; noise(now(), 1.2, 500, 0.4, clamp(v / 5, 0.05, 0.16), 'lowpass'); },
    cheer() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.3 + i * 0.09, f, 0.22, 0.11, 'triangle')); noise(t + 0.35, 1, 1400, 0.4, 0.1); },
    pick() { if (!live()) return; tone(now(), 240, 0.35, 0.09, 'sawtooth', 0.5); },
  };
})();
