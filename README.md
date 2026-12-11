# Expanse test

A one-week browser prototype: claim a plot, make it yours, grow it, meet your neighbors.

- **Spec:** [docs/spec.md](docs/spec.md)
- **Day by day:** [docs/handoffs/](docs/handoffs/)
- **Style board 01:** `boards/style-01/`: one live scene in three looks; pick and copy your choices.

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints. The style board is at `/boards/style-01/`.

`npm run dev` runs the page and the block's server (a Cloudflare Durable Object) together. Open two tabs to see two people.

The catalog's Elemental Canvas link comes from `VITE_ELEMENTAL_CANVAS_URL` in `.env.local` (git-ignored, never committed); without it the card says "Coming soon".

## Put it online

Once: `npx wrangler login` (opens Cloudflare in your browser). Then:

```bash
npm run deploy
```

## Starting a block over

Open **`/host`** (https://expanse-test.expanse-test.workers.dev/host) and paste the key from `.env.local` once. It's kept in that browser only and never shown again in full. Then pick a block and tap **Reset to empty** or **Reset with the showcase**; it asks "Are you sure? Everyone in test-block starts over" first. A reset wipes plots, pieces, painted ground, coins, game scores and the fortune teller's seat; neighbors start fresh. Anyone with the block open gets the fresh block on the spot, no reload.

In a browser that holds the key, the game's **You ✎** panel also has a small **Host** section at the bottom with the same two buttons, for the block you're in. Nobody else sees it, and the server checks the key on every reset anyway. **Forget** on `/host` takes the key out of that browser.

The showcase puts one finished example on plot 2, looked after by Wren the neighbor: a castle with a round tower, a six-storey glass tower with a roof terrace, a timber house with a pond and stone lanterns, a catalog shelf. The other three plots stay free. Plot 2 is free to claim too, and whoever claims it gets all of it. What goes where is in `server/showcase.js`.

One reset per block every 10 seconds. After a wrong key, that address waits 10 seconds before trying again.

The reset key, set once:

1. Make up a long random key and put it in `.env.local` (git-ignored, never committed) as a line `RESET_KEY=…`. For example, `openssl rand -hex 24` prints one.
2. Give the live Worker the same value: run `npx wrangler secret put RESET_KEY` and paste the key when it asks.

Without the secret the live server refuses every reset. The dev server reads `RESET_KEY` from `.env.local` by itself, so `/host` on your dev server works with the same key.

For scripting, the same reset is a command (it reads the key from `.env.local`):

```bash
npm run reset -- demo --showcase       # the block at ?block=demo, with the showcase; leave out the block for test-block
```

Add `--local` to reset on your dev server instead of the live one. The script talks to `https://expanse-test.expanse-test.workers.dev`, or to `EXPANSE_URL` if you set it (`EXPANSE_DEV_URL` for `--local`).

Every number worth tuning is in `src/config.js`.
