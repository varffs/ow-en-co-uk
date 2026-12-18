import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { formatPrice } from '../../src/lib/basket';

type Photo = { file: string; alt: string };
/** A cushion as the tests talk about it: photo file names, and on sale or not. */
export type Product = {
  slug: string;
  name: string;
  price: number;
  images: Photo[];
  shoot?: Photo[];
  status: 'available' | 'sold';
};

type Local = { slug: string; name: string; price: number; sold: boolean; order: number; images: { src: string; alt: string }[]; shoot?: { src: string; alt: string }[] };
const photos = (list: { src: string; alt: string }[]) => list.map(({ src, alt }) => ({ file: basename(src), alt }));

const local: Local[] = JSON.parse(readFileSync('src/content/local/products.json', 'utf8'));
export const products: Product[] = local
  .sort((a, b) => a.order - b.order)
  .map((p) => ({
    slug: p.slug,
    name: p.name,
    price: p.price,
    images: photos(p.images),
    ...(p.shoot ? { shoot: photos(p.shoot) } : {}),
    status: p.sold ? 'sold' : 'available',
  }));
const available = products.filter((p) => p.status === 'available');
/** Two cushions on sale, whatever the shop currently holds. */
export const [A, B] = available as [Product, Product];
export const sold = products.find((p) => p.status === 'sold');
export const price = (...items: Product[]) => formatPrice(items.reduce((sum, p) => sum + p.price, 0));
