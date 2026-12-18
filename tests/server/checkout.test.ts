import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { CHECKOUT_MS, sessionParams, startCheckout, type CheckoutStripe } from '../../src/server/checkout';
import { RESERVE_GRACE_MS, hold, reserve, sell } from '../../src/server/stock';
import { freshDb } from './d1';

const T = 1_800_000_000_000;
const config = { siteUrl: 'https://shop.test', shippingRates: ['shr_uk', 'shr_eu'], countries: ['GB', 'FR'] };
const item = { slug: 'c1', name: 'Cushion 1', price: 40000, image: 'https://shop.test/_astro/01-1.webp' };
const catalogue = new Map([
  ['c1', item],
  ['c2', { ...item, slug: 'c2', name: 'Cushion 2', price: 45000 }],
]);

describe('session parameters', () => {
  const params = sessionParams([item], 'basket-a-0000000000', config, T);
  test('session uses inline prices in pence', () => {
    expect(params.line_items).toEqual([
      {
        quantity: 1,
        price_data: {
          currency: 'gbp',
          unit_amount: 40000,
          product_data: { name: 'Cushion 1', images: [item.image], metadata: { slug: 'c1' } },
        },
      },
    ]);
    expect(params.mode).toBe('payment');
  });
  test('no payment_method_types and no automatic tax', () => {
    expect(params).not.toHaveProperty('payment_method_types');
    expect(params).not.toHaveProperty('automatic_tax');
  });
  test('expires in 30 minutes', () => {
    expect(params.expires_at).toBe(Math.floor((T + CHECKOUT_MS) / 1000));
  });
  test('shipping rates and countries come from config', () => {
    expect(params.shipping_options).toEqual([{ shipping_rate: 'shr_uk' }, { shipping_rate: 'shr_eu' }]);
    expect(params.shipping_address_collection).toEqual({ allowed_countries: ['GB', 'FR'] });
  });
  test('comes back to the thanks page or the basket', () => {
    expect(params.success_url).toBe('https://shop.test/basket/thanks/?session={CHECKOUT_SESSION_ID}');
    expect(params.cancel_url).toBe('https://shop.test/basket/?cancelled={CHECKOUT_SESSION_ID}');
    expect(params.metadata).toEqual({ basket: 'basket-a-0000000000', slugs: 'c1' });
  });
});

describe('starting a checkout', () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  let calls: string[];
  let stripe: CheckoutStripe;
  beforeEach(async () => {
    ({ db, dispose } = await freshDb());
    calls = [];
    let n = 0;
    stripe = {
      checkout: {
        sessions: {
          create: async (params) => {
            calls.push(`create ${params.metadata?.slugs}`);
            return { id: `cs_test_${++n}`, url: `https://checkout.stripe.test/${n}` };
          },
          expire: async (id) => {
            calls.push(`expire ${id}`);
            return { id };
          },
          retrieve: async (id) => ({ id, status: 'expired' as const }),
        },
      },
    };
  });
  afterEach(() => dispose());
  const start = (basket: string, slugs: string[], now = T) =>
    startCheckout({ db, stripe, catalogue, config, basket, slugs, now, key: (s) => s });

  test('reserves the cushions and returns Stripe’s page', async () => {
    await hold(db, 'basket-a-0000000000', ['c1'], T);
    expect(await start('basket-a-0000000000', ['c1', 'c2'])).toEqual({ url: 'https://checkout.stripe.test/1' });
    const rows = await db.prepare('SELECT slug, state, session, until FROM stock ORDER BY slug').all();
    expect(rows.results).toEqual([
      { slug: 'c1', state: 'reserved', session: 'cs_test_1', until: T + CHECKOUT_MS + RESERVE_GRACE_MS },
      { slug: 'c2', state: 'reserved', session: 'cs_test_1', until: T + CHECKOUT_MS + RESERVE_GRACE_MS },
    ]);
  });
  test('a cushion held by someone else is refused', async () => {
    await hold(db, 'basket-b-0000000000', ['c2'], T);
    expect(await start('basket-a-0000000000', ['c1', 'c2'])).toEqual({ lost: ['c2'] });
    expect(calls).toEqual([]);
  });
  test('an unknown or sold cushion is refused', async () => {
    expect(await start('basket-a-0000000000', ['c1', 'gone'])).toEqual({ lost: ['gone'] });
  });
  test('an earlier checkout left open by this basket is closed first', async () => {
    expect(await start('basket-a-0000000000', ['c1'])).toEqual({ url: 'https://checkout.stripe.test/1' });
    expect(await start('basket-a-0000000000', ['c1'], T + 60_000)).toEqual({ url: 'https://checkout.stripe.test/2' });
    expect(calls).toEqual(['create c1', 'expire cs_test_1', 'create c1']);
  });
  test('a checkout still starting in another tab gives a try-again, not a crash', async () => {
    await reserve(db, 'basket-a-0000000000', ['c1'], 'pending_other', T + 1000, T);
    stripe.checkout.sessions.expire = async () => {
      throw new Error('No such checkout session');
    };
    stripe.checkout.sessions.retrieve = async () => {
      throw new Error('No such checkout session');
    };
    expect(await start('basket-a-0000000000', ['c1'], T + 10)).toEqual({ error: 'busy' });
    expect(calls).toEqual([]);
  });
  test('an earlier checkout that was paid is not undone', async () => {
    await start('basket-a-0000000000', ['c1']);
    stripe.checkout.sessions.expire = async () => {
      throw new Error('This Checkout Session is already complete');
    };
    stripe.checkout.sessions.retrieve = async (id) => ({ id, status: 'complete' as const });
    expect(await start('basket-a-0000000000', ['c1'], T + 60_000)).toEqual({ lost: ['c1'] });
  });
  test('when Stripe fails, the cushions go back to being held', async () => {
    await hold(db, 'basket-a-0000000000', ['c1'], T);
    stripe.checkout.sessions.create = async () => {
      throw new Error('Stripe is down');
    };
    expect(await start('basket-a-0000000000', ['c1'])).toEqual({ error: 'stripe' });
    expect(await db.prepare("SELECT state FROM stock WHERE slug = 'c1'").first('state')).toBe('held');
  });
  test('a sold cushion stays sold', async () => {
    await reserve(db, 'basket-b-0000000000', ['c1'], 'cs_x', T + 1000, T);
    await sell(db, 'cs_x');
    expect(await start('basket-a-0000000000', ['c1'], T + 5000)).toEqual({ lost: ['c1'] });
  });
});
