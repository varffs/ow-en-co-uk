import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4329/ow-en-co-uk/', viewport: { width: 1512, height: 982 } },
  webServer: {
    command: 'npx astro build && npx astro preview --port 4329 --ignore-lock',
    url: 'http://localhost:4329/ow-en-co-uk/story/',
    reuseExistingServer: false,
  },
});
