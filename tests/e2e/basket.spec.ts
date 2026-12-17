import { expect, test, type Page } from '@playwright/test';

const add = async (page: Page, slug: string) => {
  await page.goto(`items/${slug}/`);
  await page.getByRole('button', { name: 'Add to basket' }).click();
};
const icon = (page: Page) => page.locator('header').getByRole('link', { name: /^Basket/ });
const rows = (page: Page) => page.locator('[data-row]:visible');

test('add two, reload, remove, empty', async ({ page }) => {
  await page.goto('');
  await expect(icon(page)).toHaveCount(0);
  await add(page, 'cushion-1');
  await expect(icon(page)).toHaveAccessibleName('Basket, 1 item');
  await add(page, 'cushion-2');
  await expect(icon(page)).toHaveAccessibleName('Basket, 2 items');
  await page.getByRole('link', { name: 'In your basket' }).click();
  await expect(page).toHaveURL(/\/basket\/$/);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.locator('main')).toContainText('Total: £850');
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole('button', { name: 'Remove Cushion 2' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('main')).toContainText('Total: £400');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.getByRole('button', { name: 'Remove Cushion 1' }).click();
  await expect(page.locator('main').getByText('Your basket is empty')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Checkout' })).toHaveCount(0);
  await expect(icon(page)).toHaveCount(0);
});

test('a cushion already in the basket says so when you return to it', async ({ page }) => {
  await add(page, 'cushion-1');
  await page.reload();
  await expect(page.getByRole('link', { name: 'In your basket' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to basket' })).toHaveCount(0);
});

test('sold and unknown cushions drop out of a saved basket', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('owen-basket', '["cushion-4","nope","cushion-1"]'));
  await page.goto('basket/');
  await expect(icon(page)).toHaveAccessibleName('Basket, 1 item');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('main')).toContainText('Total: £400');
});

test('works while browsing even if storage is blocked', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    }),
  );
  await add(page, 'cushion-1');
  await page.getByRole('link', { name: 'In your basket' }).click();
  await expect(rows(page)).toHaveCount(1);
});

test('checkout leads to the stand-in page', async ({ page }) => {
  await add(page, 'cushion-1');
  await page.goto('basket/');
  await page.getByRole('link', { name: 'Checkout' }).click();
  await expect(page.locator('main')).toContainText('Nothing has been charged');
});

for (const width of [320, 393]) {
  test(`icon does not touch the menu at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await add(page, 'cushion-1');
    const last = (await page.locator('header').getByRole('link', { name: 'Contact' }).boundingBox())!;
    const basket = (await icon(page).boundingBox())!;
    expect(basket.x).toBeGreaterThan(last.x + last.width);
    expect(basket.x + basket.width).toBeLessThanOrEqual(width);
  });
}
