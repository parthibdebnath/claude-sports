// carfootball/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay (logic.js here plays many quick matches with the same numbers). V: the constants of sim.js
const KINDS = { newcomer: { see: 0.45, err: 2.4, lead: 0.3, use: 0.2, jump: 0.05, top: 0.85 }, regular: { see: 0.28, err: 1.2, lead: 0.7, use: 0.5, jump: 0.35, top: 1 }, expert: { see: 0.16, err: 0.5, lead: 1, use: 0.95, jump: 0.9, top: 1 } };
// the CPU's own eyes and plans, with a person's numbers
module.exports = V => ({ KINDS, bot: o => M => { const c = M.ctl[0], P = c.cur, l = M.levels[P.team]; M.levels[P.team] = o; Object.assign(c.in, M.think(P)); M.levels[P.team] = l; } });
