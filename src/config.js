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
  panelZoom: 10, // the "You" panel glides in this close to your wisp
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

// What you are. Everyone starts as a wisp; bodies are grown with coins, like land.
// Placeholder prices: tune freely.
export const BODIES = {
  toy: 50,
  grownup: 150,
};

// STAND-IN wallet (src/wallet.js) until the block's server keeps a real ledger.
export const WALLET = {
  start: 0, // coins a new player has
  devGift: 50, // what the dev "+coins" button gives
};

export const WISP = {
  float: 1.15, // how high the glow floats (m)
  bob: 0.08,
  lean: 0.35, // leans into the drift
  glow: {
    soft: { core: 0.9, halo: 0.13, haloSize: 0.88 },
    glowing: { core: 1.6, halo: 0.22, haloSize: 1 }, // day 1's wisp
    radiant: { core: 2.8, halo: 0.3, haloSize: 1.22 },
  },
  blinkEvery: [2.5, 6], // seconds between blinks
  trailLife: 0.9, // seconds a ribbon or stardust lingers
  morph: { unlock: 2.4, switch: 1.1 }, // seconds to grow into a body (the first time, then any time after)
  pop: 0.32, // the little bounce when you change a look
  emote: { bounce: 0.9, spin: 0.8, wave: 1.3, brighten: 1.4 },
};
