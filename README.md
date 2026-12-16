# claude-sports

A sports resort of small browser games. Each game is plain JavaScript on a canvas, with no images, no audio files and no runtime dependencies.

- **[Sevens Rush](sevens-rush/)**: seven-a-side arcade football with local and online multiplayer. Play: https://sevens-rush.vercel.app
- **[Starlight Lanes](bowling/)**: ten-pin bowling for 1 to 4 players, with CPU bowlers and online play. Open `bowling/index.html`.
- **[The resort hub](resort/)**: the menu that links the games. `node resort/build.js` assembles everything into `site/`, and `node shared/tests/serve.js site` serves it locally.

Online play is device to device (WebRTC). One player hosts and friends join by swapping a code each way.

See [handoff.md](handoff.md) for the full state of the codebase and how to build, test and deploy. [notes.md](notes.md) answers the open design questions.
