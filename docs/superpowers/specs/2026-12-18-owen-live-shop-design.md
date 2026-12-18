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
- Two people should not both put the same cushion in their basket: whoever adds it first holds it.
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
- **A cushion is held for whoever adds it to their basket**, not only once they start paying (see "Basket
  holds"). Someone else sees it as in a basket and cannot add it.
- **WordPress stays plain:** no ACF or other paid plugins. One small custom plugin of Patrick's registers the
  post type and fields. Pages are a text editor plus a fixed number of photos that the site places by its own
  rules (see "Content model in WordPress").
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
        +--- "rebuild" signal ------------+              |                  /api/hold, /api/checkout
                                                         |                  /api/stripe-webhook
                                     sale or expiry -----+                  /api/availability, /api/sync
                                                                            D1 database (stock)
                                                                                   |
                                                                             Stripe Checkout
```

1. **Build.** GitHub Actions runs the Astro build. Astro's content layer fetches cushions, pages and slides
   from WordPress's REST API, downloads and optimises their images, and writes static pages. The result is
   deployed to Cloudflare. Visitors only ever load these files.
2. **Rebuild on publish.** Saving in WordPress sends a signal to GitHub (a `repository_dispatch`), which starts
   a build. A few minutes later the site shows the change.
3. **Basket.** Still kept in the visitor's browser, now with a hold on each cushion in the stock database
   (see "Basket holds").
4. **Checkout.** The basket page sends the basket's id and cushion slugs to `/api/checkout`. The function:
   - looks each slug up in the catalogue baked into the function at build time (name, price, photo);
   - turns the basket's holds into a checkout reservation in one step, refusing if any cushion is held by
     someone else or sold (which can only happen if this visitor's hold ran out while they were away);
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
6. **Live state on every page.** `/api/availability` returns which cushions are held, reserved or sold. The
   shop grid, cushion pages and basket call it on load: held or reserved cushions show as in someone's
   basket, sold ones as sold, even in the minutes before a rebuild lands. If the call fails, pages behave as
   built; checkout still checks.
7. **Success and cancel.** Stripe returns the visitor to `/basket/thanks/` (clears the basket, says thank you)
   or back to `/basket/` (basket unchanged, reservation released by the expiry or on cancel).

## Basket holds

- Each browser's basket gets a random id, kept with the basket in local storage. No accounts, no cookies.
- **Adding** a cushion calls `/api/hold`. It succeeds if the cushion is free, already held by this basket, or
  its hold has run out. Otherwise the cushion is not added and the button's place says it is in someone's
  basket (wording to match the site's tone).
- **A hold lasts 20 minutes** and is renewed for every cushion in the basket each time the visitor opens a
  page on the site. Someone actively shopping keeps their cushions; someone who walks away releases them
  20 minutes later. A visitor who comes back after that keeps their basket if nobody else took the cushion in
  between; if someone did, the basket says so and drops it.
- **Removing** a cushion releases its hold at once.
- **Starting checkout** turns the holds into a reservation that lasts as long as the Stripe session (30
  minutes). Finishing payment makes it a sale; the session running out or being cancelled makes the cushions
  free again.
- If `/api/hold` cannot be reached, the cushion is added in the browser as now and checkout does the check.
- To stop one person holding the whole shop, a basket can hold a limited number of cushions and holds are
  rate-limited (numbers left to the builder).
- Proposal, to confirm: 20 minutes, renewed on each page view.

## Who decides what is sold

- **WordPress** is what the client sees and controls: each cushion has a "Sold" toggle. The client ticks it
  for cushions sold elsewhere (markets, Instagram); the site ticks it after an online sale.
- **The stock database** holds baskets and checkouts and blocks double sales. A cushion with no row is available, so new
  cushions need nothing doing.
- **A cushion is shown as sold** if either says so.
- **Putting a cushion back on sale** (refund, return, mistake): the client unticks "Sold" in WordPress. The
  rebuild that follows sends the build's list of unsold cushions to an authenticated `/api/sync`, which
  clears any sold row for them, but only rows whose WordPress update has already gone through. That stops a
  rebuild from undoing a sale whose WordPress update is still waiting to be retried.

## Content model in WordPress

Deliberately limited. No ACF or other paid plugins: one small custom plugin of Patrick's registers the post
type and meta fields (`register_post_meta`, shown in the REST API), adds plain meta boxes, and uses
WordPress's own media picker for photo fields. The editor only offers what the site can show.

- **Cushion** (custom post type). Title is the name; slug is the address and the basket key, and must not
  change once published (the editor shows a warning). Fields: story (plain text), price in pounds (converted
  to pence at build), breed, size, cutout photos (ordered; first shows in the grid, second on hover), shoot
  photos (ordered), "Sold" (toggle; see "Who decides what is sold"). Menu order sets grid order. Unpublished
  cushions do not appear.
- **Story** (page): the text editor, limited to paragraphs, plus a photo field taking exactly four photos.
  The site places them as now: the first two side by side after the first paragraph, the second two after
  the third. With fewer paragraphs, the remaining photos follow the last one.
- **Contact** (page): the text editor, limited to paragraphs and links, plus one photo, placed after the text
  as now.
- **Terms, Privacy** (pages): the text editor, limited to paragraphs, headings, lists and links. No photos.
- **Slideshow** (a settings screen from the same plugin): an ordered list of photos.
- Text editors are WordPress's block editor restricted to those block types (or the classic editor; left to
  the builder). The build reads the text as paragraphs, headings, lists and links only, and ignores anything
  else.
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
   (hold, checkout, stripe-webhook, availability, sync) run on demand, plus the scheduled WordPress retry. Deployed from GitHub Actions with Wrangler. Domain moves to Cloudflare (`ow-en.co.uk`, to confirm),
   so the `/ow-en-co-uk` base path goes.
4. **Stock database.** Cloudflare D1, one table: slug, state (held, reserved, sold), basket id, session id,
   held-until time, and whether WordPress has been told of the sale. No row means available. Holding and
   reserving are single conditional writes so two visitors cannot both win. A reservation past its time counts as available even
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

- Unit: holds (first add wins, renewal, running out, release, limits), content schemas, WordPress-to-collection mapping (from saved sample responses), reservation logic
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
