// Who the agent neighbors are: their names and glows, what each one builds, where they like to
// wander and the lines they say. Pure data (no AI service: every line is written here), read by
// server/neighbors.js. Edit freely: a new neighbor is one more entry in FOLK.
//
//   id      short, lowercase, never changes once a block has their pieces (piece ids start with it)
//   look    a wisp's looks (src/people/wisp.js WISP_LOOKS), color its glow
//   likes   where they wander, as weights: home (their plot), edge (a shared edge next to it),
//           fountain, fortune (the tent), visit (a real player's plot, when they're here), sit (by their shelf)
//   plan    what they build, in order, one piece every so often. Coordinates are in meters from the
//           plot's middle, `a` and `b` toward the block's middle column and row, so every plot gets the
//           same garden in the quarter between its two paths (a and b from about 3 to 14), facing in.
//           Steps:
//             { type, a, b, r?, s?, color?, picks? }          a piece from src/build/catalog.js
//             { wall: [a0, b0, a1, b1], mat, key }              a wall (key names it for doors)
//             { type: 'door' | 'window', on: key, t }          an opening on a wall
//             { paint: 'p' | 'k' | …, a: [a0, a1], b: [b0, b1] } ground ('g') or floor ('f') paint
//           r: 'plaza' faces along b (toward the block's middle row), 'home' the other way,
//           'path' faces the path in from the edge (toward a = 0).
//   lines   what they say. {name} is the player they're talking to.

export const FOLK = [
  {
    id: 'fern',
    name: 'Fern',
    color: '#5c9b4a',
    look: { glow: 'soft', trail: 'stardust', eyes: 'happy', hat: 'leaf' },
    likes: { home: 5, edge: 2, fountain: 2, fortune: 1, visit: 2 },
    wave: 'wave',
    plan: [
      { type: 'flowers', a: 6, b: 9.2, color: '#e86f6f' },
      { type: 'shelf', a: 3.2, b: 4.5, r: 'path', picks: ['pond', 'fortune'] },
      { type: 'birdbath', a: 7, b: 4.5 },
      { paint: 'p', a: [1.4, 11], b: [6.6, 7.6] },
      { type: 'flowers', a: 9.5, b: 9.2, color: '#e0a43c' },
      { type: 'bush', a: 10.5, b: 4 },
      { type: 'hedge', a: 7.5, b: 12, r: 'plaza' },
      { type: 'reeds', a: 12.5, b: 6 },
      { type: 'flowers', a: 4.5, b: 11.5, color: '#b8577a' },
      { type: 'tree', a: 12, b: 12, s: 0.8 },
      { type: 'bush', a: 3.5, b: 13.5 },
    ],
    lines: {
      hello: ['Oh, hello {name}!', 'Hi {name}! Mind the flower beds.', 'There you are, {name}. Lovely light today.', '{name}! Come see what came up.'],
      idle: ['Everything grows if you talk to it.', 'I think the fountain is good for the roses.', 'A little more red over here, I think.', 'Hello, little bush.', 'The bees will find this place soon.'],
      build: ['There. That will bloom by Friday.', 'A bit of colour never hurt.', 'Every block needs a garden.', 'Plant it and wait. That is the whole trick.'],
      bye: "It's all yours! I'll find another spot.",
      leaving: 'The block is filling up. See you around!',
    },
  },
  {
    id: 'pip',
    name: 'Pip',
    color: '#e0a43c',
    look: { glow: 'radiant', trail: 'comet', eyes: 'sparkly', hat: 'tophat' },
    likes: { home: 4, edge: 2, fountain: 2, fortune: 2, visit: 3 },
    wave: 'bounce',
    plan: [
      { wall: [5, 5, 9, 5], mat: 'wood', key: 'back' },
      { wall: [9, 5, 9, 9], mat: 'wood', key: 'right' },
      { wall: [9, 9, 5, 9], mat: 'wood', key: 'front' },
      { wall: [5, 9, 5, 5], mat: 'wood', key: 'side' },
      { type: 'door', on: 'side', t: 0 },
      { type: 'window', on: 'front', t: 0 },
      { paint: 'k', layer: 'f', a: [5, 9], b: [5, 9] },
      { type: 'shelf', a: 3.2, b: 11, r: 'path', picks: ['stack', 'elemental-canvas'] },
      { type: 'lantern', a: 3.6, b: 5.4 },
      { type: 'fence', a: 7, b: 11.5, r: 'plaza' },
      { type: 'fence', a: 11.5, b: 7, r: 'path' },
      { type: 'stool', a: 11, b: 10.5 },
    ],
    lines: {
      hello: ['{name}! Want to see my shed?', 'Hey {name}! Got a spare nail?', 'Oh! Hi {name}. Busy, busy.', 'Hello {name}! Measure twice, build once.'],
      idle: ['Needs a door. Everything needs a door.', 'I wonder if a shed can have a tower.', 'Hmm, is that wall straight? Close enough.', 'One more plank and it is done. Probably.'],
      build: ['There we go!', 'Sturdy as anything.', 'That one is my favourite so far.', 'Up it goes!'],
      bye: "It's all yours! Keep the shed, I'll find another spot.",
      leaving: 'Full house! I will build somewhere else. Bye!',
    },
  },
  {
    id: 'wren',
    name: 'Wren',
    color: '#7a5bb5',
    look: { glow: 'glowing', trail: 'ribbon', eyes: 'sleepy', hat: 'halo' },
    likes: { home: 2, sit: 5, edge: 1, fountain: 2, fortune: 2, visit: 1 },
    wave: 'wave',
    plan: [
      { type: 'shelf', a: 5, b: 4, r: 'plaza', picks: ['fortune', 'pond', 'stack'] },
      { type: 'roundRug', a: 5, b: 6.6 },
      { type: 'armchair', a: 5, b: 7, r: 'home' },
      { type: 'floorLamp', a: 6.6, b: 6.2 },
      { type: 'sideTable', a: 3.6, b: 7 },
      { type: 'bookshelf', a: 7.5, b: 4, r: 'plaza' },
      { type: 'tree', a: 10.5, b: 4.5, s: 0.9 },
      { type: 'flowers', a: 5, b: 10.5, color: '#7a5bb5' },
    ],
    lines: {
      hello: ['Oh. Hello, {name}.', 'Hi {name}. Have you read the fortune teller yet?', '{name}! I saved you a chair.', 'Hello {name}. Quiet, isn\'t it? I like it.'],
      idle: ['Just one more chapter.', 'Have you tried Quiet Pond? It is very calm.', 'The best seat in the block, this one.', 'I wonder what the fortune teller would say about me.'],
      build: ['A good place to read.', 'Cosy. Very cosy.', 'Now where did I put my book?'],
      bye: "It's all yours! I'll find another quiet corner.",
      leaving: 'It is getting lively. I will read somewhere quieter. Bye!',
    },
  },
  {
    id: 'moss',
    name: 'Moss',
    color: '#b5643e',
    look: { glow: 'soft', trail: 'calm', eyes: 'ovals', hat: 'leaf' },
    likes: { home: 5, edge: 2, fountain: 2, fortune: 1, visit: 2 },
    wave: 'bounce',
    plan: [ // a potter: a little clay workshop, pots drying outside
      { wall: [5, 5, 8.5, 5], mat: 'plaster', key: 'back' },
      { wall: [8.5, 5, 8.5, 8.5], mat: 'plaster', key: 'right' },
      { wall: [5, 8.5, 5, 5], mat: 'plaster', key: 'side' },
      { type: 'window', on: 'right', t: 0 },
      { paint: 't', layer: 'f', a: [5, 8.5], b: [5, 8.5] },
      { type: 'counter', a: 6.8, b: 5.8, r: 'plaza' },
      { type: 'plant', a: 4, b: 10 },
      { type: 'plant', a: 5.2, b: 10.6 },
      { type: 'rock', a: 10.5, b: 5 },
      { type: 'stool', a: 6.8, b: 7.2 },
      { type: 'plant', a: 10.5, b: 10 },
      { type: 'shelf', a: 3.2, b: 12.5, r: 'path', picks: ['stack', 'pond'] },
    ],
    lines: {
      hello: ['Hello {name}! Mind the wet pots.', '{name}! I have clay on my hands, so no hugs.', 'Hi {name}. Want to see a wobbly bowl?', 'Oh, {name}! Pull up a stool.'],
      idle: ['A pot is just a hole with clay around it.', 'This one came out a bit lopsided. I like it more.', 'The kiln says one more hour.', 'Everything is better slightly crooked.'],
      build: ['There. Still drying.', 'Shaped by hand, every one.', 'Clay first, then everything else.', 'That one holds water. Probably.'],
      bye: "It's all yours! Keep the pots, I'll make more.",
      leaving: 'Too many feet near my pots! I will find a quieter wheel. Bye!',
    },
  },
  {
    id: 'vega',
    name: 'Vega',
    color: '#3b5b92',
    look: { glow: 'radiant', trail: 'stardust', eyes: 'sparkly', hat: 'halo' },
    likes: { home: 4, sit: 2, edge: 1, fountain: 3, fortune: 2, visit: 1 },
    wave: 'wave',
    plan: [ // a stargazer: a little paper observatory, lights to see by, an antenna for a telescope
      { wall: [5, 5, 9, 5], mat: 'paper', key: 'back' },
      { wall: [9, 5, 9, 9], mat: 'paper', key: 'right' },
      { wall: [9, 9, 5, 9], mat: 'paper', key: 'front' },
      { wall: [5, 9, 5, 5], mat: 'paper', key: 'side' },
      { type: 'door', on: 'side', t: 0 },
      { type: 'window', on: 'front', t: 0 },
      { paint: 'n', layer: 'f', a: [5, 9], b: [5, 9] },
      { type: 'antenna', a: 11, b: 6 },
      { type: 'roundRug', a: 11, b: 10 },
      { type: 'stool', a: 11, b: 10.2 },
      { type: 'lantern', a: 3.6, b: 5.4 },
      { type: 'fairyLights', a: 7, b: 11.5, r: 'plaza' },
    ],
    lines: {
      hello: ['Hello {name}. The stars are out somewhere.', '{name}! Did you see that? No? Next time.', 'Hi {name}. Look up sometime.', '{name}, have you ever counted the lamps? I have.'],
      idle: ['Seven stars in that one. Or eight.', 'The sky is the biggest plaza.', 'Clouds again. I will wait.', 'The fountain makes a good mirror for the moon.'],
      build: ['Closer to the sky now.', 'That should catch the starlight.', 'Every observatory starts small.'],
      bye: "It's all yours! Keep watching the sky for me.",
      leaving: 'It is too bright with everyone here. I will stargaze elsewhere. Bye!',
    },
  },
];

/** What a neighbor says when it passes your plot, by what you've built most of. */
export const ABOUT_YOUR_PLOT = {
  tower: ['Your tower is coming along, {name}!', 'That tower! Can I see the view from the top, {name}?'],
  castle: ['A castle, {name}? I will bow when I pass.', 'Your walls look ready for anything, {name}.'],
  house: ['Your place is coming along, {name}!', 'I love what you are doing with the walls, {name}.', 'That looks cosy in there, {name}.'],
  garden: ['Your garden looks lovely, {name}.', 'So green over here, {name}!'],
  home: ['Nice furniture, {name}. Very homey.', 'I could sit here all day, {name}.'],
  catalog: ['I like your shelf, {name}. Good picks.'],
  empty: ['Lots of room here, {name}. What will you build?', 'A fresh plot! Exciting, {name}.'],
};

/** Who greets whom: a player this close (m) gets a wave and a hello, at most once every `again` seconds. */
export const MANNERS = {
  near: 6, // m: a player this close gets a wave
  again: 90, // s before the same neighbor greets the same player again
  talkEvery: 14, // s: no neighbor says two things closer together than this
  idleEvery: [35, 70], // s between idle lines, only when someone is within `hear` m
  hear: 30,
  aboutEvery: 180, // s before a neighbor says something about the same player's plot again
  walk: 1.7, // m/s
  firstBuild: 4, // s after arriving before the first piece
  buildEvery: [22, 36], // s between pieces
  think: 400, // ms between looks at what's going on (2.5 a second): moves only go out when a walk starts
  max: 3, // neighbors in a block at most (and never more than the free plots: server/neighbors.js balance)
};
