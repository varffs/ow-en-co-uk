import { readFileSync } from 'node:fs';
import { formatPrice } from '../../src/lib/basket';
import type { Product } from '../../src/lib/products';

export const products: Product[] = JSON.parse(readFileSync('src/data/products.json', 'utf8'));
const available = products.filter((p) => p.status === 'available');
/** Two cushions on sale, whatever the shop currently holds. */
export const [A, B] = available as [Product, Product];
export const sold = products.find((p) => p.status === 'sold');
export const price = (...items: Product[]) => formatPrice(items.reduce((sum, p) => sum + p.price, 0));
