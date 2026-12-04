# Expanse test: prototype spec

A one-week prototype of the smallest piece of a shared world: **claim a plot, make it yours, grow it, and meet your neighbors.** Built for phone and desktop browsers, shared as a link.

Status: draft 1, 4 Dec 2026. The look waits on [style board 01](../boards/style-01/).

---

## The first 10 minutes

1. **Open a link from a friend.** You land on the block, next to their plot, and see it from above like a model village. No sign-up: you type a name and pick a body.
2. **Claim the free plot.** It's yours now, marked with your name. Your friend is right next door.
3. **Dress yourself.** Pick one of 2–3 body shapes, then hair, clothes and colors.
4. **Build.** Draw a few walls, drop in a door and windows, paint the floor, place a sofa and a lamp. Everything snaps, bounces into place, and can be undone.
5. **Put up your shelf.** A catalog shelf in your home shows the experiences you picked. Your friend walks in and sees what you like.
6. **Meet in the middle.** Walk to the plaza: a fountain, benches, a small game you can play together, and the shop with posters of other experiences.
7. **Grow.** Hanging out and having visitors earns coins. At 10 coins you open the first strip of land behind your plot.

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

A block is a 3 × 3 grid of 12 m cells: four plots in the corners, four shared edges between them, the plaza in the middle. One block holds four players.

| Space | Who can visit | Who can build |
|---|---|---|
| **Your plot** | everyone | only you |
| **A shared edge** (e.g. 1-2) | everyone | only the two neighbors it touches |
| **The plaza** | everyone | nobody builds; it's designed. Players use what's there: seats, games, the shop |
| **Your expansion tiers** | everyone | only you, once bought |

**Rule on shared edges:** each piece belongs to whoever placed it. Only they can move or remove it.

**Expansion:** three tiers, each an L-shaped strip of land on your plot's two outer sides, away from the plaza. Prices for the prototype: **10, 100, 1000 coins**. The plaza and the edges never change size.

---

## Making it yours

**Avatar:** 2–3 body shapes on one shared skeleton, plus hair, top, bottom, shoes, and free colors for each. Variety comes from combining a few parts, not from many models.

**Plot building kit:**

| Group | Pieces | How it works |
|---|---|---|
| Landscape | grass, path, sand, water, flower beds; trees, bushes, rocks | paint the ground in cells; place nature as objects |
| Construction | walls, doors, windows, columns, fences, fountains | draw walls along grid lines; doors and windows snap into walls and cut an opening |
| Materials | plaster, brick, wood, stone (walls); planks, tiles, stone (floors) | swap the material on any wall or floor |
| Furniture | ~20 pieces: seating, tables, beds, lamps, plants, rugs, shelves | place, rotate, stack, recolor |
| Personal catalog | a shelf, poster wall or arcade cabinet | you choose which experiences it shows; visitors open them from there |

**Wall cutaway:** when you zoom in, roofs lift off and the walls facing the camera drop low, so you can always see inside (as in The Sims). Already working on the style board.

---

## The plaza

- **A third place:** fountain, benches, trees, lamps. Somewhere to stand around and talk.
- **One or two minigames** that work with 2–4 people and need no instructions. Candidates: kick a ball around, a fishing spot, simple tag.
- **The shop:** a building with posters of other experiences (a mock storefront for the prototype). Walking up to a poster shows what it is.

---

## Coins

Prototype rules, kept deliberately simple. All numbers live in one tuning file.

- **Visitors:** someone spends time in your plot → you earn coins.
- **Hanging out:** time spent near other players earns a trickle.
- **Plaza games:** a finished round pays everyone who played.

No votes or entry fees in this prototype: an entry fee taxes the very thing we want (visiting), and votes are easy to farm among friends. For testing there's a dev button that gives coins.

---

## How it should feel

Interactions need to be sweet. The details that make it so, each tunable in one place:

- **Placing:** a see-through preview that snaps to the grid, a small bounce and a soft sound on landing, undo for everything.
- **Moving:** tap or click to walk; the character accelerates and turns smoothly; the camera follows with easing.
- **Touch:** one finger taps and drags, two fingers pinch to zoom and twist to turn.
- **Camera:** two zoom levels with a smooth glide between them. **Close** (The Sims) for editing and visiting; **Far** (SimCity) to see the block and your neighbors.
- **Selection:** hover outline, objects lift slightly when picked up.

---

## Look

Soft-realistic, between The Sims and SimCity: realistic materials and soft light, slightly stylized people, a light miniature feel when zoomed out. Three directions are on **style board 01**; your picks there set the look.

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
| 4 | Avatar customization; the personal catalog shelf; shared-edge rules |
| 5 | Plaza: the shop and one minigame; coins; tier 1–3 expansion |
| 6–7 | The chosen look, sounds, feel tuning, a friends-and-family test |

If time runs short, cut from the bottom: the second minigame, then the tier 3 land, then sounds. Never cut multiplayer or saving: without them we're not testing the idea.

**Done means:** you send a link; four people end up in one block; each claims a plot, builds something, opens tier 1 and meets the others in the plaza; it's all still there the next day.

---

## Not in this prototype

- Agents living in empty plots (the next step if there's time; also the answer for blocks with fewer than four friends)
- More than one block, and blocks joining into a city (later: when two players' expansions meet, the border becomes a new shared edge)
- Votes, entry fees, trading
- Raising and lowering terrain; multi-storey houses
- Real catalog content behind the posters and shelves

---

## Open decisions

1. **The look:** your picks on style board 01.
2. **The first plaza minigame:** ball, fishing or tag?
3. **Cloudflare account:** create a free one when we reach day 1's multiplayer.
