import { expect, test } from './fixtures';
import { products } from './data';

const pages = [
  { path: '', current: null },
  { path: 'story/', current: 'Story' },
  { path: 'shop/', current: 'Shop' },
  { path: `shop/${products[0]!.slug}/`, current: null },
  { path: 'contact/', current: 'Contact' },
  { path: 'basket/', current: null },
  { path: 'basket/thanks/', current: null },
  { path: 'terms/', current: null },
  { path: 'privacy/', current: null },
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

test('the logo signs off Story and Contact, and appears on no other inner page', async ({ page }) => {
  for (const { path } of pages.slice(1)) {
    await page.goto(path);
    const logo = page.getByRole('link', { name: 'Ow. En. home' });
    if (!/story|contact/.test(path)) {
      await expect(logo, path).toHaveCount(0);
      continue;
    }
    const sign = (await logo.boundingBox())!;
    const text = (await page.locator('.column > p').last().boundingBox())!;
    expect(sign.y).toBeGreaterThan(text.y + text.height);
    expect(Math.abs(sign.x - text.x)).toBeLessThan(1);
  }
  await page.goto('story/');
  await page.getByRole('link', { name: 'Ow. En. home' }).click();
  await expect(page.locator('.stage')).toBeVisible();
});

for (const [width, atLeast] of [[393, 180], [834, 350], [1512, 580]] as const) {
  test(`Story photos are apart and level at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 982 });
    await page.goto('story/');
    const [left, right] = await page
      .locator('.row')
      .first()
      .locator('img')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(right!.left - left!.right).toBeGreaterThanOrEqual(8);
    expect(left!.width).toBeGreaterThan(atLeast);
    expect(Math.abs(left!.height - right!.height)).toBeLessThan(1.5);
  });
}

test('Story has a landscape and portrait pair after the third paragraph', async ({ page }) => {
  await page.goto('story/');
  const order = await page.locator('.column > p, .column > .row').evaluateAll((els) => els.map((el) => el.tagName));
  expect(order).toEqual(['P', 'DIV', 'P', 'P', 'DIV', 'P']);
  const shapes = await page
    .locator('.row')
    .last()
    .locator('img')
    .evaluateAll((els) => els.map((el) => el.clientWidth > el.clientHeight));
  expect(shapes).toEqual([true, false]);
});

test('Contact has one landscape photo', async ({ page }) => {
  await page.goto('contact/');
  const photo = page.locator('main img');
  await expect(photo).toHaveCount(1);
  const box = (await photo.boundingBox())!;
  expect(box.width).toBeGreaterThan(box.height);
});

test('every page but the home page links to the terms and privacy pages at the foot', async ({ page }) => {
  for (const { path } of pages) {
    await page.goto(path);
    const foot = page.locator('footer');
    if (!path) {
      await expect(foot).toHaveCount(0);
      continue;
    }
    await expect(foot.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', /\/terms\/$/);
    await expect(foot.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', /\/privacy\/$/);
    const bottom = (await foot.boundingBox())!;
    const content = (await page.locator('main').boundingBox())!;
    expect(bottom.y).toBeGreaterThanOrEqual(content.y + content.height - 1);
  }
  await page.goto('story/');
  await page.locator('footer').getByRole('link', { name: 'Terms' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terms and conditions,');
});

test('api is live', async ({ request }) => {
  const response = await request.get('api/health/');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true, db: true });
});

test('putting cushions back on sale needs the deploy secret', async ({ request }) => {
  const response = await request.post('api/sync/', { data: { unsold: ['cushion-1'] } });
  expect(response.status()).toBe(401);
});
