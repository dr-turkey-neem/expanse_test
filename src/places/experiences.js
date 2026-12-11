// The catalog: a small, curated set of good experiences, reached from the places you own
// (a shelf in your home) and from the plaza (The Catalog, the shop by the fountain).
// Pure data, read by the page and by the server (which checks shelf picks against these ids).
//
// To add one, add an entry:
//   id      short, lowercase, never changes once people have it on their shelves
//   title   what it's called
//   maker   who made it
//   blurb   one line: what it is and why it's nice
//   cover   how its poster is drawn in felt (src/places/covers.js): art (one of the drawings
//           there), bg (the felt behind it), ink (the title's color). Or image: '/covers/x.png'
//           for a small picture kept in the repo (public/covers/), drawn instead of the art.
//   opens   how "Play" opens it, one of:
//             { url: 'https://…' }     a link, in a new tab. While url is '', the card says "Coming soon".
//             { place: 'fortune' }     a place in this block: walks you there
//             { play: 'stack' }        a small game that plays right here, over the block (src/places/play/)
//   minutes rough length, for the card ("a few minutes")
//   with    'together' if it's better with someone (shown on the card)

export const EXPERIENCES = [
  {
    id: 'elemental-canvas',
    title: 'Elemental Canvas',
    maker: 'Jose',
    blurb: 'A living world you paint with the elements: fire, water, earth and air.',
    cover: { art: 'canvas', bg: '#2e3f66', ink: '#f4ead2' },
    // The Jam link carries a private access key, so it never goes in this (public) repo: it comes from
    // VITE_ELEMENTAL_CANVAS_URL in .env.local (git-ignored). Without it the card says "Coming soon".
    opens: { url: import.meta.env?.VITE_ELEMENTAL_CANVAS_URL || '' },
  },
  {
    id: 'fortune',
    title: 'The Fortune Teller',
    maker: 'The block',
    blurb: 'Three felt cards and a short, warm reading, in the tent by the fountain.',
    cover: { art: 'tent', bg: '#5b3a6e', ink: '#f3e3b0' },
    opens: { place: 'fortune' },
    minutes: 2,
    with: 'together',
  },
  {
    id: 'stack',
    title: 'Felt Stack',
    maker: 'Claude',
    blurb: 'Drop felt slabs as they slide by and stack them as tall as you can. The block keeps the best.',
    cover: { art: 'stack', bg: '#9ec5e0', ink: '#2b2233' },
    opens: { play: 'stack' },
    minutes: 2,
  },
  {
    id: 'pond',
    title: 'Quiet Pond',
    maker: 'Claude',
    blurb: 'Cast a bobber, wait for the dip, and fill your basket with felt fish. Ninety calm seconds.',
    cover: { art: 'pond', bg: '#2f7d6d', ink: '#f4ead2' },
    opens: { play: 'pond' },
    minutes: 2,
  },
];

export const BY_ID = Object.fromEntries(EXPERIENCES.map((x) => [x.id, x]));

/** How many experiences one shelf can show. */
export const PICKS_MAX = 4;

/** A shelf's picks as the server stores them: known ids only, no repeats, at most PICKS_MAX. */
export function cleanPicks(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list.slice(0, 16)) if (typeof id === 'string' && Object.hasOwn(BY_ID, id) && !out.includes(id)) out.push(id);
  return out.slice(0, PICKS_MAX);
}

/** What "Play" does, in words, for the card. */
export function howItOpens(x) {
  const o = x.opens || {};
  if ('url' in o) return o.url ? `Opens ${x.title} in a new tab` : 'Coming soon';
  if (o.place) return 'Walks you there, in the plaza';
  if (o.play) return 'Plays right here';
  return '';
}
