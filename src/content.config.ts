import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { pageSchema, productSchema, slidesSchema } from './lib/schemas';

const local = (name: string) => file(`src/content/local/${name}.json`);

export const collections = {
  products: defineCollection({ loader: local('products'), schema: ({ image }) => productSchema(image()) }),
  pages: defineCollection({ loader: local('pages'), schema: ({ image }) => pageSchema(image()) }),
  slides: defineCollection({ loader: local('slides'), schema: ({ image }) => slidesSchema(image()) }),
};
