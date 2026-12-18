import type { APIRoute } from 'astro';
import { onSale } from '../../server/catalogue';
import { env } from '../../server/env';
import { BASKET, body, json, scoped, testOverrides, withinLimits } from '../../server/request';
import { heldBy, hold, release } from '../../server/stock';

export const prerender = false;

/** Most cushions one basket can hold, so nobody can hold the whole shop. */
export const MAX_HELD = 6;
const ACTIONS = ['add', 'renew', 'remove'] as const;

/**
 * POST { basket, action: 'add' | 'renew' | 'remove', slugs } -> { held, lost }.
 * add and renew hold each cushion for this basket (see src/server/stock.ts); remove lets go.
 */
export const POST: APIRoute = async ({ request }) => {
  const input = await body(request);
  const basket = input?.basket;
  const action = input?.action;
  const slugs = input?.slugs;
  if (
    typeof basket !== 'string' ||
    !BASKET.test(basket) ||
    !ACTIONS.includes(action as (typeof ACTIONS)[number]) ||
    !Array.isArray(slugs) ||
    slugs.length > 20 ||
    !slugs.every((s) => typeof s === 'string')
  )
    return json({ error: 'bad request' }, 400);

  const { now, scope } = testOverrides(request);
  const keys = scoped(scope);
  const known = await onSale();
  const wanted = [...new Set(slugs as string[])];
  const unknown = wanted.filter((s) => !known.has(s));
  const valid = wanted.filter((s) => known.has(s));

  const already = action === 'remove' ? [] : (await heldBy(env.DB, basket, now)).filter(keys.mine).map(keys.slug);
  // Basket ids are made up by the browser, so anything that would start a new hold (add, or a renew
  // after a hold ran out) is also limited per network address: counted by Cloudflare, not stored.
  const starting = action !== 'remove' && valid.some((s) => !already.includes(s));
  if (!(await withinLimits(env, request, basket, scope, starting))) return json({ error: 'too many requests' }, 429);

  if (action === 'remove') {
    for (const slug of valid) await release(env.DB, basket, keys.key(slug));
    return json({ held: [], lost: [] });
  }

  // Room left under the limit, counting what this basket already has but did not ask about.
  const room = Math.max(0, MAX_HELD - already.filter((s) => !valid.includes(s)).length);
  const allowed = valid.slice(0, room);
  const result = await hold(env.DB, basket, allowed.map(keys.key), now);
  return json({
    held: result.held.map(keys.slug),
    lost: [...result.lost.map(keys.slug), ...valid.slice(room), ...unknown],
  });
};
