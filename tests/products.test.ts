import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { productImage, products, validateProducts } from '../src/lib/products';

describe('cushion data', () => {
  test('every photo listed exists and is described', () => {
    expect(products.length).toBeGreaterThan(0);
    for (const p of products) {
      for (const i of p.images) {
        expect(existsSync(`src/assets/products/${i.file}`), i.file).toBe(true);
        expect(i.alt.length, i.file).toBeGreaterThan(0);
      }
      for (const i of p.shoot ?? []) {
        expect(existsSync(`src/assets/photos/${i.file}`), i.file).toBe(true);
      }
    }
  });
});

describe('validateProducts', () => {
  const good = () => ({ ...structuredClone(products[0]!), slug: 'first' });

  test('names the cushion and field when a price is not whole pence', () => {
    expect(() => validateProducts([{ ...good(), price: 400.5 }])).toThrow(/first.*price/);
  });
  test('rejects duplicate slugs', () => {
    expect(() => validateProducts([good(), good()])).toThrow(/first.*duplicate/);
  });
  test('rejects an unknown status', () => {
    expect(() => validateProducts([{ ...good(), status: 'gone' }])).toThrow(/first.*status/);
  });
  test('rejects a cushion with no photos', () => {
    expect(() => validateProducts([{ ...good(), images: [] }])).toThrow(/first.*images/);
  });
  test('shoot photos are optional, but must be described', () => {
    const { shoot: _, ...without } = good();
    expect(() => validateProducts([without])).not.toThrow();
    expect(() => validateProducts([{ ...good(), shoot: [{ file: '1.webp', alt: '' }] }])).toThrow(/first.*shoot/);
  });
});

test('productImage names a missing file', () => {
  expect(() => productImage('nope.webp')).toThrow(/nope\.webp/);
});
