// base.js: Water Slides' settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('waterslides.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, shake: 1 });
const TEAMS = [{ name: 'Mina', col: '#ff4f5e', dark: '#9c1f4a', second: '#ffe9c8' }, { name: 'Otto', col: '#2fc36b', dark: '#14703f', second: '#ffffff' }, { name: 'Pia', col: '#ffb52e', dark: '#b3650c', second: '#7a2a8a' }, { name: 'Ravi', col: '#4f7bff', dark: '#27378f', second: '#d8f4ff' }];
const GAME = {
  moving(M, f) { M.pl.forEach(f); f(M); },   // see drawNow() in shared/sport.js
  name: 'Water Slides', hook: '__slide', act: 'Boost', alt: 'Shove', light: true,
  tag: 'Four rings, one flume, all the way down.', playSub: 'Race the CPU, or two on a split screen', watchSub: 'Four CPU riders race',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You and three CPU riders', humans: [0], names: ['You', 'Otto', 'Pia', 'Ravi'] }, { name: '2 players', sub: 'Split screen, with two CPU riders', humans: [0, 1], names: ['P1', 'P2', 'Pia', 'Ravi'] }],
  rows: [{ k: 'slide', name: 'Slide', opts: ['Lagoon', 'Volcano', 'Skyline', 'Cup of all three'], def: 0 }, { k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'shake', name: 'Screen shake' }],
  best() { const b = load('best', [0, 0, 0]), st = load('stats', { played: 0, won: 0 }); return `${st.played ? `Won against the CPU: ${st.won} of ${st.played}. ` : ''}Your best times: ${SLIDES.map((s, i) => `${s.name} ${b[i] ? b[i].toFixed(1) + ' s' : '–'}`).join(', ')}`; },
  board: { bg: '#ffffff', ink: '#0b3a52', num: 'team', numInk: '#fff', mid: '#0f6a86', midInk: '#ffffff', low: '#bfeaf4', r: 8 },
  tips: () => [
    '<b>Lean.</b> Left and right take you up the walls. Turns throw you outwards by themselves, so lean into them. Go over the rim and you lose time.',
    '<b>The current.</b> The bright, foaming stream snakes down the slide. Stay in it: it carries you faster and fills your boost.',
    `<b>Boost.</b> Hold ${lab('act')} to spend it. Golden rings fill it too. Press ${lab('act')} right on GO for a flying start.`,
    `<b>Shove.</b> ${soloLab('alt', 'KeyK')} next to a rival pushes them up the wall. Pulling down brakes.`,
    '<b>Look out.</b> Rubber ducks spin you round. Nobody steers much in the air after a drop. In a tunnel you can ride right over the top.',
    '<b>Cup.</b> Three slides for 5, 3, 2 and 1 points each.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let next = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // rushing water, a grain at a time
    rush(v, inn, tun) { if (!live() || now() < next) return; const t = now(); next = t + 0.1; noise(t, 0.2, (tun ? 300 : 520) + v * 34, 0.5, 0.025 + v * 0.0035, 'lowpass'); if (inn) noise(t, 0.12, 2800, 0.8, 0.035); },
    beep(n) { if (live()) tone(now(), n ? 520 : 1040, n ? 0.14 : 0.45, 0.13, 'square'); }, push() { if (live()) { noise(now(), 0.3, 900, 0.6, 0.35); tone(now(), 330, 0.25, 0.09, 'triangle', 1.8); } },
    ring(n) { if (live()) { const f = 880 * Math.pow(1.122, n % 8); tone(now(), f, 0.09, 0.09, 'triangle'); tone(now() + 0.06, f * 1.5, 0.16, 0.08, 'triangle'); } }, boost() { if (live()) { noise(now(), 0.5, 1300, 0.6, 0.22); tone(now(), 180, 0.4, 0.12, 'sawtooth', 2.2); } },
    duck() { if (!live()) return; const t = now(); tone(t, 760, 0.07, 0.16, 'square', 1.35); tone(t + 0.09, 620, 0.12, 0.14, 'square', 0.75); }, bump() { if (live()) { tone(now(), 170, 0.14, 0.24, 'sine', 0.6); noise(now(), 0.06, 700, 1, 0.12); } }, shove() { if (live()) { tone(now(), 130, 0.2, 0.3, 'sine', 0.6); noise(now(), 0.12, 1000, 0.8, 0.25); } }, swing() { if (live()) noise(now(), 0.14, 1400, 0.8, 0.1); },
    splash(p = 1) { if (live()) { noise(now(), 0.5 * p, 800, 0.5, 0.35); noise(now() + 0.05, 0.35 * p, 2600, 0.6, 0.16); } }, jump() { if (live()) tone(now(), 300, 0.5, 0.07, 'sine', 2); }, out() { if (!live()) return; const t = now(); tone(t, 700, 0.9, 0.12, 'sine', 0.35); },
    cheer(p = 1) { if (!live()) return; const t = now(); for (let i = 0; i < 6; i++) noise(t + i * 0.13, 0.9 * p, 800 + i * 160, 0.5, 0.07 * p); }, fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.11, f, i > 4 ? 0.6 : 0.2, 0.12, 'triangle')); },
  };
})();
