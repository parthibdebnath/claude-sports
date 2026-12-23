// base.js: Wiki Race's settings, key map, the description shared/sport.js builds its menus from, and the sounds
const ST = store('wikirace.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, big: 0 });
const PLAY = [{ name: 'Atlas', col: '#ff6a3d' }, { name: 'Wren', col: '#2f9fe0' }, { name: 'Juno', col: '#ffc52e' }, { name: 'Pip', col: '#4fbf6a' }];
const mode = n => ({ name: n === 1 ? '1 player' : n + ' players', sub: n === 1 ? 'You against par' : 'The same two articles for everyone, one after the other', humans: [0], people: n });
const GAME = {
  name: 'Wiki Race', hook: '__wiki', act: 'follow the link', alt: 'go back', turns: true, move: 'pick a link and scroll', touch: 'tap a link, drag to scroll',
  medals: ['finish an Easy race within par', 'finish a Medium race within par', 'finish a Hard race within par', 'finish an Expert race within par'],
  tag: 'From one article to another, by links alone.', playSub: 'On your own, or up to four in turns', watchSub: 'Two CPU readers',
  keys: stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', back: 'b' }, a => a + '2', ['back']),
  modes: [1, 2, 3, 4].map(mode),
  rows: [{ k: 'book', name: 'Articles', opts: ['Wikipedia', 'Pocket book'], def: 0 }, { k: 'level', name: 'Level', opts: ['Easy', 'Medium', 'Hard', 'Expert'], def: 0 }, { k: 'fast', name: 'Win by', opts: ['Fewest clicks', 'Fastest time'], def: 0 }],
  toggles: [{ k: 'sound', name: 'Sound' }, { k: 'big', name: 'Large text' }],
  best: () => { const s = load('stats', { played: 0, won: 0 }); return s.played ? `Races within par on this device: ${s.won} of ${s.played}` : 'No races on your own yet on this device'; },
  tips: () => [
    '<b>The race.</b> You get a first article and a target. Reach the target by following the links in the text, and nothing else.',
    '<b>Winning.</b> The fewest clicks win, or the fastest time if you chose that. On your own you race against par.',
    '<b>Going back</b> takes you to the article before. It counts as a click.',
    '<b>The clock</b> stands still while an article is on its way, so a slow line costs nothing.',
    '<b>A good way</b> is to go up to something broad, such as a country or a kind of animal, and down again from there.',
    '<b>Articles.</b> Wikipedia needs the internet: the titles you open go to Wikipedia and nothing else does. The pocket book has 52 short articles and works without. Tables at the side of an article, pictures and notes are left out.',
    '<b>In turns.</b> Everyone gets the same two articles. Look away while the others play. Choose your own pair on the card before the race.',
  ],
};
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn, run = (f, d, g, w = 'triangle') => { if (!live()) return; const t = now(); f.forEach((h, i) => tone(t + i * d, h, d * 1.8, g, w)); };
  return { unlock: syn.unlock, hold: syn.hold, setOn: syn.setOn, blip(h = 1) { if (live()) tone(now(), 520 * h, 0.06, 0.07, 'triangle'); }, turn() { if (!live()) return; const t = now(); noise(t, 0.16, 2600, 0.7, 0.2); noise(t + 0.11, 0.09, 1400, 0.8, 0.16); }, pin() { if (!live()) return; const t = now(); tone(t, 330, 0.05, 0.16, 'triangle'); noise(t, 0.03, 1800, 1, 0.18); }, back() { run([420, 330], 0.06, 0.09); }, bad() { run([196, 156], 0.09, 0.1, 'square'); }, start() { run([523, 784], 0.1, 0.13); }, found() { run([523, 659, 784, 1047, 1319], 0.09, 0.15); }, win() { run([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 0.15); }, sad() { run([392, 330, 262], 0.16, 0.12); } };
})();
