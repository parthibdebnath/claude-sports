# Handoff: Sevens Rush

Read this before changing anything. It records what exists, how it works, how it is built, tested and deployed, and the traps found along the way.

## What it is

**Sevens Rush** is a seven-a-side arcade football game for the browser, with local multiplayer for up to four players (two keyboard layouts, gamepads, touch). It started as a request for "accurate Super Liquid Soccer". We deliberately built an **original** game instead: its own name, clubs, art and look. Its mechanics follow what research found about that genre and game (pass / shoot / chip / through ball / sprint with fading stamina / switch player, no offside, fouls and cards, set pieces, headers and volleys, keeper saves, cup, penalties). Do not rename it to, or copy assets from, the existing game.

Everything is hand-written plain JavaScript drawn on a 2D canvas. There is no framework, no external runtime dependency, and no image or audio files: the art is drawn in code and the sound is synthesised with Web Audio. The only network request is the Google Fonts stylesheet (Rubik), which falls back to system-ui.

## Where it lives

| What | Where |
| --- | --- |
| Source | `sevens-rush/src/` in this repo |
| Public site, no sign-in | https://sevens-rush.vercel.app (Vercel project `sevens-rush`, team `parthibdebnaths-projects`, project id `prj_44faGAlBwzC0tyh31vfBRbucHT13`) |
| claude.ai artifact (owner only) | https://claude.ai/artifact/AcPGiWvQb2HwFU5m3dCbNB (slug `4dd3013e-5ce8-4f5f-86da-93a206c8d0cc`) |

The two deployed copies are the **same game from the same source**:
- `sevens-rush/index.html` is the single-file build, used for the claude.ai artifact.
- `sevens-rush/web/` is the minified multi-file build, used for Vercel.

Neither updates itself: after a change you must rebuild and republish both (see Deploying).

Note: the `*-parthibdebnaths-projects.vercel.app` URLs sit behind Vercel's login (Standard Deployment Protection). Only the production domain `sevens-rush.vercel.app` is public. Share that one.

## Repo layout

```
handoff.md            this file
sevens-rush/
  src/
    engine.js         utils, pitch constants, settings, teams/rosters/styles, input (keyboard/gamepad/touch, key rebinding), audio
    sim.js            Ball, Player, Team, Match (physics, AI, keepers, rules, set pieces, fouls, shoot-outs, replays), ReplayBuf
    render.js         perspective camera, pitch/grass/stands/goals, procedural player sprites, weather, HUD
    ui.js             DOM menus (title, main, teams, controllers, settings, keys, help, pause, result, cup, training), touch controls, main loop, boot
    shell.html        HTML + CSS; build.js inlines the JS into it at /*__GAME__*/
  build.js            -> index.html (single file, unminified, ~225 KB)
  build-web.js        -> web/ (index.html, style.css, engine/sim/render/ui.js, minified with terser)
  index.html          built single-file game (committed)
  web/                built multi-file game, exactly as deployed to Vercel (committed)
  tests/              Playwright scripts (see Testing)
  package.json        devDependencies: terser, clean-css
```

The four JS files are **classic scripts sharing one global scope**: top-level `const`/`class`/`function` declarations are visible across files. The load order is engine → sim → render → ui, and `ui.js` calls `boot()` last. Keep that order.

## How the game works (architecture)

**Coordinates.** Units are metres. `x` runs along the pitch (64 m, ±`P.HL`=32), `y` across it (42 m, ±`P.HW`=21), and `z` is up. Goals are at x=±32: 6.4 m wide, 2.35 m high, 1.7 m deep. Team `dir` is +1 or -1 and is the direction it attacks; it flips at half time and is forced for shoot-outs.

**Main loop** (`ui.js frame`). `requestAnimationFrame` drives a fixed-step simulation: `STEP=1/120` s, at most 14 steps a frame, with time scaled by the game-speed setting and by `slowmo` after goals. Rendering interpolates between steps using `px/py`. Two matches can exist:
- `M` is the real match.
- `DEMO` is the CPU-vs-CPU match behind the menus. It is created with `polls:false` and is muted via `Sfx.quiet`.

**Input** (`engine.js Device`). Devices are `kbA` (WASD), `kbB` (arrows), `pad0..3` and `touch`. Each is polled into `s` (current) and `p` (previous) state. Use `pr()` for a press edge, `rl()` for a release, and `hold[]` for how long a button has been held. **Rule:** poll each device exactly once per consumer step. `Match.tick` polls when `polls` is true, and `UI.update` polls only while a menu is showing. When a menu sits over a live match, set `UI.paused=true`. If both poll, button presses are lost (this was a real bug).

**Key rebinding.** `KEYMAPS` and `DEFAULT_KEYS` are stored in localStorage under `sevensrush.keys`. The capture listener is in `ui.js` (`onCapture`). Every on-screen hint gets its labels from `keyFor()` / `moveLabel()`; never hard-code key names.

**Match phases** (`Match.phase`):
- `set`: a set piece. First the players arrange themselves, then `ready` and the taker acts (human input, or `aiTakeSet`). The types are kickoff, throw, corner, goalkick, free and pen.
- `play`: open play.
- `stop`: a whistle has gone and `pending` holds the next set piece.
- `goal`: the celebration, then `replay` (from `ReplayBuf`, a ring buffer that records every 2 ticks).
- `half` and `end`: half time and full time.
- `so`: penalty shoot-out.

**Ball physics** (`integrateBall`):
- Gravity is 11. Ground friction is `dv/dt = -(fa + fb·v)`, with weather multipliers.
- Air drag is linear (`AIR_K`), and spin produces curl.
- Bounces lose energy according to `rest`.
- Posts and crossbar are cylinders, and the net is a volume.
- Possession is soft: `ball.owner` is the dribbler, and the ball is steered to a point ahead of the player's feet, with rhythmic touches.
- `passSpeed()` solves the friction model analytically, so passes arrive at a chosen speed.

**Player actions:**
- **Kicking.** `doPass` / `doPassTo` / `doLob` / `lobTo` / `doShot` / `firstTime` (volley, header, bicycle kick) / `autoHeader` all end in `kick()`. A human's aftertouch (curl and lift after striking) is applied in `updateControllers` via `ctrl.after`.
- **Tackling.** Running into a dribbler can knock the ball loose (in `touches`). `startTackle` is a standing lunge and `startSlide` a slide. `foul()` handles the referee's tolerance (`strict`), yellow and red cards, free kicks and penalties.

**AI** (`aiThink`, `defendAI`, `supportAI`, `carrierAI`, `bestPass`, `laneSafe`):
- Every ~3 ticks each player gets an intercept time (`icpt`) from a 3-second ball-path prediction (`predict`).
- Every 0.1 s `updateRoles` picks the chaser, presser and cover, and assigns marking.
- The ball carrier scores five options (shoot, pass, dribble, cross, clear) with noise and picks the best.
- `laneSafe` models whether an opponent can reach a passing lane before the ball does.
- Difficulty comes from the `DIFF` tables, indexed by `team.level`: a human team's AI teammates use level 2, a CPU team uses the setting, and `team.lvl` overrides both in tests.
- Club styles (`STYLES`: press, possession, direct, counter, balanced) adjust block height, tackling appetite, through balls, shooting range and dribbling.

**Keepers** (`keeperThink`, `keeperTouch`, `grab`, `keeperDistribute`):
- They position on the angle, detect shots by predicting the ball's path, react after a skill-based delay, and run or dive (only when the ball is ≤0.42 s away).
- When the ball touches them, save chance depends on stretch, speed and skill: catch, parry (sometimes over the bar), or beaten.
- They rush 1-on-1 attackers.
- When holding the ball, the CPU distributes automatically. For a human team the keeper waits about 1.4 s extra or for pass/lob input.

**Penalties.** `penShot` aims with the vertical input and charges power. The keeper dives immediately: a human chooses the direction by holding up/down, the CPU guesses with a skill-weighted read. Then normal physics decides the save.

**Rendering** (`render.js`):
- **Camera.** A true perspective camera (`proj()` writes the globals `PX/PY/PK`), with Broadcast / High / Low presets. It follows the ball and the scorer after goals.
- **Pitch.** The grass is a pre-rendered texture per weather type, drawn as 120 affine strips to fake perspective, with lines drawn as vectors on top.
- **Sprites.** Players are drawn procedurally in `figure()`: kits and patterns, run cycle, lean, slide, dive, celebrations (`pose`: knee / plane), throw-ins and the keeper holding the ball. Entities are depth-sorted by y.
- **HUD.** Scoreboard, radar, banners, toasts, hints, ball-carrier name, charge and stamina bars, pass-receiver ring, and the controls card for a player's first matches.

**Weather.** Day, night (floodlights), rain and snow. Each changes physics (friction, bounce, slide distance) and visuals: grass texture, line colour, the orange ball in snow, particles, and the lighting overlay.

**Modes.** Quick match, Cup (8 teams; other matches are simulated by `simResult`; there is a trophy screen), Penalty shoot-out, and Training (opponents removed except the keeper; free kicks restart play; no clock).

**Persistence (localStorage).**
- `sevensrush.settings`: all settings, plus `helpSeen`.
- `sevensrush.sel`: last teams, formations and controller choices.
- `sevensrush.keys`: key bindings.

Every access is wrapped in try/catch.

## Building

```bash
cd sevens-rush
npm install          # terser + clean-css (only needed for build-web.js)
node build.js        # -> index.html
node build-web.js    # -> web/
```

`build-web.js` minifies with single quotes (`quote_style:1`), raw Unicode (`ascii_only:false`) and lines of at most 480 characters. It also converts `"` to `'` in `index.html` and `style.css`, but **not** in `ui.js`: terser turns a template literal into a `"…"` string there, and a blanket swap breaks it. Those settings exist only to make the chunked upload described below reliable.

Note: the committed `web/engine.js` is byte-identical to the deployed file. It differs from fresh `build-web.js` output only in where the line breaks fall (same code). Rebuilding replaces it, which is fine.

## Testing

The scripts in `sevens-rush/tests/` use Playwright. In Claude Code cloud sessions, use the **preinstalled** global Playwright and Chromium (`require('playwright')` works from anywhere). Do **not** add playwright to package.json or run `npx playwright install`: a version mismatch breaks the browser launch. By default the tests load `../index.html`. Set `GAME_URL` to test something else, for example the built web copy or the live site (`GAME_URL=https://sevens-rush.vercel.app/`). Scripts that save screenshots take an output folder as their first argument.

| Script | What it checks |
| --- | --- |
| `flows.js OUTDIR` | menus by keyboard: title, main, cup (to the bracket and through a full match), shoot-out, pause/resume. Expect `no errors`. |
| `soak.js` | 24 fast-forwarded matches (cup and shoot-out modes, all difficulties). Expect `"ended":24,"stuck":[]`. |
| `stats.js N` | aggregate CPU-v-CPU stats over N matches. Healthy: ~3.5–4.5 goals, 12–17 shots, ~85–90% ground-pass completion, fouls 1–6 per 4-minute match. |
| `diff.js` | CPU levels 0–3 against a fixed level-2 team. Results should improve with level. |
| `human.js OUTDIR`, `twop.js OUTDIR [coop]` | scripted keyboard players, one or two, in real time. |
| `mobile.js OUTDIR` | iPhone landscape emulation with touch controls. |
| `keys.js OUTDIR` | key rebinding, conflict handling, reset, Esc to cancel. |
| `train.js OUTDIR` | Training mode. |

Debug hooks: `window.__game` exposes `M`, `DEMO`, `UI`, `View` and `SETTINGS`. Tests drive matches directly with `M.tick()`, set `UI.paused=true` to stop the frame loop from ticking, and call `M.endReplay()` to skip replays. `Match.dbg` counts kicks and passes by kind.

Also take screenshots and look at them. Several real bugs were only visible that way: the menu overlay dimming the game (CSS `display:flex` overriding `[hidden]`), an invisible night mode, banners overflowing on phones, and keeper kits clashing with the opposition.

## Deploying

**claude.ai artifact.** Run `node build.js`, then republish `sevens-rush/index.html` with the claude-artifacts `publish_files` tool (slug above; get `base_version` from `get_artifact`).

**Vercel.** This session had no Vercel token and no git integration. Deploys went through the Vercel MCP `create_deployment` tool with the files inlined, which means the file content passes through the agent verbatim. The reliable procedure:
1. Run `node build-web.js`, then record `sha1sum` and the byte size of every file in `web/`.
2. Deploy in small batches. Inline only the new or changed files (`encoding: utf-8`) and reference already-uploaded ones with `{file, sha, size}`.
3. After each batch, call `list_deployment_files`: each `uid` is the file's SHA-1, and must equal the local sha.
4. Deploy the final set with `target: "production"`, which updates `sevens-rush.vercel.app`.
5. Verify the live files (`curl https://sevens-rush.vercel.app/<file> | sha1sum`), then run `GAME_URL=https://sevens-rush.vercel.app/ node tests/flows.js OUTDIR`.

Copy from a JSON-escaped view of each file (`json.dumps(line)[1:-1]` per line) so the escaping is exact. Write non-ASCII characters either raw or as `\uXXXX` JSON escapes. Mind `\\n` in template literals, `\\'` in strings, and `\"` in `ui.js`. If a git integration is ever connected to the Vercel project, prefer it over all of this.

## Tuning reference (current values)

- Match length defaults to 4 minutes. The clock maps 4 real minutes to 90 game minutes and stops during kick-off setup, goals, replays and half time.
- Player speed is 5.5 + 1.6×pace m/s. Sprint is ×1.3, fading with stamina (drains 0.26/s, regenerates 0.11/s).
- A shot reaches full power after a 0.5 s hold. Power above ~0.84 starts lifting the ball over the bar.
- Keeper save chance: 0.76 + 0.18×keep − 0.36×stretch − 0.025×(speed − 17), plus the difficulty offset.
- Difficulty (`DIFF`) scales decision interval, aim error, speed, tackle aggression, keeper reaction and vision.

## Known limits / ideas

- The audio has never been heard by a person: it was checked only for errors. Gamepad rumble and gamepad support are untested on real hardware.
- Game feel was tuned by simulation and scripted bots, not by human play. Real playtesting feedback should drive the next changes.
- There is no online multiplayer (local only), no substitutions or injuries, and no extra time (cup draws go straight to penalties).
- Long balls still produce quite a lot of header exchanges (`stats.js` reports `k_header` around 20 per match).
- Ideas not done: a league mode, a team editor, commentary text, a vertical camera orientation, and better portrait-phone touch controls.
- Keep the work original (see "What it is"): new names, art and identity.
