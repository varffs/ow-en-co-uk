import { json } from './request';
import { markTold, pendingWordPress, relist } from './stock';

/**
 * Every 15 minutes: tells WordPress about sales it hasn't heard of (it was down, say), and if any got
 * through, asks for a rebuild so the site shows them. While WordPress stays down, they wait.
 */
export async function retryWordPress(deps: {
  db: D1Database;
  markSold: (slugs: string[]) => Promise<string[]>;
  rebuild: (reason: string) => Promise<void>;
}): Promise<void> {
  const pending = await pendingWordPress(deps.db);
  if (!pending.length) return;
  let told: string[];
  try {
    told = await deps.markSold(pending);
  } catch (error) {
    console.warn('WordPress still not told of sales:', error);
    return;
  }
  await markTold(deps.db, told);
  if (told.length) await deps.rebuild('sold').catch((error) => console.warn('Rebuild not requested:', error));
}

/** Compares secrets in time that doesn't depend on where they differ. */
function sameSecret(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * POST /api/sync/ with `Authorization: Bearer <SYNC_SECRET>` and { unsold, readAt }: after each deploy, the
 * cushions WordPress said were not sold, and when it was asked. Their sales are cleared, but only those WordPress has already been told
 * about, so a rebuild can't undo a sale whose WordPress update is still waiting.
 */
export async function handleSync(db: D1Database, secret: string, request: Request): Promise<Response> {
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (secret.length < 16 || !sameSecret(given, secret)) return json({ error: 'unauthorised' }, 401);
  let unsold: unknown;
  let readAt: unknown;
  try {
    ({ unsold, readAt } = (await request.json()) as { unsold?: unknown; readAt?: unknown });
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  if (!Array.isArray(unsold) || !unsold.every((s) => typeof s === 'string') || typeof readAt !== 'number')
    return json({ error: 'bad request' }, 400);
  return json({ cleared: await relist(db, unsold, readAt) });
}
