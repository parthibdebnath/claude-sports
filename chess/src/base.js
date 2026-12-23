// base.js: Chess on top of shared/core.js: storage, settings, key map, input and the game's sounds

const ST = store('chess.');
const { load, save } = ST;

// dots: show where the picked piece can go. coords: file and rank letters on the board. theme: board colours (THEMES in render.js)
// view: 0 at the table, 1 from above with flat pieces. turn: in a two-player game, turn the board to face whoever is to move
const SETTINGS = ST.settings({ sound: 1, dots: 1, coords: 1, theme: 0, turn: 0, view: 0 });
const saveSettings = () => save('settings', SETTINGS);

// Chess is turn based, so one set of keys serves both players. The cursor moves with the arrows or W A S D,
// the main action picks up and puts down, the second action lets go of the picked piece, x takes a move back and y asks for a hint
// keys follow the resort's control standard (CONTROLS.md, KEYSET in shared/core.js)
const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', back: 'b', undo: 'x', hint: 'y' });
const Input = createInput(KEYS, ST);
const pollCore = Input.poll;
// on top of the core's poll: gamepad X takes back and Y asks for a hint. Setting s after the core's poll keeps pr() working,
// because the next poll copies s into p before it reads the keys again
Input.poll = dt => {
  pollCore.call(Input, dt);
  if (!Input.gp) return;
  for (const g of Input.gp) {
    if (!g || !g.connected) continue;
    if (g.buttons[2] && g.buttons[2].pressed) { Input.s.undo = true; Input.active = true; }
    if (g.buttons[3] && g.buttons[3].pressed) { Input.s.hint = true; Input.active = true; }
  }
};

const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, setOn: syn.setOn, hold: syn.hold,
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.07, 'triangle'); },
    // a wooden piece set down on the board
    place() { if (!live()) return; const t = now(); noise(t, 0.05, 1900, 3, 0.22); tone(t, 260, 0.06, 0.08, 'triangle', 0.7); },
    // a capture: the knock of two pieces and the board
    take() { if (!live()) return; const t = now(); noise(t, 0.07, 1300, 2.5, 0.3); tone(t, 180, 0.1, 0.12, 'triangle', 0.6); noise(t + 0.06, 0.05, 2200, 3, 0.15); },
    castle() { if (!live()) return; const t = now(); noise(t, 0.05, 1900, 3, 0.2); noise(t + 0.11, 0.05, 1700, 3, 0.2); },
    check() { if (!live()) return; const t = now(); tone(t, 880, 0.35, 0.07, 'sine'); tone(t + 0.08, 1320, 0.35, 0.05, 'sine'); },
    nope() { if (!live()) return; tone(now(), 170, 0.12, 0.08, 'square', 0.8); },
    win() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.12, f, 0.4, 0.1, 'triangle')); },
    lose() { if (!live()) return; const t = now(); [392, 330, 262].forEach((f, i) => tone(t + i * 0.16, f, 0.4, 0.09, 'triangle')); },
    draw() { if (!live()) return; const t = now(); [440, 440 * 1.25].forEach((f, i) => tone(t + i * 0.16, f, 0.5, 0.08, 'sine')); },
  };
})();
