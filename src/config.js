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
