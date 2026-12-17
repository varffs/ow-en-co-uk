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
  images: Photos;
  /** Photo-shoot pictures of this cushion, from src/assets/photos. Shown on its page only. */
  shoot?: Photos;
  status: 'available' | 'sold';
  /** Internal reminder that these details are not real yet. Never shown. */
  placeholder: boolean;
};

type Photos = { file: string; alt: string }[];

const isText = (v: unknown) => typeof v === 'string' && v.trim() !== '';

const arePhotos = (v: unknown): v is Photos => Array.isArray(v) && v.every((i) => isText(i?.file) && isText(i?.alt));

const checks: Record<keyof Product, (v: unknown) => boolean> = {
  slug: (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v),
  name: isText,
  story: isText,
  price: (v) => Number.isInteger(v) && (v as number) > 0,
  breed: isText,
  size: isText,
  images: (v) => arePhotos(v) && v.length > 0,
  shoot: (v) => v === undefined || arePhotos(v),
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

type Files = Record<string, { default: ImageMetadata }>;
const productFiles: Files = import.meta.glob('../assets/products/*.webp', { eager: true });
const shootFiles: Files = import.meta.glob('../assets/photos/*.webp', { eager: true });

function find(files: Files, folder: string, file: string): ImageMetadata {
  const found = files[`../assets/${folder}/${file}`];
  if (!found) throw new Error(`No photo called ${file} in src/assets/${folder}`);
  return found.default;
}

export const productImage = (file: string) => find(productFiles, 'products', file);
export const shootImage = (file: string) => find(shootFiles, 'photos', file);
