# Ow. En. content (WordPress plugin)

The site is built from this WordPress. The build reads it; visitors never do. No paid plugins.

## What it adds

- **Cushions** (menu): name, story, price in pounds, breed, size, cutout photos (first in the shop grid, second on
  hover), photo shoot pictures, Sold. The Order field sets the place in the shop grid. A published cushion's
  address is fixed, because saved baskets use it.
- **Pages** with these addresses: `story` (text plus exactly four photos, placed in pairs after paragraphs one and
  three), `contact` (text plus one photo), `shop` (the line above the grid), `terms` and `privacy` (paragraphs,
  headings and lists). The text editor only offers what the site shows.
- **Settings > Ow. En.**: the home slideshow (in order), and the GitHub repository and token for rebuilds.
- Every photo needs a description (alt text in the media library); the site's build stops and names any without.

## Endpoints

- `GET /wp-json/owen/v1/content`: everything the build needs, published content only. Public.
- `POST /wp-json/owen/v1/sold` `{ "slugs": [...] }`: marks cushions sold. Needs the `owen_mark_sold` capability.

## Setting it up

1. Install and activate the plugin (copy this folder to `wp-content/plugins/`).
2. Create the five pages with the addresses above.
3. Users > Add user: role **Ow. En. shop**. On its profile, add an application password; the shop's Worker
   uses it (Cloudflare secrets `WP_SOLD_USER`, `WP_SOLD_PASSWORD`). This user can mark cushions sold, nothing else.
4. In GitHub, make a fine-grained token for this repository with only **Actions: Read and write**. It can start
   the deploy workflow but not change any code. Put it in Settings > Ow. En., with the repository as `owner/name`.

After each save the site rebuilds about two minutes later; several saves in a row make one rebuild.

## Checking it

`npm run test:wp` boots WordPress Playground (no Docker) with this plugin and sample content
(`wordpress/test/setup.php`), checks the endpoints, permissions, address lock and rebuild signal, and saves the
content endpoint's response to `tests/fixtures/wp/content.json` for the site's loader tests.
