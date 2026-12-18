import { bindings, defineConfig } from 'cf/config';

/** The stock database's id on the client's account (set in CI); locally a fixed stand-in id. */
const D1_ID = process.env.OWEN_D1_ID || '00000000-0000-4000-8000-000000000000';

// The Worker that serves the site and its /api/ routes, on the client's Cloudflare account.
export default defineConfig({
  worker: {
    name: 'owen-shop',
    compatibilityDate: '2026-12-01',
    env: {
      /** Holds, checkout reservations and sales (see migrations/). */
      DB: bindings.d1({ name: 'owen-stock', id: D1_ID }),
      /** At most 30 basket requests a minute per basket (src/pages/api/hold.ts). */
      HOLD_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 30, period: 60 } }),
      /** At most 10 new holds a minute from one network address, however many basket ids it makes up. */
      ADD_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 10, period: 60 } }),
    },
  },
});
