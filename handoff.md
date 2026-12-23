# Handoff: Soccer and the sports resort

Read this before changing anything. It records what exists, how it works, how it is built, tested and deployed, and the traps found along the way. Most of it covers Soccer. The resort's other parts (Bowling bowling, `shared/net.js`, the hub) are at the end, from "Bowling" on.

## What it is

**Soccer** is a seven-a-side arcade football game for the browser, with local multiplayer for up to four players (two keyboard layouts, gamepads, touch). It started as a request for "accurate Super Liquid Soccer". We deliberately built an **original** game instead: its own name, clubs, art and look. Its mechanics follow what research found about that genre and game (pass / shoot / chip / through ball / sprint with fading stamina / switch player, fouls and cards, set pieces, headers and volleys, keeper saves, cup, penalties). Do not rename it to, or copy assets from, the existing game.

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
- `rob` in `DIFF` is a CPU player's chance to take the ball off a person. `resting()`: with assist on, a controlled player without the ball whose stick has been still for `REST` = 0.7 s plays on by itself.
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

**Touch controls and low power.**
- **Stick.** It floats: `#stick` is an invisible zone over the left 46% of the touch area (the bottom 56% of the screen), and `#ring` is drawn under the thumb where it lands (clamped to stay in the zone). Out of use it rests bottom left. The dead zone is radial, 15% of the radius, and the output is rescaled so it starts at 0. Size comes from `--s` (38% of the short side, 120 to 190 px) and the buttons from `--b` (19% of the short side, 60 to 92 px), both set on `#touch` in `shell.html`, with notch padding. Every control is its own pointer capture, so move plus shoot works. `releaseTouch()` clears the stick and buttons whenever a menu opens, because a menu hides `#touch` under a held thumb and the release never arrives.
- **Labels.** `touchLabels()` renames the three action buttons each frame: Pass, Shoot and Lob with the ball (and on set pieces), Tackle and Slide without it, Throw and Kick when your keeper holds the ball. The sim already treats the buttons that way. There is no through ball on touch and sprint stays a button (making full stick deflection sprint would clash with sprint plus shoot for a low drive).
- **Portrait.** The camera has a portrait branch for the menu background, but a match is not playable upright: the controls would cover the lower half of a screen where the pitch is only 23 m wide. So `frame()` does not tick the match while `needRot` (touch device, taller than wide, no menu) and `#rotate` explains why. Online guests keep running because their match only mirrors the host. Fullscreen on Android also tries a landscape lock.
- **Canvas scale.** `View.dpr = min(devicePixelRatio, 1.5 on touch / 2 otherwise) * View.res`. A 3x phone used to draw 4 pixels per CSS pixel (old cap 2) and now draws 2.25. `View.res` (0.55 to 1) drops by 0.15 when frames average over 24 ms across 2.5 s, and rises by 0.1 under 13.5 ms. Frames of a still picture are left out of that average, because the 66 ms idle timer would otherwise drop it to 0.55 after a few seconds in any menu. The rise needs a display faster than 60 Hz, so on a 60 Hz screen a drop is permanent.
- **Still picture behind menus.** `DEMO` is never ticked. It only poses the pitch at kickoff behind the menus. `frame()` draws it once, then blurs the canvas into itself with `ctx.filter = blur(2 CSS px)`, and sets `View.still`. A paused offline match counts only while a menu shows (pause menu, result screen), because tests pause with `UI.paused` and no menu and still need `touchLabels` and the HUD. While `View.still` holds and no key, tap or gamepad input came in the last 1.5 s (`lastInputAt`), `frame()` books its next call on a 66 ms timer (`idleTimer`, about 15 frames a second) instead of `requestAnimationFrame`, the same rates as `Loop` in `shared/core.js`. `wake()` (keydown and pointerdown, capture phase) cancels the timer and asks for a frame at once. Gamepad presses are seen at the idle rate, then `Device.poll` sets `lastInputAt`. A hidden page keeps `requestAnimationFrame`, so it gets no frames. Until `View.still` is cleared, the loop skips the match block. `setCamera()` (resize, camera setting), `ensureDemo()` and the web font loading clear it. Online matches keep drawing, because snapshots and the host's game keep running. A browser without canvas `filter` support draws the picture without blur. The first runs before this change measured 87% CPU on the menu and 83% paused (4x throttle). `Sfx.quiet` existed only to mute the demo and is removed.
- **Hidden page.** Browsers send no frames to a hidden page. The game also pauses a running match and `Sfx.hold()` suspends the audio context.
- **Cached per-frame work.** Sky gradient (`View.sky`), the ad boards (`boardTex()` pictures instead of 22 `fillText` calls a frame, rebuilt when the web font loads), goal and flag sort entries (`STATIC_ENTS`), the stand pattern matrix (`PAT_M`). Snow is one path per frame. Default particle counts: rain 120, snow 80 (were 260 and 170).
- **Not changed.** Players are drawn from about 30 vector calls each (`figure()`), the floodlight glow is two large radial fills, and `pollPads()` allocates an array a frame. These are the next costs if a phone is still slow. There is no quality setting.
- **Menus.** Full screen is left out where the Fullscreen API does not exist (iPhone Safari). The first connected gamepad defaults to the home side and the keyboard waits. The main menu footer names the gamepad menu buttons from `keyFor()`. Help shows a touch column on touch devices.

**Modes.** Quick match, Cup (8 teams; other matches are simulated by `simResult`; there is a trophy screen), Penalty shoot-out, and Training (opponents removed except the keeper; free kicks restart play; no clock).

**Persistence (localStorage).**
- `sevensrush.settings`: all settings, plus `helpSeen`.
- `sevensrush.sel`: last teams, formations and controller choices.
- `sevensrush.keys`: key bindings.
- `sevensrush.name`: the name a guest last joined an online game with.

Every access is wrapped in try/catch.

## Online play

Main menu → Online. One device **hosts** and runs the only real simulation. Up to 3 **guests** join, each from their own device, and send nothing but their controls. The connection is `shared/net.js` (WebRTC data channels). The host's screen shows a 6-digit room code, and each guest types it in. Public WebTorrent trackers pass the handshake, then the devices talk directly.

**Lobby** (`render_host`, `render_join` in `online.js`, merged into `UI`). The host screen shows the room code (`Online.inv.code`, "Opening a room…" while `Net.host()` runs, or an error with Try again) and lists guests with their ping and a Remove button. The join screen has a name field and a code field (`#jcode`, spaces allowed). "Choose teams" leads to the **mode screen** (`render_omode`: quick match, cup, penalty shoot-out, training), then the usual teams (or club) screen and the controllers screen, where online guests are tokens like local devices (they start on the away side). The middle column is "CPU · watch": anyone left there spectates. Back from the host screen asks for "Stop hosting" while guests are connected. `UI.sel.online` marks a hosted game and `UI.sel.mode` is the real mode (`exhibition`, `cup`, `shootout`, `training`). The old pseudo-mode `online` no longer exists. Keydown ignores events whose target is an input or textarea (`isTyping` in `engine.js`), so typing a code never drives the game.

**Host side.**
- Each guest is a `Device` of type `net` (`net-<peerId>`). Net devices are **not** in `Devices`, so menus never read them. `Match` keeps them in `this.ndevs` and `tick` polls them right after `Devices`, which keeps the poll-once rule.
- A net device's `poll` reads `dev.remote`, the latest input packet: the stick, a held-button bitmask, and per-button **press counters**. A counter that went up since the last poll counts as a fresh press even if the button was already released, so a tap that falls between packets or a lost fast packet cannot swallow a press.
- `Online.hostStep` runs after each frame of an online match: every 1/30 s it sends a snapshot on the fast (unreliable, unordered) channel, plus any events captured since the last one on the reliable channel. Events are captured by wrapping the `Sfx` methods in `FX_SFX` and `Match.prototype.burst/confetti/netHit` while the online match runs. Banners, toasts and new goals are found by comparing with the previous snapshot.
- Controllers are added with `Match.addCtrl(side, dev, nid)`. The `nid` numbers a controller for the whole match (the label is `P<nid+1>`). A dropped or late-joined controller never renumbers the others, and guests mirror the host's numbers.
- **Modes online.** `startMatch` gets `online: true` for every mode and `broadcastStart` sends `mode` in `start`.
  - Cup: all humans play for the one user club (net devices default to the club side on the controllers screen). The bracket lives on the host. `UI.sendCup` sends it (message `cup`) when the cup starts and after each round. Guests show it read only. `cupPlay` stores `userSide` in the match options.
  - Shoot-out: the same `Match`, `so` travels in the snapshot. A draw in an online cup goes to penalties the same way.
  - Training: co-op against a CPU keeper. Humans sit on the club side only, the other team's outfield is removed in the guest mirror too.
- **Joining a match under way** (`Online.joinLate`, from `guestJoined` when `M.online` and no result yet). The guest gets a controller through `addCtrl` on the side with fewer humans (cup and training: the club side, `opts.userSide`), and the CPU player it picks becomes its player. It is sent `start` alone (`to`) with `g` (goals so far) and `k` (host time of the join). The guest ignores snapshots with `k` at or before that time, because an older one lacks its controller. Other guests learn of the newcomer from the snapshot: `cp` entries carry `[nid, playerIdx, side]` and an unknown `nid` becomes a ghost controller. Dropped `nid`s are remembered (`Online.dead`) so a late snapshot never brings one back. The room stays open during a match, so a guest can join without the host pausing. Pause > Invite players shows the room code again (match stays paused, the lobby's "Choose teams" and "Stop hosting" refuse while a match runs).
- A guest who leaves (closed tab, lost link, timeout, kicked) loses their controller (`dropCtrl`), the CPU takes the player over, and the host sees "X left · the CPU takes over". Pausing on the host sets `pz` in every snapshot. Quitting sends `quit`, and the end of the match sends `end`.

**Guest side.**
- `start` builds a real `Match` from the host's options (including `mode`: shootout, training and cup mirrors differ only in what they show) with `polls:false` and `mirror=true`. It is **never ticked**. Its controllers use placeholder `ghost` devices, except the guest's own, which uses the merged local input device `Online.mdev` (keyboard, pad and touch together, typed after the last one used so hints show the right labels).
- `guestStep` replaces the simulation step in `frame()`: it polls the local devices once, sends input at 60 Hz, then renders about 100 ms behind the host (`BUF_MS`). The host clock offset is the smallest one-way delay seen, drifting slowly up. Positions are interpolated between the two snapshots around the render time, and a jump of over 4 m (replay start, set-piece placement) snaps instead of sliding. Events are queued with the snapshot time `k` and run when the render time reaches it, so sounds line up with the pictures.
- Replays play on guests because snapshots carry the replayed positions. Only the host can skip them.
- The pause menu on a guest is local: the match keeps running behind it. "Leave the game" closes the link. "Host paused" or "Waiting for the host…" (no snapshot for 1.5 s) appear in `#netbar`. If the host leaves, the guest returns to the Online menu with "The host left".

**Messages** (all JSON). `mid` is the host's match counter, and packets from an older match are dropped.

| `t` | Direction, channel | Body |
| --- | --- | --- |
| `in` | guest → host, fast, 60 Hz | `s` sequence (older ones ignored), `x`,`y` stick (−1..1), `b` held bits, `c` press counters. Bits and counters are in `NET_BTN` order: pass, shoot, lob, thru, sprint, swit. |
| `start` | host → guests, reliable | `o`: `home`, `away`, `forms`, `minutes`, `offside`, `weather`, `mode`, `ctrls` as `[{side, who, nid}]` (`who` is a peer id, or `h` for a host device). To a late joiner only (`to`): also `g` (goals so far) and `k` (host time of the join). |
| `cup` | host → guests, reliable | `cup`: the bracket (`user`, `rounds`, `r`, `out`, `won`). Sent when the cup starts, after each round and to a guest who connects between matches. A guest rebuilds it field by field (`guestCup`). |
| `s` | host → guests, fast, 30 Hz | snapshot, see below. |
| `fx` | host → guests, reliable | `k` snapshot time, `e` list of `['s', sfxName, ...args]` or `['m', 'burst'/'confetti'/'netHit', ...args]` or banner/toast/goal entries. The guest runs whitelisted names only. |
| `end` | host → guests, reliable | `r` result (score, pens, winner, potm index), `st` team stats, `g` goals. |
| `quit` | host → guests, reliable | the host abandoned the match. |

**Snapshot** (`Online.snap`): `k` host time in ms, `ph` phase, `pt` phase timer, `c` clock, `h` half, `am` added minutes, `sc` score, `pz` paused, `ex`/`sh`/`fl` excitement, shake, flash, `sco` scorer index, `b` ball `[x, y, z, rot, vx, vy, hot, ownerIdx, heldIdx]`, `r` referee `[x, y, anim, face, card]`, `st` set piece `[type, side, ready, takerIdx]`, `so` shoot-out, `ol` offside line, `cp` controller players `[nid, playerIdx, side]` (a missing `nid` means that controller was dropped, an unknown one joined mid-match), and `p`: 15 numbers per player (`PN`): x, y, z, face, state code (`ST_CODE`, 10 = gone), anim, diveDir, kickT, flags (1 offside, 2 gone, 4 red-carded off, 8 yellow), st, hurtT, charge, chargeK, pose index, stamina. Numbers are rounded to 2 decimals. A snapshot is about 1 KB of JSON, so each guest receives about 30 KB/s.

**Limits.**
- Cup, shoot-out and training work online. In a cup everyone shares one club (no guest-versus-host cup). Training has no result, so the host ends it with End match.
- The room stays open while the host hosts, so a guest can join mid-match at any time. Pause > Invite players only shows the code and the guest list again.
- The mirror derives team directions from the half (or the kicker in a shoot-out) because snapshots do not carry `dir`.
- Guests see the host's state about 100 ms plus the network delay late, and their own player responds after a full round trip. There is no client-side prediction, which is fine on the same Wi-Fi and noticeable on slow links.
- Dust bursts and confetti are re-created on each guest from the forwarded `burst`/`confetti` calls with their own random spread, so they match in place and time but not grain by grain. Rain and snow are drawn by the renderer on each device independently.
- `shared/net.js` uses one public STUN server and no TURN server, so two devices behind strict NATs (some mobile networks, some offices) may fail to connect. The join screen then shows an error.
- `tests/online.js` runs everything on one machine with `Net.cfg.ice=[]` and a local tracker (`shared/tests/tracker.js`).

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
| `mobile.js OUTDIR` | iPhone landscape and portrait emulation. Checks the 1.5 canvas scale cap, the menu match staying still (no steps), the floating stick appearing under the thumb, move and shoot with two thumbs (real touch events through CDP), the context button labels, and that a portrait match waits behind the rotate prompt and runs once the phone is turned. Expect `mobile ok` and `no errors`. |
| `keys.js OUTDIR` | key rebinding, conflict handling, reset, Esc to cancel. |
| `train.js OUTDIR` | Training mode. |
| `setpiece.js` | every set-piece type and kick: the aim follows held input and holds after release, and the kick matches the arrow's plan (receiver, shot line, or landing spot within 12% of the distance). Expect `all set pieces ok`. |
| `clock.js [N]` | N CPU matches: the added-time board is 1–9 minutes, halves end no earlier than `halfEnd()` and at most 7.5 s after it. Prints injuries and stoppage-time goal labels. |
| `online.js OUTDIR` | three pages on one machine (host, a desktop guest and a phone guest) link through the real lobby UI and play about 20 s with scripted keys. Checks guest input moves its player on the host, the guest mirror matches the host's snapshots, events arrive, host pause, a guest dropping (CPU takes over) and the host dropping. Launch flag `--disable-features=WebRtcHideLocalIpsWithMdns` and `Net.cfg.ice=[]` keep it local. Expect `online ok` and `no errors`. |
| `online_modes.js OUTDIR` | a host and two desktop guests: a shoot-out (tally and kicker direction match), training (two humans on the club side, guest keys move the player), a cup (bracket on every device, Bo joins mid-match through Pause > Invite players, a forced win, the next bracket and round), the late guest dropping and the host ending the match. Only its `link()` helper depends on the join screens. Expect `online modes ok` and `no errors`. |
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

**The resort (all games).** Live at https://claude-sports-resort.vercel.app (Vercel project `claude-sports-resort`, id `prj_7M7ckst4ILcMXAjM7yIMsvaEUXSf`, team `team_OXp8Z7TwquYNCJTVB3vUqGjT`). Vercel builds from GitHub, so no file content passes through the agent:
1. Rebuild with `node resort/build.js`, run the tests, and commit and push the rebuilt outputs (`*/index.html`, `sevens-rush/web/`). The Vercel build runs `--no-games` and only copies what is committed. It needs no install step.
2. Call the Vercel MCP `create_deployment` with `name: "claude-sports-resort"`, `target: "production"` and `gitSource: {type: "github", org: "parthibdebnath", repo: "claude-sports", ref: "main"}`. The project's saved settings (build `node resort/build.js --no-games`, output `site`, no framework) carry over.
3. Check: `curl -s https://claude-sports-resort.vercel.app/<path> | sha1sum` against the same file in a local `site/`, then load every page in a browser and check for errors.

The project is not linked to the repo, so a push does not deploy by itself. The `*-parthibdebnaths-projects.vercel.app` URLs are behind Vercel's login. The production domain is public.

`sevens-rush.vercel.app` is the older standalone copy of Soccer and is updated separately (above). The resort's `sevens-rush/` is always the current build.

## Tuning reference (current values)

- Match length defaults to 4 minutes. The clock maps 4 real minutes to 90 game minutes and stops during kick-off setup, goals, replays and half time.
- Player speed is 5.5 + 1.6×pace m/s. Sprint is ×1.3, fading with stamina (drains 0.26/s, regenerates 0.11/s).
- A shot reaches full power after a 0.5 s hold. Power above ~0.84 starts lifting the ball over the bar.
- Keeper save chance: 0.76 + 0.18×keep − 0.36×stretch − 0.025×(speed − 17), plus the difficulty offset.
- Difficulty (`DIFF`) scales decision interval, aim error, speed, tackle aggression, keeper reaction and vision.

## Known limits / ideas

- The audio has never been heard by a person: it was checked only for errors. Gamepad rumble and gamepad support are untested on real hardware.
- Game feel was tuned by simulation and scripted bots, not by human play. Real playtesting feedback should drive the next changes.
- Online play covers quick matches, cups, shoot-outs and training (see "Online play" for its limits). There are no substitutions and no extra time (cup draws go straight to penalties). Injuries are short knocks only. `notes.md` at the repo root compares the online multiplayer options.
- Long balls still produce quite a lot of header exchanges (`stats.js` reports `k_header` around 17 per match, down from about 18–20 after flatter defensive headers and easier chest control).
- The referee is still cosmetic: it follows play and shows cards, but there is no advantage rule and no linesman.
- Ideas not done: a league mode, a team editor, commentary text and a vertical camera orientation. Portrait phones get a rotate prompt, not a layout (see "Touch controls and low power"). The league, team editor and commentary are left out on purpose to keep the game simple, as are substitutions, extra time and linesmen.
- Not measured on real devices: the touch changes and the low-power values below were set by reading code and by emulation, not by timing on a phone.
- Keep the work original (see "What it is"): new names, art and identity.

## Bowling (bowling)

`bowling/` is ten-pin bowling for 1 to 4 bowlers (humans, CPU at three levels, or online guests), built like Soccer: plain JS on a canvas, classic scripts sharing one global scope, art drawn in code, sound from Web Audio.

```
bowling/
  src/
    base.js     storage (localStorage keys start with starlight.), SETTINGS {sound, guide}, the key map, Input, Sfx, all built from shared/core.js
    sim.js      L lane constants, Lane (ball and pin physics), scoreCard, frameState, isSplit, CPU_LEVELS, cpuPlan, cpuThrow
    render.js   camera and projection, the alley (7 lanes, neon signs), pins, ball, bowler, HUD (scoreboard, meters, banners, rack icon), Confetti
    ui.js       Game (turn phases, aiming, scoring, camera), UI (DOM menus), Touch, busy() and the frame function, boot()
    online.js   online play over shared/net.js: lobby screens, host relay, guest mirror. Ends with boot()
    shell.html  HTML and CSS. build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html (single file, about 100 KB, about 25 KB gzipped)
  tests/        logic.js, flows.js, online.js
```

Load order: `../shared/core.js` → base → sim → render → `../shared/net.js` → ui → online. Run `node bowling/build.js` after any change in `bowling/src/`, `shared/core.js` or `shared/net.js`. There is no minified build yet, because the single file is small.

**Low power.** The loop is `Loop` from `shared/core.js`, driven by `busy()` in `ui.js`. Frames run on `requestAnimationFrame` while a ball rolls, a CPU bowls, the camera moves, confetti falls, a key or pad button is held, or the game is online. They also run for 1.5 s after any key, tap or pad input. Otherwise a 66 ms timer drives them (about 15 per second), which covers menus, a human lining up (`pos`, `aim`, `spin`, and `power` before the hold) and the result screen. A paused game and a hidden page run nothing. Hiding the page also calls `UI.pause()` and suspends audio. Behind a menu in an offline game, `frame` draws the alley once, blurs the canvas into itself (`ctx.filter = blur(2 CSS px)`) and stores the scene key (players count plus phase) in `Cam.still`. It draws again only when that key changes, after `resize()`, or while confetti falls. The main menu's slow camera sway therefore stops while a menu shows. New animation must make `busy()` true or it will run at 15 per second. Caches that replace per-frame work: the room gradient, the lane wood gradients (by projected extent), a ceiling-light sprite, one ball sprite per colour, the scoreboard card per bowler (`cardOf`), the aim guide path (recomputed when the aim changes) and the pin sort list. Neon signs and result banners use a wide faint stroke as their glow instead of `shadowBlur`. Pin shading still builds one gradient per pin per frame. The context is created with `alpha: false`.

**Lane physics** (`Lane` in `sim.js`, fixed step 1/240 s). Metres, with `x` down the lane from the foul line (head pin at `L.len` 18.29) and `y` across it (half width `L.hw` 0.527). The ball skids on the oil until `L.oil` (11.5 m) and then hooks by its spin. Pins are short cylinders with tilt: states `up`, `wobble`, `fall`, `down`, `gone` (past `L.pit`). Ball-pin and pin-pin contacts are simple impulse responses, tuned for a lively, cartoonish scatter, not accuracy. A ball past `L.pit` drops into the pit and is no longer drawn. `lane.events` collects `pin`, `clack`, `gutter` and `pit` for sounds.

**Turn phases** (`Game.phase`): `intro`, then `pos` (walk left and right), `aim` (swing the arrow), `spin` (curve meter), `power` (hold and let go), then `roll`, `settle`, `result`, `sweep` (the rake clears fallen pins before a second ball), `cpu` (CPU turns), `over`. Backspace steps back through the aiming phases. `Input` latches a key tap, so a press shorter than one frame still counts.

**CPU** (`CPU_LEVELS`). `cpuPlan` picks a line for the standing pins (pocket for a full rack, cross-lane for corner spares), and `cpuThrow` adds per-level error to aim, power, spin and hook. Hard has `aim` 0.0009, `pow` 0.018 and `spin` 0.025. One run of `tests/logic.js` (300 first balls per level) gave Easy 7.44 pins and 21% strikes, Medium 8.51 pins and 33%, Hard 9.08 pins and 41%. Whole-game averages in that run: Easy 129, Medium 149, Hard 196. The strike rate varies by about 4 points between runs, so `logic.js` requires Hard to beat Medium by 0.4 pins and to strike more often. To raise Hard's strike rate further, check `cpuPlan` (the pocket offset and power 0.72) before shrinking the errors.

**Scoring.** `scoreCard(rolls)` returns per-frame marks and running totals (`null` until a strike's or spare's bonus balls exist). `frameState(rolls)` gives the current frame, ball number, whether the rack is fresh and whether the game is done, including the tenth-frame bonus balls.

**Online.** The host runs every throw. A guest aims on its own device (its own `pos`/`aim`/`spin`/`power` phases run locally), sends its aim 30 times a second so others can watch, and sends `throw` on release. The host checks the sender is the current bowler and the phase is an aiming one, clamps the values, then calls `Game.release`. Host to guests:

| `t` | Channel | Body |
| --- | --- | --- |
| `st` | reliable, on every phase change | `gid` game counter, `ph` phase, `cur` current bowler, `ps` host paused, `msg` result banner, `pl` players `[{n, c, cpu, rid, r rolls, sk streak}]`, `rk` standing pins as a 10-character `0`/`1` string |
| `aim` | fast, 30 Hz while aiming | `ph`, `y0`, `ang`, `spin`, `pw`, `mt` (meter time) |
| `ln` | fast, 30 Hz while rolling | `lt` lane time, `ev` sound events, `b` ball `[x, y, z, rot, gutter, done, speed]`, `p` per pin `[state, x, y, tilt, dx, dy, wobble, z]` |
| `lobby` | reliable | the host went back to the lobby |

Guests draw the lane about 80 ms behind the newest `ln` snapshot, interpolating ball and pins. A guest who drops becomes a Medium CPU named "Name (CPU)". When the host leaves, guests return to the Online menu with "The host left the game". A player belongs to this device when `mine(P)` is true (`P.cpu < 0` and `P.rid` equals this device's net id, or `''` on the host). The best score is saved only for this device's players. Online players' names are saved as `starlight.name`.

**Tests** (run from `bowling/`, after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [N]` | scoring cases (300, all spares, tenth-frame bonuses, pending totals, marks), frame states, splits, gutter balls, a straight ball, NaN-free physics and settle times, CPU levels ranked in order, Hard at least 0.4 pins above Medium and striking more often, Hard converting corner spares, 8 fast CPU games. Expect `logic ok`. |
| `flows.js OUTDIR` | title, settings saved, help, setup slots, a real keyboard turn (move, aim, step back, hold power), pause freezing the clock, a fast-forwarded game to the result screen, best score saved, Play again, Quit, and the resort link with `window.RESORT` set. Expect `flows ok`. |
| `online.js OUTDIR` | a host, a desktop guest and a phone guest link through the real lobby (including a bad code), play a frame each on their own keyboards, compare score cards on all three, compare the guest's lane with the host's after a throw, drop the phone (CPU takes over), finish, Play again and the host leaving. Expect `online ok`. |

## Can a person play it? (shared/tests/play.js)

The owner found the air hockey puck far too fast, and the tests had not: their bots saw everything at once. Since December 2026 `node shared/tests/play.js` opens each real page, starts a match from its menu with the settings a newcomer finds, and plays it with real key and mouse events and late hands on a made-up clock. The people (newcomer, regular, expert) are numbers in `<game>/tests/person.js`, which the game's `logic.js` uses too.

It checks that the first match is on Easy, keys do something, the match ends, a newcomer wins 40 to 95% (30 to 95% in races against three), and that whatever comes at them can be answered: half of the time in 0.85 s or more, in the worst tenth 0.55 s (Medium 0.65 and 0.42, Hard 0.5 and 0.32). `N`, `KIND` and `LEVEL` pick other pairings. The clock is made up, so several runs can go side by side. Chess and Wiki Race wait for the player and are not in it.

Share of matches won (12 to 24 each, so give or take 12 points). `before`: a newcomer with the old defaults, 4 matches, measured with an earlier version of the test that was somewhat too harsh.

| Game | before | newcomer, Easy | regular, Medium | expert, Hard | minutes | s to answer, half / worst tenth |
| --- | --- | --- | --- | --- | --- | --- |
| airhockeyKeys |  | 75 | 56 | 75 | 5.4 | 1.00 / 0.58 |
| airhockey | 0 (Medium) | 94 | 83 | 67 | 4.2 | 1.05 / 0.68 |
| basketball | 0 | 50 | 42 | 42 | 2.5 |  |
| football |  | 69 | 33 | 58 | 3.0 |  |
| frisbee | 0 | 56 | 33 | 42 | 4.9 |  |
| icehockey | 75 | 94 | 50 | 58 | 3.8 |  |
| pool | 75 | 50 | 25 | 67 | 3.3 |  |
| skiing | 0 | 50 | 63 | 38 | 0.8 |  |
| sumo | 75 | 94 | 50 | 33 | 1.1 |  |
| tabletennis | 75 | 88 | 83 | 25 | 2.9 | 1.25 / 0.70 |
| curling | 25 | 69 | 42 | 42 | 4.2 |  |
| dodgeball | 25 | 63 | 25 | 42 | 1.0 | 1.05 / 0.75 |
| waterslides | 25 | 69 | 44 | 19 | 0.8 |  |
| athletics | 50 | 38 | 33 | 42 | 2.0 |  |
| bumper | 25 (Medium) | 47 | 25 | 17 | 2.8 |  |
| pinball | 75 | 46 | 25 | 13 | 1.2 |  |
| carfootball | 100 | 63 | 33 | 33 | 2.5 |  |
| volleyball | 0 (Medium) | 75 | 42 | 42 | 6.4 |  |
| golf |  | 44 | 58 | 33 | 4.6 |  |
| wordbomb | 75 | 31 | 58 | 67 | 2.8 |  |
| tennis | 0 (Medium) | 81 | 58 | 50 | 3.8 | 1.47 / 1.32 |
| discgolf |  | 94 | 67 | 25 | 5.8 |  |
| racing | 0 (Medium) | 50 | 67 | 33 | 1.8 |  |
| badminton | 0 (Medium) | 63 | 58 | 67 | 3.1 | 1.47 / 0.73 |
| soccer | 0 | 83 | 67 | 50 | 5.0 |  |
| bowling |  | 81 | 42 | 42 | 5.0 |  |

**Traps found on the way.**

- A quick bot in plain Node is not a person: the same numbers through real keys, one frame late, can win half as often. Trust play.js for the level, logic.js for the rules.
- Any press judged within about 50 ms must allow for a screen and a keyboard, which are 20 to 60 ms late (`own` in Athletics and Table Tennis).
- A person who does nothing for a moment should not be punished: Soccer plays on, Tennis walks to the ball.
- A bot that wins or loses everything after a small change usually has a stuck button. Check that first.
- Nobody has measured this with real people or on a real phone.

## Controls across the resort

`CONTROLS.md` is the standard: every action has a role (a, b, x, y, hold, l / r), and the role fixes its keys, gamepad buttons and touch position. `KEYSET` and `stdKeys()` in `shared/core.js` implement it for the games on the shared core. Soccer (`KEYMAPS` in `engine.js`) and Tennis and Badminton (`KEYMAPS` in `courts/src/core.js`) copy the same keys. `node shared/tests/controls.js` loads every built game and checks its real key map.

Changes made when the standard was introduced (December 2026): Soccer's Space moved from sprint to pass (sprint is Shift only), and player 1's C/V/B/F alternates became F/G/R/T. Tennis and Badminton's lob left Shift, X and the triggers (now K or G, B on a gamepad). Bowling, golf and Disc Golf dropped X as back (K, G or Backspace). Air Hockey's and Bumper Cars's player 2 act moved from right Shift to . or Enter. Racing's player 2 reset moved from / to ;, and gamepad X no longer brakes. Saved Soccer rebinds still win over the defaults.

## Tennis and Badminton (courts)

`courts/` is one game with two sports, built like the others (plain JS on a canvas, classic scripts, art in code, Web Audio). The sport is a setting (`SETTINGS.sport`), and `?sport=tennis` or `?sport=badminton` picks it, which is how the hub's two cards open the same page.

```
courts/
  src/
    core.js     helpers, load/save (keys start with rallypoint.), SETTINGS, KEYMAPS (kb solo, kbA and kbB for two players), Device, Input (menus), Touch (joystick + Hit/Lob), Sfx
    sim.js      SPORTS, SURFACES, TLEN/BLEN match lengths, CPU_LV, flight(), simFlight(), solveShot(), TennisScore, BadScore, Player, Match (rules, serve, hitting, CPU)
    render.js   buildClub (tennis: garden club, three floors) and buildHall (badminton: market hall in the rain) on shared/stage.js, camera, players and 3D rackets, ball or shuttle, scoreboard, banners, prompts
    ui.js       Game (the match and the demo match behind the menus), UI (DOM menus), the frame loop, boot()
    shell.html  HTML and CSS; build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html (single file, about 330 KB with the 3D stage)
  tests/        headless.js (loads sim.js in Node), logic.js, flows.js
```

**Physics.** Metres; `x` across, `y` along (net at 0, the near player on `y < 0`), `z` up. `flight()` is the single step for everything (1/240 s): quadratic drag (`k`, tiny for a tennis ball, 0.19 for a shuttle so it slows to about 7 m/s), a topspin dip, the net (a tape clip may dribble over), and either a bounce (tennis, surface `e` and `mu`) or a landing (shuttle). Surfaces: hard (true bounce), clay (slower, higher: longer rallies), grass (low and fast).

**Shots.** `solveShot` bisects launch speed at a fixed angle until the ball lands on the target, then steepens until it clears the net by the shot's margin; for a shuttle out of range it flattens a steep shot instead (drag makes the best angle well under 45°). Shot kinds: tennis `drive`, `smash`, `lob`, `drop`; badminton `smash`, `drive`, `clear`, `drop`, `netshot`, `lift`. The target comes from the stick (or the CPU's choice); scatter grows with a poor contact (distance and height), power and an assisted swing.

**Hitting.** A human presses Hit or Lob before the ball arrives (`P.ready`, moving at 40% speed while charging, power builds over 0.5 s, gives up after 1.6 s). `tryHit` fires when the ball is in reach and at the sweet spot, about to leave reach, about to bounce, or moving away. Swing assist (default on) hits for a human who did not press, weaker and less accurate. The CPU always swings when the ball is in its zone.

**Rules.** Tennis: the serve must land in the diagonal box (`inBox`); a net cord that lands in is a let; two faults lose the point; a ball must bounce before the receiver can return a serve; volleys are allowed in the rally; a second bounce or a ball reaching the fence after a good bounce wins the point. Badminton: rally scoring, serve from the right on an even score into the diagonal court beyond the short service line (singles: up to the back line), lands in or out. Scoring: `TennisScore` (15/30/40, deuce and advantage, tiebreak at N-all with the serve changing after one point and then every two, sets) and `BadScore` (to 11 or 21, two clear, cap 15 or 30, best of 1 or 3). The ends do not change.

**CPU** (`CPU_LV`: Easy, Medium, Hard, Expert; since December 2026 it goes on with its last move while it reads a shot, `P.pace` is as fast as the time to the ball asks for, and which side of the ball it takes, `P.hand`, is decided once per shot). It waits its reaction time after the opponent's shot, predicts the flight with `findContact` (the same `flight()`), stands a forearm's length beside the chosen contact point, and picks a shot from the opponent's position (`cpuChoose`): away from them, lobs or passing shots against a net player, the odd drop shot, and the better CPUs come in behind short balls. `wide`, `away` and `short` say how near the lines, how often away from the opponent and how often short a level plays, and each sport's `sure` scales a level's feet and accuracy for that sport. A rally wears a CPU down (`TIRE`, `TIRE_FROM`), so none lasts for ever. A quick tennis match (`quick` in `TLEN`) ends its second deuce, or 7-all in the tie-break, with one deciding point: one match of nothing but deuces ran past 15 minutes. With swing assist on, once a person presses swing their feet go to the ball and the stick only aims: before, pointing at a corner walked them away from the ball. Tuning targets (`tests/logic.js` prints a sample): Medium-v-Medium tennis rallies average about 10–15 shots, badminton about 15–20; Hard beats Easy nearly always.

**Tests** (run from `courts/` after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [N]` | Node only: tennis calls, deuce/advantage, break/set/match point, tiebreak serve order, sets; badminton rally scoring, two clear, the cap; the solver's accuracy; serve in/fault/double fault/let, long/wide/line-is-in/net; badminton service court; every match length finishes with no NaN; each level beats the one below. Second argument: rules, tennis or badminton. Expect `logic ok`. |
| `flows.js OUTDIR` | menus and the sport row, a keyboard serve, a real ready-and-swing that sends the ball back, pause, a fast-forwarded match to the result screen, Play again, two players on one keyboard (F does not serve for Player 2, Period does), the resort link with `window.RESORT` set and `?sport=badminton`, a phone's joystick and Hit button. Expect `flows ok`. |

**Not done yet:** online play (the `shared/net.js` host model would fit: the host runs `Match`, guests send stick and buttons), doubles, changing ends, a ball-tracking line review, and sound checked by a person.

## Mini Golf (golf)

`golf/` is nine-hole mini golf for 1 to 4 players (any mix of humans and CPU at three levels, hot-seat), built like the other games: plain JS on a canvas, classic scripts in one global scope, art drawn in code, sound from Web Audio. There is no online play and `shared/net.js` is not in the build. `logic.js` and `flows.js` pass. Nobody has played it yet.

```
golf/
  src/
    base.js     on top of ../../shared/core.js: store('golf.') with load/save, SETTINGS {sound, guide}, KEYS, Input (createInput), Sfx (createSynth)
    holes.js    HOLES: the nine hole definitions (outline, tee, cup, blocks, posts, sand, water, slopes, movers). The format is described at the top
    sim.js      constants, prepareHole, Ball (physics), applyShot, previewPath, path-distance field, scoring, CPU_LEVELS, Planner, planNow, cpuShot
    render.js   view matrix (turns a quarter turn for portrait), the course layer, balls, aim guide, HUD, Confetti
    ui.js       Game (turn phases, strokes), Aim (mouse and touch slingshot), UI (DOM menus), the frame loop, boot()
    shell.html  HTML and CSS. build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html
  tests/        logic.js, flows.js
```

Load order: `shared/core.js` → base → holes → sim → render → ui. Run `node golf/build.js` after any change in `golf/src/`. There is no minified build.

**Shared core use.** `resize()` calls `fitCanvas` (pixel ratio capped at `DPR_CAP`, 1.5). `boot()` starts `Loop` with `busy = View.dirty || Game.animating() || Input.active || Game.drag`, so a still aim screen or menu runs frames at the idle rate and `frame` still draws only when `Game.key()` or `View.dirty` changed. Behind a menu each such redraw blurs the canvas into itself (`ctx.filter = blur(2 CSS px)`), like the other games. A hidden page runs nothing and its audio is suspended. Golf does not use `Stepper`: `Game.update` keeps its own accumulator because the CPU and `shoot()` adjust it, so the perf preset has no steps value. `node shared/tests/perf.js golf` has a preset.

**Physics** (`Ball` in `sim.js`, fixed step 1/240 s, metres, `x` right and `y` down the page). Ball radius `R` 0.17, cup radius `CUP` 0.32, full power `VMAX` 10 m/s. Grass slows the ball by a constant 0.9 m/s² plus drag 0.5 per second. Sand uses 4.5 and 1.5. Walls give back 0.78 of the speed, and only impacts faster than 0.5 m/s bounce. A slope adds an acceleration and must stay below 0.85 m/s² so a ball can rest on it. A ball is at rest after 30 steps without motion, and any shot is cut off after 30 s. Speed is capped by `VMAX` (0.042 m a step), so a ball cannot tunnel through the 0.5 m gaps of the movers.

**The cup.** A ball inside the cup radius drops in when its speed is below `VCAP` 3.0 scaled by `1 - 0.6 * d / CUP` (slower is needed near the rim). Faster balls get a pull of up to 7 m/s² toward the centre that curves slow near misses in and lets fast ones skip across.

**Water and limits.** A ball whose centre enters a water polygon stops, `Game.shotEnd` adds one stroke, and the ball returns to the spot of the last stroke. At par + 6 strokes (`OVER`) the ball is picked up and the card records par + 6.

**Moving parts.** Windmill arms (`spin`) and sliders (`slide`) are rectangles posed by `pose(h, tick, out)` from the ball's tick count. Periods are whole numbers of steps, and `h.cycle` is their least common multiple, so a plan made for tick T is also correct at T + `cycle`. Movers act only while a shot is live. A resting ball is not pushed.

**Holes** (par): 1 Warm-Up Strip (2), 2 Elbow Room (3), 3 Dune Crossing (3), 4 Sidehill Slalom (2), 5 Over the Wall (3), 6 Plank Crossing (2), 7 Windmill Wobble (2), 8 Slider Gate (3), 9 Grand Finale (4). Total par 24. Each par is the Medium CPU's average on the hole, rounded up, from one run of `logic.js 3` (Medium per hole 1.3, 2.7, 2.7, 1.3, 2.7, 1.3, 1.7, 2.3, 3.7, about 19.7 a round). Easy averaged 29.7 and Hard 16.0 in that run.

**Turn phases** (`Game.phase`): `intro`, `aim`, `cpu`, `roll`, `settle`, `sunk`, `water`, `pick`, `holeend`, `over`. Players alternate one stroke at a time. The start player of hole n is n modulo the player count. `Game.shoot({angle, power})` is the single entry point for a stroke, so an online mode can send exactly that object. `Game.fast` collapses every timer and runs shots to the end in one call, which the tests use.

**Input.** Mouse and touch: press anywhere, drag back (slingshot), release. Power is the drag length over `clamp(min(W, H) * 0.3, 90, 200)` pixels, with a 14 px dead zone. Keyboard: ← → aim, ↑ ↓ power, Space shoots. Gamepad uses the same actions as bowling.

**CPU** (`CPU_LEVELS`: Easy aim 0.075 rad and power 0.18, Medium 0.04 and 0.12, Hard 0.02 and 0.06). `Planner` tries shots on the real physics: 36 even angles plus bank-route angles at 8 powers, a 5 by 5 refinement round the best 6, then a nudge check on the best sinking shots. Shots are scored by the path distance to the cup (`fieldOf`), with a large bonus for sinking and a penalty for water and sand. All levels plan alike, and `cpuShot` adds the level's Gaussian error. `Planner.run(ms)` works in slices (6 ms a frame) so the page stays smooth, and `planNow` runs one to the end and caches it by hole, position and `tick % cycle`. On moving holes the CPU waits for its tick, or a whole number of cycles later.

**Drawing.** The static course is drawn once into an offscreen canvas and rebuilt only when the hole or the window size changes. Each frame only draws movers, balls, the guide and the HUD, and a frame is skipped unless the aim, turn, size or a moving part changed (`Game.key()`, `Game.animating()`, `View.dirty`). Nothing allocates per frame in the physics. The aim guide is a straight ray with one bounce, and it ignores slopes, sand and movers. Debug hook: `window.__golf`.

**Known limits.** The CPU plans on the exact physics, so Hard plays far under par (it made hole 1 in one every time). A person has not played the course, so the pars may still be wrong for people. There is no replay, no minified build and no stroke-by-stroke undo.

**Tests** (run from `golf/`, after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [N]` | scoring words and totals, hole data (tee and cup on dry ground, whole-tick periods), 400 random shots per hole (inside the course, no NaN, bounded time, correct resting state), sand, water, slope, bank and cup rules on test strips, the game flow for a hole in one, a water penalty and a pick-up, planner slicing, repeat after one mover cycle, CPU levels ranked in order, Hard finishing every hole within the limit over N rounds (default 6), and a four-CPU round. It takes a few minutes. Expect `logic ok`. |
| `flows.js OUTDIR` | title, settings saved, help, setup slots, a real keyboard stroke, a CPU turn, a mouse drag stroke, pause freezing the clock, the scorecard, a fast-forwarded round to the result screen, best round saved, Play again, Quit, a portrait phone and the resort link with `window.RESORT` set. Expect `flows ok`. |

## Racing (racing)

`racing/` is top-down track racing on three circuits. It is built like bowling: plain JS on a canvas, classic scripts in one global scope, art drawn in code, sound synthesised with Web Audio. One person races five CPU drivers, two people share one screen and keyboard, or up to four race online (a host and three guests, with CPU drivers in the other cars). `logic.js` and `flows.js` passed before multiplayer was added. Two-player and online play have not been run yet, and nobody has played it.

```
racing/
  src/
    base.js     on top of ../shared/core.js: store('racing.') (localStorage keys start with racing.), SETTINGS {sound, units}, Input (core input plus analog gamepad and Y reset), playerInput, Sfx (engine, tyres), seeded rng, gaussOf, hashStr, mod, wrapPI
    sim.js      constants, TRACKS (3), Track, buildLine (racing line and speed plan), cpAdvance (checkpoints), Car, Race (rules, CPU driver, collisions)
    render.js   pre-rendered track art and minimap, car sprites, camera, particles, HUD
    ui.js       Game (race flow, banners, best laps), UI (DOM menus), Touch, the frame loop
    online.js   Online (host lobby, join, controls and snapshots, interpolation), boot() last
    shell.html  HTML and CSS. build.js inlines the JS at /*__GAME__*/
  build.js      -> index.html
  tests/        logic.js, flows.js
```

Load order: `../shared/core.js` → base → sim → render → `../shared/net.js` → ui → online. Run `node racing/build.js` after any change in `racing/src/`. The debug hook is `window.__race`, which includes `Online` and `Net`.

**Shared core use.** `fitCanvas` sizes the canvas (backing store capped at `DPR_CAP`). Each `Race` has a `Stepper(STEP, 8)` (`race.st`), and `drawView` interpolates with `race.st.alpha`. `Loop` runs `frame(dt)`. Behind any menu (main menu, pause, results) `busy()` is false and the scene is a still picture: `frame()` draws it once, blurs the canvas into itself with `ctx.filter = blur(2 CSS px)`, and sets `Cam.still`. `resize()` and `startDemo()` clear it. The demo race is never simulated. It shows the grid of the selected track. A browser without canvas `filter` support draws it without blur. A hidden page pauses the race and suspends audio. The engine voice reuses the filter and gain of `loopNoise` with its noise source stopped, because the core exposes no compressor node. `gaussOf(r)` is the seeded normal draw for the CPU wobble, the core's `gauss` uses `Math.random`. Check it with `node shared/tests/perf.js racing`. Exception: behind a menu `busy()` stays true for a guest's online race, which goes on and keeps drawing. A host's menu pauses the race for everyone and shows the still picture, while the network work still runs every frame.

**Players and input.** Keys follow `CONTROLS.md` (`stdKeys` in `base.js`). W A S D are player 1 (`left`, `right`, `up`, `down`), with `reset` on R (a mnemonic extra), T or I. The arrow keys are player 2 (`left2`, `right2`, `up2`, `down2`), with `reset2` on ; (or Num 5). With one person on the device, `playerInput(out)` reads both key sets, touch and every gamepad, so the single-player controls are unchanged. With two, `playerInput(out, 0)` reads W A S D, touch and the first gamepad, and `playerInput(out, 1)` reads the arrows and the second gamepad. Y on the second gamepad is `reset2`. Menus take both sets through `dirPr` and `dirRep`. Hints use `keyLab()`. The "Players" choice is saved as `racing.players`, apart from `racing.setup`.

**People in a race.** `new Race(T, {humans, names})` makes the first `humans` cars (0 to 4) people, on grid slots `HUMAN_SLOTS` 3, 2, 5, 4. `human: true` still means one. `race.humans` lists them. `race.human` is this device's first car (set by `Game.start`). `race.lead` is the leading person still racing, and the CPU catch-up uses it. `car.local` marks cars driven from this device: only they queue wall and bump sounds and get lap banners. `car.rid` is an online guest's peer id. `car.hitMax` keeps the hardest hit since the host last sent it. The race ends when every car has finished, 10 s after the last person still driving finishes, or at 1500 s.

**Two on one screen.** `drawView(R, focus, alpha, dt, focus2)` frames both cars with 14 m to spare (`CAM_EDGE`) and zooms out to at most 45% of the normal scale (`CAM_OUT`). Past that, `focus` stays on screen and the HUD points an arrow with the name at the other car (`offArrow`). `focus` is the person still racing, otherwise the better placed. The HUD has one box per person (place, lap, name, speed) and no centre speedometer. Banners carry the name. The engine and tyre voices follow the faster car still racing.

**Online** (`online.js`, `Net.cfg.app = 'racing'`). The host runs the Race. It is car 0, and guests take cars 1 to 3 in join order. A guest builds the same grid from `go` (same seed), never ticks it, and places every car from snapshots. Every message except hello and lobby carries the race number `g`.

| Message | Direction | Channel | Fields |
| --- | --- | --- | --- |
| hello | host to a new guest | reliable | name |
| go | host to all | reliable | g, trk, laps (LAP_OPTS index), lv, seed, n (names), rid (peer ids, '' for the host) |
| s | host to all | fast, 30 a second | g, rt (race time), p (host paused), c (per car: x, y, heading, vx, vy, forward speed, slip, surface, brake, checkpoints, place, finish time, best lap or 0, stuck time, hardest hit) |
| lap | host to the guest whose car completed a lap | reliable | g, k (lap or finish), time, n (laps done), place |
| over | host to all | reliable | g, c (per car: place, finish time, best lap, name) |
| note | host to all | reliable | g, text |
| lobby | host to all | reliable | none |
| in | guest to host | fast, 30 a second | g, st, th, br, rs (reset counter) |

- The host accepts `in` only for the current race and the sender's own car, and clamps st to -1..1, th and br to 0..1. A changed `rs` resets the car once, during the race, while it has not finished and the host is not paused. A guest silent for 0.5 s gets zero controls.
- Guests draw 80 ms behind the newest snapshot, using bowling's catch-up (snap past 0.3 s, otherwise drift 10%). The guest's own car gets `refresh()` for the wrong-way warning. Its engine sound uses the snapshot speed and its own throttle. Thuds come from the hardest-hit value, and lap banners and best laps come from `lap`.
- The host's pause stops the race for everyone and guests see "(host) paused the race". A guest's menu leaves the race running and its car coasts. No snapshot for 1 s shows "Waiting for (host)".
- A guest that leaves becomes a CPU driver named "(name) (CPU)", with a notice everywhere. A guest that joins during a race waits for the next one. If the host leaves, guests return to the main menu with "The host left the race".
- The lobby shows the code, the host's name field, guests with ping and a remove button, circuit, laps, CPU level and Start race. Host results offer Race again, Back to the lobby and End online race. Guests wait or leave.

**Units and axes.** Metres, `x` right, `y` down, heading 0 along `+x`. The track normal is `(-ty, tx)`, the right-hand side, and the lateral offset `d` is positive along it.

**Track.** A closed Catmull-Rom spline through `ctrl` points, resampled about every 4 m. `Track.near()` finds the nearest segment from a hint index (a window of 10 segments, then the whole loop when lost). Walls sit at `wallD = min(half + kerb + 4, minR - 5, gap / 2 - 2)` from the centreline so the offset curves never fold. Surfaces: road (`|d| <= half`), kerb (1.1 m beyond) and grass. `tests/logic.js` checks the clearances on every track.

| Track | Half width | Length | Tightest radius |
| --- | --- | --- | --- |
| Harbour Loop | 8 m | about 990 m | about 37 m |
| Pine Ridge | 7 m | about 1420 m | about 23 m |
| Mesa Run | 7.5 m | about 1390 m | about 26 m |

These figures come from a prototype of the geometry written outside the game. `logic.js` checks the clearances and the length range, not these exact values.

**Car model** (`Car.step`, fixed step `STEP` = 1/120 s). A bicycle model. The heading turns at `fwd * tan(steer * maxSteer) / wb` plus a yaw alignment term. Sideways speed is removed up to a grip limit `G0 * surface.grip * (1 - 0.3 brake) * (1 - 0.2 throttle * steer)`, so past the limit the car slides. Surface grip is road 1.45, kerb 1.3, grass 0.62. Grass also cuts engine power to 55% and adds drag. Engine `acc` 26 m/s², brake 38, top speed 62 m/s, reverse 12.

**Walls and cars.** Each car has two probe circles of radius 1.05 m at ±1 m along its heading. `Car.bound` pushes the car back inside the wall, removes the outward speed (restitution 0.3) and adds a scrape drag. Car against car uses 2 by 2 circle pairs with equal push-out and restitution 0.35. A car that was touched gets a second wall pass. Speed never exceeds 62 m/s, a step moves at most 0.52 m, and the circle radius is 1.05 m, so nothing tunnels.

**Laps.** `cpAdvance` passes only the next checkpoint in order, only for forward movement. There are 16 checkpoints, and checkpoint 0 is the start line. Cutting across, reversing or jittering over the line gains nothing. `Car.cpn` counts checkpoints and `lapsDone = floor((cpn - 1) / 16)`. The grid sits before the line, so crossing it first counts as the start and not a lap. Positions use `progOf`, which is checkpoints passed plus the distance beyond the last one.

**CPU drivers** (`Race.drive`, `buildLine`). The racing line is a shortest-path relaxation inside the track (clamped to half width minus 2.4 m). The speed plan is `min(52, sqrt(0.85 * G0 * 1.45 / curvature))` with a backward braking pass at 17 m/s² and a forward acceleration pass at 12 m/s². Control is pure pursuit with a look-ahead of `5 + 0.32 v` m. A wobble (Ornstein-Uhlenbeck, time constant 2 s) with standard deviation `err` models mistakes. Cars within 16 m ahead and 2.9 m sideways make a driver move over by 3.2 m, and lift when a slower car is under 7 m ahead. Catch-up against the person is plus or minus 2.5% over plus or minus 200 m.

| Level | `spd` | `err` |
| --- | --- | --- |
| Easy | 0.80 | 1.6 m |
| Medium | 0.885 | 0.9 m |
| Hard | 0.95 | 0.3 m |

Each CPU car also has a skill factor of 1 plus or minus 1.5%. The person starts fourth.

**Stuck cars.** A car under 2 m/s on grass, against a wall or facing backwards is reset 4 m back on the centreline after 3 s (person) or 2 s (CPU). A CPU car facing the wrong way for 4 s is reset too. R resets the person's car at once.

**Rendering.** `makeArt(T)` draws the whole track once to an offscreen canvas (about 4.2 million pixels at most, so about 17 MB) and a minimap. Only one track's art is kept (`releaseArt`). Cars are baked sprites. The camera is fixed north-up with a short look-ahead. For one person the zoom is fixed (`camOne`) and the camera moves in whole pixels, so tiles, trees and huts are copied at their own size; the zoom that eased with speed was dropped in December 2026 because it rescaled the whole screen every frame. Two on one screen still zoom. Smoke, dust and skid marks use a pool of 90 particles and the art canvas. The device pixel ratio is capped at 1.5. The menu background is a still, blurred picture of the cars on the grid.

**Known limits.**
- The art canvas is upscaled about 1.5 to 2.3 times on large screens, so fine detail is soft.
- Guests have no prediction. Their own car reacts about 80 ms plus the one-way latency after a key.
- Two players on one keyboard need the keyboard to report both key sets at once. Keys are read by physical position (`e.code`), so `Slash` and `Semicolon` are the keys in those places on any layout, even where the printed symbol differs.
- Gamepads are assigned in the browser's gamepad order.
- No tests cover two players or online play. A `tests/online.js` modelled on bowling's would.
- Best laps from `logic.js` (CPU, one seed): Harbour Loop 30.3 s, Pine Ridge 47.0 s, Mesa Run 39.7 s. Mean finish times by level: Easy 91.1 s, Medium 81.2 s, Hard 76.2 s.
- `logic.js` checks wall overshoot from the car centre, while the physics probes nose and tail, so a tight corner may report a false overshoot.

**Tests** (run from `racing/`, after `node build.js`):

| Script | What it checks |
| --- | --- |
| `logic.js [seeds]` | wall clearance and corner radius on each track, lap counting (clean laps, a cut, reversing, jitter), acceleration, braking to a stop then reverse at most `vrev`, grass, random driving staying inside the walls, high-speed wall hits, a head-on hit, a six-car pile-up, six CPU cars finishing three laps on every track, CPU levels ranked in order, catch-up under 6% (the person's car driven by the CPU, so it does not block the grid), determinism. Expect `logic ok` |
| `flows.js OUTDIR` | title, settings saved, help, setup clicks, a real keyboard race (gas, steer, reset), pause and resume, restart, a fast-forwarded race to the results table, best lap saved, race again, quit, the resort link, and a landscape phone with touch Gas. Expect `flows ok` |

## Air Hockey (air hockey)

Built, played by bots and tested (`tests/logic.js`, `tests/flows.js`). Not yet played by a person.

- Folder `airhockey/`, one build output `airhockey/index.html` (`node airhockey/build.js`). Build order is `../shared/core.js` → base → sim → render → ui, and `ui.js` calls `boot()` last. No `shared/net.js`.
- Debug hook `window.__puck`. localStorage keys start with `airhockey.` (`settings`, `setup`, `record`, `keys`).
- Units are metres. `x` runs along the table and `y` across it. Side 0 defends `x = -HL` and side 1 defends `x = +HL`. On a tall screen the view turns so side 0 sits at the bottom (`layout()` in `render.js`).
- Physics (`sim.js`): fixed step `1/240` s with 4 substeps (`SUB`), so even a 10 m/s puck, the old top speed, cannot pass through a fast mallet or a rail. The mallet counts as infinitely heavy, so the puck takes the relative speed with restitution `MREST` 0.8. Rails use `WREST` 0.88 and rounded corners of radius `CR`. Each goal mouth (±`GW`) has two point posts. A goal is scored once the puck centre passes `|x| > HL` inside the mouth.
- Table: half length 1.0 m, half width 0.52 m, puck radius 0.035 m, mallet radius 0.05 m, goal mouth ±0.145 m. Top puck speed 1.9 to 3.1 m/s by level (4 for two people, below), air friction 0.18/s. The mallet was 0.055 m and the mouth ±0.13 m in the first version: evenly matched players then averaged 2 goals a minute and many matches to 7 ran past 6 minutes. Now it is about 2.5 to 4.5 goals a minute.
- A mallet heads for its target `(tx, ty)` at its speed cap (`M_PTR` 11, `M_KEY` 3.2, `M_DASH` 5 m/s for 0.18 s). `inHalf()` keeps it in its own half, corners included. A mallet that pins the puck against a rail is pushed back (`unpin`).
- Rules: the first serve is from the serving side's spot at `±0.45 HL` (`o.first`, default side 0, the human). Never start the puck on the centre line: it belongs to neither half and the first version deadlocked there. A puck slower than `STUCK_V` (0.7 m/s) in one half for `STUCK_T` (5 s) goes to the other side (event `hand`, yellow countdown pill from 3 s left). The rule counts anywhere on the table, the centre line included. The side that conceded serves. First to 5, 7 or 10 (`SETTINGS.goals` indexes `GOAL_OPTS`).
- `Match.ev` carries `go`, `hit`, `wall`, `goal`, `hand` and `over`. `Game.event` in `ui.js` turns them into sounds, sparks, flashes and banners.
- `Match` options: `cpu` (side 1 level or -1 for a second human), `cpu0` (side 0 level, for tests and the perf preset), `goals`, `first`.

### The CPU (`Cpu` in `sim.js`)

It works for either side (`sx`). It decides every `think` seconds (with ±30% jitter) and steers every step.

- Modes: `home` when the puck is in the other half and not coming, `guard` when the puck is fast in its half or coming at it, `attack` otherwise. A puck just over the centre line (within 0.6 of puck plus mallet radius) still counts as its own.
- `guard` stands on the line from the middle of its goal to where the puck will cross the guard line (`cover`), 0.2 m out. It aims from the puck state it saw at its last decision (`sx0, sy0, svx, svy`), so `think` is a real reaction time. Recomputing every step made every level a perfect goalie and CPU matches never ended.
- `attack` gets behind the puck on the line to the aim point (the goal, or a bank shot with chance `0.3 aggr`), then drives through at 1.3× speed. From in front of the puck it first steps 2 radii clear to one side. A puck deeper than the mallet can get behind is swept sideways out of the corner.
- Own-goal guards, from logging every goal the CPU put in itself:
  - `go()` replaces a straight path that would brush the puck with any push towards its own goal by a detour round the slot side of the puck.
  - With the puck behind it (between it and its goal) it steps forward and aside instead of standing still.
  - Fast pucks in its half are covered, not chased: running round a fast puck carried the mallet goal-ward just as the puck came off a rail.
- What is left is mostly scrambles in the crease, which also happen in real air hockey: about 20 to 30% of the goals Easy and Medium concede, and 25% for Hard.

| Level | puck, at most | think | speed | aim error | aggr | brave |
| --- | --- | --- | --- | --- | --- | --- |
| Easy | 1.9 m/s | 0.27 s | 1.65 m/s | 0.13 m | 0.38 | 0.95 |
| Medium | 2.5 m/s | 0.15 s | 3 m/s | 0.065 m | 0.65 | 0.85 |
| Hard | 3.1 m/s | 0.12 s | 3.7 m/s | 0.05 m | 0.88 | 0.75 |

**Puck speed is the difficulty.** It used to reach 10 m/s on a 2 m table at every level, which left a person a third of a second to answer. Now each level has its own top speed (`vmax`; `VMAX` = 4 between two people) and a mallet's hit is eased towards it (`vmax * tanh(v / vmax)`). `brave` is the share of that speed above which the CPU blocks a puck in its half instead of attacking it: at 1 it gives the puck away, much lower and matches never end.

**Keys** ramp up to speed (`M_TAP`, `RAMP`, `M_KEY`), so a tap is a small move. With no key held and the puck across the table, a key player's mallet drifts onto the puck's line, because four keys cannot follow it as a mouse does. Against somebody on keys the CPU's hands are slower too (`KEY_EASE`, Medium 0.75).

Balance is measured with the simulated mouse player of `tests/person.js` (see "Can a person play it?"). Matches to 7 won out of 40 against Easy, Medium, Hard: newcomer 37, 27, 16, regular 37, 28, 24, expert 40, 27, 20. Small changes to the CPU or the table move these numbers a lot, so rerun `tests/logic.js 40` after any.

### Controls, drawing and tests

- Each pointer drives the mallet of the half it lands in (against the CPU every pointer drives side 0). A mouse drives player 1 with no button held. Player 1 keys are `up/down/left/right/act` plus the gamepad, player 2 keys are `p2up..p2act`. Against the CPU both key sets move the human mallet. Keys are screen-relative (`dirToWorld`). `act` is a dash, aimed at the puck when no direction is held.
- Drawing: the table, glows and air holes go into one offscreen layer per resize. Puck, mallets, trail and sparks are sprites built once per resize. `Fx` uses fixed typed arrays, so the gameplay path allocates nothing. A live match runs at full frame rate. Menus and a paused match are a still blurred picture at the idle rate. A hidden page pauses the match and suspends audio.
- `tests/logic.js`: fold and `inHalf`, goals, rails, posts, friction, the speed cap, the stuck rule (centre line included), serves, full matches (nothing leaves the table, the puck never rests inside a mallet) and the balance above. `tests/flows.js`: menus, settings, a keyboard match, mouse, pause, a hidden page, a won match and its record, rematch, two players on one keyboard, key mashing, a phone in portrait with one and two fingers, landscape, and the resort link.
- Not checked by a person: whether the mallet should sit slightly ahead of the finger on touch, and how the sounds feel.

## Disc Golf (disc golf)

Built, played and tested (December 2026). `node tests/logic.js` and `node tests/flows.js OUTDIR` from `discgolf/`.

- Folder `discgolf/`, build `node discgolf/build.js` → `discgolf/index.html`. Order: `../shared/core.js` → base → holes → sim → render → ui, and `ui.js` calls `boot()` last. No `shared/net.js`.
- `base.js`: `store('discgolf.')`, `SETTINGS {sound, guide}` (guide 0 off, 1 short, 2 full), keys (Q/E curve, LB/RB on a pad, added by wrapping `Input.poll`), `Sfx`.
- `holes.js`: nine holes, total par 30. A hole has `size`, `tee`, `basket`, optional `aim` (dogleg aim point), `fair`, `trees [x,y,r,h]`, seeded `forest`, `bush`, `water`, `land` (islands), `ob`, `wind`, `par`.
- `prepareHole` packs trees and bushes into one Float64Array (stride 5: x, y, r, height, soft). Forest trees keep clear of the tee, basket, water and OB, and are the same on every load (seeded `rng`).
- Physics in `Disc` (`sim.js`), step `1/240` s, metres, `y` down the map, `z` up.
  - Launch speed: drive `VMIN` 6 to `VMAX` 28 m/s (a full drive comes to rest about 103 m out on open fairway), putt `PV0` 3.5 to `PV1` 14 m/s.
  - Drag `KD` 0.008. Lift `min(LMAX 0.95, v²/VC²)` with `VC` 17, putts a flat `PUTT_LIFT` 0.85.
  - Curve turn `curve·(CT·(v/VMAX)² − CF·max(0, 1−v/VF))` with `CT` 5, `CF` 6, `VF` 20, so the disc turns one way while fast and fades the other way as it slows. Wind drift `WK` 0.3.
  - A tree or bush hit marks the disc dead and it drops. Water or OB costs one throw and returns the disc to the previous lie.
  - Catch band: within `CATCH_R` 0.42 m of the pole, height `CZ0`..`CZ1` (0.5..1.35 m). A putt stays in at up to `CATCH_V` 15 m/s (above a full putt, so a putt's power only has to reach), a drive only at up to `CATCH_VD` 9 m/s, so a hard drive into the chains clanks out. Only the chains catch: a disc sliding along the ground into the pole stops against it and needs a tap-in (it used to count as holed).
- A throw is a plain `{angle, power, curve}` applied only by `Game.throw` (`applyThrow`). Within `PUTT_R` 12 m it is a putt (slower range, flat lift, little curve). A straight putt at `powerFor` drops in from 2 to 11.5 m.
- `DRIVE_D`/`PUTT_D` are distance tables simulated at load (82 flights). `powerFor(dist, putt)` gives the default power (the mark) and the CPU's power grid. `PUTT_D` is the distance to mid-band, so `powerFor` returns 1 beyond about 8.5 m, and a full putt still drops through the band up to about 12 m.
- **A person's throw.** Keyboard and gamepad: the arrows set the aim and a mark on the power bar, then the main action is held. The bar swings up and back down (`chargeLevel`, `CHARGE_UP` 1.2 s each way) and the release sets the real power, so a throw needs timing. A hold shorter than `CHARGE_MIN` 0.15 s is not a throw and shows a hint (`tapHint`). Back cancels a wind-up, and pausing drops it. Mouse and touch: the slingshot drag sets the power directly. `Game.humanThrow` then adds a release wobble: angle σ 0.03 rad × (0.4 + 0.6·power), power σ 4 % for the drag (the timing is the keyboard's power error). Before this, the default power was exact, so one tap landed a drive within a metre of the basket.
- CPU: `Planner` samples a coarse grid on the real physics, refines the best five, then scores them under the level's own error. `run(ms)` is time-sliced (6 ms a frame, a plan takes about 0.1 to 1 s). `cpuThrow` adds the error (σ of aim, power, curve): Easy .085, .14, .3; Medium .045, .08, .16; Hard .025, .05, .09.
- Balance (`tests/logic.js`, CPU rounds on par 30): Easy about 36, Medium about 27, Hard about 24. A scripted human (aims at the basket or the tee pad's line, the default power, timing σ .03 or .06, the wobble) scores about 27 when sharp and 29 when average, so Hard is a strong player and Medium an even match. The hardest holes are 6 (Dogleg Left) and 8 (Island Basket).
- Turn order: setup order on hole 1, then by the previous hole's score. Within a hole the farthest from the basket throws next. Pickup at par + `OVER` (5).
- Camera (`camera()` in `render.js`) rotates so the throw direction points up. Aim view frames lie and basket, follow view in flight, basket view on a catch.
- Hole art is drawn once per hole into one offscreen canvas (`buildArt`, at most 2048 px, 16 px per metre), plus a copy `LO` (3) times smaller used when the screen shows fewer device pixels per metre (the aim view on a phone). Only the current hole is kept. No per-frame gradients or shadowBlur.
- Cost: the camera turns, so the art is a rotated `drawImage` every frame. In the perf test's software rasteriser that is most of the frame (about 25 ms at 4x throttle in flight), so play runs at 30 fps there. Turning image smoothing off halves it but makes pine edges jagged and shimmer, so it stays on. Phones raster canvas on the GPU, where this is cheap.
- Aiming: slingshot drag on the canvas, two `#curve` buttons on touch, arrows or stick plus Q/E or LB/RB. Hints come from `Input.label`.
- `busy()` covers `View.dirty`, `View.moving`, flight and timers, a wind-up, the tap hint, held input and the drag. Menus show a still blurred picture. `Sfx.hold` on hide and show.
- Debug hook `window.__disc`. localStorage keys start with `discgolf.`, best round under `best` (the lowest human total, saved at the result).
- Tests: `logic.js` checks zones and the seeded forest, flight (distance tables, `powerFor`, curve, fade, wind, the guide against the real flight), the basket (putts from 2 to 11.5 m, wide and short putts, a fast drive clanking out), water, trees, the road, scoring text, and CPU rounds per level (`node tests/logic.js [rounds]`, default 6, about a minute). `flows.js` covers menus and settings, a keyboard turn (aim, power mark, curve keys, tap hint, wind-up, Back cancel, release near the mark), the CPU's turn, pause and the scorecard, Esc during a wind-up, a mouse drag and a click that is not a throw, a fast-forwarded round to the result and the saved best, Play again, Quit, key mashing, a phone (finger drag, curve button, pause button, landscape) and the resort link.

## Bumper Cars (bumper)

Built, played and tested (December 2026). `node tests/logic.js` and `node tests/flows.js OUTDIR` from `bumper/`.

- Classic scripts, one shared scope. Build order is `../shared/core.js` → base → sim → render → ui, and `ui.js` calls `boot()` last. No `shared/net.js`, no online play. One build output, `bumper/index.html` (`node bumper/build.js`).
- `base.js`: `store('bumper.')`, `SETTINGS` {sound, shake}, `KEYS`, `Input`, `playerInput`, `Sfx`, seeded `rng` and `gaussOf`, `mod`, `wrapPI`.
  - Keys follow `CONTROLS.md`. Player 1 drives with W A S D and boosts with Space or F (or J). Player 2 uses the arrows and boosts with . or Enter (Num 1). In a one-player game player 1 may use both sets. Menus accept both sets.
  - `Input.pads[0..1]` are the first two gamepads as analog direction plus boost (A, RB or RT). `Input.stick` is the floating touch stick. `Input.boostTap` latches a boost tap shorter than one frame.
  - Cars are driven from `Input.kb` and the per-pad values, never from `Input.s`, so one pad cannot steer both cars.
- `sim.js`: `Car` and `Match`, fixed step `1/120` s (at most 8 per frame), metres, `x` right, `y` down, platform centre at (0, 0), radius `R0` 16 m.
  - A car turns toward the wanted direction at `CAR.turn` and drives once it faces it. `car.in` is `{x, y, b}` in world axes. `playerInput()` fills it for people and `Match.drive` for CPU cars.
  - `CAR`: length 2.5 m, width 1.7 m, vmax 9, acc 13, turn 4.4 rad/s, grip 26, boost +6.5 m/s up to 15 for 0.45 s with a 2.6 s cooldown, restitution 0.75.
  - Each car is two circles (r 0.85 m, 0.42 m from the centre). The deepest circle pair gives one impulse per hit. `hitMass()` is `0.8+0.55f` nose first and `0.8+0.1f` tail first, so side and rear hits shove more. A speed change over 2.5 m/s stuns (grip 0.22 for 0.6 s) and spins.
  - A car whose centre leaves the platform falls. The last car standing wins the round. The edge moves in after `SHRINK_T` (30 s) at `0.3+0.025·(t−30)` m/s, so every round ends. Two cars falling together on the last step is a draw with no point.
  - Knock-off credit goes to the last car that shoved the faller (speed change over 1.5 m/s) within `CREDIT_T` (4 s).
  - Phases `count`, `play`, `end`, `over`. Events in `M.ev` (only when `sfx` is set): go, boost, bump, fall {car, by}, shrink, round {car}, over.
  - CPU: picks a target (close, near the rim, or leading), aims at its predicted spot, boosts only when lined up with a safe path, and checks the rim 0.5 s ahead every step.

| Level | react | aim error | rim margin | boost chance | speed share |
| --- | --- | --- | --- | --- | --- |
| Easy | 0.7 s | 0.5 rad | 1.2 m | 0.07 | 0.67 |
| Medium | 0.35 s | 0.22 rad | 2.4 m | 0.35 | 0.86 |
| Hard | 0.16 s | 0.09 rad | 3.4 m | 0.7 | 0.96 |

- Balance (`tests/logic.js`). A human-like bot is the CPU's own logic in seat 0 with a person's numbers at full speed: casual (react .45, err .25, edge 1.6, boost .3), average (.3, .13, 2.6, .5), sharp (.2, .08, 3.2, .65). Their share of round wins against three CPUs, where a fair share is 0.25: casual v Easy 0.38, average v Medium 0.25, sharp v Hard 0.21, and average v Easy 0.53, average v Hard 0.10. The first values (Easy .45 s, .32 rad, ...) left a casual player 13 % of rounds against Easy CPUs. In one arena of Easy, Medium, Hard, Medium the Hard car wins about half the matches. Rounds last about 28 s on average and at most about 54 s. More than 90 % of falls are knock-offs.

- `render.js`: floor and pit art drawn once per resolution change over 15% (`makeArt`). While the camera has settled, the edge has not moved and no car is falling (the first 30 s of a round), the pit and floor are composed once into a screen-sized canvas (`Bg`) and each frame copies it: one plain copy instead of two scaled images and a round clip, 17.6 ms down to 0.6 ms a frame at 4x throttle. A falling car is drawn between the pit and the floor so it goes under the edge, so falls use the full path. Also car sprites cached per colour, pooled sparks and rings, chasing rim bulbs in three batches. The camera zooms in as the edge moves in. HUD: scoreboard with round pips, round panel, knock-off feed, banners.
- `ui.js`: `Game` (match flow, sounds, feed, banners), `UI` (title, main, setup, help, settings, pause, result), `Touch` (stick on the left 60% of the canvas, Boost button bottom right, pause button).
  - Behind menus the scene is a blurred still picture (`Cam.still`). The CPU-only demo match is simulated for 2.5 s once and then drawn still. `busy()` is `!UI.screen`, and a hidden page pauses the match and holds the audio.
- Debug hook `window.__bump`. localStorage keys start with `bumper.` (settings, setup, stats).
- `base.js` reads the gamepads from `Input.gp`, the list the core's poll already fetched, so there is one `getGamepads()` call a frame.
- Tests: `logic.js` covers top speed, stopping, turning, boost and its cooldown, head-on and T-bone hits (impulse, stun, spin, credit), a soft touch, a pile of four cars, hit masses, falling alone and being shoved off, the round winner and the next round, a draw, the shrinking edge, full CPU matches (no NaN, targets, round lengths, determinism by seed), mixed levels and the human-like bots. `flows.js` covers menus and settings, setup, the countdown holding cars, W and the arrows driving, Space boosting, pause and a hidden page, a finished match with stats, rematch, quit, two players on one keyboard, key mashing, a phone stick and Boost button in both orientations and the resort link.

## Chess (chess)

Built and tested (December 2026). `node tests/logic.js` (plain Node) and `node tests/flows.js OUTDIR` from `chess/`.

- Folder `chess/`, build `node chess/build.js` → `chess/index.html`. Order: `../shared/core.js` → base → engine → render → ui, and `ui.js` calls `boot()` last. No `shared/net.js`.
- `base.js`: `store('chess.')`, `SETTINGS {sound, dots, coords, theme, turn}`, keys (one set for both players, since chess is turn based: arrows or W A S D move a cursor, a picks up and puts down, b lets go, x `undo`, y `hint`; gamepad X and Y are added by wrapping `Input.poll`), `Sfx` (wooden place and take, castle, check chime, win, lose, draw).
- `engine.js`: `makeEngine()` returns the whole engine and touches nothing outside itself, so `ui.js` can start a Web Worker from `makeEngine.toString()` plus a short message handler (`WORKER_TAIL`), and Node tests can load the file with `vm`.
  - Board: 0x88 `Int8Array(128)`, square = rank·16 + file, a1 = 0. Pieces 1..6 (pawn, knight, bishop, rook, queen, king), +8 for Black.
  - A move is one integer: from, to, promotion, flags (capture, en passant, castle, double step, promotion) and the captured piece, so `unmake()` needs no board copy.
  - `Pos`: `gen()` (pseudo-legal, captures only for quiescence), `make()` (returns false and takes the move back if it leaves the king in check), `unmake()`, `attacked()`, `legal()`, `reps()`, `insufficient()`, `fen()`. Zobrist keys are two 32-bit halves (`h1`, `h2`) kept up to date in `make()`. `hist1/hist2` hold earlier keys for repetitions.
  - `san()` writes standard notation with disambiguation and +/#. `status()` is play, mate, stalemate, fifty, repetition (third time) or material (kings alone, one minor piece, or bishops all on one colour). Draws are automatic, nobody claims them.
  - Evaluation: material (100, 320, 330, 500, 900), piece-square tables with a middlegame and an endgame king table blended by phase, passed pawns, the bishop pair, +10 for the move.
  - Search: iterative deepening negamax with alpha-beta, a 2^18 transposition table, quiescence on captures with delta pruning, check extension, null move (not in check, not with only pawns), late-move reductions, killers and history. `think(fen, prev, o)`: `o.depth`, `o.ms`, `o.nodes`, `o.noise` (centipawns of Gaussian scatter on the root scores), `o.seed`. With noise every root move gets an exact score, so the scatter compares real values. Without noise the root is plain alpha-beta and the best move is kept by index: a fail-low move only has an upper bound, which once tied with the best and let the start position play g4.
- Levels (`LEVELS` in `ui.js`): Easy "Pip" `{depth 1, noise 150}`, Medium "Marlowe" `{depth 3, noise 25}`, Hard "Duchess" `{ms 1200}` (depth 7 to 10 in the middlegame on a laptop). Hints use `{ms 700}`. In `tests/logic.js` Easy beats a random mover, Medium beats Easy and Hard (60k nodes) beats Medium in every game so far. Nobody has measured them against people: Pip should be beatable by a beginner who knows the rules, Duchess is strong.
- `ui.js`:
  - `Brain` runs the search in the worker. `ask()` cancels any search still running by ending the worker (a new one starts next time). If a worker cannot start, it thinks on the page for at most 400 ms. The CPU waits at least `CPU_MIN_T` 0.45 s so its move does not land instantly, and its move slides slower (0.26 s against 0.16 s).
  - `Game`: `start(o, ucis)`, `play(m)` (the only place a move is made: notation, slide, sounds, save, then `next()`), `pick(s)` (select, move, reselect, or open the promotion picker when more than one move goes to that square), `undo()` (two players: one move; against the CPU: back to your last turn, replaying the list from the start), `hint()`, `resign()`, `end()` (result, stats per level `chess.stats` as won, drawn, lost, clears the saved game).
  - The game in progress is saved as UCI moves (`chess.game`) after every move, and the main menu offers Continue. Quit keeps it, a new game replaces it.
  - Pointer: tap or click a piece then a square, or drag it there. A press on the picked piece lets go of it unless it was dragged. Keys: the first arrow press shows the cursor (on the picked piece or the last cursor square), arrows move it in screen directions (the board may be turned).
  - Board turning: against the CPU your side is at the bottom. Two players: White at the bottom, or the side to move with "Turn the board" on.
  - Promotion is a small menu (`promo`) of four sprites, by click or arrows and the main action.
- `render.js`: `layout()` sets `L` (landscape: board left, a side panel with the two cards, the move list and the Undo and Hint buttons; portrait: cards above and below the board, buttons under the bottom card). The room, frame, squares, grain and coordinates are one cached layer (`View.bg`, keyed by size, theme, coordinates and flip). Pieces are the lichess default set ("cburnett", by Colin M.L. Burnett, GPLv2 or later), embedded as SVG strings in `PIECE_SVG`. `loadPieces()` turns them into images once at start (about 1 ms; `sprite()` returns null and the board draws without pieces until they load, then repaints), and each piece is baked once per size (`sprite()`). The credit is in the How to play screen and README. The owner asked for these pieces (December 2026), so they are the one exception to drawing everything ourselves; because of the GPL, keep the credit and the licence note with them. A frame is drawn only when `View.dirty` (a move, a slide, a drag, the cursor, a menu change), so an idle board costs nothing. `busy()` is the slide, a drag or held input.
- Debug hook `window.__chess` (`Game`, `UI`, `Eng`, `Brain`, `LEVELS`, `L`, `sqXY`, `sqAt`, and `SX`/`SY` getters). localStorage keys start with `chess.` (settings, setup, game, stats).
- Tests: `logic.js` (plain Node) checks perft on six standard positions (start to depth 5, 4,865,609), make/unmake over 60 random games (position, keys and kings), FEN, notation (disambiguation, castling, promotion, en passant, mate), castling rules, en passant rules including the pinned case, the four promotions, every way a game ends, mates in one and two, taking a hanging queen, a timed search stopping in time, and the levels against each other. `flows.js` covers menus and settings, clicks, a drag, the keyboard cursor, the CPU answering from its worker, take-back by key and button, a hint, pause and a hidden page, the saved game after a reload, resigning and the record, a two-player fool's mate with the board turning, promotion to a knight with the keyboard, key mashing, a phone (taps as Black, landscape) and the resort link.

## The team-game kit (shared/sport.js)

Everything around a two-button team game that is not the game itself, so each new sport is only its rules, art and feel. Ice Hockey was the first to use it.

- `shared/sport.html` is the page shell, `shared/sport-build.js` the build (`build(dir, name, desc)`), `shared/sport.js` the code. Load order: core, art, figure, base, sim, sport, render, ui.
- base.js declares `GAME` (name, tag, debug hook, button names, `modes` with the team of each person, setup `rows`, setting `toggles`, `keys`, help `tips()`), `ST`, `SETTINGS` and `Sfx`. render.js declares `Fx` and sets `View.onResize`. ui.js declares `Game` (`start`, `startDemo`, `update`, `draw`, `result`) and calls `boot()`.
- A match needs `ctl: [{n, team, cur, in}]`, `tick()` and a `phase` that ends at `'over'`. `runMatch` feeds input and runs the steps. Presses stay set until a step has seen them, because a 240 Hz screen draws frames that run no step.
- `Touch.name(a, b)` renames the two buttons for the moment. `scoreboard`, `marker`, `helmet` and `baked` are shared drawing.
- The tilted camera (`Cam`, `proj`, `fpt`, `follow`, `layer`, `depthSort`, `stands`) is in the kit too. `layer` copies a baked picture pixel for pixel, because a scaled copy doubled the frame time.
- `Game.tap(x, y)` lets a game take taps on the canvas before the stick does (American Football's cards). An empty button name hides the button.
- Direction taps are latched like button presses, so a tap shorter than a frame still moves along the cards.
- `shared/tests/sport.js` holds the browser checks every kit game shares.

## Ice Hockey (icehockey)

Three skaters and a CPU keeper a side. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` (plain Node, the parts can run side by side) and `node tests/flows.js OUTDIR`.

- **Rink.** 46 × 22 m with rounded corners (`boards()` gives the distance and normal). Goal lines at ±19 with play behind the nets. No offside, icing or penalties. Three periods (1, 2 or 3 minutes), then sudden death. A shot already on its way at the horn counts.
- **Phases.** `face` (the puck drops after a random wait, the first press after it wins, an early press costs 0.75 s) → `play` → `goal` or `horn` → `over`.
- **Skating.** Thrust 15 m/s², top speed 7.8 m/s, slow glide. The carrier and a winding-up shooter are slower.
- **Buttons.** `a` passes to the mate pointed at (`target`, led in `send`) or switches skater. `b` held winds up a shot (`shoot`, 17 to 28 m/s) and released near the arrival of a pass is a one-timer (`hot`, 0.35 s). Without the puck `b` lunges: a hit puts the other one down for 0.95 s, a miss costs 0.75 s.
- **Keeper.** Sees the puck late (`gr`), slides at `gk` m/s, stops what reaches its body and sometimes more (`glove`). It covers slow pucks, then passes out or clears.
- **CPU.** One hunts the puck, one marks, one minds the slot (`rank`). With the puck: one runs ahead across the ice, one trails.
- **Balance.** Wins of human-like bots against Easy, Medium, Hard (14 matches each, so rough): newcomer 93, 7, 7%, regular 100, 71, 29%, expert 100, 86, 71%. A person's own team-mates and keeper are always Medium.
- **Drawing.** The ice, far boards and crowd are one baked picture that `layer()` copies pixel for pixel. A scaled copy doubled the frame time. Skate marks are cut into that picture. Skaters are drawn 1.42 times life size so that they read on a phone.
- **Traps.** `render.js` loads after `shared/sport.js` because it sets `View.onResize`. Clear every skater's `human` at a face-off before handing them out, or a person can end up with nobody.
- Debug hook `window.__ice`. localStorage keys start with `icehockey.`.

## American Football (football)

Six a side on a fifty-yard field. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **Units and field.** Yards. Goal lines at ±25, end zones 8 deep, sidelines at ±13. Drives start on the own ten (or where the ball was lost), four downs for ten yards.
- **Shape of a match.** Equal drives each (3, 4 or 6), alternating, so there is no clock. The match ends early when the side with the last drive already leads. A tie goes to a drive each from fifteen yards out, repeated until someone leads. Touchdown 7, field goal 3, safety 2. No punts, penalties, fumbles or kick-offs.
- **Phases.** `call` (cards) → `set` (walk to the marks, the person snaps) → `live` or `kick` → `dead` (result, then the next down) → `over`.
- **Plays.** `PLAYS` holds routes as points from each player's mark, `DEFS` where defenders stand. Add a play by adding an entry: the card draws itself from the same data.
- **Passing.** `lead()` finds where the route will be when the ball arrives, `open()` how far the nearest defender will be. The rings, the CPU passer and the aim line all use them. A tap is a bullet (22 yd/s, can be picked in the lane), a hold over 0.24 s a lob. The catch is decided in `flight()` from who is closer. Right after a throw the held stick is ignored until it moves, because it was steering the passer.
- **Running and defending.** Sidestep 0.38 s (a tackler who tries in it falls), burst 0.8 s, dive 0.24 s. A broken tackle slows the carrier and makes the next one likelier. Blockers hold a defender until `shed` runs out.
- **Field goal.** Within 40 yards. Stop the needle inside `width()`, which shrinks with distance.
- **Balance.** Wins of human-like bots against Easy, Medium, Hard (16 matches each, so rough): newcomer 69, 38, 13%, regular 94, 56, 19%, expert 100, 50, 31%. A person's team-mates use `LEVELS[3]`.
- **Two people head to head** see each other's cards. Left alone on purpose: they share one screen.
- Debug hook `window.__foot`. localStorage keys start with `football.`.

## Ultimate Frisbee (frisbee)

Five a side in a park. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **Units and field.** Metres. Goal lines at ±22, end zones 8 deep, sidelines at ±12.
- **Rules.** First to 5, 7 or 11. No running with the disc. Dropped, blocked, intercepted, out of bounds or eight seconds with a defender within 3.6 m is a turnover on the spot. A catch in the far end zone is a point, and the scorers throw off. No contact, fouls or end changes (team 0 always attacks right).
- **Phases.** `pull` (walk to the line, throw off) → `live` → `goal` → `pull` … → `over`.
- **Throws.** `THROWS`: flat (19 m/s, half as likely to be blocked in passing), float (slow, over heads, contested where it lands), bend (bows round the lane, on the clearer side). `lead()` aims where the receiver will be, `open()` is the nearest defender's margin; the ring colour, the CPU thrower and the test bots share them.
- **People.** You drive the thrower, then the catcher. With the stick at rest your player is run by the CPU's `brain(P, true)`, which guards, cuts and runs to the disc but never dives. The stick held for the throw is ignored for the catcher until it moves.
- **CPU.** Cutters score random spots for space (`cut`), one stays near as the safe pass. Defenders follow their mark late by `react`. Attackers run 4% faster than defenders, which is what keeps passing worthwhile.
- **Balance.** Wins of human-like bots against Easy, Medium, Hard (16 matches each, so rough): newcomer 63, 25, 0%, regular 63, 38, 19%, expert 88, 63, 31%. A person's team-mates use `LEVELS[3]`.
- Debug hook `window.__fris`. localStorage keys start with `frisbee.`.

## Basketball (basketball)

Three a side on a full court. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **Units and court.** Metres. Lines at ±13 and ±7.2, hoops at ±11.6, 3.4 m up (higher than life, because the figures are drawn 1.4 times life size).
- **Match.** 2, 3 or 4 minutes on a running clock, 15 s shot clock, a minute of overtime when level. A shot in the air at the horn counts. No fouls.
- **Phases.** `tip` → `live` → `basket` → `inbound` → `live` … → `over`.
- **Shots.** Decided at the moment of release: `odds()` = distance × timing (`quality`, best at `SWEET`) × `contest()`. The ball then flies to the hoop or to the rim and bounces off. Shot help lifts the worst timings. `canDunk()` turns a shot on the run into a dunk.
- **Defence.** `steal()` is likelier from in front and leaves you stunned on a miss. A block needs a jump within 1.1 m of the ball in the first 0.3 s.
- **CPU.** The wish to shoot (`want`) falls as the shot clock runs. `room()` rates passing lanes, `openAt()` receivers. Players off the ball take turns at `SPOTS`.
- **Balance.** Wins of human-like bots against Easy, Medium, Hard (16 matches each, so rough): newcomer 56, 38, 13%, regular 63, 50, 19%, expert 88, 75, 38%.
- Debug hook `window.__hoop`. localStorage keys start with `basketball.`.

## Pool (pool)

8-ball and 9-ball on a table seen from straight above. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people] [newcomer|regular|expert]` and `node tests/flows.js OUTDIR`.

- **Turn games.** `GAME.turns` in `src/base.js` tells shared/sport.js that there is one set of controls. `Game.ptr(type, x, y, e)` gets the pointer over the canvas first. shared/tests/sport.js takes `turns: true` to skip the running and two-people checks.
- **Physics.** `Table` in `src/sim.js`: metres, 480 small steps a second, flat arrays. Each ball has a speed and a rolling speed (`sx`, `sy`); friction pulls the two together, which is what makes top and back spin work. No side spin. Balls are a little bigger than life.
- **Rules.** `judge()` runs once everything has stopped. 8-ball: the first legal pot after the break picks the group, the eight on the break is put back, the eight too soon loses. Any foul gives ball in hand anywhere. Pockets are not called.
- **CPU.** `shots()` lists the direct pots, `value()` plays candidates on a copy of the table, one a step so a frame never stalls. `LEVELS`: spread of angle and power, shots tried, and how much it plans the next shot. No bank or combination shots on purpose.
- **Drawing.** The room and table are one baked picture. On tall screens the table is turned a quarter (`View2.rot`). Balls really roll: `SPOT` is where the number points, `AX` the axis of the stripe.
- **Balance.** Wins of person-like bots against Easy, Medium, Hard: newcomer 55, 25, 5% (20 frames), regular 85, 38, 15% and expert 93, 73, 45% (40 frames).
- Debug hook `window.__pool`. localStorage keys start with `pool.`.

## Table Tennis (tabletennis)

Built in December 2026 as its own small game: the engine in courts/ is about running and charging a swing, this one is about timing. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, z up from the floor, y up the screen, so shared/tests/sport.js needs `up: true`. `versus: 1` names the only mode for two people.
- **A swing.** `arrive()` works out where and when the ball gets to a player. `press()` books a hit for that moment and `strike()` plays it. Quality = timing (best `LEAD` = 0.13 s before) × reach, less when driving a backspin ball. `window()` narrows the timing for fast balls. Poor hits float (and can be smashed), spray or find the net: `send()`.
- **Rallies end** because every hit after the third is faster than the last. `grow` (0.3, 0.65, 1) says how much of that a level gets. A high ball is smashed with the chance `smash`, else chopped: Easy used to smash every one.
- **Spin.** Topspin dips and kicks on, backspin floats and holds up (`kick()`). Gravity is lighter than life so that rallies can be read.
- **A person's delay.** As in Athletics, `P.own` learns how late a person's screen and keys always are (at most `OWN` = 60 ms) and `press()` takes it off. Without it 33 ms took an expert against Hard from 45% to nothing.
- **CPU.** `LEVELS`: pace of the whole match, feet, spread of the timing, corners, and `slip`, a now and then lapse. `form` differs a little per match.
- **Drawing.** A fixed perspective camera (`Eye`, `pt`). Room, table and net are three baked layers with the people and the ball between them.
- **Balance.** Wins of person-like bots (40 games) against Easy, Medium, Hard: newcomer 77, 10, 0%, regular 100, 67, 0%, expert 100, 100, 43%.
- Debug hook `window.__table`. localStorage keys start with `tabletennis.`.

## Curling (curling)

One sheet, four stones a side an end, 2, 4 or 6 ends. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people] [newcomer|regular|expert]` and `node tests/flows.js OUTDIR`.

- **World.** Metres along x from the release (0) to the tee (22, shorter than life), y down the screen. Everything runs about twice as fast as life. Stones are drawn and collide a little bigger.
- **Stones.** `Sheet.step()`: steady slowing, and a curl that grows as the stone slows. Sweeping keeps 80% of the slowing and half of the curl, and costs breath (`sta`).
- **Rules.** Stones have to pass the hog line. The first four stones of an end cannot remove an opponent's guard (`rule()`). `count()` scores, the scorer gives up the hammer, a blank end keeps it, a tie plays on.
- **CPU.** `list()` makes ideas (draws, takeouts, guards), `try()` plays each on a copy, one a step. Hard also looks at the other side's best plain answer (`reply()`). Then the hand shakes by `LEVELS`. `cpuSweep()` compares sweeping and not a few times a second.
- **Forecast.** `ahead()` gives the cross on the small map, a setting (Path preview) with the curl line.
- **Balance.** Wins of person-like bots (40 games of 2 ends) against Easy, Medium, Hard: newcomer 45, 25, 25%, regular 57, 48, 40%, expert 75, 53, 38%.
- Debug hook `window.__curl`. localStorage keys start with `curling.`.

## Sumo (sumo)

Two wrestlers, one ring, first to 2, 3 or 5 bouts. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, the ring is a circle round (0, 0), y down the screen. Outside `RING` loses, so does a fall.
- **States.** free, load (holding), shove, charge, step (sidestep), stun, throw, then fall, outside or won. `act()` runs them, `hit()` lands a push, `bodies()` keeps the two apart and lets the one who leans harder walk the other back.
- **Balance (`bal`) and breath (`sta`).** Shoves and charges take balance. Under `THROW.at`, or stunned, a wrestler can be thrown. Tired means soft pushes. Pushes grow with the length of a bout and balance stops coming back, so bouts end.
- **CPU.** `think()` plays through the same stick and buttons. `LEVELS` sets eyes, dodging, throwing and pressing. `TAP`: a shove press lasts as long for the CPU as for a person. With shorter ones it always landed first.
- **Drawing.** `heavy()` and `face()` in render.js draw the wide bodies on the joints of `Art.solve`, because `Art.fig` is slim. `Pic.roof` hangs in front.
- **Balance.** Wins of person-like bots (60 matches) against Easy, Medium, Hard: newcomer 80, 87, 57%, regular 80, 50, 40%, expert 93, 50, 43%.
- Debug hook `window.__sumo`. localStorage keys start with `sumo.`.

## Dodgeball (dodgeball)

Four a side, four balls, rounds of a minute at most. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, x along the court (team 0 left), y down the screen, z up. The boards round the court give balls back.
- **Balls.** `own` holds it, `live` is the team that threw it until it touches anything, `id` counts throws. `toss()` works out the flight to the target's chest.
- **Players.** free, wind, throw, dodge, catch, then down, walk and bench. A catch puts the thrower out and brings the first one on the bench back. A person whose player is out takes over a team-mate (`swap()`).
- **Aim.** `mark()` picks the rival closest to where the stick points, or simply the closest.
- **CPU.** `think()`: each coming ball gets one roll per player (dodge, catch or nothing), acted on after `react`.
- **Speed.** Eight big figures were too slow, so shared/sport.js got `sprites()` and `sprite()` (one sheet, half of the figures painted per frame) and `panel()` (a scoreboard painted only when it changes). Other games may use them.
- **Balance.** Wins of person-like bots (40 matches) against Easy, Medium, Hard: newcomer 67, 23, 10%, regular 67, 40, 33%, expert 90, 80, 67%.
- **Slow balls.** `LEVELS[].ball` (0.62, 0.8, 0.95) scales every throw at a level, a person's too. Gravity on a live ball is scaled by its square, so the path is the same and a duck clears it at any level. The room that counts as a dodge grows the same way.
- Debug hook `window.__dodge`. localStorage keys start with `dodgeball.`.

## Skiing (skiing)

Two skiers on two equal courses side by side, slalom (30 gates) or giant slalom (26 gates and three jumps). Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, `d` down the hill, `x` across, `a` the heading (0 straight down). Each skier has a course `cx`, swapped every run.
- **Gates.** `gates[i].x` is the inner pole, the opening goes `s * WIDE` from it. A miss adds a second. Skimming the inner pole gives speed (`hot`), more for each in a row (`tight`).
- **View.** `ept()` is a perspective camera behind the skier. The hill is a plane; bands of light that stay put make it look rolling. All shapes are straight-sided on purpose: long bent paths cost far more than their pixels on a slow phone.
- **Speed.** Everything moves every frame, so no layer can be cached. Trees and standing poles come from one sheet. `GAME.light` turns on `View.pace()` in shared/sport.js: when a device cannot keep up, the picture drops once from 1.5 to 1 pixel per CSS pixel. Use it for any game whose camera never rests.
- **Balance.** Wins of person-like bots (30 races) against Easy, Medium, Hard: newcomer 63, 18, 0%, regular 90, 85, 10%, expert 100, 95, 60%.
- **Help.** `help` (1, 0.35, 0): with the stick released, a person's skis settle towards the next gate.
- Debug hook `window.__ski`. localStorage keys start with `skiing.`.

## Athletics (athletics)

Four events in one meeting, or any one alone. Four athletes always compete at the same moment, so nobody waits for a turn; CPU athletes fill the places people do not take. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, `x` along the track. Races run from 0 to `len`; run-ups end at the line `x = 0`.
- **The beat.** `ph` runs 0 to 1 through a beat, `period(v)` shortens with speed. `tap()` judges a press by its distance to the nearest beat, one press per beat, and moves `form`, which sets the top speed. Extra presses cost form, so hammering is slow.
- **Jumps.** Hurdles: `HOP` seconds in the air, clean when the feet are over `CLEAR` at the bar. Field events: holding the button adds to `hold`, `angle()` turns it into degrees, letting go takes off.
- **Points.** 5, 3, 2, 1, none without a mark. `table()` orders by points, golds, then the last event.
- **View.** `apt()` shears the kit's camera so that lines across the track slant. The stadium is a 20 m opaque tile (`Pic.track`, `Pic.field`), copied along. No other picture is as big.
- **CPU.** `LEVELS` are errors: seconds off the beat, metres off at a jump, degrees off at a throw. In a meeting the CPU athletes differ (`off`).
- **A person's delay.** Screen, keys and ears add a steady 20 to 60 ms. `own` learns it from the steps and `tap()` judges round it (at most `OWN` = 60 ms), and a take-off up to `GRACE` = 0.3 m over the line counts for a person. Without this 16 ms of delay took a regular from winning half of the time to never.
- **Balance.** Meetings won by person-like bots (80) against three Easy CPUs, Leagues, Pros: newcomer 66, 0, 0%, regular 100, 68, 1%, expert 100, 100, 56%.
- Debug hook `window.__track`. localStorage keys start with `athletics.`.

## Water Slides (waterslides)

A race of four rubber rings down a half pipe. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** `s` metres down the slide, `q` the angle up the wall (0 the bottom, + right), `h` metres off the wall. `SLIDES` are lists of parts (length, turn, slope, tunnel or drop); `Slide` samples them every metre.
- **Forces.** Gravity pulls to the bottom, a turn throws outwards with the square of the speed, the stick adds a lean. Past `RIM` with enough speed a rider goes over and loses about two seconds. Tunnels are full pipes.
- **The current.** `flow` is the fast line. In it a rider is quicker and the boost fills; `off` it costs speed.
- **View.** True perspective, one view per person (`Views`). `aim()` lays the middle line out ahead of the camera, `spt3()` projects, `band()` draws two or four metres of flume, far to near. The world is one painted panorama per slide that turns with the track.
- **Cost.** Only your own rider is drawn live. Rivals further than 5 m are one of seven baked poses (`Pic.rider`), rings and ducks are sprites. Redrawing small canvases during play was slower than drawing the figure.
- **CPU.** `LEVELS`: `err` radians off the line, `gain` how firmly it steers, `miss` ducks not seen. `off` makes the three differ.
- **Balance.** Races won by person-like bots (48) against three Easy CPUs, Leagues, Pros: newcomer 74, 1, 0%, regular 100, 42, 2%, expert 100, 93, 42%.
- Debug hook `window.__slide`. localStorage keys start with `waterslides.`.

## Car Football (carfootball)

Buggies push a giant ball into goals. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** Metres, `x` along the pitch, `y` down the screen, `z` up. `walls()` gives the way out of the wall for a circle, with round corners and open goal mouths.
- **Driving.** The stick points where to go. Turning is quick at low speed; sideways speed dies away slowly, so cars slide. `PADS` refill the boost.
- **Hits.** `touch()` pushes along the line from the nearest point of the car's box to the ball, leaned towards the way the car drives, so that aiming works. Upward speed is capped: without the cap a ball squeezed between two cars flew 150 m up. A squeezed ball pops out sideways.
- **CPU.** The best placed car goes for the ball (`role` 0), the next covers the goal or fetches boost. `LEVELS` set how often it looks, how far off it aims and how freely it boosts.
- **View.** The ground is one baked opaque picture that scrolls both ways, tyre marks are drawn into it. Buggies are small solid models (`solid`, `wheel`, `bars`), sorted and shaded each frame. The ball's patches follow three turning axes (`spin`).
- **Balance.** Matches won by person-like bots (30) next to a CPU team-mate of the rivals' level, against Easy, Medium, Hard: newcomer 47, 23, 23%, regular 83, 40, 17%, expert 90, 57, 33%.
- Debug hook `window.__carfoot`. localStorage keys start with `carfootball.`.

## Pinball (pinball)

Two tables, Lagoon and Night Flight. Built in December 2026. `node tests/logic.js [N] [rules|cpu|people]` and `node tests/flows.js OUTDIR`.

- **World.** A table is 10 wide and 20 long, `y` runs down towards the player, `z` up. `TABLES` holds what differs, `Table` turns it into wall segments, posts and rails. 120 steps a second, four smaller ones inside each.
- **Layout rules learned the hard way.** No gap between two walls may be narrower than a ball and open at the top, or balls rest in it. A stop under the arch drops a launched ball into the lanes; without it every ball ran round to the outlane. The flippers' pivots sit so that their hubs are flush with the end of the inlane guides; a hub that stands proud holds the ball where the flipper cannot reach it. The hole needs an open line from a flipper.
- **Flippers.** `bat()` adds the bar's own speed where it touches the ball, so the contact point decides the shot. A tap shorter than 0.08 s is still a whole flip. `in.l` and `in.r` are set by `Game.update` from keys, pads and taps, because the kit's stick cannot hold both ways at once.
- **Rails.** A ball on a ramp follows `rail` by distance, slows on the climb and rolls back when too slow. It scores after 3.2 units.
- **Rules.** All targets light the hole, the lit hole starts three balls, ramps are then jackpots. Targets and the lit hole last from ball to ball. Lanes raise the bonus multiplier. `SAVE` seconds of ball save.
- **View.** The room, the table and the rails are three baked pictures. On a wide phone the table is taller than the screen and the view follows the lowest ball. No figures, so `build.js` leaves shared/figure.js out.
- **Balance.** House scores beaten by person-like bots (30), Easy, Medium, Hard, both tables together: newcomer 80, 35, 13%, regular 85, 73, 47%, expert 97, 82, 72%. One frame of delay on the flippers cuts a score to a third until a person learns to flip earlier, so on the real page the same bots reach about 46, 25 and 13% at their own levels.
- Debug hook `window.__pinball`. localStorage keys start with `pinball.`.

## Word Bomb (wordbomb)

From the backlog entry on the branch `claude/nifty-ramanujan-m99o90`. Built in December 2026. `node tests/logic.js [N] [rules|people]` and `node tests/flows.js OUTDIR`.

- **Word list.** `src/words.js` is made by `tools/words.js` from SCOWL sizes 10 to 60 (npm `wordlist-english`, only needed to remake it): 78,982 words of 3 to 15 letters, front-coded, deflated and in base64, 151 KB of the 280 KB page. That is why this game has a 320 KB budget instead of 150. `inflate()` in sim.js unpacks it in about 25 ms into one long string. The notice in words.js and `WORDS-LICENSE.txt` must stay: the licence asks for it.
- **Letters.** `GRADES` holds the letter groups in three grades by how many words have them. Harder grades come sooner at higher levels. A group is never one that few common words fit.
- **CPU.** It knows a share of the 11,000 common words (`know`), takes longer when few fit, and types letter by letter. `SKIP` in the tool keeps crude and grim words out of what the CPU and the hints say. People may type them.
- **Rules.** Each word shortens the next fuse. A word of 8 letters or more (`LONG`) makes the next one a fifth shorter. One person's match ends when they are out.
- **Typing.** `Typing` in ui.js listens before shared/core.js, but only while a match is on the screen, so P and Backspace type there and work the menus elsewhere. The keyboard on the screen shows for touch and gamepads. The scene is laid out again in the space above it (`Typing.h`).
- **View.** One baked picture for the hut. Each player is baked once per mood (`MOOD`, `face()`), then only moved and squashed. The tiles are painted when the word changes.
- **Balance.** Four-player games won by person-like bots: newcomer 47% against Easy, regular 57% against Medium, expert 52% against Hard. A game takes about four minutes.
- **Not built.** Online play from the backlog entry.
- Debug hook `window.__bomb`. localStorage keys start with `wordbomb.`.

## Wiki Race (wikirace)

From the backlog entry on the branch `claude/nifty-ramanujan-m99o90`. Built in December 2026. `node tests/logic.js` and `node tests/flows.js OUTDIR`.

- **Not yet checked: live Wikipedia.** Its API answered every request from the build container with 429 (too many requests from that shared address), so the source is tested only against made-up answers in the API's format (`tests/wiki.js`). Play one race with the network on before a release, and look at a long article and a table. The Wikipedia pairs and their pars in `PAIRS` were chosen by hand and are not measured.
- **Sources.** `Wiki` and `Pocket` in sim.js have the same three calls: `pair`, `about` and `page`. `Pocket` is `src/pocket.js`, 52 short articles written for this game. It works offline, takes over when Wikipedia is busy or away, and is what Watch uses. Its par is the shortest way plus one.
- **Requests.** `action=query` with `extracts` for the target, `action=parse` for articles, both with `origin=*` and no cookies. Its 429 replies carry no CORS header, so a browser sees them as a failed request (`net`), not as `busy`. Each article is asked for once and the last 40 are kept. The resort sends only the titles that a player opens.
- **Safety.** `clean()` in reader.js never puts the answer into the page as HTML. It parses it into a document that runs and loads nothing, then copies only known elements, text and links to articles. Titles go in through `textContent` or `esc()`. Keep it so.
- **Rules.** Going back is a click. A missing article or a failed request is not. The clock stands still while an article is on its way. A redirect counts as its real title.
- **View.** The book, the bar and the cards are page elements over the canvas (`Book` in ui.js). The canvas has the room, the wall map with its pins and the reader. While a page is read `Game.rest()` lets the loop idle, and the race clock then goes by the real time.
- **Licence.** Wikipedia's text is CC BY-SA 4.0. Every article and the result screen credit it, and the result links to each article read. The name and look are our own.
- **Not built.** Online play from the backlog entry, side tables and pictures.
- Debug hook `window.__wiki`. localStorage keys start with `wikirace.`.

## Volleyball (volleyball)

Beach volleyball, two against two, seen from the side. Built and tested in December 2026, and the pilot for the art direction. `node tests/logic.js [N] [rules|cpu|people]` (plain Node, the three parts can run side by side) and `node tests/flows.js OUTDIR` from `volleyball/`.

- Folder `volleyball/`, build `node volleyball/build.js` → `volleyball/index.html`. Order: `../shared/core.js` → base → sim → render → ui, and `ui.js` calls `boot()` last. No `shared/net.js`. It was drawn before `shared/art.js` existed, so `render.js` has its own copy of those helpers. Its people are the shared figures (`FIG`, `wantPose`, `stepPoses`).
- `sim.js` (no DOM): step `1/120` s, metres, `x` along the court (net at 0, team 0 at `x < 0`), `y` up. The ball flies without drag, so `tDown`, `lob`, `drive` and `heightAtNet` are exact.
- **Rules.** Rally scoring, sets to 11, 15 or 21 or best of three to 15, two clear points. Partners take turns to serve. Three touches a side, no double touch, and a block counts as the first touch (the blocker may play the next one).
- **Touches.** The kind follows the count: pass, set, then over. An airborne touch above the tape near the net is a spike. A press on the ground under a set schedules the jump (`jumpAt`) so the hand meets the ball at the top. A third touch from right under the tape goes steeper until it clears. A press also dives for a low ball up to `DIVE` 1.75 m away. Assist plays a missed low ball less cleanly (error × 1.9).
- **Who you drive.** One person drives whoever the team's plan says plays next (`pickCtl`). On a hard incoming ball control does not switch, and the CPU partner digs what is nearer to them. A person's partner is never below Medium (`levels` in the constructor).
- **Levels** (`LEVELS`): `pace` is the CPU's spike speed, 7, 9.5 and 11 m/s plus up to 2. It was 15 to 18 at first, which landed 0.35 s after the hit, and no human-like bot won a set. `dig` is the chance to read a hard ball (rolled once per ball, `dig[t]`), `err` scales every touch error. After 12 to 14 touches digs get less likely and shanks more likely, so rallies end.
- **Balance** (`tests/logic.js`, sets to 11, 50 per pairing). A newcomer bot wins 85% against Easy, a regular one 62% against Medium, an expert one 53% against Hard. Medium beats Easy 98%. No person has measured it.
- **Traps.** `point()` must stop the ball (`live = false`), or a four-hit fault scores again when the ball lands. `playerInput` keeps a press set until a step has seen it (`Game.update` clears it), because a 240 Hz screen draws frames with no step.
- Debug hook `window.__volley`. localStorage keys start with `volleyball.` (settings, setup, stats).

## Online play: `shared/net.js`

Shared by Soccer, bowling and racing and concatenated into their builds. WebRTC with a star topology: the host links to each guest, up to 3. Each link has two data channels: `r` (reliable, ordered) and `u` (unreliable, `maxRetransmits: 0`, for snapshots).

**Signalling: a 6-digit room code over public WebTorrent trackers.** No server of our own.
- `cfg.trackers` lists three `wss://` trackers. All three relayed an offer and an answer when checked in December 2026. None promises uptime, so every tracker is used at once and any one is enough.
- The tracker room is `roomOf(code)`: 20 hex characters of FNV-1a over `cfg.app + ':' + code`. Each game sets `Net.cfg.app` (`sevens-rush`, `bowling`, `racing`), so a code only finds a host of the same game.
- **Host.** `Net.host()` picks a code (`newCode`, the only `Math.random` call in `net.js`), opens every tracker and announces into the room with no offers. The first tracker reply gives the room's device count (`complete + incomplete`). More than 1 means the code is in use, so it picks another, up to 4 tries. It resolves with the code, or rejects after `cfg.reachMs` (8000 ms) when no tracker answers. It re-announces every 60 s and redials a lost tracker after 15 s while hosting.
- **Guest.** `Net.join(code, name)` strips non-digits, makes one offer (with both data channels), waits for address gathering (no trickle ICE, at most `cfg.gatherMs` 4000 ms), then announces it on every tracker. The tracker passes each offer to one random device in the room, which may be another guest still joining, so the guest repeats the same offer every `cfg.retryMs` (3000 ms) until answered. The host answers each `offer_id` once (it arrives once per tracker). `join` resolves when the link is open and then closes the guest's tracker sockets. It rejects with a readable message for a bad code, no tracker, no host within `cfg.joinMs` (20000 ms, which also covers a full room, because a full host stays silent) or a failed link.
- The host keeps a pending link for `cfg.joinMs` at most, so a guest that never connects frees its slot.
- The trackers see players' IP addresses and room hashes. Anyone can join an open room by guessing its code. The host sees each name and can remove a guest. Codes collide rarely (about 0.5% with 100 rooms open at once), and the in-use check catches most of those.
- The STUN server in `cfg.ice` (Google's) finds public addresses. There is no TURN, so strict NATs can fail to connect.

**API.** `Net.cfg`, `supported()`, `role` (`'host'`, `'guest'` or `null`), `id`, `code`, `count`, `peers()`, `rtt(id)`, `on(event, fn)` and `off`, `host()` → code, `kick(id)`, `join(code, name)`, `send(m, {fast, to})`, `close()`. A join still in progress when `close()` runs never settles. Events: `peer` (host: a guest's name arrived), `open` (guest: linked), `msg` (m, from), `leave` (id, why). Pings run every second, and a link with no message for `cfg.timeoutMs` (8000 ms) is dropped. Messages starting with `_` are internal.

**Tests.** `shared/tests/tracker.js` is a small local WebTorrent tracker (WebSocket server in plain Node, offers to a random other device, answers back to the offerer). Every online test starts one and sets `Net.cfg.trackers` to it and `Net.cfg.ice = []`, so nothing leaves the machine. `node shared/tests/net.js` (from the repo root) checks two guests joining at once, names, guests leaving the tracker, a short code, an unknown code, a full room, both channels, targeted sends, ping, the in-use code swap, no reachable tracker, a clean leave, a timeout and a late join. Expect `net ok, no errors`.

## Shared core: `shared/core.js`

One classic script that games concatenate first. Bowling, golf and racing use it. Soccer has its own `engine.js`. Only what bowling really uses is in it, plus key rebinding because the next games need it.

| Name | What it is |
| --- | --- |
| `TAU`, `clamp`, `lerp`, `rnd`, `gauss`, `isTouch` | helpers |
| `store(prefix)` | `{load(k, d), save(k, v), settings(defaults)}` over localStorage, every access in try/catch. `settings` overlays the saved `settings` key on the defaults |
| `DPR_CAP`, `fitCanvas(cv, cap)` | sets the backing size from the CSS size and returns `{w, h, dpr}`. The ratio is capped at 1.5 (44% fewer pixels than 2, 75% fewer than 3). It only assigns `width` and `height` on a change, because assigning clears the canvas |
| `createInput(keys, store)` | keys is `{KeyCode: action}`. Returns `{s, p, held, pr(a), rep(a), tap, kb, touch, last, active, label(a), bind(action, codes), poll(dt), clear(), init()}`. A tap latches until the next poll. Gamepad buttons map to the actions `left`, `right`, `up`, `down`, `act`, `back` and `pause`, and `getGamepads()` is only called after a `gamepadconnected` event. `bind` replaces an action's keys and saves them under `keys`. `label(a)` is the on-screen name of its first key, which hints must use |
| `createSynth(isOn)` | Web Audio helper: `unlock()` (call from a gesture), `setOn`, `hold(true/false)` (suspend or resume), `live()`, `now()`, `noise(t, dur, freq, q, peak, type)`, `tone(t, freq, dur, peak, type, slide)`, `loopNoise(freq)`. A game writes its named sounds on top, as `Sfx` in `bowling/src/base.js` |
| `Stepper(step, max)` | fixed-step accumulator. `run(dt, fn, max)` calls `fn` once per step and stops when `fn` returns true. It drops time beyond the cap. `alpha` is the interpolation fraction and `peak` the most steps in one call |
| `Blend` | Draws the moment between two steps. `keep(o)` before a step, `show(o)` before drawing with `Blend.a = stepper.alpha`, `hide(o)` after, which restores the true numbers. `shared/sport.js` does this for whatever `GAME.moving(M, f)` visits; the island does it in `frame` |
| `Loop` | `Loop.start({frame(dt), busy(), hide(), show()})`. `frame` gets `dt` clamped to 0.05 s. See Low power under Bowling. `Loop.poke()` asks for full-rate frames for 1.5 s. Keys and pointer presses poke it already |

Rebinding has no menu in bowling yet. `Input.bind('act', ['KeyZ'])` works from the console, and the hints and help text already read `Input.label()`.

## The drawing kit and the art direction

Every game and the hub follow one art direction (`notes.md` §7): a warm key light from the upper right, violet shadows thrown down and left, a warm near-black outline (`#2b1a1f`) on people and play pieces but not on scenery, texture at two scales, framed and layered scenes, and dark plates (`#16183a`) with yellow (`#ffd23f`) for the current player.

- `shared/art.js` declares one global, `Art`: `noise`, `shade` (lighter warm, darker violet, takes only `#rgb` or `#rrggbb`), `grain`, `grad`, `glow`, `vignette`, trees, crowds, lit balls (`ball`), pooled effects (`puffs`), and the HUD parts `plate`, `txt`, `banner` and `prompt`. Functions marked "bake" allocate, so call them only while building a cached layer. A game must not declare its own `Art` (Bumper Cars calls its cache `Pic`).
- `shared/figure.js` adds jointed people to `Art`: `person`, `solve`, `fig`, `shadow`, `stick`, `hoop`. The world is x right, y up the screen, so a game with y down the page negates y and the heading. Below 52 px per metre a figure is drawn with fewer strokes. Load it after `art.js`.
- Users: Soccer, Tennis and Badminton, Bowling, Disc Golf, Ice Hockey, American Football, Ultimate Frisbee and the hub load both files. Mini Golf, Air Hockey, Bumper Cars, Racing and Chess load `art.js` only. Volleyball loads both too, and keeps its own copy of the painting helpers.

**How people move** (`Art.solve(f, dt, rate)`). Call it once a frame with the figure's real `x`, `y` and `h`.

- Steps come from how far the figure really moved, not from a clock. Each foot has a place in the world and leaves it only by a step, so feet do not slide on starts, stops and turns. `gait(v)` gives how much of a run it is, steps a second, time on the ground and stride. Skates, skis, stones and wrestlers glide by right.
- Poses ease through a damped spring (`rate` is how fast), so a limb never starts or stops dead. Bodies lean into turns and speed changes, shoulders turn against hips, everybody breathes, shifts weight and blinks, each by their own `seed`. `f.calm = 1` takes the breathing away, for pictures drawn ahead.
- `f.ex, f.ey` is what the head turns to (the ball, the opponent). Without one it glances about. `f.hold` hands the arms to the game. A move over 0.12 s or a jump in place counts as a cut: the figure is set down fresh.
- Walks drawn ahead (the island's crowd) use `f.phase` with `Art.stride(run)` metres a cycle, so their feet fit the ground too.
- Checks: `shared/tests/motion.js` (the rig), `people.js` (every game), `motion-sheet.js` (for the eye).

**The light in the air** (`AIR` in `shared/post.js`, chosen per game in `shared/looks.js`). Each has a cause in the scene:

| Key | What | Where |
| --- | --- | --- |
| `cloud`, `cell`, `wind` | Clouds' shade in metres on the ground. `Post.eye()` reads the game's camera, so it stays put when the view moves | Soccer, Tennis, Mini Golf, Racing, Disc Golf, Ultimate Frisbee, the island |
| `glow` | Beams traced from the sun in the picture (`window.SUN_AT`, CSS px, set by the painter). What is dark before the sun cuts them | Volleyball, Skiing, Athletics, Water Slides |
| `leaf` | Shafts through the treetops, shut by the clouds | Disc Golf |
| `win`, `pane` | A window's light with leaves moving outside. Scales with the surface, so black chess pieces stay black | Chess, Wiki Race |
| `beam`, `lamp` | Lamps in a roof. They flare and swing after a hard hit (`Post.show`) | The halls, Pool, Pinball, Word Bomb |

`Post.dim` (0 to 1) turns daylight down: the island at sunset and night, Soccer at night, in rain and in snow. Clouds much larger than the screen look like nothing at all for half a minute, so keep `cell` under about 0.9.

How each game keeps the richer scenes cheap:

| Game | What is cached |
| --- | --- |
| Bowling | The alley as one picture while the camera is still (`Still`). While it moves, `Floor` works out every floor pixel in script (each screen row is one row of the texture at a constant step) and `rack()` keeps one picture of the pins per side lane |
| Soccer | The turf is stretched to screen scale once (`groundFor`), then copied in unsmoothed rows of 3 px (`drawGrass`) |
| Chess | `drawRest`: board, marks and standing pieces as one picture, painted again only when something changes |
| Mini Golf, Air Hockey, Chess | One layer per screen size (Mini Golf: per hole) |
| Bumper Cars | Ground layer, and one sprite per car colour and heading (48 headings) |
| Racing | `makeArt` bakes the ground once per track. `propAt` keeps trees and huts at the size they are drawn. `Tiles` copies 36 m squares of it at screen resolution and draws grit, kerbs, lines and barriers over them. One spare tile a frame is made just outside the view. Skid marks go through `Tiles.mark`, which draws on the tiles and on the map. `drawTall` then draws trees, huts, the stand and the gantry live, leaning away from the screen centre (`LEAN`) |
| Disc Golf | `buildArt` bakes the ground per hole. `Still.draw` keeps the painted scene: one picture at rest, 18 m tiles over that picture during a flight, a half-resolution repaint while the camera turns. Without it a frame took 106 ms instead of 24 in the perf test |

Trap: the test machine draws canvases in software, so a full-screen pattern fill or a scaled full-screen image costs far more there than flat fills. Measure with `perf.js` before adding one to every frame.

**What a full-screen copy costs** (landscape phone, 4x throttle, software canvas, main thread per frame; changing a single pixel already costs about 4 ms, so that is the floor):

| Way of copying | ms |
| --- | --- |
| Opaque canvas, own size, whole pixels | 6 |
| Baked vignette | 7 |
| Scaled, smoothing off | 7.5 |
| See-through canvas, own size | 10 |
| A live full-screen gradient | 11 |
| Scaled with smoothing | 15 to 17 |
| Own size, but half a pixel off | 16.5 |
| Slanted smooth strips | 21 |

So in shared/sport.js: `baked(w, h, d, paint, true)` for a background that covers everything (opaque), `layer()` and `stamp(g, c, x, y)` to copy a picture at its own size on whole pixels, and `cropped()` for an overlay that is mostly empty. `stamp` is not called `put` because some games have a `put` of their own: a second one stops the whole script, and the page only hangs at loading.

Tried and dropped: `sprites()` (Dodgeball's half-rate players) for the other team sports. It made Ultimate Frisbee slower: small figures cost less to draw than to copy through a sheet.

## The light, first-play lessons, medals and menus

Added in December 2026 on top of every game by `shared/pack.js`. `CLAUDE.md` has the file list and rules.

- **First play.** The first time a game is started, a card says what the goal is, how it is played in three or four steps, and the controls for keyboard, gamepad and touch, read from the real bindings. The match waits behind it. During that first match a row of chips ticks off each control as it is used. How to play shows the same card later. Online matches skip it
- **Medals.** Bronze, silver and gold in every game, for beating Easy, Medium and Hard, or the nearest thing in games without an opponent. The hub shows them on the cards with a total out of 81
- **Tennis and Badminton** are separate: only the link says which one opens
- **Light.** Bloom, relief, sunbeams or roof lamps, cloud shadows, reflections, dust, colour grade and shock waves on hits
- **Fixed on the way:** a hockey puck that dropped through the roof of the net stuck there; volleyball rallies between steady CPUs could last over 90 seconds (they now tire after 24 touches); a chess click made while a piece was sliding was lost; Easy in volleyball was too hard for a newcomer (48% wins in 240 matches, now 65% in 60)

**Speed.** The previous and new builds were run in turn on the same slow container (4x throttle, light off). Bowling, Racing, Ice Hockey, American Football, Air Hockey and the island took the same time per frame. Soccer's script time fell from about 50 to 11 ms. Air Hockey, Bowling, Bumper Cars, Chess, Disc Golf, American Football, Frisbee, Golf, Ice Hockey, Racing, Soccer and the island missed one or more limits in the single full run there. Of those, Bumper Cars, Chess, Disc Golf, Frisbee and Golf were not compared with the old build

Not measured: frame cost of the light on a real phone or graphics card, because the test browser has none.

## Performance budget

A game must stay cheap on a mid-range phone. Check it with `node shared/tests/perf.js` (repo root, after the build, with `$env:PLAYWRIGHT_BROWSERS_PATH='0'`). The test loads the build in Chromium as a landscape phone (844x390 at 3x), slows the CPU 4x with the DevTools Protocol command `Emulation.setCPUThrottlingRate`, measures CPU and script share in each idle state from the `Performance.getMetrics` values `TaskDuration` and `ScriptDuration`, then samples `requestAnimationFrame` intervals over a gameplay window. It also reads the heap through `performance.memory`, the peak steps per frame, and the build size. It prints JSON and exits 1 when a limit passed as a flag is exceeded. A limit that is left out is not checked.

Each budget is the first measured run rounded up, with the measurement in brackets. None has been checked on a real device, and 4x throttling on a desktop is only a rough stand-in for a phone. `--idle-cpu` is one limit for every idle state of a game, so the most expensive state sets it. Results move from run to run on a desktop with other programs open: the same Soccer build gave a 95th percentile of 33 ms in some runs and 50 ms in others, and bowling passed twice after failing once. Run a failing game two or three more times before treating it as a regression.

| Game | Frame time (4x throttle) | Script per frame | Steps per frame | Idle CPU (menus, between turns) | Heap | Build |
| --- | --- | --- | --- | --- | --- | --- |
| Soccer | median 17 ms, 95th percentile 34 ms (16.7 and 33.4, with 21 ms of main-thread work per frame of which 2.8 ms is script) | 4 ms (2.8) | not exposed (loop cap 14) | 2% (87 and 83 before the still picture, 15.1 and 14.4 with it, 0.1 and 0.2 with the idle frame timer) | 20 MB (7, now 17 to 22 from run to run, the peak before garbage collection) | 300 KB raw (292, the unminified `index.html`) |
| Bowling | median 34 ms, 95th percentile 50 ms (first run: 33.3 and 50, with 28 ms of main-thread work per frame of which 3.3 ms is script, so canvas drawing is the cost) | 6 ms | 16 (the `Stepper` cap, 12 in practice) | 5% of one core (first run: 4.3% and 4.5%) | 40 MB (first run: 3.5 MB) | 120 KB raw (112 KB now) |
| Golf | median 17 ms, 95th percentile 20 ms (16.7 and 16.7, 4.1 ms of main-thread work per frame) | 4 ms (1.3 first run, 2.6 second run: the CPU planner's work varies with the shots) | not exposed | 2% (0.7 main menu, 0.6 aiming) | 10 MB (2.4) | 90 KB raw (80) |
| Racing | median 17 ms, 95th percentile 20 ms (16.7 and 16.8, 11.9 ms of main-thread work per frame) | 2 ms (0.9) | 8, the `Stepper` cap (6) | 2% (0.5 main menu, 0.4 paused, down from 42 and 2.0 before the still picture) | 10 MB (4.3) | 90 KB raw (80) |
| Air Hockey | median 17 ms, 95th percentile 17 ms (16.7 and 16.7, 10.8 ms of main-thread work per frame) | 2 ms (1.4) | 16, the `Stepper` cap (12) | 2% (1.1 main menu, 1.2 paused) | 10 MB (2.5) | 70 KB raw (65) |

**After the art pass (December 2026).** The first-run figures in the table are from before it. New measurements from `perf.js` in the cloud container (software canvas, so slower than the desktop used for the table; compare builds measured on the same machine):

| Game | Median / 95th percentile | Script per frame | Main thread per frame | Build |
| --- | --- | --- | --- | --- |
| Bowling | 16.7 / 67 to 83 ms (old build on this machine: 50 / 67 to 83) | 17 to 21 ms | 27 to 34 ms (old 48.5) | 153 KB |
| Mini Golf | 16.7 / 16.8 ms | 2.5 ms | 8.1 ms | 107 KB |
| Air Hockey | 16.7 / 16.7 ms | 1.3 ms | 9.6 ms | 87 KB |
| Bumper Cars | 16.7 / 33.3 ms | 3.8 ms | 15.3 ms | 101 KB |
| Racing | 33.4 / 50 ms (old 33.3 / 33.4) | 5.4 ms (old 2.8) | 37 ms (old 27) | 156 KB |
| Disc Golf | 16.7 / 50 ms (old 16.7 / 33.4) | 7.3 ms (old 5.5) | 24 ms (old 24) | 147 KB |
| Chess | 16.7 / 16.7 ms | 1.3 ms | 13.9 ms (old 11.7) | 122 KB |
| Volleyball | 16.7 / 33.3 ms | 2.5 ms | 17.9 ms | 119 KB |
| Ice Hockey | 16.7 / 33.4 ms | 2.9 ms | 22.4 ms | 131 KB |
| American Football | 33.3 / 33.4 ms | 4.2 ms | 27.7 ms | 141 KB |
| Ultimate Frisbee | 16.7 / 33.4 ms | 3.1 ms | 21.0 ms | 120 KB |
| Wiki Race | 16.7 / 16.7 ms | 0.6 ms | 8 ms | 147 KB |
| Word Bomb | 33.3 / 49.9 ms | 2.9 ms | 29 ms | 281 KB |
| Pinball | 16.7 / 33.4 ms | 2.4 ms | 20 ms | 137 KB |
| Car Football | 33.3 / 50 ms | 5 ms | 34 ms | 133 KB |
| Water Slides | 33.3 / 50 ms | 5.3 ms | 32 ms | 133 KB |
| Athletics | 33.3 / 50 ms | 4.8 ms | 30 ms | 130 KB |
| Skiing | 33.3 / 50 ms | 4.8 ms | 28 ms (after `View.pace()` lowers the resolution) | 124 KB |
| Dodgeball | 33.4 / 50 ms | 13 ms (painting the players' sheet counts as script here) | 36 ms (slower container, see Basketball) | 119 KB |
| Sumo | 33.4 / 50 ms | 4.5 ms | 37.4 ms (slower container, see Basketball) | 122 KB |
| Curling | 33.3 / 50 ms | 4.7 ms | 34.1 ms (slower container, see Basketball) | 116 KB |
| Table Tennis | 33.3 / 50 ms | 4.3 ms | 33.8 ms (slower container, see Basketball) | 114 KB |
| Pool | 33.3 / 50 ms | 6.1 ms | 27.7 ms (slower container, see Basketball) | 119 KB |
| Basketball | 33.3 / 33.4 ms | 4.2 ms | 28.5 ms (on a slower container, where Ultimate Frisbee took 33) | 122 KB |

**The speed pass (December 2026).** Old and new builds timed in turn in the cloud container with `compare.js` (better of two runs, 4x throttle):

| Game | Median / 95th before, ms | after | Main thread per frame before, ms | after |
| --- | --- | --- | --- | --- |
| Soccer (at night) | 67 / 83 | 33 / 50 | 69.6 | 42.0 |
| Racing | 33 / 50 | 17 / 33 | 37.4 | 18.4 |
| Bowling | 50 / 83 | 50 / 83 | 45.3 | 41.7 |
| Chess | 17 / 17 | 17 / 17 | 14.1 | 8.6 |
| Word Bomb | 17 / 33 | 17 / 33 | 26.0 | 17.2 |
| Ice Hockey | 33 / 33 | 17 / 33 | 31.1 | 19.4 |
| American Football | 33 / 33 | 17 / 33 | 27.2 | 22.3 |
| Ultimate Frisbee | 17 / 33 | 17 / 17 | 18.6 | 15.3 |
| Basketball | 17 / 33 | 17 / 33 | 21.7 | 18.7 |
| Car Football | 17 / 33 | 17 / 33 | 20.5 | 18.6 |
| Sumo | 17 / 33 | 17 / 33 | 20.9 | 17.8 |
| Dodgeball | 17 / 33 | 17 / 17 | 20.4 | 17.2 |
| Curling | 17 / 33 | 17 / 17 | 19.2 | 16.9 |
| Table Tennis | 17 / 33 | 17 / 17 | 21.5 | 15.5 |
| Pool | 17 / 17 | 17 / 17 | 12.8 | 11.7 |
| Skiing | 17 / 33 | 17 / 33 | 21.7 | 18.2 |
| Athletics | 17 / 33 | 17 / 33 | 19.8 | 19.6 |
| Water Slides | 17 / 33 | 17 / 33 | 23.1 | 22.6 |
| Volleyball | 17 / 33 | 17 / 17 | 21.2 | 16.5 |
| Disc Golf | 17 / 33 | 17 / 33 | 22.3 | 22.6 |
| Pinball | 17 / 33 | 17 / 33 | 18.8 | 20.0 |
| Bumper Cars | 17 / 17 | 17 / 17 | 13.0 | 12.4 |
| Mini Golf | 17 / 17 | 17 / 17 | 10.0 | 9.1 |
| Air Hockey | 17 / 17 | 17 / 17 | 12.0 | 12.2 |
| Wiki Race | 17 / 17 | 17 / 17 | 8.1 | 7.6 |
| The island | 17 / 50 | 17 / 33 | 15.8 | 13.6 |

60 frames a second is the ceiling, so a game at 17 / 17 cannot look smoother. A difference under about 10% is noise. Soccer and Bowling still miss 60 in this test. Drawing Soccer's pitch in script, as `Floor` does for Bowling, was left out: it would score better here, but a phone's GPU copies pictures almost for free and pays for script.

Freezes were worse than frame times, and `perf.js` cannot see them because it starts 1.5 s into play. `node shared/tests/stall.js` does. Fixed with 4x throttle: Soccer's kick-off in snow (4 to 4.7 s, now under 1) and at night (2 s, now about 0.6) and its loading (5.8 s, now 2.5), Mini Golf's first CPU putt (1.3 s: `fieldOf` over all nine holes went from 4,132 to 38 ms unthrottled with the same values), Bumper Cars' loading (3.6 s, now 1.8). While a person lines up a bowl nothing is redrawn but once a second (`Rest` in bowling/src/ui.js): 2% of a core, was 13.

The limits below fit this container, whose speed drifts by up to 40% from run to run, so passing them proves little about small changes. Use `node shared/tests/compare.js REV GAME ...` for those. The light (WebGL) is off in all these tests: on a software renderer its pass got 15 to 25% cheaper. No real phone has been measured.

Commands:
- Bowling: `node shared/tests/perf.js bowling --p50-ms 51 --p95-ms 100 --js-ms 16 --max-steps 16 --idle-cpu 5 --heap-mb 40 --max-kb 215`
- Soccer: `node shared/tests/perf.js sevens --p50-ms 34 --p95-ms 84 --js-ms 16 --idle-cpu 2 --heap-mb 20 --max-kb 370`
- Golf: `node shared/tests/perf.js golf --p50-ms 17 --p95-ms 20 --js-ms 4 --idle-cpu 2 --heap-mb 10 --max-kb 165`
- Racing: `node shared/tests/perf.js racing --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 8 --idle-cpu 2 --heap-mb 10 --max-kb 215`
- Air Hockey: `node shared/tests/perf.js airhockey --p50-ms 17 --p95-ms 20 --js-ms 3 --max-steps 16 --idle-cpu 2 --heap-mb 10 --max-kb 145`
- Disc Golf: `node shared/tests/perf.js discgolf --p50-ms 34 --p95-ms 84 --js-ms 12 --max-steps 16 --idle-cpu 2 --heap-mb 10 --max-kb 205` (30 fps in the test: the rotated hole art, see the Disc Golf section; script about 4.7 ms a frame, mostly the CPU planner's 6 ms slices)

- Chess: `node shared/tests/perf.js chess --p50-ms 17 --p95-ms 20 --js-ms 3 --idle-cpu 2 --heap-mb 16 --max-kb 180` (the gameplay window drags a piece round while Hard thinks in its worker)
- Volleyball: `node shared/tests/perf.js volleyball --p50-ms 17 --p95-ms 34 --js-ms 6 --max-steps 14 --idle-cpu 2 --heap-mb 10 --max-kb 195`
- Ice Hockey: `node shared/tests/perf.js icehockey --p50-ms 34 --p95-ms 51 --js-ms 6 --max-steps 14 --idle-cpu 2 --heap-mb 10 --max-kb 195`
- American Football: `node shared/tests/perf.js football --p50-ms 34 --p95-ms 50 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 205` (30 fps in the test: twelve jointed players, about 5 ms a frame without the slowdown)
- Ultimate Frisbee: `node shared/tests/perf.js frisbee --p50-ms 34 --p95-ms 50 --js-ms 6 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Basketball: `node shared/tests/perf.js basketball --p50-ms 34 --p95-ms 51 --js-ms 7 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Pool: `node shared/tests/perf.js pool --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Table Tennis: `node shared/tests/perf.js tabletennis --p50-ms 34 --p95-ms 51 --js-ms 7 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Curling: `node shared/tests/perf.js curling --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Sumo: `node shared/tests/perf.js sumo --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Dodgeball: `node shared/tests/perf.js dodgeball --p50-ms 34 --p95-ms 51 --js-ms 16 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Skiing: `node shared/tests/perf.js skiing --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Athletics: `node shared/tests/perf.js athletics --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Water Slides: `node shared/tests/perf.js waterslides --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Car Football: `node shared/tests/perf.js carfootball --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Pinball: `node shared/tests/perf.js pinball --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Word Bomb: `node shared/tests/perf.js wordbomb --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 16 --max-kb 370`
- The island: `node shared/tests/perf.js world --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 310`
- Wiki Race: `node shared/tests/perf.js wikirace --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 200`
- Bumper Cars: `node shared/tests/perf.js bumper --p50-ms 17 --p95-ms 34 --js-ms 4 --max-steps 8 --idle-cpu 2 --heap-mb 10 --max-kb 160` (p95 is the shrinking phase, when the ground is drawn in full each frame)

The `bowling` preset supplies the page, the gameplay start (two CPU bowlers), the two idle states (main menu, a human lining up) and the steps expression. Another game passes its built page plus `--start EXPR`, one or more `--idle EXPR`, optionally `--ready EXPR` and `--steps EXPR`.

Rules for every game: cap the canvas ratio with `fitCanvas`, run frames at the idle rate when nothing moves, run nothing while hidden, keep gradients and `shadowBlur` out of per-frame drawing, and avoid per-frame allocations.

## The island (world)

The resort as a place. `site/index.html` opens with a panel, "Enter the resort", that leads to `world/index.html`. Scope and the options left out are in `notes.md` §8.

**Playing it.** Walk with W A S D, arrows, a stick, a touch stick, or by clicking a place. Shift runs, K hops. A yellow arrow marks each door. Space goes in: the walker steps in, an iris closes on the door, and the page changes to the game. Leaving the game (title, menu, pause menu or result) opens the island again at that door. M is the map with a ride to any door and "Surprise me". The passport has a stamp per game and twelve lost balls with clues, and both unlock hats, worn at the Grand Hotel. There are five balls to kick, a goal, guests with something to say about the nearest game, a dog that follows after a pat, and gulls. Time of day follows the clock (sunset 17:00 to 20:00 and 6:00 to 7:00, night 20:00 to 6:00) or the setting.

**Files (`world/src`).**

| File | Holds |
| --- | --- |
| `map.js` | coast, streets, `VENUES`, props, lost balls, solid shapes, `pushOut`. Runs in Node |
| `sim.js` | `Sim`: walking, `route` on the street graph, guests, dog, balls, gulls, `near` (what Space would do), events in `Sim.ev`. Runs in Node |
| `base.js` | storage, settings, keys, looks, hats, what guests say, sound |
| `paint.js` | `Kit`: walls, roofs, windows, signs, awnings and other parts, with their night lights |
| `places.js` | `FACE[id]` paints a building, `GROUND[id]` and `PARTS[id]` a pitch |
| `scene.js` | `Scene`: ground tiles, pictures, props, `picture()` (the whole island as one image, for the map and the hub panel) |
| `render.js` | camera, people, things that move, draw order, particles, speech |
| `ui.js` | iris, prompt, menus, map, touch, the loop, `arrive()` |

**Going in and coming back.** The link is `../<href>#world=<id>`. `resort/build.js` turns that into `window.RESORT = '../world/index.html#<id>'`, and `arrive()` puts the walker at that door and removes the hash. The door is in the address on purpose: opened from disk, Chromium sometimes hands a page an old copy of localStorage after a page change (a one-line test page does it too, about 1 reload in 4 when quick; never seen over HTTP), and some browsers do not share storage between files at all. With the browser's Back button there is no hash, so the door comes from `world.at`. `Me.stamp` and `UI.keep` read what is stored before they write, so an old copy never erases stamps or balls.

**Traps.**

- The menus' class is the screen's name, so the map's own box is `.isle`, not `.map`.
- The fountain (`src/fountain.js`) is worked out from the clock alone. Every jet is a throw from a spout into water at one gravity, which `tests/logic.js` checks. The still body of the water is baked into the basin's picture (`Fountain.body`), and only drops, rings and spray are drawn each frame, in three paths. Drawn stroke by stroke it cost 13 ms on the slowed phone, enough for `pace()` to lower the resolution and repaint every ground tile, a freeze of half a second. When measuring drawing, read a pixel back, or only the script is counted.
- The hub paints its island panel with the island's own `map`, `paint`, `places`, `fountain` and `scene` files (`ISLE` in `resort/build.js`). If one of these starts to need another file, add it there too.
- A guest leaving a building is set down outside its walls (`pushOut`), or they stand in the door frame for a moment.
- A gamepad button still down when a screen changes must not count as a new press (`UI.show` marks it as held).
- A picture's box has to hold all of it, or it is cut off with a straight edge (tree tops, flags).
- Things north of a south-side gate hide the walker. `one()` fades them, and `gate` marks the arches.

**Cost.** `node shared/tests/perf.js world --p50-ms 34 --p95-ms 51 --js-ms 8 --max-steps 14 --idle-cpu 2 --heap-mb 12 --max-kb 310` sprints between far doors on the slowed phone. An untouched island keeps full rate for 25 seconds, then drops to the idle rate. Menus and the map stand still.

## The resort hub

**The top panel** is painted by the island's own code (`Isle.picture`), by day, at sunset or at night like the island itself. It takes about 80 ms on a laptop, once per resize.


The card pictures and the dusk sky are in `resort/src/art.js`, one function per game as `art(g, w, h)`. `resort/build.js` puts `shared/art.js`, `shared/figure.js` and that file into the page at `/*__ART__*/`, so open `site/index.html`, not `resort/src/index.html`. All of it is painted once per resize (about 350 ms on the 4x slowed phone profile), then the page idles.

`resort/src/index.html` is one self-contained page: a dusk sky over the sea with a small stadium, a card for each open game (Soccer, Bowling, Tennis and Badminton, which both open `courts/` with `?sport=`, Mini Golf, Racing, Air Hockey, Disc Golf, Bumper Cars, Chess, Volleyball, Ice Hockey, American Football, Ultimate Frisbee, Basketball, Pool, Table Tennis, Curling, Sumo, Dodgeball, Skiing, Athletics, Water Slides, Car Football, Pinball, Word Bomb, Wiki Race). `SOON` lists smaller "coming soon" cards; it is empty now, which hides the heading (add an entry to bring it back). All art is drawn on canvases once per resize. Nothing animates, so the page idles at zero CPU. Arrow keys and gamepads move between cards by screen position, and gamepads are polled only while one is connected. The last game played is remembered (`resort.last`) and its card says "Play again".

**Order.** Cards are grouped by the part of the island a game is on (`AREAS`). A game missing from `AREAS` gets no card. The bar above them adds up the medals (`medals()`), read again on `pageshow`.

**Lazy loading.** Each game is a separate page. The hub links to `<game>/index.html` with no query string. `resort/build.js` (`copyGame`) sets `window.RESORT` after `<head>` in each game page it copies into `site/`: the address of the way back, which is the hub, or a door on the island (see "The island"). With it (`FROM_RESORT` in each game's `ui.js`) the game shows a "← Resort" button on its title screen and "Back to the resort" in its main menu and pause menu, all going to `window.RESORT`. It survives a reload and works from disk. The standalone builds (`sevens-rush.vercel.app`, each game's own `index.html`) have no flag and show no resort link. The file names are spelled out so the site also works opened straight from disk: `file://` does not serve a folder's `index.html` and shows a file listing instead. The hub loads no game code, and leaving a game frees everything it used.

**Build.** `node resort/build.js` rebuilds Soccer's `web/`, and the `index.html` of every game listed in `ONE_FILE` (bowling, courts, golf, racing, airhockey, discgolf, bumper, chess, volleyball, the sport.js games and the island). Skip that with `--no-games`. It then assembles `site/`: `index.html` (the hub), `sevens-rush/` (a copy of `web/`, without its dotfiles) and `<game>/index.html` for each `ONE_FILE` game. About 4 MB in total, one page at a time. `site/` is generated and gitignored. To try it, open `site/index.html` directly, or run `node shared/tests/serve.js site 8080` and open http://127.0.0.1:8080/.

**Deploy.** Two hosts, both by hand after merging to `main`. Vercel: see "The resort (all games)" under Deploying. GitHub Pages: the `gh-pages` branch holds the contents of `site/` and nothing else, plus an empty `.nojekyll`. To update it, run `node resort/build.js --no-games` on `main`, then commit the new `site/` onto `gh-pages` and push (`git worktree add ../pages gh-pages` keeps it apart from the sources). It is served from `/claude-sports/`, so every link in the site must stay relative.

**Test.** `node resort/tests/hub.js OUTDIR` (repo root, after the build) serves `site/` over HTTP and checks: the cards and their art, that the hub requests no game files, the coming-soon note, keyboard movement, opening and returning from Soccer and Bowling (title button and menu item), the Tennis and Badminton cards opening Tennis and Badminton on their sport, the "Play again" memory, no sideways scroll on a phone, a tap opening a game, and every game opening and returning with the site loaded from disk. Expect `hub ok`.

**Add a game.** Put it in its own folder with a build. Add an entry to `GAMES` in `resort/src/index.html` with an art function, add its folder to `ONE_FILE` in `resort/build.js`, show the resort link when `window.RESORT` is set, and extend `resort/tests/hub.js`.
