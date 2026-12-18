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

All content lives in content collections (`src/content.config.ts`, shapes in `src/lib/schemas.ts`). Without
WordPress it comes from `src/content/local/`:

- `products.json`: cushions. Prices in pence; `sold` takes one off sale; `order` is grid order. The first photo is
  the grid photo and the second appears on hover. Keep `slug` the same once a page has been shared.
- `pages.json`: text for Story, Contact, Shop, Terms and Privacy, as paragraphs, headings and lists. Story takes
  exactly four photos (pairs after paragraphs one and three), Contact one.
- `slides.json`: the home slideshow, in order.

Photo paths are relative to the JSON file. The build stops with a clear message if an entry is wrong.

**Add photos:** put full-size cushion files in `raw/cushions/` named like `14-1.png` (cushion 14, first photo), or
as exported from Figma (`14.First 1.png`), and shoot photos in `raw/photos/`, then run `npm run photos`. Shoot
photos keep their file name, so `7619.jpg` becomes `7619.webp`. `raw/` is not committed.

On a cushion's page photos run two to a row: product photos, then upright shoot photos, then landscapes at full width.
Clicking a photo enlarges it.

## Tune the feel

- Colour fade: `--checkpoint` in `src/styles/global.css`, timings at the top of `src/scripts/background.ts`
- Slideshow pace: `LOGO_ALONE` (logo by itself at the start), `PHOTO` (plain photo), `MARKED` (light logo on the photo), `FADE_OUT` (photo and light logo leaving) in `src/scripts/slideshow.ts`; the fade lengths match in `src/pages/index.astro`
