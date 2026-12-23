// base.js: Word Bomb's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('wordbomb.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, shake: 1 });
const PLAY = [{ name: 'Ember', col: '#ff6a3d' }, { name: 'Tidal', col: '#2f9fe0' }, { name: 'Sunny', col: '#ffc52e' }, { name: 'Fern', col: '#4fbf6a' }];
const mode = n => ({ name: n === 1 ? '1 player' : n + ' players', sub: n === 1 ? 'You against CPU players' : 'Pass the keyboard or the phone round', humans: [0], people: n });
const GAME = {
  name: 'Word Bomb', hook: '__bomb', act: 'choose', alt: 'go back', turns: true, move: 'move about the menus', touch: 'the keyboard on the screen',
  tag: 'Find a word before the fuse runs out.', playSub: 'Against the CPU, or up to four players', watchSub: 'Four CPU players',
  // these keys work the menus. While a bomb is lit the letter keys type, Enter sends and Esc pauses (Typing in ui.js)
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [1, 2, 3, 4].map(mode),
  rows: [{ k: 'rivals', name: 'CPU players', opts: ['1', '2', '3'], def: 1 }, { k: 'level', name: 'Level', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'lives', name: 'Lives', opts: ['1 life', '2 lives', '3 lives'], def: 1 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    '<b>The bomb.</b> It shows two or three letters. Type any word that has them side by side, in that order: for ING, “string” or “finger”.',
    '<b>Send it.</b> Press Enter and the bomb goes to the next player with new letters. A wrong word costs only time, so try again.',
    '<b>The fuse.</b> Every word makes the next fuse a little shorter. When it runs out the bomb goes off and you lose a life. The last player left wins.',
    `<b>Hot words.</b> A word of ${LONG} letters or more heats the bomb: the next player’s fuse is a fifth shorter.`,
    `<b>Words.</b> From 3 to ${MAXW} letters, each only once in a match. British and American spellings both count. Names and places do not. In a match for two or more, the level sets only the fuse and the letters.`,
    '<b>Typing.</b> Letter keys type, Backspace deletes, Enter sends. With a gamepad, move over the keyboard on the screen, A types, B deletes and X sends.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  const run = (f, d, g, w = 'triangle') => { if (!live()) return; const t = now(); f.forEach((h, i) => tone(t + i * d, h, d * 1.8, g, w)); };
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    key(n) { if (!live()) return; const t = now(); noise(t, 0.02, 2600, 1, 0.16); tone(t, 420 + n * 34, 0.05, 0.1, 'triangle'); }, back() { if (live()) tone(now(), 300, 0.05, 0.1, 'triangle', 0.8); },
    tick(q) { if (!live()) return; const t = now(); noise(t, 0.018, q < 0.2 ? 3600 : 2400, 2, 0.2); tone(t, q < 0.2 ? 1250 : 900, 0.03, q < 0.2 ? 0.14 : 0.07, 'square'); },
    bad() { run([196, 156], 0.09, 0.12, 'square'); }, word(n) { run([523, 659, 784, 1047, 1319].slice(0, clamp(n - 1, 3, 5)), 0.06, 0.14); if (live()) noise(now(), 0.25, 900, 0.7, 0.18); },
    hot() { run([784, 988, 1175, 1568], 0.05, 0.12, 'sawtooth'); }, light() { if (live()) noise(now(), 0.35, 5200, 0.8, 0.2); },
    boom() { if (!live()) return; const t = now(); noise(t, 0.9, 140, 0.6, 0.95, 'lowpass'); noise(t, 0.25, 900, 0.6, 0.6); tone(t, 90, 0.7, 0.5, 'sine', 0.3); for (let i = 0; i < 7; i++) noise(t + 0.25 + i * 0.09 + Math.random() * 0.05, 0.04, 3000 + Math.random() * 2500, 2, 0.16); },
    pop() { if (!live()) return; const t = now(); noise(t, 0.2, 700, 0.6, 0.14, 'lowpass'); noise(t + 0.08, 0.3, 4600, 0.8, 0.05); }, win() { run([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 0.16); },
  };
})();
