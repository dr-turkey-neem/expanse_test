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

`npm run reset` wipes a block on the live server: plots, pieces, painted ground, coins, game scores, the fortune teller's seat. Neighbors start fresh. Anyone with the block open gets the fresh block on the spot, no reload.

```bash
npm run reset                          # test-block, the block everyone joins
npm run reset -- demo                  # the block at ?block=demo
npm run reset -- demo --showcase       # …and lay out the showcase plot
npm run reset -- demo --local          # on your dev server (npm run dev -- --port 5201), not the live one
```

`--showcase` puts one finished example on plot 2, looked after by Wren the neighbor: a castle with a round tower, a six-storey glass tower with a roof terrace, a timber house with a pond and stone lanterns, a catalog shelf. The other three plots stay free. Plot 2 is free to claim too, and whoever claims it gets all of it. What goes where is in `server/showcase.js`.

It needs a reset key, set once:

1. Make up a long random key and put it in `.env.local` (git-ignored, never committed) as a line `RESET_KEY=…`. For example, `openssl rand -hex 24` prints one.
2. Give the live Worker the same value: run `npx wrangler secret put RESET_KEY` and paste the key when it asks.

Without the secret the live server refuses every reset. The dev server reads `RESET_KEY` from `.env.local` by itself. The script talks to `https://expanse-test.expanse-test.workers.dev`, or to `EXPANSE_URL` if you set it (`EXPANSE_DEV_URL` for `--local`).

Every number worth tuning is in `src/config.js`.
