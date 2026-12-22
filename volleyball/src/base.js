// base.js: Volleyball on top of shared/core.js: storage, settings, key map, input for two local players and the game's sounds

const ST = store('volleyball.');
const { load, save } = ST;

const SETTINGS = ST.settings({ sound: 1, assist: 1, marker: 1 });
const saveSettings = () => save('settings', SETTINGS);
const mod = (a, n) => ((a % n) + n) % n;

// ---------- input
// Player 1: A and D to run, Space or F to hit, G or W to jump. Player 2: the arrows to run, . or Enter to hit, / or ↑ to jump
// In a one-player game every key of a role works (J hits and K jumps too). Menus accept both sets
// keys follow the resort's control standard (CONTROLS.md, KEYSET in shared/core.js): hit is the main action (a), jump the second (b)
const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', jump: 'b', back: 'b' }, a => a + '2', ['back']);
const Input = createInput(KEYS);
// pads[0] and pads[1]: the first two connected gamepads. x: run (-1..1), a: hit held, j: jump held
Input.pads = [{ x: 0, a: false, j: false, pa: false, pj: false }, { x: 0, a: false, j: false, pa: false, pj: false }];
// the touch controls: a floating stick for running on the left, Hit and Jump buttons on the right
Input.stick = { on: false, id: -1, x: 0, ox: 0, oy: 0, cx: 0, cy: 0 };
Input.tb = { act: false, jump: false, tapAct: false, tapJump: false };
// key presses latched since the last poll, so a tap shorter than one frame still counts
const latch = { act: false, act2: false, jump: false, jump2: false, up: false, up2: false };
const pollDigital = Input.poll;
Input.poll = dt => {
  for (const k in latch) latch[k] = !!Input.tap[k];
  pollDigital.call(Input, dt);
  for (const p of Input.pads) { p.pa = p.a; p.pj = p.j; p.x = 0; p.a = p.j = false; }
  if (!Input.gp) return;
  let k = 0;
  for (const g of Input.gp) {
    if (!g || !g.connected || k > 1) continue;
    const p = Input.pads[k++], b = i => g.buttons[i] && g.buttons[i].pressed, ax = g.axes[0] || 0;
    const dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    p.x = dx || (Math.abs(ax) > 0.2 ? Math.sign(ax) * Math.min(1, (Math.abs(ax) - 0.2) / 0.7) : 0);
    // A or RB hits, B, X or D-pad up jumps
    p.a = !!(b(0) || b(5)); p.j = !!(b(1) || b(2) || b(12));
    if (p.x || p.a || p.j) Input.last = 'pad';
  }
};
// a person's input for this step into a player's `in` {mx, a, ap, ar, b}: run, hit held, hit pressed, hit released, jump pressed
// n: 1 or 2. solo: one person, so player 1 also gets the arrows, player 2's keys and the second gamepad
const held = [false, false];
function playerInput(n, solo, out) {
  const k = Input.kb, P = Input.pads, i = n - 1;
  let x = 0, a = false, j = false;
  const one = n === 1 || solo, two = n === 2 || solo;
  if (one) { x += (k.right ? 1 : 0) - (k.left ? 1 : 0); a = a || !!k.act || latch.act; j = j || latch.jump || latch.up; }
  if (two) { x += (k.right2 ? 1 : 0) - (k.left2 ? 1 : 0); a = a || !!k.act2 || latch.act2; j = j || latch.jump2 || latch.up2; }
  x = clamp(x, -1, 1);
  let jp = j;
  if (n === 1) {
    const S = Input.stick, T = Input.tb;
    if (S.on) x = clamp(S.x, -1, 1);
    a = a || T.act || T.tapAct; jp = jp || T.tapJump;
  }
  const pads = solo ? [P[0], P[1]] : [P[i]];
  for (const p of pads) { if (p.x) x = p.x; a = a || p.a; if (p.j && !p.pj) jp = true; }
  // presses and releases stay set until a step has seen them (Game.update clears them): on a fast screen some frames run no step
  out.mx = x; out.a = a; if (a && !held[i]) out.ap = true; if (!a && held[i]) out.ar = true; if (jp) out.b = true;
  held[i] = a;
  return out;
}
function clearHeld() { held[0] = held[1] = false; Input.tb.act = false; }

// ---------- audio: hand and arm contacts, the spike crack, the net, whistles and the crowd by the beach
const Sfx = (() => {
  const syn = createSynth(() => SETTINGS.sound), { live, now, noise, tone } = syn;
  let last = 0;
  return {
    unlock: syn.unlock, hold: syn.hold,
    setOn(v) { syn.setOn(v); },
    blip(h = 1) { if (!live()) return; tone(now(), 520 * h, 0.07, 0.08, 'triangle'); },
    // a soft forearm pass or a set: a padded thump
    bump(k = 0.6) { if (!live()) return; const t = now(); if (t - last < 0.04) return; last = t; noise(t, 0.09, 420, 1, 0.3 * k, 'lowpass'); tone(t, 150, 0.1, 0.16 * k, 'triangle', 0.6); },
    set() { if (!live()) return; const t = now(); noise(t, 0.06, 900, 1.2, 0.18, 'lowpass'); tone(t, 240, 0.07, 0.1, 'triangle', 0.7); },
    // a spike or a hard serve: a sharp slap
    smack(k = 1) { if (!live()) return; const t = now(); noise(t, 0.12, 2400, 0.8, 0.38 * k); tone(t, 190, 0.12, 0.2 * k, 'square', 0.4); },
    block() { if (!live()) return; const t = now(); noise(t, 0.1, 1400, 1, 0.32); tone(t, 120, 0.16, 0.18, 'square', 0.5); },
    net() { if (!live()) return; const t = now(); noise(t, 0.35, 500, 0.7, 0.18, 'lowpass'); },
    sand() { if (!live()) return; const t = now(); noise(t, 0.22, 700, 0.6, 0.22, 'lowpass'); },
    whistle(n = 1) { if (!live()) return; const t = now(); for (let i = 0; i < n; i++) { tone(t + i * 0.2, 2900, 0.16, 0.07, 'sine'); tone(t + i * 0.2, 3150, 0.16, 0.05, 'sine'); } },
    cheer(k = 1) { if (!live()) return; const t = now(); noise(t, 1.1 * k, 1600, 0.35, 0.1 * k); noise(t + 0.1, 0.9 * k, 3200, 0.5, 0.05 * k); },
    fanfare() { if (!live()) return; const t = now(); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.15 + i * 0.11, f, 0.3, 0.11, 'triangle')); },
  };
})();
