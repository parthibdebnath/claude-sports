// waterslides/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay (logic.js here plays many quick matches with the same numbers). V: the constants of sim.js
const KINDS = { newcomer: { err: 0.62, gain: 4.5, use: 0.3, miss: 0.6, start: 0.2, shove: 0.1 }, regular: { err: 0.32, gain: 7, use: 0.65, miss: 0.25, start: 0.5, shove: 0.4 }, expert: { err: 0.16, gain: 10, use: 0.95, miss: 0.08, start: 0.9, shove: 0.8 } };
// the CPU's own eyes and plans, with a person's numbers
module.exports = V => ({ KINDS, bot: o => M => { const c = M.ctl[0], P = c.cur, l = M.levels[P.team]; M.levels[P.team] = o; Object.assign(c.in, M.think(P)); M.levels[P.team] = l; } });
