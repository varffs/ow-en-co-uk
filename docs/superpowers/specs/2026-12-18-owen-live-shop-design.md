# Ow. En. live shop: CMS, checkout and hosting

Status: draft for Patrick's approval, after a builder review. Follows the prototype (`2026-12-17-owen-prototype-design.md`), which
is now signed off as the front end.

## Why

The prototype looks and behaves as wanted, but everything in it is hand-written into the code and nothing
can be bought. This turns it into the real shop: the client edits everything themselves, visitors pay, each
cushion can only be sold once, and the client sees orders.

Patrick hosts and maintains it and charges the client for that, which pays for the server WordPress runs on.

## Goals

- The client edits all content without touching code: cushions (text, price, photos with descriptions, photo
  order, sold), page text (Story, Contact, Terms, Privacy), and which photos appear in the home slideshow and
  on Story and Contact.
- Publishing an edit updates the live site within a few minutes, without Patrick.
- Visitors pay through Stripe Checkout. Price and availability are checked on the server, never taken from
  the browser.
- A one-of-a-kind cushion can never be sold twice, including two people checking out at once.
- Orders, addresses, receipts and refunds live in the Stripe dashboard.
- The live site keeps working if Patrick's WordPress server is down. Only editing and rebuilding stop.

## Non-goals

- No changes to how the site looks or moves. The prototype's front end is the design.
- No customer accounts, discount codes, gift cards, or stock counts above one.
- No order emails of our own: Stripe sends the customer's receipt and notifies the client of payments.
- No draft previews of unpublished WordPress edits (possible later).
- No Stripe Tax for now, on the assumption the client is not VAT registered (see open questions).

## Anti-goals

- Visitors' page loads must never depend on WordPress.
- The browser must never decide a price or whether something is available.
- No second product catalogue kept by hand in Stripe.

## Decisions taken

- **CMS: headless WordPress** on Patrick's server. Read only at build time.
- **Hosting: Cloudflare.** Static pages plus a few server functions and a small database for stock.
- **Payment: Stripe Checkout** (Stripe's hosted payment page).
- **Patrick charges for hosting.**
- **Accounts:** the client owns the Stripe account, the domain and the Cloudflare account (Patrick is added as a
  member). Patrick owns the GitHub repo and the WordPress server.
- **WordPress shows what is sold.** A sale ticks "Sold" on the cushion in WordPress; unticking it puts the
  cushion back on sale. The stock database still decides at checkout.
- **Instant payment methods only** (cards, Apple Pay, Google Pay). Delayed methods such as bank debits are
  switched off in the Stripe dashboard, so a payment can never land after its reservation has run out.

## Approaches considered

CMS:
- Headless WordPress (chosen): friendliest editor for the client, Patrick knows it well, only needed at build
  time. Cost: Patrick's server is part of the setup and WordPress needs upkeep, which the hosting fee covers.
- Git-based CMS (Sveltia, Decap, Keystatic): free and serverless, but the client needs a GitHub login and the
  editor is rougher.
- Hosted headless CMS (Sanity): good, but another vendor and account.
- Stripe dashboard as product CMS: rejected, it cannot hold galleries, photo descriptions, order or page text.

Stock:
- A small database on Cloudflare (chosen). Stripe has no stock counts or reservations; a product can only be
  switched on or off.
- WordPress as the stock record: rejected, it would make sales depend on Patrick's server being up.

Hosting:
- Cloudflare (chosen): free tier covers this; functions and database in one place.
- Netlify: equivalent, not chosen.

## How it fits together

```
WordPress (Patrick's server)        GitHub repo + Actions             Cloudflare
  cushions, pages, slides  --build-->  Astro build (static pages)  --deploy-->  static site
        |  publish                        ^              ^                         |
        +--- "rebuild" signal ------------+              |                  /api/checkout
                                                         |                  /api/stripe-webhook
                                     sale or expiry -----+                  /api/availability
                                                                            D1 database (stock)
                                                                                   |
                                                                             Stripe Checkout
```

1. **Build.** GitHub Actions runs the Astro build. Astro's content layer fetches cushions, pages and slides
   from WordPress's REST API, downloads and optimises their images, and writes static pages. The result is
   deployed to Cloudflare. Visitors only ever load these files.
2. **Rebuild on publish.** Saving in WordPress sends a signal to GitHub (a `repository_dispatch`), which starts
   a build. A few minutes later the site shows the change.
3. **Basket.** Unchanged: kept in the visitor's browser.
4. **Checkout.** The basket page sends the cushion slugs to `/api/checkout`. The function:
   - looks each slug up in the catalogue baked into the function at build time (name, price, photo);
   - reserves the cushions in the stock database in one step, refusing if any is not available;
   - creates a Stripe Checkout Session with each cushion's name, price and photo given inline (no Stripe
     products to maintain), delivery address collection, the shipping rates, and a 30-minute expiry
     (Stripe's shortest);
   - returns the Stripe URL, and the browser goes there.
   If a cushion is no longer available, the basket page says which one and removes it.
5. **Webhook.** Stripe calls `/api/stripe-webhook` (signature checked):
   - `checkout.session.completed` with `payment_status: paid`: mark the session's cushions sold in the stock
     database, tick "Sold" on them in WordPress, then start a rebuild so the site shows them as sold.
   - `checkout.session.completed` without `paid` should not happen with instant methods only; it is logged
     and the reservation left to run out.
   - `checkout.session.expired`: release the reservation.
   - Handled idempotently: the same event twice changes nothing.
   - If WordPress cannot be reached, the sale still stands in the stock database and the WordPress update is
     retried by a scheduled job (Cloudflare Cron Trigger, every 15 minutes) until it succeeds.
6. **Between sale and rebuild.** `/api/availability` returns the slugs that are reserved or sold. The basket
   and cushion pages call it on load and treat those as sold, so a just-sold cushion cannot be added in the
   minutes before the rebuild lands. If the call fails, pages behave as built; checkout still refuses.
7. **Success and cancel.** Stripe returns the visitor to `/basket/thanks/` (clears the basket, says thank you)
   or back to `/basket/` (basket unchanged, reservation released by the expiry or on cancel).

## Who decides what is sold

- **WordPress** is what the client sees and controls: each cushion has a "Sold" toggle. The client ticks it
  for cushions sold elsewhere (markets, Instagram); the site ticks it after an online sale.
- **The stock database** blocks double sales at checkout. A cushion with no row is available, so new
  cushions need nothing doing.
- **A cushion is shown as sold** if either says so.
- **Putting a cushion back on sale** (refund, return, mistake): the client unticks "Sold" in WordPress. The
  rebuild that follows sends the build's list of unsold cushions to an authenticated `/api/sync`, which
  clears any sold row for them, but only rows whose WordPress update has already gone through. That stops a
  rebuild from undoing a sale whose WordPress update is still waiting to be retried.

## Content model in WordPress

Built with custom post types and Advanced Custom Fields (ACF Pro, for repeaters and galleries).

- **Cushion** (custom post type). Title is the name; slug is the address and the basket key, and must not
  change once published (the editor shows a warning). Fields: story (plain text), price in pounds (converted
  to pence at build), breed, size, cutout photos (gallery, ordered; first shows in the grid, second on hover),
  shoot photos (gallery, ordered), "Sold" (toggle; see "Who decides what is sold"). Post order sets
  grid order. Unpublished cushions do not appear.
- **Pages:** Story, Contact, Terms, Privacy as WordPress pages. Story and Contact are a list of blocks, each
  either a paragraph or a row of one or two photos (ACF flexible content), so the client can place photos
  between paragraphs as the prototype does. Terms and Privacy are plain text with headings.
- **Slideshow** (ACF options page): an ordered gallery.
- Every photo uses the WordPress media library's alt text field, which is required: the build fails with a
  clear message naming the photo if one is missing.

## Changes to the site's code

1. **Content collections.** Products, pages and slides move from hand-written files into Astro content
   collections with a schema each (zod), replacing the hand-written checks in `products.ts`. Templates only
   read collections. Collections load from local JSON first (today's content), then switch to the WordPress
   loader, so the two steps can be tested apart.
2. **WordPress loader.** Fetches from the REST API with an application password kept as a build secret
   (read-only user). Downloads images into the build so Astro optimises them as it does now.
3. **Cloudflare.** `@astrojs/cloudflare` adapter. Pages stay prerendered; the `/api/` routes
   (checkout, stripe-webhook, availability, sync) run on demand, plus the scheduled WordPress retry. Deployed from GitHub Actions with Wrangler. Domain moves to Cloudflare (`ow-en.co.uk`, to confirm),
   so the `/ow-en-co-uk` base path goes.
4. **Stock database.** Cloudflare D1, one table: slug, state (reserved, sold), session id, reserved-until
   time, and whether WordPress has been told of the sale. No row means available. Reserving is a single
   conditional write so two checkouts cannot both win. A reservation past its time counts as available even
   if the expiry webhook has not arrived.
5. **Tidy-ups found in review:** split `PhotoRow` into a plain row and an interactive gallery; set slideshow
   fade times in one place; remove the `placeholder` field and the `/checkout/` stub.

## Stripe

- Latest API version and Node SDK; a `StripeClient` instance; a restricted API key with only the permissions
  needed (Checkout Sessions write, webhook endpoint).
- Separate Stripe sandboxes for local development and CI; live keys only in Cloudflare's production secrets.
- No `payment_method_types`: payment methods (cards, Apple Pay, Google Pay) are chosen in the Stripe dashboard.
- Shipping rates set in the Stripe dashboard and referenced by ID from config.
- Go-live checklist from Stripe before switching to live keys.

## Secrets and where they live

- WordPress application password, read-only user: GitHub Actions secret (build).
- WordPress application password, user that can only edit cushions: Cloudflare secret (ticking "Sold").
- GitHub token allowed only to start builds: in WordPress (for publish) and Cloudflare (for sales).
- Cloudflare API token limited to deploying this site and its database, on the client's Cloudflare account:
  GitHub Actions secret.
- Shared secret for `/api/sync`: GitHub Actions secret and Cloudflare secret.
- Stripe restricted key and webhook signing secret: Cloudflare secrets.
- Nothing secret in the repo or in the browser.

## Testing

- Unit: content schemas, WordPress-to-collection mapping (from saved sample responses), reservation logic
  (two checkouts at once, expired reservations, repeated webhooks), price lookup, relisting (sync clears only
  rows WordPress already knows about), the WordPress retry.
- End to end: the existing Playwright suite against the built site with local JSON content; a checkout flow
  against a Stripe sandbox using test cards and the Stripe CLI to forward webhooks.
- Manual before launch: one real purchase and refund in live mode.

## Left to the builder

- WordPress plugin and theme setup details beyond the fields above (a blank theme is enough).
- Exact REST endpoints and field names, pagination, and image download caching between builds.
- The thanks page wording and the "no longer available" message wording (in the site's tone, short).
- How the rebuild is debounced if the client saves many times in a row.

## Open questions (client's to answer, none block starting)

- Shipping: which countries, and the price for each.
- VAT: confirm the client is not VAT registered.
- Domain name (owned by the client; to be pointed at their Cloudflare account).
- Real terms and privacy text (the privacy text must name Stripe, Cloudflare and Patrick's server).
