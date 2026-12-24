# Audit and renovation plan (December 2026)

The owner's verdict: the resort lacks care and depth. CPU players jitter and miss the point, the pictures are flat, and every game feels like the same page. This is what an audit of all 27 games found, what the bar is now, and where each game stands.

## What was wrong

**The CPU players.** Nothing measured how they move, so nobody noticed. `shared/tests/feel.js` now does (Medium level, before any change):

| Game | Turning back and forth | Sudden kicks | |
|---|---|---|---|
| Air Hockey | 91 a minute | 42% of the time | fails |
| Sumo | 35 a minute | 5.7% | fails |
| American Football | | 2.4% | fails |
| Table Tennis | 25 a minute | | borderline |

The cause in Air Hockey: the CPU chose a new target from exact puck data every step and moved towards it at full speed. It had no eyes, no intention and no hand.

**The pictures.** Every sport was a flat 2D drawing of a 3D thing. The same outlined mannequins, violet vignette, sponsor boards and dark plates were in all of them.
- Titles run off the screen ("American Football", "Ultimate Frisbee" at 1280 × 720).
- Boards and bench figures overlap text. Scoreboards and banners cover the play.
- People are tiny in Soccer, Disc Golf and Ultimate Frisbee, and so are the cars in Racing and Bumper Cars.
- Disc Golf plays on a narrow strip in dark woods. Wiki Race is mostly empty paper.
- Sponsor names still use the old game names.

**The challenge.** Three levels, and a good player beats Hard. After a gold medal there is nothing left to try.

**The best of the old ones:** Pinball, Water Slides, Word Bomb, Volleyball, Chess. Each had one strong idea of its own.

## The bar now

1. **CPU players have eyes, an intention and a body.** They see late, commit to a plan, and move with limited acceleration. `feel.js` must say "feel ok" on every level.
2. **Four levels.** Easy can be won by somebody new. Expert beats a very good player most of the time, but never perfectly. Beating Expert earns a diamond medal.
3. **A real 3D place** on `shared/stage.js`: shadows, reflections, materials, people with volume.
4. **Each game decides how it is shown**: its own camera, place, light, lettering and scoreboard, and where possible the score is part of the place.
5. **Quality gates come first.** Feel, balance, light and flows are measured before and after each change.

## Where each game stands

| Game | Movement | Fourth level | 3D place |
|---|---|---|---|
| Air Hockey | done | done | done |
| Ice Hockey | measured, fine | done | done: a night arena with a crowd, glass and hanging screen |
| Basketball | measured, fine. Expert defenders help each other | done | done: a painted court by the sea at sunset |
| Dodgeball | measured, fine | done | done: a city rooftop at dusk |
| Sumo | rebuilt: plans, footing, blows that take time | done | done: a shrine yard on a festival night |
| American Football | jogs to the mark instead of snapping there; a snap called early is remembered | done | done: a college bowl in autumn, with a view from behind the kicker |
| Ultimate Frisbee | measured, fine | done | done: a lakeside park on a spring morning |
| Volleyball | measured, fine; players now also walk across the court to the ball | done | done: a white beach on a coral lagoon at noon |
| Soccer | measured, fine | done (it had it) | done: an old brick town ground, in sun, under floodlights, in rain and in snow |
| Table Tennis | measured, fine | done | done: a club in a warehouse loft on a Saturday morning, sun through tall windows, members on the benches |
| Pool | measured, fine | done | done: the back room of the resort bar at night, real pockets, a barkeeper, and players who walk round the table to their shot |
| Curling | measured, fine | done | done: a timber hall under the peaks, seen down the sheet from behind the thrower; the first four stones are safe now, so the last stone no longer decides every end; the score banner that never showed is back |
| Pinball | measured, fine | done | done: A flat table with drawn-on shade in a dim arcade like any other. Now a real machine in an all-night diner: steel rails, clear ramps, bumpers that light and slam, a chrome ball, the backglass and an amber dot display for the score, a neon glow of its own per table. Expert house scores that a very good player beats one game in three. |
| Bowling | measured, fine | done | done: A flat neon lane with a bowler who swung an arm on the spot. Now a sunny hall from the late fifties with seven lanes: the bowler walks to the line and slides, the pinsetter lifts, sweeps and sets, neighbours bowl beside you, the camera rides with the ball to the pins. The power bar shows the good part of the swing, a mouse or a finger on the lane aims, and an Expert CPU averages about 220. |
| Chess | measured, fine | done | done: A flat board seen from above and an opponent who was only a name. Now a marble table in a palm house: one of four players sits across from you, thinks with a hand at the chin, reaches out and carries each piece, and reacts to the end. Carved pieces, taken ones stand beside the board, the beaten king falls, a famous game plays behind the title. The flat view from above stays in Settings. Expert thinks nearly four times as long as Hard. |
| Mini Golf | measured, fine | done | done: A flat plan of a course at dusk with a lone ball. Now nine holes stand together in a pastel garden of clipped trees, each with a giant toy beside it (teapot, sandcastle, snail, castle, lighthouse, windmill, blocks, volcano). Golfers stand over the ball, swing as hard as the shot and wait their turn. Slopes really slope, toy trains and turning arms are the obstacles, ducks swim in the pond. One key looks from behind the ball. Expert plays 16 strokes to Hard's 18. |
| Racing | measured, fine | done | done: three real circuits with hills and banking (harbour town, mountain forest, desert at sunset), open racers with drivers, a chase camera with two other views, split screen for two, Expert |
| Car Football | measured, fine | done | done: a container port in the morning, a camera behind the car, CPU cars that work out where the ball will be, Expert |
| Bumper Cars | measured, fine | done | done: a circus big top, a drum that loses its hoops, four drivers, a crowned champion on Expert who plans ahead |
| Skiing | measured, fine | done | done: a real slope above a sea of clouds, camera behind the skier, a screen half each for two, Expert |
| Water Slides | measured, fine | done | done: a real flume down a jungle island, a volcano at dusk and a night city, the camera inside the pipe, split screen, Expert |
| Athletics | measured, fine | done | done: one marble stadium among cypress trees for all four events, a camera that reads the way ahead, follows the javelin and turns to the winner, Expert |
| Disc Golf | measured, fine | done | done: one day in a deep spruce forest, dawn mist to dusk over the nine holes; camera over the shoulder, after the disc and round the basket; hole map, 3D guide, real chain basket; Expert. Every game's menus now have the colour of their own place |
| Word Bomb | measured, fine | done | done: a fireworks workshop at the end of a pier at night: the bomb is thrown along the bench, every word goes up over the bay as a rocket, soot and smoke when it blows; Expert |
| Wiki Race | measured, fine | done | done: a round library tower on a sunny morning: every article lights a glass lantern over the desk, a gold thread leads to the star of the target; the reader reads, turns pages and looks up; Expert, where par is the shortest way |
| The island | people walk, sit and look at you when you come near | done | done: the whole island is real 3D: 27 buildings that each look like the game inside, streets, sea, day, sunset and night, a wardrobe in the live picture |
| The front page | nobody on it | done | done: the island from the air by the time of day, and a photograph of every game as it is played |
| Tennis | carries on with its last move while it reads the shot, runs as hard as the ball asks, walks back to its mark; the shot solver is ten times faster | done | done: the centre court of a garden club in the afternoon, on all three surfaces |
| Badminton | the same | done | done: a market hall on a rainy night |
