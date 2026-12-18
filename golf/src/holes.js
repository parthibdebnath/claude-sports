// holes.js: the nine holes of Lantern Links. Units are metres, x runs right and y runs DOWN the page (screen style)
// poly     the playable outline. Its edges are walls the ball bounces off
// blocks   solid islands inside the outline (their edges are walls too)
// posts    round bumpers [x, y, radius]
// sand     high friction. water: +1 stroke, the ball goes back to where it was struck from
// slopes   {p: polygon, a: [ax, ay]} constant acceleration in m/s^2 (keep each below 0.85 so a ball can still come to rest on it)
// movers   spin: arms rotating about c, arm length len, thickness th, one turn per `per` seconds (arms 2 = a cross)
//          slide: a block w x h travelling a -> b and back, one round trip per `per` seconds, `ph` shifts the phase (0..1)
// per must be a whole number of 1/240 s ticks (a whole number of seconds is fine): the CPU relies on movers repeating exactly
// bridge   decoration only: planks drawn over the gap between two water pools
// par      the League CPU's average strokes on the hole, rounded up
const HOLES = [
  {
    name: 'Warm-Up Strip', par: 2,
    poly: [[0, 0], [12, 0], [12, 3], [0, 3]], tee: [1.5, 1.5], cup: [10.5, 1.5],
  },
  {
    name: 'Elbow Room', par: 3,
    poly: [[0, 0], [10, 0], [10, 9], [6.5, 9], [6.5, 3], [0, 3]], tee: [1.5, 1.5], cup: [8.25, 7.5],
  },
  {
    name: 'Dune Crossing', par: 3,
    poly: [[0, 0], [16, 0], [16, 5], [0, 5]], tee: [1.5, 2.5], cup: [14.5, 2.5],
    sand: [[[6, 1.2], [7, 0.8], [9, 0.8], [10, 1.2], [10, 3.8], [9, 4.2], [7, 4.2], [6, 3.8]]],
    posts: [[12.2, 1.3, 0.25], [12.2, 3.7, 0.25]],
  },
  {
    name: 'Sidehill Slalom', par: 2,
    poly: [[0, 0], [15, 0], [15, 6.5], [0, 6.5]], tee: [1.5, 3.25], cup: [13.7, 3.25],
    slopes: [
      { p: [[3.5, 0], [8.5, 0], [8.5, 6.5], [3.5, 6.5]], a: [0, 0.75] },
      { p: [[8.5, 0], [13, 0], [13, 6.5], [8.5, 6.5]], a: [0, -0.75] },
    ],
  },
  {
    name: 'Over the Wall', par: 3,
    poly: [[0, 0], [14, 0], [14, 8], [0, 8]], tee: [2, 6], cup: [11.5, 6],
    blocks: [[[6.5, 2.5], [7.3, 2.5], [7.3, 8], [6.5, 8]]],
  },
  {
    name: 'Plank Crossing', par: 2,
    poly: [[0, 0], [16, 0], [16, 6], [0, 6]], tee: [1.5, 3], cup: [14.5, 3],
    water: [[[6, 0], [10, 0], [10, 2.3], [6, 2.3]], [[6, 3.7], [10, 3.7], [10, 6], [6, 6]]],
    bridge: [6, 2.3, 10, 3.7],
  },
  {
    name: 'Windmill Wobble', par: 2,
    poly: [[0, 0], [14, 0], [14, 7], [0, 7]], tee: [1.5, 3.5], cup: [12.5, 3.5],
    movers: [{ k: 'spin', c: [7, 3.5], len: 4.4, th: 0.3, per: 4, arms: 2, a0: 0 }],
  },
  {
    name: 'Slider Gate', par: 3,
    poly: [[0, 0], [18, 0], [18, 7], [0, 7]], tee: [1.5, 3.5], cup: [16, 3.5],
    sand: [[[13.2, 2.3], [14.6, 2.3], [14.6, 4.7], [13.2, 4.7]]],
    posts: [[9, 1.2, 0.25], [9, 5.8, 0.25]],
    movers: [
      { k: 'slide', a: [6, 2], b: [6, 5], w: 0.5, h: 3, per: 4, ph: 0 },
      { k: 'slide', a: [11.5, 2], b: [11.5, 5], w: 0.5, h: 3, per: 4, ph: 0.5 },
    ],
  },
  {
    name: 'Grand Finale', par: 4,
    poly: [[0, 0], [16, 0], [16, 12], [2, 12], [2, 8.5], [12.5, 8.5], [12.5, 4], [0, 4]], tee: [1.5, 2], cup: [3.4, 10.25],
    water: [[[7, 0], [9.6, 0], [9.6, 1.6], [7, 1.6]]],
    sand: [[[4.8, 9.2], [6.1, 9.2], [6.1, 11.3], [4.8, 11.3]]],
    posts: [[14.25, 6.2, 0.25]],
    movers: [{ k: 'spin', c: [9.5, 10.25], len: 2.3, th: 0.25, per: 3, arms: 2, a0: 0.4 }],
  },
];
