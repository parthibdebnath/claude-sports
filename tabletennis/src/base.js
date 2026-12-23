// base.js: Table Tennis's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('tabletennis.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, ring: 1, shake: 1 });
const TEAMS = [{ name: 'Rhea', col: '#ff6a3d', dark: '#a8351f' }, { name: 'Tomas', col: '#2f9fe0', dark: '#1c4fa0' }];
const GAME = {
  moving(M, f) { M.pl.forEach(f); f(M.ball); f(M); },   // see drawNow() in shared/sport.js
  name: 'Table Tennis', hook: '__table', act: 'Swing', alt: 'Chop', tag: 'Quick hands and heavy spin on a Saturday morning at the loft.', watchSub: 'Two CPU players',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the CPU', humans: [0], names: ['You', 'CPU'] }, { name: '2 players', sub: 'Against each other', humans: [0, 1], names: ['P1', 'P2'] }],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['One game to 11', 'Best of 3', 'Best of 5'], def: 0 }],
  board: { bg: '#fff3dc', ink: '#4a2418', num: 'team', numInk: '#fff', mid: '#1d5a5c', midInk: '#ffe9c8', low: '#ffd08a', mark: '#e8a23a', line: '#1d5a5c', r: 8 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'ring', name: 'Timing ring' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    `<b>Timing.</b> Move behind the ball and press ${lab('act')} just before it reaches you: when the ring closes on the ball. A clean hit is low and fast. An early or late one floats up, sprays wide or finds the net.`,
    'As soon as you press, your feet go to the ball by themselves and the stick aims: left, right, up for deep.',
    `<b>Spin.</b> ${lab('act')} hits with topspin, which kicks on. ${soloLab('alt', 'KeyK')} chops: slow, safe and with backspin, which is harder to drive. Chop with the stick pulled back for a short drop.`,
    '<b>Smash.</b> A ball that bounces high can be smashed. Swing as usual. The longer a rally lasts, the faster it gets.',
    `<b>Serve.</b> ${lab('act')} tosses the ball, and again as it comes down hits it. Use ${soloLab('alt', 'KeyK')} for a backspin serve. Two serves each, games to 11, two points clear.`,
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    hit(v, kind) { if (!live()) return; const t = now(), k = clamp(v / 9, 0.25, 1); if (kind === 'chop') { noise(t, 0.07, 2600, 1.2, 0.12); tone(t, 620, 0.05, 0.14, 'triangle', 0.7); } else { tone(t, 880 + v * 25, 0.05, 0.3 * k, 'triangle', 0.6); noise(t, 0.03, 1700, 1, 0.35 * k); if (kind === 'smash') { tone(t, 190, 0.14, 0.35, 'sine', 0.5); noise(t, 0.12, 900, 0.7, 0.3); } } },
    bounce(v) { if (!live()) return; const t = now(); tone(t, 1250, 0.045, clamp(v / 9, 0.08, 0.3), 'triangle', 0.75); noise(t, 0.015, 3200, 1, 0.12); },
    floor() { if (live()) tone(now(), 700, 0.05, 0.09, 'triangle', 0.8); },
    net() { if (live()) noise(now(), 0.12, 600, 0.8, 0.22); },
    toss() { if (live()) tone(now(), 420, 0.08, 0.05, 'sine', 1.4); },
    air() { if (live()) noise(now(), 0.12, 1300, 0.6, 0.08); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 0.9 * k, 900, 0.4, 0.13); for (let i = 0; i < 16 * k; i++) noise(t + Math.random() * k, 0.03, 1500 + Math.random() * 900, 0.8, 0.07); },
    fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.1, f, 0.28, 0.12, 'triangle')); },
  };
})();
