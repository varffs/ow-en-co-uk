import { expect, test } from '@playwright/test';
import { products } from './data';

const pages = [
  { path: '', current: null },
  { path: 'story/', current: 'Story' },
  { path: 'items/', current: 'Items' },
  { path: `items/${products[0]!.slug}/`, current: null },
  { path: 'contact/', current: 'Contact' },
  { path: 'basket/', current: null },
  { path: 'checkout/', current: null },
];

for (const width of [393, 834, 1512]) {
  for (const { path, current } of pages) {
    test(`/${path} holds together at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
      const marked = page.locator('header [aria-current="page"]');
      if (current) await expect(marked).toHaveText(current);
      else await expect(marked).toHaveCount(0);
    });
  }
}

test('every internal link works', async ({ page, request }) => {
  const found = new Set<string>();
  for (const { path } of pages) {
    await page.goto(path);
    const links = await page.locator('a[href]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    links.filter((l) => l.startsWith('http://localhost')).forEach((l) => found.add(l));
  }
  expect(found.size).toBeGreaterThan(5);
  for (const link of found) expect((await request.get(link)).status(), link).toBe(200);
});
