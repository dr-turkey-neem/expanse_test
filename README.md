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

Every number worth tuning is in `src/config.js`.
