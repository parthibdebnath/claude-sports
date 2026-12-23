// base.js: Pool's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('pool.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, assist: 1, shake: 1 });
const TEAMS = [{ name: 'Marlow', col: '#ff6a3d' }, { name: 'Vee', col: '#2f9fe0' }];
const FRAMES = [1, 2, 3];
const GAME = {
  moving(M, f) { f(M.T.x); f(M.T.y); },   // see drawNow() in shared/sport.js
  name: 'Pool', hook: '__pool', act: 'Shoot', alt: 'Spin', turns: true, move: 'turn the aim (up and down turn it finely)', touch: 'drag on the table to aim, hold Shoot for power',
  tag: 'Eight-ball and nine-ball in the back room of the resort bar.', playSub: 'Against the CPU, or two players', watchSub: 'Two CPU players at the table',
  // act (a): hold for power and let go, put the ball down. alt (b): spin, or call off a shot
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the CPU', humans: [0], people: 1, names: ['You', 'CPU'] }, { name: '2 players', sub: 'Take turns on the same controls', humans: [0], people: 2, names: ['P1', 'P2'] }],
  rows: [{ k: 'nine', name: 'Game', opts: ['8-ball', '9-ball'], def: 0 }, { k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['One frame', 'First to 2', 'First to 3'], def: 0 }],
  board: { bg: '#2a1218', ink: '#ffe8c4', num: 'team', numInk: '#fff', mid: '#174a42', midInk: '#ffe0a0', low: '#d8a878', mark: '#ffc85a', line: '#d8a04a', r: 12 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'assist', name: 'Long aim line' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    `<b>A shot.</b> Aim with the mouse, a finger or the arrow keys. Hold ${lab('act')} (or the mouse button) to build power and let go to shoot. ${soloLab('alt', 'KeyK')} while holding calls it off.`,
    `<b>Spin.</b> ${soloLab('alt', 'KeyK')} changes where the cue hits: centre stops short after a full hit, top follows on, back comes back. Use it to leave the cue ball well placed for your next shot.`,
    '<b>8-ball.</b> The first ball you pot after the break decides your group: solids (1 to 7) or stripes (9 to 15). Pot all of yours, then the eight. Potting the eight too soon loses the frame.',
    '<b>9-ball.</b> Hit the lowest number first every time. Any ball that drops keeps you at the table, and whoever pots the nine wins.',
    '<b>Fouls.</b> Potting the cue ball, hitting nothing, or hitting a wrong ball first gives the other player the cue ball in hand: they may put it anywhere.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let last = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    cue(v) { if (!live()) return; const t = now(); noise(t, 0.04, 1500, 1, 0.2 + v * 0.35); tone(t, 260, 0.06, 0.15 + v * 0.2, 'triangle', 0.6); },
    click(v) { if (!live()) return; const t = now(); if (t - last < 0.012) return; last = t; const g = clamp(v / 3, 0.02, 1); tone(t, 1900 + Math.random() * 300, 0.035, 0.22 * g, 'triangle', 0.8); noise(t, 0.02, 3800, 1.4, 0.3 * g); },
    rail(v) { if (live() && v > 0.15) noise(now(), 0.09, 240, 0.8, clamp(v / 4, 0.03, 0.5), 'lowpass'); },
    pot() { if (!live()) return; const t = now(); tone(t, 150, 0.12, 0.3, 'sine', 0.6); for (let i = 0; i < 3; i++) noise(t + 0.07 + i * 0.07, 0.05, 700 - i * 120, 1, 0.24 - i * 0.05); },
    foul() { if (!live()) return; const t = now(); tone(t, 250, 0.16, 0.1, 'sawtooth', 0.9); tone(t + 0.17, 190, 0.25, 0.1, 'sawtooth', 0.85); },
    clap(k = 1) { if (!live()) return; const t = now(); for (let i = 0; i < 14 * k; i++) noise(t + Math.random() * 0.9 * k, 0.03, 1500 + Math.random() * 900, 0.8, 0.07); },
    fanfare() { if (!live()) return; const t = now(); [392, 494, 587, 784].forEach((f, i) => tone(t + 0.05 + i * 0.11, f, 0.3, 0.12, 'triangle')); },
  };
})();
