// base.js: Ultimate Frisbee's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('frisbee.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, assist: 1, shake: 1 });
const TEAMS = [{ name: 'Tangerines', col: '#ff7a3d', dark: '#8a2f1e', trim: '#fff4e0', shorts: '#2b2f72' }, { name: 'Kingfishers', col: '#1fa79c', dark: '#134a63', trim: '#ffe27a', shorts: '#f4f1ff' }];
const LENGTHS = [5, 7, 11];
const GAME = {
  name: 'Ultimate Frisbee', hook: '__fris', act: 'Throw', alt: 'Bend',
  tag: 'Pass it up the park and catch it in the end zone. No running with the disc.',
  // act (a): throw (hold to float it), dive for a catch, switch player. alt (b): bend a throw, dive
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [
    { name: '1 player', sub: 'You drive the thrower, then whoever the disc goes to', humans: [0], names: ['You', 'CPU'] },
    { name: '2 players, one team', sub: 'Two people against the CPU', humans: [0, 0], names: ['P1 & P2', 'CPU'] },
    { name: '2 players, head to head', sub: 'Two people against each other', humans: [0, 1], names: ['P1', 'P2'] },
  ],
  rows: [{ k: 'level', name: 'CPU', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'len', name: 'Length', opts: ['First to 5', 'First to 7', 'First to 11'], def: 0 }],
  board: { bg: '#fffaf0', ink: '#2c4a3a', num: 'team', numInk: '#fff', mid: '#e6f4d8', midInk: '#2c6a4a', low: '#5a8a6a', mark: '#ff7a3d', r: 24 },
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'assist', name: 'Steady throws' }, { k: 'shake', name: 'Screen shake' }],
  tips: () => [
    '<b>The aim.</b> Catch the disc in the far end zone for a point. You cannot run while you hold it, so pass it up the field.',
    `<b>Throwing.</b> Point at a team-mate. Their ring is green when they are open and red when they are covered. Tap ${lab('act')} for a fast, flat throw. Hold it a moment and let go to float the disc over people’s heads: slower, but hard to reach on the way. ${soloLab('alt', 'KeyK')} bends the throw round whoever is in the lane.`,
    `<b>Catching.</b> Once the disc is in the air you drive the catcher. Leave the stick alone and they run to it. ${lab('act')} or ${soloLab('alt', 'KeyK')} dives for one that is just out of reach.`,
    `<b>The count.</b> With a defender close you have eight seconds to throw. After that the other side gets the disc.`,
    `<b>Defence.</b> ${lab('act')} switches to the player nearest the disc, ${soloLab('alt', 'KeyK')} dives to knock a throw down. Leave the stick alone and your player keeps guarding their opponent, so step in only when you see a throw coming.`,
    '<b>Turnovers.</b> A throw that is dropped, knocked down, taken or out of bounds is the other side’s disc right there. There is no contact and no referee.',
    '<b>Starting a point.</b> The side that scored throws the disc down the field to the other.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  return {
    unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn,
    blip(h = 1) { if (live()) tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    throw(k) { if (!live()) return; const t = now(); noise(t, k === 1 ? 0.5 : 0.28, k === 1 ? 900 : 1700, 0.7, 0.2); tone(t, k === 1 ? 300 : 420, 0.18, 0.05, 'sine', 1.6); },
    catch(k = 1) { if (!live()) return; const t = now(); noise(t, 0.05, 1900, 1.2, 0.32 * k); tone(t, 330, 0.07, 0.15 * k, 'triangle', 0.7); },
    knock() { if (!live()) return; const t = now(); noise(t, 0.08, 800, 0.9, 0.4); tone(t, 170, 0.1, 0.18, 'triangle', 0.6); },
    dive() { if (!live()) return; const t = now(); noise(t, 0.16, 2400, 0.6, 0.12); noise(t + 0.22, 0.22, 420, 0.7, 0.3, 'lowpass'); },
    count(n) { if (live()) tone(now(), n > 5 ? 880 : 587, 0.06, n > 5 ? 0.11 : 0.05, 'triangle'); },
    crowd(k = 1) { if (!live()) return; const t = now(); noise(t, 1.2 * k, 1500, 0.4, 0.11 * k); noise(t + 0.08, 0.9 * k, 3000, 0.5, 0.05 * k); },
    groan() { if (live()) noise(now(), 0.5, 460, 0.5, 0.09); },
    fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.05 + i * 0.1, f, 0.28, 0.12, 'triangle')); },
  };
})();
