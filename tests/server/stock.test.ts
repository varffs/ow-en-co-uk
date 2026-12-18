import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  HOLD_MS,
  attachSession,
  availability,
  expire,
  hold,
  heldBy,
  markTold,
  openSessions,
  pendingWordPress,
  release,
  relist,
  reserve,
  seen,
  sell,
} from '../../src/server/stock';
import { freshDb } from './d1';

let db: D1Database;
let dispose: () => Promise<void>;
beforeEach(async () => ({ db, dispose } = await freshDb()));
afterEach(() => dispose());

const T = 1_000_000;
const A = 'basket-a-0000000000';
const B = 'basket-b-0000000000';
const state = (slug: string) => db.prepare('SELECT * FROM stock WHERE slug = ?').bind(slug).first<Record<string, unknown>>();

describe('holds', () => {
  test('first basket to add holds the cushion', async () => {
    expect(await hold(db, A, ['c1'], T)).toEqual({ held: ['c1'], lost: [] });
    expect(await hold(db, B, ['c1'], T + 1)).toEqual({ held: [], lost: ['c1'] });
  });
  test('two baskets racing for one cushion', async () => {
    const [a, b] = await Promise.all([hold(db, A, ['c1'], T), hold(db, B, ['c1'], T)]);
    expect([...a.held, ...b.held]).toEqual(['c1']);
    expect([...a.lost, ...b.lost]).toEqual(['c1']);
  });
  test('own hold renews', async () => {
    await hold(db, A, ['c1'], T);
    await hold(db, A, ['c1'], T + 60_000);
    expect((await state('c1'))?.until).toBe(T + 60_000 + HOLD_MS);
  });
  test('a lapsed hold can be taken', async () => {
    await hold(db, A, ['c1'], T);
    expect(await hold(db, B, ['c1'], T + HOLD_MS + 1)).toEqual({ held: ['c1'], lost: [] });
    expect(await hold(db, A, ['c1'], T + HOLD_MS + 2)).toEqual({ held: [], lost: ['c1'] });
  });
  test('sold is never held', async () => {
    await hold(db, A, ['c1'], T);
    await reserve(db, A, ['c1'], 'sess_1', T + 30 * 60_000, T);
    await sell(db, 'sess_1');
    expect(await hold(db, B, ['c1'], T + 365 * 24 * 3600_000)).toEqual({ held: [], lost: ['c1'] });
  });
  test('heldBy counts a basket’s live holds and checkouts', async () => {
    await hold(db, A, ['c1', 'c2'], T);
    await hold(db, A, ['old'], T - HOLD_MS - 1);
    await hold(db, B, ['c3'], T);
    expect((await heldBy(db, A, T)).sort()).toEqual(['c1', 'c2']);
  });
  test('release only drops your own hold', async () => {
    await hold(db, A, ['c1'], T);
    await release(db, B, 'c1');
    expect((await state('c1'))?.basket).toBe(A);
    await release(db, A, 'c1');
    expect(await state('c1')).toBeNull();
  });
});

describe('checkout', () => {
  test('reserve is all or nothing', async () => {
    await hold(db, A, ['c1', 'c2'], T);
    await hold(db, B, ['c3'], T);
    const result = await reserve(db, A, ['c1', 'c2', 'c3'], 'sess_1', T + 1000, T);
    expect(result).toEqual({ ok: false, lost: ['c3'] });
    expect((await state('c1'))?.state).toBe('held');
    expect((await state('c2'))?.state).toBe('held');
  });
  test('reserve takes this basket’s holds, or free cushions', async () => {
    await hold(db, A, ['c1'], T);
    expect(await reserve(db, A, ['c1', 'c2'], 'sess_1', T + 1000, T)).toEqual({ ok: true });
    expect((await state('c1'))?.state).toBe('reserved');
    expect((await state('c2'))?.session).toBe('sess_1');
  });
  test('a second checkout cannot take cushions from one still open', async () => {
    await reserve(db, A, ['c1'], 'sess_1', T + 1000, T);
    expect(await reserve(db, A, ['c1'], 'sess_2', T + 2000, T + 10)).toEqual({ ok: false, lost: ['c1'] });
    expect(await sell(db, 'sess_1')).toEqual(['c1']);
  });
  test('a lapsed checkout can be replaced', async () => {
    await reserve(db, A, ['c1'], 'sess_1', T + 1000, T);
    expect(await reserve(db, A, ['c1'], 'sess_2', T + 5000, T + 2000)).toEqual({ ok: true });
  });
  test('the guard counts only the cushions asked for', async () => {
    await reserve(db, A, ['c1', 'c2'], 'sess_1', T + 1000, T);
    await hold(db, B, ['c3'], T);
    // Same session id reused: rows already under it must not make up for a cushion not taken.
    expect(await reserve(db, A, ['c3'], 'sess_1', T + 1000, T)).toEqual({ ok: false, lost: ['c3'] });
  });
  test('repeated slugs are reserved once', async () => {
    expect(await reserve(db, A, ['c1', 'c1'], 'sess_1', T + 1000, T)).toEqual({ ok: true });
  });
  test('openSessions finds this basket’s checkouts still open for those cushions', async () => {
    await reserve(db, A, ['c1'], 'sess_1', T + 1000, T);
    await reserve(db, A, ['c2'], 'sess_2', T - 1, T - 10);
    await reserve(db, B, ['c3'], 'sess_3', T + 1000, T);
    expect(await openSessions(db, A, ['c1', 'c2', 'c3'], T)).toEqual(['sess_1']);
  });
  test('attachSession only moves this basket’s reservation', async () => {
    await reserve(db, A, ['c1'], 'pending_x', T + 1000, T);
    await attachSession(db, B, 'pending_x', 'cs_other');
    expect((await state('c1'))?.session).toBe('pending_x');
  });
  test('attachSession swaps the placeholder for Stripe’s id', async () => {
    await reserve(db, A, ['c1'], 'pending_x', T + 1000, T);
    await attachSession(db, A, 'pending_x', 'cs_test_1');
    expect((await state('c1'))?.session).toBe('cs_test_1');
  });
  test('sell turns a session’s reservations into sales, once', async () => {
    await reserve(db, A, ['c1', 'c2'], 'sess_1', T + 1000, T);
    expect((await sell(db, 'sess_1')).sort()).toEqual(['c1', 'c2']);
    expect(await sell(db, 'sess_1')).toEqual([]);
    expect((await state('c1'))?.state).toBe('sold');
  });
  test('expiry frees a reservation', async () => {
    await reserve(db, A, ['c1'], 'sess_1', T + 1000, T);
    await expire(db, 'sess_1');
    expect(await state('c1')).toBeNull();
  });
  test('expiry after sale changes nothing', async () => {
    await reserve(db, A, ['c1'], 'sess_1', T + 1000, T);
    await sell(db, 'sess_1');
    await expire(db, 'sess_1');
    expect((await state('c1'))?.state).toBe('sold');
  });
});

describe('what visitors see', () => {
  test('availability lists live holds and sales, not lapsed ones', async () => {
    await hold(db, A, ['held'], T);
    await hold(db, A, ['lapsed'], T - HOLD_MS - 1);
    await reserve(db, B, ['paying'], 'sess_1', T + 1000, T);
    await reserve(db, B, ['bought'], 'sess_2', T + 1000, T);
    await sell(db, 'sess_2');
    const now = await availability(db, T);
    expect(now.held.sort()).toEqual(['held', 'paying']);
    expect(now.sold).toEqual(['bought']);
  });
});

describe('WordPress', () => {
  test('relist clears only sales WordPress knows about', async () => {
    await reserve(db, A, ['told', 'untold'], 'sess_1', T + 1000, T);
    await sell(db, 'sess_1');
    expect((await pendingWordPress(db)).sort()).toEqual(['told', 'untold']);
    await markTold(db, ['told']);
    expect(await pendingWordPress(db)).toEqual(['untold']);
    expect(await relist(db, ['told', 'untold'], Date.now() + 3_600_000)).toEqual(['told']);
    expect(await state('told')).toBeNull();
    expect((await state('untold'))?.state).toBe('sold');
  });
  test('relist ignores sales WordPress was told about after its list was read', async () => {
    await reserve(db, A, ['early', 'late'], 'sess_1', T + 1000, T);
    await sell(db, 'sess_1');
    await markTold(db, ['early'], T + 1_000);
    await markTold(db, ['late'], T + 10 * 60_000);
    // WordPress's unsold list was read at T + 5 minutes: it can't have known about the late one yet.
    expect(await relist(db, ['early', 'late'], T + 5 * 60_000)).toEqual(['early']);
  });
  test('seen remembers event ids', async () => {
    expect(await seen(db, 'evt_1')).toBe(false);
    expect(await seen(db, 'evt_1')).toBe(true);
  });
});
