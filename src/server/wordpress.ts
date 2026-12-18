/** Where WordPress is and the shop user it signs in as (an application password; see the plugin's README). */
export type WordPressAccess = { WP_URL: string; WP_SOLD_USER: string; WP_SOLD_PASSWORD: string };

/**
 * Ticks "Sold" on these cushions in WordPress. Returns the ones WordPress now knows about: those it marked,
 * and those it no longer has. Throws if WordPress can't be reached, so the sales stay pending.
 */
export async function markSold(access: WordPressAccess, slugs: string[], fetcher: typeof fetch = fetch): Promise<string[]> {
  const response = await fetcher(new URL('/wp-json/owen/v1/sold', access.WP_URL).href, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${access.WP_SOLD_USER}:${access.WP_SOLD_PASSWORD}`)}`,
    },
    body: JSON.stringify({ slugs }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`WordPress said ${response.status} when marking cushions sold`);
  const { sold = [], missing = [] } = (await response.json()) as { sold?: string[]; missing?: string[] };
  return slugs.filter((s) => sold.includes(s) || missing.includes(s));
}
