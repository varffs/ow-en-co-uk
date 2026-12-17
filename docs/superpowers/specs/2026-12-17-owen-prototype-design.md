# Ow. En. website prototype: design

Status: approved by Patrick with changes, 2026-12-17 (changes are included below)
Date: 2026-12-17

Decisions are marked **[Patrick]** when he made them and **[Proposed]** when they are Claude's call and open to correction.

## Intent

Ow. En. is a tiny Dorset brand making one-of-a-kind sheepskin cushions. It needs a really minimal showcase and shop website.

This project is the first step: a working prototype that lets people *feel* the visual experience, built from existing Figma designs and shareable by link. It comes before the CMS, the data structure and the real checkout, and should help settle them. **[Patrick]**

## Goals

- Every designed page works and links together: home, Story, Items, single item, basket.
- It matches the Figma designs at their drawn sizes and behaves well between them.
- Moving around it feels considered: fades and transitional moments, at least one of them delightful or slightly surprising. **[Patrick]**
- It is live at a public GitHub Pages URL.
- The products file is a credible first draft of the CMS structure.

## Non-goals

- Real payments, Stripe integration, shipping rates, stock locking.
- A CMS or any admin screen.
- Custom domain, analytics, cookie banners, newsletter.
- The shop hover effect and Easter egg as finished ideas. Those are decided once there is code to look at. **[Patrick]** Simple versions are included here as starting points.

## Anti-goals

- Looking like a template shop. No badges, cards with shadows, carousels with arrows, or pop-ups.
- Motion that delays someone or gets in the way of buying.
- Unrequested extras: no prototype or placeholder notices on pages, no cushion-to-page animation, no add-to-basket animation. **[Patrick]**

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Astro (chosen)** | Real page per cushion, page transitions, CMS can plug in later. Interactive parts are small separate scripts. |
| React + Vite single-page app | Most freedom for continuous animation, but more JavaScript, and deep links and link previews need workarounds. |
| Plain HTML/CSS/JS | Fastest start, but 27 cushions need a home-made template system that would be thrown away. |

**[Patrick]** chose Astro because it lines up with what comes afterwards.

## Figma source

File key `w0pVEnzboEm2c4YE5E22Ss`, page `555:2`.

| Page | Desktop 1512x982 | Tablet 834x1194 | Phone 393x852 |
|---|---|---|---|
| Home, before photos load | 603:69 | 603:70 | 603:71 |
| Home, slideshow | 603:313, 605:35 | 603:324 | 603:335 |
| Story | 605:3 | none | none |
| Items | 605:60 | none | none |
| Single item | 605:145 | none | none |
| Basket | 605:166 | none | none |

Shared values: cream `#F9EFE5`, brown `#785112`, pale grey `#D9D9D9`, ink `#010202`, 5px corner radius. Navigation and buttons are Inter Regular 28px; body copy is Times New Roman 26px.

## Pages

### Every page

Top-left text navigation: "Story, Items, Contact", commas included, with the current page underlined. The logo is not in the navigation in Figma, so nothing there leads home. **[Proposed]** Leave that as designed on home; on other pages add a small logo mark, bottom-left, linking home.

A basket icon sits top-right on every page once the basket has something in it, with a small count. **[Proposed]** Patrick dislikes the current icon in 605:166 and wants the hand-drawn basket (615:2) used if it survives at small size. Try a simplified SVG of it with fewer, heavier weave strokes, judged at about 42px. If it does not read, keep the Figma icon for now and say so.


### Home

1. The page opens with the brown logo on cream.
2. When the first photo has fully loaded and decoded, it fades in, centred, behind the logo.
3. Photos crossfade on a slow loop, about 5 seconds each. **[Proposed]**

Logo colour switches exactly at the photo's edge. On desktop it is brown outside the photo and pale grey inside. On tablet and phone it is cream, so it disappears outside the photo. This is done in CSS by clipping, not with a blend mode: a blend would shift with each photo, while the design has flat colours. Each slide carries its own light copy of the logo, clipped to that slide and lined up with the brown one beneath, so slides of different widths crossfade correctly.

Phone uses the stacked logo arrangement from 603:335, which is a different drawing from the desktop one.

Slides: the stacked cushions (`_DSF6934`), the hide on the washing line (`7600`), the cushions in the doorway (`_DSF6957`). **[Proposed]** The third is borrowed from Story so the loop has three. More photos will come, so slides are a simple list that is easy to add to. **[Patrick]**

### Story

The copy from 605:3, with the two photos side by side after the first paragraph. Scrolls. On phone, photos stay side by side at full width.

**[Proposed]** Correct three apparent typos: "wapping" to "wrapping", "staring off" to "starting off", "bi-product" to "by-product".

### Items

Brown background, pale navigation, white intro copy, then a two-column grid of square cream tiles with each cushion's first photo. All 27 cushions appear. On phone the grid becomes one column. **[Proposed]**

Hover **[Patrick]**: the cushion crossfades to its second photo. Touch devices simply follow the link.

Sold cushions stay in the grid, slightly faded, with the word "Sold" in the tile corner. **[Proposed]**

### Single item

Photos stacked on the left; name, story, price, breed, size and button on the right. On desktop the text stays in view while photos scroll. On phone, the first photo comes first, then text and button, then the remaining photos. **[Proposed]**

The button reads **Add to basket** instead of Figma's "Buy now". **[Patrick]** Once added, it reads "In your basket" and leads to the basket. A sold cushion shows "Sold" in place of the button.

### Basket

As 605:166: "Your basket,", each cushion with name and price, total, Checkout button. Adds a small "Remove" text link per cushion. **[Patrick]** There are no quantities, because each cushion is one of a kind. The total is calculated; Figma's £950 for £400 + £450 is treated as placeholder arithmetic. A line under the total says "Shipping added at checkout". **[Proposed]**

Empty state: the hand-drawn basket illustration (615:2) and a link to Items. **[Proposed]**

**Checkout** leads to a plain page saying this is a prototype and payment will happen on Stripe from here. No form fields.

### Contact

Not designed. **[Proposed]** A plain text page in Story's style, with the line "Contact details to come" until real ones are supplied.

## Movement

- **Background colour.** Moving between cream and brown pages fades through a checkpoint colour before reaching the destination colour. **[Patrick]** The starting checkpoint is a warm clay, `#C98B5E`, about 700ms overall. **[Proposed]** Both are single named values so they can be tuned by eye. Page text fades out before the checkpoint and back in on the destination colour, because neither text colour reads well against the clay. Navigation stays visible and changes colour during the fade; its brief dip in contrast is accepted.
- Links respond immediately. Animation never blocks a click.
- Anyone with reduced motion switched on gets instant changes, and the slideshow holds on its first photo.

Browsers without page-transition support still get a fully working site.

## Products file

`src/data/products.json`, one entry per cushion:

| Field | Type | Notes |
|---|---|---|
| `slug` | text | permanent, used in the URL and basket |
| `name` | text | |
| `story` | text | |
| `price` | whole number | in pence, as Stripe expects |
| `breed` | text | |
| `size` | text | |
| `images` | ordered list | file and alt text; first is the grid photo |
| `status` | `available` or `sold` | |
| `placeholder` | yes/no | true until real details are supplied |

Figma has 27 numbered cushions: 1 to 5 and 8 to 29, each with two to four photos. The numbering gap is kept so entries match photo filenames.

**[Proposed]** Until real details arrive (Patrick may have a spreadsheet to import later): names are "Cushion 1" and so on, prices vary slightly around £400 **[Patrick]**, breed and size "To confirm", and story uses Figma's placeholder wording. One cushion is marked sold so that state can be seen.

## Build notes

- Current stable Astro, TypeScript, static output, plain CSS with custom properties. No UI framework and no Tailwind.
- The basket is a list of slugs in `localStorage`. Unknown or sold slugs are dropped on load. The site must work if storage is unavailable.
- Photos: source cutouts are 4096px transparent PNGs of about 13MB. Commit web-sized copies only, roughly 1600px on the long edge for cushions and 2000px or more for home photos, in a modern format at high quality. Serve smaller sizes to smaller screens. Originals stay in Figma.
- Asset download URLs from Figma are temporary and must not appear in the site.
- Inter is self-hosted. Times New Roman is a system font with a serif fallback.
- The site is served from a subfolder on GitHub Pages, so all links and assets must respect the base path `/ow-en-co-uk/`.
- **[Proposed]** Search engines are asked not to index the prototype.
- Accessibility basics: real links and buttons, alt text, visible focus, logo has a text equivalent.

## Hosting

Public repo `ow-en-co-uk` on the personal GitHub account `varffs`. **[Patrick: personal, public, Pages]** A GitHub Action builds and deploys on each push to `main`. The URL will be `https://varffs.github.io/ow-en-co-uk/`.

Public means the web-sized photos, copy and placeholder prices are visible to anyone.

Pages cannot run server code. The real shop will need a small server function to create Stripe sessions and prevent one cushion selling twice. That is a later project and does not affect this build.

## Done when

- Every page matches its Figma frame in a side-by-side check at the drawn size, and holds together at 393, 834 and 1512 wide and between.
- A visitor can go home, Items, item, add, basket, remove, checkout stub, with the basket surviving a reload.
- Direct links to any cushion work on the deployed site.
- Reduced motion is respected.
- Basket rules (add once, drop sold or unknown, total) have automated tests.

## Left to the builder

File layout, component split, exact easing, image tooling, fluid scaling between drawn sizes, and how page transitions are implemented.
