/** What the browser needs to know about each cushion to run the basket. */
export type BasketProduct = { slug: string; price: number; sold: boolean };

const KEY = 'owen-basket';

const canBuy = (slug: unknown, catalogue: BasketProduct[]) =>
  catalogue.some((p) => p.slug === slug && !p.sold);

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

const ID_KEY = 'owen-basket-id';
let memoryId: string | undefined;

/** This browser's basket id, for holding cushions on the server. Random, made once, kept with the basket. */
export function basketId(getStorage: () => Storage): string {
  try {
    const storage = getStorage();
    const saved = storage.getItem(ID_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
    const id = crypto.randomUUID();
    storage.setItem(ID_KEY, id);
    return id;
  } catch {
    return (memoryId ??= crypto.randomUUID());
  }
}
