import Stripe from 'stripe';
import { expire, seen, sellPaid, unsee } from './stock';

/** Checks Stripe's signature and reads the event (Workers need the async, Web Crypto variant). */
export function verifyEvent(stripe: Stripe, payload: string, signature: string, secret: string): Promise<Stripe.Event> {
  return stripe.webhooks.constructEventAsync(payload, signature, secret, undefined, Stripe.createSubtleCryptoProvider());
}

type Deps = {
  db: D1Database;
  /** Ticks "Sold" in WordPress; may fail, the scheduled retry catches up (Task 8). */
  markSold: (slugs: string[]) => Promise<void>;
  /** Asks GitHub to rebuild the site. */
  rebuild: (reason: string) => Promise<void>;
};

/**
 * Records what Stripe tells us. A paid checkout becomes a sale; an expired one frees its cushions.
 * Each event is handled once, however often Stripe sends it, and a sale is never undone here.
 */
export async function handleEvent(event: Stripe.Event, deps: Deps): Promise<void> {
  if (await seen(deps.db, event.id)) return;
  try {
    await handle(event, deps);
  } catch (error) {
    // Not handled after all: forget it, so Stripe's retry (after our error response) is handled again.
    await unsee(deps.db, event.id);
    throw error;
  }
}

async function handle(event: Stripe.Event, deps: Deps) {
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    if (session.payment_status !== 'paid') {
      // Only instant payment methods are switched on, so this should not happen; the reservation runs out.
      console.warn(`Checkout ${session.id} completed without payment (${session.payment_status})`);
      return;
    }
    const named = (session.metadata?.slugs ?? '').split(',').filter(Boolean);
    const { sold: slugs, taken, doubleSold } = await sellPaid(deps.db, session.id, named);
    if (taken.length) console.warn(`Paid checkout ${session.id} arrived late; took ${taken.join(', ')} back from other baskets`);
    if (doubleSold.length)
      console.error(`REFUND NEEDED: checkout ${session.id} paid for ${doubleSold.join(', ')}, already sold to someone else`);
    if (!slugs.length) return;
    await deps.markSold(slugs).catch((error) => console.warn('WordPress not told of sale yet:', error));
    await deps.rebuild('sale').catch((error) => console.warn('Rebuild not requested:', error));
  } else if (event.type === 'checkout.session.expired') {
    await expire(deps.db, event.data.object.id);
  }
}
