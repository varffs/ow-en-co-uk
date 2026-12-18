import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4329/', viewport: { width: 1512, height: 982 } },
  webServer: {
    // A fresh local stock database each run, then the built site in Cloudflare's runtime.
    command: 'rm -rf .cloudflare/state && npm run db:local && npm run build && npx astro preview --port 4329 --ignore-lock',
    url: 'http://localhost:4329/story/',
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
