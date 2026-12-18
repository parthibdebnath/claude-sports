# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo at a glance

- `sevens-rush/`: a seven-a-side arcade football game in plain JavaScript on a 2D canvas: no framework, no runtime dependencies, no image or audio files (art is drawn in code, sound is synthesised with Web Audio).
- `bowling/`: "Starlight Lanes", ten-pin bowling built the same way. One build output, `bowling/index.html`.
- `courts/`: "Rally Point", tennis and badminton in one game (the sport is a setting, `?sport=tennis|badminton` picks it). One build output, `courts/index.html`. Local play only so far (vs CPU, two players, watch).
- `shared/net.js`: online play between devices (WebRTC, one device hosts). Both games concatenate it into their builds. `shared/tests/` holds its test, a Playwright finder (`pw.js`) and a static server (`serve.js`) that the other tests reuse.
- `resort/`: the hub page (`resort/src/index.html`) and `resort/build.js`, which assembles hub plus games into `site/` (generated, gitignored).
- `handoff.md`: the detailed reference: architecture, ball/AI/keeper internals, tuning values, deploy procedure and known traps. Read the relevant section before changing game logic. Keep it up to date when behaviour changes.
- `notes.md`: answers to the owner's "let me know my options" questions (surfaces, online play, more games).
- `prompt.md`: the owner's roadmap. It covers soccer fixes, then growing this into a multi-sport "resort" with lazily loaded games behind a menu. It also says that when the owner asks to be told about further options, the answer goes in a root `notes.md`, not in chat.

Keep everything original. Sevens Rush was inspired by an existing game's genre, but it must not take that game's name, assets or look, and new games follow the same rule.

## Commands

Run from `sevens-rush/`:

```bash
npm install            # terser + clean-css; only build-web.js needs them
node build.js          # src/ -> index.html (single file, unminified; used for the claude.ai artifact)
node build-web.js      # src/ -> web/ (minified multi-file; deployed to Vercel)
```

Both `index.html` and `web/` are committed build outputs. Edit only `src/`, then rebuild **both**: neither output updates itself.

### Tests

The tests are standalone Playwright scripts. There is no test runner, so run them one at a time with `node`:

```bash
node tests/flows.js OUTDIR     # menu/cup/shoot-out/pause flows; expect "no errors"
node tests/soak.js             # 24 fast-forwarded matches; expect "ended":24,"stuck":[]
node tests/stats.js 8 [diff]   # aggregate CPU-v-CPU stats (healthy ranges are in handoff.md)
node tests/diff.js             # difficulty levels should rank in order
node tests/keys.js OUTDIR      # key rebinding
node tests/train.js OUTDIR     # training mode
node tests/mobile.js OUTDIR    # iPhone landscape + touch
node tests/human.js OUTDIR     # one scripted keyboard player
node tests/twop.js OUTDIR [coop]
node tests/setpiece.js         # set-piece aim and arrow-vs-kick agreement, expect "all set pieces ok"
node tests/clock.js 12         # added time, injuries, half lengths
node tests/offside.js 8        # offside rulings, then CPU matches with offside on and off
node tests/online.js OUTDIR     # host plus two guests (one a phone) playing online in one browser
```

- By default the tests load `../index.html`, so run `node build.js` first. Set `GAME_URL` to test `web/` or the live site.
- `playwright` is not in `package.json` on purpose. Cloud sessions use the preinstalled global copy. Do not add it as a dependency or run `npx playwright install`, because the version mismatch breaks the browser launch. On a local machine, install it outside `package.json` (globally, or with `npm install --no-save`).
- The `npm run test:flows` script writes to `/tmp`. On Windows, pass a real directory to `node tests/flows.js` instead.
- Look at the screenshots the tests save. Several real bugs were visible only there, such as the overlay dimming the game, an invisible night mode and banner overflow on phones.

### Bowling, online play and the resort

```bash
node bowling/build.js                    # bowling/src + shared/net.js -> bowling/index.html
node resort/build.js [--no-games]        # rebuilds both games (unless --no-games), then assembles site/
node shared/tests/serve.js site 8080     # try the whole resort at http://127.0.0.1:8080/

# run from the folder named in each comment
node tests/logic.js [N]                  # bowling/: scoring, splits, physics, CPU levels; expect "logic ok"
node tests/flows.js OUTDIR               # bowling/: menus and a real keyboard game; expect "flows ok"
node tests/online.js OUTDIR              # bowling/: host plus two guests in one browser; expect "online ok"
node shared/tests/net.js                 # repo root: net.js on its own; expect "net ok, no errors"
node resort/tests/hub.js OUTDIR          # repo root, after resort/build.js: hub, links both ways, phone; expect "hub ok"

node courts/build.js                     # courts/src -> courts/index.html
node tests/logic.js [N]                  # courts/: scoring, line calls, serve rules, solver, CPU matches (plain Node, no browser); expect "logic ok"
node tests/flows.js OUTDIR               # courts/: menus, keyboard serve and swing, pause, two players, result, resort link, phone; expect "flows ok"
```

- These tests find Playwright through `shared/tests/pw.js`: the `PW` env var, then a normal `require`, then `sevens-rush/node_modules/playwright`. Each exits non-zero on failure.
- Online tests set `Net.cfg.ice = []`, so no STUN request leaves the machine, and launch Chromium with `--disable-features=WebRtcHideLocalIpsWithMdns` so local candidates connect.

## Architecture essentials

- **One shared global scope.** `../shared/net.js`, `src/engine.js`, `sim.js`, `render.js`, `online.js` and `ui.js` are classic scripts, not modules. Top-level declarations are visible across files. The load order net → engine → sim → render → online → ui is required, and `ui.js` calls `boot()` last. `build.js` concatenates them into `src/shell.html` at `/*__GAME__*/`. `build-web.js` keeps them as separate files in `web/`.
- **Responsibilities.**
  - `engine.js`: constants, settings, teams and styles, input devices, audio.
  - `sim.js`: `Ball` / `Player` / `Team` / `Match`. Physics, AI, rules, set pieces and replays all live here.
  - `render.js`: perspective camera (`proj()` writes the globals `PX/PY/PK`), procedural sprites, HUD.
  - `ui.js`: DOM menus, touch controls, the main loop.
- **Fixed-step loop.** The step is `STEP=1/120` s, with at most 14 steps per frame. Rendering interpolates between steps. There are two matches: `M`, the real one, and `DEMO`, the muted CPU match behind the menus.
- **Input polling rule.** Poll each device exactly once per consumer step. `Match.tick` polls when `polls` is true, and `UI.update` polls only while a menu is showing. When a menu sits over a live match, set `UI.paused=true`. If both poll, presses are lost (this was a real bug).
- **Key labels.** Every on-screen key hint must come from `keyFor()` / `moveLabel()`, because bindings can be changed. Never hard-code key names.
- **Match phases.** A match moves through `set`, `play`, `stop`, `goal`, `replay`, `half`, `end` and `so` (shoot-out). Set pieces have a sub-state `ready` before the taker acts.
- **Units.** Coordinates are metres: `x` runs along the pitch (±32), `y` across it (±21) and `z` is up. Team `dir` (±1) is the direction it attacks, and it flips at half time.
- **Weather.** Rain and snow change physics multipliers (ball friction, bounce, slide distance, player `grip`) as well as the visuals. Night is visual only.
- **Set pieces.** `Match.setPlan()` is shared by the aim arrow (`drawSetAim`) and the kick (`takeSet`). Change both through it, never one side alone.
- **Debug hook.** `window.__game` exposes `M`, `DEMO`, `UI`, `View` and `SETTINGS`. Tests drive matches with `M.tick()`, set `UI.paused=true`, and skip replays with `M.endReplay()`. `Match.dbg` counts kicks and passes by kind.
- **localStorage.** Keys are `sevensrush.settings`, `sevensrush.sel` and `sevensrush.keys`. Every access is wrapped in try/catch.

### Starlight Lanes (bowling)

- Same classic-script style. Build order is core → sim → render → `../shared/net.js` → ui → online, and `online.js` calls `boot()` last.
- `sim.js` holds the lane physics (`Lane`, step `1/240` s, metres with `x` down the lane), `scoreCard`/`frameState`, `isSplit` and the CPU (`cpuPlan` picks a line, `cpuThrow` adds per-level error from `CPU_LEVELS`).
- `Game` in `ui.js` runs the turn phases: `intro`, `pos`, `aim`, `spin`, `power` (the four aiming phases), `roll`, `settle`, `result`, `sweep`, `cpu`, `over`.
- `Input` latches a key tap (`tap`) so a press shorter than one frame still counts.
- Debug hook `window.__bowl`. localStorage keys start with `starlight.`.

### Rally Point (tennis and badminton)

- Classic scripts, build order core → sim → render → ui, and `ui.js` calls `boot()` last. `sim.js` has no DOM access, so `tests/headless.js` runs it in Node through `vm`.
- `flight()` is the one integration step (`STEP=1/240`, drag, topspin dip, net, bounce or shuttle landing). The live ball, the CPU's prediction (`findContact`) and the shot solver (`solveShot`) all use it, so a solved shot lands where it was aimed (within centimetres) before the deliberate scatter is added. Change ball physics only inside `flight()`.
- Humans press Hit or Lob *before* the ball arrives (`P.ready`); the stroke fires when the ball enters reach. Swing assist hits for a human who did not press. The stick at contact aims (left/right, and deep/short relative to the player's end).
- `Match` phases: `intro`, `serve`, `toss`, `rally`, `dead`, `fault`, `over`. Scoring lives in `TennisScore` / `BadScore`.
- Devices are polled once per frame in `Game.update`, then `Match.control()` reads them once per frame; physics runs per step. Debug hook `window.__courts`. localStorage keys start with `rallypoint.`.

### Online play (`shared/net.js`)

- Star topology. The host runs the game, guests send only inputs, and the host sends state on every phase change plus snapshots 30 times a second. Guests draw about 80 ms behind the newest snapshot.
- Signalling is a manual code swap: host invite code, guest reply code. There is no server apart from a public STUN server, and no TURN relay. Short room codes (Trystero or a Cloudflare Worker) are a possible later change. Details and trade-offs are in `notes.md` §2.
- Two channels per link: `r` (reliable) and `u` (unreliable, for snapshots). Send with `Net.send(m, {fast, to})`.
- The host validates every guest message (right player, right phase, clamped values). A guest that drops becomes a CPU player. If the host leaves, guests get a notice.
- A player belongs to this device when `mine(P)` (bowling) is true. Remote players carry the guest's `rid`.

### Resort

- Each game is a separate page. The hub links to `<game>/index.html?from=resort`, and with that query each game shows "← Resort" on its title and "Back to the resort" in its menu, both going to `../index.html`. Keep `index.html` in these links: `file://` has no folder index. The hub loads no game code, and leaving a game frees all of its memory.
- The hub's art is drawn once per resize, with no animation loop. Gamepads are polled only while one is connected.
- Add a game: append it to `GAMES` in `resort/src/index.html` (with an art function; `href` overrides the link, as the Tennis and Badminton cards both open `courts/`), copy its build in `resort/build.js`, and extend `resort/tests/hub.js`.
- `sevens-rush/build-web.js` keeps dotfiles in `web/` (`.vercel/` links the Vercel project, `.gitignore`); `resort/build.js` does not copy them into `site/`.

## Build quirks

`build-web.js` uses terser with `quote_style:1`, `ascii_only:false` and `max_line_len:480`. It rewrites `"` to `'` in `index.html` and `style.css` only, **not** in `ui.js`, because terser emits a template literal there as a `"…"` string and a blanket swap breaks it. These settings exist for the chunked Vercel upload described in `handoff.md`. Keep them unless that deploy path changes.

## Deploying

Deploying is manual and outward-facing: republish the claude.ai artifact from `index.html`, and deploy `web/` to the public production domain `sevens-rush.vercel.app`. Follow the step-by-step procedure, including the SHA-1 verification, in `handoff.md` → Deploying. Confirm with the user before deploying.

The resort (`site/`) has no deploy target yet. Choosing one, for example a new Vercel project that serves `site/`, is the owner's decision.
