import { z } from 'astro/zod';

// Shapes of the site's content. Both the local JSON and the WordPress loader must produce these.
// `img` is Astro's image() in the real collections, so photos are optimised like any other.

const text = z.string().trim().min(1);
/** Inline HTML limited to a[href], em, strong and br (the WordPress loader enforces it). */
const inline = z.string();

const photo = <I extends z.ZodType>(img: I) => z.object({ src: img, alt: text });

export const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), html: inline }),
  z.object({ type: z.literal('heading'), text }),
  z.object({ type: z.literal('list'), items: z.array(inline).min(1) }),
]);

export const productSchema = <I extends z.ZodType>(img: I) =>
  z.object({
    /** Permanent: the page address and the basket key. */
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: text,
    story: text,
    /** Whole pence. */
    price: z.number().int().positive(),
    breed: text,
    size: text,
    /** First shows in the shop grid, second on hover. */
    images: z.array(photo(img)).min(1),
    shoot: z.array(photo(img)).default([]),
    sold: z.boolean(),
    /** Position in the shop grid. */
    order: z.number().int(),
  });

/** How many photos each page takes; the site places them itself. */
export const PAGE_PHOTOS = { story: 4, contact: 1, shop: 0, terms: 0, privacy: 0 } as const;
const words = ['no', 'one', 'two', 'three', 'four'];

export const pageSchema = <I extends z.ZodType>(img: I) =>
  z
    .object({
      id: z.enum(['story', 'contact', 'shop', 'terms', 'privacy']),
      blocks: z.array(block).min(1),
      photos: z.array(photo(img)).default([]),
    })
    .superRefine((page, ctx) => {
      const want = PAGE_PHOTOS[page.id];
      if (page.photos.length !== want)
        ctx.addIssue({ code: 'custom', path: ['photos'], message: `${page.id} needs exactly ${words[want]} photo${want === 1 ? '' : 's'}` });
    });

export const slidesSchema = <I extends z.ZodType>(img: I) =>
  z.object({ id: z.literal('home'), photos: z.array(photo(img)).min(1) });
