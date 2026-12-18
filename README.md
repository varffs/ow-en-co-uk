# Ow. En.

Showcase and shop for Ow. En. Astro site served by a Cloudflare Worker: pages are prerendered, `src/pages/api/*`
run on request against a D1 stock database. Design: `docs/superpowers/specs/2026-12-18-owen-live-shop-design.md`.

## Run it

```bash
npm install
npm run db:local   # create the local stock database (.cloudflare/state)
npm run dev        # http://localhost:4321/
npm test           # content, basket and layout rules
npm run test:e2e   # real browser against the built Worker (first time: npx playwright install chromium)
```

Pushing to `main` runs `.github/workflows/deploy-cloudflare.yml`: tests, build, database migrations, deploy.

## Setting up Cloudflare

Once, on the client's Cloudflare account (Patrick is a member). The `cf` CLI replaces Wrangler.

1. `npx cf auth login`, choose the client's account.
2. `npx cf d1 create owen-stock` and note the database id.
3. In the dashboard, create an API token for that account with: Workers Scripts Edit, D1 Edit,
   Account Settings Read. Nothing else.
4. In GitHub (repo settings):
   - secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `OWEN_D1_ID`, `SYNC_SECRET` (any long random string);
   - variables `SITE_URL` (the `workers.dev` address until the domain moves, e.g.
     `https://owen-shop.<account>.workers.dev`), `WP_URL` (WordPress's address), `SHIPPING_RATES`,
     `SHIPPING_COUNTRIES` (see Stripe below).
5. Re-run the workflow. The site appears at the `workers.dev` address; `/api/health/` should say `"db":true`.
6. Secrets on the Worker, each with `npx cf workers secrets update <NAME>`:
   - `SYNC_SECRET`: the same string as in GitHub;
   - `WP_SOLD_USER`, `WP_SOLD_PASSWORD`: the WordPress shop user and its application password
     (`wordpress/owen-cms/README.md`);
   - `GITHUB_TOKEN`: a fine-grained token for this repository with only Actions: Read and write, so the shop can
     start the deploy workflow after a sale (it can't change code);
   - `STRIPE_KEY`, `STRIPE_WEBHOOK_SECRET`: see Stripe below.

## How content and sales move

- Saving in WordPress asks GitHub to rebuild (about two minutes later); the build reads WordPress
  (`src/loaders/`), deploys, then `scripts/sync-stock.mjs` puts back on sale anything unticked in WordPress.
- A sale ticks Sold in WordPress and asks for a rebuild. If WordPress is down, the sale still stands (the stock
  database decides) and the Worker retries every 15 minutes (`src/worker.ts`).
- Without `WP_URL`, builds use `src/content/local/` (as the tests do).

Until step 4 is done the workflow builds and tests but does not deploy. The GitHub Pages prototype stays up at
its last version until go-live.

## Setting up Stripe

The client's own Stripe account. Develop and test in a Stripe sandbox; live keys only go on the live Worker.

1. Payment methods (dashboard, Settings > Payments): cards, Apple Pay and Google Pay only. Switch off anything
   that pays later, such as bank debits: a payment must not arrive after its 30-minute checkout has closed.
2. Shipping rates (Product catalogue > Shipping rates): one per region. Put their ids, comma separated, in the
   GitHub variable `SHIPPING_RATES`, and the countries in `SHIPPING_COUNTRIES` (e.g. `GB,IE,FR`).
3. A restricted key (Developers > API keys > Create restricted key) with Checkout Sessions: Write, nothing else.
4. A webhook endpoint (Developers > Webhooks) at `https://<site>/api/stripe-webhook/` for
   `checkout.session.completed` and `checkout.session.expired`.
5. Put the key and the endpoint's signing secret on the Worker:
   `npx cf workers secrets update STRIPE_KEY` and `npx cf workers secrets update STRIPE_WEBHOOK_SECRET`.
   Locally, put them in `.dev.vars` (git-ignored) as `STRIPE_KEY=rk_test_…` and `STRIPE_WEBHOOK_SECRET=whsec_…`,
   and forward test webhooks with `stripe listen --forward-to localhost:4329/api/stripe-webhook/`.

No Stripe Tax: the client is not VAT registered. Orders, receipts and refunds live in the Stripe dashboard.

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
- Slideshow pace: `LOGO_ALONE` (logo by itself at the start), `PHOTO` (plain photo), `MARKED` (light logo on the photo), `FADE_OUT` (photo and light logo leaving) in `src/scripts/slideshow.ts`
