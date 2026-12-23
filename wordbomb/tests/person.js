// wordbomb/tests/person.js: somebody new, somebody regular and an expert, as numbers, and how they play. Used by shared/tests/play.js, which turns what they
// want into real keys (or a real mouse) with a delay (logic.js here plays many quick games with the same numbers). V: the constants of sim.js
const KINDS = { newcomer: { find: 6.5, know: 0.3, type: 2.4 }, regular: { find: 4.6, know: 0.55, type: 4 }, expert: { find: 3.1, know: 0.95, type: 6.5 } };
// somebody who knows some of the common words, needs a while to think of one and types it letter by letter
module.exports = V => ({ KINDS, bot: (o, seed) => { let turn = -1, word = '', at = 0, n = 0; const f = (M, h) => { if (!M.human) { turn = -1; return null; } if (turn !== M.passes + M.t0) { M.t0 = M.t0 || 0; if (turn === -1) { const was = M.P.ai; M.P.ai = o; M.plan(); M.P.ai = was; word = M.idea; at = h.now + M.find; n = 0; turn = M.passes + M.t0; } }
  if (word && h.now >= at) { h.type(n < word.length ? word[n] : 'Enter'); n++; at = h.now + (n > word.length ? 9 : 1 / o.type); } return null; }; f.view = true; return f; } });
