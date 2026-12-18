// base.js: Lantern Links on top of shared/core.js: storage, settings, key map, input and the game's sounds

const ST = store('golf.');
const { load, save } = ST;

const SETTINGS = ST.settings({ sound: 1, guide: 2 });
const saveSettings = () => save('settings', SETTINGS);

// Golf is turn based, so every device drives the same set of actions
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'act', Enter: 'act', NumpadEnter: 'act', KeyJ: 'act', Backspace: 'back', KeyX: 'back', KeyK: 'back', Escape: 'pause', KeyP: 'pause',
};
const Input = createInput(KEYS, ST);

const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let lastBump = 0;
  return {
    unlock: syn.unlock, setOn: syn.setOn, hold: syn.hold,
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // a club strike: a click plus a short low thump, louder with power
    putt(p) { if (!live()) return; const t = now(), k = 0.35 + p * 0.65; noise(t, 0.05, 2400, 1.4, 0.22 * k); tone(t, 170, 0.09, 0.2 * k, 'triangle', 0.5); },
    // the ball hits a wall or a moving arm, v is the impact speed in m/s
    bump(v) {
      if (!live()) return; const t = now(); if (t - lastBump < 0.04) return; lastBump = t;
      const k = clamp(v / 6, 0.15, 1); tone(t, 380 + Math.random() * 90, 0.06, 0.09 * k, 'square', 0.6); noise(t, 0.04, 1500, 1, 0.08 * k);
    },
    sand() { if (!live()) return; noise(now(), 0.28, 700, 0.6, 0.12, 'lowpass'); },
    splash() { if (!live()) return; const t = now(); noise(t, 0.5, 900, 0.5, 0.3); tone(t, 520, 0.3, 0.08, 'sine', 0.35); },
    sink() { if (!live()) return; const t = now(); tone(t, 330, 0.14, 0.16, 'sine', 0.5); tone(t + 0.16, 784, 0.25, 0.1, 'triangle'); tone(t + 0.26, 988, 0.3, 0.09, 'triangle'); },
    cheer() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.3 + i * 0.09, f, 0.22, 0.11, 'triangle')); noise(t + 0.35, 1, 1400, 0.4, 0.1); },
    pick() { if (!live()) return; tone(now(), 240, 0.35, 0.09, 'sawtooth', 0.5); },
  };
})();
