// pinball/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay (logic.js here plays many quick games with the same numbers). V: the constants of sim.js
const LIST = [['newcomer', { err: 0.8, miss: 0.6, nudge: 0 }], ['regular', { err: 0.45, miss: 0.35, nudge: 0.1 }], ['expert', { err: 0.24, miss: 0.17, nudge: 0.5, aim: true }]], KINDS = Object.fromEntries(LIST);
module.exports = V => ({ KINDS, LIST, bot: o => M => { const was = M.ai; M.ai = o; const I = M.think(); M.ai = was; Object.assign(M.ctl[0].in, I); } });
