import type { APIRoute } from 'astro';
import { env } from '../../../server/env';
import { BASKET, body, json, scoped, testOverrides, withinLimits } from '../../../server/request';
import { expire, hold } from '../../../server/stock';
import { stripe } from '../../../server/stripe';

export const prerender = false;

/**
 * POST { basket, session }: the visitor came back from Stripe without paying. Closes that checkout
 * and holds its cushions for the basket again, so they stay in the basket.
 */
export const POST: APIRoute = async ({ request }) => {
  const { basket, session } = (await body(request)) ?? {};
  if (typeof basket !== 'string' || !BASKET.test(basket) || typeof session !== 'string' || !/^cs_\w+$/.test(session))
    return json({ error: 'bad request' }, 400);
  const { now, scope } = testOverrides(request);
  if (!(await withinLimits(env, request, basket, scope, true))) return json({ error: 'too many requests' }, 429);
  try {
    const checkout = await stripe().checkout.sessions.retrieve(session);
    // Only the basket that started it may close it.
    if (checkout.metadata?.basket !== basket) return json({ error: 'not yours' }, 403);
    if (checkout.status === 'open') await stripe().checkout.sessions.expire(session);
    if (checkout.status === 'complete') return json({ closed: false });
    await expire(env.DB, session);
    const slugs = (checkout.metadata?.slugs ?? '').split(',').filter(Boolean);
    await hold(env.DB, basket, slugs.map(scoped(scope).key), now);
    return json({ closed: true });
  } catch {
    return json({ error: 'stripe' }, 502);
  }
};
