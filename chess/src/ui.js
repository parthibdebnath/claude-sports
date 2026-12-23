// ui.js: the game (turns, the CPU off the main thread, take-backs, hints, the saved game), pointer and key control, menus, the loop and boot

const FROM_RESORT = !!window.RESORT;   // set by the copy in site/ (resort/build.js)
const Eng = makeEngine();
// o: what the CPU's search gets (engine.js think()). Easy looks one move ahead with captures and picks loosely,
// Medium three moves with a little scatter, Hard thinks for 1.2 s with no scatter, Expert for 4.5 s
const LEVELS = [
  { name: 'Easy', cpu: 'Pip', o: { depth: 1, noise: 150 } },
  { name: 'Medium', cpu: 'Marlowe', o: { depth: 3, noise: 25 } },
  { name: 'Hard', cpu: 'Duchess', o: { ms: 1200 } },
  { name: 'Expert', cpu: 'Sable', o: { ms: 4500 } },
];
const SIDES = ['White', 'Black', 'Random'];
const MODES = ['Against the CPU', 'Two players'];
const HINT_O = { ms: 700 };
const ANIM_T = 0.2, CPU_ANIM_T = 0.3, HAND_T = 1.0, CPU_MIN_T = 0.6;   // seconds: a person's move, the CPU's seen from above, the CPU's made by hand, and how long the CPU waits at least
const START_COUNT = [0, 8, 2, 2, 2, 1, 1];
const RESULTS = {
  mate: 'Checkmate', stalemate: 'Stalemate', fifty: 'Fifty moves without a capture or a pawn move', repetition: 'The same position three times',
  material: 'Not enough pieces left to mate', resign: 'Resigned',
};

// ---------- the CPU thinks in a Web Worker made from the engine's own source, so the page never stalls.
// Where a worker cannot start, it thinks on the page for at most 400 ms
const WORKER_TAIL = '\nconst E = makeEngine(); self.onmessage = e => { const d = e.data; self.postMessage({ id: d.id, res: E.think(d.fen, d.hist, d.o) }); };';
const Brain = {
  w: null, id: 0, cb: null, failed: false, busy: false,
  start() {
    if (this.w || this.failed) return;
    try {
      const url = URL.createObjectURL(new Blob([makeEngine.toString() + WORKER_TAIL], { type: 'text/javascript' }));
      this.w = new Worker(url);
      this.w.onmessage = e => { if (e.data.id === this.id) this.done(e.data.res); };
      this.w.onerror = e => { e.preventDefault && e.preventDefault(); this.failed = true; this.w = null; if (this.job) this.local(this.job); };
    } catch (e) { this.failed = true; this.w = null; }
  },
  // fen, the keys of the earlier positions (for repetitions), the search options, and what to do with {move, score, ...}
  ask(fen, prev, o, cb) {
    this.cancel(); this.id++; this.cb = cb; this.busy = true;
    const job = this.job = { id: this.id, fen, hist: prev, o };
    this.start();
    if (this.w) this.w.postMessage(job); else this.local(job);
  },
  local(job) {
    setTimeout(() => { if (job.id !== this.id) return; this.done(Eng.think(job.fen, job.hist, Object.assign({}, job.o, { ms: Math.min(job.o.ms || 400, 400) }))); }, 30);
  },
  done(res) { const f = this.cb; this.cb = null; this.busy = false; this.job = null; if (f) f(res); View.dirty = true; Loop.poke(); },
  // a search still running is stopped by ending the worker. The next ask starts a fresh one
  cancel() { this.id++; this.cb = null; this.job = null; if (this.busy && this.w) { this.w.terminate(); this.w = null; } this.busy = false; },
};

// ---------- the game
const Game = {
  live: false, mode: 0, level: 1, human: 0, pos: Eng.fromFen(Eng.START), moves: [], legal: [], last: 0, sel: -1, targets: [],
  cursor: 20, cursorOn: false, drag: null, anim: null, hintMove: 0, hinting: false, over: null, checkSq: -1, thinking: false, promo: null, wait: 0,
  // o: {mode 0 CPU or 1 two players, level, human (0 White, 1 Black)}, ucis: moves to replay (a saved game)
  start(o, ucis = []) {
    Brain.cancel();
    this.mode = o.mode; this.level = o.level; this.human = o.human; this.live = true; this.over = null;
    this.rebuild(ucis); this.cursor = this.human ? 100 : 20; this.cursorOn = false;   // e7 or e2
    this.save(); this.refresh(); this.next();
  },
  idle() { Brain.cancel(); this.live = false; this.over = null; this.pos = Eng.fromFen(Eng.START); this.moves = []; this.last = 0; this.sel = -1; this.anim = null; this.drag = null; this.hintMove = 0; this.thinking = false; this.refresh(); },
  // replays a list of moves from the start (a saved game, a take-back). Stops at the first move that is not legal
  rebuild(ucis) {
    this.pos = Eng.fromFen(Eng.START); this.moves = []; this.last = 0;
    for (const u of ucis) {
      const legal = this.pos.legal(), m = legal.find(x => Eng.uci(x) === u); if (!m) break;
      this.moves.push({ m, uci: u, san: Eng.san(this.pos, m, legal) }); this.pos.make(m); this.last = m;
    }
    this.sel = -1; this.targets = []; this.anim = null; this.drag = null; this.hintMove = 0; this.thinking = false; this.promo = null;
  },
  refresh() {
    const p = this.pos; this.legal = p.legal(); this.checkSq = p.inCheck() ? p.k[p.side] : -1;
    View.flip = this.mode === 0 ? this.human === 1 : !!(SETTINGS.turn && p.side === 1 && this.live);
    View.dirty = true;
  },
  // whether a person moves now (not the CPU, not over, not mid-slide)
  myTurn() { return this.live && !this.over && !this.anim && (this.mode === 1 || this.pos.side === this.human); },
  cpuTurn() { return this.live && !this.over && this.mode === 0 && this.pos.side !== this.human; },
  next() {
    const st = Eng.status(this.pos);
    if (st !== 'play') { this.end(st); return; }
    if (this.cpuTurn()) this.askCpu();
  },
  askCpu() {
    this.thinking = true; View.dirty = true; const t0 = performance.now(), p = this.pos;
    Brain.ask(p.fen(), p.hist1.map((h, i) => [h, p.hist2[i]]), LEVELS[this.level].o, r => {
      const go = () => { this.thinking = false; const m = r && Eng.fromUci(this.pos, r.move); if (m && this.cpuTurn()) this.play(m, flat() ? CPU_ANIM_T : HAND_T, !flat()); };
      const left = CPU_MIN_T * 1000 - (performance.now() - t0);
      if (left > 0) { const id = Brain.id; setTimeout(() => { if (id === Brain.id) { go(); View.dirty = true; Loop.poke(); } }, left); } else go();
    });
  },
  // the one place a move is made
  play(m, dur = ANIM_T, hand = false) {
    const p = this.pos, fl = Eng.mFlags(m), san = Eng.san(p, m, this.legal), cast = fl & Eng.F_CASTLE; this.settle();
    this.anim = slide(p, m, dur, hand);
    p.make(m); this.moves.push({ m, uci: Eng.uci(m), san }); this.last = m;
    this.sel = -1; this.targets = []; this.hintMove = 0; this.drag = null; this.promo = null;
    // heard when the piece comes down
    this.snd = () => { if (san.endsWith('+') || san.endsWith('#')) Sfx.check(); if (fl & Eng.F_CAP) Sfx.take(); else if (cast) Sfx.castle(); else Sfx.place(); };
    this.refresh(); this.save(); this.next();
  },
  // a piece on its way is there at once
  settle() { this.anim = null; if (this.snd) { const f = this.snd; this.snd = null; f(); } },
  // a person points at a square: pick up a piece of the side to move, or put the picked piece down
  pick(s) {
    if (!this.myTurn() || s < 0) return;
    const p = this.pos, pc = p.b[s];
    if (this.sel >= 0) {
      const ms = this.targets.filter(m => Eng.mTo(m) === s);
      if (ms.length > 1) { this.promo = { moves: ms }; UI.show('promo'); return; }
      if (ms.length === 1) { this.play(ms[0]); return; }
      if (s === this.sel) { this.sel = -1; this.targets = []; View.dirty = true; return; }
    }
    if (pc && (pc >> 3) === p.side) {
      const ts = this.legal.filter(m => Eng.mFrom(m) === s);
      if (!ts.length) { Sfx.nope(); this.sel = -1; this.targets = []; View.dirty = true; return; }
      this.sel = s; this.targets = ts; Sfx.blip(1.1); View.dirty = true; return;
    }
    if (this.sel >= 0) Sfx.nope();
    this.sel = -1; this.targets = []; View.dirty = true;
  },
  drop() { this.sel = -1; this.targets = []; this.drag = null; View.dirty = true; },
  // take back: against the CPU, back to your last turn (your move and its reply). Two players: one move
  canUndo() {
    if (!this.live || !this.moves.length) return false;
    return this.mode === 1 || this.moves.length > (this.human === 1 ? 1 : 0);
  },
  undo() {
    if (!this.canUndo()) { Sfx.nope(); return; }
    Brain.cancel();
    const u = this.moves.map(x => x.uci);
    if (this.mode === 1) u.pop();
    else { do u.pop(); while (u.length && (u.length % 2 === 0 ? 0 : 1) !== this.human); }
    this.over = null; this.rebuild(u); Sfx.blip(0.8); this.refresh(); this.save(); this.next();
  },
  // a hint: the move a strong player would make, shown as an arrow
  hint() {
    if (!this.myTurn() || this.hinting) return;
    this.hinting = true; View.dirty = true; const p = this.pos, key = this.moves.length;
    Brain.ask(p.fen(), p.hist1.map((h, i) => [h, p.hist2[i]]), HINT_O, r => {
      this.hinting = false;
      if (r && this.moves.length === key && this.myTurn()) { this.hintMove = Eng.fromUci(this.pos, r.move); Sfx.blip(1.3); }
    });
  },
  resign() { if (!this.live || this.over) return; Brain.cancel(); this.thinking = this.hinting = false; this.end('resign', this.mode === 0 ? this.human : this.pos.side); },
  // the game is over. loser: the side that was mated or resigned. Draws have none
  end(kind, loser) {
    if (kind === 'mate') loser = this.pos.side;
    const winner = kind === 'mate' || kind === 'resign' ? loser ^ 1 : -1;
    this.over = { kind, winner }; this.fall = 0; this.thinking = false; this.sel = -1; this.targets = [];
    ST.save('game', null);
    if (this.mode === 0) {
      const st = load('stats', LEVELS.map(() => [0, 0, 0])), r = st[this.level] || (st[this.level] = [0, 0, 0]);
      if (winner === this.human) r[0]++; else if (winner < 0) r[1]++; else r[2]++;
      save('stats', st);
    }
    if (winner < 0) Sfx.draw(); else if (this.mode === 1 || winner === this.human) Sfx.win(); else Sfx.lose();
    View.dirty = true;
    UI.resultSoon();
  },
  save() { if (this.live && !this.over) save('game', { mode: this.mode, level: this.level, human: this.human, uci: this.moves.map(x => x.uci) }); },
  update(dt) {
    const a = this.anim; if (a) { a.t += dt; View.dirty = true; if (this.snd && a.t >= a.dur * (a.hand ? CARRY[1] : 0.9)) { const f = this.snd; this.snd = null; f(); } if (a.t >= a.dur) this.anim = null; } if (this.over && this.fall < 9) this.fall += dt;
  },
  // card 0 is at the bottom of the board, card 1 at the top
  cardColour(i) { const bottom = View.flip ? 1 : 0; return i === 0 ? bottom : bottom ^ 1; },
  cardInfo(col) {
    const p = this.pos, other = col ^ 1, n = [0, 0, 0, 0, 0, 0, 0];
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.b[s] && (p.b[s] >> 3) === other) n[p.b[s] & 7]++;
    const taken = [];
    for (const t of [5, 4, 3, 2, 1]) for (let k = n[t]; k < START_COUNT[t]; k++) taken.push(t | (other ? 8 : 0));
    const mat = Eng.material(p), lead = mat[col] - mat[other];
    const name = this.mode === 1 ? (col ? 'Black' : 'White') : col === this.human ? 'You' : `${LEVELS[this.level].cpu} · ${LEVELS[this.level].name}`;
    let chip = '', chipCol = '';
    if (!this.live) chip = '';
    else if (this.over) { if (this.over.winner === col) chip = 'Winner'; else if (this.over.winner < 0) chip = 'Draw'; }
    else if (p.side === col) {
      if (this.thinking) chip = 'Thinking…';
      else if (this.hinting) chip = 'Finding a hint…';
      else if (this.checkSq >= 0) { chip = 'Check!'; chipCol = ROSE; }
      else chip = this.mode === 0 ? 'Your move' : 'To move';
    }
    return { name, taken, lead, chip, chipCol };
  },
};

// ---------- pointer: tap a piece and then a square, or drag it there
const Ptr = {
  id: -1,
  init() {
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.move(e));
    cv.addEventListener('pointerup', e => this.up(e)); cv.addEventListener('pointercancel', e => { if (e.pointerId === this.id) { this.id = -1; Game.drag = null; View.dirty = true; } });
  },
  down(e) {
    Sfx.unlock();
    if (!UI.screen && Game.anim) { Game.settle(); View.dirty = true; }   // a press while a piece slides puts it down at once, so that quick players lose no click
    if (UI.screen || !Game.myTurn() || this.id >= 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    Input.last = e.pointerType === 'mouse' ? 'mouse' : 'touch'; Game.cursorOn = false;
    const s = sqAt(e.clientX, e.clientY); if (s < 0) { if (Game.sel >= 0) Game.drop(); return; }
    const wasSel = Game.sel, pc = Game.pos.b[s];
    // a piece of the side to move can be dragged. Pressing the picked piece again lets go of it on release, unless it was dragged
    if (pc && (pc >> 3) === Game.pos.side && s !== wasSel) { Game.pick(s); if (Game.sel === s) this.grab(e, s, false); }
    else if (s === wasSel) this.grab(e, s, true);
    else Game.pick(s);
    View.dirty = true;
  },
  grab(e, s, again) { this.id = e.pointerId; Game.drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false, again }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } },
  move(e) {
    const d = Game.drag; if (!d || e.pointerId !== this.id) return;
    d.x = e.clientX; d.y = e.clientY; if (!d.on && Math.hypot(d.x - d.sx, d.y - d.sy) > Math.max(6, L.q * 0.15)) d.on = true;
    View.dirty = true;
  },
  up(e) {
    if (e.pointerId !== this.id) return;
    const d = Game.drag; this.id = -1; Game.drag = null; View.dirty = true;
    if (!d) return;
    const s = sqAt(e.clientX, e.clientY, d.on);
    if (d.on) { if (s >= 0 && s !== Game.sel) Game.pick(s); }
    else if (d.again) Game.drop();
  },
};

// ---------- keyboard and gamepad: a cursor square
function keyControl() {
  const I = Input, dirs = [['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1]];
  for (const [a, dx, dy] of dirs) {
    if (!I.rep(a)) continue;
    if (!Game.cursorOn) { Game.cursorOn = true; if (Game.sel >= 0) Game.cursor = Game.sel; View.dirty = true; continue; }
    const k = View.flip ? -1 : 1, f = clamp((Game.cursor & 7) + dx * k, 0, 7), r = clamp((Game.cursor >> 4) + dy * k, 0, 7);
    Game.cursor = r * 16 + f; View.dirty = true; Sfx.blip(0.7);
  }
  if (I.pr('act')) { if (!Game.cursorOn) { Game.cursorOn = true; View.dirty = true; } else Game.pick(Game.cursor); }
  if (I.pr('back') && Game.sel >= 0) { Game.drop(); Sfx.blip(0.8); }
  if (I.pr('undo')) Game.undo();
  if (I.pr('hint')) Game.hint();
}

// ---------- menus
const UI = {
  screen: 'title', paused: false, el: null, sel: 0,
  setup: (() => {
    const s = Object.assign({ mode: 0, level: 0, side: 0 }, load('setup', {}));
    s.mode = clamp(s.mode | 0, 0, 1); s.level = clamp(s.level | 0, 0, 3); s.side = clamp(s.side | 0, 0, 2); return s;
  })(),
  init() {
    this.el = document.getElementById('menu'); this.el.addEventListener('click', e => this.click(e)); this.show('title');
    document.getElementById('pause').addEventListener('click', () => { Sfx.unlock(); this.pause(); });
    document.getElementById('undo').addEventListener('click', () => { Sfx.unlock(); Game.undo(); });
    document.getElementById('hint').addEventListener('click', () => { Sfx.unlock(); Game.hint(); });
  },
  show(name) {
    this.screen = name; this.sel = 0; View.dirty = true;
    if (!name) { this.el.hidden = true; this.el.innerHTML = ''; this.tools(); return; }
    this.el.hidden = false; this.el.className = 'menu ' + name; this.el.innerHTML = this['render_' + name](); this.focus();
    if (name === 'promo') this.paintPromo();
    this.tools();
  },
  // the pause button and the Undo and Hint buttons show only during a game with no menu up
  tools() {
    const on = !this.screen && Game.live, t = document.getElementById('tools');
    document.getElementById('pause').hidden = !on; t.hidden = !on || !!Game.over;
    if (on) {
      t.style.left = L.tools.x + 'px'; t.style.top = L.tools.y + 'px';
      document.getElementById('undo').disabled = !Game.canUndo();
      document.getElementById('hint').disabled = !Game.myTurn() || Game.hinting;
    }
  },
  items() { return [...this.el.querySelectorAll('[data-i]')]; },
  focus() { const it = this.items(); it.forEach((e, i) => e.classList.toggle('on', i === this.sel)); },
  click(e) {
    Sfx.unlock();
    const lr = e.target.closest('[data-lr]'), row = e.target.closest('[data-k]'), b = e.target.closest('[data-act]');
    if (lr && row) { this.ch(row.dataset.k, +lr.dataset.lr); return; }
    if (row) { this.ch(row.dataset.k, 1); return; }
    if (b) this['act_' + b.dataset.act](b);
  },
  ch(k, d) {
    Sfx.blip(0.9);
    const s = this.setup;
    if (k === 'mode') s.mode = (s.mode + 1) % 2;
    else if (k === 'level') s.level = (s.level + d + 4) % 4;
    else if (k === 'side') s.side = (s.side + d + 3) % 3;
    else if (k === 'sound') { SETTINGS.sound = SETTINGS.sound ? 0 : 1; Sfx.setOn(SETTINGS.sound); }
    else if (k === 'view') { SETTINGS.view = SETTINGS.view ? 0 : 1; layout(); }
    else if (k === 'dots' || k === 'coords' || k === 'turn') SETTINGS[k] = SETTINGS[k] ? 0 : 1;
    else if (k === 'theme') SETTINGS.theme = (SETTINGS.theme + d + THEMES.length) % THEMES.length;
    if (k === 'mode' || k === 'level' || k === 'side') save('setup', s); else { saveSettings(); Game.refresh(); }
    const sel = this.sel; this.el.innerHTML = this['render_' + this.screen](); this.sel = Math.min(sel, this.items().length - 1); this.focus();
  },
  // menu navigation by keyboard and gamepad (one poll per frame, done in frame())
  nav() {
    const it = this.items(); if (!it.length) return;
    const I = Input, grid = this.screen === 'promo';
    if (I.rep(grid ? 'right' : 'down')) { this.sel = (this.sel + 1) % it.length; this.focus(); Sfx.blip(0.8); }
    if (I.rep(grid ? 'left' : 'up')) { this.sel = (this.sel - 1 + it.length) % it.length; this.focus(); Sfx.blip(0.8); }
    const cur = it[this.sel];
    if (!grid && cur && cur.dataset.k && (I.pr('left') || I.pr('right'))) this.ch(cur.dataset.k, I.pr('left') ? -1 : 1);
    if (I.pr('act') && cur) { Sfx.unlock(); if (cur.dataset.k) this.ch(cur.dataset.k, 1); else if (cur.dataset.act) this['act_' + cur.dataset.act](cur); }
    if ((I.pr('back') || I.pr('pause')) && this['back_' + this.screen]) this['back_' + this.screen]();
  },
  render_title() {
    return `<div class="title-wrap"><h1 class="logo"><span>Chess</span></h1>
      <p class="tag">A game among the palms, against a friend or one of four players who sit down across the table.</p>
      <button class="press" data-i data-act="play">${isTouch ? 'Tap to play' : 'Play'}</button>${FROM_RESORT ? '<button class="toresort" data-i data-act="resort">← Resort</button>' : ''}
      <p class="hint">${isTouch ? 'Tap a piece, then tap where it goes' : `Click, press ${Input.label('act')} or press A on a gamepad`}</p></div>`;
  },
  act_play() { Sfx.unlock(); this.show('main'); },
  saved() { const g = load('game', null); return g && Array.isArray(g.uci) ? g : null; },
  render_main() {
    const g = this.saved(), it = [];
    if (g) it.push(['continue', 'Continue', `${g.mode === 1 ? 'Two players' : 'Against ' + LEVELS[g.level].cpu + ' (' + LEVELS[g.level].name + ')'} · move ${Math.floor(g.uci.length / 2) + 1}`]);
    it.push(['setup', 'New game', 'Against the CPU or a friend'], ['help', 'How to play', 'Moves, special rules and the controls'], ['settings', 'Settings', 'View, board, move dots and sound']);
    if (FROM_RESORT) it.push(['resort', 'Back to the resort', 'Pick another game']);
    const st = load('stats', null), rec = st ? LEVELS.map((l, i) => st[i] && st[i][0] + st[i][1] + st[i][2] ? `${l.name} ${st[i][0]}–${st[i][1]}–${st[i][2]}` : '').filter(Boolean).join(' · ') : '';
    return `<div class="side"><h1 class="logo small"><span>Chess</span></h1>
      <nav class="list">${it.map(([a, t, s]) => `<button data-i data-act="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav>
      <p class="foot">${rec ? 'Your record (won, drawn, lost): ' + rec : 'No games finished against the CPU yet'}</p></div>`;
  },
  back_main() { this.show('title'); },
  act_continue() { const g = this.saved(); if (!g) return; this.paused = false; Game.start({ mode: g.mode | 0, level: clamp(g.level | 0, 0, 3), human: g.human ? 1 : 0 }, g.uci); Input.clear(); this.show(null); },
  // the file name is spelled out so the link also works when the site is opened from disk (file:// has no folder index)
  act_resort() { location.href = window.RESORT; },
  act_setup() { this.show('setup'); },
  act_help() { this.show('help'); },
  act_settings() { this.show('settings'); },
  render_setup() {
    const s = this.setup, rows = [['mode', 'Opponent', MODES[s.mode]]];
    if (s.mode === 0) rows.push(['level', 'CPU player', `${LEVELS[s.level].cpu} · ${LEVELS[s.level].name}`], ['side', 'Your pieces', SIDES[s.side]]);
    return `<div class="side wide"><h2 class="hd">New game</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`).join('')}
      <button data-i data-act="go" class="go">Start game</button></div>
      <p class="foot">${s.mode === 0 ? 'Pip is new to the game, Marlowe plays at the club, Duchess thinks hard about every move, Sable has never lost here.' : 'Take turns on this device. Turn the board each move in Settings.'}${this.saved() ? ' Starting a new game replaces the saved one.' : ''}</p></div>`;
  },
  back_setup() { this.show('main'); },
  act_go() {
    const s = this.setup, human = s.mode === 1 ? 0 : s.side === 2 ? (Math.random() < 0.5 ? 0 : 1) : s.side;
    this.paused = false; Game.start({ mode: s.mode, level: s.level, human }); Input.clear(); this.show(null);
  },
  render_help() {
    const I = Input, k = I.label('up') + I.label('left') + I.label('down') + I.label('right');
    return `<div class="side wide"><h2 class="hd">How to play</h2><div class="help">
      <p><b>Goal.</b> Checkmate the other king: attack it so it has no safe square and nothing can block or take the attacker. White moves first.</p>
      <p><b>Moving.</b> ${isTouch ? 'Tap' : 'Click'} a piece, then the square it goes to, or drag it there. Dots show where it can go and rings show what it can take. Keys: ${k} move the square cursor, ${I.label('act')} picks a piece up and puts it down, ${I.label('back')} lets go of it. ${I.label('pause')} pauses.</p>
      <p><b>Help.</b> Undo (${I.label('undo')}, gamepad X) takes your last move back, with the CPU's reply. Hint (${I.label('hint')}, gamepad Y) draws an arrow on a good move.</p>
      <p><b>Special moves.</b> Castling: move the king two squares toward a rook that has not moved, and the rook jumps over. Not out of, through or into check. En passant: a pawn that has just moved two squares can be taken by a pawn beside it as if it had moved one. A pawn reaching the far side becomes a queen, rook, bishop or knight, your choice.</p>
      <p><b>Draws.</b> Stalemate (no legal move, not in check), the same position three times, fifty moves each with no capture or pawn move, or too few pieces left to mate.</p>
      <p><b>Your game is saved.</b> Leave any time and pick it up again with Continue.</p>
      <p class="foot">Pieces seen from above: the lichess "cburnett" set by Colin M.L. Burnett, GPLv2 or later.</p></div>
      <button data-i data-act="back" class="go">Got it</button></div>`;
  },
  act_back() { this.show(this.paused ? 'pause' : 'main'); },
  back_help() { this.act_back(); },
  render_settings() {
    const rows = [['sound', 'Sound', SETTINGS.sound ? 'On' : 'Off'], ['dots', 'Show moves', SETTINGS.dots ? 'On' : 'Off'], ['coords', 'Coordinates', SETTINGS.coords ? 'On' : 'Off'],
      ['theme', 'Board', THEMES[SETTINGS.theme].name], ['turn', 'Two players: turn the board', SETTINGS.turn ? 'On' : 'Off'], ['view', 'View', SETTINGS.view ? 'From above' : 'At the table']];
    return `<div class="side wide"><h2 class="hd">Settings</h2><div class="list set">${rows.map(([k, n, v]) => `<div class="srow" data-i data-k="${k}"><span>${n}</span><span class="val"><button class="arr" data-lr="-1" aria-label="Previous">‹</button><b>${v}</b><button class="arr" data-lr="1" aria-label="Next">›</button></span></div>`).join('')}
      <button data-i data-act="back" class="go">Done</button></div></div>`;
  },
  back_settings() { this.act_back(); },
  pause() {
    if (this.screen || !Game.live || Game.over) return;
    this.paused = true; Ptr.id = -1; Game.drag = null; this.show('pause');
  },
  render_pause() {
    const it = [['resume', 'Resume']];
    if (Game.canUndo()) it.push(['undo', 'Take back a move']);
    it.push(['resign', Game.mode === 0 ? 'Resign' : `Resign for ${Game.pos.side ? 'Black' : 'White'}`], ['help', 'How to play'], ['settings', 'Settings'], ['restart', 'New game, same setup'], ['quit', 'Save and quit to menu']); if (FROM_RESORT) it.push(['resort', 'Back to the resort']);
    return `<div class="side"><h2 class="hd">Paused</h2><nav class="list">${it.map(([a, t]) => `<button data-i data-act="${a}"><b>${t}</b></button>`).join('')}</nav></div>`;
  },
  back_pause() { this.act_resume(); },
  act_resume() { this.paused = false; Input.clear(); this.show(null); },
  act_undo() { this.act_resume(); Game.undo(); },
  act_resign() { this.paused = false; this.show(null); Game.resign(); },
  act_restart() { this.paused = false; Game.start({ mode: Game.mode, level: Game.level, human: Game.mode === 1 ? 0 : this.setup.side === 2 ? (Math.random() < 0.5 ? 0 : 1) : Game.human }); Input.clear(); this.show(null); },
  act_quit() { this.paused = false; Game.idle(); this.show('main'); },
  // promotion: four pieces to choose from
  render_promo() {
    return `<div class="center"><h2 class="hd">Promote to</h2><div class="pgrid">${[5, 4, 3, 2].map(t => `<button data-i data-act="promo" data-p="${t}" aria-label="${['', '', 'Knight', 'Bishop', 'Rook', 'Queen'][t]}"><canvas width="96" height="96"></canvas></button>`).join('')}</div></div>`;
  },
  paintPromo() {
    const side = Game.pos.side ? 8 : 0;
    this.el.querySelectorAll('[data-p]').forEach(b => { const c = b.querySelector('canvas'), g = c.getContext('2d'), sp = sprite(+b.dataset.p | side, 96); g.clearRect(0, 0, 96, 96); if (sp) g.drawImage(sp, 0, 0); });
  },
  act_promo(b) {
    const pr = Game.promo; this.show(null); Input.clear();
    if (!pr) return; const m = pr.moves.find(x => Eng.mPromo(x) === +b.dataset.p); if (m) Game.play(m);
  },
  back_promo() { Game.promo = null; this.show(null); Input.clear(); },
  resultSoon() { const n = Game.moves.length; setTimeout(() => { if (Game.over && Game.moves.length === n && !this.screen) { this.show('result'); if (Game.mode === 0 && Game.over.winner === Game.human) Pass.award('chess', Game.level + 1, `Beat ${LEVELS[Game.level].cpu}`); } }, Game.over.kind === 'resign' ? 0 : 1100); },
  render_result() {
    const o = Game.over, you = Game.mode === 0, side = c => c ? 'Black' : 'White';
    const head = o.winner < 0 ? 'A draw' : you ? (o.winner === Game.human ? 'You win!' : `${LEVELS[Game.level].cpu} wins`) : `${side(o.winner)} wins!`;
    const how = o.kind === 'resign' ? (you ? (o.winner === Game.human ? `${LEVELS[Game.level].cpu} resigned` : 'You resigned') : `${side(o.winner ^ 1)} resigned`) : RESULTS[o.kind];
    const n = Game.moves.length, tail = Game.moves.slice(-6).map((x, i) => x.san).join('  ');
    return `<div class="center"><h2 class="hd">${head}</h2><p class="sub">${how} · ${Math.ceil(n / 2)} moves</p>
      ${n ? `<p class="moves">… ${tail}</p>` : ''}
      <nav class="list row"><button data-i data-act="restart"><b>Play again</b></button><button data-i data-act="setup"><b>Change setup</b></button>${FROM_RESORT ? '<button data-i data-act="resort"><b>Resort</b></button>' : '<button data-i data-act="quit"><b>Menu</b></button>'}</nav></div>`;
  },
  back_result() { this.act_quit(); },
};

// ---------- main loop: frames run at the idle rate (Loop in shared/core.js) unless a piece slides, is dragged or a key is held
let lastTools = '';
Coach.wire(UI, { id: () => GAME_ID, medals: LEVELS.map(l => `beat ${l.cpu}`) });
// the player across the table moves, so the table is drawn all the time while somebody is there. After a while with no input everybody sits still and the device rests
let quiet = 0;
const REST_T = 25, scene3 = () => UI.screen === 'title' ? Loop.attract() : UI.screen === 'setup' ? quiet < REST_T : UI.screen === 'result' ? Game.fall < 6 : !UI.screen && Game.live && (Game.thinking || View.move || View.glide > 0 || Game.over && Game.fall < 6 || !flat() && Game.mode === 0 && quiet < REST_T);
const busy = () => View.dirty || !!Game.anim || !!Game.drag || Input.active || scene3();
function frame(dt) {
  Input.poll(dt);
  if (UI.screen) UI.nav();
  else if (Input.pr('pause')) UI.pause();
  else if (Game.live) keyControl();
  if (UI.screen !== 'pause') Game.update(dt);
  // keep the Undo and Hint buttons in step with the game
  const tk = `${UI.screen}:${Game.canUndo()}:${Game.myTurn()}:${Game.hinting}:${!!Game.over}:${L.tools.x}:${L.tools.y}`;
  if (tk !== lastTools) { lastTools = tk; UI.tools(); }
  quiet = View.dirty || Input.active || Game.thinking ? 0 : quiet + dt; Foe.calm = clamp((quiet - REST_T + 4) / 3, 0, 1);
  const alive = scene3(); if (!alive && !View.dirty) return; View.dirty = false; if (UI.screen === 'title' && alive) Show.step(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // behind a menu the table is a still, blurred picture. While choosing an opponent you see them
  Stage.blur = ['title', 'setup', 'promo', 'result', null].includes(UI.screen) ? 0 : 0.8; drawScene(Game, alive ? Math.min(dt, 0.1) : 0);
}

function boot() {
  initView(document.getElementById('game'));
  Input.init(); Ptr.init(); UI.init();
  if (isTouch) Input.last = 'touch';
  Game.refresh();
  window.__chess = { Game, UI, Eng, Brain, LEVELS, HINT_O, SETTINGS, Input, View, L, sqXY, sqAt, makeEngine, Show, Foe, frame, get SX() { return SX; }, get SY() { return SY; } };
  // a hidden page pauses the game and its audio
  Loop.start({ frame, busy, hide() { UI.pause(); Sfx.hold(true); }, show() { Sfx.hold(false); } });
}
boot();
