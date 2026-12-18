import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { requestRebuild } from '../../src/server/rebuild';
import { reserve, sell } from '../../src/server/stock';
import { handleSync, retryWordPress } from '../../src/server/sync';
import { markSold } from '../../src/server/wordpress';
import { freshDb } from './d1';

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => {
  ({ db, dispose } = await freshDb());
  await reserve(db, 'basket-a-0000000000', ['c1', 'c2'], 'cs_1', 2000, 1000);
  await sell(db, 'cs_1');
});
afterEach(() => dispose());

type Call = { url: string; init: RequestInit };
const recorder = (respond: (call: Call) => Response) => {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond({ url, init });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
};
const wp = { WP_URL: 'https://cms.test', WP_SOLD_USER: 'shop', WP_SOLD_PASSWORD: 'abcd efgh' };

describe('telling WordPress', () => {
  test('marks cushions sold as the shop user', async () => {
    const { calls, fetcher } = recorder(() => Response.json({ sold: ['c1', 'c2'], missing: [] }));
    expect(await markSold(wp, ['c1', 'c2'], fetcher)).toEqual(['c1', 'c2']);
    expect(calls[0]!.url).toBe('https://cms.test/wp-json/owen/v1/sold');
    expect(new Headers(calls[0]!.init.headers).get('authorization')).toBe(`Basic ${btoa('shop:abcd efgh')}`);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ slugs: ['c1', 'c2'] });
  });
  test('a cushion WordPress no longer has counts as told', async () => {
    const { fetcher } = recorder(() => Response.json({ sold: ['c1'], missing: ['c2'] }));
    expect(await markSold(wp, ['c1', 'c2'], fetcher)).toEqual(['c1', 'c2']);
  });
  test('an error tells nothing', async () => {
    const { fetcher } = recorder(() => new Response('down', { status: 502 }));
    await expect(markSold(wp, ['c1'], fetcher)).rejects.toThrow(/502/);
  });
});

describe('the retry every 15 minutes', () => {
  test('retry ticks Sold and asks for one rebuild', async () => {
    const told: string[][] = [];
    const rebuilds: string[] = [];
    const deps = { db, markSold: async (s: string[]) => (told.push(s), s), rebuild: async (r: string) => void rebuilds.push(r) };
    await retryWordPress(deps);
    await retryWordPress(deps);
    expect(told).toEqual([['c1', 'c2']]);
    expect(rebuilds).toEqual(['sold']);
  });
  test('while WordPress is down the sales wait', async () => {
    const rebuilds: string[] = [];
    await retryWordPress({ db, markSold: async () => Promise.reject(new Error('down')), rebuild: async (r) => void rebuilds.push(r) });
    expect(rebuilds).toEqual([]);
    expect((await db.prepare("SELECT count(*) AS n FROM stock WHERE wp_told = 0").first('n'))).toBe(2);
  });
});

describe('relisting after a rebuild', () => {
  const request = (secret: string | null, unsold: unknown, readAt: unknown = Date.now() + 3_600_000) =>
    new Request('https://shop.test/api/sync/', {
      method: 'POST',
      headers: secret ? { Authorization: `Bearer ${secret}` } : {},
      body: JSON.stringify({ unsold, readAt }),
    });
  test('sync needs the secret', async () => {
    expect((await handleSync(db, 's3cret-s3cret-s3cret', request(null, ['c1']))).status).toBe(401);
    expect((await handleSync(db, 's3cret-s3cret-s3cret', request('wrong', ['c1']))).status).toBe(401);
    expect((await handleSync(db, '', request('', ['c1']))).status).toBe(401);
  });
  test('sync needs the time WordPress was read', async () => {
    expect((await handleSync(db, 's3cret-s3cret-s3cret', request('s3cret-s3cret-s3cret', ['c1'], null))).status).toBe(400);
  });
  test('sync leaves sales WordPress has not heard about', async () => {
    await db.prepare("UPDATE stock SET wp_told = 1 WHERE slug = 'c1'").run();
    const response = await handleSync(db, 's3cret-s3cret-s3cret', request('s3cret-s3cret-s3cret', ['c1', 'c2']));
    expect(await response.json()).toEqual({ cleared: ['c1'] });
  });
});

test('a rebuild starts the deploy workflow on main (needs only an Actions permission)', async () => {
  const { calls, fetcher } = recorder(() => new Response(null, { status: 204 }));
  await requestRebuild({ GITHUB_TOKEN: 'ghp_x', GITHUB_REPO: 'owner/repo' }, 'sale', fetcher);
  expect(calls[0]!.url).toBe('https://api.github.com/repos/owner/repo/actions/workflows/deploy-cloudflare.yml/dispatches');
  expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ ref: 'main', inputs: { reason: 'sale' } });
  expect(new Headers(calls[0]!.init.headers).get('authorization')).toBe('Bearer ghp_x');
});
