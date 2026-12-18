import type { Browser, Page } from '@playwright/test';
import { expect, scope, test } from './fixtures';
import { A, B } from './data';

const HOLD = 20 * 60_000;
const add = (page: Page) => page.getByRole('button', { name: 'Add to basket' }).first().click();
const taken = (page: Page) => page.getByText("In someone's basket").first();

async function visitor(browser: Browser, minutesAhead = 0) {
  // Two visitors in one test share its stock rows. The server honours the test clock only on localhost.
  const clock: Record<string, string> = minutesAhead ? { 'x-test-now': String(Date.now() + minutesAhead * 60_000) } : {};
  const context = await browser.newContext({ extraHTTPHeaders: { ...scope(test.info().testId), ...clock } });
  return context.newPage();
}

test("a cushion in someone's basket can't be added by anyone else", async ({ browser }) => {
  const first = await visitor(browser);
  await first.goto(`shop/${A.slug}/`);
  await add(first);
  await expect(first.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();

  const second = await visitor(browser);
  await second.goto(`shop/${A.slug}/`);
  await expect(taken(second)).toBeVisible();
  await expect(second.locator(`[data-add="${A.slug}"]`)).toHaveCount(2);
  for (const button of await second.locator(`[data-add="${A.slug}"]`).all()) await expect(button).toBeHidden();
  await second.goto('shop/');
  await expect(second.locator(`a[href$="/${A.slug}/"]`)).toContainText('In a basket');
});

test('removing it frees it at once', async ({ browser }) => {
  const first = await visitor(browser);
  await first.goto(`shop/${B.slug}/`);
  await add(first);
  await expect(first.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();
  await first.goto('basket/');
  await first.getByRole('button', { name: `Remove ${B.name}` }).click();
  await expect(first.locator('main').getByText('Your basket is empty')).toBeVisible();

  const second = await visitor(browser);
  await second.goto(`shop/${B.slug}/`);
  await expect(second.getByRole('button', { name: 'Add to basket' }).first()).toBeVisible();
  await expect(taken(second)).toBeHidden();
});

test('a lapsed hold lost to someone else is dropped', async ({ browser }) => {
  const first = await visitor(browser);
  await first.goto(`shop/${A.slug}/`);
  await add(first);

  // Twenty-one minutes later, someone else takes it.
  const later = await visitor(browser, HOLD / 60_000 + 1);
  await later.goto(`shop/${A.slug}/`);
  await add(later);
  await expect(later.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();

  await first.goto('story/');
  await expect(first.locator('#announce')).toContainText(`${A.name} went to someone else`);
  await expect(first.locator('header [data-basket-link]')).toBeHidden();
});

test('adding works when the server is down', async ({ browser }) => {
  const page = await visitor(browser);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`shop/${B.slug}/`);
  await add(page);
  await expect(page.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();
  await page.goto('basket/');
  await expect(page.locator('[data-row]:visible')).toHaveCount(1);
});

test("your own cushion isn't shown as taken to you", async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto(`shop/${A.slug}/`);
  await add(page);
  await page.reload();
  await expect(page.getByRole('link', { name: 'In your basket' }).first()).toBeVisible();
  await expect(taken(page)).toBeHidden();
  await page.goto('shop/');
  await expect(page.locator(`a[href$="/${A.slug}/"]`)).not.toContainText('In a basket');
});

test('one address can only start a few holds a minute, whatever basket ids it makes up', async ({ request }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    const response = await request.post('api/hold/', {
      data: { basket: `made-up-basket-${String(i).padStart(4, '0')}`, action: 'add', slugs: [A.slug] },
      headers: scope(test.info().testId),
    });
    statuses.push(response.status());
  }
  expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
  expect(statuses[10]).toBe(429);
});

test('renewing counts toward the address limit when it takes new cushions', async ({ request }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    const response = await request.post('api/hold/', {
      data: { basket: `made-up-basket-${String(i).padStart(4, '0')}`, action: 'renew', slugs: [A.slug] },
      headers: scope(test.info().testId),
    });
    statuses.push(response.status());
  }
  expect(statuses[10]).toBe(429);
});

test('checkout and cancel check their input and count toward the address limit', async ({ request }) => {
  const headers = scope(test.info().testId);
  const bad = await request.post('api/checkout/cancel/', { data: { basket: 'x', session: 'cs_test_1' }, headers });
  expect(bad.status()).toBe(400);
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    const response = await request.post('api/checkout/', {
      data: { basket: `made-up-basket-${String(i).padStart(4, '0')}`, slugs: [A.slug] },
      headers,
    });
    statuses.push(response.status());
  }
  expect(statuses[10]).toBe(429);
});
