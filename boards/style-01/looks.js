// The three looks on the board. Every value a look changes lives here.
export const LOOKS = {
  A: {
    name: 'Sunny model village',
    tone: 'aces', exposure: 0.95,
    sun: { color: '#fff1dc', intensity: 2.7, azimuth: 2.3, elevation: 0.95, softness: 3 },
    hemi: { sky: '#d3e6ff', ground: '#8b7d5c', intensity: 0.55 },
    env: 0.35,
    ao: { radius: 0.55, blend: 0.75 },
    grade: { sat: 1.06, con: 1.04, warm: 0.012, vig: 0.22 },
    sky: '#cfdccb',
    tints: { grass: '#f2ffe6' },
    lift: 0, matte: 0, glow: 0.35,
  },
  B: {
    name: 'Soft overcast miniature',
    tone: 'neutral', exposure: 1.0,
    sun: { color: '#f6f2ea', intensity: 1.05, azimuth: 2.0, elevation: 1.2, softness: 9 },
    hemi: { sky: '#eaf0f6', ground: '#b5a88f', intensity: 1.35 },
    env: 0.85,
    ao: { radius: 1.0, blend: 1.0 },
    grade: { sat: 0.8, con: 0.97, warm: 0.02, vig: 0.34 },
    sky: '#e2e1d8',
    tints: { grass: '#e6e6cf', meadow: '#ece6cf', leaf: '#dfe4cc', leafWarm: '#efe6c8', hedge: '#e4e6d0', roof: '#f2e2d6' },
    lift: 0.12, matte: 0.95, glow: 0.45,
  },
  C: {
    name: 'Golden hour',
    tone: 'aces', exposure: 1.0,
    sun: { color: '#ffbd7d', intensity: 3.4, azimuth: 3.9, elevation: 0.36, softness: 2 },
    hemi: { sky: '#9cb5dc', ground: '#6a4b3a', intensity: 0.45 },
    env: 0.25,
    ao: { radius: 0.6, blend: 0.85 },
    grade: { sat: 1.12, con: 1.08, warm: 0.045, vig: 0.42 },
    sky: '#e7c9a6',
    tints: { grass: '#fff0c8', meadow: '#ffe9c0' },
    lift: 0, matte: 0, glow: 1.7,
  },
};

export const MINIATURE = { off: 0, light: 3, strong: 7.5 };

// Camera and feel: one place to tune.
export const FEEL = {
  fov: 30,
  closeDistance: 15,
  farDistance: 62,
  cutawayFrom: 20, // roofs lift and walls drop below this distance…
  cutawayTo: 32, // …and come back above this one
  blurFrom: 26, // the miniature blur starts here…
  blurTo: 55, // …and is full here
  walkSpeed: 3.2,
  neighbourSpeed: 1.2,
  follow: 4, // how quickly the camera catches up with you
  zoomEase: 3.5,
};
