# Notes

Answers to the "let me know my options" parts of `prompt.md`, in the order they were asked.

## 4. Tennis and Badminton (courts): what was built, and options

Built: one game, `courts/`, with both racket sports, and a card for each in the resort hub. One player against three CPU levels, two players on one keyboard or two gamepads, or watch two CPUs. Tennis has hard, clay and grass courts, and they play differently: clay bounces higher and slower, grass skids low and fast. Badminton is indoors with a shuttle that slows hard in the air. Real scoring for both (deuce and advantage, tiebreaks, sets; rally scoring to 11 or 21 with a cap). Touch controls on phones. About 90 KB, and the court and stadium are drawn once per resize, so each frame draws only the players, the ball and the scoreboard.

Further options, not built:
- Online play through `shared/net.js` (the host runs the match, the guest sends stick and buttons). This is the natural next step, because both games already use it.
- Doubles, two against two, for four local players.
- Changing ends after odd games (tennis) and at 11 (badminton).
- A line-review replay ("challenge") for close calls.
- Table tennis, squash and pickleball. They can reuse the same flight model, solver and CPU with new court sizes and bounce values.
- A career or tour mode: a ladder of CPU opponents with different styles (serve-and-volley, baseliner).
- Wind for outdoor tennis, as a surface-and-weather option.

## 1. Do the pitch surfaces change the physics?

Yes, rain and snow do. Floodlights (night) are visual only and play exactly like a sunny day. The weather is picked in Settings → Pitch & weather (or at random). Everything lives in the `Match` constructor in `sevens-rush/src/sim.js`.

| | Sunny / Floodlights | Rain | Snow |
|---|---|---|---|
| Ball rolling friction (`fa`, `fb`) | 1× | 0.72× and 0.8×: the ball skids on and passes run further | 1.45× and 1.25×: the ball dies quickly |
| Bounce (`rest`) | 0.52 | 0.44 | 0.34: a dead, low bounce |
| Slide tackle braking | 12 m/s² | 8.5 m/s²: slides go much further | 14 m/s²: short slides |
| Player footing (`grip`, new in this change) | 1× | 0.84× acceleration and turning | 0.72× acceleration and turning |
| Visuals | grass texture, floodlight overlay at night | rain particles, splash on bounces | snow texture, orange ball, snow puffs |

The AI reads the same friction values when it predicts the ball (`predict`, `passSpeed`), so CPU passing adapts to the surface automatically. Before this change players had the same footing on every surface. The new `grip` value makes rain and snow feel slippery without changing top speed, so the game stays arcade-like.

Further options, not built: a muddy or worn goalmouth (higher friction near each goal), a frozen pitch with almost no friction as a novelty mode, artificial turf (faster, higher bounce), and wind on lofted balls.

## 2. Networked multiplayer: device-to-device options

Short answer: it can work without you running a server. The best fit is one player's device acting as the **host** and the others connecting to it peer-to-peer over **WebRTC**. Players join with a room code or by scanning a QR code. It works on the same Wi-Fi and across the internet in most cases.

**Recommended design: host-authoritative state sync**
- The host's browser runs the normal simulation. Each remote player is just another input device, so the game logic does not change.
- About 30 times a second the host sends a snapshot of the ball and players (about 240–480 bytes, roughly 7–15 KB/s per player). Guests draw the snapshots smoothly, about 70–100 ms behind.
- On the same Wi-Fi it feels local. Over the internet a guest's controls lag by roughly 100–180 ms (an estimate). That is acceptable for arcade football but worse than the host gets.
- Lockstep or rollback netcode (what fighting games use) is a poor fit. Soccer calls `Math.random` in about 44 places and relies on trigonometry that is not guaranteed to give identical results in different browsers, so two devices would drift apart. Rollback would also need to re-run 14-player AI many times per frame, which phones cannot afford.
- Turn-based games (chess, cards, golf) are simpler: send each move and have both sides check it.

**How devices find each other (signalling).** WebRTC always needs a short handshake through a third party, even on a LAN. Browsers cannot open raw network sockets or scan the local network. Options that need no server of your own:

| Option | Notes |
|---|---|
| Trystero library (MIT) | Uses free public relays (Nostr, BitTorrent trackers or MQTT) for the handshake only. About 45 KB, loaded only when someone opens online play. Nobody guarantees those relays, which is why it uses several at once. |
| PeerJS free cloud server | Simple, but no stated limits or terms. |
| Manual copy/paste or QR | Needs no third party at all and works offline on a LAN. Clunky, because the handshake goes both ways. |
| Your own Cloudflare Worker (later) | Free tier. About 100 lines. Gives reliable room codes and can issue TURN credentials (below). |

**When a direct connection fails.** Some networks (mobile data with carrier NAT, many office, school, hotel and guest Wi-Fi networks) block direct peer-to-peer links. Those players need a **TURN relay**. The share of connections that need one is uncertain: Trystero's docs say roughly 10–15%, and older industry figures of about 20% are often repeated (not verified). Cloudflare's TURN service currently lists the first 1,000 GB per month as free, then $0.05/GB. Metered's Open Relay lists 20 GB per month free. Check both before relying on them, because free tiers change.

**Services checked and their free tiers (check again before building):**
- Cloudflare Workers + Durable Objects: free tier, the best choice for your own room-code and signalling service.
- PartyKit (hosted): its docs say the hosted platform shuts down on 23 Oct 2026. Do not use.
- Firebase Realtime Database (Spark plan): 100 simultaneous connections. Fine for signalling or turn-based games.
- Supabase Realtime (free): 200 connections but 100 messages per second per project, too low to relay live games. Signalling only.
- Ably (free, 500 monthly users) and Metered Realtime (100 connections): possible, but each adds a vendor SDK.

**Known limits**
- Online play will almost certainly not work inside the claude.ai artifact, because its sandbox blocks most network access. Plan for online play only on the Vercel build, with the artifact linking to it.
- Phones and tablets pause background tabs. The host must keep the game on screen, or everyone stalls.
- Players see each other's IP addresses. That is inherent to peer-to-peer.

**Suggested plan**
1. Build a small shared `net.js` used by every game: `Net.host()` / `Net.join(code)`, `send`, `on`, ping and close, with pluggable signalling (Trystero first, manual copy/paste as an offline fallback).
2. Add a `net` input device type, so remote players fit the existing "poll each device once per step" rule.
3. Each game adds `snapshot()` and `applySnapshot()` plus a hook for sounds and effects.
4. If a player drops, the CPU takes over their slot. Show a "keep this screen on" warning to the host.
5. Test on: same Wi-Fi, phone on 4G to home desktop, guest Wi-Fi, Safari on iPhone, Chrome on Android.
6. Only if friends report failures: add the Cloudflare Worker for room codes and TURN credentials. Nothing needs paying for until usage passes the free tiers.

**What was built, and what is left for later**
- Built: `shared/net.js` with a 6-digit room code. The host's screen shows the code, and each friend types it in. Three public WebTorrent trackers pass the handshake, the same way Trystero does, but written into `net.js` without the library. A public STUN server (Google's) tells each device its public address.
- The manual copy/paste swap was removed. If all three trackers are down, nobody can join until they return or the list in `Net.cfg.trackers` is changed.
- Both games use it: one device hosts and runs the game, up to three friends join from their own devices.
- Decision: no Cloudflare Worker. The trackers see IP addresses and room hashes, and nobody guarantees they stay up.
- Still not done: a TURN relay, so some strict networks (some mobile carriers, offices) will fail to connect. Same Wi-Fi almost always works.
- Not planned: a full mesh where every device links to every other one, torrent-swarm style. Game state is only a few kilobytes a second, so a mesh adds links that must agree with each other and gains nothing over one host.

Sources the research used: Cloudflare Realtime TURN and pricing docs, Cloudflare Durable Objects pricing, PartyKit docs, Metered Open Relay docs, PeerJS docs, the Trystero README and docs, Firebase pricing, Supabase Realtime limits, Ably pricing, the IETF draft on mDNS ICE candidates.

## 3. More games and activities for the resort

You listed: bowling, tennis, badminton, volleyball, golf, American football, frisbee and ultimate frisbee, hockey, track racing, and chess. Below are further ideas. Effort is a rough guess for a canvas game built the way Soccer is (S small, M medium, L large). "Shares" names existing code a game could reuse.

**Ball and court sports**
- Basketball, 3-on-3 half court (M). Shares team AI ideas with football.
- Table tennis (S). Fast, one screen, great with two players on one keyboard.
- Squash (S). One court, wall physics.
- Beach volleyball 2-on-2 (S–M). Could be a mode of volleyball.
- Handball (M). Close to football: shares pitch, AI, keeper and set pieces.
- Futsal or five-a-side (S). A mode of Soccer with walls or a smaller pitch.
- Rugby sevens (L). Shares the football engine. Tackles, rucks and lineouts make it big.
- Dodgeball (S–M). Chaotic party game, ideal for four local players.
- Netball (M).
- Water polo (M). Swimming movement, short-range passing.
- Sepak takraw / foot volley (S). Volleyball with kicks, can share volleyball physics.
- Padel or pickleball (S). Can be modes of tennis.
- Cricket, quick six-ball "super over" (M). Batting timing and bowling line and length.
- Baseball home-run derby (S). Timing game. A full game would be L.
- Lacrosse (M).
- Field hockey (M). Shares the football engine more than ice hockey does.

**Precision and target games**
- Mini golf (S–M). Very popular, simple controls, procedurally drawn holes. Could share the golf ball physics.
- Darts (S).
- Archery (S). Wind and distance.
- Pool / snooker / billiards (M). Satisfying physics, turn-based, hot-seat or online.
- Curling (S–M). Sliding stones and sweeping, and it shares physics ideas with bowling.
- Shuffleboard / table shuffleboard (S).
- Skee-ball and arcade basketball shoot (S). Fit the "resort arcade" theme.
- Horseshoes, cornhole, bocce / pétanque (S each). Lawn games fit a resort well.
- Skeet / clay shooting (S).
- Penalty shoot-out challenge (S). Already exists inside Soccer and could be its own attraction.

**Racing and movement**
- Track athletics: 100 m sprint button-mash, hurdles, relay (S each).
- Field athletics: long jump, javelin, shot put, high jump (S each). Could be grouped as a decathlon.
- Swimming (S). Rhythm-timed strokes.
- Rowing or canoe sprint (S). Rhythm game.
- Cycling, a velodrome or downhill (M).
- Kart racing, top-down (M). You listed track racing, this is one take on it.
- Skiing slalom or downhill (S–M).
- Snowboard or skateboard tricks (M).
- Sledding / bobsleigh (S).
- Speed skating (S).
- Horse racing / show jumping (M).
- Surfing (M). Fits a resort theme very well.
- Sailing regatta (M). Wind physics.
- Triathlon (combines other events).

**Combat and contact (cartoon style)**
- Boxing (M). Timing and stamina.
- Sumo (S). Push-out physics, very good as a party game.
- Fencing (S–M).
- Arm wrestling (S). Button-mash or rhythm.
- Tug of war (S). Four-player party game.

**Board, card and quiet activities**
- Chess (M). Needs a decent AI. A small alpha-beta search is enough for casual play.
- Checkers / draughts (S).
- Connect four, reversi / Othello, Go on a 9×9 board (S each).
- Backgammon (M).
- Mahjong solitaire, dominoes (S–M).
- Card games: solitaire, hearts, crazy eights, poker with play chips (S–M each).
- Sudoku, crosswords, word games (S–M).
- Fishing (S). A calm resort activity with timing.
- Sports trivia quiz (S).
- Wikipedia race (M). **Built (December 2026) as Wiki Race, in `wikirace/`, without online play.** Start at one article and reach a target article by clicking only the links on the page, fewest clicks or fastest time wins. 1–4 hot-seat, or online with one host picking the pair (turn-based, so lag matters little). Article text and links come from Wikipedia's free public API, which browsers can call directly. Wikipedia text is CC BY-SA, so credit it on the results screen. "Wikipedia" is Wikimedia's trademark, so the game needs its own original name and look.
- Word bomb (S). **Built (December 2026), in `wordbomb/`, without online play.** A letter pair such as "ING" or "QU" is shown with a fuse. Each player must type a real word that contains it before the fuse burns out, and then the next player gets a new pair. The fuse gets shorter as the game goes on. Last player still in wins. 1–4 hot-seat, or online with turns passed by the host. The word list is the main cost: a compact list of common words, bundled in the file, with no runtime dependencies (S–M).

**Resort gimmicks and meta-features**
- A walkable resort map: a small top-down plaza where each building is a game, as an alternative to a plain menu.
- Resort passport or stamp card: stamps for trying each game, medals for milestones.
- Daily challenge: one seeded challenge per day per game (for example "score from a corner", "a bowling spare").
- Trophy cabinet: all medals and cups in one room.
- A shared player profile: name, avatar and kit colours used in every game.
- Tournament night: a multi-sport decathlon across several games for up to four local players, with a medal table.
- Leaderboards: local best scores first. Online boards would need the same server pieces as online play.
- Weather and time of day shared across the resort (rain at the resort means rain in every outdoor game).
- Photo mode and replay sharing as GIFs.
- Spectator or "TV" mode: CPU-versus-CPU matches running on the resort screens, like the Soccer demo match behind its menus.
- Unlockables: kits, balls, courts and celebration dances, earned by playing.
- Accessibility options shared across games: one-button modes, colour-blind palettes, larger text, slower speeds.

**Suggested order after the hub** (fun, effort and code reuse): bowling, mini golf, tennis (with table tennis and badminton as variants of the same engine), volleyball, darts, then chess. Ice hockey, basketball and American football are larger but can reuse ideas from Soccer.

## 5. More exciting games, all free to build and run

The request: games for web and phones that differ from each other more than tennis and badminton do, at no cost.

**What "fully free" means for these games**
- Art is drawn in code and sound is synthesised, as in the four built games. No paid assets, libraries or services.
- Online play uses `shared/net.js` over the free public trackers. There is no TURN relay, so some strict networks (some mobile carriers, offices) cannot connect. Turn-based games cope best, because lag of a few hundred milliseconds does not matter to them.
- Hosting `site/` needs only a free static host, for example GitHub Pages, Cloudflare Pages or Vercel's Hobby plan. Vercel's Hobby plan is limited to non-commercial use. Check each host's current terms before choosing.

**Racket sports count as one game.** Tennis, badminton, table tennis, squash, padel and pickleball all use one mechanic: move, time the swing, aim with the stick. Build one racket engine with court presets (court size, net height, ball or shuttle drag, walls) and list it on the hub as one attraction. Table tennis is the best first preset: one screen, the fastest rallies and the simplest camera.

**Top picks.** Effort is a rough guess (S small, M medium, L large). "New" marks ideas not in §3.

| Game | What makes it exciting | Phone controls | Players | Reuses | Effort |
|---|---|---|---|---|---|
| Air hockey (new) | Fast puck and wall bounces. Two players share one phone, one at each end. | Drag the mallet with a finger | 1–2 local, online | Golf's ball-and-wall collision | S |
| Bumper car arena (new) | Last car standing, shrinking arena, pickups. Short rounds. | Stick, one button | 1–4 local, online | Racing's `Car` physics | S |
| Sumo push-out | Four-player chaos, 30-second rounds, ring shrinks. | Stick, one button | 1–4 local, online | None | S |
| Downhill ski or snowboard | Endless course generated from a seed, gates, jumps, a daily seed for a shared challenge. | One thumb steers | 1 | Racing's seeded `rng` | S |
| Athletics party pack | Sprint, hurdles, long jump and javelin as one attraction with a medal table. | Tap rhythm and timing | 1–4 local | None | S per event |
| Arcade ice hockey 3v3 | Boards, body checks, slapshots, a goalie. You listed hockey. | Stick, two buttons | 1–4 local, online | Soccer team AI and keeper ideas | M |
| Basketball 2v2 or 3v3 | Dunks, blocks, shot timing. | Stick, two buttons | 1–4 local, online | Soccer team AI ideas | M |
| Dodgeball | Catch to knock a thrower out, team elimination. | Stick, two buttons | 1–4 local, online | None | S–M |
| Car football (new) | Cars push a large ball into goals, boost pads. Needs its own name and look. | Stick, boost button | 1–4 local, online | Racing's `Car`, Soccer goal rules | M |
| Pinball (new) | Fits the resort arcade theme. Tables drawn in code. | Tap left and right halves for the flippers | 1, hot-seat | Golf's collision, plus gravity and flippers | S–M |
| Pool or billiards | Satisfying physics, turn-based, the most reliable online game without TURN. | Drag to aim and set power | 1–2 hot-seat, online | Golf's ball physics and CPU planner idea | M |
| Disc golf (new) | Frisbee as a course game: curve the disc around trees, wind. | Drag to aim, swipe for curve | 1–4 hot-seat | Golf's holes, scoring and CPU planner | S–M |
| Curling | Slide stones and sweep. Turn-based. | Drag to throw, tap fast to sweep | 1–2 local, online | Bowling's sliding physics | S–M |
| Water slide race (new) | Resort theme. Lean through tubes and drops in a pseudo-3D view. | Tilt or stick | 1–4 local | Soccer perspective camera idea | M |

- **Basketball** from this table is built (December 2026), in `basketball/`.

- **Pool** from this table is built (December 2026), in `pool/`.

- **Table Tennis** from this table is built (December 2026), in `tabletennis/`.

- **Curling** from this table is built (December 2026), in `curling/`.

- **Sumo** from this table is built (December 2026), in `sumo/`.

- **Dodgeball** from this table is built (December 2026), in `dodgeball/`.

- **Skiing** from this table is built (December 2026), in `skiing/`.

- **Athletics** from this table is built (December 2026), in `athletics/`.

- **Water Slides** from this table is built (December 2026), in `waterslides/`.

- **Car Football** from this table is built (December 2026), in `carfootball/`.

- **Pinball** from this table is built (December 2026), in `pinball/`.

- **Word Bomb** from §3 is built (December 2026), in `wordbomb/`.

- **Wiki Race** from §3 is built (December 2026), in `wikirace/`.

**Games from your list that are weaker fits**
- American football: many players, set plays and many rules. Plays are hard to call with touch controls. Effort L.
- Ultimate frisbee: plays much like Soccer without dribbling. Disc golf gives frisbee a more distinct game for less work.
- Volleyball: a good fit, but it can share the racket engine's net and timing code, so build it after that engine.

**Suggested order** (most fun per unit of effort, and code reuse): air hockey, bumper car arena, the racket engine with table tennis first, arcade ice hockey, pool, disc golf, then chess.

## 6. Game names (December 2026)

The owner asked for each game to carry its literal name. Decisions made:

- Sevens Rush → **Soccer** (the American word, so it can sit next to a future **American Football** without confusion).
- Starlight Lanes → **Bowling**, Lantern Links → **Mini Golf**, Apex Circuit → **Racing**, Glow Puck → **Air Hockey**, Pinewind → **Disc Golf**, Bumper Bash → **Bumper Cars**, Velvet Gambit → **Chess**.
- Rally Point → no name of its own: its title screen, tab title and hub card show the sport being played, **Tennis** or **Badminton**.
- Coming soon (Volleyball, Ice Hockey, American Football and Ultimate Frisbee have opened since, so nothing is left on the coming-soon list): **Volleyball**, **American Football** (was Gridiron), **Ultimate Frisbee** (was Ultimate), **Ice Hockey** (was Hockey, renamed so it does not clash with Air Hockey).
- Folder names, storage keys and online room ids keep the old names, so nobody's saved settings, scores or games are lost. In-world signs that showed old names now say BOWLING or CLAUDE SPORTS.
- If you would prefer "Football" for soccer (the British word), it is a one-line change in `sevens-rush/src/ui.js`, `shell.html` and the hub card.

## 7. Art quality: why the games look cheap, and how to fix it (December 2026)

The owner said the art in every game looks vibecoded and lacks depth and personality. Side-by-side frames of every game are in `design/art-direction/all_games_before.png`, and the first game redone (Volleyball) is in `design/art-direction/volleyball_before_after.png`.

### What makes it read as cheap

1. **No light.** Every shape is one flat fill. Nothing has a lit side and a shadow side, there is no single sun direction, and objects have no contact shadows, so balls and people float.
2. **No material.** Grass, lanes, felt and sand are plain colour, sometimes with random dots or stripes. Real surfaces show detail at two or three scales (blotches, grain, wear).
3. **Stick-figure people.** Tennis, badminton and volleyball players are lines with a circle head: no silhouette, no proportions, no clothes, no faces. This is the strongest tell.
4. **Empty stages.** Mini golf floats in a void, air hockey is a line drawing, and bumper cars is a ring on black. Nothing sits in front of or behind the play area, nothing is hazed by distance, and there is no place.
5. **No shared art direction.** Each game picked its own neon palette and reused the same generic rounded HUD boxes, so nothing looks authored.
6. **Little juice.** Contacts don't squash, flash or shake, and people don't react to winning or losing a point.

### The art direction (applies to every game)

- **One light.** A warm key light from the upper right. Shadows are hue-shifted towards violet, not grey. Highlights are warm. Every object casts a soft contact shadow away from the light.
- **Outlines.** Characters and play pieces get a warm near-black outline (`#2b1a1f`). Scenery does not, which separates actors from the stage.
- **Texture at two scales on every surface.** Value-noise blotches plus fine grain, and wear where play happens (raked sand, scuffed lanes, mowing stripes, chalk dust). It is baked into the cached layer, so it costs nothing per frame.
- **Depth in layers.** Sky, then far land in haze, then the venue and crowd, then the play area, then dark foreground framing (fronds, rails, a camera boom). Use a three-quarter camera wherever the game allows it.
- **People with personality.** Proportioned figures with jointed, posed limbs, clothes, hair styles, faces or sunglasses, names and numbers. Poses ease between states, and players celebrate or slump after a point.
- **Juice.** Impact rings, trails on hard hits, sand or dust puffs, a short camera shake on big moments, and banners with weight (drop shadow, tilt, overshoot).
- **A broadcast HUD kit.** One scoreboard style across the resort: dark plates, team colour chips, a lit score block, small caps for secondary text.
- **Budget.** Unchanged. Everything still is baked once per screen size, so a frame copies one layer and draws only what moves. The Volleyball pilot draws in about 0.2 ms a frame.

### Ways to get there

| | What | Quality ceiling | Cost | Fits the rules? |
| --- | --- | --- | --- | --- |
| A | Better procedural art in code: the direction above, baked layers, a shared toolkit (`shared/art.js`: noise, shading, outlines, figure rig, HUD kit) | Good: stylised, cohesive, "indie release" | A pass per game | Yes |
| B | Hand-authored vector art embedded as SVG strings (like the chess pieces), drawn by an illustrator or by Claude, rasterised once at load | High: illustrated, a real style | Design time, a few KB per asset | Yes (no files; the chess precedent) |
| C | Real 3D with WebGL (lit low-poly meshes) for the perspective sports: bowling, tennis, soccer, racing | Highest for those sports | Large; more battery and download size | Bends the low-power and size rules |
| D | Painted or generated bitmap art | High, but uneven between games | Asset files, size, licensing | Breaks "no image files" |

**Recommendation:** A everywhere, with B for the hero pieces A can't reach (characters' faces, the hub card art, logos). Keep C in reserve for bowling and tennis if A and B are not enough after a pass.

**What was decided in the end (December 2026).** A was done and was not enough: the owner found the result careless and flat. C was then built for every game and the island: our own small WebGL2 stage (`shared/stage.js`), with five quality steps that a slow device goes down by itself. The size and power rules in `CLAUDE.md` were changed to fit it. D is used in one place only: the hub shows photographs of our own games, taken by a script in the repo (`resort/photos.js`), because a real picture tells more than a drawing of a game that no longer looks like the drawing. The games still have no image files. The audit is in `AUDIT.md`.

### Rollout order (most visible gain first)

**Status, December 2026: done for every game and the hub.** The owner approved the pilot's look for all of them. The shared kit is `shared/art.js` and `shared/figure.js`. The list below is the original plan.

1. **Volleyball.** Done as the pilot: a three-quarter court, lit and outlined players with poses and personality, layered beach, crowd, framing fronds, impact effects and the broadcast scoreboard.
2. **Tennis and Badminton.** Replace the stick players with the volleyball figure rig. Add a crowd with depth, court texture and wear, and a lit venue.
3. **Soccer.** Players get the rig at small scale. Add pitch mowing and wear, stadium layers and floodlight shading.
4. **Mini Golf.** Give the void a setting (a lantern-lit garden at dusk), with lit felt, bevelled wooden borders and real contact shadows.
5. **Bowling.** Lane oil sheen and wood grain, lit pins with shading, the alley behind with haze.
6. **Air Hockey, Bumper Cars, Racing, Disc Golf.** Venues and materials (the arcade around the table, the fairground around the arena, trackside scenery), lit pieces and shadows.
7. **Chess.** Already uses the lichess pieces. Add the lounge around the board, lit wood and a soft board shadow.
8. **The hub.** Card art redrawn in the same direction, so the front door matches.

Each game keeps its tests. Every pass gets before and after screenshots, and the perf test re-run against its budget.

## 8. The live resort: a walkable island (December 2026)

The owner asked for a resort you can walk around, with a building or area for each game, on top of the plain list of cards. This is what was scoped.

**In scope (built)**

- **The site page** opens with one large "Enter the resort" panel. The game cards stay below it, so scrolling down and picking a game still works.
- **The island** (`world/`, its own page like a game): 27 places to play in eight districts round a central plaza, plus the Grand Hotel. Buildings for indoor games, open pitches, courts and tracks for outdoor ones, each with small signs of life.
- **Walking**: W A S D or arrows, a gamepad, a touch stick, or click or tap where to go. Shift runs, K hops.
- **In and out**: walk to a door, press Space, play. "Back to the resort" in a game's title, menu and pause menu puts you back at that door. Games opened from the cards go back to the cards.
- **Finding things**: a mini-map, a full map (M) with fast travel to any door and "Surprise me".
- **Reasons to wander**: a passport with a stamp for each game, twelve lost balls to find, hats to unlock, balls to kick, a goal to score in, guests to talk to, a dog, gulls, the sea to paddle in, and day, sunset or night from the device's clock.
- **Fast on a phone**: the ground is painted in tiles just ahead of the walker and buildings are painted once; the frame only copies pictures.

**Left out, as options for later**

| Option | What it adds | Cost |
| --- | --- | --- |
| Friends in the resort | See each other walk about and enter games together, over `shared/net.js` | M–L: presence messages, and online play exists in three games only |
| Results in the world | Trophies from each game's saved records in the hotel lobby | S–M: every game stores results in its own way |
| Things to ride | Golf carts, a boat round the island | M |
| Interiors | A room to walk through before each game | L: 27 rooms, and a longer way to the game |
| Weather and seasons | Rain, a snowy winter resort | S–M |

## 9. The better resort: light, lessons, medals (December 2026)

**Since then:** the light described here (`shared/post.js`, a filter over 2D pictures) was replaced by the light of the 3D stage and removed. Lessons and medals stayed, with a fourth medal, the diamond, for Expert.

What was chosen: one layer shared by every game, so all 27 gain at once, instead of repainting a few. It has the light (`shared/post.js`), first-play lessons, medals, living title screens, one look for menus, plain level names and detailed crowds.

Options left out, best value first:

1. **Career or season.** A cup across several sports with one table. The medal record is a start.
2. **A daily challenge.** The same seed for everyone on a day, one try. Needs no server unless scores are compared.
3. **Repaint Soccer.** Its players and pitch are the plainest art left: small figures from high up. A lower camera would help most, and changes how it plays.
4. **Closer shots for big moments.** Goals and match points seen from near by, as Soccer's replays already do.
5. **Smaller pages.** The shared layer adds about 45 KB a game. Minifying it would save roughly half. It is left readable now.
