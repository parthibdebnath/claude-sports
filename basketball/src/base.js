// base.js: Basketball's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('basketball.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, assist: 1, shake: 1 });
const TEAMS = [{ name: 'Sunsets', col: '#ff6a3d', dark: '#8a2432', trim: '#ffe27a' }, { name: 'Tides', col: '#2f7fe0', dark: '#1d2f7a', trim: '#f4f1ff' }];
const TIMES = [120, 180, 240];
const GAME = {
  name: 'Basketball', hook: '__hoop', act: 'Shoot', alt: 'Pass',
  tag: 'Three on three by the sea. Get open, let go at the top.',
  // act (a): shoot, dunk, jump, switch player. alt (b): pass, steal
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [
    { name: '1 player', sub: 'You drive whoever has the ball', humans: [0], names: ['You', 'CPU'] },
    { name: '2 players, one team', sub: 'Two people against the CPU', humans: [0, 0], names: ['P1 & P2', 'CPU'] },
    { name: '2 players, head to head', sub: 'Two people against each other', humans: [0, 1], names: ['P1', 'P2'] },
  ],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['2 minutes', '3 minutes', '4 minutes'], def: 0 }],
  board: { bg: '#1d1420', ink: '#fff2dc', num: '#2c1c30', num2: '#2c1c30', numInk: '#ffb347', mid: '#120b16', midInk: '#ff7a4a', low: '#d8b8a0', line: '#ff8a5a', r: 14 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'assist', name: 'Shot help' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    '<b>The aim.</b> Score more than the other side before the clock runs out. A basket is 2 points, or 3 from outside the arc. Level at the horn means a minute of overtime.',
    `<b>Shooting.</b> Hold ${lab('act')} to rise and let go when the bar is in the green. A defender in your face makes it much harder, so shoot when you are free.`,
    `<b>Dunking.</b> Press ${lab('act')} while running at the hoop from close by.`,
    `<b>Passing.</b> Point at a team-mate and press ${soloLab('alt', 'KeyK')}. The dotted ring shows who gets it. Without the ball, either button calls for it.`,
    `<b>Defence.</b> Stay between your player and the hoop. ${lab('act')} jumps to block a shot or take a rebound, or switches to the player nearest the ball when you are far away. ${soloLab('alt', 'KeyK')} reaches for the ball: a miss leaves you flat-footed for a moment.`,
    '<b>The shot clock.</b> You have 15 seconds to shoot before the ball goes over. There are no fouls.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    bounce(v) { if (!live()) return; const t = now(); tone(t, 128, 0.09, 0.2 * v, 'sine', 0.55); noise(t, 0.03, 700, 0.8, 0.12 * v); },
    pass() { if (live()) noise(now(), 0.1, 1300, 0.8, 0.14); },
    catch() { if (!live()) return; const t = now(); noise(t, 0.04, 900, 1, 0.24); },
    squeak() { if (live()) tone(now(), 1500 + Math.random() * 500, 0.06, 0.02, 'triangle', 1.25); },
    shot() { if (live()) noise(now(), 0.12, 2100, 0.7, 0.09); },
    net() { if (!live()) return; const t = now(); noise(t, 0.24, 3600, 0.7, 0.3); noise(t + 0.05, 0.2, 2400, 0.8, 0.18); },
    slam() { if (!live()) return; const t = now(); tone(t, 90, 0.25, 0.4, 'triangle', 0.5); noise(t, 0.2, 500, 0.6, 0.4); tone(t, 620, 0.3, 0.06, 'square', 0.97); },
    rim() { if (!live()) return; const t = now(); tone(t, 430, 0.22, 0.14, 'triangle', 0.96); tone(t, 655, 0.16, 0.07, 'square', 0.97); },
    block() { if (!live()) return; const t = now(); noise(t, 0.07, 600, 0.9, 0.5); tone(t, 150, 0.1, 0.25, 'triangle', 0.5); },
    tick() { if (live()) tone(now(), 880, 0.05, 0.07, 'square'); },
    horn() { if (!live()) return; const t = now(); for (const f of [220, 277, 330]) tone(t, f, 0.9, 0.09, 'sawtooth'); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.4 * k, 1300, 0.4, 0.13 * k); noise(t + 0.08, 1 * k, 2800, 0.5, 0.05 * k); },
    groan() { if (live()) noise(now(), 0.5, 460, 0.5, 0.09); },
    fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.1, f, 0.28, 0.12, 'triangle')); },
  };
})();
