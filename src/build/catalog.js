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

export const TABS = [
  { id: 'land', label: 'Land' },
  { id: 'build', label: 'Build' },
  { id: 'furnish', label: 'Furnish' },
  { id: 'nature', label: 'Nature' },
  { id: 'catalog', label: 'Catalog' },
];

export const PIECES = {
  // ---- build ----
  wall: { tab: 'build', label: 'Wall', kind: 'wall', size: [1, 0.16], height: 2.8, mat: 'plaster', color: '#f2ede2' },
  door: { tab: 'build', label: 'Door', kind: 'opening', size: [1.0, 0.3], height: 2.15, color: '#5e7f6a' },
  window: { tab: 'build', label: 'Window', kind: 'opening', size: [1.2, 0.3], height: 2.1, color: '#f2ede2' },
  column: { tab: 'build', label: 'Column', size: [0.5, 0.5], height: 2.8, color: '#efe6d4' },
  fence: { tab: 'build', label: 'Fence', size: [2, 0.2], height: 0.9, color: '#f2ede2' },
  birdbath: { tab: 'build', label: 'Fountain', size: [1.5, 1.5], height: 1.2, color: '#c9c1b2' },

  // ---- furnish ----
  sofa: { tab: 'furnish', label: 'Sofa', size: [2.0, 0.9], height: 0.85, color: '#5e7f6a' },
  armchair: { tab: 'furnish', label: 'Armchair', size: [0.9, 0.9], height: 0.85, color: '#b8577a' },
  chair: { tab: 'furnish', label: 'Chair', size: [0.5, 0.5], height: 0.9, color: '#a7764c' },
  stool: { tab: 'furnish', label: 'Stool', size: [0.4, 0.4], height: 0.65, color: '#a7764c' },
  diningTable: { tab: 'furnish', label: 'Dining table', size: [1.6, 0.9], height: 0.75, surface: 0.76, color: '#a7764c' },
  coffeeTable: { tab: 'furnish', label: 'Coffee table', size: [1.1, 0.6], height: 0.42, surface: 0.43, color: '#6e4b33' },
  sideTable: { tab: 'furnish', label: 'Side table', size: [0.5, 0.5], height: 0.55, surface: 0.56, color: '#a7764c' },
  desk: { tab: 'furnish', label: 'Desk', size: [1.3, 0.65], height: 0.75, surface: 0.76, color: '#d9b38c' },
  bed: { tab: 'furnish', label: 'Bed', size: [1.6, 2.1], height: 0.9, color: '#3b5b92' },
  singleBed: { tab: 'furnish', label: 'Single bed', size: [1.0, 2.0], height: 0.9, color: '#e0a43c' },
  floorLamp: { tab: 'furnish', label: 'Floor lamp', size: [0.45, 0.45], height: 1.7, color: '#f2ede2' },
  tableLamp: { tab: 'furnish', label: 'Table lamp', size: [0.3, 0.3], height: 0.5, small: true, color: '#e0a43c' },
  plant: { tab: 'furnish', label: 'Plant', size: [0.5, 0.5], height: 1.1, small: true, color: '#c9824f' },
  rug: { tab: 'furnish', label: 'Rug', size: [2.0, 1.4], height: 0.02, color: '#b8577a' },
  roundRug: { tab: 'furnish', label: 'Round rug', size: [1.6, 1.6], height: 0.02, color: '#e0a43c' },
  bookshelf: { tab: 'furnish', label: 'Bookshelf', size: [1.0, 0.35], height: 1.9, color: '#6e4b33' },
  dresser: { tab: 'furnish', label: 'Dresser', size: [1.1, 0.5], height: 0.85, surface: 0.86, color: '#d9b38c' },
  counter: { tab: 'furnish', label: 'Counter', size: [1.0, 0.6], height: 0.9, surface: 0.91, color: '#f2ede2' },
  stove: { tab: 'furnish', label: 'Stove', size: [0.7, 0.6], height: 0.9, color: '#3e4f4b' },
  fridge: { tab: 'furnish', label: 'Fridge', size: [0.7, 0.65], height: 1.8, color: '#f2ede2' },

  // ---- nature ----
  tree: { tab: 'nature', label: 'Tree', size: [1.5, 1.5], height: 4, color: '#6f9a4f' },
  pine: { tab: 'nature', label: 'Pine', size: [1.5, 1.5], height: 4.5, color: '#4f7a3f' },
  bush: { tab: 'nature', label: 'Bush', size: [1, 1], height: 0.8, color: '#4f7a3f' },
  rock: { tab: 'nature', label: 'Rock', size: [1, 1], height: 0.5, color: '#9a958a' },
  flowers: { tab: 'nature', label: 'Flower bed', size: [2, 1], height: 0.4, color: '#e86f6f' },
  hedge: { tab: 'nature', label: 'Hedge', size: [2, 0.6], height: 1.0, color: '#5f8a4a' },
  reeds: { tab: 'nature', label: 'Reeds', size: [0.8, 0.8], height: 1.0, color: '#8a9a4a' },

  // ---- catalog (placeholder until day 4) ----
  shelf: { tab: 'catalog', label: 'Catalog shelf', size: [1.6, 0.4], height: 1.6, color: '#2f7d6d' },
};

/** Paint for the ground ('g' layer) and for floors ('f' layer). One letter per cell. */
export const PAINTS = {
  g: { layer: 'g', label: 'Grass', look: 'grass' },
  p: { layer: 'g', label: 'Path', look: 'path' },
  s: { layer: 'g', label: 'Sand', look: 'sand' },
  w: { layer: 'g', label: 'Water', look: 'water' },
  k: { layer: 'f', label: 'Planks', look: 'planks' },
  t: { layer: 'f', label: 'Tiles', look: 'tiles' },
  n: { layer: 'f', label: 'Stone', look: 'stoneFloor' },
};

export const WALL_MATS = {
  plaster: { label: 'Plaster' },
  brick: { label: 'Brick' },
  wood: { label: 'Wood' },
  stone: { label: 'Stone' },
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
  build: [
    { tool: 'wall' },
    { tool: 'place', type: 'door' },
    { tool: 'place', type: 'window' },
    { tool: 'paint', code: 'k' },
    { tool: 'paint', code: 't' },
    { tool: 'paint', code: 'n' },
    { tool: 'paint', code: '', layer: 'f', label: 'No floor' },
    ...Object.keys(WALL_MATS).map((m) => ({ tool: 'wallpaint', mat: m })),
    { tool: 'place', type: 'column' },
    { tool: 'place', type: 'fence' },
    { tool: 'place', type: 'birdbath' },
  ],
  furnish: Object.keys(PIECES).filter((k) => PIECES[k].tab === 'furnish').map((type) => ({ tool: 'place', type })),
  nature: Object.keys(PIECES).filter((k) => PIECES[k].tab === 'nature').map((type) => ({ tool: 'place', type })),
  catalog: [{ tool: 'place', type: 'shelf' }],
};
