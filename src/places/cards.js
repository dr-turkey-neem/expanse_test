// The 22 major arcana and what they say here: warm, a bit playful, never ominous.
// For each card, upright and reversed (upside down): a keyword, then one line each for
// the past, the present and what's coming. The reading (reading.js) stitches three together.
//
// `core` is the card's name inside a sentence; `the` says whether it takes "the" there; `plural` for "the Lovers are".
// XIII is called Transformation here (as some modern decks do): the card means change, so the name says so.

export const DECK = [
  { numeral: '0', name: 'The Fool', core: 'Fool', the: true,
    up: { w: 'a leap', past: 'you jumped in before you were sure, and it worked out', now: 'something new wants a yes before you\'ve read the manual', next: 'a small, happy leap is on its way, so pack light' },
    rev: { w: 'a pause at the edge', past: 'you held back at the edge for a while, and that was wise', now: 'you\'re at the edge, toes wiggling, not quite ready, and that\'s fine', next: 'soon the edge will feel less like a cliff and more like a step' } },
  { numeral: 'I', name: 'The Magician', core: 'Magician', the: true,
    up: { w: 'a bit of your own magic', past: 'you had what you needed and you used it well', now: 'your tools are on the table and your hands know what to do', next: 'something you make is about to turn out better than planned' },
    rev: { w: 'hidden tricks', past: 'a few of your talents stayed in the drawer', now: 'you have more up your sleeve than you\'re letting on', next: 'a skill you forgot about is coming back to help' } },
  { numeral: 'II', name: 'The High Priestess', core: 'High Priestess', the: true,
    up: { w: 'quiet knowing', past: 'a hunch you followed turned out to be right', now: 'you already know the answer; it\'s just whispering', next: 'a quiet moment is going to tell you something big' },
    rev: { w: 'a muffled hunch', past: 'you talked over your gut once or twice', now: 'your inner voice is there, just turned down low', next: 'it\'s about to get easier to hear yourself think' } },
  { numeral: 'III', name: 'The Empress', core: 'Empress', the: true,
    up: { w: 'a garden in bloom', past: 'you grew something lovely, maybe without noticing', now: 'things around you are blooming, so keep watering them', next: 'a season of good things growing is on its way' },
    rev: { w: 'some looking-after', past: 'you gave lots of care and kept a little too little for yourself', now: 'your garden needs you to rest, not to plant more', next: 'a bit of looking after yourself will make everything grow' } },
  { numeral: 'IV', name: 'The Emperor', core: 'Emperor', the: true,
    up: { w: 'solid ground', past: 'you built solid ground to stand on', now: 'a little order and a plan will go a long way', next: 'you\'ll get to be the steady one, and you\'ll like it' },
    rev: { w: 'a looser grip', past: 'you held the reins a touch tight', now: 'not everything needs a rule today', next: 'letting go of one small thing will feel great' } },
  { numeral: 'V', name: 'The Hierophant', core: 'Hierophant', the: true,
    up: { w: 'good teachers', past: 'someone showed you the ropes, and it stuck', now: 'the tried-and-true way is the right way this time', next: 'a mentor or an old tradition is about to come in handy' },
    rev: { w: 'your own way', past: 'you colored outside the lines and learned from it', now: 'the rulebook is more of a suggestion today', next: 'you\'re about to invent your own way of doing something' } },
  { numeral: 'VI', name: 'The Lovers', core: 'Lovers', the: true, plural: true,
    up: { w: 'a good match', past: 'a connection shaped you more than you know', now: 'a choice of the heart is in front of you, and it\'s a sweet one', next: 'two things (or two people) are about to click' },
    rev: { w: 'mixed signals', past: 'you and someone were humming different tunes', now: 'your head and your heart want different snacks', next: 'one honest chat will get everyone back in step' } },
  { numeral: 'VII', name: 'The Chariot', core: 'Chariot', the: true,
    up: { w: 'momentum', past: 'you pushed forward and got somewhere real', now: 'you\'ve got the reins, so pick a direction and go', next: 'a win from steady effort is rolling your way' },
    rev: { w: 'spinning wheels', past: 'you raced around a bit without a map', now: 'point the cart before you push it', next: 'the road clears as soon as you choose one place to go' } },
  { numeral: 'VIII', name: 'Strength', core: 'Strength', the: false,
    up: { w: 'gentle courage', past: 'you were braver than you felt', now: 'softness is your strongest move right now', next: 'you\'re about to tame something that only looked scary' },
    rev: { w: 'a sleepy courage', past: 'you doubted your own strength for a stretch', now: 'your courage is napping, not gone', next: 'your nerve is coming back, a little at a time' } },
  { numeral: 'IX', name: 'The Hermit', core: 'Hermit', the: true,
    up: { w: 'a quiet light', past: 'some time on your own taught you a lot', now: 'a little quiet will make things clear', next: 'you\'ll find an answer on a slow walk' },
    rev: { w: 'good company', past: 'you kept to yourself maybe a touch too long', now: 'your lantern is lit, so go and share it', next: 'company is about to feel really good again' } },
  { numeral: 'X', name: 'Wheel of Fortune', core: 'Wheel of Fortune', the: true,
    up: { w: 'a lucky turn', past: 'a lucky turn set you on this path', now: 'the wheel is moving, and it\'s moving your way', next: 'a happy coincidence is spinning closer' },
    rev: { w: 'a slow spin', past: 'luck took a little detour', now: 'the wheel is only slow today; it\'s still turning', next: 'things are about to turn back in your favor' } },
  { numeral: 'XI', name: 'Justice', core: 'Justice', the: false,
    up: { w: 'fairness', past: 'you made a fair call and it held up', now: 'an honest look will balance things out', next: 'what you\'ve given is about to come back to you' },
    rev: { w: 'a tilted scale', past: 'something felt a bit unfair, and you carried it well', now: 'be as fair to yourself as you are to everyone else', next: 'the scales are about to even out' } },
  { numeral: 'XII', name: 'The Hanged Man', core: 'Hanged Man', the: true,
    up: { w: 'a new angle', past: 'you waited, and the waiting paid off', now: 'hang loose and look at it upside down', next: 'a fresh point of view is about to flip things nicely' },
    rev: { w: 'a way out of limbo', past: 'you were stuck in limbo for a while', now: 'you\'ve waited enough, so wiggle free', next: 'you\'re about to stop waiting and start moving' } },
  { numeral: 'XIII', name: 'Transformation', core: 'Transformation', the: false,
    up: { w: 'a fresh chapter', past: 'something ended and made room for you', now: 'a chapter is closing so a better one can start', next: 'a big, good change is about to turn the page' },
    rev: { w: 'a slow goodbye', past: 'you held on to something past its season', now: 'letting one old thing go will feel lighter than you think', next: 'change is coming gently, at your own pace' } },
  { numeral: 'XIV', name: 'Temperance', core: 'Temperance', the: false,
    up: { w: 'balance', past: 'you found a middle path that worked', now: 'mix a little of this with a little of that', next: 'a calm, well-balanced stretch is on its way' },
    rev: { w: 'too much of one thing', past: 'you poured a bit too much into one cup', now: 'something wants evening out, so go easy', next: 'you\'re about to find your balance again' } },
  { numeral: 'XV', name: 'The Devil', core: 'Devil', the: true,
    up: { w: 'a little temptation', past: 'you got hooked on something, just a little', now: 'something tempting has your attention, and you know it', next: 'a cheeky treat is in your future, so enjoy it' },
    rev: { w: 'a habit shaken off', past: 'you shook off a habit, which deserves a cookie', now: 'that chain is much looser than it looks', next: 'you\'re about to drop something that\'s been weighing on you' } },
  { numeral: 'XVI', name: 'The Tower', core: 'Tower', the: true,
    up: { w: 'a shake-up', past: 'a surprise shook things up and cleared the air', now: 'something wobbly is ready to come down so you can build better', next: 'a surprise will knock loose exactly what needed loosening' },
    rev: { w: 'a storm that passed you by', past: 'you sidestepped a mess, nicely done', now: 'a small shake now saves a big one later', next: 'a storm passes overhead and leaves fresh air behind' } },
  { numeral: 'XVII', name: 'The Star', core: 'Star', the: true,
    up: { w: 'hope', past: 'you kept hoping, and it carried you', now: 'you\'re on the right track, so let yourself shine', next: 'a wish you made is quietly getting closer' },
    rev: { w: 'a sparkle needing polish', past: 'your sparkle dimmed for a bit', now: 'your light is on; it just wants a polish', next: 'hope is coming back, brighter than before' } },
  { numeral: 'XVIII', name: 'The Moon', core: 'Moon', the: true,
    up: { w: 'dreams', past: 'a daydream nudged you here', now: 'not everything is clear yet, and that\'s okay; trust your feet', next: 'your imagination is about to lead somewhere wonderful' },
    rev: { w: 'a lifting fog', past: 'you wandered through some foggy days', now: 'the fog is thinning and you can see the path', next: 'something confusing is about to make perfect sense' } },
  { numeral: 'XIX', name: 'The Sun', core: 'Sun', the: true,
    up: { w: 'joy', past: 'a sunny stretch gave you warmth to spare', now: 'this is a good time, so soak it up', next: 'a bright, warm, very good day is coming' },
    rev: { w: 'a sun behind a cloud', past: 'your good mood hid behind a cloud now and then', now: 'the sun is still there, just playing hide and seek', next: 'the clouds are about to part' } },
  { numeral: 'XX', name: 'Judgement', core: 'Judgement', the: false,
    up: { w: 'a calling', past: 'you answered a call you weren\'t sure you heard', now: 'something is calling you to wake up and say yes', next: 'a second chance is coming, and you\'ll take it' },
    rev: { w: 'kindness to yourself', past: 'you were your own toughest critic', now: 'be kinder to yourself than any judge would be', next: 'a little self-forgiveness is coming, and it\'ll feel great' } },
  { numeral: 'XXI', name: 'The World', core: 'World', the: true,
    up: { w: 'a full circle', past: 'you finished something, and it was a big deal', now: 'a circle is closing, so take a bow', next: 'a finish line is coming, with cake at the end' },
    rev: { w: 'a nearly finished thing', past: 'you left something nearly finished', now: 'you\'re one small step from done', next: 'the last loose end is about to tie itself up' } },
];

/** The card's name inside a sentence: "the Star", "the upside-down Star", "upside-down Strength". */
export function cardRef(i, rev) {
  const d = DECK[i];
  const core = rev ? `upside-down ${d.core}` : d.core;
  return d.the ? `the ${core}` : core;
}
