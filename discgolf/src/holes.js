// holes.js: the nine holes of Disc Golf. Units are metres, x runs right and y runs DOWN the page (screen style)
// size     [w, h] the playable map. Beyond its edge is out of bounds (the white stakes)
// tee      [x, y] the tee pad. aim [x, y] (optional) is where the pad points when that is not the basket, on doglegs
// basket   [x, y]
// fair     polygons of fairway. A disc skids further on it than in the rough
// trees    [x, y, r, height] canopy circles. height defaults to 12 m (a tall pine). Under 6 m is a young tree a high throw can clear
// forest   [{p: polygon, n: count, r: [min, max]}] pines scattered from the hole's seed, kept clear of the tee, basket, water and trees
// bush     [x, y, r] low shrubs 1.3 m high. They stop a low disc dead
// water    polygons. A disc that lands or slides into water costs a throw and goes back to its last lie. land: dry islands inside water
// ob       polygons out of bounds (a road). A disc that comes to rest there costs a throw, as beyond the map edge
// wind     [wx, wy] in m/s, steady for the hole
// par      a first guess from the hole's length, not yet checked against CPU rounds
const HOLES = [
  {
    name: 'First Light', par: 3, size: [82, 36], tee: [8, 18], basket: [68, 18], wind: [1.2, 0],
    fair: [[[4, 12], [74, 11], [76, 25], [4, 24]]],
    forest: [{ p: [[0, 0], [82, 0], [82, 7], [0, 8]], n: 24, r: [1.6, 2.6] }, { p: [[0, 29], [82, 28], [82, 36], [0, 36]], n: 24, r: [1.6, 2.6] }],
    trees: [[36, 13, 1.8], [50, 23, 2.0, 5], [60, 14, 1.6, 4.5]],
  },
  {
    name: 'Needle Gap', par: 3, size: [92, 42], tee: [8, 21], basket: [82, 23], wind: [0, 1.6],
    fair: [[[4, 15], [88, 16], [88, 30], [4, 27]]],
    forest: [{ p: [[0, 0], [92, 0], [92, 6], [0, 6]], n: 22, r: [1.6, 2.6] }, { p: [[0, 37], [92, 36], [92, 42], [0, 42]], n: 22, r: [1.6, 2.6] }],
    trees: [[42, 4, 2.2], [43, 9.5, 2.4], [41, 15.5, 2.2], [42, 27.5, 2.2], [43, 33, 2.4], [41, 38.5, 2.2], [70, 18, 1.6, 4.5]],
  },
  {
    name: 'Lakeside Bend', par: 3, size: [86, 52], tee: [8, 40], basket: [74, 14], wind: [-0.8, 1.2],
    fair: [[[4, 34], [30, 30], [60, 18], [80, 8], [84, 20], [62, 26], [34, 40], [4, 46]]],
    water: [[[30, 52], [86, 52], [86, 30], [66, 28], [50, 34], [36, 42]]],
    forest: [{ p: [[0, 0], [56, 0], [40, 14], [0, 26]], n: 30, r: [1.6, 2.8] }, { p: [[80, 0], [86, 0], [86, 26], [82, 26]], n: 4, r: [1.4, 2] }],
    trees: [[52, 10, 2.2], [60, 26.5, 1.8, 5]],
  },
  {
    name: 'Long Pine', par: 4, size: [124, 44], tee: [8, 22], basket: [114, 22], wind: [-1.8, 0.4],
    fair: [[[4, 16], [120, 15], [120, 29], [4, 28]]],
    forest: [{ p: [[0, 0], [124, 0], [124, 8], [0, 9]], n: 32, r: [1.6, 2.6] }, { p: [[0, 35], [124, 35], [124, 44], [0, 44]], n: 32, r: [1.6, 2.6] }],
    trees: [[40, 18, 2.0], [62, 27, 2.2], [78, 17, 2.4], [96, 25, 2.0, 5], [108, 15, 1.8], [110, 29, 1.8]],
    bush: [[30, 26, 1.2], [86, 30, 1.3], [100, 14, 1.2]],
  },
  {
    name: 'Ravine Hop', par: 3, size: [64, 38], tee: [6, 19], basket: [54, 19], wind: [0, -2],
    fair: [[[3, 13], [22, 14], [22, 24], [3, 25]], [[40, 13], [61, 12], [61, 26], [40, 25]]],
    water: [[[24, 0], [37, 0], [38, 38], [23, 38]]],
    forest: [
      { p: [[0, 0], [22, 0], [22, 7], [0, 8]], n: 9, r: [1.5, 2.4] }, { p: [[39, 0], [64, 0], [64, 7], [39, 7]], n: 9, r: [1.5, 2.4] },
      { p: [[0, 31], [22, 31], [22, 38], [0, 38]], n: 9, r: [1.5, 2.4] }, { p: [[39, 31], [64, 30], [64, 38], [39, 38]], n: 9, r: [1.5, 2.4] },
    ],
    trees: [[49, 14, 1.6, 4.5], [50, 24.5, 1.8]],
    bush: [[45, 21.5, 1.0]],
  },
  {
    name: 'Dogleg Left', par: 4, size: [84, 84], tee: [10, 74], aim: [60, 74], basket: [66, 14], wind: [0.6, 0],
    fair: [[[4, 68], [74, 67], [75, 78], [4, 79]], [[56, 8], [75, 7], [75, 78], [56, 78]]],
    forest: [
      { p: [[0, 0], [50, 0], [50, 61], [0, 61]], n: 64, r: [1.8, 2.8] }, { p: [[0, 81], [84, 81], [84, 84], [0, 84]], n: 6, r: [1.4, 2] },
      { p: [[79, 0], [84, 0], [84, 84], [79, 84]], n: 12, r: [1.4, 2.2] },
    ],
    trees: [[50, 64, 2.6], [43, 64.5, 2.0, 5], [62, 40, 2.0], [70, 26, 1.8, 5]],
  },
  {
    name: 'Road Stakes', par: 3, size: [88, 44], tee: [8, 26], basket: [76, 12], wind: [0.4, -1.6],
    fair: [[[4, 20], [40, 14], [82, 9], [84, 20], [44, 24], [4, 32]]],
    ob: [[[0, 0], [88, 0], [88, 7], [0, 7]]],
    forest: [{ p: [[0, 36], [88, 35], [88, 44], [0, 44]], n: 26, r: [1.6, 2.6] }, { p: [[20, 9], [34, 9], [34, 13], [20, 15]], n: 4, r: [1.4, 2] }],
    trees: [[58, 20, 2.0], [66, 24, 1.8, 5], [48, 12, 1.6, 4.5]],
  },
  {
    name: 'Island Basket', par: 3, size: [66, 46], tee: [6, 23], basket: [50, 23], wind: [1.4, 0.8],
    fair: [[[2, 17], [18, 17], [18, 29], [2, 29]], [[44, 17], [56, 17], [57, 29], [45, 30]]],
    water: [[[20, 4], [62, 4], [62, 42], [20, 42]]],
    land: [[[44, 17], [56, 17], [57, 29], [45, 30]]],
    forest: [
      { p: [[0, 0], [20, 0], [20, 10], [0, 12]], n: 9, r: [1.5, 2.4] }, { p: [[0, 35], [20, 34], [20, 46], [0, 46]], n: 9, r: [1.5, 2.4] },
      { p: [[63, 0], [66, 0], [66, 46], [63, 46]], n: 4, r: [1.2, 1.6] }, { p: [[20, 0], [66, 0], [66, 3], [20, 3]], n: 5, r: [1.2, 1.6] },
      { p: [[20, 43], [66, 43], [66, 46], [20, 46]], n: 5, r: [1.2, 1.6] },
    ],
    trees: [[53.5, 19.5, 1.2, 4]],
  },
  {
    name: 'Homeward', par: 4, size: [122, 54], tee: [8, 26], basket: [112, 32], wind: [2.0, 0.6],
    fair: [[[4, 20], [60, 18], [118, 24], [118, 38], [60, 32], [4, 32]]],
    water: [[[30, 40], [70, 38], [78, 54], [26, 54]]],
    forest: [
      { p: [[0, 0], [122, 0], [122, 10], [0, 12]], n: 36, r: [1.6, 2.6] }, { p: [[0, 40], [26, 42], [26, 54], [0, 54]], n: 10, r: [1.6, 2.6] },
      { p: [[80, 46], [122, 44], [122, 54], [80, 54]], n: 12, r: [1.6, 2.6] },
    ],
    trees: [[44, 22, 2.2], [72, 30, 2.4], [90, 22, 2.0, 5], [100, 36, 1.8], [106, 27, 1.6, 4.5]],
    bush: [[58, 36, 1.4], [84, 38, 1.2]],
  },
];
