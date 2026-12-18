// base.js: Starlight Lanes on top of shared/core.js: storage, settings, key map, input and the game's sounds

const ST = store('starlight.');
const { load, save } = ST;

const SETTINGS = ST.settings({ sound: 1, guide: 1 });
const saveSettings = () => save('settings', SETTINGS);

// Bowling is turn based, so every device drives the same set of actions
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'act', Enter: 'act', NumpadEnter: 'act', KeyJ: 'act', Backspace: 'back', KeyX: 'back', KeyK: 'back', Escape: 'pause', KeyP: 'pause',
};
const Input = createInput(KEYS, ST);

const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let roll = null, lastPin = 0;
  return {
    unlock: syn.unlock, setOn: syn.setOn, hold: syn.hold,
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // the rolling rumble follows the ball's speed. level 0 stops it
    roll(level, gutter) {
      if (!live()) { if (roll) { roll.g.gain.value = 0; } return; }
      if (!roll) roll = syn.loopNoise(160);
      const t = now();
      roll.g.gain.setTargetAtTime(level * 0.55, t, 0.05);
      roll.f.frequency.setTargetAtTime(gutter ? 420 : 110 + level * 90, t, 0.05);
    },
    release() { if (!live()) return; noise(now(), 0.12, 180, 0.8, 0.35, 'lowpass'); },
    pin(v) {
      if (!live()) return; const t = now(); if (t - lastPin < 0.012) return; lastPin = t;
      const k = clamp(v / 4, 0.1, 1);
      noise(t, 0.05 + k * 0.08, 2200 + Math.random() * 1600, 1.6, 0.25 * k);
      tone(t, 900 + Math.random() * 500, 0.05, 0.05 * k, 'square', 0.6);
    },
    thud() { if (!live()) return; noise(now(), 0.18, 120, 1, 0.3, 'lowpass'); },
    strike() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0.22, 0.12, 'triangle')); noise(t + 0.1, 1.1, 1400, 0.4, 0.12); },
    spare() { if (!live()) return; const t = now(); [587, 880].forEach((f, i) => tone(t + i * 0.1, f, 0.2, 0.1, 'triangle')); },
    gutter() { if (!live()) return; tone(now(), 220, 0.35, 0.09, 'sawtooth', 0.5); },
    reset() { if (!live()) return; noise(now(), 0.25, 700, 0.7, 0.08); },
    silence() { if (roll) roll.g.gain.value = 0; },
  };
})();
