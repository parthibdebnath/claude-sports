// base.js: Skiing's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('skiing.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, guide: 1, shake: 1 });
const TEAMS = [{ name: 'Rosa', col: '#ff4f3a', dark: '#a3222c', second: '#ffe9c8' }, { name: 'Nils', col: '#1fa39a', dark: '#0f5a66', second: '#ffd23f' }];
const NEED = [1, 2, 3];
const GAME = {
  moving(M, f) { M.pl.forEach(f); f(M); },   // see drawNow() in shared/sport.js
  name: 'Skiing', hook: '__ski', light: true, act: 'Tuck', alt: 'Hard edge',
  tag: 'Two skiers, side by side, above the clouds.', watchSub: 'Two CPU skiers race',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the CPU', humans: [0], names: ['You', 'CPU'] }, { name: '2 players', sub: 'Side by side', humans: [0, 1], names: ['P1', 'P2'] }],
  rows: [{ k: 'event', name: 'Event', opts: ['Slalom', 'Giant slalom'], def: 0 }, { k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['1 run', 'First to 2', 'First to 3'], def: 0 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'guide', name: 'Mark the next gate' }, { k: 'shake', name: 'Screen shake' }],
  best() { const b = load('best', [0, 0]), f = v => v ? v.toFixed(2) + ' s' : 'none yet'; const s = load('stats', { played: 0, won: 0 }); return `${s.played ? `Won against the CPU: ${s.won} of ${s.played}. ` : ''}Your best on this device: slalom ${f(b[0])}, giant slalom ${f(b[1])}`; },
  board: { bg: '#ffffff', ink: '#12305a', num: 'team', numInk: '#fff', mid: '#12305a', midInk: '#ffffff', low: '#c4d8f4', line: '#c4d4ec', r: 6 },
  tips: () => [
    '<b>The race.</b> Both courses are the same. The lower time wins the run, and the next run swaps the courses.',
    '<b>Gates.</b> Steer left and right and ski between the two poles of every gate. Miss one and a second is added to your time.',
    '<b>The tight line.</b> Skim the inner pole and you leave the gate faster. Several in a row give more each time.',
    `<b>Tuck.</b> Hold ${lab('act')} on the straight bits. You go faster but turn less.`,
    `<b>Hard edge.</b> Hold ${soloLab('alt', 'KeyK')} to turn sharply when you are late. It scrubs speed. Pulling down brakes.`,
    `<b>Start.</b> Press ${lab('act')} right on GO for a strong push. Holding it early gives nothing. The nets at the side trip you up, and nobody steers in the air.`,
    '<b>Two people.</b> Each has half of the screen, on the side of their own course.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let next = 0;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // wind and snow, a grain at a time: louder with speed, brighter while carving
    snow(v, w, air) { if (!live() || now() < next) return; const t = now(); next = t + 0.09; noise(t, 0.16, 380 + v * 26, 0.6, 0.02 + v * 0.004, 'lowpass'); if (!air) noise(t, 0.13, 2100 + Math.abs(w) * 900, 0.8, 0.02 + Math.min(0.13, Math.abs(w) * 0.05)); },
    beep(n) { if (live()) tone(now(), n ? 520 : 1040, n ? 0.14 : 0.45, 0.14, 'square'); },
    push() { if (live()) { noise(now(), 0.12, 1200, 0.8, 0.25); noise(now() + 0.16, 0.12, 1300, 0.8, 0.22); } },
    gate(p) { if (live()) noise(now(), 0.06, 1500, 1.2, 0.1); },
    whack(n) { if (!live()) return; const t = now(); noise(t, 0.05, 900, 1.2, 0.4); tone(t, 300, 0.09, 0.2, 'triangle', 0.6); tone(t + 0.03, 500 + Math.min(8, n) * 70, 0.12, 0.1, 'triangle', 1.2); },
    miss() { if (!live()) return; const t = now(); tone(t, 260, 0.16, 0.11, 'sawtooth', 0.8); tone(t + 0.14, 190, 0.22, 0.11, 'sawtooth', 0.8); },
    fall() { if (!live()) return; const t = now(); noise(t, 0.7, 700, 0.5, 0.4); tone(t, 120, 0.3, 0.35, 'sine', 0.5); }, land() { if (live()) noise(now(), 0.25, 500, 0.6, 0.35); },
    bells(k = 1) { if (!live()) return; const t = now(); for (let i = 0; i < 9 * k; i++) tone(t + Math.random() * 1.2 * k, 720 + Math.random() * 380, 0.12, 0.05, 'square', 0.98); noise(t, 1.2 * k, 850, 0.4, 0.14); },
    fanfare() { if (!live()) return; const t = now(); [392, 494, 587, 784, 988].forEach((f, i) => tone(t + 0.05 + i * 0.11, f, 0.3, 0.12, 'triangle')); },
  };
})();
