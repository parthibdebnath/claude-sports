// base.js: Curling's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('curling.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, path: 1, shake: 1 });
const TEAMS = [{ name: 'Embers', col: '#ff6a3d', dark: '#a8351f' }, { name: 'Glaciers', col: '#2f7fe0', dark: '#1c3f94' }];
const ENDS = [2, 4, 6];
const GAME = {
  moving(M, f) { f(M.S.x); f(M.S.y); },   // see drawNow() in shared/sport.js
  name: 'Curling', hook: '__curl', act: 'Throw', alt: 'Curl', turns: true, move: 'move the broom', touch: 'drag to move the broom, hold Throw for weight, then hold Sweep',
  tag: 'Granite, ice and frantic brooms in a mountain hall.', playSub: 'Against the CPU, or two players', watchSub: 'Two CPU teams play',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the CPU', people: 1, names: ['You', 'CPU'] }, { name: '2 players', sub: 'Take turns on the same controls', people: 2, names: ['P1', 'P2'] }],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['2 ends', '4 ends', '6 ends'], def: 0 }],
  board: { bg: '#4a2a22', ink: '#fff0d8', num: 'team', numInk: '#fff', mid: '#f4e2c0', midInk: '#4a2434', low: '#a0603a', mark: '#ffd23f', line: '#d8a060', r: 7 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'path', name: 'Path preview' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    `<b>Throwing.</b> Left and right move the broom, which is where you aim. ${soloLab('alt', 'KeyK')} chooses which way the stone curls. Hold ${lab('act')} for weight and let go: a little for a guard, more for a draw, a lot for a takeout.`,
    `<b>Sweeping.</b> While your stone slides, hold ${lab('act')} to sweep. It carries further and curls less, but the sweepers tire. The small map shows where the stone will stop if nobody sweeps.`,
    '<b>Scoring.</b> Each side throws four stones an end. Only the side with the stone closest to the middle scores: one point for each of its stones closer than the best one of the other side.',
    '<b>The hammer</b> is the last stone of an end (yellow dot). The side that scores gives it away. An end without points keeps it.',
    '<b>The first four stones</b> of an end may not knock a stone of the other side out of play. If one does, everything is put back. A stone also has to pass the thick red line.',
    `While the CPU’s stone slides, hold ${lab('act')} to hurry it along.`,
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let next = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // the stone rumbling over the pebbles and the brooms, a grain at a time
    glide(v, sweep) { if (!live() || now() < next) return; const t = now(); next = t + (sweep ? 0.085 : 0.13); noise(t, 0.18, 170 + v * 35, 0.7, 0.05 + v * 0.02, 'lowpass'); if (sweep) noise(t, 0.07, 3300, 0.8, 0.13); },
    clack(v) { if (!live()) return; const t = now(), g = clamp(v / 3, 0.12, 1); tone(t, 330, 0.12, 0.4 * g, 'triangle', 0.7); tone(t, 1150, 0.05, 0.25 * g, 'triangle', 0.8); noise(t, 0.04, 1400, 1, 0.35 * g); },
    slide() { if (live()) noise(now(), 0.8, 700, 0.5, 0.08); },
    call() { if (!live()) return; const t = now(); tone(t, 330, 0.16, 0.07, 'sawtooth', 1.15); tone(t + 0.2, 330, 0.24, 0.07, 'sawtooth', 1.05); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 0.9 * k, 800, 0.4, 0.12); for (let i = 0; i < 16 * k; i++) noise(t + Math.random() * k, 0.03, 1500 + Math.random() * 900, 0.8, 0.07); },
    bad() { if (!live()) return; const t = now(); tone(t, 240, 0.18, 0.1, 'sawtooth', 0.85); },
    bell() { if (!live()) return; const t = now(); for (const f of [660, 990, 1320]) tone(t, f, 0.9, 0.08, 'sine'); },
    fanfare() { if (!live()) return; const t = now(); [392, 494, 587, 784].forEach((f, i) => tone(t + 0.05 + i * 0.11, f, 0.3, 0.12, 'triangle')); },
  };
})();
