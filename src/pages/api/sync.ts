import type { APIRoute } from 'astro';
import { env } from '../../server/env';
import { handleSync } from '../../server/sync';

export const prerender = false;

/** After each deploy: puts back on sale cushions unticked in WordPress (see src/server/sync.ts). */
export const POST: APIRoute = ({ request }) => handleSync(env.DB, env.SYNC_SECRET ?? '', request);
