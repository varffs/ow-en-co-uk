import {
  addToBasket,
  createBasketStore,
  formatPrice,
  removeFromBasket,
  totalPence,
  type BasketProduct,
} from '../lib/basket';

// Kept for the whole visit, so the basket survives browsing even if storage is blocked.
const store = createBasketStore(() => window.localStorage);

const all = (selector: string) => document.querySelectorAll<HTMLElement>(selector);
const catalogue = (): BasketProduct[] => JSON.parse(document.querySelector('#catalogue')?.textContent ?? '[]');
const countText = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

function announce(message: string) {
  const region = document.querySelector('#announce');
  if (region) region.textContent = message;
}

/** Makes everything on the page match the saved basket. */
function refresh(): { slugs: string[]; total: string } {
  const products = catalogue();
  const slugs = store.read(products);
  const total = formatPrice(totalPence(slugs, products));

  all('[data-basket-link]').forEach((link) => {
    link.hidden = slugs.length === 0;
    link.setAttribute('aria-label', `Basket, ${countText(slugs.length)}`);
  });
  all('[data-count]').forEach((el) => (el.textContent = String(slugs.length)));
  all('[data-add]').forEach((el) => (el.hidden = slugs.includes(el.dataset.add!)));
  all('[data-added]').forEach((el) => (el.hidden = !slugs.includes(el.dataset.added!)));
  all('[data-row]').forEach((el) => (el.hidden = !slugs.includes(el.dataset.row!)));
  all('[data-full]').forEach((el) => (el.hidden = slugs.length === 0));
  all('[data-empty]').forEach((el) => (el.hidden = slugs.length > 0));
  all('[data-total]').forEach((el) => (el.textContent = total));
  return { slugs, total };
}

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-add], [data-remove]');
  if (!button) return;
  const products = catalogue();
  const { add, remove, name } = button.dataset;

  if (add) {
    store.write(addToBasket(store.read(products), add, products));
    refresh();
    document.querySelector<HTMLElement>(`[data-added="${add}"]`)?.focus({ preventScroll: true });
    announce(`${name} added to your basket`);
  } else if (remove) {
    store.write(removeFromBasket(store.read(products), remove));
    const { slugs, total } = refresh();
    document.querySelector<HTMLElement>('[data-basket-page] h1')?.focus({ preventScroll: true });
    announce(slugs.length ? `Removed. Total ${total}` : 'Removed. Your basket is empty');
  }
});

// after-swap sets the new page up before it is seen; page-load covers the first visit.
document.addEventListener('astro:after-swap', refresh);
document.addEventListener('astro:page-load', refresh);
// Another tab changed the basket.
window.addEventListener('storage', refresh);
