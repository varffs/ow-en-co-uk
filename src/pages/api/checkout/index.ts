import type { APIRoute } from 'astro';
import { forCheckout } from '../../../server/catalogue';
import { startCheckout } from '../../../server/checkout';
import { checkoutConfig, env } from '../../../server/env';
import { BASKET, body, json, scoped, testOverrides, withinLimits } from '../../../server/request';
import { stripe } from '../../../server/stripe';

export const prerender = false;

/** POST { basket, slugs } -> 200 { url } (Stripe's page) | 409 { lost } | 502 (Stripe unreachable). */
export const POST: APIRoute = async ({ request }) => {
  const input = await body(request);
  const { basket, slugs } = input ?? {};
  if (typeof basket !== 'string' || !BASKET.test(basket) || !Array.isArray(slugs) || !slugs.length || slugs.length > 6)
    return json({ error: 'bad request' }, 400);
  if (!slugs.every((s) => typeof s === 'string')) return json({ error: 'bad request' }, 400);

  const { now, scope } = testOverrides(request);
  // A checkout can take cushions this basket doesn't hold, so it counts like a new hold.
  if (!(await withinLimits(env, request, basket, scope, true))) return json({ error: 'too many requests' }, 429);
  const config = checkoutConfig();
  const result = await startCheckout({
    db: env.DB,
    stripe: stripe(),
    catalogue: await forCheckout(config.siteUrl),
    config,
    basket,
    slugs: slugs as string[],
    now,
    key: scoped(scope).key,
  });
  if ('url' in result) return json(result);
  if ('lost' in result) return json(result, 409);
  return json(result, result.error === 'busy' ? 503 : 502);
};
