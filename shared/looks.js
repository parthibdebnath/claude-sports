// shared/looks.js: the colours of each game, put into its page by shared/pack.js: the two of its name (c), and the hue of its menus
// the menus of each game in the colour of its place: [hue in degrees, strength from 0 to 1]. shared/pack.js turns the violet of shared/ui.css to it
const TONE = {
  airhockey: [262, 1], icehockey: [216, 0.95], basketball: [186, 0.85], dodgeball: [322, 0.6], sumo: [6, 0.75], football: [24, 0.8], frisbee: [140, 0.6], volleyball: [194, 0.95], courts: [160, 0.65], 'sevens-rush': [226, 0.6],
  tabletennis: [14, 0.65], pool: [158, 0.8], curling: [206, 0.5], pinball: [342, 0.85], bowling: [178, 0.8], chess: [128, 0.45], golf: [300, 0.5], racing: [230, 0.35], carfootball: [204, 0.6], bumper: [352, 0.85],
  skiing: [210, 0.8], waterslides: [170, 0.85], athletics: [18, 0.5], discgolf: [152, 0.7], wordbomb: [240, 0.9], wikirace: [172, 0.6], world: [262, 1],
};
module.exports = {
  'sevens-rush': { c: ['#fff27a', '#ff7a3a'] }, bowling: { c: ['#ffe08a', '#ff5a3a'] }, courts: { c: ['#ffe14a', '#ff4a8a'] }, tennis: { c: ['#f4ff6a', '#4ac83a'] },
  badminton: { c: ['#ffd0f0', '#ff4a8a'] }, golf: { c: ['#fff6d8', '#ff7fa6'] }, racing: { c: ['#ffd23f', '#ff4a2a'] }, airhockey: { c: ['#8affff', '#ff3ad0'] },
  discgolf: { c: ['#fff6d0', '#ff8a2a'] }, bumper: { c: ['#ffe14a', '#ff3a6a'] }, chess: { c: ['#fff6d8', '#5fc08a'] }, volleyball: { c: ['#ffe14a', '#ff7a4a'] },
  icehockey: { c: ['#e0f6ff', '#3a9aff'] }, football: { c: ['#ffd8a0', '#e0502a'] }, frisbee: { c: ['#f4ffb0', '#3ab86a'] }, basketball: { c: ['#ffd23f', '#ff6a2a'] },
  pool: { c: ['#b8ffd8', '#1aa88a'] }, tabletennis: { c: ['#ffd23f', '#ff4a4a'] }, curling: { c: ['#ffe0d0', '#ff5a4a'] }, sumo: { c: ['#ffe8b0', '#e04a3a'] },
  dodgeball: { c: ['#ffd23f', '#ff4a5a'] }, skiing: { c: ['#ffffff', '#3ab0ff'] }, athletics: { c: ['#ffd23f', '#ff5a3a'] }, waterslides: { c: ['#c8ffff', '#1ab0e0'] },
  carfootball: { c: ['#ffd23f', '#3a9aff'] }, pinball: { c: ['#ffe14a', '#ff3ab0'] }, wordbomb: { c: ['#ffd23f', '#ff5a2a'] }, wikirace: { c: ['#fff4d8', '#3aa8a0'] },
  world: { c: ['#ffd23f', '#ff6b4a'] },
};
for (const k in TONE) module.exports[k].tone = TONE[k];
