import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { A } from './data';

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

test('the first photo comes 1.25s after the logo appears, loading time included', async ({ page }) => {
  await page.route(/stack.*\.webp/, async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await page.addInitScript(() => {
    new MutationObserver((_, o) => {
      if (!document.querySelector('.slide.is-active')) return;
      (window as any).shown = performance.now();
      o.disconnect();
    }).observe(document, { subtree: true, attributes: true, childList: true });
  });
  await page.goto('');
  await expect(page.locator(active)).toHaveCount(1);
  const alone = await page.evaluate(
    () => (window as any).shown - performance.getEntriesByName('first-contentful-paint')[0]!.startTime,
  );
  expect(alone).toBeGreaterThan(1200);
  expect(alone).toBeLessThan(1500);
});

test('a photo that fails to load is skipped', async ({ page }) => {
  await page.goto('');
  const second = await page.locator('.slide img').nth(1).getAttribute('src');
  const name = second!.split('/').pop()!.split('.')[0];
  await page.route(new RegExp(`/${name}\\.`), (route) => route.abort());
  await page.reload();
  const seen = new Set<number>();
  const end = Date.now() + 9000;
  while (Date.now() < end) {
    seen.add(await activeIndex(page));
    await page.waitForTimeout(200);
  }
  seen.delete(-1);
  expect([...seen].sort()).toEqual([0, 2]);
});

for (const [width, height] of [[1512, 982], [834, 1194], [393, 852]] as const) {
  test(`portrait and landscape photos all fit the screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('');
    const boxes = await page
      .locator('.slide')
      .evaluateAll((s) => s.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(boxes.length).toBe(9);
    expect(boxes.filter((b) => b.width > b.height).length).toBeGreaterThan(2);
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(width);
      expect(b.top).toBeGreaterThanOrEqual(0);
    }
  });
}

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
  // Photos come one at a time, with the logo alone in between.
  const shown: number[] = [await activeIndex(page)];
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    const now = await activeIndex(page);
    expect(await page.locator(active).count()).toBeLessThanOrEqual(1);
    if (now !== -1 && now !== shown.at(-1)) shown.push(now);
    await page.waitForTimeout(100);
  }
  expect(shown).toHaveLength(2);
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
  await page.locator('header').getByRole('link', { name: 'Shop' }).click();
  await expect(page).toHaveURL(/shop/);
  await page.goBack();
  await expect(page.locator(active)).toHaveCount(1);
  // Never two at once (the logo has the screen alone between photos).
  const end = Date.now() + 14000;
  while (Date.now() < end) {
    expect(await page.locator(active).count()).toBeLessThanOrEqual(1);
    await page.waitForTimeout(150);
  }
});

// Heights as seen with the browser's toolbars showing.
for (const [width, height] of [[393, 660], [375, 553], [430, 740], [834, 1090]] as const) {
  test(`photos fill a ${width}x${height} screen without touching the menu`, async ({ page }) => {
    await page.addInitScript((slug) => localStorage.setItem('owen-basket', JSON.stringify([slug])), A.slug);
    await page.setViewportSize({ width, height });
    await page.goto('');
    const menu = (await page.locator('header [data-basket-link]').boundingBox())!;
    const boxes = await page
      .locator('.slide')
      .evaluateAll((s) => s.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    for (const b of boxes) {
      const fillsWidth = b.width > width * 0.94;
      const fillsHeight = b.height > height - (menu.y + menu.height) - 40;
      expect(fillsWidth || fillsHeight, JSON.stringify(b)).toBe(true);
      expect(b.width).toBeLessThanOrEqual(width * 0.95 + 1);
      expect(b.top).toBeGreaterThanOrEqual(menu.y + menu.height);
      expect(b.bottom).toBeLessThanOrEqual(height);
    }
  });
}

test('each photo shows plain, takes the light logo, then both fade out before the next', async ({ page }) => {
  await page.addInitScript(() => {
    const log = ((window as any).log = [] as [number, string][]);
    const state = () =>
      [...document.querySelectorAll('.slide')]
        .map((el, i) => (el.classList.contains('is-active') || el.classList.contains('is-marked') ? `${i}:${el.className.match(/is-\w+/g)!.join('+')}` : ''))
        .filter(Boolean)
        .join(' ') || 'logo';
    new MutationObserver(() => {
      const now = state();
      if (log.at(-1)?.[1] !== now) log.push([performance.now(), now]);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.goto('');
  await expect(page.locator(active)).toHaveCount(1);
  // When it arrives, the photo carries no logo.
  await page.waitForTimeout(1100);
  await expect(page.locator(`${active} .logo`)).toHaveCSS('opacity', '0');
  await page.waitForTimeout(6000);
  const log: [number, string][] = await page.evaluate(() => (window as any).log);
  const states = log.map(([, s]) => s).filter((s) => s !== 'logo');
  const from = states.indexOf('0:is-active');
  expect(states.slice(from, from + 4)).toEqual(['0:is-active', '0:is-active+is-marked', '0:is-marked', expect.stringMatching(/^\d:is-active$/)]);
  // The next photo starts as soon as the last has faded out, with no pause in between.
  const leaving = log.find(([, x]) => x === '0:is-marked')!;
  const next = log.find(([t, x]) => t > leaving[0] && /^\d:is-active$/.test(x))!;
  expect(next[0] - leaving[0]).toBeGreaterThan(1250);
  expect(next[0] - leaving[0]).toBeLessThan(1450);
});

test('fade lengths come from the script', async ({ page }) => {
  await page.goto('');
  await expect(page.locator(active)).toHaveCount(1);
  await expect(page.locator('.slide').first()).toHaveCSS('transition-duration', /^1\.3s/);
  await expect(page.locator('.slide .logo').first()).toHaveCSS('transition-duration', '1s');
  const fromScript = await page.locator('.stage').evaluate((el) => getComputedStyle(el).getPropertyValue('--photo-fade').trim());
  expect(fromScript).toBe('1300ms');
});
