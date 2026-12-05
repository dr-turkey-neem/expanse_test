# Wisp first · 5 Dec 2026

## What you can do now
Type a name and pick a color: you arrive as a wisp. **You ✎** (or the coin chip) opens your panel; the camera comes close, steps aside from the panel and your wisp turns to face you like a mirror. Every choice shows on you at once with a little pop, and everyone else in the block sees it too.

- **Wisp looks:** color (10), glow (Glowing = day 1, Soft, Radiant), trail (Comet = day 1, Stardust, Ribbon, Calm), eyes (Bright = day 1 with blinking, Happy with cheeks, Sleepy, Sparkly), on top (Nothing, Leaf, Tiny hat, Halo). The leaf and hat sway on a spring when you set off and settle when you stop. Float, lean and orbiting sparkles are unchanged.
- **Bodies:** Toy (50 coins) and Grown-up (150). Unlocking is a moment: the wisp swells, spins up, folds into a light, and the body grows out of it with a ring and a shower of sparkles. After that, switch forms any time from the panel (a shorter morph, both ways). Others see the morph.
- **Coins:** a coin chip in the HUD; **+50 coins** (dev) in the panel.
- **Emotes:** ✦ opens Bounce, Spin, Wave, Brighten (keys 1–4 on a keyboard). Others see them. Bodies wave with an arm; Brighten on a body is a shower of sparkles.

## What changed
- `src/people/wisp.js` (new): the wisp's choices (`WISP_LOOKS`, add an option there and it appears in the panel), builder, animation, world-space trails.
- `src/people/kinds.js`: forms, the morph, emotes, `removePerson` (frees GPU memory).
- `src/wallet.js` (new): **stand-in** wallet in localStorage. Interface: `balance()`, `owns(id)`, `buy(id, price)`, `earn(n, why)`, `onChange(fn)`. Replace with the server ledger keeping the same shape; ids are `body:toy`, `body:grownup` (land can use `land:tier1`…).
- `src/profile.js` (new): your name, color, form, looks; drops a body you don't own (day 1 profiles with "grown-up" arrive as wisps).
- `src/panel.js` (new) + `index.html`: the panel (side panel on desktop, sheet on phones), toast.
- `src/config.js`: `BODIES` prices, `WALLET`, `WISP` (glow levels, morph and emote timings), `CAMERA.panelZoom`.
- `src/net.js`: `hello` carries `look`; `emote` messages. Fixes a day 1 bug: a changed name or color never reached others (the hello used a copy).
- `server/index.js` (small, additive): keeps `look` (checked by shape only, so new options need no server change), relays `emote`, defaults to wisp.
- Dev only: `window.expanse` in the console (`you`, `others`, `me`).

## Checked
Desktop and phone size (375 × 812); new player arrives as a wisp; customize; a second browser (different origin, so a separate player) sees the same wisp, its looks and the morph; not-enough-coins message; unlock toy, reload keeps it, switch to wisp and back; emotes reach the other tab; no console errors; `npm run build` passes.

## Not yet / for later
- Coins are per browser and not real: nothing earns them except the dev button. The ledger belongs on the server (the building session owns storage).
- Accessories show on the wisp only, not on bodies.
- Ribbon and stardust read softly in the afternoon light; stronger in the evening. Tune in `trailWisp` once the style round settles the look.
- `.wrangler/state` is tracked by git (from day 1) and changes on every dev run; it should be gitignored.
- Not measured on a real phone.

## Design calls for Jose
- Placeholder prices: toy 50, grown-up 150 (land is 10 / 100 / 1000).
- Unlocking is one tap, no confirmation (spec: no "are you sure?").
