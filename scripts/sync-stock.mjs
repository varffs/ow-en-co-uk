// After a deploy: tells the shop which cushions WordPress says are not sold, so ones unticked there (a refund,
// a return, a mistake) go back on sale. See src/server/sync.ts. Needs WP_URL, SITE_URL and SYNC_SECRET.
const { WP_URL, SITE_URL, SYNC_SECRET } = process.env;
if (!WP_URL || !SITE_URL || !SYNC_SECRET) {
  console.log('sync-stock: WP_URL, SITE_URL or SYNC_SECRET not set; skipped');
  process.exit(0);
}
// Taken before asking WordPress, so a sale it hears about meanwhile isn't undone (see relist()).
const readAt = Date.now();
const content = await (await fetch(new URL('/wp-json/owen/v1/content', WP_URL))).json();
const unsold = content.cushions.filter((c) => !c.sold).map((c) => c.slug);
const response = await fetch(new URL('/api/sync/', SITE_URL), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SYNC_SECRET}` },
  body: JSON.stringify({ unsold, readAt }),
});
if (!response.ok) throw new Error(`sync-stock: the shop said ${response.status}`);
console.log('sync-stock: back on sale:', (await response.json()).cleared.join(', ') || 'none');
