import { bindings, defineConfig, triggers } from 'cf/config';

/** The stock database's id on the client's account (set in CI); locally a fixed stand-in id. */
const D1_ID = process.env.OWEN_D1_ID || '00000000-0000-4000-8000-000000000000';

// The Worker that serves the site and its /api/ routes, on the client's Cloudflare account.
export default defineConfig({
  worker: {
    name: 'owen-shop',
    compatibilityDate: '2026-12-01',
    entrypoint: './src/worker.ts',
    // Retries telling WordPress about sales (src/server/sync.ts).
    triggers: [triggers.scheduled({ schedule: '*/15 * * * *' })],
    env: {
      /** Holds, checkout reservations and sales (see migrations/). */
      DB: bindings.d1({ name: 'owen-stock', id: D1_ID }),
      /** At most 30 basket requests a minute per basket (src/pages/api/hold.ts). */
      HOLD_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 30, period: 60 } }),
      /** At most 10 new holds a minute from one network address, however many basket ids it makes up. */
      ADD_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 10, period: 60 } }),
      /** The site's own address, for Stripe's return links and product photos. */
      SITE_URL: bindings.text(process.env.SITE_URL || 'http://localhost:4329'),
      /** Stripe shipping rate ids, comma separated, created in the Stripe dashboard. */
      SHIPPING_RATES: bindings.text(process.env.SHIPPING_RATES || ''),
      /** Countries Stripe Checkout accepts delivery addresses for, comma separated. */
      SHIPPING_COUNTRIES: bindings.text(process.env.SHIPPING_COUNTRIES || 'GB'),
      /** Stripe restricted key (rk_…): Checkout Sessions write. */
      STRIPE_KEY: bindings.secret(),
      /** Signing secret of the Stripe webhook endpoint (whsec_…). */
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      /** WordPress, and the shop user that may mark cushions sold (application password). */
      WP_URL: bindings.text(process.env.WP_URL || ''),
      WP_SOLD_USER: bindings.secret(),
      WP_SOLD_PASSWORD: bindings.secret(),
      /** Starting a rebuild: this repository, and a token with only Actions: Read and write. */
      GITHUB_REPO: bindings.text(process.env.GITHUB_REPOSITORY || 'varffs/ow-en-co-uk'),
      GITHUB_TOKEN: bindings.secret(),
      /** Shared with the deploy workflow, which calls /api/sync/ after each deploy. */
      SYNC_SECRET: bindings.secret(),
    },
  },
});
