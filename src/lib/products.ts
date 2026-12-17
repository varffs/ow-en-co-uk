import type { ImageMetadata } from 'astro';
import data from '../data/products.json';

export type Product = {
  /** Permanent: used in the page address and in saved baskets. */
  slug: string;
  name: string;
  story: string;
  /** Whole pence, as Stripe expects. */
  price: number;
  breed: string;
  size: string;
  /** The first photo is the one shown in the grid; the second appears on hover. */
  images: { file: string; alt: string }[];
  status: 'available' | 'sold';
  /** Internal reminder that these details are not real yet. Never shown. */
  placeholder: boolean;
};

const isText = (v: unknown) => typeof v === 'string' && v.trim() !== '';

const checks: Record<keyof Product, (v: unknown) => boolean> = {
  slug: (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v),
  name: isText,
  story: isText,
  price: (v) => Number.isInteger(v) && (v as number) > 0,
  breed: isText,
  size: isText,
  images: (v) => Array.isArray(v) && v.length > 0 && v.every((i) => isText(i?.file) && isText(i?.alt)),
  status: (v) => v === 'available' || v === 'sold',
  placeholder: (v) => typeof v === 'boolean',
};

export function validateProducts(input: unknown): Product[] {
  if (!Array.isArray(input)) throw new Error('products.json must be a list');
  const seen = new Set<string>();
  input.forEach((item, index) => {
    const label = item?.slug ?? `entry ${index + 1}`;
    for (const [field, ok] of Object.entries(checks)) {
      if (!ok(item?.[field])) throw new Error(`products.json: ${label} has a bad "${field}"`);
    }
    if (seen.has(item.slug)) throw new Error(`products.json: ${label} is a duplicate slug`);
    seen.add(item.slug);
  });
  return input as Product[];
}

export const products = validateProducts(data);

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/products/*.webp', { eager: true });

export function productImage(file: string): ImageMetadata {
  const found = files[`../assets/products/${file}`];
  if (!found) throw new Error(`No photo called ${file} in src/assets/products`);
  return found.default;
}
