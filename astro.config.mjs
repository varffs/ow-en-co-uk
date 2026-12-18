import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://owen-shop.workers.dev',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  // Pages are prerendered at build; only src/pages/api/* run on request.
  // Photos are resized with sharp at build ('compile'), so no Cloudflare Images binding is needed.
  adapter: cloudflare({ imageService: 'compile' }),
  session: false,
});
