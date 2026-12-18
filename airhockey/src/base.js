// base.js: Glow Puck on top of shared/core.js: storage, settings, key map, input and the game's sounds

const ST = store('airhockey.');
const { load, save } = ST;

// goals: index into GOAL_OPTS (sim.js). fx: puck trail and sparks on or off
const SETTINGS = ST.settings({ sound: 1, goals: 1, fx: 1 });
const saveSettings = () => save('settings', SETTINGS);

// Player 1 has its own key set and the gamepad (the core maps a pad to up, down, left, right, act, back, pause)
// Player 2 has a second key set. Menus accept both sets
const KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'act', KeyF: 'act',
  ArrowUp: 'p2up', ArrowDown: 'p2down', ArrowLeft: 'p2left', ArrowRight: 'p2right', Enter: 'p2act', NumpadEnter: 'p2act', ShiftRight: 'p2act',
  Escape: 'pause', KeyP: 'pause', Backspace: 'back', KeyX: 'back',
};
const Input = createInput(KEYS, ST);

const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let lastHit = 0, lastWall = 0;
  return {
    unlock: syn.unlock, setOn: syn.setOn, hold: syn.hold,
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    beep(f, dur = 0.14) { if (!live()) return; tone(now(), f, dur, 0.12, 'square'); },
    // mallet on puck: a hard plastic clack, louder and brighter with the impact speed in m/s
    clack(v) {
      if (!live()) return; const t = now(); if (t - lastHit < 0.03) return; lastHit = t;
      const k = clamp(v / 7, 0.12, 1);
      noise(t, 0.035, 2600 + 1600 * k, 2, 0.3 * k); tone(t, 700 + 500 * k, 0.05, 0.12 * k, 'triangle', 0.6);
    },
    // puck on a rail: a shorter, duller tick
    tick(v) {
      if (!live()) return; const t = now(); if (t - lastWall < 0.03) return; lastWall = t;
      const k = clamp(v / 7, 0.1, 1); noise(t, 0.03, 1500, 1.5, 0.18 * k); tone(t, 320, 0.04, 0.06 * k, 'square', 0.7);
    },
    horn() { if (!live()) return; const t = now(); tone(t, 220, 0.55, 0.12, 'sawtooth'); tone(t, 277, 0.55, 0.09, 'sawtooth'); tone(t, 330, 0.55, 0.08, 'sawtooth'); noise(t + 0.05, 0.6, 1200, 0.5, 0.08); },
    dash() { if (!live()) return; noise(now(), 0.12, 900, 0.8, 0.07); },
    win() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.1, f, 0.26, 0.11, 'triangle')); noise(t + 0.3, 1, 1400, 0.4, 0.08); },
    lose() { if (!live()) return; const t = now(); [392, 330, 262].forEach((f, i) => tone(t + i * 0.14, f, 0.3, 0.1, 'triangle')); },
  };
})();
