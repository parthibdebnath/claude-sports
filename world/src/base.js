// world/src/base.js: the resort world's settings, keys, saved progress, clothes, sounds and what guests say. Storage prefix 'world.'
const ST = store('world.'), { load, save } = ST;
const SETTINGS = ST.settings({ sound: 1, time: 0, map: 1 });   // time: 0 the device's clock, 1 day, 2 sunset, 3 night
const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', alt: 'b', map: 'x', run: 'hold' }, null, [], { KeyM: 'map' });
const Input = createInput(KEYS);
const timeNow = () => { if (SETTINGS.time) return SETTINGS.time - 1; const h = new Date().getHours(); return h >= 20 || h < 6 ? 2 : h >= 17 || h < 7 ? 1 : 0; };
// what the walker has done: stamps (games entered), balls (lost balls found), look (what they wear), where they are
const Me = {
  stamps: new Set(load('stamps', []).filter(id => VENUES.some(v => v.id === id))), look: Object.assign({ shirt: 0, shorts: 0, skin: 0, hair: 0, style: 0, hat: 0 }, load('look', {})),
  stamp(id) { for (const s of load('stamps', [])) this.stamps.add(s); if (this.stamps.has(id)) return false; this.stamps.add(id); save('stamps', [...this.stamps]); return true; },
};
const SHIRTS = ['#ffd23f', '#e8483f', '#2f7be0', '#3ccf8e', '#ff7ac8', '#f7f3ea', '#6d4bd8', '#ff8a2e'], SHORTS = ['#2b2f72', '#3a3448', '#f1ead8', '#a63d34', '#2f7a6e'], SKINS = ['#e9b48a', '#a8673f', '#f0c9a0', '#7a4a2c', '#c98b5e'], HAIRS = ['#2a1a12', '#5a3820', '#c08a3e', '#a5432a', '#8a8078', '#5a4ad8'];
const STYLES = [['Short', ''], ['Ponytail', 'pony'], ['Bun', 'bun'], ['Long', 'long'], ['Curls', 'curls'], ['Bald', 'bald']];
// hats: [name, how to earn it, test]
const HATS = [['None', '', () => true], ['Cap', '', () => true], ['Beanie', '', () => true], ['Sun hat', '', () => true], ['Party hat', '5 stamps', () => Me.stamps.size >= 5], ['Rubber duck', '6 lost balls', () => Sim.found.size >= 6], ['Top hat', '12 stamps', () => Me.stamps.size >= 12], ['Halo', 'All 12 lost balls', () => Sim.found.size >= 12], ['Crown', 'All 27 stamps', () => Me.stamps.size >= 27]];
const GUESTS = [
  { look: { skin: '#e9b48a', hair: '#5a3820', style: '' }, kit: { shirt: '#ff6a3d', shorts: '#2b3a6b', sock: '#fff', shoe: '#fff' } }, { look: { skin: '#a8673f', hair: '#1a1010', style: 'curls' }, kit: { shirt: '#1fb5e8', shorts: '#f1ead8', sock: '#a8673f', shoe: '#d84a3a' } },
  { look: { skin: '#f0c9a0', hair: '#c08a3e', style: 'pony' }, kit: { shirt: '#ff8fb1', shorts: '#5a4ad8', sock: '#f0c9a0', shoe: '#fff' } }, { look: { skin: '#7a4a2c', hair: '#141010', style: 'bun' }, kit: { shirt: '#3ccf8e', shorts: '#2a2440', sock: '#fff', shoe: '#ffd23f' } },
  { look: { skin: '#c98b5e', hair: '#2a1a12', style: 'cap' }, kit: { shirt: '#f7f3ea', shorts: '#a63d34', sock: '#fff', shoe: '#3a3448', cap: '#e8483f', pat: 'hoops', second: '#2f7be0' } }, { look: { skin: '#e9b48a', hair: '#8a8078', style: '' , glasses: 1 }, kit: { shirt: '#7a9ad8', shorts: '#d8c49a', sock: '#fff', shoe: '#7a4a34', long: 1 } },
  { look: { skin: '#f0c9a0', hair: '#a5432a', style: 'long' }, kit: { shirt: '#ffd23f', shorts: '#2f7a6e', sock: '#f0c9a0', shoe: '#fff' } }, { look: { skin: '#a8673f', hair: '#2a1a12', style: 'pony', band: '#ffd23f' }, kit: { shirt: '#6d4bd8', shorts: '#1c1a2c', sock: '#fff', shoe: '#ff7ac8', long: 1 } },
  { look: { skin: '#7a4a2c', hair: '#141010', style: 'bald', glasses: 1 }, kit: { shirt: '#ff9a3c', shorts: '#3a5ca8', sock: '#fff', shoe: '#fff', pat: 'sash', second: '#fff0c8' } }, { look: { skin: '#e9b48a', hair: '#c08a3e', style: 'curls' }, kit: { shirt: '#c7d0e0', shorts: '#e0567a', sock: '#fff', shoe: '#2b2f72' } },
  { look: { skin: '#c98b5e', hair: '#1a1010', style: 'long' }, kit: { shirt: '#e0453a', shorts: '#f1ead8', sock: '#c98b5e', shoe: '#e0a030' } }, { look: { skin: '#f0c9a0', hair: '#5a3820', style: 'cap' }, kit: { shirt: '#2d3b6b', shorts: '#6a6a88', sock: '#fff', shoe: '#fff', cap: '#3ccf8e', long: 1 } },
];
// what guests say. near(v): something about the closest place
const LINES = [
  'The dog follows you if you give it a pat.', 'There is a ball on the hotel green. And a goal. Just saying.', 'I counted twelve lost balls on this island. I found none.', 'The pier is lovely at night.', 'Hold Shift and you fly down the boardwalk.', 'The Grand Hotel changed my whole look.', 'I only came for the ice cream.', 'Every game you try stamps your passport.',
  'They say a crown goes to whoever plays everything.', 'Walk into the gulls. Go on.', 'My feet are full of sand.', 'I got lost in Old Town. Best hour of my day.', 'Press M if you lose your way.', 'You can paddle, but you cannot swim to the next island.', 'I have been knocked out of the ring twice today.', 'My shuttle went over the roof.',
];
const NEARBY = { bowling: 'I threw a strike! Then six gutters.', chess: 'It has been my move for forty minutes.', pool: 'Never play pool with a person who brings chalk.', skiing: 'Edges, edges, edges. Then a tree.', sumo: 'He looked at me and I fell over.', wordbomb: 'Quick! A word with Q in it!', wikirace: 'From cheese to the Moon in four links.', golf: 'The windmill is out to get me.', racing: 'Brake before the bend, they said.', waterslides: 'Take the yellow slide. Trust me.', dodgeball: 'I dodged everything except the last one.', pinball: 'The machine tilted, not me.', curling: 'Sweep! SWEEP!', tennis: 'Clay slows it down. I need it slow.', volleyball: 'Bump, set, sand in my eyes.', carfootball: 'I scored with the back bumper.', basketball: 'Nothing but net. The fence net.', airhockey: 'Watch your fingers in there.', bumper: 'It is not road rage if they are padded.', 'sevens-rush': 'You can hear the crowd from the beach.', football: 'Forty yards, straight through my hands.', athletics: 'I was beaten by a hurdle.', icehockey: 'It is warmer on the ice than on the bench.', discgolf: 'The third pine has eaten my disc.', frisbee: 'I ran for it. It curved.', tabletennis: 'Spin. It is all spin.', badminton: 'It looks slow until it is not.' };
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn; let sea = null;
  const chime = (n, gap = 0.09, g = 0.2) => { const t = now(); n.forEach((f, i) => { tone(t + i * gap, f, 0.4, g, 'triangle'); tone(t + i * gap, f * 2, 0.25, g * 0.3, 'sine'); }); };
  return Object.assign(syn, {
    blip(p = 1) { if (live()) tone(now(), 520 * p, 0.07, 0.12, 'triangle'); },
    step(kind, run) { if (!live()) return; const t = now(), g = run ? 1.4 : 1; if (kind === 'water') { noise(t, 0.16, 1100, 0.7, 0.12 * g); tone(t, 420, 0.1, 0.03, 'sine', 1.6); } else if (kind === 'sand' || kind === 'snow') noise(t, 0.09, kind === 'snow' ? 2600 : 1500, 0.8, 0.05 * g); else if (kind === 'wood') { tone(t, 170, 0.07, 0.09 * g, 'sine', 0.7); noise(t, 0.03, 700, 1, 0.05 * g); } else if (kind === 'grass') noise(t, 0.07, 900, 0.7, 0.05 * g); else noise(t, 0.035, 1900, 1.2, 0.07 * g); },
    hop() { if (live()) tone(now(), 260, 0.14, 0.1, 'sine', 1.9); }, land(w) { if (live()) w > 0.2 ? noise(now(), 0.3, 900, 0.6, 0.25) : noise(now(), 0.06, 300, 0.8, 0.14); },
    kick(v) { if (live()) { tone(now(), 150, 0.12, 0.2 + v * 0.2, 'sine', 0.6); noise(now(), 0.03, 1200, 1, 0.1 + v * 0.1); } }, bonk(v) { if (live()) tone(now(), 200, 0.08, clamp(v / 40, 0.03, 0.16), 'sine', 0.7); },
    door() { if (live()) { noise(now(), 0.3, 500, 0.8, 0.12); chime([523, 659, 784, 1047]); } }, out() { if (live()) chime([784, 659, 523], 0.08, 0.12); }, area() { if (live()) chime([587, 880], 0.12, 0.07); },
    found() { if (live()) chime([659, 784, 988, 1319, 1568], 0.08, 0.2); }, goal() { if (live()) { chime([523, 659, 784, 1047, 1319], 0.07, 0.2); noise(now(), 1.4, 1100, 0.5, 0.16); } }, gull() { if (live()) { const t = now() + Math.random() * 0.2; tone(t, 1250 + Math.random() * 300, 0.16, 0.05, 'triangle', 0.7); tone(t + 0.2, 1150, 0.2, 0.04, 'triangle', 0.65); } },
    dog() { if (live()) { const t = now(); for (const d of [0, 0.19]) { tone(t + d, 420, 0.09, 0.16, 'square', 0.6); noise(t + d, 0.06, 900, 1, 0.12); } } }, talk() { if (live()) { const t = now(), f = 260 + Math.random() * 220; for (let i = 0; i < 4; i++) tone(t + i * 0.075, f * (0.9 + Math.random() * 0.35), 0.06, 0.07, 'triangle'); } }, boom() { if (live()) { noise(now(), 0.7, 240, 0.6, 0.12); noise(now() + 0.12, 0.6, 3200, 0.6, 0.03); } },
    // the sea gets louder by the shore. Called now and then
    air(near) { if (!live()) return; if (!sea) sea = syn.loopNoise(420); sea.g.gain.setTargetAtTime(0.015 + 0.16 * near * (0.7 + 0.3 * Math.sin(now() * 0.7)), now(), 0.6); sea.f.frequency.setTargetAtTime(360 + 260 * near, now(), 0.8); },
  });
})();
