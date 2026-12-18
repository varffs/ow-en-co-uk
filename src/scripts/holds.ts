// The browser's side of basket holds (src/pages/api/hold.ts). Every call gives up after a few seconds;
// when the server can't be reached the basket carries on in the browser alone and checkout does the check.
import { url } from '../lib/url';

const TIMEOUT = 4000;

async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url(path), { ...init, signal: AbortSignal.timeout(TIMEOUT) });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

const post = (basket: string, action: 'add' | 'renew' | 'remove', slugs: string[], keepalive = false) =>
  call<{ held: string[]; lost: string[] }>('/api/hold/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ basket, action, slugs }),
    keepalive,
  });

/** Holds one cushion for this basket. */
export async function holdOne(basket: string, slug: string): Promise<'held' | 'taken' | 'offline'> {
  const result = await post(basket, 'add', [slug]);
  if (!result) return 'offline';
  return result.held.includes(slug) ? 'held' : 'taken';
}

/** Renews every hold in the basket; returns the cushions someone else has taken, or null if offline. */
export async function renewAll(basket: string, slugs: string[]): Promise<{ lost: string[] } | null> {
  if (!slugs.length) return { lost: [] };
  const result = await post(basket, 'renew', slugs);
  return result && { lost: result.lost };
}

/** Lets go of a cushion; doesn't wait, and survives the page changing. */
export function releaseOne(basket: string, slug: string): void {
  void post(basket, 'remove', [slug], true);
}

/** Starts a Stripe checkout for the basket. */
export async function checkout(basket: string, slugs: string[]): Promise<{ url: string } | { lost: string[] } | null> {
  try {
    const response = await fetch(url('/api/checkout/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ basket, slugs }),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 200 || response.status === 409) return await response.json();
    return null;
  } catch {
    return null;
  }
}

/** The visitor came back from Stripe without paying: close that checkout and keep the basket. */
export const cancelCheckout = (basket: string, session: string) =>
  call<{ closed: boolean }>('/api/checkout/cancel/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ basket, session }),
  });

/** Cushions in anyone's basket or checkout, and cushions sold since the last build; null if offline. */
export const liveState = () => call<{ held: string[]; sold: string[] }>('/api/availability/', { cache: 'no-store' });
