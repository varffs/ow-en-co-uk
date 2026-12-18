import Stripe from 'stripe';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { handleEvent, verifyEvent } from '../../src/server/webhook';
import { hold, reserve } from '../../src/server/stock';
import { freshDb } from './d1';

const SECRET = 'whsec_test_secret';
const stripe = new Stripe('sk_test_unused');
const T = 1_800_000_000_000;

let db: D1Database;
let dispose: () => Promise<void>;
let sold: string[][];
let rebuilds: string[];
beforeEach(async () => {
  ({ db, dispose } = await freshDb());
  sold = [];
  rebuilds = [];
  await reserve(db, 'basket-a-0000000000', ['c1', 'c2'], 'cs_1', T + 1000, T);
});
afterEach(() => dispose());

const event = (id: string, type: string, object: Record<string, unknown>) =>
  JSON.stringify({ id, object: 'event', type, data: { object: { id: 'cs_1', object: 'checkout.session', ...object } } });
const signed = (payload: string, secret = SECRET) =>
  verifyEvent(stripe, payload, stripe.webhooks.generateTestHeaderString({ payload, secret }), SECRET);
const deps = (markSold = async (slugs: string[]) => void sold.push(slugs)) => ({
  db,
  markSold,
  rebuild: async (reason: string) => void rebuilds.push(reason),
});
const state = (slug: string) => db.prepare('SELECT state FROM stock WHERE slug = ?').bind(slug).first('state');

describe('verifying', () => {
  test('a correctly signed event is read', async () => {
    const e = await signed(event('evt_1', 'checkout.session.expired', {}));
    expect(e.type).toBe('checkout.session.expired');
  });
  test('bad signature is refused', async () => {
    await expect(signed(event('evt_1', 'checkout.session.expired', {}), 'whsec_wrong')).rejects.toThrow();
  });
});

describe('handling', () => {
  test('paid session becomes a sale', async () => {
    await handleEvent(await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid' })), deps());
    expect(await state('c1')).toBe('sold');
    expect(sold).toEqual([['c1', 'c2']]);
    expect(rebuilds).toEqual(['sale']);
  });
  test('unpaid completion changes nothing', async () => {
    await handleEvent(await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'unpaid' })), deps());
    expect(await state('c1')).toBe('reserved');
    expect(sold).toEqual([]);
  });
  test('expiry frees the cushions', async () => {
    await handleEvent(await signed(event('evt_1', 'checkout.session.expired', {})), deps());
    expect(await state('c1')).toBeNull();
  });
  test('expiry after sale changes nothing', async () => {
    await handleEvent(await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid' })), deps());
    await handleEvent(await signed(event('evt_2', 'checkout.session.expired', {})), deps());
    expect(await state('c1')).toBe('sold');
  });
  test('same event twice', async () => {
    const e = await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid' }));
    await handleEvent(e, deps());
    await handleEvent(e, deps());
    expect(sold).toHaveLength(1);
    expect(rebuilds).toHaveLength(1);
  });
  test('a failure while handling lets Stripe retry the event', async () => {
    const e = await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid' }));
    await db.prepare('ALTER TABLE stock RENAME TO stock_away').run();
    await expect(handleEvent(e, deps())).rejects.toThrow();
    await db.prepare('ALTER TABLE stock_away RENAME TO stock').run();
    await handleEvent(e, deps());
    expect(await state('c1')).toBe('sold');
  });
  test('a late payment after the reservation lapsed is still recorded', async () => {
    // The reservation ran out and someone else's hold took the cushion before Stripe's (retried) event came.
    await hold(db, 'basket-b-0000000000', ['c1'], T + 10 * 60_000);
    await handleEvent(
      await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid', metadata: { basket: 'basket-a-0000000000', slugs: 'c1,c2' } })),
      deps(),
    );
    expect(await state('c1')).toBe('sold');
    expect(await state('c2')).toBe('sold');
    expect(sold.map((s) => [...s].sort())).toEqual([['c1', 'c2']]);
  });
  test('WordPress failing does not undo the sale', async () => {
    const failing = async () => {
      throw new Error('WordPress is down');
    };
    await handleEvent(await signed(event('evt_1', 'checkout.session.completed', { payment_status: 'paid' })), deps(failing));
    expect(await state('c1')).toBe('sold');
    expect(rebuilds).toEqual(['sale']);
  });
});
