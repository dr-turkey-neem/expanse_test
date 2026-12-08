// Stitches three cards into one short reading: the past, the present, what's coming, and a closing
// line that ties them together. Several ways to say each part, so two readings rarely read the same.
import { DECK, cardRef } from './cards.js';

const PAST = [
  'Behind you {is} {C}: {x}.',
  '{C} sit{s} in your past: {x}.',
  'Looking back, {C} say{s} {x}.',
  'For the past you drew {C}: {x}.',
];
const NOW = [
  'Right now there\'s {C}: {x}.',
  'In the middle sit{s} {C}: {x}.',
  'Today belongs to {C}: {x}.',
  'Your present card is {C}: {x}.',
];
const NEXT = [
  'Coming up {is} {C}: {x}.',
  'And what\'s coming? {C}: {x}.',
  'Next come{s} {C}: {x}.',
  'Ahead of you wait{s} {C}: {x}.',
  'Heading your way {is} {C}: {x}.',
];
// closers that tie the three keywords together…
const THREAD = [
  'So the story runs from {w0} to {w2}, with {w1} as the bridge.',
  'Three cards, one thread: {w0}, then {w1}, then {w2}.',
  'The short version: {w1} today makes room for {w2} tomorrow.',
  'Put simply, it\'s {w0} turning into {w2}, by way of {w1}.',
  'If the cards had a motto, it\'d be {w1} now and {w2} soon.',
];
// …or that just send you off warmly
const WARM = [
  'The cards also say you look great today, but they say that to everyone.',
  'The deck is rooting for you, for what it\'s worth (which is a lot).',
  'Come back another day and the cards will have new gossip.',
];
const ALL_UP = 'Three cards the right way up is the deck\'s way of winking at you.';
const SHY = 'Upside-down cards aren\'t bad news, just shy ones, so give them time.';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pick = (a, r) => a[Math.floor(r() * a.length)];
const fill = (t, o) => cap(t.replace(/\{(\w+)\}/g, (_, k) => o[k])).replace(/([.?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase());

/** cards: [[index, reversed], ×3] in order past, present, what's coming. Returns the reading as one paragraph. */
export function compose(cards, r = Math.random) {
  const lines = [];
  const parts = [[PAST, 'past'], [NOW, 'now'], [NEXT, 'next']];
  cards.forEach(([i, rev], k) => {
    const [templates, slot] = parts[k];
    const m = DECK[i][rev ? 'rev' : 'up'];
    const many = DECK[i].plural; // "the Lovers sit", "the Star sits"
    lines.push(fill(pick(templates, r), { C: cardRef(i, rev), x: m[slot], is: many ? 'are' : 'is', s: many ? '' : 's' }));
  });
  const w = cards.map(([i, rev]) => DECK[i][rev ? 'rev' : 'up'].w);
  const flipped = cards.filter(([, rev]) => rev).length;
  const roll = r();
  let close;
  if (flipped === 0 && roll < 0.3) close = ALL_UP;
  else if (flipped >= 2 && roll < 0.4) close = SHY;
  else if (roll < 0.75) close = fill(pick(THREAD, r), { w0: w[0], w1: w[1], w2: w[2] });
  else close = pick(WARM, r);
  lines.push(close);
  return lines.join(' ');
}
