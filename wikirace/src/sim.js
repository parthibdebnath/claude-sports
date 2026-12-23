// sim.js: where articles come from, the pairs, and the race itself. No DOM, except that Wiki.page hands the text to clean() in reader.js
const STEP = 1 / 60, canon = t => { t = String(t).replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// ---------- the pocket book: everything is at hand, so the shortest way is known
const Pocket = {
  name: 'the pocket book', live: false, art: null,
  init() { if (this.art) return; this.art = new Map(); for (const l of POCKET.split('\n')) { const i = l.indexOf('|'), t = l.slice(0, i), text = l.slice(i + 1); this.art.set(t, { title: t, text, links: [...new Set([...text.matchAll(/\[([^\]=]+)(?:=[^\]]*)?\]/g)].map(m => m[1]))] }); } },
  find(t) { this.init(); const k = canon(t).toLowerCase(); for (const a of this.art.values()) if (a.title.toLowerCase() === k) return a; return null; },
  // clicks from every article to `to`
  far(to) { this.init(); const d = new Map([[to, 0]]); for (let q = [to]; q.length;) { const n = []; for (const x of q) for (const a of this.art.values()) if (!d.has(a.title) && a.links.includes(x)) { d.set(a.title, d.get(x) + 1); n.push(a.title); } q = n; } return d; },
  pair(level, r) { this.init(); const all = [...this.art.keys()], near = [2, 4, 5, 5][level], most = [3, 4, 99, 99][level]; for (;;) { const to = all[r() * all.length | 0], d = this.far(to), c = all.filter(t => d.get(t) >= near && d.get(t) <= most); if (c.length) { const from = c[r() * c.length | 0]; return { from, to, par: d.get(from) + (level < 3 ? 1 : 0) }; } } },   // on Expert par is the shortest way there is
  async about(t) { const a = this.find(t); return a && { title: a.title, blurb: a.text.replace(/\[(?:[^\]=]+=)?([^\]]+)\]/g, '$1').split('. ')[0] + '.' }; },
  async page(t) { return this.find(t); },
};
// ---------- Wikipedia, through its public API. A pair is [start, target] with titles exactly as Wikipedia has them
const PAIRS = [
  ['Pizza|Volcano', 'Penguin|Ice cream', 'Bicycle|Moon', 'Guitar|Spain', 'Tea|Dragon', 'Cat|Ancient Egypt', 'Coffee|Opera', 'Honey|Bear', 'Association football|Egypt', 'Rice|Mount Fuji', 'Lighthouse|Alexander the Great', 'Tiger|Himalayas', 'Snow|Norway', 'Bee|Ancient Greece', 'Rocket|Mars', 'Violin|Vienna'],
  ['Banana|Albert Einstein', 'Dinosaur|Piano', 'Chess|Volcano', 'Skateboarding|Julius Caesar', 'Penguin|William Shakespeare', 'Chocolate|Space Shuttle', 'Kangaroo|Opera', 'Origami|Elephant', 'Surfing|Isaac Newton', 'Kite|Chocolate', 'Bagel|Submarine', 'Sushi|Roman Empire', 'Golf|Vincent van Gogh', 'Tornado|Tea', 'Pancake|Antarctica', 'Karate|Coffee'],
  ['Toothbrush|Genghis Khan', 'Rubber duck|Great Wall of China', 'Marmalade|Black hole', 'Yo-yo|Cleopatra', 'Accordion|Tyrannosaurus', 'Crossword|Mariana Trench', 'Trampoline|Leonardo da Vinci', 'Waffle|Stonehenge', 'Umbrella|Jupiter', 'Hammock|Ludwig van Beethoven', 'Pretzel|Taj Mahal', 'Snorkeling|Wolfgang Amadeus Mozart', 'Ketchup|Giant squid', 'Hopscotch|Napoleon', 'Paper clip|Mount Everest', 'Doughnut|Neptune'],
  ['Stapler|Blue whale', 'Shoelaces|Saturn', 'Dental floss|Vikings', 'Banjo|Quokka', 'Toaster|Machu Picchu', 'Zipper|Marie Curie', 'Bubble wrap|Sahara', 'Mustard (condiment)|Halley\'s Comet', 'Ukulele|Platypus', 'Hula hoop|Johann Sebastian Bach', 'Cheesecake|Hagia Sophia', 'Tambourine|Komodo dragon', 'Lawn mower|Galileo Galilei', 'Dominoes|Aurora', 'Popcorn|Angkor Wat', 'Jigsaw puzzle|Emperor penguin'],
];
const Wiki = {
  name: 'Wikipedia', live: true, url: 'https://en.wikipedia.org/w/api.php', wait: 15000, cache: new Map(),
  pair(level, r) { const l = PAIRS[level], [from, to] = l[r() * l.length | 0].split('|'); return { from, to, par: [3, 4, 6, 5][level] }; },
  // errors carry .why: busy (too many requests), net (no answer), gone (no such article)
  async ask(o) {
    const q = new URLSearchParams(Object.assign({ format: 'json', formatversion: '2', redirects: '1', origin: '*' }, o)), c = new AbortController(), t = setTimeout(() => c.abort(), this.wait), bad = why => Object.assign(new Error(why), { why });
    try { const r = await fetch(this.url + '?' + q, { signal: c.signal, credentials: 'omit' }); if (r.status === 429 || r.status === 503) throw bad('busy'); if (!r.ok) throw bad('net'); const j = await r.json(); if (j.error) throw bad(/missing|invalid|notitle/.test(j.error.code) ? 'gone' : /limit|lag/.test(j.error.code) ? 'busy' : 'net'); return j; } catch (e) { throw e.why ? e : bad('net'); } finally { clearTimeout(t); }
  },
  async about(t) { const j = await this.ask({ action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '1', titles: canon(t) }), p = j.query && j.query.pages && j.query.pages[0]; return !p || p.missing || p.invalid ? null : { title: p.title, blurb: (p.extract || '').trim() }; },
  // an article is asked for once. The last 40 stay in memory, so going back and the next player's start cost nothing
  async page(t) { t = canon(t); const C = this.cache; if (C.has(t)) return C.get(t); let j; try { j = await this.ask({ action: 'parse', page: t, prop: 'text', disableeditsection: '1', disabletoc: '1', disablelimitreport: '1' }); } catch (e) { if (e.why === 'gone') return null; throw e; } if (!j.parse) return null; const a = { title: j.parse.title, html: j.parse.text }; C.set(t, a); C.set(a.title, a); while (C.size > 40) C.delete(C.keys().next().value); return a; },
};
const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert'];
// ---------- the race. Phases: load, brief (the next player's card), race, found, error, over. Time stands still while an article is on its way
class Match {
  // o: { people, book (Wiki or Pocket), level, fast: the fastest wins, not the fewest clicks, seed, cpu: how many CPU players }
  constructor(o) {
    this.book = o.book || Pocket; this.level = o.level || 0; this.fast = !!o.fast; this.rnd = rng(o.seed || 1); this.people = o.people || 0; this.ev = []; this.t = 0; this.pl = Array.from({ length: this.people || o.cpu || 2 }, (_, i) => ({ i, human: i < this.people, clicks: 0, t: 0, path: [], hist: [], done: false, gave: false }));
    this.ctl = this.people ? [{ n: 1, team: 0, in: typeof newIn === 'function' ? newIn() : {} }] : []; this.turn = 0; this.waiting = false; this.page = null; this.next = 0; this.seen = []; this.go('load'); this.deal();
  }
  get P() { return this.pl[this.turn]; }
  get score() { return this.pl.map(p => p.clicks); }
  get parTime() { return this.pair.par * (this.book.live ? 35 : 20); }
  emit(k, o) { this.ev.push(Object.assign({ k }, o)); }
  go(p) { this.phase = p; this.pt = 0; this.emit('phase', { p }); }
  // a new pair, not one this match has shown already
  deal() { let n = 0; do this.pair = this.book.pair(this.level, this.rnd); while (this.seen.includes(this.pair.from) && n++ < 9); this.seen.push(this.pair.from); return this.fetchPair(); }
  own(from, to) { this.pair = { from: canon(from), to: canon(to), par: 4, own: true }; return this.fetchPair(); }
  // looks both articles up. A redirect gives the real title, which is what a click has to reach
  async fetchPair() {
    const p = this.pair, id = this.ask = (this.ask || 0) + 1; this.go('load'); this.why = ''; this.bad = '';
    try { const [to, first] = await Promise.all([this.book.about(p.to), this.book.page(p.from)]); if (id !== this.ask) return; if (!to || !first) { this.bad = to ? p.from : p.to; this.why = 'gone'; return this.go('error'); } if (to.title === first.title) { this.why = 'same'; return this.go('error'); } p.to = to.title; p.blurb = to.blurb; p.from = first.title; p.first = first; if (p.own && !this.book.live) { const d = Pocket.far(p.to).get(p.from); if (d) p.par = d + 1; } this.go('brief'); }
    catch (e) { if (id !== this.ask) return; this.why = e.why || 'net'; this.go('error'); }
  }
  start() { if (this.phase !== 'brief') return; const P = this.P; P.path = [this.pair.from]; P.hist = [this.pair.first]; this.page = this.pair.first; this.miss = ''; this.go('race'); this.emit('page', { a: this.page }); }
  // a click on a link
  async open(t) {
    if (this.phase !== 'race' || this.waiting) return; const P = this.P; this.waiting = true; this.miss = ''; this.heading = canon(t); this.emit('open', { t: this.heading }); let a = null, why = ''; try { a = await this.book.page(t); } catch (e) { why = e.why || 'net'; }
    if (this.phase !== 'race' || this.P !== P) return; this.waiting = false; if (!a) { this.miss = why || 'gone'; this.emit('miss', { why: this.miss, t: this.heading }); return; } P.clicks++; P.hist.push(a); this.show(a);
  }
  show(a) { const P = this.P; this.page = a; P.path.push(a.title); this.emit('page', { a }); if (a.title === this.pair.to) { P.done = true; this.go('found'); this.emit('found', { i: P.i }); } }
  // back to the article before: it counts as a click
  back() { const P = this.P; if (this.phase !== 'race' || this.waiting || P.hist.length < 2) return false; P.hist.pop(); P.clicks++; this.miss = ''; this.show(P.hist[P.hist.length - 1]); return true; }
  giveUp() { if (this.phase !== 'race') return; this.waiting = false; this.P.gave = true; this.go('found'); }
  onward() { if (this.phase !== 'found') return; this.page = null; if (this.turn + 1 < this.pl.length) { this.turn++; this.go('brief'); } else this.go('over'); }
  tick() { this.t += STEP; this.pt += STEP; if (this.phase === 'race' && !this.waiting) this.P.t += STEP; if (!this.people) this.cpu(); }
  // the best first: those who arrived, then by clicks or time, the other one settling a draw
  rank() { const a = this.fast ? 't' : 'clicks', b = this.fast ? 'clicks' : 't'; return this.pl.slice().sort((p, q) => q.done - p.done || (p.done ? p[a] - q[a] || p[b] - q[b] : 0) || p.i - q.i); }
  par(P) { return P.done && (this.fast ? P.t <= this.parTime : P.clicks <= this.pair.par); }
  // CPU players (Watch) walk the pocket book: mostly towards the target, with a wrong turn now and then
  cpu() { if (this.phase === 'brief' && this.pt > 2.2) this.start(); else if (this.phase === 'found' && this.pt > 3) this.onward(); else if (this.phase === 'race' && !this.waiting) { if (this.aimed !== this.page) { this.aimed = this.page; this.next = this.P.t + 2.4 + this.rnd() * 1.6; const d = Pocket.far(this.pair.to), l = this.page.links, best = Math.min(...l.map(t => d.get(t))); this.aim = this.rnd() < 0.22 && best > 0 ? l[this.rnd() * l.length | 0] : l.find(t => d.get(t) === best); this.emit('aim', { t: this.aim }); } else if (this.P.t > this.next) this.open(this.aim); } }
}
