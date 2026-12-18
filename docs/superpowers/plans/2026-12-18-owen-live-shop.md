# Ow. En. Live Shop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the signed-off prototype into the working shop: content from a plain headless WordPress, hosting on
Cloudflare, cushions held while in a basket, payment through Stripe Checkout, each cushion sold once.

**Architecture:** Astro stays a static site; its content collections load from local JSON (tests, offline) or
from WordPress's REST API (real builds). The `@astrojs/cloudflare` adapter adds a handful of on-demand `/api/`
routes backed by one D1 table that records holds, checkout reservations and sales. Stripe Checkout takes
payment; its webhook records the sale, ticks "Sold" in WordPress and asks GitHub Actions to rebuild.

**Tech Stack:** Astro 7.5, TypeScript 6, `@astrojs/cloudflare` 15, Cloudflare Workers + D1 + Wrangler 4,
Stripe Node SDK 23 (API `2026-09-30.endive`), zod 4 (via `astro/zod`), Vitest 5 (+
`@cloudflare/vitest-pool-workers` for D1), Playwright 1.66, WordPress (PHP plugin, no paid plugins).

**Spec:** `docs/superpowers/specs/2026-12-18-owen-live-shop-design.md` (approved 2026-12-18). The prototype
spec `docs/superpowers/specs/2026-12-17-owen-prototype-design.md` still governs look and motion.

## Global Constraints

- No change to how any page looks or moves. Existing Playwright suite stays green throughout (paths change from
  `/ow-en-co-uk/...` to `/...` in Task 3; that is the only allowed test edit to existing assertions).
- Visible copy uses the site's voice: short, lower-key, no exclamation marks. "Add to basket" stays.
- Prices are whole pence everywhere in code; WordPress stores pounds, converted at build.
- A cushion's slug never changes once published; it is the page address and the basket key.
- Hold length: 20 minutes, renewed for every cushion in the basket on each page view.
- Checkout reservation: until the Stripe session's `expires_at` (30 minutes after creation) plus 5 minutes.
- Stripe: latest API version `2026-09-30.endive`; a `StripeClient` instance (no global key); restricted key
  (`rk_`); never pass `payment_method_types`; instant methods only (delayed methods off in the dashboard); no
  `automatic_tax`; webhooks verified by signature and idempotent.
- WordPress: no ACF or other paid plugins. One plugin, `wordpress/owen-cms/`, owned in this repo.
- Visitors' page loads never call WordPress. The browser never decides a price or availability.
- Secrets only in GitHub Actions secrets, Cloudflare secrets or WordPress options, never in the repo or browser.
- Accounts: Stripe, domain and Cloudflare are the client's (Patrick a member); GitHub repo and WordPress are
  Patrick's.
- Commits on `main` (Patrick's standing practice for this repo), trailer as in the session's attribution rules.

## Review Focus

1. Two visitors press "Add to basket" on the same cushion within milliseconds: exactly one gets the hold, the
   other sees "In someone's basket" and nothing is added. (Task 4 test `two baskets racing for one cushion`.)
2. A visitor returns after 20+ minutes and someone else took a cushion meanwhile: the basket drops it and says
   so; their other cushions are re-held. (Task 5 test `a lapsed hold lost to someone else is dropped`.)
3. Stripe delivers `checkout.session.expired` after `checkout.session.completed`, or either twice: the sale
   stands and nothing is double-counted. (Task 6 tests `expiry after sale changes nothing`, `same event twice`.)
4. WordPress is down when a sale lands, then a rebuild runs before the retry succeeds: the cushion stays sold.
   (Task 8 test `sync leaves sales WordPress has not heard about`.)
5. `/api/availability` or `/api/hold` is unreachable: pages still work as built and adding still works in the
   browser; checkout still refuses an unavailable cushion. (Task 5 test `adding works when the server is down`.)

---

## File Structure

```
src/content.config.ts              collections: products, pages, slides (schemas + which loader)
src/content/local/                 local JSON content (today's text and photo choices), used without WP_URL
src/lib/content.ts                 Photo/Block types shared by loaders and templates
src/lib/story.ts                   placePhotos(): fixed photo placement for Story
src/loaders/wordpress.ts           Astro loader: WP REST -> collection entries, image download, alt check
src/loaders/wp-map.ts              pure mapping + inline HTML sanitising (unit tested on fixtures)
src/components/Gallery.astro       interactive cushion gallery (split from PhotoRow)
src/components/RichText.astro      renders Block[]
src/server/stock.ts                D1 stock logic: hold, renew, release, reserve, sale, expiry, sync, pending
src/server/env.ts                  typed Cloudflare bindings and secrets
src/server/catalogue.ts            slug -> { name, price, photo URL } from the products collection
src/server/checkout.ts             Stripe session parameters
src/server/webhook.ts              Stripe event handling
src/server/wordpress.ts            tick "Sold" in WordPress
src/server/rebuild.ts              ask GitHub Actions to rebuild
src/pages/api/{hold,availability,checkout,stripe-webhook,sync}.ts
src/pages/basket/thanks.astro      after payment
src/scripts/holds.ts               browser side of holds and live availability
migrations/0001_stock.sql          D1 table
wrangler.jsonc                     Worker, D1 binding, cron, vars
wordpress/owen-cms/                WordPress plugin (PHP + one small JS file)
scripts/sync-stock.mjs             post-deploy: send unsold slugs to /api/sync
tests/server/*.test.ts             Workers-pool tests (D1)
tests/fixtures/wp/*.json           saved WordPress REST responses
```

---

### Task 1: Content collections from local JSON

Move all content out of templates without changing what renders. After this task every template reads
collections; WordPress comes later as a loader swap.

**Files:**
- Create: `src/content.config.ts`, `src/lib/content.ts`, `src/lib/story.ts`, `src/components/RichText.astro`,
  `src/content/local/products.json` (moved from `src/data/products.json`), `src/content/local/pages.json`,
  `src/content/local/slides.json`, `tests/story.test.ts`
- Modify: `src/lib/products.ts` (keep only helpers still needed, drop hand-written checks), `src/pages/story.astro`,
  `src/pages/contact.astro`, `src/pages/terms.astro`, `src/pages/privacy.astro`, `src/pages/index.astro`,
  `src/pages/shop/index.astro`, `src/pages/shop/[slug].astro`, `src/layouts/Base.astro` (catalogue JSON),
  `tests/products.test.ts`, `tests/slides.test.ts`, `tests/e2e/data.ts`
- Delete: `src/data/slides.ts`, `src/data/products.json`

**Interfaces:**
- Produces (`src/lib/content.ts`):
  - `type Photo = { src: ImageMetadata; alt: string }`
  - `type Block = { type: 'paragraph'; html: string } | { type: 'heading'; text: string } | { type: 'list'; items: string[] }`
    (`html`/`items` are inline HTML limited to `a[href]`, `em`, `strong`, `br`)
- Produces collections (entries' `data`):
  - `products`: `{ slug, name, story, price /* pence */, breed, size, images: Photo[] /* min 1 */, shoot: Photo[], sold: boolean, order: number }`
  - `pages`: id one of `story | contact | terms | privacy`; `{ blocks: Block[], photos: Photo[] }` (story: exactly 4
    photos; contact: exactly 1; terms/privacy: 0)
  - `slides`: single entry id `home`; `{ photos: Photo[] /* min 1 */ }`
- Produces (`src/lib/story.ts`): `placePhotos<B, P>(blocks: B[], photos: P[], after = [1, 3], perRow = 2): ({ kind: 'text'; block: B } | { kind: 'photos'; photos: P[] })[]`
- Local JSON references photos by path relative to the JSON file (`../../assets/photos/6750.webp`) so the
  schema's `image()` helper resolves them; the WordPress loader (Task 7) writes the same shape.
- `status: 'available' | 'sold'` becomes `sold: boolean`; `placeholder` is dropped.

- [ ] **Step 1: Write failing tests** in `tests/story.test.ts`:
  - `four photos go in pairs after paragraphs one and three`: 4 blocks, 4 photos → kinds `text, photos(2), text, text, photos(2), text`.
  - `with one paragraph the second pair follows it`: 1 block → `text, photos(2), photos(2)`.
  - `with no photos the text stands alone`: 3 blocks, 0 photos → three `text`.
- [ ] **Step 2: Run** `npx vitest run tests/story.test.ts` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `placePhotos` and run again — Expected: PASS.
- [ ] **Step 4: Write the schemas** in `src/content.config.ts` using `file()` loaders over `src/content/local/*.json`
  and `defineCollection({ schema: ({ image }) => ... })`. Product schema enforces the old checks (slug pattern
  `^[a-z0-9-]+$`, integer price > 0, non-empty text, `images` min 1, unique slugs via the loader's id). Page schema
  enforces photo counts per id with a `superRefine`. Rewrite `tests/products.test.ts` to parse fixtures through
  the exported zod schemas: same cases as today (bad slug, bad price, missing alt, duplicate) plus `story needs
  exactly four photos`.
- [ ] **Step 5: Move content.** Products JSON: convert `status` → `sold`, add `order` (current order), photo paths.
  Pages JSON: today's Story paragraphs and 4 photos (washing-line, doorway, 6750, 6842 in that order), Contact's
  line and photo 6911, Terms/Privacy `"To come"` paragraphs. Slides JSON: today's 9 in order.
- [ ] **Step 6: Templates read collections.** Story renders `placePhotos(blocks, photos)` through `RichText` and
  `PhotoRow`; Contact renders blocks then its photo; Terms/Privacy render `RichText`; home reads `slides`; shop
  pages and `Base.astro`'s `#catalogue` read `products` sorted by `order` (catalogue maps `sold` back to the
  `status` the basket code expects, or `basket.ts` switches to `sold`; either, consistently).
- [ ] **Step 7: Verify nothing changed.** Run `npm test && npm run build && npx playwright test` — Expected: all pass,
  0 `astro check` errors. Take full-page screenshots of `/story/`, `/contact/`, `/shop/`, one cushion at 1512 and
  393 before and after; they must match.
- [ ] **Step 8: Commit** `refactor: content collections for products, pages and slides`.

### Task 2: Tidy-ups from review

**Files:**
- Create: `src/components/Gallery.astro`
- Modify: `src/components/PhotoRow.astro`, `src/pages/shop/[slug].astro`, `src/scripts/enlarge.ts`,
  `src/scripts/slideshow.ts`, `src/pages/index.astro`, `README.md`

**Interfaces:**
- `PhotoRow` keeps props `photos`, `eager`; loses `gallery`. `Gallery` takes `photos: Photo[]`, renders the rows
  (via `galleryRows`) with enlarge buttons and owns the gallery CSS now under `.gallery`.
- Slideshow timings: `slideshow.ts` stays the one source and writes `--photo-fade` and `--mark-fade` (ms) onto
  `.stage`; `index.astro` CSS uses `var(--photo-fade)`/`var(--mark-fade)` instead of literal `1300ms`/`1000ms`.

- [ ] **Step 1:** Add e2e test in `tests/e2e/home.spec.ts` `fade lengths come from the script`: read
  `getComputedStyle(slide).transitionDuration` and expect `1.3s`. Run — Expected: PASS already (guards the refactor).
- [ ] **Step 2:** Split `Gallery` out of `PhotoRow`; move the gallery-only CSS and `data-enlarge` markup; `enlarge.ts`
  selector `.row.gallery` becomes `.gallery .row` (keep behaviour).
- [ ] **Step 3:** Move fade timings to CSS variables set by the script.
- [ ] **Step 4:** Run `npm test && npm run build && npx playwright test` — Expected: all pass.
- [ ] **Step 5: Commit** `refactor: separate gallery component; one source for slideshow timings`.

### Task 3: Cloudflare hosting

Site served by a Worker on the client's Cloudflare account at a `workers.dev` address first; GitHub Pages stays
up until Task 10.

**Files:**
- Create: `wrangler.jsonc`, `migrations/0001_stock.sql`, `src/server/env.ts`, `src/pages/api/health.ts`,
  `.github/workflows/deploy-cloudflare.yml`, `.dev.vars.example`
- Modify: `astro.config.mjs` (adapter, `output: 'static'`, no `base`), `src/lib/url.ts` (no base), `playwright.config.ts`
  (preview through the adapter, `baseURL` without `/ow-en-co-uk/`), `tests/e2e/*.ts` (path prefix only), `package.json`,
  `.gitignore` (`.dev.vars`, `.wrangler/`)

**Interfaces:**
- `wrangler.jsonc`: name `owen-shop`, D1 binding `DB` (database `owen-stock`), cron `*/15 * * * *` (used in Task 8),
  vars `SITE_URL`.
- `src/server/env.ts`: `type Env = { DB: D1Database; SITE_URL: string; STRIPE_KEY: string; STRIPE_WEBHOOK_SECRET: string; SHIPPING_RATES: string; WP_URL: string; WP_SOLD_USER: string; WP_SOLD_PASSWORD: string; GITHUB_TOKEN: string; GITHUB_REPO: string; SYNC_SECRET: string }` and `env(locals): Env` reading the adapter's runtime env.
- `migrations/0001_stock.sql`: table `stock(slug TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('held','reserved','sold')), basket TEXT, session TEXT, until INTEGER, wp_told INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)`; index on `session`; table `seen_events(id TEXT PRIMARY KEY)`.
- All existing pages keep `prerender` (static); only `src/pages/api/*` set `export const prerender = false`.

- [ ] **Step 1:** Add e2e test `api is live` in `tests/e2e/pages.spec.ts`: `GET api/health` returns 200 `{ ok: true }`.
  Run — Expected: FAIL (404).
- [ ] **Step 2:** Install `@astrojs/cloudflare@15` and `wrangler@4`; configure; add `api/health.ts`. Check the
  adapter's docs for (a) running on-demand routes under `astro preview`, (b) a custom worker entrypoint for a
  `scheduled` handler. Record in the ledger which works; if (b) is unsupported, Task 8 uses the fallback named there.
- [ ] **Step 3:** Apply the migration locally (`npx wrangler d1 migrations apply owen-stock --local`) in the
  Playwright `webServer` command before preview.
- [ ] **Step 4:** Run `npm test && npm run build && npx playwright test` — Expected: all pass, including `api is live`.
- [ ] **Step 5:** Deploy workflow: on push to `main` and on `repository_dispatch` type `rebuild`: `npm ci`, `npm test`,
  `npm run build`, `wrangler d1 migrations apply owen-stock --remote`, `wrangler deploy`, then (from Task 8)
  `node scripts/sync-stock.mjs`. Uses secret `CLOUDFLARE_API_TOKEN` (scoped to this Worker and D1 on the client's
  account) and `CLOUDFLARE_ACCOUNT_ID`. Concurrency group `deploy`, `cancel-in-progress: false` (queued rebuilds
  must not cancel a deploy mid-way).
- [ ] **Step 6:** Patrick creates the D1 database and API token on the client account (manual; write the exact
  `wrangler` commands in `README.md` under "Setting up Cloudflare"). Push; Expected: Action green, site at
  `https://owen-shop.<account>.workers.dev/` matches GitHub Pages.
- [ ] **Step 7: Commit** `feat: host on Cloudflare with a D1 stock database`.

### Task 4: Stock logic

Pure server logic over D1, tested in the Workers pool against a real local D1.

**Files:**
- Create: `src/server/stock.ts`, `tests/server/stock.test.ts`, `vitest.workers.config.ts`
- Modify: `package.json` (`test:server` script; `npm test` runs both projects)

**Interfaces (all take `db: D1Database` and `now: number` ms where time matters):**
- `HOLD_MS = 20 * 60_000`, `RESERVE_GRACE_MS = 5 * 60_000`
- `hold(db, basket: string, slugs: string[], now): Promise<{ held: string[]; lost: string[] }>` — for each slug,
  one conditional upsert: succeeds if no row, row is this basket's hold, or a `held`/`reserved` row whose `until <
  now`; sets `held`, `until = now + HOLD_MS`. Never touches `sold`. Used for add and for renew.
- `release(db, basket, slug): Promise<void>` — deletes the row only if it is this basket's `held` row.
- `reserve(db, basket, slugs, session: string, until: number, now): Promise<{ ok: true } | { ok: false; lost: string[] }>` —
  all-or-nothing in one `db.batch`; each slug must be held by this basket (or free/lapsed); sets `reserved`,
  `session`, `until`. On failure nothing changes.
- `attachSession(db, slugs, placeholder: string, session: string)` — swaps the placeholder id used before Stripe
  returned the real one.
- `sell(db, session): Promise<string[]>` — `reserved` rows for the session become `sold` (`wp_told = 0`); returns
  slugs; a second call returns `[]`.
- `expire(db, session): Promise<void>` — deletes that session's rows still `reserved`; leaves `sold`.
- `availability(db, now): Promise<{ held: string[]; sold: string[] }>` — `held` = live `held`/`reserved` rows.
- `pendingWordPress(db): Promise<string[]>`, `markTold(db, slugs)`.
- `relist(db, unsold: string[]): Promise<string[]>` — deletes `sold` rows for those slugs with `wp_told = 1`;
  returns cleared slugs.
- `seen(db, eventId): Promise<boolean>` — inserts into `seen_events`; true if it was already there.

- [ ] **Step 1: Write failing tests** (names are the assertions):
  - `first basket to add holds the cushion` / `two baskets racing for one cushion` (`Promise.all` of two `hold`s:
    exactly one `held`, other `lost`)
  - `own hold renews` (until moves forward) / `a lapsed hold can be taken` / `sold is never held`
  - `release only drops your own hold`
  - `reserve is all or nothing` (one slug held by another basket → `{ ok: false, lost: [that] }`, the other slug
    still this basket's `held`)
  - `sell turns a session's reservations into sales, once`
  - `expiry after sale changes nothing` / `expiry frees a reservation`
  - `availability lists live holds and sales, not lapsed ones`
  - `relist clears only sales WordPress knows about`
  - `seen remembers event ids`
- [ ] **Step 2: Run** `npm run test:server` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with `INSERT ... ON CONFLICT(slug) DO UPDATE ... WHERE <conditions>` and checking
  `meta.changes`; `reserve` uses `db.batch` and verifies every statement changed one row, rolling back (second
  batch restoring prior rows) if not. If D1 batch semantics make rollback unnecessary (batches are transactions),
  rely on that and note it in a comment.
- [ ] **Step 4: Run** `npm run test:server` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: stock logic for holds, reservations and sales`.

### Task 5: Holds in the browser

**Files:**
- Create: `src/pages/api/hold.ts`, `src/pages/api/availability.ts`, `src/scripts/holds.ts`, `tests/holds-client.test.ts`,
  `tests/e2e/holds.spec.ts`
- Modify: `src/scripts/basket-ui.ts`, `src/lib/basket.ts` (basket id), `src/components/AddToBasket.astro`,
  `src/pages/shop/index.astro`, `src/pages/basket.astro`

**Interfaces:**
- `POST /api/hold` body `{ basket: string; action: 'add' | 'renew' | 'remove'; slugs: string[] }` → `200 { held: string[]; lost: string[] }`.
  Validates: basket matches `^[A-Za-z0-9_-]{16,64}$`, slugs are known products, at most 6 slugs per basket held
  (more → `lost`), at most 30 requests per basket per minute (429). Unknown body → 400.
- `GET /api/availability` → `{ held: string[]; sold: string[] }`, `Cache-Control: no-store`.
- `src/lib/basket.ts`: `basketId(storage: () => Storage): string` (creates and keeps a random id under
  `owen-basket-id`).
- `src/scripts/holds.ts`: `holdOne(slug): Promise<'held' | 'taken' | 'offline'>`, `renewAll(slugs): Promise<{ lost: string[] } | null>`,
  `releaseOne(slug): void` (fire and forget, `keepalive`), `liveState(): Promise<{ held: string[]; sold: string[] } | null>`.
  `null`/`'offline'` = server unreachable within 4 s.
- Page markup: each `AddToBasket` gains a hidden `<p data-taken="slug">In someone's basket</p>`; grid tiles gain
  a tag like "Sold" reading "In a basket". Exact wording is Patrick's call at review; keep these as the defaults.

- [ ] **Step 1: Write failing e2e tests** in `tests/e2e/holds.spec.ts` (two browser contexts = two visitors):
  - `a cushion in someone's basket can't be added by anyone else` (A adds; B loads the page: button hidden,
    "In someone's basket" shown; grid tile tagged)
  - `removing it frees it at once` (A removes; B reloads: button back)
  - `a lapsed hold lost to someone else is dropped` (A adds; advance the server clock — expose `now` override via
    a test-only header honoured only when `SITE_URL` is local — B adds; A opens any page: basket drops it,
    `#announce` says it went to someone else)
  - `adding works when the server is down` (route `**/api/**` to abort; add works locally; basket shows it)
  - `your own cushion isn't shown as taken to you`
- [ ] **Step 2: Run** `npx playwright test tests/e2e/holds.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the two routes (using Task 4) and `holds.ts`; wire `basket-ui.ts`: on add, `holdOne`
  first — `taken` shows the taken line instead of adding, `held`/`offline` add as now; on remove, `releaseOne`;
  on every `astro:page-load`, `renewAll(basket)` then drop `lost` with an announcement, and `liveState()` to mark
  others' held/sold cushions on grid, cushion page and basket (ignoring this basket's own slugs).
- [ ] **Step 4: Run** `npx playwright test` and `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** `feat: hold cushions while they are in a basket`.

### Task 6: Stripe Checkout

**Files:**
- Create: `src/server/catalogue.ts`, `src/server/checkout.ts`, `src/server/webhook.ts`, `src/pages/api/checkout.ts`,
  `src/pages/api/stripe-webhook.ts`, `src/pages/basket/thanks.astro`, `tests/server/checkout.test.ts`,
  `tests/server/webhook.test.ts`
- Modify: `src/pages/basket.astro` (checkout button posts instead of linking), `src/scripts/basket-ui.ts`
- Delete: `src/pages/checkout.astro` (and its entry in `tests/e2e/pages.spec.ts`)

**Interfaces:**
- `catalogue(): Promise<Map<string, { name: string; price: number; image: string /* absolute URL */ }>>` from the
  `products` collection (unsold only).
- `sessionParams(items: { slug; name; price; image }[], basket: string, env: Env): Stripe.Checkout.SessionCreateParams` —
  `mode: 'payment'`, `line_items` with inline `price_data` (`currency: 'gbp'`, `unit_amount: price`,
  `product_data: { name, images: [image], metadata: { slug } }`, quantity 1), `shipping_address_collection`
  (countries from config), `shipping_options` from `env.SHIPPING_RATES` ids, `expires_at` = now + 30 min,
  `success_url: ${SITE_URL}/basket/thanks/?session={CHECKOUT_SESSION_ID}`, `cancel_url: ${SITE_URL}/basket/?cancelled={CHECKOUT_SESSION_ID}`,
  `metadata: { basket, slugs: slugs.join(',') }`, `integration_identifier: 'owen-basket-<8 random letters>'`
  (fixed string chosen once). No `payment_method_types`, no `automatic_tax`.
- `POST /api/checkout` body `{ basket, slugs }` → `200 { url }` | `409 { lost: string[] }` | `400`. Order: look up
  catalogue (unknown/sold → lost), `reserve` with a placeholder session id, create session (on Stripe error:
  `expire` the placeholder and return 502), `attachSession`.
- `POST /api/checkout/cancel` body `{ session }` → expires the Stripe session (`checkout.sessions.expire`) if still
  open; the webhook frees the reservation and the basket's next renew re-holds.
- `handleEvent(event: Stripe.Event, deps: { db; now; markSold(slugs); rebuild(reason) }): Promise<void>` —
  skips if `seen(event.id)`; `checkout.session.completed` with `payment_status === 'paid'` → `sell`, then
  `markSold` and `rebuild('sale')` (failures there are left to the retry in Task 8, never thrown);
  `completed` unpaid → log only; `checkout.session.expired` → `expire`.
- `POST /api/stripe-webhook`: raw body, `stripe.webhooks.constructEventAsync` with `STRIPE_WEBHOOK_SECRET`
  (Workers need the async variant with the SubtleCrypto provider); 400 on bad signature; 200 otherwise.
- `thanks.astro`: clears the basket, one line: "Thank you. A receipt is on its way." (Patrick to confirm).

- [ ] **Step 1: Write failing tests** in `tests/server/checkout.test.ts`: `session uses inline prices in pence`,
  `no payment_method_types and no automatic tax`, `expires in 30 minutes`, `shipping rates come from config`,
  `a cushion held by someone else is refused with 409` (route handler against local D1, Stripe client injected as a
  recording stub — the one allowed stub: the real API is exercised in Step 5).
  In `tests/server/webhook.test.ts` (events built with `stripe.webhooks.generateTestHeaderString`): `paid session
  becomes a sale`, `unpaid completion changes nothing`, `expiry after sale changes nothing`, `same event twice`,
  `bad signature is refused`, `WordPress failing does not undo the sale`.
- [ ] **Step 2: Run** `npm run test:server` — Expected: FAIL.
- [ ] **Step 3: Implement**; `new Stripe(env.STRIPE_KEY, { apiVersion: '2026-09-30.endive', httpClient: Stripe.createFetchHttpClient() })`.
- [ ] **Step 4: Run** `npm run test:server && npm test && npx playwright test` — Expected: PASS.
- [ ] **Step 5: Sandbox run (manual, recorded in ledger):** in a Stripe sandbox create a restricted key (Checkout
  Sessions write) and two shipping rates; `stripe listen --forward-to localhost:<port>/api/stripe-webhook`; buy
  with card `4242 4242 4242 4242`: Expected — thanks page, D1 row `sold`, Stripe dashboard shows the order with
  shipping address. Then a session left to expire (or `stripe trigger checkout.session.expired` with matching
  metadata): Expected — rows freed.
- [ ] **Step 6: Commit** `feat: pay through Stripe Checkout`.

### Task 7: WordPress plugin

**Files:**
- Create: `wordpress/owen-cms/owen-cms.php`, `wordpress/owen-cms/includes/{post-types,meta,editor,settings,rebuild,roles}.php`,
  `wordpress/owen-cms/assets/photo-field.js`, `wordpress/owen-cms/README.md`, `wordpress/.wp-env.json`,
  `tests/fixtures/wp/*.json` (captured from wp-env)

**Interfaces (REST, all `show_in_rest`):**
- Post type `cushion` (`/wp-json/wp/v2/cushion`), supports title, page-attributes (menu order). Meta:
  `owen_story` (string), `owen_price` (number, pounds), `owen_breed`, `owen_size` (string), `owen_cutouts`,
  `owen_shoot` (array of attachment ids), `owen_sold` (boolean).
- Pages identified by slug `story`, `contact`, `terms`, `privacy`; meta `owen_photos` (array of attachment ids;
  editor enforces 4 on Story, 1 on Contact, hidden elsewhere).
- Option `owen_slides` (array of attachment ids), exposed at `/wp-json/owen/v1/slides`.
- Block editor limited per screen via `allowed_block_types_all`: cushions use no body text (story is a plain
  field); Story/Contact `core/paragraph`; Terms/Privacy `core/paragraph`, `core/heading`, `core/list`,
  `core/list-item`.
- Photo fields: meta box with WordPress's media modal (`wp.media`), drag to reorder, shows a warning on any photo
  without alt text.
- Slug lock: after first publish, the cushion slug field is read-only, with a one-line explanation.
- Roles: `owen_reader` (read only, for the build) and `owen_shop` (may edit `owen_sold` on cushions only, via a
  `auth_callback` on that meta).
- Rebuild: on publish/update/trash of cushions, the four pages or slides, schedule a single wp-cron event 2
  minutes ahead (rescheduling pushes it back), which POSTs `repository_dispatch` `{ event_type: 'rebuild' }` to
  GitHub with the token from option `owen_github_token` (settings screen field). Do not fire for changes made by
  `owen_shop` (the Worker already asks for a rebuild).

- [ ] **Step 1:** `npx @wordpress/env start` with the plugin mounted; Expected: admin loads, "Cushions" menu present.
- [ ] **Step 2:** Build post type, meta, roles; check with `curl` against wp-env that `/wp-json/wp/v2/cushion?context=edit`
  (as `owen_reader`) returns the meta, and that `owen_shop` can set `owen_sold` but gets 403 changing `owen_price`.
  Record commands and outputs in the plugin README as the acceptance check.
- [ ] **Step 3:** Editor limits, photo field, slug lock, settings screen with slides and GitHub token.
- [ ] **Step 4:** Rebuild scheduling; check with a dummy token pointing at a local request bin (or `pre_http_request`
  filter logging) that three quick saves send one request.
- [ ] **Step 5:** Enter 3 sample cushions, the four pages and slides in wp-env; save REST responses to
  `tests/fixtures/wp/` (cushions list, pages, slides, media items).
- [ ] **Step 6: Commit** `feat: WordPress plugin for Ow. En. content`.

### Task 8: WordPress loader, sold sync and retries

**Files:**
- Create: `src/loaders/wordpress.ts`, `src/loaders/wp-map.ts`, `tests/wp-map.test.ts`, `src/server/wordpress.ts`,
  `src/server/rebuild.ts`, `src/pages/api/sync.ts`, `scripts/sync-stock.mjs`, `tests/server/sync.test.ts`
- Modify: `src/content.config.ts` (use `wordpressLoader` when `WP_URL` is set at build, else local JSON),
  scheduled handler (per Task 3 Step 2 finding), `.github/workflows/deploy-cloudflare.yml`

**Interfaces:**
- `mapCushion(raw, media: Map<number, Media>): ProductInput`, `mapPage(raw, media): PageInput`, `mapSlides(raw, media)`;
  `sanitiseInline(html): string` (keeps `a[href]` with http(s)/mailto, `em`, `strong`, `br`; drops all else, keeps
  text); `blocksFromContent(rendered: string): Block[]` (p → paragraph, h2–h4 → heading, ul/ol → list; anything
  else ignored).
- Missing alt → throws `Error('Photo <filename> on <cushion|page> has no description (alt text) in WordPress')`.
- `wordpressLoader({ url, user, password, cacheDir = 'src/assets/wp' })`: paginates, downloads each image once
  (file name `<attachment id>-<modified timestamp>.<ext>`, skipped if present), writes entries whose photo paths
  point into `cacheDir` so the same `image()` schema works. `cacheDir` is git-ignored and cached between CI runs
  (`actions/cache` keyed on nothing changing → restore-keys).
- `markSold(env, slugs): Promise<boolean>` — finds each cushion by slug and sets `owen_sold: true` as `owen_shop`;
  true only if all succeeded, then `markTold`.
- `requestRebuild(env, reason): Promise<void>` — `repository_dispatch` `rebuild`, errors logged not thrown.
- `POST /api/sync` (Bearer `SYNC_SECRET`) body `{ unsold: string[] }` → `{ cleared: string[] }` via `relist`.
- Scheduled every 15 min: `pendingWordPress` → `markSold` → if any succeeded, `requestRebuild('sold')`.
- `scripts/sync-stock.mjs`: after deploy, reads the built product list (unsold slugs) and POSTs to `/api/sync`.

- [ ] **Step 1: Write failing tests** in `tests/wp-map.test.ts` from fixtures: `pounds become pence`,
  `photos keep the editor's order`, `missing alt fails the build naming the photo`, `scripts and styles in text are
  dropped`, `links survive`, `headings and lists become blocks`, `unpublished cushions are left out`. In
  `tests/server/sync.test.ts`: `sync leaves sales WordPress has not heard about`, `retry ticks Sold and asks for one
  rebuild`, `sync needs the secret`.
- [ ] **Step 2: Run** `npm test && npm run test:server` — Expected: FAIL.
- [ ] **Step 3: Implement**; run again — Expected: PASS.
- [ ] **Step 4:** Build against wp-env (`WP_URL=http://localhost:8888 ... npm run build`) — Expected: the 3 sample
  cushions and pages render; screenshots look like the local-JSON build apart from content.
- [ ] **Step 5:** Workflow: pass `WP_URL`, `WP_READER_USER`, `WP_READER_PASSWORD` secrets to the build; add the sync
  step with `SYNC_SECRET`; image cache.
- [ ] **Step 6: Commit** `feat: build from WordPress; keep Sold in step both ways`.

### Task 9: End-to-end rehearsal on staging

Manual, on the `workers.dev` address with the Stripe sandbox and Patrick's real WordPress (staging content).

- [ ] **Step 1:** Install the plugin on Patrick's server; create `owen_reader`, `owen_shop` users and application
  passwords; set every secret listed in the spec ("Secrets and where they live").
- [ ] **Step 2:** Enter the 27 cushions, pages and slides (or import script from local JSON — builder's choice,
  ledger it).
- [ ] **Step 3:** Walk through and record each outcome in the ledger: publish an edit → site updates within ~5
  min; two browsers race for one cushion; buy one with a test card → thanks page, Sold ticked in WordPress,
  site shows Sold after rebuild; untick Sold → back on sale after rebuild; stop WordPress (block its URL) during
  a sale → sale stands, Sold ticked within 15 min of WordPress returning.
- [ ] **Step 4: Commit** any fixes found, each with a failing test first.

### Task 10: Go live (with the client)

- [ ] **Step 1:** Client supplies: shipping countries and prices (create live shipping rates), VAT status, terms
  and privacy text (privacy names Stripe, Cloudflare and Patrick's server), domain.
- [ ] **Step 2:** Stripe go-live checklist (`https://docs.stripe.com/get-started/checklist/go-live`); live
  restricted key and live webhook endpoint for `checkout.session.completed` and `checkout.session.expired`.
- [ ] **Step 3:** Point the domain at the Worker; set `SITE_URL`; remove `noindex` only when the client says
  launch.
- [ ] **Step 4:** One real purchase and refund; untick Sold.
- [ ] **Step 5:** Retire GitHub Pages: delete `.github/workflows/deploy.yml` (Pages), disable Pages in repo settings.
- [ ] **Step 6: Commit** `chore: go live`.
