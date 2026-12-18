# Handoff: Sevens Rush and the sports resort

Read this before changing anything. It records what exists, how it works, how it is built, tested and deployed, and the traps found along the way. Most of it covers Sevens Rush. The resort's other parts (Starlight Lanes bowling, `shared/net.js`, the hub) are at the end, from "Starlight Lanes" on.

## What it is

**Sevens Rush** is a seven-a-side arcade football game for the browser, with local multiplayer for up to four players (two keyboard layouts, gamepads, touch). It started as a request for "accurate Super Liquid Soccer". We deliberately built an **original** game instead: its own name, clubs, art and look. Its mechanics follow what research found about that genre and game (pass / shoot / chip / through ball / sprint with fading stamina / switch player, fouls and cards, set pieces, headers and volleys, keeper saves, cup, penalties). Do not rename it to, or copy assets from, the existing game.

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
    online.js         online play over ../shared/net.js: lobby screens, remote input, snapshots, the guest mirror
    ui.js             DOM menus (title, main, teams, controllers, settings, keys, help, pause, result, cup, training), touch controls, main loop, boot
    shell.html        HTML + CSS; build.js inlines the JS into it at /*__GAME__*/
  build.js            -> index.html (single file, unminified, ~225 KB)
  build-web.js        -> web/ (index.html, style.css, net/engine/sim/render/online/ui.js, minified with terser)
  index.html          built single-file game (committed)
  web/                built multi-file game, exactly as deployed to Vercel (committed)
  tests/              Playwright scripts (see Testing)
  package.json        devDependencies: terser, clean-css
```

The JS files are **classic scripts sharing one global scope**: top-level `const`/`class`/`function` declarations are visible across files. The load order is `../shared/net.js` → engine → sim → render → online → ui, and `ui.js` calls `boot()` last. Keep that order. Both builds pull `net.js` in from `shared/`, so a change there needs a rebuild here too.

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
- `stop`: a whistle has gone and `pending` holds the next set piece. The restart waits while an injured player is down (`hurtT`, at most 6 s).

**Set-piece aiming.** `setPlan(kind, ax, ay, pw)` is the single source of truth for every set piece except penalties. It turns the taker's facing, the button and the charge into a plan: `{mode: throw|pass|shot|lob|drive, tx, ty, q}`. `drawSetAim` (render) draws that plan as an animated dashed path with a ring at the receiver or landing spot, and `takeSet` executes the same plan, so the arrow is what you get. `setCtrl()` returns the controller that aims, including a human team's goal kick (the keeper is CPU-controlled, so the human aims it). The taker turns at 3.2 rad/s, and `tk.want` is pinned to the aim each tick. Without that pin, `move()` turned the standing taker back toward a stale `seek` target, which was the old "static arrow" bug.

**Added time and injuries.** `ADD_T` (top of `sim.js`) lists the stoppage seconds each event adds: base 25, foul 15, yellow +25, red +45, penalty +40, goal 45, offside 8, injury 55–95. `addTime()` collects them per half. When regulation time is up, `clockUpdate` shows the board once (`addedMin`, 1–9 minutes, as a toast and a green "+N" next to the scoreboard), and the clock reads `45+m:ss` / `90+m:ss`. The half ends at `halfEnd()`, but a live attack can run on for up to 7 real seconds. Goals in added time are labelled like `90+2'`. A card or slide-tackle foul can injure the fouled player (45% with a card, 20% otherwise): the player stays down with stars circling for 2.2–3.4 s, the restart waits, and 55–95 s are added.

**Offside** (Settings → Offside, default on, off in training and shoot-outs). It is judged when a team-mate plays the ball, in `kick()`: `offsideSnap()` lists attackers in the opponent half who are ahead of both the ball and the second-last opponent by more than `OFF_TOL` (0.3 m, the benefit of the doubt). Throw-ins, goal kicks and corners are exempt (`this.restart` marks the first kick of a set piece). An offside player is penalised only when they touch the ball: `offsideTouch()` is called at every contact point in `touches()` and `slideContact()`, and awards an indirect free kick to the defenders where the touch happened. The call shows an "Offside" banner and draws the line from the moment of the pass with a red cross where the player stood (`drawOffLine`). The list is cleared by any gain of possession, a keeper's catch, a new kick, or a set piece. A defender's deflection keeps it, a touch by an onside team-mate re-judges it, and a keeper's parry keeps it. AI: support runs hold on the line until the ball is played, `bestPass` and crosses ignore offside team-mates, free-kick attackers line up onside, and a player caught offside steps back and leaves the loose ball to team-mates. Team stats count offsides for the result screen.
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

**Weather.** Day, night (floodlights), rain and snow. Rain and snow change physics (ball friction, bounce, slide distance, and player footing via `grip`: 0.84 in rain, 0.72 in snow, scaling acceleration and turning). Night plays exactly like day. All four change visuals: grass texture, line colour, the orange ball in snow, particles, and the lighting overlay.

**Modes.** Quick match, Cup (8 teams; other matches are simulated by `simResult`; there is a trophy screen), Penalty shoot-out, and Training (opponents removed except the keeper; free kicks restart play; no clock).

**Persistence (localStorage).**
- `sevensrush.settings`: all settings, plus `helpSeen`.
- `sevensrush.sel`: last teams, formations and controller choices.
- `sevensrush.keys`: key bindings.
- `sevensrush.name`: the name a guest last joined an online game with.

Every access is wrapped in try/catch.

## Online play

Main menu → Online. One device **hosts** and runs the only real simulation. Up to 3 **guests** join, each from their own device, and send nothing but their controls. The connection is `shared/net.js` (WebRTC data channels, manual signalling): the host makes an invite code, the guest pastes it and gets a reply code, the host pastes the reply. The codes travel through any chat app, and there is no server.

**Lobby** (`render_host`, `render_join` in `online.js`, merged into `UI`). The host screen lists guests with their ping and a Remove button, shows the current invite with Copy, and has a box for the reply. "Choose teams" leads to the usual teams screen and then the controllers screen, where online guests are tokens like local devices (they start on the away side). The middle column is "CPU · watch": anyone left there spectates. Back from the host screen asks for "Stop hosting" while guests are connected. Keydown ignores events whose target is an input or textarea (`isTyping` in `engine.js`), so pasting codes never drives the game.

**Host side.**
- Each guest is a `Device` of type `net` (`net-<peerId>`). Net devices are **not** in `Devices`, so menus never read them. `Match` keeps them in `this.ndevs` and `tick` polls them right after `Devices`, which keeps the poll-once rule.
- A net device's `poll` reads `dev.remote`, the latest input packet: the stick, a held-button bitmask, and per-button **press counters**. A counter that went up since the last poll counts as a fresh press even if the button was already released, so a tap that falls between packets or a lost fast packet cannot swallow a press.
- `Online.hostStep` runs after each frame of an online match: every 1/30 s it sends a snapshot on the fast (unreliable, unordered) channel, plus any events captured since the last one on the reliable channel. Events are captured by wrapping the `Sfx` methods in `FX_SFX` and `Match.prototype.burst/confetti/netHit` while the online match runs. Banners, toasts and new goals are found by comparing with the previous snapshot.
- A guest who leaves (closed tab, lost link, timeout, kicked) loses their controller (`dropCtrl`), the CPU takes the player over, and the host sees "X left · the CPU takes over". Pausing on the host sets `pz` in every snapshot. Quitting sends `quit`, and the end of the match sends `end`.

**Guest side.**
- `start` builds a real `Match` from the host's options with `polls:false` and `mirror=true`. It is **never ticked**. Its controllers use placeholder `ghost` devices, except the guest's own, which uses the merged local input device `Online.mdev` (keyboard, pad and touch together, typed after the last one used so hints show the right labels).
- `guestStep` replaces the simulation step in `frame()`: it polls the local devices once, sends input at 60 Hz, then renders about 100 ms behind the host (`BUF_MS`). The host clock offset is the smallest one-way delay seen, drifting slowly up. Positions are interpolated between the two snapshots around the render time, and a jump of over 4 m (replay start, set-piece placement) snaps instead of sliding. Events are queued with the snapshot time `k` and run when the render time reaches it, so sounds line up with the pictures.
- Replays play on guests because snapshots carry the replayed positions. Only the host can skip them.
- The pause menu on a guest is local: the match keeps running behind it. "Leave the game" closes the link. "Host paused" or "Waiting for the host…" (no snapshot for 1.5 s) appear in `#netbar`. If the host leaves, the guest returns to the Online menu with "The host left".

**Messages** (all JSON). `mid` is the host's match counter, and packets from an older match are dropped.

| `t` | Direction, channel | Body |
| --- | --- | --- |
| `in` | guest → host, fast, 60 Hz | `s` sequence (older ones ignored), `x`,`y` stick (−1..1), `b` held bits, `c` press counters. Bits and counters are in `NET_BTN` order: pass, shoot, lob, thru, sprint, swit. |
| `start` | host → guests, reliable | `o`: `home`, `away`, `forms`, `minutes`, `offside`, `weather`, `ctrls` as `[{side, who}]` (`who` is a peer id, or `h` for a host device). |
| `s` | host → guests, fast, 30 Hz | snapshot, see below. |
| `fx` | host → guests, reliable | `k` snapshot time, `e` list of `['s', sfxName, ...args]` or `['m', 'burst'/'confetti'/'netHit', ...args]` or banner/toast/goal entries. The guest runs whitelisted names only. |
| `end` | host → guests, reliable | `r` result (score, pens, winner, potm index), `st` team stats, `g` goals. |
| `quit` | host → guests, reliable | the host abandoned the match. |

**Snapshot** (`Online.snap`): `k` host time in ms, `ph` phase, `pt` phase timer, `c` clock, `h` half, `am` added minutes, `sc` score, `pz` paused, `ex`/`sh`/`fl` excitement, shake, flash, `sco` scorer index, `b` ball `[x, y, z, rot, vx, vy, hot, ownerIdx, heldIdx]`, `r` referee `[x, y, anim, face, card]`, `st` set piece `[type, side, ready, takerIdx]`, `so` shoot-out, `ol` offside line, `cp` controller players `[nid, playerIdx]` (a missing `nid` means that controller was dropped), and `p`: 15 numbers per player (`PN`): x, y, z, face, state code (`ST_CODE`, 10 = gone), anim, diveDir, kickT, flags (1 offside, 2 gone, 4 red-carded off, 8 yellow), st, hurtT, charge, chargeK, pose index, stamina. Numbers are rounded to 2 decimals. A snapshot is about 1 KB of JSON, so each guest receives about 30 KB/s.

**Limits.**
- Quick match only: no cup, shoot-out or training online, and no joining a match already under way (late guests wait in the lobby for the next one).
- Guests see the host's state about 100 ms plus the network delay late, and their own player responds after a full round trip. There is no client-side prediction, which is fine on the same Wi-Fi and noticeable on slow links.
- Dust bursts and confetti are re-created on each guest from the forwarded `burst`/`confetti` calls with their own random spread, so they match in place and time but not grain by grain. Rain and snow are drawn by the renderer on each device independently.
- `shared/net.js` uses one public STUN server and no TURN server, so two devices behind strict NATs (some mobile networks, some offices) may fail to connect. The lobby then shows an error and asks for a new invite.
- `tests/online.js` runs everything on one machine with `Net.cfg.ice=[]`.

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
| `setpiece.js` | every set-piece type and kick: the aim follows held input and holds after release, and the kick matches the arrow's plan (receiver, shot line, or landing spot within 12% of the distance). Expect `all set pieces ok`. |
| `clock.js [N]` | N CPU matches: the added-time board is 1–9 minutes, halves end no earlier than `halfEnd()` and at most 7.5 s after it. Prints injuries and stoppage-time goal labels. |
| `online.js OUTDIR` | three pages on one machine (host, a desktop guest and a phone guest) link through the real lobby UI and play about 20 s with scripted keys. Checks guest input moves its player on the host, the guest mirror matches the host's snapshots, events arrive, host pause, a guest dropping (CPU takes over) and the host dropping. Launch flag `--disable-features=WebRtcHideLocalIpsWithMdns` and `Net.cfg.ice=[]` keep it local. Expect `online ok` and `no errors`. |
| `offside.js [N]` | scripted offside situations (clearly off, level, behind the ball, own half, throw-in exemption, free kick), then N CPU matches with offside on and off. Expect `all offside cases ok` and about 0.3–1 offsides per match. |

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
- Online play covers quick matches only (see "Online play" for its limits). There are no substitutions and no extra time (cup draws go straight to penalties). Injuries are short knocks only. `notes.md` at the repo root compares the online multiplayer options.
- Long balls still produce quite a lot of header exchanges (`stats.js` reports `k_header` around 17 per match, down from about 18–20 after flatter defensive headers and easier chest control).
- The referee is still cosmetic: it follows play and shows cards, but there is no advantage rule and no linesman.
- Ideas not done: a league mode, a team editor, commentary text, a vertical camera orientation, and better portrait-phone touch controls.
- Keep the work original (see "What it is"): new names, art and identity.

## Starlight Lanes (bowling)

`bowling/` is ten-pin bowling for 1 to 4 bowlers (humans, CPU at three levels, or online guests), built like Sevens Rush: plain JS on a canvas, classic scripts sharing one global scope, art drawn in code, sound from Web Audio.

```
bowling/
  src/
    core.js     helpers, load/save (localStorage keys start with starlight.), SETTINGS {sound, guide}, Input (keyboard, touch, gamepad), Sfx
    sim.js      L lane constants, Lane (ball and pin physics), scoreCard, frameState, isSplit, CPU_LEVELS, cpuPlan, cpuThrow
    render.js   camera and projection, the alley (7 lanes, neon signs), pins, ball, bowler, HUD (scoreboard, meters, banners, rack icon), Confetti
    ui.js       Game (turn phases, aiming, scoring, camera), UI (DOM menus), Touch, the frame loop, boot()
    online.js   online play over shared/net.js: lobby screens, host relay, guest mirror. Ends with boot()
    shell.html  HTML and CSS. build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html (single file, about 100 KB, about 25 KB gzipped)
  tests/        logic.js, flows.js, online.js
```

Load order: core → sim → render → `../shared/net.js` → ui → online. Run `node bowling/build.js` after any change in `bowling/src/` or `shared/net.js`. There is no minified build yet, because the single file is small.

**Lane physics** (`Lane` in `sim.js`, fixed step 1/240 s). Metres, with `x` down the lane from the foul line (head pin at `L.len` 18.29) and `y` across it (half width `L.hw` 0.527). The ball skids on the oil until `L.oil` (11.5 m) and then hooks by its spin. Pins are short cylinders with tilt: states `up`, `wobble`, `fall`, `down`, `gone` (past `L.pit`). Ball-pin and pin-pin contacts are simple impulse responses, tuned for a lively, cartoonish scatter, not accuracy. A ball past `L.pit` drops into the pit and is no longer drawn. `lane.events` collects `pin`, `clack`, `gutter` and `pit` for sounds.

**Turn phases** (`Game.phase`): `intro`, then `pos` (walk left and right), `aim` (swing the arrow), `spin` (curve meter), `power` (hold and let go), then `roll`, `settle`, `result`, `sweep` (the rake clears fallen pins before a second ball), `cpu` (CPU turns), `over`. Backspace steps back through the aiming phases. `Input` latches a key tap, so a press shorter than one frame still counts.

**CPU** (`CPU_LEVELS`). `cpuPlan` picks a line for the standing pins (pocket for a full rack, cross-lane for corner spares), and `cpuThrow` adds per-level error to aim, power, spin and hook. Current spread from `tests/logic.js` (300 first balls per level): Rookie about 7.3 pins and 15–19% strikes, League about 8.2–8.4 pins and 20–27%, Pro about 8.7 pins and 33%. Whole-game averages over 8 games: roughly Rookie 120–135, League 150–165, Pro 165–185. League and Pro are close, so tighten Pro further if players find them hard to tell apart.

**Scoring.** `scoreCard(rolls)` returns per-frame marks and running totals (`null` until a strike's or spare's bonus balls exist). `frameState(rolls)` gives the current frame, ball number, whether the rack is fresh and whether the game is done, including the tenth-frame bonus balls.

**Online.** The host runs every throw. A guest aims on its own device (its own `pos`/`aim`/`spin`/`power` phases run locally), sends its aim 30 times a second so others can watch, and sends `throw` on release. The host checks the sender is the current bowler and the phase is an aiming one, clamps the values, then calls `Game.release`. Host to guests:

| `t` | Channel | Body |
| --- | --- | --- |
| `st` | reliable, on every phase change | `gid` game counter, `ph` phase, `cur` current bowler, `ps` host paused, `msg` result banner, `pl` players `[{n, c, cpu, rid, r rolls, sk streak}]`, `rk` standing pins as a 10-character `0`/`1` string |
| `aim` | fast, 30 Hz while aiming | `ph`, `y0`, `ang`, `spin`, `pw`, `mt` (meter time) |
| `ln` | fast, 30 Hz while rolling | `lt` lane time, `ev` sound events, `b` ball `[x, y, z, rot, gutter, done, speed]`, `p` per pin `[state, x, y, tilt, dx, dy, wobble, z]` |
| `lobby` | reliable | the host went back to the lobby |

Guests draw the lane about 80 ms behind the newest `ln` snapshot, interpolating ball and pins. A guest who drops becomes a League CPU named "Name (CPU)". When the host leaves, guests return to the Online menu with "The host left the game". A player belongs to this device when `mine(P)` is true (`P.cpu < 0` and `P.rid` equals this device's net id, or `''` on the host). The best score is saved only for this device's players. Online players' names are saved as `starlight.name`.

**Tests** (run from `bowling/`, after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [N]` | scoring cases (300, all spares, tenth-frame bonuses, pending totals, marks), frame states, splits, gutter balls, a straight ball, NaN-free physics and settle times, CPU levels ranked in order, Pro converting corner spares, 8 fast CPU games. Expect `logic ok`. |
| `flows.js OUTDIR` | title, settings saved, help, setup slots, a real keyboard turn (move, aim, step back, hold power), pause freezing the clock, a fast-forwarded game to the result screen, best score saved, Play again, Quit, and the resort link with `?from=resort`. Expect `flows ok`. |
| `online.js OUTDIR` | a host, a desktop guest and a phone guest link through the real lobby (including a bad code), play a frame each on their own keyboards, compare score cards on all three, compare the guest's lane with the host's after a throw, drop the phone (CPU takes over), finish, Play again and the host leaving. Expect `online ok`. |

## Rally Point (tennis and badminton)

`courts/` is one game with two sports, built like the others (plain JS on a canvas, classic scripts, art in code, Web Audio). The sport is a setting (`SETTINGS.sport`), and `?sport=tennis` or `?sport=badminton` picks it, which is how the hub's two cards open the same page.

```
courts/
  src/
    core.js     helpers, load/save (keys start with rallypoint.), SETTINGS, KEYMAPS (kb solo, kbA and kbB for two players), Device, Input (menus), Touch (joystick + Hit/Lob), Sfx
    sim.js      SPORTS, SURFACES, TLEN/BLEN match lengths, CPU_LV, flight(), simFlight(), solveShot(), TennisScore, BadScore, Player, Match (rules, serve, hitting, CPU)
    render.js   camera (setCam/proj/fitCam), cached court+stadium and net layers, players, ball or shuttle, scoreboard, banners, prompts
    ui.js       Game (the match and the demo match behind the menus), UI (DOM menus), the frame loop, boot()
    shell.html  HTML and CSS; build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html (single file, about 90 KB)
  tests/        headless.js (loads sim.js in Node), logic.js, flows.js
```

**Physics.** Metres; `x` across, `y` along (net at 0, the near player on `y < 0`), `z` up. `flight()` is the single step for everything (1/240 s): quadratic drag (`k`, tiny for a tennis ball, 0.19 for a shuttle so it slows to about 7 m/s), a topspin dip, the net (a tape clip may dribble over), and either a bounce (tennis, surface `e` and `mu`) or a landing (shuttle). Surfaces: hard (true bounce), clay (slower, higher: longer rallies), grass (low and fast).

**Shots.** `solveShot` bisects launch speed at a fixed angle until the ball lands on the target, then steepens until it clears the net by the shot's margin; for a shuttle out of range it flattens a steep shot instead (drag makes the best angle well under 45°). Shot kinds: tennis `drive`, `smash`, `lob`, `drop`; badminton `smash`, `drive`, `clear`, `drop`, `netshot`, `lift`. The target comes from the stick (or the CPU's choice); scatter grows with a poor contact (distance and height), power and an assisted swing.

**Hitting.** A human presses Hit or Lob before the ball arrives (`P.ready`, moving at 40% speed while charging, power builds over 0.5 s, gives up after 1.6 s). `tryHit` fires when the ball is in reach and at the sweet spot, about to leave reach, about to bounce, or moving away. Swing assist (default on) hits for a human who did not press, weaker and less accurate. The CPU always swings when the ball is in its zone.

**Rules.** Tennis: the serve must land in the diagonal box (`inBox`); a net cord that lands in is a let; two faults lose the point; a ball must bounce before the receiver can return a serve; volleys are allowed in the rally; a second bounce or a ball reaching the fence after a good bounce wins the point. Badminton: rally scoring, serve from the right on an even score into the diagonal court beyond the short service line (singles: up to the back line), lands in or out. Scoring: `TennisScore` (15/30/40, deuce and advantage, tiebreak at N-all with the serve changing after one point and then every two, sets) and `BadScore` (to 11 or 21, two clear, cap 15 or 30, best of 1 or 3). The ends do not change.

**CPU** (`CPU_LV`: Easy, Medium, Hard). It waits its reaction time after the opponent's shot, predicts the flight with `findContact` (the same `flight()`), stands a forearm's length beside the chosen contact point, and picks a shot from the opponent's position (`cpuChoose`): away from them, lobs or passing shots against a net player, the odd drop shot, and the better CPUs come in behind short balls. Tuning targets (`tests/logic.js` prints a sample): Medium-v-Medium tennis rallies average about 10–15 shots, badminton about 15–20; Hard beats Easy nearly always.

**Tests** (run from `courts/` after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [N]` | Node only: tennis calls, deuce/advantage, break/set/match point, tiebreak serve order, sets; badminton rally scoring, two clear, the cap; the solver's accuracy; serve in/fault/double fault/let, long/wide/line-is-in/net; badminton service court; every match length finishes with no NaN; Hard beats Easy. Expect `logic ok`. |
| `flows.js OUTDIR` | menus and the sport row, a keyboard serve, a real ready-and-swing that sends the ball back, pause, a fast-forwarded match to the result screen, Play again, two players on one keyboard (F does not serve for Player 2, Period does), `?from=resort&sport=…`, a phone's joystick and Hit button. Expect `flows ok`. |

**Not done yet:** online play (the `shared/net.js` host model would fit: the host runs `Match`, guests send stick and buttons), doubles, changing ends, a ball-tracking line review, and sound checked by a person.

## Online play: `shared/net.js`

Shared by both games and concatenated into their builds. WebRTC with a star topology: the host links to each guest, up to 3. Each link has two data channels: `r` (reliable, ordered) and `u` (unreliable, `maxRetransmits: 0`, for snapshots).

**Signalling is a manual code swap.** `Net.invite()` makes an offer and waits for address gathering (no trickle ICE, at most `cfg.gatherMs` 4000 ms), then packs it into a code: JSON, deflate-raw with `CompressionStream` where available, base64url, with a one-letter tag (`z` compressed, `j` plain). The guest's `Net.join(code, name)` returns the reply code, and the host's `Net.accept(reply)` completes the link. Codes are about 600 characters. The only server involved is the public STUN server in `cfg.ice` (Google's). There is no TURN, so strict NATs can fail to connect.

**API.** `Net.cfg`, `supported()`, `role` (`'host'`, `'guest'` or `null`), `id`, `count`, `peers()`, `rtt(id)`, `on(event, fn)` and `off`, `host()`, `invite()` → `{id, code}`, `accept(code)`, `cancelInvite()`, `kick(id)`, `join(code, name)` → reply code, `send(m, {fast, to})`, `close()`. Events: `peer` (host: a guest's name arrived), `open` (guest: linked), `msg` (m, from), `leave` (id, why), `fail` (a link dropped before it opened). Pings run every second, and a link with no message for `cfg.timeoutMs` (8000 ms) is dropped. Messages starting with `_` are internal.

**Trade-offs and next steps** are in `notes.md` §2. The owner's current decision: keep the code swap. Short room codes through Trystero (public trackers) or an own Cloudflare Worker can replace it later inside `net.js` without changing the games.

`node shared/tests/net.js` (from the repo root) links three pages, checks names, a rejected bad code, both channels, targeted sends, ping, a clean leave and a timeout. Expect `net ok, no errors`. Every online test sets `Net.cfg.ice = []`, so nothing leaves the machine.

## The resort hub

`resort/src/index.html` is one self-contained page: a night sky with a small stadium, a card for each open game (Sevens Rush, Starlight Lanes, and Tennis and Badminton, which both open Rally Point in `courts/`) and smaller "coming soon" cards (Volleyball, Golf, Gridiron, Ultimate, Hockey, Racing, Chess). All art is drawn on canvases once per resize. Nothing animates, so the page idles at zero CPU. Arrow keys and gamepads move between cards by screen position, and gamepads are polled only while one is connected. The last game played is remembered (`resort.last`) and its card says "Play again".

**Lazy loading.** Each game is a separate page. The hub links to `<game>/index.html?from=resort`, and with that query each game shows a "← Resort" button on its title screen and "Back to the resort" in its main menu, both going to `../index.html`. The file names are spelled out so the site also works opened straight from disk: `file://` does not serve a folder's `index.html` and shows a file listing instead. The hub loads no game code, and leaving a game frees everything it used.

**Build.** `node resort/build.js` rebuilds Sevens Rush's `web/` and bowling's `index.html` (skip that with `--no-games`), and Rally Point's `courts/index.html`, then assembles `site/`: `index.html` (the hub), `sevens-rush/` (a copy of `web/`, without its dotfiles), `bowling/index.html` and `courts/index.html`. About 400 KB in total. `site/` is generated and gitignored. To try it, open `site/index.html` directly, or run `node shared/tests/serve.js site 8080` and open http://127.0.0.1:8080/.

**Deploy.** The resort has no deploy target yet. A natural choice is a new Vercel project serving `site/`. That is the owner's decision, and `sevens-rush.vercel.app` stays as it is.

**Test.** `node resort/tests/hub.js OUTDIR` (repo root, after the build) serves `site/` over HTTP and checks: the cards and their art, that the hub requests no game files, the coming-soon note, keyboard movement, opening and returning from both games (title button and menu item), the "Play again" memory, no sideways scroll on a phone, a tap opening a game, and both games opening and returning with the site loaded from disk. Expect `hub ok`.

**Add a game.** Put it in its own folder with a build. Add an entry to `GAMES` in `resort/src/index.html` with an art function, copy its build in `resort/build.js`, support `?from=resort` in its menu, and extend `resort/tests/hub.js`.
