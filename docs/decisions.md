# Decisions

Dated log. Add a line whenever the spec changes.

- **2026-12-04** · Own repo, separate from Elemental Canvas. Top-down third person (The Sims / Club Penguin). Three.js + Vite; Cloudflare Durable Objects (free) for multiplayer, one block per room. Friends only in the prototype; agents later.
- **2026-12-04** · Expansion: three tiers outward from each plot, away from the plaza. Plaza: a third place, small activities, a mock storefront. Each player also has a personal catalog in their plot.
- **2026-12-05** · Style board 01 picks:
  - **Look:** C (golden hour) feels most alive. Keep its warmth and rich color across two or three times of day (morning, golden afternoon, lit evening).
  - **People:** not only humans. Several *kinds* with their own bodies: grown-up, toy, wisp to start; ghost, lizard people and others later.
  - **Miniature blur:** a little less than "light"; never off.
  - **Scale:** much larger, with room for landscapes and building. Cells go from 12 m to 32 m.
  - **Shared areas:** not only games. Places with one thing to do: fortune teller (tarot), newsstand (the block's own news), little library / reading corner.
- **2026-12-05** · The fortune teller is the first plaza place. Building tools must be seamless and intuitive (rules in the spec, "Making it yours"). Cloudflare account created.
- **2026-12-05** · Everyone starts as a wisp (Jose loves how they look and move) and can grow a body over time by spending coins, as with land. Coins buy land and bodies.
- **2026-12-05** · Style isn't settled: day 1's look reads as too generic. Style round 2 explores distinctive art directions on a new board.
- **2026-12-05** · Work runs in parallel build sessions (building; wisp and bodies; style round 2), each on its own branch with a PR; the first thread coordinates, merges need Jose's OK. The fortune teller follows in the next wave. Sessions go easy on the laptop: one dev server each, on its own port, stopped when done.
- **2026-12-08** · Style board 02 picks: **C · Felt and clay**, open to other craft materials within its rules (cardboard, knit, painted wood, paper, stickers), so plots can differ while the block stays one world. Wisps' light: **the world answers** (plants and surfaces brighten as a wisp passes). Evening: **golden dusk**. The spec's "Look" section is rewritten to match.
- **2026-12-08** · Felt and clay in the game (board 02's C ported, not redrawn). What was chosen along the way:
  - **Times:** the board's morning and dusk as they are; the afternoon sits between them with the sun kept fairly high (long shadows hide your build). The evening button now says **Dusk**; its key stays `evening`, so saved choices and the clock still work. Dusk fog starts closer than the board's, scaled to the game: the golden haze is the dusk.
  - **Ground:** felt patchwork lawns on the plots, a little more meadow-colored on the shared edges so plots read as plots; a felt plaza and felt paths, as on the board (pressed clay tiles looked like real paving). The shop is cardboard, the tent felt, the kiosk painted wood, the rope knitted.
  - **Craft families** (`src/world/craft.js`): felt, stitched felt, clay, clay tiles, toy wood, painted wood, cardboard, knitted wool, paper, cork. Each is a relief texture that multiplies any color, so every craft works in every color. Walls come in seven crafts; the old keys keep their place (plaster → clay, brick → cardboard, wood → painted wood, stone → cork) and felt, knitted and paper are new. Floors add cork, felt and cardboard. Every piece type has its own craft (sofa felt, armchair knitted, bookshelf cardboard, coffee table cork…). Choosing a craft per piece would need a new field the server stores: not now.
  - **New wall and floor codes need the server deployed with this change** (an old server keeps unknown wall crafts as clay and drops unknown floor codes), and an old page can't draw the new floors. Ship clients and server together, as with any catalog change.
  - **The world answers** (`src/world/lightfx.js`): every wisp, yours or anyone's, drops a fading trail point now and then into one shared ring of 24. Lawns, hedges, leaves and flowers near a point brighten (a little in that wisp's color) and lean and sway, then settle over about three seconds. A box around the live points lets everything else skip the work. Nothing is allocated per frame.
  - **Small lights:** the six wisps nearest to where you look and the nearest lamps light what's around them (twelve at most, six on phones), with no real lights. Lamps you build light up at dusk too.
  - **Wisps** are balls of glowing wool (felt fibers in the glow) with glossy bead eyes and a soft aura that grows at dusk. Glow, trail, eyes, hats, colors and the morph into bodies work as before.
  - **Phone quality** drops the bump maps, the ground's color wash and the film grain, and filters textures less sharply. Wisp light and the world answering stay on.
  - **Performance** (MacBook Air, same scene and camera, 40 frames timed on the GPU): desktop quality is the same as before (Block 7.8 ms, Plot 6.4–7.0 ms) with the same or fewer draws (Block ~530 vs ~545) and ~5% fewer triangles. Phone quality is within about 0.1 ms of before (Block ~1.45 vs 1.33 ms, Plot ~0.92 vs 0.88 ms; run-to-run noise is about ±0.07 ms) with the same draws.
  - In `npm run dev` only, `window.__game` holds the renderer, scene, camera, look and players, for checking draws and frame time by hand.
