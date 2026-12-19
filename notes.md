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
- Coming soon: **Volleyball**, **American Football** (was Gridiron), **Ultimate Frisbee** (was Ultimate), **Ice Hockey** (was Hockey, renamed so it does not clash with Air Hockey).
- Folder names, storage keys and online room ids keep the old names, so nobody's saved settings, scores or games are lost. In-world signs that showed old names now say BOWLING or CLAUDE SPORTS.
- If you would prefer "Football" for soccer (the British word), it is a one-line change in `sevens-rush/src/ui.js`, `shell.html` and the hub card.
