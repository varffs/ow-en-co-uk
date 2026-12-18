import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { pageSchema, productSchema, slidesSchema } from './lib/schemas';
import { wordpress } from './loaders/wordpress';

// Content comes from WordPress when WP_URL is set (real builds), otherwise from src/content/local/ (tests,
// working offline). Both give the same shapes (src/lib/schemas.ts).
const wp = process.env.WP_URL ? wordpress(process.env.WP_URL) : undefined;
const local = (name: string) => file(`src/content/local/${name}.json`);

export const collections = {
  products: defineCollection({ loader: wp?.products ?? local('products'), schema: ({ image }) => productSchema(image()) }),
  pages: defineCollection({ loader: wp?.pages ?? local('pages'), schema: ({ image }) => pageSchema(image()) }),
  slides: defineCollection({ loader: wp?.slides ?? local('slides'), schema: ({ image }) => slidesSchema(image()) }),
};
