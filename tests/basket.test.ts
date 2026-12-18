import { describe, expect, test } from 'vitest';
import {
  addToBasket,
  basketId,
  createBasketStore,
  formatPrice,
  parseBasket,
  removeFromBasket,
  totalPence,
  type BasketProduct,
} from '../src/lib/basket';

const cat: BasketProduct[] = [
  { slug: 'a', price: 40000, sold: false },
  { slug: 'b', price: 45000, sold: false },
  { slug: 'c', price: 42000, sold: true },
];

describe('parseBasket', () => {
  test('drops repeats, unknown cushions and sold ones', () => {
    expect(parseBasket('["a","a","zzz","c","b"]', cat)).toEqual(['a', 'b']);
  });
  test.each([null, '', '{', '{"a":1}', '[1,null]'])('treats %j as empty', (raw) => {
    expect(parseBasket(raw, cat)).toEqual([]);
  });
});

test('a cushion can only be added once', () => {
  expect(addToBasket(['a'], 'a', cat)).toEqual(['a']);
  expect(addToBasket(['a'], 'b', cat)).toEqual(['a', 'b']);
});
test('a sold cushion cannot be added', () => {
  expect(addToBasket([], 'c', cat)).toEqual([]);
});
test('removing leaves the others', () => {
  expect(removeFromBasket(['a', 'b'], 'a')).toEqual(['b']);
});
test('total adds the prices', () => {
  expect(totalPence(['a', 'b'], cat)).toBe(85000);
  expect(totalPence([], cat)).toBe(0);
});
test.each([
  [85000, '£850'],
  [40050, '£400.50'],
  [120000, '£1,200'],
])('formats %i pence as %s', (pence, text) => {
  expect(formatPrice(pence)).toBe(text);
});

describe('createBasketStore', () => {
  test('saves to storage and reads back', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    } as unknown as Storage;
    createBasketStore(() => storage).write(['b']);
    expect(map.get('owen-basket')).toBe('["b"]');
    expect(createBasketStore(() => storage).read(cat)).toEqual(['b']);
  });
  test('keeps working in memory when storage is blocked', () => {
    const store = createBasketStore(() => {
      throw new Error('denied');
    });
    store.write(['a']);
    expect(store.read(cat)).toEqual(['a']);
  });
});

describe('basketId', () => {
  test('makes one id and keeps it', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } as Storage;
    const id = basketId(() => storage);
    expect(id).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(basketId(() => storage)).toBe(id);
  });
  test('still gives an id when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    expect(basketId(blocked)).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });
});
