# Expanse test: prototype spec

A one-week prototype of the smallest piece of a shared world: **claim a plot, make it yours, grow it, and meet your neighbors.** Built for phone and desktop browsers, shared as a link.

Status: draft 4, 5 Dec 2026. Style board 01 picks folded in (see [decisions](decisions.md)).

---

## The first 10 minutes

1. **Open a link from a friend.** You land on the block, next to their plot, and see it from above like a model village. No sign-up: you type a name and pick a color, and you arrive as a wisp.
2. **Claim the free plot.** It's yours now, marked with your name. Your friend is right next door.
3. **Make your wisp yours.** Everyone starts as a wisp, a small floating glow. Pick its color, glow, trail and eyes. Later you can spend coins to grow a body.
4. **Build.** Draw a few walls, drop in a door and windows, paint the floor, place a sofa and a lamp. Everything snaps, bounces into place, and can be undone.
5. **Put up your shelf.** A catalog shelf in your home shows the experiences you picked. Your friend walks in and sees what you like.
6. **Meet in the middle.** Walk to the plaza: a fountain, benches, a fortune teller, a newsstand with the block's news, and the shop with posters of other experiences.
7. **Grow.** Hanging out and having visitors earns coins. Spend them on land (10 coins opens the first strip behind your plot) or on a body.

What you should feel: *this place is mine, my friends are right here, and I want to come back and add to it.*

---

## The block (the atomic unit)

```
   tiers 3 · 2 · 1 (plot 1 grows outward, away from the plaza)
        ┌──────────┬──────────┬──────────┐
        │  plot 1  │ edge 1-2 │  plot 2  │
        ├──────────┼──────────┼──────────┤
        │ edge 1-4 │  PLAZA   │ edge 2-3 │
        ├──────────┼──────────┼──────────┤
        │  plot 4  │ edge 3-4 │  plot 3  │
        └──────────┴──────────┴──────────┘
```

A block is a 3 × 3 grid of **32 m** cells: four plots in the corners, four shared edges between them, the plaza in the middle. One block holds four players and is about 100 m across. A plot is room for a house *and* a landscape around it: a garden, a pond, a small wood. For scale, the style board used 12 m cells; a 32 m plot is about seven times the land.

| Space | Who can visit | Who can build |
|---|---|---|
| **Your plot** | everyone | only you |
| **A shared edge** (e.g. 1-2) | everyone | only the two neighbors it touches |
| **The plaza** | everyone | nobody builds; it's designed. Players use what's there: seats, games, the shop |
| **Your expansion tiers** | everyone | only you, once bought |

**Rule on shared edges:** each piece belongs to whoever placed it. Only they can move or remove it.

**Expansion:** three tiers, each an L-shaped strip of land on your plot's two outer sides, away from the plaza. Widths: 8, 12 and 16 m, so a fully grown plot is 68 m on its outer sides. Prices for the prototype: **10, 100, 1000 coins**. The plaza and the edges never change size.

---

## Making it yours

**What you are: you start as a wisp and grow a body if you want one.** Your form grows the way your land does: by spending coins.

| Form | Moves by | How you get it |
|---|---|---|
| **Wisp** (a floating glow with a face) | drifting | everyone starts here; color, glow, trail and eyes are yours to choose |
| Toy (big head, short body) | waddling | unlock with coins |
| Grown-up (Sims proportions, slim or broad) | walking | unlock with coins |
| Ghost, lizard person, … | their own walk | later; the system is ready for them |

A body is a choice, never a requirement: a wisp is a full citizen. Once unlocked, you can switch between your forms any time. Within a body, variety comes from a few parts (hair, top, bottom, accessories) with free colors, not from many models.

**Plot building kit:**

| Group | Pieces | How it works |
|---|---|---|
| Landscape | grass, path, sand, water, flower beds; trees, bushes, rocks | paint the ground in cells; place nature as objects |
| Construction | walls, doors, windows, columns, fences, fountains | draw walls along grid lines; doors and windows snap into walls and cut an opening |
| Materials | plaster, brick, wood, stone (walls); planks, tiles, stone (floors) | swap the material on any wall or floor |
| Furniture | ~20 pieces: seating, tables, beds, lamps, plants, rugs, shelves | place, rotate, stack, recolor |
| Personal catalog | a shelf, poster wall or arcade cabinet | you choose which experiences it shows; visitors open them from there |

**Building should feel effortless.** The rules for every tool:

- **One button in, one button out.** *Build* opens a tray along the bottom with a few big tabs: Land, Build, Furnish, Nature, Catalog. No nested menus.
- **Direct.** Drag a piece from the tray onto the world, or tap it and tap where it goes. It appears under your finger as a see-through preview and drops in with a bounce.
- **Walls draw like a pen.** Drag along the grid to draw a wall; doors and windows dragged onto a wall snap into it and cut their opening.
- **Tap to edit.** Tap anything you own: it lifts slightly and shows a rotate ring plus a small row of choices (colors, material, copy, remove). Nothing more.
- **Paint by brushing.** Pick grass, path, water or a wall material and brush across the ground or walls.
- **Snaps you don't think about.** Pieces snap to a 0.5 m grid and 45° turns; long-press or hold Alt to place freely.
- **You can see where you can build.** In build mode your land glows softly and other people's land dims. You never get an error message, only a piece that won't drop there.
- **Undo and redo are always on screen.** No "are you sure?" dialogs anywhere.
- **The camera helps.** Entering build mode glides to a closer, steeper view of your plot.

**Wall cutaway:** when you zoom in, roofs lift off and the walls facing the camera drop low, so you can always see inside (as in The Sims). Already working on the style board.

---

## Places to do things

The plaza and the shared edges aren't only for games. They hold **places with one thing to do**, each small enough to understand at a glance:

| Place | What you do | Where |
|---|---|---|
| **Fortune teller** (first to build) | draw three tarot cards and get a short reading; others can watch | plaza |
| **Newsstand** | read the block's own paper: who moved in, who built what, who opened new land. Real headlines can come later | plaza |
| **Little library / reading corner** | sit, read a short piece, leave a note or a recommendation for the next reader | a piece neighbors can place on their shared edge |
| **The shop** | posters of other experiences (a mock storefront); walk up to one to see what it is | plaza |
| **A game** | one minigame for 2–4 people that needs no instructions: kick a ball, fish, or tag | plaza |

The plaza stays designed, not built by players, but shared edges can host these places too: the reading corner is the first piece of that kind.

---

## Coins

Prototype rules, kept deliberately simple. All numbers live in one tuning file.

- **Visitors:** someone spends time in your plot → you earn coins.
- **Hanging out:** time spent near other players earns a trickle.
- **Plaza places:** a finished game round or a tarot reading pays a little.

Coins are spent on **land** (the three tiers) and **bodies**. No votes or entry fees in this prototype: an entry fee taxes the very thing we want (visiting), and votes are easy to farm among friends. For testing there's a dev button that gives coins.

---

## How it should feel

Interactions need to be sweet. The details that make it so, each tunable in one place:

- **Placing:** a see-through preview that snaps to the grid, a small bounce and a soft sound on landing, undo for everything.
- **Moving:** tap or click to walk, hold or double-tap to jog (the plots are big now); the character accelerates and turns smoothly; the camera follows with easing.
- **Touch:** one finger taps and drags, two fingers pinch to zoom and twist to turn.
- **Camera:** three zoom levels with a smooth glide between them. **Close** (The Sims) for editing; **Plot** to see your whole plot; **Block** (SimCity) to see the block and your neighbors.
- **Selection:** hover outline, objects lift slightly when picked up.

---

## Look

**Not settled.** Day 1 used style board look C (soft-realistic, golden warmth); in the game it reads as too generic. Style round 2 explores more distinctive art directions, starting from what already works: the wisps. Until then the rules below stand.

Soft-realistic, between The Sims and SimCity, with the **warmth and rich color of style board look C (golden hour)**.

- **Times of day:** two or three, all keeping that warmth: a soft warm morning, the golden afternoon, and an evening with the lamps lit. They follow the player's own clock, so someone visiting after work arrives in the evening. A switch lets us flip between them for testing.
- **Miniature blur:** a little less than "light" on the board, and only when zoomed out.
- **Long shadows** are the risk of golden light while editing: the afternoon sun stays a bit higher than on the board, and the close-up view softens shadows.

Assets for the prototype: shapes and materials made in code, plus free (CC0) material and model sets where they fit the chosen look.

---

## Tech

- **Three.js + Vite**, plain JavaScript. Runs in any modern browser on phone and desktop.
- **Multiplayer: Cloudflare Durable Objects** (through PartyKit / PartyServer), free plan. **One block = one room**: it holds who's there, every placed piece and every plot's owner, and keeps them between visits. No server to rent. Needs a free Cloudflare account, which you create.
- **No accounts:** a name, a link, and a key kept in the browser so you're the same person next time.
- **Hosting:** a normal link (Cloudflare Pages, free). Not Jam: Jam pages can't reach other hosts, which multiplayer needs.
- **Quality levels:** phones get lower resolution, no corner shading and smaller shadows, chosen automatically.

---

## The week

| Day | Done when |
|---|---|
| 1 | The block exists; you walk in it on phone and desktop; two browsers see each other move |
| 2 | Claim a plot; place, rotate and remove furniture; it's still there after a reload |
| 3 | Walls, doors, windows, floors, ground paint, materials; the cutaway works |
| 4 | Wisp customization and body unlocks; the personal catalog shelf; shared-edge rules |
| 5 | Plaza: the shop and the fortune teller; coins; tier 1–3 expansion |
| 6–7 | Times of day, sounds, feel tuning, the reading corner, a friends-and-family test |

If time runs short, cut from the bottom: the reading corner, then the second plaza place, then the third kind, then sounds. Never cut multiplayer or saving: without them we're not testing the idea.

**Done means:** you send a link; four people end up in one block; each claims a plot, builds something, opens tier 1 and meets the others in the plaza; it's all still there the next day.

---

## Not in this prototype

- Agents living in empty plots (the next step if there's time; also the answer for blocks with fewer than four friends)
- More than one block, and blocks joining into a city (later: when two players' expansions meet, the border becomes a new shared edge)
- Votes, entry fees, trading
- Raising and lowering terrain; multi-storey houses
- Real catalog content behind the posters and shelves
- Real-world headlines on the newsstand
- Ghosts, lizard people and other kinds beyond the first three

---

## Open decisions

None right now.
