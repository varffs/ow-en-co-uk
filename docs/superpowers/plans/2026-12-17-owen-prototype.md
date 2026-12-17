# Ow. En. Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, shareable prototype of the Ow. En. showcase and shop site, with checkout stubbed.

**Architecture:** Astro generates static pages from one JSON file of cushions. Astro's `ClientRouter` handles navigation so the background can fade between pages. Basket rules are pure functions over `localStorage`, with thin scripts connecting them to the page.

**Tech Stack:** Astro 7.5, TypeScript, plain CSS, sharp, Vitest 5, Playwright 1.66, GitHub Actions and Pages.

**Spec:** `docs/superpowers/specs/2026-12-17-owen-prototype-design.md`

## Global Constraints

- Node 22.23.4 or newer (24 in CI). No UI framework, no Tailwind.
- `site: 'https://varffs.github.io'`, `base: '/ow-en-co-uk'`. Every internal link and asset respects the base.
- Cream `#F9EFE5`, brown `#785112`, pale grey `#D9D9D9`, ink `#010202`, clay checkpoint `#C98B5E`, radius 5px.
- Navigation and buttons: Inter Regular 28px at drawn size. Body: Times New Roman 26px with serif fallback.
- No prototype or placeholder notices on pages. No cushion-to-page animation. No add-to-basket animation.
- No quantities anywhere. Button copy: "Add to basket", then "In your basket"; sold shows "Sold".
- Prices stored as whole pence.
- Reduced motion: instant changes, slideshow holds on first photo.
- Every page has `<meta name="robots" content="noindex">`.
- No Figma URLs and no original-size photos in the repo.
- Get user confirmation of the branch before the first commit, and again before creating the public repo.

## Review Focus

1. `localStorage` blocked or holding garbage: site works, basket starts empty (Tasks 2, 6).
2. Second link clicked mid-fade: final page has its correct background and visible text (Task 5).
3. A cushion in someone's basket becomes sold: it leaves the list, count and total (Tasks 2, 6).
4. A slideshow photo is slow or fails: brown logo stays, failed photo is skipped, never a blank slide (Task 4).
5. Browser back and forward between cream and brown pages: correct colour, one slideshow timer only (Tasks 4, 5).

## File Structure

```
astro.config.mjs  package.json  tsconfig.json  .gitignore  .nvmrc
.github/workflows/deploy.yml
scripts/process-photos.mjs        raw Figma exports -> web-sized webp
src/data/products.json            the cushions (edit this to update the shop)
src/data/slides.ts                home slideshow list
src/lib/products.ts               types, validation, image lookup
src/lib/basket.ts                 pure basket rules
src/lib/theme.ts                  which path is cream or brown
src/lib/slides.ts                 which slide comes next
src/scripts/{basket-ui,slideshow,background}.ts
src/styles/global.css
src/layouts/Base.astro
src/components/{Nav,BasketLink,HomeLink,Logo}.astro
src/pages/{index,story,contact,basket,checkout}.astro
src/pages/items/{index,[slug]}.astro
src/assets/{products,photos,brand}/
tests/*.test.ts  tests/e2e/site.spec.ts
```

---

### Task 1: Project, assets and product data

**Files:**
- Create: config files above, `scripts/process-photos.mjs`, `src/data/products.json`, `src/lib/products.ts`, `src/assets/**`
- Test: `tests/products.test.ts`

**Interfaces:**
- Produces, from `src/lib/products.ts`:
  - `type Product = { slug: string; name: string; story: string; price: number; breed: string; size: string; images: { file: string; alt: string }[]; status: 'available' | 'sold'; placeholder: boolean }`
  - `validateProducts(data: unknown): Product[]` throws with the offending slug and field
  - `products: Product[]`
  - `productImage(file: string): ImageMetadata` via `import.meta.glob`, throws if the file is missing

- [ ] **Step 1:** `git init -b main`. Install `astro@7.5.2`, `sharp`, `@fontsource-variable/inter`; dev `vitest`, `@playwright/test`, `@astrojs/check`, `typescript`. Scripts: `dev`, `build` (`astro check && astro build`), `preview`, `test` (`vitest run`), `test:e2e`. Ignore `node_modules`, `dist`, `.astro`, `raw/`, `test-results`.
- [ ] **Step 2: Export photos from Figma** with `download_assets` on each node, PNG, scale 0.4 for cushions and native size for photos, saved to git-ignored `raw/`. Cushion nodes run `603:5` to `603:67`, excluding the small duplicates. File names are `NN-A.png`, where A is 1 for First/Frist/FIrst, 2 Second, 3 Third, 4 Fourth. Check every export is non-empty and has alpha. Photos: `_DSF6934` (from 603:313), `7600` (603:4), `_DSF6957` (603:3). Illustration: 615:2.
- [ ] **Step 3: Download SVGs** to `src/assets/brand/`: `logo-wide.svg` (603:313), `logo-tablet.svg` (603:324), `logo-phone-owen.svg` and `logo-phone-est.svg` (603:335), `basket-figma.svg` (605:166). Leave contents unedited.
- [ ] **Step 4: Process photos:** `process-photos.mjs` writes webp at quality 88, alpha kept, max 1640px for cushions into `src/assets/products/`, and max 2800px for photos into `src/assets/photos/`. Expected: 27 cushions, 2 to 4 files each.
- [ ] **Step 5: Write failing tests:**

```ts
expect(products).toHaveLength(27);
expect(products.map(p => p.slug)).toEqual([1,2,3,4,5,...range(8,29)].map(n => `cushion-${n}`));
expect(products.every(p => p.images.length >= 2)).toBe(true);
expect(products.filter(p => p.status === 'sold').map(p => p.slug)).toEqual(['cushion-4']);
expect(new Set(products.map(p => p.price)).size).toBeGreaterThan(5);
expect(() => validateProducts([{ ...products[0], price: 400.5 }])).toThrow(/cushion-1.*price/);
expect(() => validateProducts([products[0], products[0]])).toThrow(/cushion-1.*duplicate/);
for (const p of products) for (const i of p.images) expect(existsSync(`src/assets/products/${i.file}`)).toBe(true);
```

- [ ] **Step 6:** Run `npm test`. Expected: FAIL.
- [ ] **Step 7: Write the data and `products.ts`.** Names "Cushion 1" and so on. Prices between 38000 and 46000 in steps of 500; cushion 1 is 40000 and cushion 2 is 45000. Breed and size "To confirm". Story: "Something to be said about this item. At least we can have some info about them." Alt text describes what each photo shows, written after looking at it. `placeholder: true`.
- [ ] **Step 8:** Run `npm test`. Expected: PASS.
- [ ] **Step 9:** Confirm the branch with the user, then commit, including the spec and this plan.

### Task 2: Basket rules

**Files:**
- Create: `src/lib/basket.ts`
- Test: `tests/basket.test.ts`

**Interfaces:**
- Produces:
  - `type BasketProduct = Pick<Product, 'slug' | 'price' | 'status'>`
  - `parseBasket(raw: string | null, catalogue: BasketProduct[]): string[]`
  - `addToBasket(slugs: string[], slug: string, catalogue: BasketProduct[]): string[]`
  - `removeFromBasket(slugs: string[], slug: string): string[]`
  - `totalPence(slugs: string[], catalogue: BasketProduct[]): number`
  - `formatPrice(pence: number): string`
  - `createBasketStore(getStorage: () => Storage): { read(c: BasketProduct[]): string[]; write(slugs: string[]): void }`, key `owen-basket`; falls back to memory when storage throws

- [ ] **Step 1: Write failing tests** with catalogue a (40000, available), b (45000, available), c (42000, sold):

```ts
expect(parseBasket('["a","a","zzz","c","b"]', cat)).toEqual(['a', 'b']);
for (const bad of [null, '', '{', '{"a":1}', '[1,null]']) expect(parseBasket(bad, cat)).toEqual([]);
expect(addToBasket(['a'], 'a', cat)).toEqual(['a']);
expect(addToBasket([], 'c', cat)).toEqual([]);
expect(removeFromBasket(['a', 'b'], 'a')).toEqual(['b']);
expect(totalPence(['a', 'b'], cat)).toBe(85000);
expect(formatPrice(85000)).toBe('£850');
expect(formatPrice(40050)).toBe('£400.50');
expect(formatPrice(120000)).toBe('£1,200');
const blocked = createBasketStore(() => { throw new Error('denied'); });
blocked.write(['a']); expect(blocked.read(cat)).toEqual(['a']);
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Run. Expected: PASS. **Step 5:** Commit.

### Task 3: Layout, Story, Contact and checkout stub

**Files:**
- Create: `src/lib/theme.ts`, `src/layouts/Base.astro`, `src/components/{Nav,HomeLink}.astro`, `src/styles/global.css`, `src/pages/{story,contact,checkout}.astro`, `playwright.config.ts`
- Test: `tests/theme.test.ts`, `tests/e2e/site.spec.ts`

**Interfaces:**
- Produces:
  - `themeForPath(pathname: string): 'cream' | 'brown'`; brown only for `/ow-en-co-uk/items`, with or without trailing slash
  - `Base.astro` props `{ title: string; description?: string; home?: boolean }`. It renders `<html data-theme>`, `<div id="backdrop" transition:persist>`, `<header>`, `<main>`, and `<script type="application/json" id="catalogue">` holding each product's slug, price and status
  - CSS variables `--bg`, `--ink`, `--nav`, `--checkpoint`

- [ ] **Step 1: Write failing tests.** Unit: items index is brown; `/items/cushion-1/`, home and story are cream. Playwright, against `astro preview` at 393, 834 and 1512 wide: each page returns 200, has noindex, no sideways scroll, its current link has `aria-current="page"`, and all internal links resolve under the base.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Build.** Navigation "Story, Items, Contact" at 54px/46px on desktop, 48px/43px tablet, centred 41px from top on phone; the commas are not links. `HomeLink` is a small `logo-wide.svg`, fixed bottom-left, labelled "Ow. En. home", absent on home. On item, basket and checkout pages it must not cover content at phone width; place it in normal flow there.
- [ ] **Step 4: Story** from 605:3: 644px column, photos (`7600`, then `_DSF6957`) side by side after the first paragraph, 468px tall on desktop, full width on phone. Copy verbatim with the three fixes: "wrapping", "starting off", "by-product".
- [ ] **Step 5:** Contact page: "Contact details to come". Checkout page: "This is where Stripe takes over. Nothing has been charged.", plus a link back to the basket.
- [ ] **Step 6:** Run. Expected: PASS. Compare Story with its frame at 1512x982. Commit.

### Task 4: Home slideshow

**Files:**
- Create: `src/data/slides.ts`, `src/lib/slides.ts`, `src/components/Logo.astro`, `src/scripts/slideshow.ts`, `src/pages/index.astro`
- Test: `tests/slides.test.ts`, extend `site.spec.ts`

**Interfaces:**
- Produces:
  - `slides: { image: ImageMetadata; alt: string }[]`
  - `nextReady(current: number, ready: boolean[]): number`: next loaded index, wrapping; returns `current` if no other is ready; `current` is -1 before the first
  - `Logo.astro` prop `{ tone: 'brown' | 'light' }`

Geometry: `--u` is `min(100vw / W, 100svh / H)` for the drawn size in play, and everything is centred. Logos are CSS masks filled with a colour.

| | W x H | Logo box | Photo | Light colour |
|---|---|---|---|---|
| Desktop, above 1024px wide | 1512x982 | 1070.75x635.7 | 805 tall, natural width | `#D9D9D9` |
| Tablet, 601 to 1024px | 834x1194 | 808.5x480 | 835 tall | `#F9EFE5` |
| Phone, up to 600px | 393x852 | 375.2x418 | 471 tall | `#F9EFE5` |

Phone logo box: `owen` at left 10.4%, top 0, 79.26% x 74.16%; `est` at left 0, top 74.16%, 100% x 25.84%.

- [ ] **Step 1: Write failing tests.**

```ts
expect(nextReady(-1, [false, true, true])).toBe(1);
expect(nextReady(2, [true, false, true])).toBe(0);
expect(nextReady(0, [true, false, false])).toBe(0);
```

Playwright: with photo requests held, the brown logo shows and no slide is active; once released, one slide is active; with the second photo aborted, slides 1 and 3 alternate; with reduced motion the first slide is still active after 11 seconds; after home, Story, back, only one change happens in 6 seconds.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Build.** Each slide is a centred, overflow-hidden box holding its photo and a light `Logo` aligned to the same centre as the brown one. Slides crossfade over 1200ms every 5000ms. A slide is ready after `img.decode()` resolves. Photos after the first load only once the first is showing. Pause while the tab is hidden; clear the timer on `astro:before-swap`.
- [ ] **Step 4:** On tablet and phone the brown logo fades out as the first photo fades in, because the design shows no logo outside the photo there. Pre-photo screens use the slideshow logo size, so nothing jumps.
- [ ] **Step 5:** Run. Expected: PASS. Compare with 603:313, 603:324 and 603:335 at drawn sizes: the colour switch must sit exactly on the photo edge. Commit.

### Task 5: Items grid, item page and background fade

**Files:**
- Create: `src/pages/items/{index,[slug]}.astro`, `src/scripts/background.ts`
- Test: extend `site.spec.ts`

**Interfaces:**
- Consumes: `products`, `productImage`, `formatPrice`, `themeForPath`, `#backdrop`
- Produces: item page button `<button data-add="{slug}">`, connected in Task 6

- [ ] **Step 1: Write failing Playwright tests:** grid shows 27 links; cushion 4 shows "Sold" in the grid and has no add button on its page; hovering a tile brings the second photo to opacity 1; Story to Items ends with backdrop `rgb(120, 81, 18)`; going back ends with `rgb(249, 239, 229)`; clicking Items then Story 100ms later ends cream, with `main` at opacity 1; reduced motion reaches the final colour within 50ms of the page swap.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Items page** from 605:60: white intro copy, two columns of 451px cream tiles, photo 334px inside, column gap 121px, row gap 136px, scaled fluidly; one column on phone. Second photo crossfades over 300ms inside `@media (hover: hover)`. Sold photo at 50% opacity, with "Sold" in the tile corner.
- [ ] **Step 4: Item page** from 605:145: photos stacked left at 439px; text right at 390px, sticky on desktop. Phone order: first photo, text and button, other photos. Detail lines are "Price: £400", "Breed: ...", "Size: ...".
- [ ] **Step 5: Background fade** in `background.ts`. Set `transition:animate="none"` on `<html>` so the browser's default crossfade stays out of the way.
  - `astro:before-preparation`: wrap `event.loader` so `main` fades out (200ms) while the page loads. If `themeForPath` differs between `from` and `to`, also fade `#backdrop` to `--checkpoint` (250ms).
  - `astro:after-swap`: backdrop to the destination colour (450ms), header colour old to new, `main` fades in (250ms).
  - Each new animation starts from the current computed colour and cancels the previous one. Same-theme navigation skips the checkpoint. Reduced motion skips all of it.
- [ ] **Step 6:** Run. Expected: PASS. Compare both pages with their frames. Commit.

### Task 6: Basket

**Files:**
- Create: `src/scripts/basket-ui.ts`, `src/components/BasketLink.astro`, `src/pages/basket.astro`, `src/assets/brand/basket-drawn.svg`
- Modify: `src/layouts/Base.astro`
- Test: extend `site.spec.ts`

**Interfaces:**
- Consumes: everything from `basket.ts`, `#catalogue`, `[data-add]`

- [ ] **Step 1: Write failing Playwright tests:** adding cushions 1 and 2 gives count 2 and total "£850"; both survive a reload; the button reads "In your basket" and leads to the basket; removing one gives "£400"; removing both shows the empty state; `localStorage` seeded with `["cushion-4","nope","cushion-1"]` gives count 1; with `localStorage` access throwing, add still works across an in-site navigation; Checkout reaches the stub page; the icon is absent when the basket is empty.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Basket page** from 605:166. The server renders a hidden row for every available cushion, with lazy photos; the script reveals those in the basket. Include "Your basket,", "Remove" links, "Total: £850", "Shipping added at checkout", Checkout button. Empty state: hand-drawn basket and a link to Items. After a removal, focus moves to the heading and the new total is announced.
- [ ] **Step 4: Icon.** Draw `basket-drawn.svg` as a simplified version of 615:2: double-line handle, rim, rounded body, about six heavy weave strokes, rounded ends, `currentColor`. Screenshot it at 42px on cream and brown. If it does not read as a basket, use `basket-figma.svg` and tell the user.
- [ ] **Step 5:** Connect the script on `astro:page-load`. Count is announced as "Basket, 2 items".
- [ ] **Step 6:** Run. Expected: PASS. Compare with the frame. Commit.

### Task 7: Full check and deploy

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md` (how to run it, how to edit cushions and slides)

- [ ] **Step 1:** Run `npm test && npm run build && npm run test:e2e`. Expected: all pass. Search `dist` for `figma.com`. Expected: none.
- [ ] **Step 2:** View every page at 393, 834, 1024 and 1512 wide. Fix mismatches. Check home's first photo is under about 600KB at desktop size.
- [ ] **Step 3:** Workflow on push to `main`: checkout v7, `withastro/action@v6`, `actions/deploy-pages@v5`, with `pages: write` and `id-token: write`. Unit tests run before the build.
- [ ] **Step 4:** Ask the user before going public. Then `gh repo create varffs/ow-en-co-uk --public --source . --push` and enable Pages with the Actions source. If the first run started before Pages was enabled, re-run it.
- [ ] **Step 5:** On the live URL, open a cushion link directly, add to basket, reload, and reach checkout. Send the user the link.
