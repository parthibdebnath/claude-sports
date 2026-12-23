// athletics/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay (logic.js here plays many quick matches with the same numbers). V: the constants of sim.js
const KINDS = { newcomer: { beat: 0.115, skip: 0.13, jump: 0.85, ang: 15, react: 0.42 }, regular: { beat: 0.07, skip: 0.05, jump: 0.5, ang: 8.5, react: 0.28 }, expert: { beat: 0.042, skip: 0.015, jump: 0.26, ang: 4.5, react: 0.2 } };
// the CPU's own eyes and plans, with a person's numbers
module.exports = V => ({ KINDS, bot: o => M => { const c = M.ctl[0], P = c.cur, l = M.levels[P.team]; M.levels[P.team] = o; Object.assign(c.in, M.think(P)); M.levels[P.team] = l; } });
