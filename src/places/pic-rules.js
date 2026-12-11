// Player shops, as data: shared by the page (src/places/shops.js, drawpad.js) and the server (server/shops.js).

/** A felt drawing: size × size cells, one letter each ('.' is bare felt, then one letter per color). */
export const PIC = {
  size: 32,
  chars: '.0123456789ab',
  title: 24, // characters in a title, after cleaning
  felt: '#f3ead8', // the bare felt behind a drawing
  colors: ['#2b2233', '#f7f1e3', '#d2493f', '#e8873a', '#f0c64a', '#8cbf5a', '#3f7d4f', '#5fb3c9', '#3b5b92', '#8a5fb0', '#e89ab4', '#8a6446'],
};

/** The market hall: four stalls, rented for the rest of the renter's day. */
export const SHOPS = {
  stalls: 4,
  rent: 20, // coins
  perStall: 4, // pictures on show at once
  min: 5, max: 200, // a price, in coins
  maxDrawings: 400, // kept in the whole block, sold ones included
};

/** Where the hall stands: on the path leaving the block's south edge (the temple is north). */
export const HALL = { x: 0, z: 63 };
