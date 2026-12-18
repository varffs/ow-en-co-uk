import type Stripe from 'stripe';
import { RESERVE_GRACE_MS, attachSession, expire, hold, openSessions, reserve } from './stock';

/** How long a Stripe checkout stays open (Stripe's shortest). */
export const CHECKOUT_MS = 30 * 60_000;
/** Tags these sessions in the Stripe dashboard. */
const INTEGRATION = 'owen-basket-qzmrtkwa';

export type Item = { slug: string; name: string; price: number; image: string };
export type CheckoutConfig = { siteUrl: string; shippingRates: string[]; countries: string[] };

/** The parts of the Stripe client checkout uses (a stand-in in tests). */
export type CheckoutStripe = {
  checkout: {
    sessions: {
      create(params: Stripe.Checkout.SessionCreateParams): Promise<{ id: string; url: string | null }>;
      expire(id: string): Promise<unknown>;
      retrieve(id: string): Promise<{ id: string; status: Stripe.Checkout.Session.Status | null }>;
    };
  };
};

/** A Stripe Checkout Session for these cushions. Prices go inline: there is no catalogue in Stripe. */
export function sessionParams(items: Item[], basket: string, config: CheckoutConfig, now: number): Stripe.Checkout.SessionCreateParams {
  return {
    mode: 'payment',
    line_items: items.map((item) => ({
      quantity: 1,
      price_data: {
        currency: 'gbp',
        unit_amount: item.price,
        product_data: { name: item.name, images: [item.image], metadata: { slug: item.slug } },
      },
    })),
    shipping_address_collection: { allowed_countries: config.countries as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] },
    ...(config.shippingRates.length ? { shipping_options: config.shippingRates.map((id) => ({ shipping_rate: id })) } : {}),
    expires_at: Math.floor((now + CHECKOUT_MS) / 1000),
    success_url: `${config.siteUrl}/basket/thanks/?session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.siteUrl}/basket/?cancelled={CHECKOUT_SESSION_ID}`,
    metadata: { basket, slugs: items.map((i) => i.slug).join(',') },
    integration_identifier: INTEGRATION,
  };
}

type Deps = {
  db: D1Database;
  stripe: CheckoutStripe;
  /** Cushions on sale, by slug. */
  catalogue: Map<string, Item>;
  config: CheckoutConfig;
  basket: string;
  slugs: string[];
  now: number;
  /** Slug to stock key (adds the test scope on localhost; see request.ts). */
  key: (slug: string) => string;
};

/**
 * Reserves the basket's cushions and opens a Stripe checkout for them. Returns Stripe's page, or the
 * cushions that can't be bought, or an error if Stripe can't be reached (the cushions stay held).
 */
export async function startCheckout(
  deps: Deps,
): Promise<{ url: string } | { lost: string[] } | { error: 'stripe' | 'busy' }> {
  const { db, stripe, catalogue, config, basket, now, key } = deps;
  const slugs = [...new Set(deps.slugs)];
  const unknown = slugs.filter((s) => !catalogue.has(s));
  if (!slugs.length || unknown.length) return { lost: unknown };

  const keys = slugs.map(key);
  const toSlug = (k: string) => slugs[keys.indexOf(k)] ?? k;
  const placeholder = `pending_${crypto.randomUUID()}`;
  const until = now + CHECKOUT_MS + RESERVE_GRACE_MS;

  let reserved = await reserve(db, basket, keys, placeholder, until, now);
  if (!reserved.ok) {
    // This basket's own earlier checkout, say a Stripe tab left open, is closed so this one can start;
    // one that has already been paid is left alone.
    const open = await openSessions(db, basket, keys, now);
    if (!open.length) return { lost: reserved.lost.map(toSlug) };
    // One still being set up (another tab, say) has no Stripe session yet: ask the visitor to try again.
    if (open.some((s) => !s.startsWith('cs_'))) return { error: 'busy' };
    for (const session of open) {
      try {
        await stripe.checkout.sessions.expire(session);
      } catch {
        const status = await stripe.checkout.sessions.retrieve(session).then((s) => s.status, () => null);
        if (status !== 'expired') continue;
      }
      await expire(db, session);
    }
    reserved = await reserve(db, basket, keys, placeholder, until, now);
    if (!reserved.ok) return { lost: reserved.lost.map(toSlug) };
  }

  try {
    const items = slugs.map((s) => catalogue.get(s)!);
    const session = await stripe.checkout.sessions.create(sessionParams(items, basket, config, now));
    if (!session.url) throw new Error('Stripe gave no checkout address');
    await attachSession(db, basket, placeholder, session.id);
    return { url: session.url };
  } catch {
    await expire(db, placeholder);
    await hold(db, basket, keys, now);
    return { error: 'stripe' };
  }
}
