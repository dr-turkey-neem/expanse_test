// Player shops, as data: shared by the page (src/places/shops.js, drawpad.js) and the server (server/shops.js).

/** A felt drawing: size × size cells, one letter each ('.' is bare felt, then one letter per color). */
export const PIC = {
  size: 32,
  chars: '.0123456789ab',
  title: 24, // characters in a title, after cleaning
  felt: '#f3ead8', // the bare felt behind a drawing
  colors: ['#2b2233', '#f7f1e3', '#d2493f', '#e8873a', '#f0c64a', '#8cbf5a', '#3f7d4f', '#5fb3c9', '#3b5b92', '#8a5fb0', '#e89ab4', '#8a6446'],
};

/** The market hall: stalls, shops and a big store, each rented for the rest of the renter's day. */
export const SHOPS = {
  rent: 20, // coins, a stall (the sizes below have their own)
  perStall: 4, // pictures on show at once in a stall (the sizes below have their own)
  min: 5, max: 200, // a price, in coins
  maxDrawings: 400, // kept in the whole block, sold ones included
};

/** Where the hall stands: on the path leaving the block's south edge (the temple is north). Its open
 *  fronts face north, up the path to the plaza; `front` is the line they stand on. */
export const HALL = { x: 0, z: 59, front: 55 };

/** The three sizes. A shop or big store's floor is its renter's land to build on (src/build/rules.js). */
export const KINDS = {
  stall: { label: 'Stall', rent: 20, pics: 4, w: 3.4, d: 3, build: false },
  shop: { label: 'Shop', rent: 60, pics: 8, w: 4.2, d: 4.2, build: true },
  big: { label: 'Big store', rent: 150, pics: 12, w: 6.2, d: 8.4, build: true, back: 5.4 }, // `back`: a partition with a doorway, the back room behind it
};
export const RANK = { stall: 1, shop: 2, big: 3 };
const ROW = ['stall', 'stall', 'shop', 'big', 'shop', 'stall', 'stall'];
const WALL = 0.2; // between units
/** Every unit along the hall, west to east: { i, kind, x (middle), x0, x1, z0 (front), z1 (back wall) }. */
export const UNITS = (() => {
  const total = ROW.reduce((a, k) => a + KINDS[k].w, 0) + WALL * (ROW.length + 1);
  let x = HALL.x - total / 2 + WALL;
  return ROW.map((kind, i) => {
    const k = KINDS[kind], u = { i, kind, x: x + k.w / 2, x0: x, x1: x + k.w, z0: HALL.front, z1: HALL.front + k.d };
    x += k.w + WALL;
    return u;
  });
})();
/** The old four stalls (before the hall had sizes) are these units now. */
export const OLD_STALLS = [0, 1, 5, 6];

/** Which store (a unit you can build in) a point is inside, or -1. */
export function storeAt(x, z) {
  for (const u of UNITS) if (KINDS[u.kind].build && x > u.x0 && x < u.x1 && z > u.z0 && z < u.z1) return u.i;
  return -1;
}
