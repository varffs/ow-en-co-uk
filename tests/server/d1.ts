import { readdirSync, readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';

/** A fresh local D1 database (Cloudflare's own engine, via Miniflare) with the migrations applied. */
export async function freshDb() {
  const mf = new Miniflare({
    workers: [
      {
        config: { name: 'test', compatibilityDate: '2026-12-01', env: { DB: { type: 'd1', id: crypto.randomUUID() } } },
        legacy: { serviceWorkerScript: "addEventListener('fetch', (e) => e.respondWith(new Response('')))" },
      },
    ],
  });
  const db = (await mf.getD1Database('DB')) as unknown as D1Database;
  for (const file of readdirSync('migrations').sort()) {
    const sql = readFileSync(`migrations/${file}`, 'utf8').replace(/--.*$/gm, '');
    for (const statement of sql.split(';').map((s) => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  return { db, dispose: () => mf.dispose() };
}
