// Every tuning value in one place.

export const BLOCK = {
  cell: 32, // meters per cell; a block is 3 × 3 cells
  tiers: [8, 12, 16], // widths of the three expansion strips
  tierPrices: [10, 100, 1000],
  room: 'test-block', // the default block everyone joins (?block=name picks another)
};

export const CAMERA = {
  fov: 30,
  zoom: { close: 16, plot: 52, block: 135 },
  minDistance: 8,
  maxDistance: 190,
  minPolar: 0.3,
  maxPolar: 1.12,
  zoomEase: 3.2, // how fast the zoom buttons glide
  follow: 4, // how quickly the camera catches up with you
  blockCenter: [0, 0, 0],
  blurFrom: 60, // the miniature blur starts at this distance…
  blurTo: 140, // …and is full here
  blur: 2, // strength: a little less than "light" on style board 01
};

export const MOVE = {
  walk: 3.4, // m/s
  jog: 7.5,
  jogIfFartherThan: 22, // a tap farther than this jogs instead of walks
  doubleTapMs: 320, // a second tap within this time also jogs
  accel: 7,
  turn: 12,
};

export const NET = {
  sendHz: 10, // pose updates per second while moving
  remoteSmoothing: 10,
};

export const QUALITY = {
  // phones: chosen automatically on touch screens; a switch flips it
  desktop: { dpr: 2, samples: 4, ao: true, shadowMap: 2048, bloom: true },
  phone: { dpr: 1.25, samples: 2, ao: false, shadowMap: 1024, bloom: false },
};

export const BUILD = {
  grid: 0.5, // pieces snap to this (m); hold Alt to place freely
  turn: 45, // rotation steps (degrees)
  cell: 0.5, // ground paint and floor cells (m)
  brush: 0.75, // paint brush radius (m)
  wall: { height: 2.8, thick: 0.16 },
  door: { width: 1.0, height: 2.15 },
  window: { width: 1.2, sill: 0.85, top: 2.1 },
  openingSnap: 1.2, // a door or window looks this far (m) for a wall to snap into
  floorTop: 0.09, // floors sit this high
  roof: { slope: 0.5, maxRise: 2.6, overhang: 1 }, // overhang in cells
  roomMaxCells: 4000, // a room bigger than this (in cells) counts as open land: no roof, no fill
  // feel
  drop: { height: 0.6, time: 0.34, squash: 0.14 }, // the bounce when a piece lands
  lift: 0.28, // how high a picked piece floats
  liftEase: 14,
  previewOpacity: 0.55,
  blockedOpacity: 0.16, // the ghost where a piece won't drop
  glow: { color: '#fff1c9', opacity: 0.18, pulse: 0.05, dim: 0.5 }, // your land glows, the rest dims
  camera: { distance: 40, polar: 0.62, glide: 3.2, phoneZoomOut: 1.5 }, // build view: closer and steeper, glides in
  cutaway: { near: 26, far: 38, low: 0.16 }, // roofs lift and front walls drop below `near`
  colors: ['#f2ede2', '#d9b38c', '#a7764c', '#5e7f6a', '#3b5b92', '#b8577a', '#e0a43c', '#3e4f4b'],
};
