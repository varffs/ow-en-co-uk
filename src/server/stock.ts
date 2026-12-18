// Who has which cushion. One row per cushion that is held in a basket, reserved for a Stripe
// checkout, or sold; no row means available. Every change is a single conditional write, so two
// visitors can never both win the same cushion. Times are milliseconds since the epoch.

/** How long a basket keeps a cushion without the visitor opening another page. */
export const HOLD_MS = 20 * 60_000;
/** Extra time a checkout reservation outlives its Stripe session, so a late payment still lands. */
export const RESERVE_GRACE_MS = 5 * 60_000;

type Row = {
  slug: string;
  state: 'held' | 'reserved' | 'sold';
  basket: string | null;
  session: string | null;
  until: number | null;
};

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

/**
 * Holds each cushion for this basket, or renews its hold. A cushion can be held if it is free, already
 * this basket's, or its hold or reservation has run out. Sold cushions are never held.
 */
export async function hold(db: D1Database, basket: string, slugs: string[], now: number) {
  const held: string[] = [];
  const lost: string[] = [];
  for (const slug of slugs) {
    const { meta } = await db
      .prepare(
        `INSERT INTO stock (slug, state, basket, session, until, wp_told, updated) VALUES (?1, 'held', ?2, NULL, ?3, 0, ?4)
         ON CONFLICT (slug) DO UPDATE SET state = 'held', basket = excluded.basket, session = NULL,
           until = excluded.until, updated = excluded.updated
         WHERE stock.state != 'sold'
           AND ((stock.state = 'held' AND stock.basket = excluded.basket) OR stock.until < ?4)`,
      )
      .bind(slug, basket, now + HOLD_MS, now)
      .run();
    if (meta.changes > 0) {
      held.push(slug);
      continue;
    }
    // This basket's own checkout in progress still counts as held for it.
    const row = await db.prepare('SELECT * FROM stock WHERE slug = ?').bind(slug).first<Row>();
    const ownCheckout = row?.state === 'reserved' && row.basket === basket && (row.until ?? 0) >= now;
    (ownCheckout ? held : lost).push(slug);
  }
  return { held, lost };
}

/** Cushions this basket holds or is checking out right now. */
export async function heldBy(db: D1Database, basket: string, now: number): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT slug FROM stock WHERE basket = ? AND state != 'sold' AND until >= ?")
    .bind(basket, now)
    .all<{ slug: string }>();
  return results.map((r) => r.slug);
}

/** Lets go of a cushion this basket holds. Anyone else's hold, a checkout or a sale is left alone. */
export async function release(db: D1Database, basket: string, slug: string) {
  await db.prepare("DELETE FROM stock WHERE slug = ? AND basket = ? AND state = 'held'").bind(slug, basket).run();
}

/**
 * Reserves every cushion for a checkout, or none of them. Each must be free, held by this basket,
 * already reserved for this same session, or lapsed. A cushion in another checkout that is still open,
 * even this basket's, is not taken: that session could still be paid. `until` is when the reservation
 * runs out (the Stripe session's expiry plus grace).
 */
export async function reserve(
  db: D1Database,
  basket: string,
  slugs: string[],
  session: string,
  until: number,
  now: number,
): Promise<{ ok: true } | { ok: false; lost: string[] }> {
  slugs = [...new Set(slugs)];
  const writes = slugs.map((slug) =>
    db
      .prepare(
        `INSERT INTO stock (slug, state, basket, session, until, wp_told, updated) VALUES (?1, 'reserved', ?2, ?3, ?4, 0, ?5)
         ON CONFLICT (slug) DO UPDATE SET state = 'reserved', basket = excluded.basket, session = excluded.session,
           until = excluded.until, updated = excluded.updated
         WHERE stock.state != 'sold'
           AND ((stock.state = 'held' AND stock.basket = excluded.basket)
             OR (stock.state = 'reserved' AND stock.session = excluded.session)
             OR stock.until < ?5)`,
      )
      .bind(slug, basket, session, until, now),
  );
  // If any cushion was not taken, this breaks the table's state rule, which undoes the whole batch.
  const guard = db
    .prepare(
      `INSERT INTO stock (slug, state, updated)
       SELECT 'guard', 'not-all-reserved', 0
       WHERE (SELECT count(*) FROM stock
              WHERE session = ?1 AND state = 'reserved' AND slug IN (${slugs.map((_, i) => `?${i + 3}`).join(', ')})) < ?2`,
    )
    .bind(session, slugs.length, ...slugs);
  try {
    await db.batch([...writes, guard]);
    return { ok: true };
  } catch {
    const rows = await db
      .prepare(`SELECT * FROM stock WHERE slug IN (${placeholders(slugs.length)})`)
      .bind(...slugs)
      .all<Row>();
    const lost = rows.results
      .filter(
        (r) =>
          r.state === 'sold' ||
          ((r.until ?? 0) >= now && !(r.state === 'held' && r.basket === basket) && r.session !== session),
      )
      .map((r) => r.slug);
    return { ok: false, lost };
  }
}

/** This basket's checkouts still open for any of these cushions (say, a Stripe tab left open). */
export async function openSessions(db: D1Database, basket: string, slugs: string[], now: number): Promise<string[]> {
  if (!slugs.length) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT session FROM stock WHERE basket = ? AND state = 'reserved' AND until >= ?
       AND slug IN (${slugs.map((_, i) => `?${i + 3}`).join(', ')})`,
    )
    .bind(basket, now, ...slugs)
    .all<{ session: string }>();
  return results.map((r) => r.session);
}

/** Replaces the id this basket's reservation was made under with the Stripe session's own id. */
export async function attachSession(db: D1Database, basket: string, placeholder: string, session: string) {
  await db
    .prepare("UPDATE stock SET session = ? WHERE session = ? AND basket = ? AND state = 'reserved'")
    .bind(session, placeholder, basket)
    .run();
}

/** A paid session: its reserved cushions become sold. Returns them; a repeat returns nothing. */
export async function sell(db: D1Database, session: string, now = Date.now()): Promise<string[]> {
  const { results } = await db
    .prepare(
      `UPDATE stock SET state = 'sold', until = NULL, wp_told = 0, updated = ?
       WHERE session = ? AND state = 'reserved' RETURNING slug`,
    )
    .bind(now, session)
    .all<{ slug: string }>();
  return results.map((r) => r.slug);
}

/**
 * A paid session. Its cushions are sold even if the reservation lapsed before Stripe's event arrived (a slow
 * retry, say) and a basket has since taken them: the payment wins. `taken` lists cushions that had been
 * held or reserved by someone else; `doubleSold` lists ones already sold to another session, which need a
 * refund. Returns only newly sold cushions, so a repeated event returns nothing.
 */
export async function sellPaid(db: D1Database, session: string, slugs: string[], now = Date.now()) {
  const sold = await sell(db, session, now);
  const taken: string[] = [];
  const doubleSold: string[] = [];
  for (const slug of [...new Set(slugs)].filter((s) => !sold.includes(s))) {
    const row = await db.prepare('SELECT * FROM stock WHERE slug = ?').bind(slug).first<Row>();
    if (row?.state === 'sold') {
      if (row.session !== session) doubleSold.push(slug);
      continue;
    }
    if (row && (row.until ?? 0) >= now) taken.push(slug);
    await db
      .prepare(
        `INSERT INTO stock (slug, state, basket, session, until, wp_told, updated) VALUES (?1, 'sold', NULL, ?2, NULL, 0, ?3)
         ON CONFLICT (slug) DO UPDATE SET state = 'sold', session = excluded.session, until = NULL, wp_told = 0, updated = excluded.updated
         WHERE stock.state != 'sold'`,
      )
      .bind(slug, session, now)
      .run();
    sold.push(slug);
  }
  return { sold, taken, doubleSold };
}

/** An expired or cancelled session: its cushions are free again. Sales stand. */
export async function expire(db: D1Database, session: string) {
  await db.prepare("DELETE FROM stock WHERE session = ? AND state = 'reserved'").bind(session).run();
}

/** Cushions in someone's basket or checkout right now, and cushions sold. */
export async function availability(db: D1Database, now: number) {
  const { results } = await db
    .prepare("SELECT slug, state FROM stock WHERE state = 'sold' OR until >= ?")
    .bind(now)
    .all<{ slug: string; state: Row['state'] }>();
  return {
    held: results.filter((r) => r.state !== 'sold').map((r) => r.slug),
    sold: results.filter((r) => r.state === 'sold').map((r) => r.slug),
  };
}

/** Sales WordPress has not yet been told about. */
export async function pendingWordPress(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT slug FROM stock WHERE state = 'sold' AND wp_told = 0")
    .all<{ slug: string }>();
  return results.map((r) => r.slug);
}

/** Records that WordPress now shows these sales, and when. */
export async function markTold(db: D1Database, slugs: string[], now = Date.now()) {
  if (!slugs.length) return;
  await db
    .prepare(`UPDATE stock SET wp_told = 1, updated = ?1 WHERE state = 'sold' AND slug IN (${slugs.map((_, i) => `?${i + 2}`).join(', ')})`)
    .bind(now, ...slugs)
    .run();
}

/** Allowance for the clocks of the deploy job and the Worker disagreeing. */
const CLOCK_SLACK_MS = 60_000;

/**
 * Puts cushions back on sale that WordPress said were not sold when its list was read at `readAt`. Only
 * sales WordPress had already been told about by then are cleared, so neither a pending WordPress update
 * nor a sale landing while the list was being read can be undone.
 */
export async function relist(db: D1Database, unsold: string[], readAt: number): Promise<string[]> {
  if (!unsold.length) return [];
  const { results } = await db
    .prepare(
      `DELETE FROM stock WHERE state = 'sold' AND wp_told = 1 AND updated < ?1
       AND slug IN (${unsold.map((_, i) => `?${i + 2}`).join(', ')}) RETURNING slug`,
    )
    .bind(readAt - CLOCK_SLACK_MS, ...unsold)
    .all<{ slug: string }>();
  return results.map((r) => r.slug);
}

/** Forgets a Stripe event id, so Stripe's retry is handled again after a failure. */
export async function unsee(db: D1Database, eventId: string) {
  await db.prepare('DELETE FROM seen_events WHERE id = ?').bind(eventId).run();
}

/** Records a Stripe event id; true if it had been seen before. */
export async function seen(db: D1Database, eventId: string): Promise<boolean> {
  const { meta } = await db.prepare('INSERT OR IGNORE INTO seen_events (id) VALUES (?)').bind(eventId).run();
  return meta.changes === 0;
}
