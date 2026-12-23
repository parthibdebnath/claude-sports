// base.js: Pinball's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('pinball.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, shake: 1 });
const PCOLS = ['#ff6a3d', '#2f9fe0'], BALLS = [3, 5], fmt = n => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const best = t => load('best', [0, 0])[t] || 0;
const GAME = {
  moving(M, f) { M.balls.forEach(f); },   // see drawNow() in shared/sport.js
  name: 'Pinball', hook: '__pinball', act: 'Launch', alt: 'Nudge', turns: true, light: true, move: '(left and right) work the flippers', touch: 'tap the left or right half of the screen for that flipper, hold Launch for the plunger',
  medals: ['beat the Easy house score', 'beat the Medium house score', 'beat the Hard house score'],
  board: { bg: '#241038', ink: '#ffeccc', num: 'team', numInk: '#fff', mid: '#2f8f94', midInk: '#fff', low: '#ff9ab0', mark: '#ffd86a', line: '#ff5aa0', r: 14 },
  tag: 'Two tables in the all-night diner.', playSub: 'Beat the house score, or two players', watchSub: 'The CPU plays a table',
  // act (a): the plunger, and both flippers in play. alt (b): a nudge
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the house score', humans: [0], people: 1, names: ['You', 'House'] }, { name: '2 players', sub: 'Take turns, ball by ball', humans: [0], people: 2, names: ['P1', 'P2'] }],
  rows: [{ k: 'table', name: 'Table', opts: ['Lagoon', 'Night Flight'], def: 0 }, { k: 'level', name: 'House score', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'balls', name: 'Balls', opts: ['3 balls', '5 balls'], def: 0 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'shake', name: 'Screen shake' }],
  best: () => { const st = load('stats', { played: 0, won: 0 }); return best(0) || best(1) ? `Best scores: Lagoon ${fmt(best(0))}, Night Flight ${fmt(best(1))}. House beaten: ${st.won} of ${st.played}` : 'No scores yet on this device'; },
  tips: () => [
    `<b>Launch.</b> Hold ${lab('act')} to pull the plunger and let go. Send the first ball through the flashing lane at the top for a skill shot.`,
    '<b>Flip.</b> The closer to the tip the ball is, the further across the table it goes. Hold a flipper up to catch a ball, let it roll, then aim.',
    '<b>Ramps.</b> Shoot them from the opposite flipper. Each one soon after the last is worth more, and the rail brings the ball back to a flipper.',
    '<b>Multiball.</b> Knock down all the targets to light the hole, then shoot the hole. With three balls in play every ramp is a jackpot.',
    '<b>Bonus.</b> Light all the lanes at the top to raise the multiplier, up to six times. The flippers move the lit lanes along.',
    `<b>Nudge.</b> ${soloLab('alt', 'KeyK')} shoves the table, towards the side whose flipper you hold. Too many in a row and it tilts: the flippers die and the bonus is lost.`,
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let last = 0;
  const run = (f, d, g, w = 'square') => { if (!live()) return; const t = now(); f.forEach((h, i) => tone(t + i * d, h, d * 1.7, g, w)); };
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    flip() { if (!live()) return; const t = now(); noise(t, 0.035, 900, 1, 0.34); tone(t, 130, 0.05, 0.2, 'square', 0.6); },
    bat() { if (live()) tone(now(), 240, 0.05, 0.12, 'triangle', 0.7); },
    wall(v) { if (!live()) return; const t = now(); if (t - last < 0.05) return; last = t; tone(t, 1500, 0.03, clamp(v / 90, 0.02, 0.12), 'triangle', 0.8); },
    knock() { if (live()) tone(now(), 2300, 0.05, 0.14, 'triangle', 0.9); },
    bumper(i) { if (!live()) return; const t = now(); noise(t, 0.05, 420, 1, 0.4); tone(t, [392, 494, 587, 659][i], 0.13, 0.13, 'square', 1.01); },
    sling() { if (!live()) return; const t = now(); noise(t, 0.05, 1300, 1, 0.3); tone(t, 330, 0.06, 0.12, 'square', 0.7); },
    target() { if (!live()) return; const t = now(); noise(t, 0.05, 700, 1, 0.3); tone(t, 880, 0.1, 0.1, 'square', 1.2); },
    spin() { if (live()) tone(now(), 1100, 0.03, 0.07, 'square'); },
    lane() { run([784, 1047], 0.06, 0.08); }, ramp(n) { run([523, 659, 784, 1047, 1319].slice(0, 2 + Math.min(3, n)), 0.07, 0.09); }, hole() { run([330, 262, 196], 0.09, 0.1); }, eject() { this.sling(); }, drop() { if (live()) noise(now(), 0.06, 500, 1, 0.2, 'lowpass'); },
    launch(p) { if (!live()) return; const t = now(); noise(t, 0.2, 700, 0.8, 0.2 + p * 0.3); tone(t, 180, 0.22, 0.14, 'sawtooth', 2); },
    big() { run([523, 523, 784, 659, 784, 1047, 1319], 0.085, 0.11); }, jack() { run([1047, 1319, 1568, 2093, 1568, 2093], 0.06, 0.11); },
    drain() { run([392, 330, 262, 196], 0.13, 0.09, 'triangle'); }, tilt() { run([140, 110, 90], 0.16, 0.2, 'sawtooth'); }, nudge() { if (live()) noise(now(), 0.12, 160, 0.8, 0.5, 'lowpass'); }, saved() { run([659, 880], 0.09, 0.09); },
    fanfare() { run([523, 659, 784, 1047, 784, 1047], 0.12, 0.12); },
  };
})();
