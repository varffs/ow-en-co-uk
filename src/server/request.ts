/**
 * Test-only overrides, honoured only when the site is served from this machine: `x-test-now` moves
 * the clock, `x-test-scope` gives each browser test its own stock rows. Live requests never carry a
 * localhost address, so these do nothing in production.
 */
export function testOverrides(request: Request): { now: number; scope: string } {
  const local = ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);
  const clock = Number(request.headers.get('x-test-now'));
  return {
    now: local && clock > 0 ? clock : Date.now(),
    scope: local ? (request.headers.get('x-test-scope') ?? '').replace(/[^\w-]/g, '').slice(0, 64) : '',
  };
}

/** Turns cushion slugs into stock keys and back, inside a test scope when there is one. */
export function scoped(scope: string) {
  const prefix = scope ? `${scope}/` : '';
  return {
    key: (slug: string) => prefix + slug,
    slug: (key: string) => key.slice(prefix.length),
    mine: (key: string) => (prefix ? key.startsWith(prefix) : !key.includes('/')),
  };
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Reads a JSON body, or undefined if it isn't one. */
export async function body(request: Request): Promise<Record<string, unknown> | undefined> {
  try {
    const value = await request.json();
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What to count rate limits against: an IPv4 address, or an IPv6 address's /64 network, since one
 * IPv6 connection usually has a whole /64 of addresses to choose from.
 */
export function addressKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '').toLowerCase()).join(':')}::/64`;
}
