# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo at a glance

- `sevens-rush/`: a seven-a-side arcade football game in plain JavaScript on the resort's own 3D stage: no framework, no runtime dependencies, no image or audio files (shapes, textures and light are made in code, sound is synthesised with Web Audio).
- `bowling/`: "Bowling", ten-pin bowling built the same way. One build output, `bowling/index.html`.
- `courts/`: "Tennis" and "Badminton", two separate sports that share code. `?sport=tennis|badminton` alone says which one the page is, and no menu switches between them (owner's rule). One build output, `courts/index.html`. Local play only so far (vs CPU, two players, watch).
- `golf/`: "Mini Golf", nine-hole mini golf for 1 to 4 players, built the same way. One build output, `golf/index.html`. No online play and no `shared/net.js` in its build.
- `racing/`: "Racing", old open racers on three hilly circuits, seen from behind the car, built the same way. One person against CPU drivers, two on one screen, or up to four online through `shared/net.js`. One build output, `racing/index.html`.
- `airhockey/`: "Air Hockey", air hockey against the CPU or for two players on one device. One build output, `airhockey/index.html`. No online play.
- `discgolf/`: "Disc Golf", nine-hole disc golf for 1 to 4 players with CPU throwers. One build output, `discgolf/index.html`. No online play.
- `bumper/`: "Bumper Cars", a bumper car arena where the last car on the platform wins the round, 1 or 2 people plus CPU drivers. One build output, `bumper/index.html`. No online play.
- `chess/`: "Chess", chess against a CPU player at four levels or two people on one device, with take-backs, hints and a saved game. One build output, `chess/index.html`. No online play.
- `volleyball/`: "Volleyball", beach volleyball two against two, 1 or 2 people plus CPU players. One build output, `volleyball/index.html`. No online play.
- `icehockey/`: "Ice Hockey", three skaters and a keeper a side, 1 or 2 people plus CPU players. One build output, `icehockey/index.html`. No online play.
- `football/`: "American Football", six a side on a fifty-yard field with play cards, 1 or 2 people plus CPU players. One build output, `football/index.html`. No online play.
- `frisbee/`: "Ultimate Frisbee", five a side in a park, 1 or 2 people plus CPU players. One build output, `frisbee/index.html`. No online play.
- `basketball/`: "Basketball", three on three on a painted court by the sea, 1 or 2 people plus CPU players. One build output, `basketball/index.html`. No online play.
- `pool/`: "Pool", 8-ball and 9-ball for one person against the CPU, or two taking turns. One build output, `pool/index.html`. No online play.
- `tabletennis/`: "Table Tennis", table tennis in a warehouse loft, 1 or 2 people. One build output, `tabletennis/index.html`. No online play.
- `curling/`: "Curling", four stones a side, for one person against the CPU, or two taking turns. One build output, `curling/index.html`. No online play.
- `sumo/`: "Sumo", best of a few bouts for one person against the CPU, or two against each other. One build output, `sumo/index.html`. No online play.
- `dodgeball/`: "Dodgeball", four a side with four balls, for one person, two together or two against each other. One build output, `dodgeball/index.html`. No online play.
- `skiing/`: "Skiing", parallel slalom and giant slalom on two equal courses, for one person or two side by side. One build output, `skiing/index.html`. No online play.
- `athletics/`: "Athletics", sprint, hurdles, long jump and javelin with a medal table, four athletes at once, for one or two people. One build output, `athletics/index.html`. No online play.
- `waterslides/`: "Water Slides", four riders in rubber rings race down a flume, three slides or a cup, split screen for two. One build output, `waterslides/index.html`. No online play.
- `carfootball/`: "Car Football", buggies and a giant patchwork ball in a walled ground, one to three cars a side, for one or two people. One build output, `carfootball/index.html`. No online play.
- `pinball/`: "Pinball", two real machines with ramps, targets, a hole and multiball, one person against the house score or two in turns. One build output, `pinball/index.html`. No online play.
- `wordbomb/`: "Word Bomb", type a word that holds the letters on the bomb before its fuse runs out, one person against one to three CPU players or two to four people in turns. One build output, `wordbomb/index.html`. No online play.
- `wikirace/`: "Wiki Race", get from one article to another by its links alone, in the fewest clicks or the fastest time, one to four people in turns, with articles from Wikipedia's API or a bundled pocket book. One build output, `wikirace/index.html`. No online play.
- `shared/sport.js`, `shared/sport.html`, `shared/sport-build.js`: the menus, two-button input, touch stick, scoreboard and loop for team games (Ice Hockey, American Football, Ultimate Frisbee). See "The team-game kit" below.
- `shared/net.js`: online play between devices (WebRTC, one device hosts). Soccer, bowling and racing concatenate it into their builds. `shared/tests/` holds its test, a Playwright finder (`pw.js`), a static server (`serve.js`) that the other tests reuse and the performance test (`perf.js`).
- `shared/core.js`: what canvas games have in common (input, audio synth, storage, loop, canvas sizing). Every game except Soccer and the courts game (tennis and badminton) concatenates it first. See "Shared core" below.
- `shared/face.js`: a large face with moods for big figures (Word Bomb, Wiki Race), drawn over the head from `shared/figure.js`.
- `shared/stage.js`: **the 3D stage every game and the island are drawn on**, our own WebGL2 renderer (materials, sun and lamps, soft shadows, reflections, bloom, quality steps). `shared/people.js` puts people on it (`Cast`), `shared/arena.js` has cameras (`Eye`), places (`Place`), marks and particles. The header of each file is its manual, `handoff.md` → "The 3D stage" the rest.
- `shared/art.js` and `shared/figure.js`: the drawing kit (one global, `Art`) for textures and the HUD, and the jointed figure that `people.js` gives a body. A figure steps by how far it really moves, so give `Art.solve` its true `x`, `y` and `dt`, and `f.ex, f.ey` to watch the ball. See `handoff.md` → "The drawing kit".
- `world/`: the island, the resort you walk around. Built like a game (`world/build.js` -> `world/index.html`) and copied to `site/world/`. All 27 games have a door on it.
- `resort/`: the hub page (`resort/src/index.html`), its photographs (`resort/pics/*.webp`, taken of our own games by `resort/photos.js`) and `resort/build.js`, which assembles hub plus games into `site/` (generated, gitignored).
- `AUDIT.md`: what was wrong with the resort in December 2026, the bar every game is held to since, and where each one stands.
- `handoff.md`: the detailed reference: architecture, ball/AI/keeper internals, tuning values, deploy procedure and known traps. Read the relevant section before changing game logic. Keep it up to date when behaviour changes.
- `notes.md`: answers to the owner's "let me know my options" questions (surfaces, online play, more games).
- `prompt.md`: the owner's roadmap. It covers soccer fixes, then growing this into a multi-sport "resort" with lazily loaded games behind a menu. It also says that when the owner asks to be told about further options, the answer goes in a root `notes.md`, not in chat.

Each game is named for its sport, plainly (Soccer, Bowling, Chess), at the owner's request (December 2026). Folder names and storage keys kept their old names (`sevens-rush/`, `starlight.`, `rallypoint.`), so saved settings and scores survive. Keep everything original. Soccer (`sevens-rush/`) was inspired by an existing game's genre, but it must not take that game's name, assets or look, and new games follow the same rule.

## Guidelines for every session

Read these before changing anything. They keep twenty-seven games built by different sessions feeling like one resort.

1. **Orient first.** Read this file, `prompt.md` (the owner's roadmap), `notes.md` (options already given) and the `handoff.md` section of the game you are touching. Run `git log --oneline -10`: other sessions and the owner commit here too, sometimes as patches.
2. **Controls follow `CONTROLS.md`.** Every action gets a role (a main, b second or back, x and y extras, hold, l / r pair). Build key maps with `stdKeys()`, so Space and J are always the main action, K always the second, Shift only ever sprint-style holding, Esc/P/Start pause, and two people on one keyboard split into W A S D + Space/F/G and arrows + . / Enter. Hints read the real binding, never a hard-coded key name. Add every new game to `shared/tests/controls.js`.
3. **One quality, a place for each.** Every game is a different place in the same toy-like 3D world: its own building or landscape, hour, light, camera, lettering, menu colour and scoreboard, and the score is part of the place where it can be. Nothing is shared by default just because it is there: two games with the same light, boards or crowd are a fault. Draw on `Stage`; the 2D canvas over it is only for the HUD. The bar is in `AUDIT.md`. Never declare a global called `Art`, `Stage`, `Geo`, `X`, `Cast`, `Eye` or `Place` in a game.
4. **Menus look and work alike.** Title screen, then main menu, then setup, then the game. Enter, Space or A confirms. Esc, Backspace or B goes back. Pause opens a menu with Resume, How to play, Settings, Restart and Quit. A result screen offers Play again. With `window.RESORT` set, show "← Resort" on the title and "Back to the resort" in the main menu and the pause menu. All go to `window.RESORT`, which is an address: the hub, or the door on the island the player came in by. Copy the HTML and CSS shell of an existing game rather than inventing new styles.
5. **Low power on every device.** Build games on `shared/core.js`: canvas scale capped at `DPR_CAP`, a fixed-step `Stepper`, and the idle-rate `Loop` with an honest `busy()`. Things that never move go into `Stage.still` once, moving ones through `Stage.put`, and nothing is allocated per frame. The stage lowers its own quality when frames stay slow. One self-contained `index.html` per game, about 300 KB with the stage (100 KB zipped), with no image or audio files and no runtime dependencies. Word Bomb has its word list on top, and the island is about 430 KB (143 KB zipped) with its 28 places. The only image files are the hub's photographs. Check with `shared/tests/perf.js`.
6. **A game is done when it is tested.** Each game needs a `tests/logic.js` (rules, physics and CPU, headless where possible) and a `tests/flows.js` (menus and a real keyboard game, a phone with touch, the resort link, no console errors). Run them, plus `shared/tests/controls.js` and `resort/tests/hub.js`, and look at the screenshots before committing. Try to break things: rapid presses, pause mid-action, phones in both orientations.
   **Somebody new must be able to play it.** The first match is on Easy (a saved setup is kept). There are four levels everywhere: Easy, Medium, Hard and Expert, and Expert must beat a very good player more often than not without being perfect. Whatever comes at a person leaves them time to see, choose and move: about 0.85 s on Easy, 0.65 on Medium, 0.5 on Hard. Put the person's numbers in `tests/person.js`, add the game to `shared/tests/play.js`, and run it before and after any change to speeds or CPU levels. A simulated person that sees everything at once hides exactly the faults a real one meets.
   **CPU players move like people.** They see late, commit to a plan and move with limited acceleration. `shared/tests/feel.js` measures turning back and forth and sudden kicks, and must say "feel ok" after any change to a CPU player.
7. **Adding a game.** Give it its own folder with `build.js` and `src/`, a card in `GAMES` in `resort/src/index.html` with a photograph (`SHOTS` in `resort/photos.js`), an entry in `ONE_FILE` in `resort/build.js`, a place on the island (`VENUES` in `world/src/map.js`, a builder in `MAKE` in `world/src/places.js`, a line in `NEARBY`), and checks in `resort/tests/hub.js` and `shared/tests/controls.js`. Then add a section here and in `handoff.md`.
8. **Builds are committed.** Edit `src/`, rebuild with `node resort/build.js`, and commit the sources and the rebuilt outputs together. The deployed site copies committed outputs only.
9. **Write it down.** Update `handoff.md` (how it works, tuning values, traps) and this file when behaviour changes. When the owner asks for options, write them in `notes.md`, not in chat. Only ask the owner about permissions or outward-facing steps; make the other decisions and record them.
10. **Deploy only when asked.** Follow "Deploying" below. Check the live files against the build afterwards.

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
node tests/mobile.js OUTDIR    # iPhone landscape and portrait, touch stick and buttons, expect "mobile ok"
node tests/human.js OUTDIR     # one scripted keyboard player
node tests/twop.js OUTDIR [coop]
node tests/setpiece.js         # set-piece aim and arrow-vs-kick agreement, expect "all set pieces ok"
node tests/clock.js 12         # added time, injuries, half lengths
node tests/offside.js 8        # offside rulings, then CPU matches with offside on and off
node tests/online.js OUTDIR     # host plus two guests (one a phone) playing online in one browser
node tests/online_modes.js OUTDIR  # online shoot-out, training, cup and a guest joining mid-match
```

- By default the tests load `../index.html`, so run `node build.js` first. Set `GAME_URL` to test `web/` or the live site.
- `playwright` is not in `package.json` on purpose. Cloud sessions use the preinstalled global copy. Do not add it as a dependency or run `npx playwright install`, because the version mismatch breaks the browser launch. On a local machine, install it outside `package.json` (globally, or with `npm install --no-save`).
- The `npm run test:flows` script writes to `/tmp`. On Windows, pass a real directory to `node tests/flows.js` instead.
- Look at the screenshots the tests save. Several real bugs were visible only there, such as the overlay dimming the game, an invisible night mode and banner overflow on phones.

```
# the first-play card, checklist, medals, light and the sport split, all 27 games (about 90 s; name games to run some)
node shared/tests/coach.js OUTDIR [GAME ...]
# do CPU players move like people? Turning back and forth, sudden kicks, late eyes (expect "feel ok")
node shared/tests/feel.js [GAME ...]
# do people move like people? The rig alone in plain Node (1 s, "motion ok"), then everybody in 18 pages (60 s, "people ok")
node shared/tests/motion.js && node shared/tests/people.js [GAME ...]
node shared/tests/motion-sheet.js OUT.png   # gaits and stances frame by frame, to look at
# does the light belong to each place? Moves, never jumps, stays on the ground, is cut by things, differs between places (60 s); expect "light ok"
node shared/tests/light.js [GAME ...]
# load time and the longest freeze at the start of play, all games (about 130 s, on a quiet machine); expect "stall ok"
node shared/tests/stall.js [GAME ...]
# is this build faster than commit REV? Old and new timed in turn, because machine speed drifts (about 20 s a game)
node shared/tests/compare.js REV GAME [GAME ...]
```

### Bowling, online play and the resort

```bash
node bowling/build.js                    # shared/core.js + bowling/src + shared/net.js -> bowling/index.html
node golf/build.js                       # golf/src -> golf/index.html
node racing/build.js                     # shared/core.js + racing/src + shared/net.js -> racing/index.html
node airhockey/build.js                  # airhockey/src -> airhockey/index.html
node discgolf/build.js                   # discgolf/src -> discgolf/index.html
node bumper/build.js                     # bumper/src -> bumper/index.html
node chess/build.js                      # chess/src -> chess/index.html
node volleyball/build.js                 # volleyball/src -> volleyball/index.html
node icehockey/build.js                  # shared/sport.js + icehockey/src -> icehockey/index.html
node football/build.js                   # shared/sport.js + football/src -> football/index.html
node basketball/build.js                 # shared/sport.js + basketball/src -> basketball/index.html
node pool/build.js                       # shared/sport.js + pool/src -> pool/index.html
node tabletennis/build.js                # shared/sport.js + tabletennis/src -> tabletennis/index.html
node curling/build.js                    # shared/sport.js + curling/src -> curling/index.html
node sumo/build.js                       # shared/sport.js + sumo/src -> sumo/index.html
node dodgeball/build.js                  # shared/sport.js + dodgeball/src -> dodgeball/index.html
node skiing/build.js                     # shared/sport.js + skiing/src -> skiing/index.html
node athletics/build.js                  # shared/sport.js + athletics/src -> athletics/index.html
node waterslides/build.js                # shared/sport.js + waterslides/src -> waterslides/index.html
node carfootball/build.js                # shared/sport.js + carfootball/src -> carfootball/index.html
node pinball/build.js                    # shared/sport.js + pinball/src -> pinball/index.html
node wordbomb/build.js                   # shared/sport.js + wordbomb/src -> wordbomb/index.html
node wikirace/build.js                   # shared/sport.js + wikirace/src -> wikirace/index.html
node frisbee/build.js                    # shared/sport.js + frisbee/src -> frisbee/index.html
node world/build.js                      # shared kit + world/src -> world/index.html
node resort/build.js [--no-games]        # rebuilds every game (unless --no-games), then assembles site/
node resort/photos.js [--try N OUT] [ID…] # new photographs for the hub, when a game changes its looks (about 15 s each, name a few at a time)
node shared/tests/serve.js site 8080     # try the whole resort at http://127.0.0.1:8080/

# run from the folder named in each comment
node tests/logic.js [N]                  # bowling/: scoring, splits, physics, CPU levels; expect "logic ok"
node tests/flows.js OUTDIR               # bowling/: menus and a real keyboard game; expect "flows ok"
node tests/online.js OUTDIR              # bowling/: host plus two guests in one browser; expect "online ok"
node tests/logic.js [N]                  # golf/: scoring, physics, rules, CPU levels, takes minutes, expect "logic ok"
node tests/flows.js OUTDIR               # golf/: menus, keyboard and mouse strokes, a full round, expect "flows ok"
node tests/logic.js [seeds]              # racing/: tracks, lap counting, collisions, CPU races and levels, expect "logic ok"
node tests/flows.js OUTDIR               # racing/: menus and a real keyboard race, expect "flows ok"
node tests/logic.js [N]                  # airhockey/: geometry, physics, rules, full matches, CPU levels against human-like bots; expect "logic ok"
node tests/flows.js OUTDIR               # airhockey/: menus, keyboard, mouse, pause, a won match, two players, phone touch, resort link; expect "flows ok"
node tests/logic.js [N]                  # discgolf/: zones, flight, basket, hazards, scoring, CPU rounds per level; expect "logic ok"
node tests/flows.js OUTDIR               # discgolf/: menus, hold-to-throw keyboard turn, mouse drag, pause, a full round, phone, resort link; expect "flows ok"
node tests/logic.js [N]                  # bumper/: handling, hits, falls and credit, the edge, rounds, CPU matches and levels against human-like bots; expect "logic ok"
node tests/flows.js OUTDIR               # bumper/: menus, keyboard match, pause, result, two players, phone stick and boost, resort link; expect "flows ok"
node tests/logic.js [N]                  # chess/: perft, make/unmake, notation, special moves, endings, the search, CPU levels (plain Node, no browser); expect "logic ok"
node tests/flows.js OUTDIR               # chess/: menus, clicks, drag, keyboard cursor, CPU worker, undo, hint, saved game, promotion, mate, two players, phone; expect "flows ok"
node tests/logic.js [N] [part]           # volleyball/: flight, net, touches, serves, scoring, CPU levels and human-like bots (plain Node; parts rules, cpu, people can run side by side); expect "logic ok"
node tests/flows.js OUTDIR               # volleyball/: menus, serve, run, jump, pass, pause, result, two players in both modes, phone, resort link; expect "flows ok"
node tests/logic.js [N] [part]           # icehockey/: rink, puck, goals, passes, shots, checks, face-offs, periods, CPU levels and human-like bots (plain Node; parts rules, cpu, people can run side by side); expect "logic ok"
node tests/flows.js OUTDIR               # icehockey/: shared/tests/sport.js plus a face-off, pass, shot and check by keyboard; expect "flows ok"
node tests/logic.js [N] [part]           # football/: plays, passes, runs, tackles, downs, drives, kicks, overtime, CPU levels and human-like bots (same parts as icehockey/); expect "logic ok"
node tests/flows.js OUTDIR               # football/: shared/tests/sport.js plus cards, snap, pass, juke, dive and field goal; expect "flows ok"
node tests/logic.js [N] [part]           # frisbee/: throws, catches, blocks, the count, turnovers, points, CPU levels and human-like bots (same parts as icehockey/); expect "logic ok"
node tests/flows.js OUTDIR               # frisbee/: shared/tests/sport.js plus aiming, the three throws, dive, switching and a point; expect "flows ok"
node tests/logic.js [N] [part]           # basketball/: shots, timing, dunks, passes, blocks, steals, clocks, overtime, CPU levels and human-like bots (same parts as icehockey/); expect "logic ok"
node tests/flows.js OUTDIR               # basketball/: shared/tests/sport.js plus a timed shot, pass, dunk, jump, switch and steal; expect "flows ok"
node tests/logic.js [N] [part]           # pool/: cushions, pockets, spin, break shots, the rules of both games, CPU levels and person-like bots. Parts: rules, cpu, people, and one kind of bot with `people newcomer`; expect "logic ok"
node tests/flows.js OUTDIR               # pool/: shared/tests/sport.js with `turns: true` plus aiming by keys and mouse, spin, calling a shot off, ball in hand; expect "flows ok"
node tests/logic.js [N] [part]           # tabletennis/: flight, spin, swing timing, the serve, scoring, CPU levels and person-like bots (parts as in icehockey/); expect "logic ok"
node tests/flows.js OUTDIR               # tabletennis/: shared/tests/sport.js with `up` and `versus` plus the serve, a drive, a chop and a smash; expect "flows ok"
node tests/logic.js [N] [part]           # curling/: weight, curl, sweeping, collisions, hog line, guard rule, counting, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # curling/: shared/tests/sport.js with `turns: true` plus aiming, curl, weight, sweeping and a takeout; expect "flows ok"
node tests/logic.js [N] [part]           # sumo/: walking, shoves, charges, sidesteps, throws, the ring, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # sumo/: shared/tests/sport.js with `versus: 1` plus a shove, a charge, a sidestep, a throw and a push out; expect "flows ok"
node tests/logic.js [N] [part]           # dodgeball/: the rush, throws, dodges, catches and returns, rounds, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # dodgeball/: shared/tests/sport.js plus the rush, a throw, a dodge, a catch and an out; expect "flows ok"
node tests/logic.js [N] [part]           # skiing/: gates, penalties, tight turns, jumps, falls, swapping courses, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # skiing/: shared/tests/sport.js plus the start push, steering, tucking, the net, the finish, a jump and two people by keyboard; expect "flows ok"
node tests/logic.js [N] [part]           # athletics/: the gun, steps on the beat, hurdles, dips, jumps, throws, fouls, points, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # athletics/: shared/tests/sport.js plus the gun, steps on the beat, a hurdle, a jump, a throw, a foul, the table and two people by keyboard; expect "flows ok"
node tests/logic.js [N] [part]           # waterslides/: the start, leaning, turns, the current, boosts, rings, ducks, drops, the rim, shoves, the cup, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # waterslides/: shared/tests/sport.js plus the flying start, leaning, a boost, a shove, a ring, a duck, a drop, the rim, the finish, two people and the cup; expect "flows ok"
node tests/logic.js [N] [part]           # carfootball/: driving, boost, orbs, jumps, hits, walls, goals, full time, CPU levels and person-like bots (parts as in pool/); expect "logic ok"
node tests/flows.js OUTDIR               # carfootball/: shared/tests/sport.js with `settle` plus driving, boost, an orb, a jump, a goal, overtime and three a side; expect "flows ok"
node tests/logic.js [N] [part]           # pinball/: the plunger, flippers, catching a ball, bumpers, ramps, targets, multiball, lanes, tilt, turns, CPU games and person-like bots (parts as in pool/; the long parts use every core); expect "logic ok"
node tests/flows.js OUTDIR               # pinball/: shared/tests/sport.js with `turns` plus the plunger, each flipper by key, a short tap, a nudge, a ramp, multiball, the bonus and two people; expect "flows ok"
node tests/logic.js [N] [part]           # wordbomb/: the word list, every refusal, passing, hot words, lives, the end and person-like bots against each level (parts: rules, people); expect "logic ok"
node tests/flows.js OUTDIR               # wordbomb/: shared/tests/sport.js with `turns` and `btn` plus typing by keys, gamepad and taps, a refused word and the explosion; expect "flows ok"
node tests/logic.js [N] [part]           # wikirace/: the pocket book's links and pars, a race, ranking, and the requests, redirects, cache and failures of the Wikipedia source against made-up answers; expect "logic ok"
node tests/flows.js OUTDIR               # wikirace/: shared/tests/sport.js with `turns`, `btn` and `page` plus the reader's safety, links by mouse, keys, gamepad and taps, the clock, one's own pair, a busy Wikipedia, two people and the credit; expect "flows ok"
# racing's tests do not cover two players or online play
node world/tests/logic.js                # the island: every door, stamp and lost ball reachable, nothing overlaps, ten minutes of random steering; expect "logic ok"
node world/tests/flows.js OUTDIR         # after resort/build.js: walking, doors, map, passport, wardrobe, phone, gamepad, into four games and out again; expect "flows ok"
node shared/tests/net.js                 # repo root: net.js on its own; expect "net ok, no errors"
node shared/tests/controls.js            # repo root, after the builds: every game's key map follows CONTROLS.md; expect "controls ok"
node shared/tests/perf.js bowling [budget flags]  # repo root, after the build: 4x CPU throttle, frame times and idle CPU against the budget in handoff.md
node shared/tests/play.js [GAME…]        # repo root, after the builds: can a person play it? Every timed game played through its real page by a simulated newcomer with late hands: it starts on Easy, can be won and lost, ends in time and leaves time to react; expect "play ok". N=16 KIND=regular LEVEL=1 prints another pairing
node resort/tests/hub.js OUTDIR          # repo root, after resort/build.js: hub, links both ways, phone; expect "hub ok"

node courts/build.js                     # courts/src -> courts/index.html
node tests/logic.js [N]                  # courts/: scoring, line calls, serve rules, solver, CPU matches (plain Node, no browser); expect "logic ok"
node tests/flows.js OUTDIR               # courts/: menus, keyboard serve and swing, pause, two players, result, resort link, phone; expect "flows ok"
```

- These tests find Playwright through `shared/tests/pw.js`: the `PW` env var, then a normal `require`, then `sevens-rush/node_modules/playwright`. Each exits non-zero on failure.
- Online tests start the local tracker `shared/tests/tracker.js` and set `Net.cfg.ice = []`, so no request leaves the machine, and launch Chromium with `--disable-features=WebRtcHideLocalIpsWithMdns` so local candidates connect.

## Architecture essentials

- **One shared global scope.** `../shared/net.js`, `src/engine.js`, `sim.js`, `render.js`, `online.js` and `ui.js` are classic scripts, not modules. Top-level declarations are visible across files. The load order net → stage → art → figure → people → engine → sim → arena → render → online → ui is required, and `ui.js` calls `boot()` last. `build.js` concatenates them into `src/shell.html` at `/*__GAME__*/`. `build-web.js` keeps them as separate files in `web/`.
- **Responsibilities.**
  - `engine.js`: constants, settings, teams and styles, input devices, audio.
  - `sim.js`: `Ball` / `Player` / `Team` / `Match`. Physics, AI, rules, set pieces and replays all live here.
  - `render.js`: the town ground on the 3D stage (`shared/stage.js`, `shared/arena.js`; stage y is minus the match's y), `weather()` swaps light, turf and lamps, `updateCamera` picks the shot, and the HUD goes on the 2D canvas over it (`proj()` writes `PX/PY/PK` in canvas pixels).
  - `ui.js`: DOM menus, touch controls, the main loop.
- **Fixed-step loop.** The step is `STEP=1/120` s, with at most 14 steps per frame. Rendering interpolates between steps. There are two matches: `M`, the real one, and `DEMO`, the muted CPU match behind the menus. `DEMO` is never ticked: behind the menus it is drawn once as a blurred still picture, and so is a paused offline match under a menu (`View.still`). While the picture is still and no input came for 1.5 s, frames drop to a 66 ms timer, and a key or tap wakes them (`wake()` in `ui.js`).
- **Phones.** The touch stick floats under the thumb, the buttons rename themselves by context, and a portrait match waits behind the rotate prompt. The canvas scale is capped at 1.5, and the stage picks its own quality. Details and values are in `handoff.md` → "Touch controls and low power". Keep new per-frame drawing cheap: cache gradients and text, and allocate nothing in `drawWorld`.
- **Input polling rule.** Poll each device exactly once per consumer step. `Match.tick` polls when `polls` is true, and `UI.update` polls only while a menu is showing. When a menu sits over a live match, set `UI.paused=true`. If both poll, presses are lost (this was a real bug).
- **Key labels.** Every on-screen key hint must come from `keyFor()` / `moveLabel()`, because bindings can be changed. Never hard-code key names.
- **Match phases.** A match moves through `set`, `play`, `stop`, `goal`, `replay`, `half`, `end` and `so` (shoot-out). Set pieces have a sub-state `ready` before the taker acts.
- **Units.** Coordinates are metres: `x` runs along the pitch (±32), `y` across it (±21) and `z` is up. Team `dir` (±1) is the direction it attacks, and it flips at half time.
- **Weather.** Rain and snow change physics multipliers (ball friction, bounce, slide distance, player `grip`) as well as the visuals. Night is visual only.
- **Set pieces.** `Match.setPlan()` is shared by the aim arrow (`drawSetAim`) and the kick (`takeSet`). Change both through it, never one side alone.
- **Debug hook.** `window.__game` exposes `M`, `DEMO`, `UI`, `View`, `SETTINGS`, `Online` and `Net`. Tests drive matches with `M.tick()`, set `UI.paused=true`, and skip replays with `M.endReplay()`. `Match.dbg` counts kicks and passes by kind.
- **localStorage.** Keys are `sevensrush.settings`, `sevensrush.sel` and `sevensrush.keys`. Every access is wrapped in try/catch.

### Mini Golf (golf)

- Same classic-script style. Build order is `../shared/core.js` → stage → art → figure → people → base → holes → sim → arena → render → ui, and `ui.js` calls `boot()` last. `src/base.js` holds golf's storage prefix, settings, key map and `Sfx` on top of the shared core. There is no `shared/net.js`.
- `sim.js` holds the ball physics (`Ball`, step `1/240` s, metres, `y` down the page), `prepareHole`, scoring and the CPU (`Planner` tries shots on the real physics, `cpuShot` adds the level's error from `CPU_LEVELS`). `holes.js` holds the nine hole definitions.
- A stroke is a plain `{angle, power}` applied only by `Game.shoot` (`applyShot` in `sim.js`), so an online mode can send it. Moving obstacles have whole-tick periods, and `h.cycle` is their common period, so a CPU plan repeats every cycle.
- Debug hook `window.__golf`. localStorage keys start with `golf.`. Details and tuning are in `handoff.md`.

### Racing (racing)

- Same classic-script style. Build order is `../shared/core.js` → stage → art → figure → people → base → sim → arena → render → `../shared/net.js` → ui → online, and `online.js` calls `boot()` last.
- `base.js` builds racing's layer from the shared core: `store('racing.')`, `SETTINGS`, `Input` (the core's, plus analog gamepad steering, a Y reset and a second gamepad for player 2), `playerInput(out, who)`, `dirPr`/`dirRep`/`keyLab`, `Sfx` (engine and tyre voices), and the seeded `rng`, `gaussOf`, `hashStr`, `mod`, `wrapPI`. The core's `gauss` is unseeded, so the seeded one is `gaussOf`.
- `sim.js` holds `TRACKS`, `Track` (closed spline, walls at `wallD`), `Car` (fixed step `1/120` s), `Race` (checkpoint laps through `cpAdvance`, CPU drivers, collisions, `humans` people on `HUMAN_SLOTS`) and `LEVELS`. Metres, `x` right, `y` down.
- A car is driven by a small object `{st, th, br}` (`car.in`). `playerInput()` fills it for each person on the device, `Race.drive` for CPU cars, and on the host `Online.hostRecv` for each guest. `car.local` marks cars driven from this device.
- Two on one device: W A S D are player 1 (reset R or T), the arrows are player 2 (reset ;), and one person uses both sets.
- Online: the host runs the Race, and guests send `in` and draw from `s` snapshots 80 ms behind. `Net.cfg.app` is `'racing'`. Messages are in `handoff.md`.
- Each circuit is a 3D place with hills and banking. Skid marks are `marks3`. Two people get a view each, one over the other or side by side (`Stage.add`).
- Debug hook `window.__race` (includes `Online` and `Net`). localStorage keys start with `racing.`.

### Air Hockey, Disc Golf and Bumper Cars

- Same classic-script style on the shared core, with no `shared/net.js`. Build order is `../shared/core.js` → stage → art → figure → people → base → (Disc Golf: holes) → sim → arena → render → ui, and `ui.js` calls `boot()` last.
- Air Hockey (`airhockey/`): step `1/240` s with 4 substeps, `x` along the table. Each pointer drives the mallet of the half it lands in, so two people share one phone. Debug hook `window.__puck`, storage prefix `airhockey.`.
- Disc Golf (`discgolf/`): step `1/240` s, `z` up. A throw is a plain `{angle, power, curve}` applied only by `Game.throw` (`applyThrow`). A person's keyboard throw is hold-to-wind-up and release at the mark (`aimInput`), and every human throw wobbles (`humanThrow`). The CPU `Planner` samples throws on the real flight. Debug hook `window.__disc`, storage prefix `discgolf.`.
- Bumper Cars (`bumper/`): step `1/120` s. A car is driven by `car.in` `{x, y, b}` in world axes. A car whose centre leaves the platform is out, and the edge moves in after 30 s. Debug hook `window.__bump`, storage prefix `bumper.`.
- Details and tuning values for all three are in `handoff.md`.

### Chess (chess)

- Same classic-script style on the shared core. Build order is `../shared/core.js` → stage → art → figure → people → base → engine → arena → render → ui, and `ui.js` calls `boot()` last.
- `engine.js` is one function, `makeEngine()`, with no DOM and no globals: the rules (0x88 board, make/unmake, FEN, SAN, `status()`), the evaluation and the search (`think()`). The page uses it for the rules, a Web Worker made from `makeEngine.toString()` runs the CPU's search, and `tests/logic.js` runs it in Node. Keep it self-contained, or the worker breaks.
- A move is made only by `Game.play(m)`. Undo rebuilds the position by replaying the move list. The game in progress is saved as UCI moves under `chess.game` after every move.
- Pieces are the lichess "cburnett" set (GPLv2 or later), embedded as SVG strings in `render.js` at the owner's request. Keep the credit in the How to play screen and README.
- Debug hook `window.__chess`. localStorage keys start with `chess.`.

### Volleyball (volleyball)

- Same classic-script style on the shared core. Build order is `../shared/core.js` → stage → art → figure → people → base → sim → arena → render → ui, and `ui.js` calls `boot()` last. The place is 3D (`shared/stage.js`), people are the shared figures.
- `sim.js` has no DOM: step `1/120` s, `x` along the court with the net at 0, `y` up. The ball has no drag, so `tDown`, `lob` and `drive` are exact. Keep it that way, because the CPU, the auto-jump and the landing ring all rely on it.
- CPU spike speed (`pace` in `LEVELS`) decides whether a person can defend. Rerun the `people` part of `tests/logic.js` after touching levels.
- Debug hook `window.__volley`, storage prefix `volleyball.`. Details are in `handoff.md`.

### The team-game kit (`shared/sport.js`), Ice Hockey (icehockey), American Football (football) and Ultimate Frisbee (frisbee)

- Build order (`shared/sport-build.js`): core → stage → art → figure → people → the game's base → sim → `shared/sport.js` → arena → render → ui, inside `shared/sport.html`. `ui.js` calls `boot({...})` last.
- The kit owns the menus, `playerInput` (`{x, y, a, ap, ar, b, bp, br}`, y down the screen, presses held until a step sees them), the touch stick and buttons, `runMatch`, `scoreboard`, `marker`, `helmet` and `baked`. The game gives `GAME` (base.js), `Fx` (render.js) and `Game` (ui.js). The contract is at the top of `shared/sport.js`.
- Shared browser checks are in `shared/tests/sport.js`. Each game's `tests/flows.js` calls it with its own extra checks.
- Ice Hockey: `sim.js` has no DOM, step `1/120` s, metres, `y` down the screen. A match's rules, CPU and keeper are all in `Match`. A person's team-mates and keeper always play at Medium level. Rerun the `people` part of `tests/logic.js` after touching `LEVELS` or shooting.
- American Football: units are yards. `LEVELS[3]` is the strength of a person's team-mates. A pass is led to where the route will be (`lead`), and the receiver rings use the same function as the CPU passer (`open`).
- Ultimate Frisbee: units are metres. A person's player with the stick at rest is run by the CPU's `brain` (it never dives for them).
- Debug hooks `window.__ice`, `window.__foot`, `window.__fris`, `window.__hoop`, `window.__pool`, `window.__table`, `window.__curl`, `window.__sumo`, `window.__dodge`, `window.__ski`, `window.__track`, `window.__slide`, `window.__carfoot`, `window.__pinball`, `window.__bomb`, `window.__wiki`. Storage prefixes `icehockey.`, `football.`, `frisbee.`, `basketball.`, `pool.`, `tabletennis.`, `curling.`, `sumo.`, `dodgeball.`, `skiing.`, `athletics.`, `waterslides.`, `carfootball.`, `pinball.`, `wordbomb.`, `wikirace.`. Details are in `handoff.md`.

### Bowling (bowling)

- Same classic-script style. Build order is `../shared/core.js` → stage → art → figure → people → base → sim → arena → render → `../shared/net.js` → ui → online, and `online.js` calls `boot()` last. `base.js` builds the game's storage, key map, `Input` and `Sfx` from the shared core.
- `sim.js` holds the lane physics (`Lane`, step `1/240` s, metres with `x` down the lane), `scoreCard`/`frameState`, `isSplit` and the CPU (`cpuPlan` picks a line, `cpuThrow` adds per-level error from `CPU_LEVELS`).
- `Game` in `ui.js` runs the turn phases: `intro`, `pos`, `aim`, `spin`, `power` (the four aiming phases), `roll`, `settle`, `result`, `sweep`, `cpu`, `over`.
- `Input` latches a key tap (`tap`) so a press shorter than one frame still counts.
- Frames run at about 15 per second while nothing moves (`busy()` in `ui.js`), and not at all while the page is hidden. Anything new that animates on screen must make `busy()` true.
- Debug hook `window.__bowl`. localStorage keys start with `starlight.`.

### Tennis and Badminton (courts)

- Classic scripts, build order `../shared/core.js` → stage → art → figure → people → `src/core.js` → sim → `../shared/arena.js` → render → ui, and `ui.js` calls `boot()` last. `render.js` builds one 3D place per page (`buildClub` for tennis with its three floors, `buildHall` for badminton) from the sport in the address, so a page cannot change sport after it loads. `sim.js` has no DOM access, so `tests/headless.js` runs it in Node through `vm`.
- `flight()` is the one integration step (`STEP=1/240`, drag, topspin dip, net, bounce or shuttle landing). The live ball and the CPU's prediction (`findContact`) use it. The shot solver (`solveShot`) uses `simFlight()`, a flat copy with steps three times as long because it runs hundreds of times per shot: change both together. A solved shot lands where it was aimed (within centimetres) before the deliberate scatter is added. Change ball physics only inside `flight()`.
- Humans press Hit or Lob *before* the ball arrives (`P.ready`); the stroke fires when the ball enters reach. Swing assist hits for a human who did not press. The stick at contact aims (left/right, and deep/short relative to the player's end).
- `Match` phases: `intro`, `serve`, `toss`, `rally`, `dead`, `fault`, `over`. Scoring lives in `TennisScore` / `BadScore`.
- Devices are polled once per frame in `Game.update`, then `Match.control()` reads them once per frame; physics runs per step. Debug hook `window.__courts`. localStorage keys start with `rallypoint.`.
- `src/core.js` holds its own input and sounds on top of `shared/core.js`. It does not load `shared/net.js`.
- Levels are Easy, Medium, Hard and Expert (`CPU_LV`, and `sure` per sport). After a fault or a point everybody walks to their marks (`walkIn`), nobody is placed there.

### Shared core (`shared/core.js`)

- A classic script with no dependencies, loaded first. It declares globals, so a game must not redeclare `TAU`, `clamp`, `lerp`, `rnd`, `gauss`, `isTouch`, `store`, `DPR_CAP`, `fitCanvas`, `createInput`, `keyName`, `KEYSET`, `stdKeys`, `createSynth`, `Stepper` or `Loop`.
- `Input.gp` is the gamepad list the last poll read (null with no pad), so a game that reads analog values does not call `navigator.getGamepads()` a second time.
- `KEYSET` and `stdKeys()` are the control standard (`CONTROLS.md`). Every game on the core builds its `KEYS` with `stdKeys()`.
- Games do not load it unless they list it in their build. Soccer has its own `engine.js` and does not use it.
- Games built on it are low power by default (bowling is the first): the backing store is capped at `DPR_CAP` (1.5), frames drop to the idle rate when `busy()` is false, a hidden page runs nothing, and per-frame gradients and `shadowBlur` are replaced by cached sprites. Budgets and the test are in `handoff.md` under "Performance budget".
- Draw the moment between two steps, never whole steps: on a 100 or 144 Hz screen everybody shakes otherwise. Either blend `ox` to `x` with `stepper.alpha`, or name what moves in `GAME.moving` (`Blend` in `shared/core.js` does the rest). `people.js` runs at 100 Hz and reports it as "uneven"
- Copy pictures at their own size on whole pixels, from an opaque canvas when they cover the screen: in games with `shared/sport.js` use `baked(..., true)`, `layer()`, `stamp()` and `cropped()`. A scaled or half-pixel copy costs two to three times as much. Costs and traps: `handoff.md`, "What a full-screen copy costs".

### The light, first-play lessons and medals (`shared/pack.js`)
- Every build.js calls `pack(id, shell, js)`, which adds these to the page. `sevens-rush/build-web.js` uses `pack.parts`
- `post.js`: the old light over 2D canvases. `pack.js` leaves it out of every page that has the stage, so no game carries it now
- Light always has a cause that can be seen in the place, and no two places share one. After a change run `shared/tests/light.js` and look at pictures taken with `?light=on` (the stage's best quality)
- `coach.js` + `lessons.js`: the first-play card (goal, steps, controls, and `Stage.shot`, the last sharp picture of the title) and the controls checklist. A new game needs an entry in `lessons.js` and `looks.js`. `Coach.first` gates the first match, `resort.coach` remembers it
- `pass.js`: medals, `Pass.award(id, 1..4, why)` (4: the diamond, for Expert), stored in `resort.medals`, shown on the hub, in the passport and at the island's doors
- `ui.css`: the look of logos, menus, keycaps and cards. No `filter` or animated gradient on the logo: it cost Basketball's title 50 of its 60 fps without a GPU
- Levels are called Easy, Medium, Hard and Expert in every game
- `looks.js` also has `TONE`, the hue of a game's menus. `pack.js` turns the violet of `ui.css` to it
- A title screen plays a demo for 24 s after the last input (`Loop.attract`), then rests
- Tests seed `resort.coach` as seen (`shared/tests/pw.js`). `FIRST=1` or `chromium.launch({ first: true })` turns that off

### Online play (`shared/net.js`)

- Star topology. The host runs the game, guests send only inputs, and the host sends state on every phase change plus snapshots 30 times a second. Guests draw about 80 ms behind the newest snapshot.
- Joining takes one 6-digit room code. Public WebTorrent trackers (`Net.cfg.trackers`) pass the WebRTC handshake, then the devices talk directly. Each game sets `Net.cfg.app` so codes do not cross games. There is no server of our own and no TURN relay. Details are in `handoff.md`, trade-offs in `notes.md` §2.
- Online tests use the local tracker `shared/tests/tracker.js` and `Net.cfg.ice = []`, so nothing leaves the machine.
- Two channels per link: `r` (reliable) and `u` (unreliable, for snapshots). Send with `Net.send(m, {fast, to})`.
- The host validates every guest message (right player, right phase, clamped values). A guest that drops becomes a CPU player. If the host leaves, guests get a notice.
- Soccer online covers quick match, cup, shoot-out and training, and a guest may join a running match (it takes a CPU player). `UI.sel.online` marks a hosted game and `UI.sel.mode` is the real mode. Add human controllers with `Match.addCtrl`, never by pushing to `ctrls`. See `handoff.md` for the messages and the mid-match join.
- A player belongs to this device when `mine(P)` (bowling) is true. Remote players carry the guest's `rid`.

### The island (world)

- Build order: core, stage, art, figure, people, arena, then map → sim → base → kit → places → fountain → scene → render → ui. `map.js` (data and maths) and `sim.js` (walking, guests, dog, balls) have no DOM.
- Metres, `y` runs south, so the stage's y is minus the island's. `puffs3` turns it round itself.
- `places.js` has a builder for each place, `MAKE[id](k)`, made of the parts in `kit.js` (`Build`). What never moves goes into the kit's lists and is built once, a place at a time as the walker comes near (`Scene.grow`). What is alive there goes into `k.live(...)`.
- `Scene.photo()` takes the map's picture from above. `Stage.peep` opens a hole in whatever hides the walker.
- Rerun `world/tests/logic.js` after moving anything in `map.js`.
- Debug hook `window.__world`. localStorage keys start with `world.`.

### Resort

- Each game is a separate page. The hub links to `<game>/index.html` with no query string. `resort/build.js` adds a line to each page it copies into `site/` that sets `window.RESORT` to the way back: `../world/index.html#ID` when the address ends in `#world=ID` (the player walked in from the island), else `../index.html`. With it set (`FROM_RESORT`) each game shows "← Resort" on its title and "Back to the resort" in its menu and pause menu. Online games leave it out of the pause menu. The standalone builds have no flag and no resort link. Keep `index.html` in these links: `file://` has no folder index. The hub loads no game code, and leaving a game frees all of its memory.
- The hub is one page and photographs that load as they are scrolled to. Nothing animates. Gamepads are polled only while one is connected. What it says about a game (`sub`) must be the same in `world/src/map.js`; `hub.js` checks.
- Add a game: append it to `GAMES` in `resort/src/index.html` (`href` overrides the link, as the Tennis and Badminton cards both open `courts/` with `?sport=`), add its folder to `ONE_FILE` in `resort/build.js`, and extend `resort/tests/hub.js`.
- `sevens-rush/build-web.js` keeps dotfiles in `web/` (`.vercel/` links the Vercel project, `.gitignore`). `resort/build.js` does not copy them into `site/`.

## Build quirks

`build-web.js` uses terser with `quote_style:1`, `ascii_only:false` and `max_line_len:480`. It rewrites `"` to `'` in `index.html` and `style.css` only, **not** in `ui.js`, because terser emits a template literal there as a `"…"` string and a blanket swap breaks it. These settings exist for the chunked Vercel upload described in `handoff.md`. Keep them unless that deploy path changes.

## Deploying

Deploying is manual and outward-facing: republish the claude.ai artifact from `index.html`, and deploy `web/` to the public production domain `sevens-rush.vercel.app`. Follow the step-by-step procedure, including the SHA-1 verification, in `handoff.md` → Deploying. Confirm with the user before deploying.

The whole resort is live at **https://claude-sports-resort.vercel.app** (Vercel project `claude-sports-resort`, `prj_7M7ckst4ILcMXAjM7yIMsvaEUXSf`). Vercel builds it from the GitHub repo with `node resort/build.js --no-games` and serves `site/`, so push the rebuilt game outputs first, then redeploy. The project is not linked to the repo, so a push does not deploy by itself. See `handoff.md` → Deploying.
