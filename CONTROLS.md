# Resort control standard

Every game in the resort uses the same keys and buttons for the same kinds of action, so a player who knows one game can pick up the next without reading its help page. This file is the standard. `KEYSET` and `stdKeys()` in `shared/core.js` implement it, and `node shared/tests/controls.js` checks every game against it.

## Roles

A game gives each of its actions one **role**. The role decides the keys and buttons.

| Role | Meaning | One player (keyboard) | Player 1 of two | Player 2 of two | Gamepad | Touch |
| --- | --- | --- | --- | --- | --- | --- |
| move | move, aim, steer | arrows or W A S D | W A S D | arrows | left stick or D-pad | floating stick or drag on the left half |
| **a** | the main action: hit, pass, throw, roll, boost, confirm | **Space** or **J** (also F, ., Enter) | Space or F | . or Enter (Num 1) | **A** | the big button, bottom right |
| **b** | the second action, or step back in a turn-based game | **K** (also G, /) | G | / (Num 2) | **B** | the smaller button left of it |
| x | an extra action | L (also R, ,) | R | , (Num 3) | X | a third button, only if needed |
| y | an extra action | I (also T, ;) | T | ; (Num 5) | Y | |
| hold | a held modifier: sprint | Shift | left Shift | right Shift (Num 0) | RB (or RT) | hold the main button, or a held button |
| l / r | a left/right pair: switch player, curve | Q / E | Q / E | ' / \ | LB / RB | two small buttons |
| pause | pause, open the menu | Esc or P | Esc or P | Esc or P | Start | pause button, top right |
| back | back in menus | Backspace or Esc | | | B | the menu's own buttons |

The one-player column is the union of all the others, so a person playing alone can use whichever hand position they like: the left hand on W A S D with Space, F and G, the right hand on the arrows with . and /, or W A S D with the J K L I cluster under the right hand, laid out like a gamepad's A B X Y.

Menus everywhere: arrows or W A S D (or the stick) move, Enter, Space or A confirms, Esc, Backspace or B goes back.

## How the games use it

| Game | a | b | x | y | hold | l / r | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The island (`world/`) | go in, talk, pat the dog | hop | the map (or M) | | run | | W A S D or arrows walk. A click or a tap walks to that place. Pushing the touch stick past its ring runs |
| Soccer | pass | shoot | lob | through ball | sprint | switch player (Q or E) | own engine (`sevens-rush/src/engine.js`, `KEYMAPS`), keys can be rebound |
| Tennis and Badminton | hit (smash when high) | lob (drop shot when pulling back) | | | | | own engine (`courts/src/core.js`, `KEYMAPS`) |
| Bowling | set, then hold and let go to bowl | step back | | | | | A mouse moves whatever is being set, its button sets it and swings |
| Mini Golf | putt | back | | | | | ← → aim, ↑ ↓ power |
| Disc Golf | throw | back | | | | curve left / right | |
| Racing | (menus) | (menus) | | reset the car (R is a named extra for player 1) | | | driving: ↑ or W throttle, ↓ or S brake. Gamepad RT or A throttle, LT or B brake |
| Air Hockey | dash | | | | | | each finger drives the mallet of its half |
| Bumper Cars | boost | | | | | | gamepad boost also on RB and RT |
| Volleyball | hit (hold and let go to serve) | jump (block or spike) | | | | | up also jumps |
| Ice Hockey | pass, switch skater without the puck, face-off | hold and let go to shoot, check without the puck | | | | | |
| American Football | choose a play, snap, throw (hold for a lob), burst, switch player, kick | next receiver, sidestep, dive, jump for the ball | | | | | left and right move along the play cards |
| Ultimate Frisbee | throw (hold to float), dive for a catch, switch player | bend a throw, dive | | | | | the stick points at a team-mate while you hold the disc |
| Basketball | hold and let go to shoot, dunk on the run, jump, switch player | pass, steal | | | | | the stick points at the team-mate a pass goes to |
| Pool | hold for power and let go to shoot, put the ball down | spin, call a shot off | | | | | left and right turn the aim, up and down turn it finely. A mouse points and its button shoots |
| Table Tennis | swing, toss and hit the serve | chop (backspin), spin serve | | | | | once a swing is booked the stick aims. Smashes happen by themselves on high balls |
| Curling | hold for weight and let go to throw, hold to sweep, hold to hurry the CPU's stone | flip the curl, call a throw off | | | | | left and right move the broom. A mouse points and its button throws and sweeps |
| Sumo | tap to shove, hold and let go to charge | sidestep, or throw a rival who is close and out of balance | | | | | move, and lean on the rival |
| Dodgeball | with a ball: hold to wind up, let go to throw. Without: catch | dive under a ball, call a throw off | | | | | run. While winding up, point at a rival |
| Skiing | tuck. Right on GO: push off | hard edge: turns more, scrubs speed | | | | | left and right steer, down brakes |
| Athletics | one step on each beat. Right after the gun: start | jump a hurdle, dip at the line. Hold for the angle, let go to jump or throw | | | | | not used |
| Water Slides | boost. Right on GO: a flying start | shove a rival next to you | | | | | not used |
| Car Football | boost while held | jump the way you point | | | | | not used |
| Pinball | the plunger, and both flippers in play | nudge | | | | | not used |
| Word Bomb | types the picked letter on a gamepad | deletes on a gamepad | | | | | X sends the word. On a keyboard the letter keys type, Backspace deletes, Enter sends and only Esc pauses |
| Wiki Race | follow the picked link (left and right pick, up and down scroll) | back to the article before | | | | | not used |
| Chess | pick up, put down | let go of the piece | take back | hint | | | the arrows move a square cursor; one key set for both players |

## Rules for a new game (or a new action)

1. Pick roles before keys. The main thing a player does is **a**; the next is **b**. Use x and y for rarer actions, hold for anything held down to modify movement, and l / r for a left/right pair.
2. Build the key map with `stdKeys()` (games on `shared/core.js`):
   ```js
   // one player: every key of the role works
   const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', back: 'b' });
   // two people on one keyboard: player 2's actions get their own names; menus take both players' keys
   const KEYS = stdKeys({ up: 'up', down: 'down', left: 'left', right: 'right', act: 'a', back: 'b' }, a => a + '2', ['back']);
   ```
   A game with its own engine copies the same keys into its own map, in the same order (the first key is the one hints show).
3. A key never changes meaning between games. Shift is only ever the held modifier; Space and J are always the main action; K is always the second action or back. If a game has no use for a role, its keys do nothing there. They are not reused for something else.
4. A mnemonic extra (R for reset) is allowed only on top of the standard keys, and only on a key whose role the game leaves unused. Pass it as `stdKeys`'s fourth argument, so hints show it first.
5. Gamepad: A main, B second or back, X and Y extras, RB/RT held modifier, LB/RB a left/right pair, Start pause. Driving games may also put throttle on RT and brake on LT.
6. Touch: the main action is the biggest button, at the bottom right under the right thumb; the second action sits to its left. Movement is a floating stick (or a drag) on the left half. Pause is a button in the top right.
7. On-screen hints read the real binding (`Input.label(action)`, `keyFor()`, `keyLab()`), never a hard-coded key name, because some games let keys be rebound.
8. Add the game to `GAMES` in `shared/tests/controls.js` and run it.
