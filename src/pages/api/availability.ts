import type { APIRoute } from 'astro';
import { env } from '../../server/env';
import { json, scoped, testOverrides } from '../../server/request';
import { availability } from '../../server/stock';

export const prerender = false;

/** GET -> { held, sold }: cushions in someone's basket or checkout, and cushions sold since the last build. */
export const GET: APIRoute = async ({ request }) => {
  const { now, scope } = testOverrides(request);
  const keys = scoped(scope);
  const { held, sold } = await availability(env.DB, now);
  return json({ held: held.filter(keys.mine).map(keys.slug), sold: sold.filter(keys.mine).map(keys.slug) });
};
