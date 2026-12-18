import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { A, B, price, sold } from './data';

const add = async (page: Page, slug: string) => {
  await page.goto(`shop/${slug}/`);
  await page.getByRole('button', { name: 'Add to basket' }).first().click();
};
const icon = (page: Page) => page.locator('header').getByRole('link', { name: /^Basket/ });
const rows = (page: Page) => page.locator('[data-row]:visible');

test('add two, reload, remove, empty', async ({ page }) => {
  await page.goto('');
  await expect(icon(page)).toHaveCount(0);
  await add(page, A.slug);
  await expect(icon(page)).toHaveAccessibleName('Basket, 1 item');
  await add(page, B.slug);
  await expect(icon(page)).toHaveAccessibleName('Basket, 2 items');
  await page.getByRole('link', { name: 'In your basket' }).first().click();
  await expect(page).toHaveURL(/\/basket\/$/);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator('main')).toContainText(`Total: ${price(A, B)}`);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole('button', { name: `Remove ${B.name}` }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('main')).toContainText(`Total: ${price(A)}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.getByRole('button', { name: `Remove ${A.name}` }).click();
  await expect(page.locator('main').getByText('Your basket is empty')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Checkout' })).toHaveCount(0);
  await expect(icon(page)).toHaveCount(0);
});

test('a cushion already in the basket says so when you return to it', async ({ page }) => {
  await add(page, A.slug);
  await page.reload();
  await expect(page.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to basket' })).toHaveCount(0);
});

test('sold and unknown cushions drop out of a saved basket', async ({ page }) => {
  await page.addInitScript(
    (saved) => localStorage.setItem('owen-basket', saved),
    JSON.stringify([sold?.slug ?? 'gone', 'nope', A.slug]),
  );
  await page.goto('basket/');
  await expect(icon(page)).toHaveAccessibleName('Basket, 1 item');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('main')).toContainText(`Total: ${price(A)}`);
});

test('works while browsing even if storage is blocked', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    }),
  );
  await add(page, A.slug);
  await page.getByRole('link', { name: 'In your basket' }).first().click();
  await expect(rows(page)).toHaveCount(1);
});

test('checkout sends the basket to Stripe, and the thanks page empties it', async ({ page }) => {
  let sent: unknown;
  await page.route('**/api/checkout/', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { url: '/basket/thanks/?session=cs_test_1' } });
  });
  await add(page, A.slug);
  await page.goto('basket/');
  await page.getByRole('button', { name: 'Checkout' }).click();
  await expect(page).toHaveURL(/\/basket\/thanks\//);
  expect(sent).toMatchObject({ slugs: [A.slug] });
  await expect(page.locator('main')).toContainText('Thank you');
  await expect(icon(page)).toHaveCount(0);
});

test('a cushion someone else took is dropped at checkout, and said so', async ({ page }) => {
  await page.route('**/api/checkout/', (route) => route.fulfill({ status: 409, json: { lost: [A.slug] } }));
  await add(page, A.slug);
  await add(page, B.slug);
  await page.goto('basket/');
  await page.getByRole('button', { name: 'Checkout' }).click();
  await expect(page.locator('#announce')).toContainText(`${A.name} is no longer available`);
  await expect(rows(page)).toHaveCount(1);
});

test('when checkout is unavailable the basket says so and keeps everything', async ({ page }) => {
  await page.route('**/api/checkout/', (route) => route.fulfill({ status: 502, json: { error: 'stripe' } }));
  await add(page, A.slug);
  await page.goto('basket/');
  await page.getByRole('button', { name: 'Checkout' }).click();
  await expect(page.locator('[data-checkout-error]')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
});

test('coming back from Stripe without paying keeps the basket', async ({ page }) => {
  let cancelled: unknown;
  await page.route('**/api/checkout/cancel/', async (route) => {
    cancelled = route.request().postDataJSON();
    await route.fulfill({ json: { closed: true } });
  });
  await add(page, A.slug);
  await page.goto('basket/?cancelled=cs_test_9');
  await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => cancelled).toMatchObject({ session: 'cs_test_9' });
});

for (const width of [320, 393]) {
  test(`icon does not touch the menu at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await add(page, A.slug);
    const last = (await page.locator('header').getByRole('link', { name: 'Contact' }).boundingBox())!;
    const basket = (await icon(page).boundingBox())!;
    expect(basket.x).toBeGreaterThan(last.x + last.width);
    expect(basket.x + basket.width).toBeLessThanOrEqual(width);
  });
}

test('a saved basket shows before the photos have loaded', async ({ page }) => {
  await page.addInitScript((slug) => localStorage.setItem('owen-basket', JSON.stringify([slug])), A.slug);
  await page.route(/\.webp/, () => {});
  await page.goto(`shop/${A.slug}/`, { waitUntil: 'commit' });
  await expect(page.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();
  await expect(icon(page)).toHaveAccessibleName('Basket, 1 item');
});

test('buttons turn to an outline on hover without changing size', async ({ page }) => {
  await page.goto(`shop/${A.slug}/`);
  const button = page.getByRole('button', { name: 'Add to basket' }).first();
  const before = await button.boundingBox();
  await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
  await button.hover();
  await expect(button).toHaveCSS('color', 'rgb(120, 81, 18)');
  await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(button).toHaveCSS('border-top-color', 'rgb(120, 81, 18)');
  await expect(button).toHaveCSS('border-top-width', '3px');
  expect(await button.boundingBox()).toEqual(before);
});

for (const width of [393, 1512]) {
  test(`empty basket is one line, placed like the other text pages, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('contact/');
    const usual = (await page.locator('.column > p').first().boundingBox())!;
    await page.goto('basket/');
    const line = page.locator('main p:visible');
    await expect(line).toHaveText('Your basket is empty, go to the shop');
    const box = (await line.boundingBox())!;
    expect([box.x, box.y]).toEqual([usual.x, usual.y]);
    await expect(page.locator('main img:visible')).toHaveCount(0);
    expect((await page.locator('main h1').boundingBox())!.width).toBeLessThanOrEqual(1);
    await page.getByRole('link', { name: 'go to the shop' }).click();
    await expect(page).toHaveURL(/\/shop\/$/);
  });
}

for (const width of [320, 393]) {
  test(`menu sits left and basket right, level and evenly inset, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await add(page, A.slug);
    const nav = page.locator('header nav');
    const first = (await nav.getByRole('link', { name: 'Story' }).boundingBox())!;
    const basket = (await icon(page).boundingBox())!;
    const row = (await nav.boundingBox())!;
    expect(first.x).toBe(24);
    expect(width - (basket.x + basket.width)).toBe(24);
    expect(Math.abs(basket.y + basket.height / 2 - (row.y + row.height / 2))).toBeLessThan(2);
  });
}

test('basket changes colour with the menu, gradually', async ({ page }) => {
  await add(page, A.slug);
  await page.goto('story/');
  await page.evaluate(() => {
    const seen = ((window as any).seen = [] as string[]);
    const tick = () => {
      const link = document.querySelector('header [data-basket-link]');
      if (link) seen.push(getComputedStyle(link).color);
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.locator('header nav').getByRole('link', { name: 'Shop' }).click();
  await page.waitForTimeout(2500);
  const seen: string[] = await page.evaluate(() => (window as any).seen);
  expect(new Set(seen).size).toBeGreaterThan(5);
});

for (const width of [393, 1512]) {
  test(`basket is about as tall as the menu text at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await add(page, A.slug);
    const size = parseFloat(await page.locator('header nav').evaluate((el) => getComputedStyle(el).fontSize));
    const drawing = (await icon(page).locator('svg').boundingBox())!;
    expect(drawing.height).toBeLessThanOrEqual(size * 1.15);
    expect(drawing.height).toBeGreaterThanOrEqual(size * 0.8);
  });
}

for (const width of [393, 834, 1512]) {
  test(`basket is the same size on every page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await add(page, A.slug);
    const sizes = new Set<string>();
    for (const path of ['', 'story/', 'shop/', `shop/${A.slug}/`, 'contact/', 'basket/', 'terms/']) {
      await page.goto(path);
      const { width: w, height: h } = (await icon(page).locator('svg').boundingBox())!;
      sizes.add(`${w}x${h}`);
    }
    expect([...sizes]).toHaveLength(1);
  });
}
