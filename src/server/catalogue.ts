import { getCollection } from 'astro:content';

/** Slugs of cushions on sale, as of the last build. */
export async function onSale(): Promise<Set<string>> {
  return new Set((await getCollection('products')).filter((e) => !e.data.sold).map((e) => e.data.slug));
}

/** Cushions on sale with what Stripe Checkout shows: name, price in pence and the first photo. */
export async function forCheckout(siteUrl: string) {
  const entries = (await getCollection('products')).filter((e) => !e.data.sold);
  return new Map(
    entries.map(({ data }) => [
      data.slug,
      { slug: data.slug, name: data.name, price: data.price, image: new URL(data.images[0]!.src.src, siteUrl).href },
    ]),
  );
}
