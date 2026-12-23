// base.js: Car Football's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('carfootball.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, shake: 1, chase: 0 });
const TEAMS = [{ name: 'Rust', col: '#f2622e', dark: '#9c2f24', second: '#ffe3b0', seat: '#5a2430' }, { name: 'Tide', col: '#2f9fd8', dark: '#1d4f96', second: '#f4fbff', seat: '#1d2c5c' }];
const LENGTHS = [60, 120, 180], SIZES = [2, 1, 3];
const GAME = {
  name: 'Car Football', hook: '__carfoot', act: 'Boost', alt: 'Jump', light: true,
  tag: 'Buggies, a giant ball and two goals made of containers.',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You and a CPU team-mate against the CPU', humans: [0], names: ['You', 'CPU'] }, { name: '2 players, one team', sub: 'Two people against the CPU', humans: [0, 0], names: ['P1 & P2', 'CPU'] }, { name: '2 players, head to head', sub: 'Two people against each other', humans: [0, 1], names: ['P1', 'P2'] }],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'size', name: 'Cars', opts: ['2 against 2', '1 against 1', '3 against 3'], def: 0 }, { k: 'len', name: 'Length', opts: ['1 minute', '2 minutes', '3 minutes'], def: 1 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'shake', name: 'Screen shake' }, { k: 'chase', name: 'Camera behind the car' }],
  board: { bg: '#f2b829', ink: '#1f2430', num: 'team', numInk: '#fff', mid: '#1f2430', midInk: '#ffd23f', low: '#e8dcc0', line: '#1f2430', r: 4 },
  tips: () => [
    '<b>Drive.</b> Point where you want to go and the buggy turns that way. At speed it slides, so turn early.',
    '<b>Hit the ball.</b> It goes the way you are driving, and faster the faster you are. Get behind it, line up the goal, then hit it.',
    `<b>Boost.</b> Hold ${lab('act')}. The four big cells in the corners fill the tank, the small ones a third of it. A boosted hit from the side spins a rival round.`,
    `<b>Jump.</b> ${soloLab('alt', 'KeyK')} hops the way you point. Jump into the ball to lift it over a defender, or to reach one in the air. The ring on the turf shows where it is.`,
    '<b>The match.</b> The walls keep the ball in play. When the clock runs out, play goes on until the ball touches the turf. A draw goes to the next goal.',
    '<b>The camera.</b> In Settings it can follow behind your car with an eye on the ball. Up on the stick is then the way you look.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let next = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    motor(v, on) { if (!live() || now() < next) return; const t = now(), f = 42 + Math.abs(v) * 4.6; next = t + 0.09; tone(t, f, 0.13, 0.05, 'sawtooth', 1.03); tone(t, f * 1.5, 0.13, 0.025, 'square', 1.03); if (on) noise(t, 0.14, 900, 0.5, 0.1); },
    hit(v) { if (!live()) return; const t = now(), k = clamp(v / 24, 0.2, 1); tone(t, 150 + 60 * k, 0.22, 0.4 * k, 'sine', 0.45); noise(t, 0.09, 900, 0.8, 0.35 * k); }, bounce(v) { if (live()) tone(now(), 120, 0.16, clamp(v / 22, 0.05, 0.3), 'sine', 0.6); }, wall(v) { if (live()) { noise(now(), 0.12, 380, 0.9, clamp(v / 50, 0.06, 0.3), 'lowpass'); } },
    post() { if (live()) { tone(now(), 740, 0.7, 0.16, 'sine'); tone(now(), 1180, 0.5, 0.08, 'sine'); } }, ram() { if (live()) { noise(now(), 0.3, 500, 0.6, 0.5); tone(now(), 90, 0.25, 0.3, 'square', 0.5); } }, jump() { if (live()) { tone(now(), 220, 0.16, 0.12, 'triangle', 1.9); noise(now(), 0.08, 1400, 0.8, 0.1); } }, boost() { if (live()) noise(now(), 0.35, 700, 0.5, 0.22); },
    pad(big) { if (!live()) return; const t = now(); [660, 880, 1320].slice(0, big ? 3 : 2).forEach((f, i) => tone(t + i * 0.05, f, 0.12, 0.08, 'triangle')); }, count(go) { if (live()) tone(now(), go ? 1040 : 520, go ? 0.4 : 0.13, 0.12, 'square'); }, tick() { if (live()) tone(now(), 880, 0.05, 0.1, 'square'); },
    crowd(p) { if (!live()) return; const t = now(); for (let i = 0; i < 5; i++) noise(t + i * 0.12, 0.9 * p, 700 + i * 150, 0.5, 0.08 * p); }, goal() { if (!live()) return; const t = now(); noise(t, 0.7, 180, 0.6, 0.6, 'lowpass'); for (const f of [220, 277, 330]) tone(t + 0.05, f, 1.1, 0.1, 'sawtooth'); }, horn() { if (live()) for (const f of [196, 247]) tone(now(), f, 0.9, 0.12, 'sawtooth'); }, fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.11, f, i > 4 ? 0.6 : 0.2, 0.12, 'triangle')); },
  };
})();
