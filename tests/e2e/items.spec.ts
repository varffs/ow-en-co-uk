import { expect, test, type Page } from '@playwright/test';
import { price, products, sold } from './data';

const pair = products.find((p) => p.images.length > 1 && p.status === 'available')!;
const BROWN = 'rgb(120, 81, 18)';
const CREAM = 'rgb(249, 239, 229)';
const backdrop = (page: Page) => page.locator('html');
const menu = (page: Page, name: string) => page.locator('header').getByRole('link', { name });

test('grid links to every cushion and marks the sold one', async ({ page }) => {
  await page.goto('items/');
  await expect(page.locator('.grid a')).toHaveCount(products.length);
  await expect(page.locator('.tag')).toHaveCount(products.filter((p) => p.status === 'sold').length);
  if (sold) await expect(page.locator(`a[href$="/${sold.slug}/"]`)).toContainText('Sold');
});

test('hovering shows the second photo', async ({ page }) => {
  await page.goto('items/');
  const tile = page.locator(`a[href$="/${pair.slug}/"]`);
  const second = tile.locator('img').nth(1);
  await expect(second).toHaveCSS('opacity', '0');
  await tile.hover();
  await expect(second).toHaveCSS('opacity', '1');
  await expect(tile.locator('img').first()).toHaveCSS('opacity', '0');
});

test('a cushion with one photo keeps it on hover', async ({ page }) => {
  const single = products.find((p) => p.images.length === 1);
  test.skip(!single, 'every cushion has a second photo');
  await page.goto('items/');
  const tile = page.locator(`a[href$="/${single!.slug}/"]`);
  await tile.hover();
  await page.waitForTimeout(500);
  await expect(tile.locator('img')).toHaveCSS('opacity', '1');
});

test('item page has details and an add button, unless sold', async ({ page }) => {
  await page.goto(`items/${pair.slug}/`);
  await expect(page.locator('main')).toContainText(`Price: ${price(pair)}`);
  await expect(page.getByRole('button', { name: 'Add to basket' }).first()).toBeVisible();
  if (!sold) return;
  await page.goto(`items/${sold.slug}/`);
  await expect(page.getByRole('button', { name: 'Add to basket' })).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Sold');
});

test('background passes through the checkpoint, to brown and back', async ({ page }) => {
  await page.goto('story/');
  await page.evaluate(() => {
    const seen = ((window as any).seen = [] as string[]);
    const tick = () => {
      seen.push(getComputedStyle(document.documentElement).backgroundColor);
      requestAnimationFrame(tick);
    };
    tick();
  });
  await menu(page, 'Items').click();
  await expect(backdrop(page)).toHaveCSS('background-color', BROWN);
  const seen: string[] = await page.evaluate(() => (window as any).seen);
  const nearClay = seen.some((c) => {
    const [r, g, b] = c.match(/\d+/g)!.map(Number) as [number, number, number];
    return Math.hypot(r - 201, g - 139, b - 94) < 12;
  });
  expect(nearClay).toBe(true);
  await page.goBack();
  await expect(backdrop(page)).toHaveCSS('background-color', CREAM);
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
});

test('changing your mind mid-fade still ends in the right place', async ({ page }) => {
  await page.goto('story/');
  await menu(page, 'Items').click();
  await page.waitForTimeout(100);
  await menu(page, 'Contact').click();
  await expect(page).toHaveURL(/contact/);
  await page.waitForTimeout(2500);
  await expect(backdrop(page)).toHaveCSS('background-color', CREAM);
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
});

test('reduced motion changes colour at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('story/');
  await page.evaluate(() =>
    document.addEventListener('astro:after-swap', () =>
      setTimeout(() => {
        (window as any).after = getComputedStyle(document.documentElement).backgroundColor;
      }, 50),
    ),
  );
  await menu(page, 'Items').click();
  await expect.poll(() => page.evaluate(() => (window as any).after)).toBe(BROWN);
});

for (const [from, to] of [['story/', 'Items'], ['items/', 'Story']] as const) {
  test(`colour fade from ${from} is slow, with no jump or stall`, async ({ page }) => {
    await page.goto(from);
    await page.evaluate(() => {
      const seen = ((window as any).seen = [] as [number, number[]][]);
      const tick = (now: number) => {
        // Everything that can paint the background must agree, or a late repaint shows the wrong one.
        const layers = [document.documentElement, document.body, document.querySelector('#backdrop')];
        const colours = layers
          .filter((el) => el !== null)
          .map((el) => getComputedStyle(el).backgroundColor)
          .filter((c) => c !== 'rgba(0, 0, 0, 0)');
        seen.push([now, colours[0]!.match(/\d+/g)!.map(Number)]);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await menu(page, to).click();
    await page.waitForTimeout(2500);
    const seen: [number, number[]][] = await page.evaluate(() => (window as any).seen);
    const gap = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));
    const first = seen[0]![1];
    const last = seen.at(-1)![1];
    const start = seen.findLast(([, c]) => gap(c, first) < 2)![0];
    const end = seen.find(([, c]) => gap(c, last) < 2)![0];
    expect(end - start).toBeGreaterThan(1000);
    expect(end - start).toBeLessThan(1700);
    for (let i = 1; i < seen.length; i++) {
      const [t, colour] = seen[i]!;
      const [before, previous] = seen[i - 1]!;
      expect(gap(colour, previous) / Math.max(t - before, 16), `jump at ${t - start}ms`).toBeLessThan(0.8);
    }
    const clay = seen.filter(([, c]) => gap(c, [201, 139, 94]) < 3);
    if (clay.length) expect(clay.at(-1)![0] - clay[0]![0], 'time stuck on clay').toBeLessThan(70);
  });
}

const withShoot = products.find((p) => p.shoot?.length && p.status === 'available')!;
const without = products.find((p) => !p.shoot?.length && p.status === 'available')!;

for (const width of [393, 1512]) {
  test(`item page puts text where every page has it, then photos, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 982 });
    await page.goto('contact/');
    const usual = (await page.locator('.column > p').first().boundingBox())!;
    for (const product of [withShoot, without]) {
      await page.goto(`items/${product.slug}/`);
      const name = (await page.locator('h1').boundingBox())!;
      expect([name.x, name.y]).toEqual([usual.x, usual.y]);
      const photos = await page
        .locator('main img')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(photos.length).toBe(product.images.length + (product.shoot?.length ?? 0));
      const [front, back] = photos as [DOMRect, DOMRect];
      expect(Math.abs(front.top - back.top)).toBeLessThan(1);
      expect(back.left).toBeGreaterThan(front.right);
      if (width > 1000) expect(front.width).toBeGreaterThan(580);

      const buttons = page.getByRole('button', { name: 'Add to basket' });
      await expect(buttons).toHaveCount(2);
      const [top, bottom] = [(await buttons.first().boundingBox())!, (await buttons.last().boundingBox())!];
      expect(top.y + top.height).toBeLessThan(front.top);
      expect(bottom.y).toBeGreaterThan(Math.max(...photos.map((p) => p.bottom)));
      expect(Math.abs(bottom.x - Math.max(front.left, 0))).toBeLessThan(1);
      if (width < 600) expect(bottom.x).toBe(top.x);
    }
  });
}

test('adding from the bottom button changes both and keeps your place', async ({ page }) => {
  await page.goto(`items/${withShoot.slug}/`);
  await page.getByRole('button', { name: 'Add to basket' }).last().click();
  const links = page.getByRole('link', { name: 'In your basket' });
  await expect(links).toHaveCount(2);
  await expect(links.last()).toBeFocused();
});

for (const width of [393, 1512]) {
  test(`a leftover photo is on the left at the same size as one of a pair at ${width}px`, async ({ page }) => {
    const odd = products.find(
      (p) => p.images.length === 2 && p.shoot?.length === 1 && p.shoot[0]!.file !== '7431.webp' && p.shoot[0]!.file !== '7433.webp',
    );
    test.skip(!odd, 'no cushion has a leftover photo');
    await page.setViewportSize({ width, height: 982 });
    await page.goto(`items/${odd!.slug}/`);
    const boxes = await page
      .locator('main img')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    const [front, , lone] = boxes as [DOMRect, DOMRect, DOMRect];
    expect(Math.abs(lone.width - front.width)).toBeLessThan(1.5);
    expect(Math.abs(lone.left - front.left)).toBeLessThan(1);
  });
}

for (const width of [393, 1512]) {
  test(`clicking a photo fills the gallery and clicking again puts it back at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 982 });
    await page.goto(`items/${pair.slug}/`);
    const photos = page.locator('main [aria-pressed]');
    const box = (i: number) => photos.nth(i).locator('img').evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
    const settled = () => page.waitForFunction(() => document.getAnimations().length === 0);
    await settled();
    const [front, back] = [await box(0), await box(1)];
    const full = width < 600 ? width : back.right - front.left;

    await photos.nth(1).click();
    await settled();
    await expect(photos.nth(1)).toHaveAttribute('aria-pressed', 'true');
    expect(Math.abs((await box(1)).width - full)).toBeLessThan(1);
    // The other photo stays small, underneath, on the left.
    const other = await box(0);
    expect(other.top).toBeGreaterThan((await box(1)).bottom);
    expect(Math.abs(other.left - front.left)).toBeLessThan(1);
    expect(Math.abs(other.width - front.width)).toBeLessThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    await photos.nth(1).press('Enter');
    await settled();
    expect(Math.abs((await box(1)).width - back.width)).toBeLessThan(1);
    expect((await box(1)).left).toBeCloseTo(back.left, 0);
  });
}

test('an enlarged photo loads a sharper file', async ({ page }) => {
  await page.goto(`items/${pair.slug}/`);
  const photo = page.locator('main [aria-pressed]').first();
  const size = () =>
    photo.locator('img').evaluate((el: HTMLImageElement) => Number(el.currentSrc && el.srcset.split(', ').find((s) => new URL(s.split(' ')[0]!, location.href).href === el.currentSrc)!.split(' ')[1]!.replace('w', '')));
  const before = await size();
  await photo.click();
  await expect.poll(size).toBeGreaterThan(before);
});
