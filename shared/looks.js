// shared/looks.js: how each game is lit (shared/post.js) and the two colours of its name (shared/ui.css). shared/pack.js puts one entry into each page
// Left out means the default in post.js. sun: [x, y] where the light comes from, 0 to 1 from the bottom left. Light in the air always has a cause that can be
// seen in the place: cloud (shade of clouds on the ground; cell their size in screen heights, wind their speed), glow (beams from a sun in the picture, whose
// place the game's painter puts in window.SUN_AT), leaf (shafts through treetops), win (a window's light at pane [x, y, half width, half height]), beam
// ([strength, speed, swing, width] of lamps in the roof; lamp [how many, spread, fan, fade]). Never give two places the same one: shared/tests/light.js looks
const OUT = { cloud: 0.3, cell: 0.8, wind: 0.08, dust: 0.12, bloom: 0.5, thr: 0.86, sun: [0.86, 1.1], sunC: [1, 0.86, 0.58], relief: 0.9 };
const HALL = { beam: [0.34, 0.25, 0.16, 0.2], dust: 0.3, bloom: 0.75, thr: 0.76, sun: [0.7, 1.15], sunC: [1, 0.86, 0.66], relief: 0.85, vig: 1 };
const ICE = { sat: 1.12, thr: 0.95, bloom: 0.4, lo: [0.88, 0.92, 1.12], hi: [0.99, 1, 1.02], con: 0.35, gloss: [0.24, 1, 0.22, 0.05], vig: 0.95 };
const NEON = { bloom: 1.05, thr: 0.62, relief: 0.8, lo: [0.9, 0.84, 1.16], sat: 1.16, vig: 1.05, dust: 0.35, sunC: [0.8, 0.7, 1] };
// the menus of each game in the colour of its place: [hue in degrees, strength from 0 to 1]. shared/pack.js turns the violet of shared/ui.css to it
const TONE = {
  airhockey: [262, 1], icehockey: [216, 0.95], basketball: [186, 0.85], dodgeball: [322, 0.6], sumo: [6, 0.75], football: [24, 0.8], frisbee: [140, 0.6], volleyball: [194, 0.95], courts: [160, 0.65], 'sevens-rush': [226, 0.6],
  tabletennis: [14, 0.65], pool: [158, 0.8], curling: [206, 0.5], pinball: [342, 0.85], bowling: [178, 0.8], chess: [128, 0.45], golf: [300, 0.5], racing: [230, 0.35], carfootball: [204, 0.6], bumper: [352, 0.85],
  skiing: [210, 0.8], waterslides: [170, 0.85], athletics: [18, 0.5], discgolf: [152, 0.7], wordbomb: [240, 0.9], wikirace: [172, 0.6], world: [262, 1],
};
module.exports = {
  'sevens-rush': { ...OUT, c: ['#fff27a', '#ff7a3a'] }, bowling: { ...NEON, bloom: 0.85, gloss: [0.42, 1, 0.34, 0.05], c: ['#ffe08a', '#ff5a3a'] },
  courts: { ...OUT, c: ['#ffe14a', '#ff4a8a'] }, tennis: { cloud: 0.24, cell: 0.85, wind: 0.09, c: ['#f4ff6a', '#4ac83a'] }, badminton: { ...HALL, cloud: 0, beam: [0.26, 0.2, 0.05, 0.13], lamp: [4, 1, 0.1, 1.5], c: ['#ffd0f0', '#ff4a8a'] },
  golf: { ...OUT, cloud: 0.24, cell: 0.7, wind: 0.07, c: ['#fff6d8', '#ff7fa6'] }, racing: { ...OUT, cloud: 0.36, cell: 0.8, wind: 0.09, c: ['#ffd23f', '#ff4a2a'] },
  airhockey: { ...NEON, thr: 0.9, bloom: 0.8, gloss: [0.1, 0.9, 0.16, 0.05], c: ['#8affff', '#ff3ad0'] }, discgolf: { ...OUT, cloud: 0.26, cell: 0.8, wind: 0.08, leaf: 0.6, dust: 0.45, c: ['#fff6d0', '#ff8a2a'] },
  bumper: { ...NEON, thr: 0.8, bloom: 0.75, c: ['#ffe14a', '#ff3a6a'] }, chess: { win: 0.4, pane: [0.35, 0.5, 0.42, 0.4], dust: 0.4, bloom: 0.35, thr: 0.9, sun: [0.95, 1.1], sunC: [1, 0.8, 0.5], relief: 0.6, vig: 1.0, con: 0.15, c: ['#fff6d8', '#5fc08a'] },
  volleyball: { ...OUT, cloud: 0, glow: 0.42, thr: 0.9, bloom: 0.42, c: ['#ffe14a', '#ff7a4a'] }, icehockey: { ...HALL, ...ICE, c: ['#e0f6ff', '#3a9aff'] },
  football: { ...HALL, sun: [0.5, 1.2], beam: [0.3, 0.12, 0.05, 0.34], lamp: [2, 1.3, 1.1, 0.95], dust: 0.15, c: ['#ffd8a0', '#e0502a'] }, frisbee: { ...OUT, cloud: 0.32, cell: 0.75, wind: 0.11, c: ['#f4ffb0', '#3ab86a'] },
  basketball: { ...HALL, beam: [0.32, 0.5, 0.3, 0.13], lamp: [4, 0.9, 0.7, 1.2], gloss: [0.3, 0.9, 0.2, 0.05], con: 0.18, c: ['#ffd23f', '#ff6a2a'] }, pool: { beam: [0.24, 0.45, 0.05, 0.5], lamp: [1, 0, 0, 0.9], bloom: 0.7, thr: 0.74, relief: 1.1, dust: 0.4, vig: 1.3, sunC: [1, 0.82, 0.55], c: ['#b8ffd8', '#1aa88a'] },
  tabletennis: { ...HALL, beam: [0.3, 0.22, 0.1, 0.26], lamp: [2, 0.5, 0.2, 1.1], gloss: [0.3, 1, 0.24, 0.05], c: ['#ffd23f', '#ff4a4a'] }, curling: { ...HALL, ...ICE, beam: [0.24, 0.15, 0.04, 0.3], lamp: [3, 0.9, 0, 1.3], c: ['#ffe0d0', '#ff5a4a'] },
  sumo: { ...HALL, beam: [0.36, 0.2, 0.05, 0.3], lamp: [3, 0.7, 0.9, 1], dust: 0.6, c: ['#ffe8b0', '#e04a3a'] }, dodgeball: { ...HALL, beam: [0.24, 0.3, 0.12, 0.22], lamp: [2, 1.1, 1.0, 1], c: ['#ffd23f', '#ff4a5a'] },
  skiing: { ...OUT, ...ICE, gloss: [0, 0, 0, 0], cloud: 0, glow: 0.6, thr: 0.985, bloom: 0.3, hi: [1.01, 1, 0.98], c: ['#ffffff', '#3ab0ff'] }, athletics: { ...OUT, cloud: 0, glow: 0.5, c: ['#ffd23f', '#ff5a3a'] },
  waterslides: { ...OUT, thr: 0.93, bloom: 0.4, cloud: 0, glow: 0.6, c: ['#c8ffff', '#1ab0e0'] }, carfootball: { ...HALL, dust: 0.2, c: ['#ffd23f', '#3a9aff'] },
  pinball: { ...NEON, beam: [0.12, 0.2, 0.2, 0.2], c: ['#ffe14a', '#ff3ab0'] }, wordbomb: { ...NEON, thr: 0.7, bloom: 0.8, beam: [0.14, 0.2, 0.16, 0.2], c: ['#ffd23f', '#ff5a2a'] },
  wikirace: { win: 0.42, pane: [0.34, 0.3, 0.3, 0.42], dust: 0.5, bloom: 0.3, thr: 0.95, relief: 0.5, sun: [0.3, 1.1], sunC: [1, 0.86, 0.62], vig: 0.8, c: ['#fff4d8', '#3aa8a0'] },
  world: { ...OUT, cloud: 0.3, cell: 0.8, wind: 0.08, dust: 0.2, relief: 1, shake: 0, c: ['#ffd23f', '#ff6b4a'] },
};
for (const k in TONE) module.exports[k].tone = TONE[k];
