// base.js: Ice Hockey's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('icehockey.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, assist: 1, shake: 1 });
const TEAMS = [{ name: 'Embers', col: '#e23a48', dark: '#7a1730', trim: '#ffd23f' }, { name: 'Glaciers', col: '#2f8fe8', dark: '#1c2f7a', trim: '#f4f1ff' }];
const LENGTHS = [[3, 60], [3, 120], [3, 180]];
const GAME = {
  name: 'Ice Hockey', hook: '__ice', act: 'Pass', alt: 'Shoot',
  tag: 'Three skaters and a keeper a side. Pass, wind up a slap shot, and check them off the puck.',
  // act (a): pass, or switch player without the puck. alt (b): hold to wind up a shot, or check without the puck
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [
    { name: '1 player', sub: 'You drive the skater nearest the play', humans: [0], names: ['You', 'CPU'] },
    { name: '2 players, one team', sub: 'Two people against the CPU', humans: [0, 0], names: ['P1 & P2', 'CPU'] },
    { name: '2 players, head to head', sub: 'Two people against each other', humans: [0, 1], names: ['P1', 'P2'] },
  ],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['3 × 1 minute', '3 × 2 minutes', '3 × 3 minutes'], def: 0 }],
  board: { bg: '#0a1230', ink: '#dff0ff', num: 'team', mid: '#050a1c', midInk: '#ff4a5a', low: '#8fb8e8', mark: '#7ad8ff', skew: -0.28 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'assist', name: 'Aim help' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    `<b>With the puck.</b> ${lab('act')} passes to the team-mate you point at. Hold ${soloLab('alt', 'KeyK')} to wind up a shot and let go. Point up or down as you let go to pick a corner. A longer wind-up is harder and higher, and gives defenders more time.`,
    `<b>One-timer.</b> Hold ${soloLab('alt', 'KeyK')} while a pass is on its way to you and you hit it first time, before the keeper has moved across. It is the best way to score.`,
    `<b>Without the puck.</b> ${lab('act')} switches to the skater nearest the puck. ${soloLab('alt', 'KeyK')} lunges into a check: catch the carrier and they go down and lose the puck. Miss and you are out of the play for a moment. Skating close also pokes the puck away sooner or later.`,
    '<b>Skating.</b> You glide. Turn early, and let go of the stick to coast. The puck slows you a little.',
    `<b>Face-offs.</b> The puck drops at the centre dot after each goal and at each period. Press ${lab('act')} as soon as it lands. Too early and your stick is tied up.`,
    '<b>The game.</b> Three periods, no offside and no icing. The puck stays in play off the boards and behind the nets. A tie goes to sudden death.',
    '<b>Aim help</b> (Settings) steers shots inside the posts. Without it you can miss the net.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let last = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    stick(k = 0.6) { if (!live()) return; const t = now(); noise(t, 0.05, 2200, 1.4, 0.3 * k); tone(t, 420, 0.05, 0.1 * k, 'triangle', 0.6); },
    slap(k = 1) { if (!live()) return; const t = now(); noise(t, 0.09, 1700, 0.9, 0.5 * k); tone(t, 230, 0.1, 0.24 * k, 'square', 0.45); },
    board(k) { if (!live()) return; const t = now(); if (t - last < 0.05) return; last = t; noise(t, 0.16, 260, 0.9, 0.34 * k, 'lowpass'); tone(t, 92, 0.14, 0.2 * k, 'triangle', 0.6); },
    post() { if (!live()) return; const t = now(); tone(t, 1480, 0.7, 0.16, 'sine'); tone(t, 2230, 0.5, 0.08, 'sine'); },
    save() { if (!live()) return; const t = now(); noise(t, 0.14, 500, 0.8, 0.42, 'lowpass'); },
    check(k = 1) { if (!live()) return; const t = now(); noise(t, 0.2, 320, 0.7, 0.55 * k, 'lowpass'); tone(t, 80, 0.18, 0.3 * k, 'triangle', 0.5); },
    spray() { if (live()) noise(now(), 0.18, 5200, 0.6, 0.06); },
    horn() { if (!live()) return; const t = now(); for (const f of [233, 294, 349]) tone(t, f, 1.3, 0.12, 'sawtooth'); },
    whistle() { if (!live()) return; const t = now(); tone(t, 2900, 0.22, 0.07); tone(t, 3150, 0.22, 0.05); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.5 * k, 1300, 0.35, 0.13 * k); noise(t + 0.1, 1.1 * k, 2900, 0.5, 0.06 * k); },
    fanfare() { if (!live()) return; const t = now(); [392, 523, 659, 784].forEach((f, i) => tone(t + 0.4 + i * 0.12, f, 0.32, 0.11, 'triangle')); },
  };
})();
