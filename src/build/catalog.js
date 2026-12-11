// What can be built: pure data, shared by the page and the server. How each piece is
// drawn lives in draw.js, so the art can change without touching the tools or the rules.
//
// A piece type:
//   tab      which tray tab it sits in
//   size     footprint [width, depth] in meters (before rotation); used for the build rules
//   height   rough height, for stacking and picking
//   surface  if set, small pieces can stand on it at this height
//   small    can stand on a surface (a lamp on a table)
//   color    default color; any piece with a color can be recolored
//   kind     'object' (default), 'wall' (drawn like a pen), 'opening' (snaps into a wall)
//   hole     openings: the gap they cut in a wall, [bottom, top] in meters
//   kit      which building kit offers it (KITS below); kits only sort the tray, mixing is fine
//   picks    a catalog piece: it shows experiences its owner picks (ids from src/places/experiences.js)
//   craft    what it's made of (src/world/craft.js): felt, clay, wood, painted, cardboard,
//            knit, paper, cork. Mixing them is how a plot gets its own handmade character.
//   top      a base: how high its top is (m), where toppers stand (a tower's top)
//   on       a topper: what it snaps onto when you bring it near: piece types, 'lowWall'
//            (a parapet or battlements) or 'roof' (a flat roof). Away from them it stands on the ground.
//   round    its footprint is a circle (the build rules check the circle, not the square around it)
//   solid    whether people bump into it: false (walk through: rugs, flowers, banners), a number
//            (a post this many meters round: a tree trunk, a pole), [[x, z, r], …] (posts where
//            they stand, like a frame you walk under), or missing (its footprint)
//   price    a Felt Market piece: unlock it once with this many coins ('market:<type>' in your
//            owned list, kept by the server), then place it as often as you like
//   blurb    a market piece's one line on its unlock card

export const TABS = [
  { id: 'land', label: 'Land' },
  { id: 'build', label: 'Build' },
  { id: 'furnish', label: 'Furnish' },
  { id: 'nature', label: 'Nature' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'market', label: 'Market' },
];

export const PIECES = {
  // ---- build ----
  wall: { tab: 'build', label: 'Wall', kind: 'wall', size: [1, 0.16], height: 2.8, mat: 'plaster', color: '#f2ede2' },
  door: { tab: 'build', label: 'Door', kind: 'opening', size: [1.0, 0.3], height: 2.15, hole: [0, 2.15], color: '#5e7f6a', craft: 'painted' },
  window: { tab: 'build', label: 'Window', kind: 'opening', size: [1.2, 0.3], height: 2.1, hole: [0.85, 2.1], color: '#f2ede2', craft: 'painted' },
  column: { tab: 'build', label: 'Column', size: [0.5, 0.5], height: 2.8, solid: 0.25, color: '#efe6d4', craft: 'clay' },
  fence: { tab: 'build', label: 'Fence', size: [2, 0.2], height: 0.9, color: '#f2ede2', craft: 'painted' },
  birdbath: { tab: 'build', label: 'Fountain', size: [1.5, 1.5], height: 1.2, round: true, solid: 0.72, color: '#c9c1b2', craft: 'clay' },

  // ---- castle kit: clay and cardboard stone, felt banners ----
  gate: { tab: 'build', kit: 'castle', label: 'Arched gate', kind: 'opening', size: [1.8, 0.4], height: 2.5, hole: [0, 2.5], color: '#8f8679', craft: 'clayTile' },
  slit: { tab: 'build', kit: 'castle', label: 'Arrow slit', kind: 'opening', size: [0.5, 0.4], height: 2.2, hole: [0.9, 2.2], color: '#8f8679', craft: 'clayTile' },
  tower: { tab: 'build', kit: 'castle', label: 'Round tower', size: [2.6, 2.6], height: 2.8, top: 2.8, round: true, solid: 1.3, color: '#a39a8b', craft: 'clayTile' },
  towerTop: { tab: 'build', kit: 'castle', label: 'Tower top', size: [2.8, 2.8], height: 0.9, top: 0.5, on: ['tower'], round: true, solid: 1.42, color: '#a39a8b', craft: 'clayTile' },
  turret: { tab: 'build', kit: 'castle', label: 'Turret roof', size: [3, 3], height: 3.4, on: ['tower', 'towerTop'], round: true, solid: 1.6, color: '#3b5b92', craft: 'stitch' },
  banner: { tab: 'build', kit: 'castle', label: 'Banner', size: [0.9, 0.3], height: 2.7, solid: false, color: '#b8577a', craft: 'felt' },
  flag: { tab: 'build', kit: 'castle', label: 'Flagpole', size: [0.5, 0.5], height: 4.6, on: ['towerTop', 'tower'], solid: 0.12, color: '#e0a43c', craft: 'felt' },
  drawbridge: { tab: 'build', kit: 'castle', label: 'Drawbridge', size: [2, 3.5], height: 0.3, solid: false, color: '#a7764c', craft: 'wood' },

  // ---- glass and steel kit: acetate panes in painted-wire frames ----
  glassDoor: { tab: 'build', kit: 'glass', label: 'Sliding doors', kind: 'opening', size: [1.8, 0.3], height: 2.4, hole: [0, 2.4], color: '#4a5560', craft: 'painted' },
  steelColumn: { tab: 'build', kit: 'glass', label: 'Steel column', size: [0.4, 0.4], height: 2.8, solid: 0.2, color: '#4a5560', craft: 'painted' },
  steelFrame: { tab: 'build', kit: 'glass', label: 'Steel frame', size: [3, 0.3], height: 2.8, solid: [[-1.38, 0, 0.15], [1.38, 0, 0.15]], color: '#4a5560', craft: 'painted' },
  antenna: { tab: 'build', kit: 'glass', label: 'Antenna', size: [1, 1], height: 5.5, on: ['roof'], color: '#d9d4c8', craft: 'painted' },
  waterTower: { tab: 'build', kit: 'glass', label: 'Water tower', size: [2, 2], height: 4.2, on: ['roof'], round: true, color: '#8a6446', craft: 'wood' },
  rooftopUnit: { tab: 'build', kit: 'glass', label: 'Rooftop box', size: [1.4, 1], height: 1, on: ['roof'], color: '#c9c6bf', craft: 'cardboard' },

  // ---- timber kit: dark timber, paper screens, clay tile roofs ----
  shojiDoor: { tab: 'build', kit: 'timber', label: 'Sliding screen', kind: 'opening', size: [1.6, 0.3], height: 2.2, hole: [0, 2.2], color: '#3f2f26', craft: 'wood' },
  latticeWindow: { tab: 'build', kit: 'timber', label: 'Lattice window', kind: 'opening', size: [1.2, 0.3], height: 2.0, hole: [0.9, 2.0], color: '#3f2f26', craft: 'wood' },
  lantern: { tab: 'build', kit: 'timber', label: 'Stone lantern', size: [0.7, 0.7], height: 1.5, on: ['lowWall'], solid: 0.3, color: '#b5ae9f', craft: 'clay', lamp: 1.05 },

  // ---- furnish ----
  sofa: { tab: 'furnish', label: 'Sofa', size: [2.0, 0.9], height: 0.85, color: '#5e7f6a', craft: 'felt' },
  armchair: { tab: 'furnish', label: 'Armchair', size: [0.9, 0.9], height: 0.85, color: '#b8577a', craft: 'knit' },
  chair: { tab: 'furnish', label: 'Chair', size: [0.5, 0.5], height: 0.9, color: '#a7764c', craft: 'painted' },
  stool: { tab: 'furnish', label: 'Stool', size: [0.4, 0.4], height: 0.65, color: '#a7764c', craft: 'wood' },
  diningTable: { tab: 'furnish', label: 'Dining table', size: [1.6, 0.9], height: 0.75, surface: 0.76, color: '#a7764c', craft: 'wood' },
  coffeeTable: { tab: 'furnish', label: 'Coffee table', size: [1.1, 0.6], height: 0.42, surface: 0.43, color: '#6e4b33', craft: 'cork' },
  sideTable: { tab: 'furnish', label: 'Side table', size: [0.5, 0.5], height: 0.55, surface: 0.56, color: '#a7764c', craft: 'painted' },
  desk: { tab: 'furnish', label: 'Desk', size: [1.3, 0.65], height: 0.75, surface: 0.76, color: '#d9b38c', craft: 'cardboard' },
  bed: { tab: 'furnish', label: 'Bed', size: [1.6, 2.1], height: 0.9, color: '#3b5b92', craft: 'felt' },
  singleBed: { tab: 'furnish', label: 'Single bed', size: [1.0, 2.0], height: 0.9, color: '#e0a43c', craft: 'knit' },
  floorLamp: { tab: 'furnish', label: 'Floor lamp', size: [0.45, 0.45], height: 1.7, solid: 0.18, color: '#f2ede2', craft: 'paper' },
  tableLamp: { tab: 'furnish', label: 'Table lamp', size: [0.3, 0.3], height: 0.5, small: true, color: '#e0a43c', craft: 'clay' },
  plant: { tab: 'furnish', label: 'Plant', size: [0.5, 0.5], height: 1.1, small: true, color: '#c9824f', craft: 'clay' },
  rug: { tab: 'furnish', label: 'Rug', size: [2.0, 1.4], height: 0.02, solid: false, color: '#b8577a', craft: 'knit' },
  roundRug: { tab: 'furnish', label: 'Round rug', size: [1.6, 1.6], height: 0.02, solid: false, color: '#e0a43c', craft: 'felt' },
  bookshelf: { tab: 'furnish', label: 'Bookshelf', size: [1.0, 0.35], height: 1.9, color: '#6e4b33', craft: 'cardboard' },
  dresser: { tab: 'furnish', label: 'Dresser', size: [1.1, 0.5], height: 0.85, surface: 0.86, color: '#d9b38c', craft: 'painted' },
  counter: { tab: 'furnish', label: 'Counter', size: [1.0, 0.6], height: 0.9, surface: 0.91, color: '#f2ede2', craft: 'clay' },
  stove: { tab: 'furnish', label: 'Stove', size: [0.7, 0.6], height: 0.9, color: '#3e4f4b', craft: 'clay' },
  frame: { tab: 'shop', label: 'Framed picture', pic: true, size: [1.2, 0.6], height: 1.9, solid: 0.3, color: '#a7764c', craft: 'wood' }, // bought at the market hall, never in the tray (src/places/shops.js)
  fridge: { tab: 'furnish', label: 'Fridge', size: [0.7, 0.65], height: 1.8, color: '#f2ede2', craft: 'clay' },
  // sculptures, for a store (or a garden) to show off: drawn in src/places/sculptures.js
  bust: { tab: 'furnish', label: 'Felt bust', size: [0.6, 0.6], height: 1.75, solid: 0.28, color: '#e8873a', craft: 'felt' },
  clayForm: { tab: 'furnish', label: 'Clay form', size: [0.8, 0.8], height: 1.6, round: true, solid: 0.35, color: '#c9824f', craft: 'clay' },
  wispPlinth: { tab: 'furnish', label: 'Wisp on a plinth', size: [0.6, 0.6], height: 1.6, solid: 0.28, color: '#9ad9ff', craft: 'clay' },

  // ---- nature ----
  tree: { tab: 'nature', label: 'Tree', size: [1.5, 1.5], height: 4, solid: 0.3, color: '#6f9a4f', craft: 'felt' },
  pine: { tab: 'nature', label: 'Pine', size: [1.5, 1.5], height: 4.5, solid: 0.3, color: '#4f7a3f', craft: 'felt' },
  bush: { tab: 'nature', label: 'Bush', size: [1, 1], height: 0.8, solid: false, color: '#4f7a3f', craft: 'felt' },
  rock: { tab: 'nature', label: 'Rock', size: [1, 1], height: 0.5, solid: 0.42, color: '#9a958a', craft: 'clay' },
  flowers: { tab: 'nature', label: 'Flower bed', size: [2, 1], height: 0.4, solid: false, color: '#e86f6f', craft: 'felt' },
  hedge: { tab: 'nature', label: 'Hedge', size: [2, 0.6], height: 1.0, color: '#5f8a4a', craft: 'stitch' },
  reeds: { tab: 'nature', label: 'Reeds', size: [0.8, 0.8], height: 1.0, solid: false, color: '#8a9a4a', craft: 'felt' },

  // ---- catalog: pieces that show experiences you picked (src/places/experiences.js); visitors play them from here ----
  shelf: { tab: 'catalog', label: 'Catalog shelf', size: [1.6, 0.4], height: 1.6, color: '#2f7d6d', craft: 'cardboard', picks: true },
  arcade: { tab: 'catalog', label: 'Arcade cabinet', size: [0.9, 0.8], height: 1.9, color: '#b8577a', craft: 'painted', picks: true },

  // ---- the Felt Market: special pieces you unlock with coins (drawn in market-draw.js; prices in docs/decisions.md) ----
  fairyLights: { tab: 'market', label: 'Fairy lights', price: 15, blurb: 'A string of felt bulbs on two posts. They glow at dusk.', size: [2.4, 0.3], height: 1.9, solid: [[-1.15, 0, 0.06], [1.15, 0, 0.06]], color: '#cf9558', craft: 'wood' },
  windChimes: { tab: 'market', label: 'Wind chimes', price: 20, blurb: 'Clay chimes that sway in the breeze and ring softly.', size: [0.8, 0.8], height: 2.3, solid: 0.1, color: '#7fb0b8', craft: 'clay' },
  wispStatue: { tab: 'market', label: 'Wisp statue', price: 35, blurb: 'A little clay wisp with a heart that glows your color.', size: [1.2, 1.2], height: 2.2, round: true, solid: 0.5, color: '#9ad9ff', craft: 'clay' },
  windmill: { tab: 'market', label: 'Windmill', price: 45, blurb: 'A painted windmill whose felt sails never stop turning.', size: [2, 2], height: 4.6, solid: 0.8, color: '#e8dcc4', craft: 'painted' },
  blossomTree: { tab: 'market', label: 'Cherry blossom', price: 60, blurb: 'A pink felt tree that lets its petals drift down.', size: [2.6, 2.6], height: 4.6, round: true, solid: 0.3, color: '#f2a7bf', craft: 'felt' },
  koiPond: { tab: 'market', label: 'Koi pond', price: 75, blurb: 'A clay-rimmed pond that glows at dusk, with slow felt koi.', size: [3, 3], height: 0.4, round: true, solid: 1.4, color: '#bdb3a2', craft: 'clay' },
  mushroomHouse: { tab: 'market', label: 'Mushroom house', price: 100, blurb: 'A giant felt mushroom with a door and lit round windows.', size: [3.2, 3.2], height: 4.2, round: true, solid: 1.4, color: '#d2493f', craft: 'felt' },
  balloon: { tab: 'market', label: 'Hot-air balloon', price: 120, blurb: 'A striped balloon, tethered to your land, bobbing in the sky.', size: [2, 2], height: 7.5, solid: 0.2, color: '#e0a43c', craft: 'felt' },
};

/** Felt Market pieces, cheapest first; `marketId(type)` is what the server keeps in your owned list. */
export const MARKET = Object.keys(PIECES).filter((k) => PIECES[k].price).sort((a, b) => PIECES[a].price - PIECES[b].price);
export const marketId = (type) => `market:${type}`;

/** Paint for the ground ('g' layer) and for floors ('f' layer). One letter per cell. */
export const PAINTS = {
  g: { layer: 'g', label: 'Grass', look: 'grass' },
  p: { layer: 'g', label: 'Path', look: 'path' },
  s: { layer: 'g', label: 'Sand', look: 'sand' },
  w: { layer: 'g', label: 'Water', look: 'water' },
  k: { layer: 'f', label: 'Planks', look: 'planks' },
  t: { layer: 'f', label: 'Clay tiles', look: 'tiles' },
  n: { layer: 'f', label: 'Pebble clay', look: 'stoneFloor' },
  c: { layer: 'f', label: 'Cork', look: 'cork' },
  r: { layer: 'f', label: 'Felt', look: 'feltFloor' },
  b: { layer: 'f', label: 'Cardboard', look: 'cardFloor' },
  q: { layer: 'f', label: 'Grey clay', look: 'concrete' },
  m: { layer: 'f', label: 'Tatami', look: 'tatami' },
};

/**
 * What walls can be made of. Old keys keep their place; each is a craft now.
 *   kit    the building kit it belongs to
 *   style  how draw.js builds it (plain slab unless said: glass, shoji, battlement, parapet)
 *   roof   the roof a room closed mostly by these walls gets on top: hip, castle (flat with
 *          battlements), flat (with a parapet lip), curved (clay tiles, turned-up eaves)
 *   low    a low wall (parapet, battlements): no doors or windows, and a room closed only
 *          by low walls stays open to the sky (a courtyard or a roof terrace)
 *   thick  how thick it's drawn (the rules only use the wall's line)
 */
export const WALL_MATS = {
  plaster: { label: 'Clay', craft: 'clay', color: '#f0e2c6' },
  brick: { label: 'Cardboard', craft: 'cardboard', color: '#c99a66' },
  wood: { label: 'Painted wood', craft: 'painted', color: '#cf9558' },
  stone: { label: 'Cork', craft: 'cork', color: '#c08a5a' },
  felt: { label: 'Felt', craft: 'felt', color: '#d6c4a4' },
  knit: { label: 'Knitted', craft: 'knit', color: '#d98a7a' },
  paper: { label: 'Paper', craft: 'paper', color: '#f4ecdc' },
  castle: { label: 'Stone', kit: 'castle', craft: 'clayTile', color: '#a39a8b', roof: 'castle', thick: 0.34 },
  battlement: { label: 'Battlements', kit: 'castle', craft: 'clayTile', color: '#a39a8b', style: 'battlement', low: true, thick: 0.34 },
  glass: { label: 'Glass', kit: 'glass', craft: 'painted', color: '#4a5560', style: 'glass', roof: 'flat' },
  steel: { label: 'Steel panel', kit: 'glass', craft: 'painted', color: '#9aa3a8', roof: 'flat' },
  parapet: { label: 'Railing', kit: 'glass', craft: 'painted', color: '#4a5560', style: 'parapet', low: true },
  shoji: { label: 'Paper screen', kit: 'timber', craft: 'wood', color: '#3f2f26', style: 'shoji', roof: 'curved' },
  timber: { label: 'Dark timber', kit: 'timber', craft: 'wood', color: '#5a3d2b', roof: 'curved' },
};

/** Storeys: walls, openings and objects belong to a level; ground is 0. */
export const LEVELS = { max: 12, height: 2.8 };

/**
 * Building kits: a set of pieces that look right together. The kit picker at the top of the
 * Build tab chooses which one the tray shows; pieces from different kits mix freely.
 */
const floors = (...codes) => [...codes.map((code) => ({ tool: 'paint', code })), { tool: 'paint', code: '', layer: 'f', label: 'No floor' }];
const walls = (...mats) => mats.map((mat) => ({ tool: 'wall', mat, label: WALL_MATS[mat].low ? WALL_MATS[mat].label : `${WALL_MATS[mat].label} wall` }));
const put = (...types) => types.map((type) => ({ tool: 'place', type }));
export const KITS = {
  cottage: {
    label: 'Cottage',
    tray: [
      { tool: 'wall' },
      ...put('door', 'window'),
      ...floors('k', 't', 'n', 'c', 'r', 'b'),
      ...['plaster', 'brick', 'wood', 'stone', 'felt', 'knit', 'paper'].map((m) => ({ tool: 'wallpaint', mat: m })),
      ...put('column', 'fence', 'birdbath'),
    ],
  },
  castle: {
    label: 'Castle',
    tray: [...walls('castle', 'battlement'), ...put('gate', 'slit', 'tower', 'towerTop', 'turret', 'banner', 'flag', 'drawbridge'), ...floors('n', 'k')],
  },
  glass: {
    label: 'Glass & steel',
    tray: [...walls('glass', 'steel', 'parapet'), ...put('glassDoor', 'steelColumn', 'steelFrame', 'antenna', 'waterTower', 'rooftopUnit'), ...floors('q', 't')],
  },
  timber: {
    label: 'Timber',
    tray: [...walls('shoji', 'timber'), ...put('shojiDoor', 'latticeWindow', 'lantern', 'column'), ...floors('m', 'k')],
  },
};

/** The tray: what each tab offers, in order. `tool` says how it's used. */
export const TRAY = {
  land: [
    { tool: 'paint', code: 'g' },
    { tool: 'paint', code: 'p' },
    { tool: 'paint', code: 's' },
    { tool: 'paint', code: 'w' },
    { tool: 'paint', code: '', label: 'Clear' },
  ],
  build: KITS.cottage.tray, // the Build tab shows the chosen kit's tray (KITS)
  furnish: Object.keys(PIECES).filter((k) => PIECES[k].tab === 'furnish').map((type) => ({ tool: 'place', type })),
  nature: Object.keys(PIECES).filter((k) => PIECES[k].tab === 'nature').map((type) => ({ tool: 'place', type })),
  catalog: [{ tool: 'place', type: 'shelf' }, { tool: 'place', type: 'arcade' }],
  market: MARKET.map((type) => ({ tool: 'place', type })),
};
