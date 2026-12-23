// base.js: American Football's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('football.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, assist: 1, shake: 1 });
const TEAMS = [{ name: 'Comets', col: '#d8404e', dark: '#7a1730', trim: '#ffd23f', pants: '#f1e6d0' }, { name: 'Storm', col: '#2f6fd0', dark: '#1c2f7a', trim: '#f4f1ff', pants: '#c9d2ea' }];
const LENGTHS = [3, 4, 6];
const GAME = {
  name: 'American Football', hook: '__foot', act: 'Throw', alt: 'Next',
  tag: 'Call a play, find the open receiver, and run it in. Six a side on a fifty-yard field.',
  // act (a): choose, snap, throw, burst, switch player. alt (b): next receiver, juke, dive
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [
    { name: '1 player', sub: 'You drive the passer, then whoever has the ball', humans: [0], names: ['You', 'CPU'] },
    { name: '2 players, one team', sub: 'P1 passes, P2 is a receiver. In defence each has a player', humans: [0, 0], names: ['P1 & P2', 'CPU'] },
    { name: '2 players, head to head', sub: 'Two people against each other', humans: [0, 1], names: ['P1', 'P2'] },
  ],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['3 drives each', '4 drives each', '6 drives each'], def: 0 }],
  board: { bg: '#f6ead2', ink: '#4a2418', num: '#5a2a1c', num2: '#5a2a1c', numInk: '#fff', mid: '#7a3422', midInk: '#ffd98a', low: '#f0d8b8', mark: '#d8602a', line: '#5a2a1c', r: 5 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'assist', name: 'Steady passing' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    `<b>The aim.</b> You have four tries (downs) to gain ten yards, up to the yellow line. Make it and you get four more. Reach the end zone for 7 points, kick a field goal for 3.`,
    `<b>Call a play.</b> Left and right move along the cards, ${lab('act')} picks one, and ${lab('act')} again snaps the ball. The lines on a card are where your receivers will run.`,
    `<b>Passing.</b> Each receiver has a ring: green is open, red is covered. ${soloLab('alt', 'KeyK')} moves to the next receiver and ${lab('act')} throws to the big ring. A tap is a fast, flat pass that a defender in the way can take. Hold it a moment for a lob over their heads. Step away from the rush, or run past the blue line yourself.`,
    `<b>Running.</b> ${soloLab('alt', 'KeyK')} is a sidestep: do it just before a tackle and the defender misses. ${lab('act')} is a burst of speed. Both need a moment to come back.`,
    `<b>Defence.</b> Pick a card: Man for short passes, Zone for long ones, Blitz to rush the passer. ${lab('act')} switches to the player nearest the ball, ${soloLab('alt', 'KeyK')} dives into a tackle, or jumps for a pass in the air.`,
    `<b>Field goal.</b> The card appears when the posts are in range. Press ${lab('act')} when the needle is in the green.`,
    '<b>The game.</b> Both sides get the same number of drives. There are no punts, penalties or fumbles. Being tackled behind your own goal line gives the others 2 points. A tie goes to overtime, a drive each from fifteen yards out.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    snap() { if (!live()) return; const t = now(); tone(t, 190, 0.09, 0.2, 'square', 0.6); noise(t, 0.08, 900, 0.8, 0.25); },
    throw(l) { if (live()) noise(now(), l ? 0.3 : 0.18, l ? 700 : 1200, 0.7, 0.2); },
    catch() { if (!live()) return; const t = now(); noise(t, 0.07, 1500, 1, 0.35); tone(t, 260, 0.08, 0.16, 'triangle', 0.7); },
    hit(k = 1) { if (!live()) return; const t = now(); noise(t, 0.2, 330, 0.7, 0.55 * k, 'lowpass'); tone(t, 78, 0.18, 0.32 * k, 'triangle', 0.5); noise(t, 0.05, 2400, 1, 0.18 * k); },
    juke() { if (live()) noise(now(), 0.12, 2600, 0.8, 0.14); },
    kick() { if (!live()) return; const t = now(); tone(t, 130, 0.14, 0.35, 'triangle', 0.5); noise(t, 0.06, 1000, 0.8, 0.3); },
    whistle(l) { if (!live()) return; const t = now(); tone(t, 2900, l ? 0.5 : 0.18, 0.06); tone(t, 3150, l ? 0.5 : 0.18, 0.045); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.5 * k, 1300, 0.35, 0.13 * k); noise(t + 0.1, 1.1 * k, 2900, 0.5, 0.06 * k); },
    groan() { if (live()) noise(now(), 0.8, 420, 0.5, 0.12); },
    fanfare() { if (!live()) return; const t = now(); [392, 523, 659, 784].forEach((f, i) => tone(t + 0.1 + i * 0.12, f, 0.32, 0.12, 'triangle')); },
  };
})();
