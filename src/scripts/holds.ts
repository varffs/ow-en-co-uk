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

/** Cushions in anyone's basket or checkout, and cushions sold since the last build; null if offline. */
export const liveState = () => call<{ held: string[]; sold: string[] }>('/api/availability/', { cache: 'no-store' });
