import {
  addToBasket,
  basketId,
  createBasketStore,
  formatPrice,
  removeFromBasket,
  totalPence,
  type BasketProduct,
} from '../lib/basket';
import { cancelCheckout, checkout, holdOne, liveState, releaseOne, renewAll } from './holds';

// Kept for the whole visit, so the basket survives browsing even if storage is blocked.
const store = createBasketStore(() => window.localStorage);
const basket = basketId(() => window.localStorage);

type Entry = BasketProduct & { name: string };
const all = (selector: string) => document.querySelectorAll<HTMLElement>(selector);
const catalogue = (): Entry[] => JSON.parse(document.querySelector('#catalogue')?.textContent ?? '[]');
const countText = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** Cushions not in this basket that are in someone else's, or sold since the site was built. */
let unavailable = new Map<string, 'held' | 'sold'>();
const UNAVAILABLE_TEXT = { held: "In someone's basket", sold: 'Sold' };
const TILE_TEXT = { held: 'In a basket', sold: 'Sold' };

function announce(message: string) {
  const region = document.querySelector('#announce');
  if (region) region.textContent = message;
}

/** Makes everything on the page match the saved basket. */
function refresh(): { slugs: string[]; total: string } {
  const products = catalogue();
  const slugs = store.read(products);
  const total = formatPrice(totalPence(slugs, products));
  const away = (slug: string) => !slugs.includes(slug) && unavailable.get(slug);

  all('[data-basket-link]').forEach((link) => {
    link.hidden = slugs.length === 0;
    link.setAttribute('aria-label', `Basket, ${countText(slugs.length)}`);
  });
  all('[data-count]').forEach((el) => (el.textContent = String(slugs.length)));
  all('[data-add]').forEach((el) => (el.hidden = slugs.includes(el.dataset.add!) || !!away(el.dataset.add!)));
  all('[data-added]').forEach((el) => (el.hidden = !slugs.includes(el.dataset.added!)));
  all('[data-unavailable]').forEach((el) => {
    const state = away(el.dataset.unavailable!);
    el.hidden = !state;
    el.textContent = state ? UNAVAILABLE_TEXT[state] : '';
  });
  all('[data-tile]').forEach((el) => {
    const state = away(el.dataset.tile!);
    el.classList.toggle('sold', !!state || el.hasAttribute('data-sold'));
    const tag = el.querySelector<HTMLElement>('[data-live-tag]');
    if (tag) {
      tag.hidden = !state;
      tag.textContent = state ? TILE_TEXT[state] : '';
    }
  });
  all('[data-row]').forEach((el) => (el.hidden = !slugs.includes(el.dataset.row!)));
  all('[data-full]').forEach((el) => (el.hidden = slugs.length === 0));
  all('[data-empty]').forEach((el) => (el.hidden = slugs.length > 0));
  all('[data-total]').forEach((el) => (el.textContent = total));
  return { slugs, total };
}

/** Renews this basket's holds, drops any someone else took, and learns what others hold or bought. */
async function sync() {
  const products = catalogue();
  // Back from Stripe: after paying, the basket is done; after not paying, that checkout is closed first.
  if (document.querySelector('[data-thanks]')) store.write([]);
  const cancelled = new URLSearchParams(location.search).get('cancelled');
  if (cancelled) {
    await cancelCheckout(basket, cancelled);
    history.replaceState(history.state, '', location.pathname);
  }
  const renewed = await renewAll(basket, store.read(products));
  if (renewed?.lost.length) {
    let slugs = store.read(products);
    for (const slug of renewed.lost) slugs = removeFromBasket(slugs, slug);
    store.write(slugs);
    const names = renewed.lost.map((slug) => products.find((p) => p.slug === slug)?.name ?? slug);
    announce(`${names.join(' and ')} went to someone else while you were away`);
  }
  const live = await liveState();
  if (live) unavailable = new Map([...live.held.map((s) => [s, 'held'] as const), ...live.sold.map((s) => [s, 'sold'] as const)]);
  refresh();
}

/** Checkout: Stripe's page, or the cushions that went meanwhile, or a message to try again. */
async function startCheckout(button: HTMLButtonElement) {
  const products = catalogue();
  const error = document.querySelector<HTMLElement>('[data-checkout-error]');
  if (error) error.hidden = true;
  button.disabled = true;
  const result = await checkout(basket, store.read(products));
  if (result && 'url' in result) {
    location.href = result.url;
    return;
  }
  button.disabled = false;
  if (result && 'lost' in result) {
    let slugs = store.read(products);
    for (const slug of result.lost) slugs = removeFromBasket(slugs, slug);
    store.write(slugs);
    refresh();
    const names = result.lost.map((slug) => products.find((p) => p.slug === slug)?.name ?? slug);
    announce(`${names.join(' and ')} ${names.length === 1 ? 'is' : 'are'} no longer available, so we took ${names.length === 1 ? 'it' : 'them'} out of your basket`);
  } else if (error) {
    error.hidden = false;
    announce(error.textContent ?? '');
  }
}

document.addEventListener('click', async (event) => {
  const checkoutButton = (event.target as Element).closest<HTMLButtonElement>('[data-checkout]');
  if (checkoutButton) return startCheckout(checkoutButton);
  const button = (event.target as Element).closest<HTMLElement>('[data-add], [data-remove]');
  if (!button) return;
  const products = catalogue();
  const { add, remove, name } = button.dataset;

  if (add) {
    if ((await holdOne(basket, add)) === 'taken') {
      unavailable.set(add, 'held');
      refresh();
      announce(`${name} is in someone else's basket`);
      return;
    }
    store.write(addToBasket(store.read(products), add, products));
    refresh();
    button.parentElement?.querySelector<HTMLElement>('[data-added]')?.focus({ preventScroll: true });
    announce(`${name} added to your basket`);
  } else if (remove) {
    releaseOne(basket, remove);
    store.write(removeFromBasket(store.read(products), remove));
    const { slugs, total } = refresh();
    document.querySelector<HTMLElement>('[data-basket-page] h1')?.focus({ preventScroll: true });
    announce(slugs.length ? `Removed. Total ${total}` : 'Removed. Your basket is empty');
  }
});

// Now for the first visit, without waiting for photos, then before each new page is seen.
refresh();
document.addEventListener('astro:after-swap', refresh);
// Then check with the server: on the first page and after every page change.
document.addEventListener('astro:page-load', () => void sync());
// Another tab changed the basket.
window.addEventListener('storage', refresh);
