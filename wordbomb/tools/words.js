// wordbomb/tools/words.js: makes src/words.js, the packed word list, from the SCOWL lists in the npm package wordlist-english (1.2.1).
// Only needed to change the list. Fetch the package into a folder of its own (npm pack wordlist-english, then unpack it) and run
//   node tools/words.js PATH/TO/package
// Words of 3 to 15 letters, SCOWL sizes 10 to 60, every spelling (American, British, Canadian, Australian). Sizes 10 and 20 are marked as
// common: the CPU and the hints use only those, without the ones in SKIP
const fs = require('fs'), path = require('path'), zlib = require('zlib'), all = require(path.resolve(process.argv[2])), full = new Set(), common = new Set();
const SKIP = /sex|rape|porn|bastard|damn|crap$|^arse|suicid|murder|^kill|slave|negro/;
for (const k in all) { const m = k.match(/^english\/(?:\w+\/)?(\d+)$/); if (m && +m[1] <= 60) for (const w of all[k]) if (/^[a-z]{3,15}$/.test(w)) { full.add(w); if (+m[1] <= 20 && !SKIP.test(w)) common.add(w); } }
const list = [...full].sort(); let prev = '', raw = ''; for (const w of list) { let i = 0; while (i < prev.length && prev[i] === w[i]) i++; raw += String.fromCharCode((common.has(w) ? 65 : 48) + Math.min(i, 15)) + w.slice(i); prev = w; }
// letter groups that many words hold, in three grades. n: words in the whole list, c: common ones
const n = {}, c = {}; for (const w of list) { const seen = new Set(); for (const l of [2, 3]) for (let i = 0; i + l <= w.length; i++) seen.add(w.slice(i, i + l)); for (const s of seen) { n[s] = (n[s] || 0) + 1; if (common.has(w)) c[s] = (c[s] || 0) + 1; } }
const G = [[], [], []]; for (const s in n) { const l = s.length, a = n[s], b = c[s] || 0; if (l === 2 ? a >= 3500 && b >= 450 : a >= 1100 && b >= 130) G[0].push(s); else if (l === 2 ? a >= 900 && b >= 120 : a >= 380 && b >= 45) G[1].push(s); else if (a >= 130 && b >= 16) G[2].push(s); }
const z = zlib.deflateRawSync(raw, { level: 9 }).toString('base64');
fs.writeFileSync(path.join(__dirname, '../src/words.js'), `// words.js: made by tools/words.js, do not edit. ${list.length} English words from SCOWL (http://wordlist.aspell.net), ${common.size} of them marked common.
// Copyright 2000-2016 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word lists, the associated scripts, the
// output created from the scripts, and its documentation for any purpose is hereby granted without fee, provided that the above copyright
// notice appears in all copies and that both that copyright notice and this permission notice appear in supporting documentation. Kevin
// Atkinson makes no representations about the suitability of this array for any purpose. It is provided "as is" without express or implied
// warranty. The other notices are in wordbomb/WORDS-LICENSE.txt
// Each word is one character for how many letters it shares with the word before (from '0', or from 'A' if common), then the rest. Deflated
const GRADES = [${G.map(g => `'${g.sort().join(' ')}'`).join(', ')}];
const PACKED = '${z}';
`); console.log(list.length, 'words,', common.size, 'common, groups', G.map(g => g.length).join('/'), z.length, 'characters'); G.forEach(g => console.log(g.filter((_, i) => i % Math.ceil(g.length / 24) === 0).join(' ')));
