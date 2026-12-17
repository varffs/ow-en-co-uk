import { expect, test, type Page } from '@playwright/test';

const active = '.slide.is-active';
const activeIndex = (page: Page) =>
  page.locator('.slide').evaluateAll((s) => s.findIndex((el) => el.classList.contains('is-active')));

test('shows the brown logo alone until a photo has loaded', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(/stack.*\.webp/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('', { waitUntil: 'commit' });
  await expect(page.locator('.stage > .logo')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator(active)).toHaveCount(0);
  release();
  await expect(page.locator(active)).toHaveCount(1);
});

test('a photo that fails to load is skipped', async ({ page }) => {
  await page.route(/washing-line.*\.webp/, (route) => route.abort());
  await page.goto('');
  const seen = new Set<number>();
  const end = Date.now() + 12000;
  while (Date.now() < end) {
    seen.add(await activeIndex(page));
    await page.waitForTimeout(200);
  }
  seen.delete(-1);
  expect([...seen].sort()).toEqual([0, 2]);
});

test('holds on the first photo with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await expect(page.locator(active)).toHaveCount(1);
  await page.waitForTimeout(6500);
  expect(await activeIndex(page)).toBe(0);
});

test('coming back to home leaves one slideshow running', async ({ page }) => {
  await page.goto('');
  await expect(page.locator(active)).toHaveCount(1);
  await page.getByRole('link', { name: 'Story' }).click();
  await expect(page).toHaveURL(/story/);
  await page.goBack();
  await expect(page.locator(active)).toHaveCount(1);
  let changes = 0;
  let last = await activeIndex(page);
  const end = Date.now() + 8500;
  while (Date.now() < end) {
    const now = await activeIndex(page);
    if (now !== last) changes++;
    last = now;
    await page.waitForTimeout(100);
  }
  expect(changes).toBe(1);
});

for (const [w, h, tone] of [
  [1512, 982, 'rgb(217, 217, 217)'],
  [834, 1194, 'rgb(249, 239, 229)'],
  [393, 852, 'rgb(249, 239, 229)'],
] as const) {
  test(`logo inside the photo lines up with the one behind at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('');
    await expect(page.locator(active)).toHaveCount(1);
    const boxes = await page.evaluate(() =>
      ['.stage > .logo', '.slide.is-active .logo'].map((s) => {
        const r = document.querySelector(s)!.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height];
      }),
    );
    boxes[0]!.forEach((v, i) => expect(Math.abs(v - boxes[1]![i]!)).toBeLessThan(0.6));
    const fill = await page
      .locator(`${active} .logo .mark:visible`)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fill).toBe(tone);
  });
}

test('landscape tablets and phones get the desktop arrangement', async ({ page }) => {
  for (const [width, height] of [[1024, 768], [852, 393]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('');
    await expect(page.locator(active)).toHaveCount(1);
    await expect(page.locator('.stage > .logo .wide')).toBeVisible();
    await expect(page.locator('.stage > .logo')).toHaveCSS('opacity', '1');
  }
});

test('arriving before the previous page finished loading still runs one slideshow', async ({ page }) => {
  await page.route(/\/_astro\/\d\d-.*\.webp/, async (route) => {
    await new Promise((r) => setTimeout(r, 8500));
    await route.continue().catch(() => {});
  });
  await page.goto('');
  await page.locator('header').getByRole('link', { name: 'Items' }).click();
  await expect(page).toHaveURL(/items/);
  await page.goBack();
  await expect(page.locator(active)).toHaveCount(1);
  const end = Date.now() + 14000;
  while (Date.now() < end) {
    expect(await page.locator(active).count()).toBe(1);
    await page.waitForTimeout(150);
  }
});
