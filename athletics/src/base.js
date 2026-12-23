// base.js: Athletics' settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('athletics.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, tick: 1, shake: 1 });
const TEAMS = [{ name: 'Ada', col: '#ff5a3c', dark: '#a3222c', second: '#ffe9c8' }, { name: 'Bruno', col: '#22b3a6', dark: '#0f5a66', second: '#ffffff' }, { name: 'Chidi', col: '#ffc52e', dark: '#a86a10', second: '#3a2a6a' }, { name: 'Dara', col: '#9a6bff', dark: '#46268a', second: '#ffd8f2' }];
const GAME = {
  moving(M, f) { for (const P of M.pl) { f(P); if (P.fly) f(P.fly); } f(M); },   // see drawNow() in shared/sport.js
  name: 'Athletics', hook: '__track', act: 'Step', alt: 'Jump', turns: true, move: 'are only for the menus', touch: 'two buttons',
  medals: ['win a meeting on Easy', 'win a meeting on Medium', 'win a meeting on Hard', 'win a meeting on Expert'],
  board: { bg: '#fffaf0', ink: '#3a2430', num: 'team', numInk: '#fff', mid: '#c4482a', midInk: '#fffaf0', low: '#ffe2a8', r: 8 },
  tag: 'Four events. Four athletes. Find the beat.', playSub: 'For medals, alone or with a friend', watchSub: 'Four CPU athletes compete',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You and three CPU athletes', humans: [0], names: ['You', 'Bruno', 'Chidi', 'Dara'] }, { name: '2 players', sub: 'Two people and two CPU athletes', humans: [0, 1], names: ['P1', 'P2', 'Chidi', 'Dara'] }],
  rows: [{ k: 'event', name: 'Events', opts: ['All four', 'Sprint', 'Hurdles', 'Long jump', 'Javelin'], def: 0 }, { k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'tick', name: 'Beat you can hear' }, { k: 'shake', name: 'Screen shake' }],
  best() { const b = load('best', [0, 0, 0, 0]), st = load('stats', { played: 0, won: 0 }); return `${st.played ? `Won against the CPU: ${st.won} of ${st.played}. ` : ''}Your records: ${EVENTS.map((E, i) => `${E.name.toLowerCase()} ${b[i] ? fmt(E, b[i]) : '–'}`).join(', ')}`; },
  tips: () => [
    `<b>Run on the beat.</b> Press ${lab('act')} once per beat, when the closing ring meets the runner’s feet. The closer you are, the faster you run. Hammering the button slows you down.`,
    `<b>Races.</b> Press ${lab('act')} right after the gun for a quick start. Before the gun is a false start. ${soloLab('alt', 'KeyK')} dips over the line at the finish, and jumps the hurdles.`,
    `<b>Long jump and javelin.</b> Build up speed on the beat. Near the white line hold ${soloLab('alt', 'KeyK')} to raise the angle and let go in the green part, before the line. Over the line is a foul. The best of three tries counts.`,
    '<b>Medals.</b> Every event gives 5, 3, 2 and 1 points. The most points win the meeting. Golds break a tie.',
  ],
};
const fmt = (E, v) => E.race ? v.toFixed(2) + ' s' : v > 0 ? v.toFixed(2) + ' m' : 'no mark';
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    tick(n) { if (live() && SETTINGS.tick) { tone(now(), n & 1 ? 196 : 147, 0.08, 0.13, 'sine', 0.7); noise(now(), 0.03, 2600, 2, 0.05); } },
    step(q) { if (!live()) return; const t = now(); noise(t, 0.05, 420, 1, 0.2, 'lowpass'); if (q === 3) tone(t, 880, 0.07, 0.07, 'triangle', 1.3); else if (q === 2) tone(t, 660, 0.06, 0.05, 'triangle'); else if (q < 1) tone(t, 150, 0.1, 0.09, 'square', 0.8); },
    set() { if (live()) tone(now(), 440, 0.12, 0.08, 'triangle'); }, gun() { if (!live()) return; const t = now(); noise(t, 0.3, 1500, 0.4, 0.75); noise(t, 0.7, 300, 0.4, 0.4, 'lowpass'); tone(t, 160, 0.15, 0.4, 'square', 0.4); }, go() { if (live()) { tone(now(), 660, 0.09, 0.1, 'triangle'); tone(now() + 0.1, 880, 0.16, 0.1, 'triangle'); } },
    leap() { if (live()) noise(now(), 0.18, 900, 0.7, 0.13); }, clack(bad) { if (!live()) return; const t = now(); noise(t, 0.06, 1300, 1.5, 0.35); tone(t, 420, 0.09, 0.18, 'square', 0.6); if (bad) { noise(t + 0.08, 0.3, 300, 0.6, 0.4); tone(t + 0.1, 300, 0.1, 0.14, 'square', 0.6); } },
    throw() { if (live()) { noise(now(), 0.5, 1100, 0.6, 0.22); tone(now(), 300, 0.4, 0.05, 'sine', 1.7); } }, sand() { if (live()) { noise(now(), 0.4, 600, 0.5, 0.4); tone(now(), 110, 0.14, 0.3, 'sine', 0.6); } }, stick() { if (live()) { noise(now(), 0.07, 500, 1, 0.35); tone(now(), 240, 0.35, 0.09, 'triangle', 0.92); } },
    foul() { if (!live()) return; const t = now(); tone(t, 230, 0.22, 0.12, 'sawtooth', 0.9); tone(t + 0.2, 170, 0.3, 0.12, 'sawtooth', 0.85); },
    cheer(p = 1) { if (!live()) return; const t = now(); for (let i = 0; i < 6; i++) noise(t + i * 0.13, 0.9 * p, 800 + i * 160, 0.5, 0.07 * p); for (let i = 0; i < 5; i++) tone(t + 0.1 + Math.random() * 0.7, 500 + Math.random() * 500, 0.3, 0.018, 'sine', 1.3); },
    fanfare() { if (!live()) return; const t = now(); [392, 392, 523, 659, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.12, f, i > 4 ? 0.7 : 0.24, 0.13, 'triangle')); },
  };
})();
