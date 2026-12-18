import type { APIRoute } from 'astro';
import { env } from '../../server/env';

export const prerender = false;

/** For deploy checks: the Worker runs and the stock database answers. */
export const GET: APIRoute = async () => {
  const db = await env.DB.prepare('SELECT count(*) AS n FROM stock')
    .first()
    .then(() => true)
    .catch(() => false);
  return Response.json({ ok: true, db }, { headers: { 'Cache-Control': 'no-store' } });
};
