import type { ImageMetadata } from 'astro';
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import type { z } from 'astro/zod';
import type { block } from './schemas';

export type Photo = { src: ImageMetadata; alt: string };
export type Block = z.infer<typeof block>;
export type Product = CollectionEntry<'products'>['data'];

/** Cushions in shop order. */
export async function getProducts(): Promise<Product[]> {
  return (await getCollection('products')).map((e) => e.data).sort((a, b) => a.order - b.order);
}

export async function getPage(id: 'story' | 'contact' | 'shop' | 'terms' | 'privacy') {
  const entry = await getEntry('pages', id);
  if (!entry) throw new Error(`No ${id} page in the content`);
  return entry.data;
}

export async function getSlides(): Promise<Photo[]> {
  const entry = await getEntry('slides', 'home');
  if (!entry) throw new Error('No home slideshow in the content');
  return entry.data.photos;
}
