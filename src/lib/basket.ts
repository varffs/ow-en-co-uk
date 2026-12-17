import type { Product } from './products';

export type BasketProduct = Pick<Product, 'slug' | 'price' | 'status'>;

const KEY = 'owen-basket';

const canBuy = (slug: unknown, catalogue: BasketProduct[]) =>
  catalogue.some((p) => p.slug === slug && p.status === 'available');

/** Reads a saved basket, dropping anything that can no longer be bought. */
export function parseBasket(raw: string | null, catalogue: BasketProduct[]): string[] {
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved)].filter((slug) => canBuy(slug, catalogue));
}

export function addToBasket(slugs: string[], slug: string, catalogue: BasketProduct[]): string[] {
  return slugs.includes(slug) || !canBuy(slug, catalogue) ? slugs : [...slugs, slug];
}

export function removeFromBasket(slugs: string[], slug: string): string[] {
  return slugs.filter((s) => s !== slug);
}

export function totalPence(slugs: string[], catalogue: BasketProduct[]): number {
  return catalogue.filter((p) => slugs.includes(p.slug)).reduce((sum, p) => sum + p.price, 0);
}

export function formatPrice(pence: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
  }).format(pence / 100);
}

/** Saves the basket in the browser, or in memory if the browser blocks storage. */
export function createBasketStore(getStorage: () => Storage) {
  let memory: string | null = null;
  return {
    read(catalogue: BasketProduct[]): string[] {
      let raw = memory;
      try {
        raw = getStorage().getItem(KEY);
      } catch {}
      return parseBasket(raw, catalogue);
    },
    write(slugs: string[]): void {
      memory = JSON.stringify(slugs);
      try {
        getStorage().setItem(KEY, memory);
      } catch {}
    },
  };
}
