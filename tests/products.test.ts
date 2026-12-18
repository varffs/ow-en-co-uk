import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { z } from 'astro/zod';
import { describe, expect, test } from 'vitest';
import { pageSchema, productSchema, slidesSchema } from '../src/lib/schemas';

// In the real collections `src` is an image(); here a path is enough.
const products = productSchema(z.string());
const pages = pageSchema(z.string());
const slides = slidesSchema(z.string());

const read = (name: string) => JSON.parse(readFileSync(`src/content/local/${name}.json`, 'utf8'));
const local = { products: read('products'), pages: read('pages'), slides: read('slides') };
const exists = (src: string) => existsSync(resolve(dirname('src/content/local/x.json'), src));

describe('local content', () => {
  test('is valid', () => {
    for (const p of local.products) products.parse(p);
    for (const p of local.pages) pages.parse(p);
    for (const s of local.slides) slides.parse(s);
  });
  test('every photo it names exists', () => {
    const photos = [
      ...local.products.flatMap((p: any) => [...p.images, ...(p.shoot ?? [])]),
      ...local.pages.flatMap((p: any) => p.photos ?? []),
      ...local.slides.flatMap((s: any) => s.photos),
    ];
    expect(photos.length).toBeGreaterThan(50);
    for (const { src } of photos) expect(exists(src), src).toBe(true);
  });
  test('slugs are unique', () => {
    const slugs = local.products.map((p: any) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('product schema', () => {
  const good = () => structuredClone(local.products[0]);
  test('price must be whole pence', () => {
    expect(() => products.parse({ ...good(), price: 400.5 })).toThrow();
  });
  test('slug is lower case letters, numbers and dashes', () => {
    expect(() => products.parse({ ...good(), slug: 'Cushion 1' })).toThrow();
  });
  test('needs at least one photo', () => {
    expect(() => products.parse({ ...good(), images: [] })).toThrow();
  });
  test('every photo needs a description', () => {
    expect(() => products.parse({ ...good(), shoot: [{ src: 'x.webp', alt: ' ' }] })).toThrow();
  });
  test('shoot photos are optional', () => {
    const { shoot: _, ...without } = good();
    expect(products.parse(without).shoot).toEqual([]);
  });
  test('sold is yes or no', () => {
    expect(() => products.parse({ ...good(), sold: 'sold' })).toThrow();
  });
});

describe('page schema', () => {
  const story = () => structuredClone(local.pages.find((p: any) => p.id === 'story'));
  test('story needs exactly four photos', () => {
    expect(() => pages.parse({ ...story(), photos: story().photos.slice(0, 3) })).toThrow(/four|4/);
  });
  test('contact needs exactly one photo', () => {
    const contact = local.pages.find((p: any) => p.id === 'contact');
    expect(() => pages.parse({ ...contact, photos: [] })).toThrow(/one|1/);
  });
  test('there is a shop page, text only', () => {
    const shop = local.pages.find((p: any) => p.id === 'shop');
    expect(shop?.blocks.length).toBeGreaterThan(0);
    expect(() => pages.parse({ ...shop, photos: story().photos.slice(0, 1) })).toThrow();
  });
  test('terms have no photos', () => {
    const terms = local.pages.find((p: any) => p.id === 'terms');
    expect(() => pages.parse({ ...terms, photos: story().photos.slice(0, 1) })).toThrow();
  });
  test('text is paragraphs, headings and lists only', () => {
    expect(() => pages.parse({ ...story(), blocks: [{ type: 'table', html: 'x' }] })).toThrow();
  });
});
