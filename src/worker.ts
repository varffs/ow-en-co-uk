// The Worker: Astro serves pages and /api/ routes; every 15 minutes a scheduled run tells WordPress about
// any sales it hasn't heard of yet (see src/server/sync.ts).
import { handle } from '@astrojs/cloudflare/handler';
import type { Env as ShopEnv } from './server/env';
import { requestRebuild } from './server/rebuild';
import { retryWordPress } from './server/sync';
import { markSold } from './server/wordpress';

export default {
  fetch: handle,
  async scheduled(_controller, env, ctx) {
    const shop = env as unknown as ShopEnv;
    ctx.waitUntil(
      retryWordPress({
        db: shop.DB,
        markSold: (slugs) => markSold(shop, slugs),
        rebuild: (reason) => requestRebuild(shop, reason),
      }),
    );
  },
} satisfies ExportedHandler<Env>;
