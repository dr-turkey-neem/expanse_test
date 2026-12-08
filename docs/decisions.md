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
- **2026-12-08** · Coins are real: the block's server keeps each player's balance and what they've bought (Durable Object storage, so it survives reloads and restarts) and refuses anything you can't afford, saying how many coins you're short. Earning, all in `src/config.js` (`COINS`):
  - **Hanging out:** within 10 m of someone else, +2 every 30 s, up to 30 an hour.
  - **Visitors:** someone else on your plot (or your open tiers) pays you +2 every 20 s, up to 20 per visitor an hour, whether or not you're online.
  - **Plaza places:** pay through `Block.pay(pid, amount, why)`; a tarot reading is 3.
  - Spending: tiers 10 / 100 / 1000 in order, bodies toy 50 / grown-up 150. The dev "+50 coins" button goes through the server too.
  - Why these numbers: in a 30-minute test with four people everyone opens tier 1 within a few minutes and whoever gets visited most can grow a toy body. Being social pays at most ~90 coins an hour, so tier 2 takes an evening and tier 3 stays aspirational. The caps keep friends from farming each other by standing still together.
  - Bodies bought with the old in-browser stand-in wallet don't carry over.
- **2026-12-08** · The fortune teller is built (`src/places/`, `server/fortune.js`). **One seat:** a small table in front of the tent; one person reads at a time and everyone nearby watches the cards dealt and turned. The server deals (three of the 22 major arcana, about a third upside down), relays and rate-limits; it keeps only who is in the seat, no readings. **XIII is called Transformation** on the card, as some modern decks do, so nothing reads ominous. Readings are written for this block (warm, a bit playful), four sentences stitched from per-card lines. **A finished reading pays 3 coins, once per player per 10 minutes,** through the coins ledger's `pay()` when it lands.
