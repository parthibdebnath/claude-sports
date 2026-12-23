// shared/looks.js: how each game is lit (shared/post.js) and the two colours of its name (shared/ui.css). shared/pack.js puts one entry into each page
// Left out means the default in post.js. sun: [x, y] of the light, 0 to 1 from the bottom left. ray: shafts from it. beam: [strength, speed, swing, width]
// of four spotlights in the roof. gloss: [top, bottom, strength, step] a floor between two heights of the picture that mirrors bright things above it
const OUT = { ray: 0.3, cloud: 0.2, dust: 0.25, bloom: 0.5, thr: 0.86, sun: [0.86, 1.1], sunC: [1, 0.86, 0.58], relief: 0.9 };
const HALL = { beam: [0.34, 0.25, 0.16, 0.2], dust: 0.3, bloom: 0.75, thr: 0.76, sun: [0.7, 1.15], sunC: [1, 0.86, 0.66], relief: 0.85, vig: 1 };
const ICE = { sat: 1.12, thr: 0.95, bloom: 0.4, lo: [0.88, 0.92, 1.12], hi: [0.99, 1, 1.02], con: 0.35, gloss: [0.24, 1, 0.22, 0.05], vig: 0.95 };
const NEON = { bloom: 1.05, thr: 0.62, relief: 0.8, lo: [0.9, 0.84, 1.16], sat: 1.16, vig: 1.05, dust: 0.35, sunC: [0.8, 0.7, 1] };
module.exports = {
  'sevens-rush': { ...OUT, c: ['#fff27a', '#ff7a3a'] }, bowling: { ...NEON, bloom: 0.85, gloss: [0.42, 1, 0.34, 0.05], c: ['#ff9af0', '#e02ad0'] },
  courts: { ...OUT, ray: 0.26, c: ['#ffe14a', '#ff4a8a'] }, tennis: { c: ['#f4ff6a', '#4ac83a'] }, badminton: { c: ['#ffd0f0', '#ff4a8a'] },
  golf: { ...OUT, ray: 0.34, c: ['#e8ffb0', '#2ad07a'] }, racing: { ...OUT, ray: 0.24, cloud: 0.26, c: ['#ffd23f', '#ff4a2a'] },
  airhockey: { ...NEON, thr: 0.9, bloom: 0.8, gloss: [0.1, 0.9, 0.16, 0.05], c: ['#8affff', '#ff3ad0'] }, discgolf: { ...OUT, ray: 0.5, cloud: 0.24, dust: 0.5, c: ['#fff6d0', '#ff8a2a'] },
  bumper: { ...NEON, thr: 0.8, bloom: 0.75, c: ['#ffe14a', '#ff3a6a'] }, chess: { ray: 0.36, dust: 0.45, bloom: 0.35, thr: 0.9, sun: [0.95, 1.1], sunC: [1, 0.8, 0.5], relief: 0.6, vig: 1.0, con: 0.15, c: ['#fff0c8', '#e09a3a'] },
  volleyball: { ...OUT, ray: 0.3, cloud: 0.12, thr: 0.9, bloom: 0.42, c: ['#ffe14a', '#ff7a4a'] }, icehockey: { ...HALL, ...ICE, c: ['#e0f6ff', '#3a9aff'] },
  football: { ...HALL, sun: [0.5, 1.2], dust: 0.15, c: ['#ffd8a0', '#e0502a'] }, frisbee: { ...OUT, cloud: 0.26, c: ['#f4ffb0', '#3ab86a'] },
  basketball: { ...HALL, gloss: [0.3, 0.9, 0.2, 0.05], con: 0.18, c: ['#ffd23f', '#ff6a2a'] }, pool: { beam: [0.2, 0.1, 0.05, 0.3], bloom: 0.7, thr: 0.74, relief: 1.1, dust: 0.4, vig: 1.3, sunC: [1, 0.82, 0.55], c: ['#b8ffd8', '#1aa88a'] },
  tabletennis: { ...HALL, gloss: [0.3, 1, 0.24, 0.05], c: ['#ffd23f', '#ff4a4a'] }, curling: { ...HALL, ...ICE, c: ['#ffe0d0', '#ff5a4a'] },
  sumo: { ...HALL, beam: [0.42, 0.2, 0.1, 0.24], dust: 0.6, c: ['#ffe8b0', '#e04a3a'] }, dodgeball: { ...HALL, beam: [0.22, 0.3, 0.2, 0.2], ray: 0.2, c: ['#ffd23f', '#ff4a5a'] },
  skiing: { ...OUT, ...ICE, gloss: [0, 0, 0, 0], ray: 0.34, cloud: 0.14, thr: 0.985, bloom: 0.3, hi: [1.01, 1, 0.98], c: ['#ffffff', '#3ab0ff'] }, athletics: { ...OUT, c: ['#ffd23f', '#ff5a3a'] },
  waterslides: { ...OUT, thr: 0.93, bloom: 0.4, cloud: 0.1, c: ['#c8ffff', '#1ab0e0'] }, carfootball: { ...HALL, dust: 0.2, c: ['#ffd23f', '#3a9aff'] },
  pinball: { ...NEON, beam: [0.12, 0.2, 0.2, 0.2], c: ['#ffe14a', '#ff3ab0'] }, wordbomb: { ...NEON, thr: 0.7, bloom: 0.8, beam: [0.14, 0.2, 0.16, 0.2], c: ['#ffd23f', '#ff5a2a'] },
  wikirace: { ray: 0.4, dust: 0.5, bloom: 0.3, thr: 0.95, relief: 0.5, sun: [0.3, 1.1], sunC: [1, 0.86, 0.62], vig: 0.8, c: ['#fff4d8', '#3aa8a0'] },
  world: { ...OUT, ray: 0.32, cloud: 0.2, dust: 0.35, relief: 1, shake: 0, c: ['#ffd23f', '#ff6b4a'] },
};
