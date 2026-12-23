// base.js: Sumo's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('sumo.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, bars: 1, shake: 1 });
const TEAMS = [{ name: 'Mount Ember', col: '#e8432f', dark: '#8f1f24' }, { name: 'Big Tide', col: '#2f6fe0', dark: '#1c3f94' }];
const NEED = [2, 3, 5];
const GAME = {
  moving(M, f) { M.pl.forEach(f); f(M); },   // see drawNow() in shared/sport.js
  name: 'Sumo', hook: '__sumo', act: 'Shove', alt: 'Dodge',
  tag: 'Two giants, one ring. Be the last one in it.', watchSub: 'Two CPU wrestlers fight',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [{ name: '1 player', sub: 'You against the CPU', humans: [0], names: ['You', 'CPU'] }, { name: '2 players', sub: 'Against each other', humans: [0, 1], names: ['P1', 'P2'] }],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['First to 2', 'First to 3', 'First to 5'], def: 1 }],
  board: { bg: '#fbf1dc', ink: '#2a1a18', num: '#8a1f1f', num2: '#8a1f1f', numInk: '#fff', mid: '#2a1a18', midInk: '#ffd98a', low: '#d8b890', line: '#8a1f1f', r: 3 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'bars', name: 'Bars at the feet' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    '<b>Win a bout</b> by getting your rival out of the ring or off their feet. The first to win enough bouts takes the match.',
    `<b>Shove.</b> Tap ${lab('act')} up close. Every shove costs breath, and a tired wrestler pushes softly. Walk into your rival to lean on them.`,
    `<b>Charge.</b> Hold ${lab('act')} and let go. It hits hard and breaks balance, but if you miss you stand there dazed. Press it right at the start for a fast first charge.`,
    `<b>Dodge.</b> ${soloLab('alt', 'KeyK')} sidesteps, with up or down to choose the side. Wait for a charge and let it run past you.`,
    `<b>Throw.</b> When the rival’s balance is in the red, or they are dazed, get close and press ${soloLab('alt', 'KeyK')} without steering sideways. A steady rival shrugs it off and you slip.`,
    '<b>Bars.</b> The thick bar is balance, the thin one is breath. Lean towards a shove to soften it. Long bouts get wilder.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  const drum = (t, g = 1, f = 95) => { tone(t, f, 0.32, 0.5 * g, 'sine', 0.5); noise(t, 0.05, 420, 0.8, 0.3 * g); };
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    drum(n = 1) { if (live()) for (let i = 0; i < n; i++) drum(now() + i * 0.16, 0.9 + (i === n - 1) * 0.4); },
    clap() { if (!live()) return; const t = now(); for (const d of [0, 0.02]) { tone(t + d, 1500, 0.06, 0.2, 'triangle', 0.8); noise(t + d, 0.04, 2300, 1.2, 0.3); } },
    slap(g = 1) { if (!live()) return; const t = now(); noise(t, 0.07, 1300, 0.7, 0.42 * g); tone(t, 150, 0.12, 0.3 * g, 'sine', 0.6); },
    boom(g = 1) { if (!live()) return; const t = now(); tone(t, 105, 0.34, 0.6 * g, 'sine', 0.42); noise(t, 0.16, 520, 0.6, 0.45 * g); noise(t, 0.05, 1700, 0.8, 0.3 * g); },
    swish() { if (live()) noise(now(), 0.16, 900, 0.8, 0.16); },
    grunt(k = 1) { if (!live()) return; tone(now(), 135 * k, 0.15, 0.1, 'sawtooth', 0.75); },
    salt() { if (live()) noise(now(), 0.3, 5200, 0.5, 0.09); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.1 * k, 760, 0.4, 0.16 * Math.min(1, k)); for (let i = 0; i < 18 * k; i++) noise(t + Math.random() * 1.1 * k, 0.03, 1500 + Math.random() * 900, 0.8, 0.07); },
    bad() { if (live()) tone(now(), 220, 0.2, 0.1, 'sawtooth', 0.7); },
    fanfare() { if (!live()) return; const t = now(); for (let i = 0; i < 5; i++) drum(t + i * 0.13, 0.8); [392, 440, 587, 784].forEach((f, i) => tone(t + 0.1 + i * 0.14, f, 0.34, 0.12, 'triangle')); },
  };
})();
