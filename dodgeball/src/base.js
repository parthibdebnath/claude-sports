// base.js: Dodgeball's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('dodgeball.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, ring: 1, shake: 1 });
const TEAMS = [{ name: 'Foxes', col: '#ff7a2a', dark: '#a83c1c', second: '#fff4e0' }, { name: 'Night Owls', col: '#6a4be0', dark: '#35248c', second: '#ffe08a' }];
const NEED = [1, 2, 3];
const GAME = {
  moving(M, f) { M.pl.forEach(f); M.balls.forEach(f); },   // see drawNow() in shared/sport.js
  name: 'Dodgeball', hook: '__dodge', act: 'Throw or catch', alt: 'Dodge',
  tag: 'Four red balls on a rooftop. Throw, dodge, catch.',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You and three team-mates against the CPU', humans: [[0, 1]], names: ['You', 'CPU'] }, { name: '2 together', sub: 'Two people on one side against the CPU', humans: [[0, 1], [0, 2]], names: ['You', 'CPU'] }, { name: '2 against each other', sub: 'One person on each side', humans: [[0, 1], [1, 1]], names: ['P1', 'P2'] }],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['1 round', 'First to 2', 'First to 3'], def: 1 }],
  board: { bg: '#160d2c', ink: '#f4e8ff', num: '#2a1650', num2: '#2a1650', numInk: '#fff', mid: '#0e0820', midInk: '#5af0e0', low: '#c8a0ff', line: '#ff4fb0', skew: 0.24 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'ring', name: 'Timing ring' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    '<b>Win a round</b> by getting all four rivals out. After a minute the side with more players left takes it.',
    `<b>Throw.</b> Run over a ball to pick it up. Hold ${lab('act')} to wind up, point at the rival you want, and let go. The longer you hold, the faster it flies.`,
    `<b>Dodge.</b> ${soloLab('alt', 'KeyK')} dives where you point, and low enough for a ball to pass over you. It also calls off a throw.`,
    `<b>Catch.</b> With empty hands, press ${lab('act')} just before the ball arrives. The ring closing round you turns green when it is time. The thrower is out and one of your side comes back.`,
    '<b>Outs.</b> A ball that has touched the floor or the fence is harmless. When you are hit you carry on as a team-mate.',
    'Nobody may cross the middle line, and nobody may hold a ball for longer than eight seconds.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    whistle(n = 1) { if (!live()) return; const t = now(); for (let i = 0; i < n; i++) { tone(t + i * 0.2, 2350, 0.15, 0.1, 'square', 1.02); noise(t + i * 0.2, 0.15, 2600, 6, 0.12); } },
    throw(p) { if (!live()) return; const t = now(); noise(t, 0.16 + p * 0.1, 700 + p * 700, 0.8, 0.2 + p * 0.15); },
    // rubber on somebody: a dull thump with a twang
    hit(p) { if (!live()) return; const t = now(); tone(t, 210 + p * 60, 0.22, 0.45, 'sine', 0.45); tone(t, 640, 0.1, 0.16, 'triangle', 0.5); noise(t, 0.06, 1100, 0.8, 0.4); },
    bounce(v) { if (live()) tone(now(), 190, 0.1, Math.min(0.25, v * 0.05), 'sine', 0.6); },
    fence(v) { if (!live()) return; const t = now(); for (let i = 0; i < 5; i++) noise(t + i * 0.025, 0.05, 3200 + i * 350, 3, Math.min(0.16, v * 0.012)); },
    catch() { if (!live()) return; const t = now(); noise(t, 0.05, 900, 0.8, 0.4); tone(t, 520, 0.1, 0.14, 'triangle'); tone(t + 0.08, 780, 0.16, 0.14, 'triangle'); },
    take() { if (live()) tone(now(), 330, 0.07, 0.12, 'triangle', 1.3); }, dive() { if (live()) noise(now(), 0.2, 480, 0.6, 0.22); }, near() { if (live()) noise(now(), 0.12, 1900, 1.4, 0.16); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.1 * k, 850, 0.4, 0.15 * Math.min(1, k)); for (let i = 0; i < 16 * k; i++) noise(t + Math.random() * 1.1 * k, 0.03, 1500 + Math.random() * 900, 0.8, 0.07); },
    bad() { if (live()) tone(now(), 240, 0.25, 0.1, 'sawtooth', 0.65); }, up() { if (!live()) return; const t = now(); [440, 554, 659].forEach((f, i) => tone(t + i * 0.07, f, 0.12, 0.1, 'triangle')); },
    fanfare() { if (!live()) return; const t = now(); [392, 494, 587, 784, 988].forEach((f, i) => tone(t + 0.05 + i * 0.1, f, 0.3, 0.12, 'triangle')); },
  };
})();
