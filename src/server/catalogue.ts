import { getCollection } from 'astro:content';

/** Slugs of cushions on sale, as of the last build. */
export async function onSale(): Promise<Set<string>> {
  return new Set((await getCollection('products')).filter((e) => !e.data.sold).map((e) => e.data.slug));
}
