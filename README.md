# claude-sports

A sports resort of small browser games. Each game is a place of its own in 3D, in plain JavaScript on our own small WebGL2 stage, with no image files, no audio files and no runtime dependencies.

- **[The island](world/)**: the resort itself, a place to walk around. Every game has a building or a pitch. Walk to a door and press Space to play, and leave the game to step back out of the same door. Open `site/index.html` after a build, or `world/index.html` for the island alone.
- **[Soccer](sevens-rush/)**: seven-a-side arcade football with local and online multiplayer. Play: https://sevens-rush.vercel.app
- **[Bowling](bowling/)**: ten-pin bowling for 1 to 4 players, with CPU bowlers and online play. Open `bowling/index.html`.
- **[Tennis and Badminton](courts/)**: two racket sports, each on its own court, against the CPU or a friend.
- **[Mini Golf](golf/)**, **[Racing](racing/)**, **[Air Hockey](airhockey/)**, **[Disc Golf](discgolf/)**, **[Bumper Cars](bumper/)**, **[Chess](chess/)**, **[Volleyball](volleyball/)**, **[Ice Hockey](icehockey/)**, **[American Football](football/)**, **[Ultimate Frisbee](frisbee/)**, **[Basketball](basketball/)**, **[Pool](pool/)**, **[Table Tennis](tabletennis/)**, **[Curling](curling/)**, **[Sumo](sumo/)**, **[Dodgeball](dodgeball/)**, **[Skiing](skiing/)**, **[Athletics](athletics/)**, **[Water Slides](waterslides/)**, **[Car Football](carfootball/)**, **[Pinball](pinball/)**, **[Word Bomb](wordbomb/)** and **[Wiki Race](wikirace/)**: each one file, `<folder>/index.html`.
- **[The resort hub](resort/)**: the front page: the way onto the island on top, and a card for each game below. `node resort/build.js` assembles everything into `site/`, and `node shared/tests/serve.js site` serves it locally.

Online play is device to device (WebRTC). One player hosts and friends join by swapping a code each way.

See [handoff.md](handoff.md) for the full state of the codebase and how to build, test and deploy. [notes.md](notes.md) answers the open design questions.

## Credits

The chess pieces are the lichess default set, "cburnett", by Colin M.L. Burnett, licensed GPLv2 or later (as listed in lichess's COPYING.md). They are embedded in `chess/src/render.js`. Everything else is drawn in code.
