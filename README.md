# claude-sports

A sports resort of small browser games. Each game is plain JavaScript on a canvas, with no image files, no audio files and no runtime dependencies.

- **[Soccer](sevens-rush/)**: seven-a-side arcade football with local and online multiplayer. Play: https://sevens-rush.vercel.app
- **[Bowling](bowling/)**: ten-pin bowling for 1 to 4 players, with CPU bowlers and online play. Open `bowling/index.html`.
- **[Tennis and Badminton](courts/)**: one game, two racket sports, against the CPU or a friend.
- **[Mini Golf](golf/)**, **[Racing](racing/)**, **[Air Hockey](airhockey/)**, **[Disc Golf](discgolf/)**, **[Bumper Cars](bumper/)**, **[Chess](chess/)**, **[Volleyball](volleyball/)**, **[Ice Hockey](icehockey/)**, **[American Football](football/)**, **[Ultimate Frisbee](frisbee/)**, **[Basketball](basketball/)**, **[Pool](pool/)**, **[Table Tennis](tabletennis/)**, **[Curling](curling/)**, **[Sumo](sumo/)**, **[Dodgeball](dodgeball/)**, **[Skiing](skiing/)**, **[Athletics](athletics/)**, **[Water Slides](waterslides/)**, **[Car Football](carfootball/)**, **[Pinball](pinball/)**, **[Word Bomb](wordbomb/)** and **[Wiki Race](wikirace/)**: each one file, `<folder>/index.html`.
- **[The resort hub](resort/)**: the menu that links the games. `node resort/build.js` assembles everything into `site/`, and `node shared/tests/serve.js site` serves it locally.

Online play is device to device (WebRTC). One player hosts and friends join by swapping a code each way.

See [handoff.md](handoff.md) for the full state of the codebase and how to build, test and deploy. [notes.md](notes.md) answers the open design questions.

## Credits

The chess pieces are the lichess default set, "cburnett", by Colin M.L. Burnett, licensed GPLv2 or later (as listed in lichess's COPYING.md). They are embedded in `chess/src/render.js`. Everything else is drawn in code.
