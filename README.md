# Ow. En.

Prototype showcase and shop for Ow. En. Static Astro site; checkout is a stand-in for Stripe.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321/ow-en-co-uk/
npm test           # data and basket rules
npm run test:e2e   # real browser (first time: npx playwright install chromium)
```

Pushing to `main` publishes to GitHub Pages.

## Edit the shop

Cushions live in `src/data/products.json`. Prices are in pence. Set `status` to `sold` to take one off sale.
The first photo listed is the grid photo and the second
appears on hover. Keep `slug` the same once a page has been shared. The build stops with a clear message if an entry is wrong.

**Add cushion photos:** put full-size files in `raw/cushions/` named like `14-1.png` (cushion 14, first photo),
or as exported from Figma (`14.First 1.png`), then run `npm run photos`. New cushions are added to
`products.json` with stand-in details; existing details are kept. `raw/` is not committed.

**Home slideshow:** put photos in `raw/photos/`, run `npm run photos`, then add a line to `src/data/slides.ts`.

## Tune the feel

- Colour fade: `--checkpoint` in `src/styles/global.css`, timings at the top of `src/scripts/background.ts`
- Slideshow pace: `HOLD` in `src/scripts/slideshow.ts`
