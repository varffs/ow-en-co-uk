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
    },
  },
});
