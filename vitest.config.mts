import { getViteConfig } from 'astro/config';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      // Site code: through Astro's Vite setup, so astro:content and friends resolve.
      getViteConfig({ test: { name: 'site', include: ['tests/*.test.ts'] } } as never) as never,
      // Server code against a local D1 (Miniflare), in plain Node: Astro's Cloudflare setup would
      // resolve Miniflare's own dependencies for the Worker runtime.
      { test: { name: 'server', include: ['tests/server/*.test.ts'] } },
    ],
  },
});
