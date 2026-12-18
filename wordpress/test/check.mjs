// Acceptance check for the WordPress plugin: boots WordPress Playground (no Docker) with the plugin and
// sample content from setup.php, checks the endpoints and permissions, and saves the content endpoint's
// response to tests/fixtures/wp/content.json for the site's loader tests.
//   node wordpress/test/check.mjs            run the checks
//   node wordpress/test/check.mjs --serve    then keep WordPress running (for building the site against it)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const PORT = 9400;
const site = `http://127.0.0.1:${PORT}`;
const root = decodeURIComponent(new URL('../..', import.meta.url).pathname);
const server = spawn(
  'npx',
  [
    '-y', '@wp-playground/cli@3.1.71', 'server', `--port=${PORT}`,
    `--mount=${root}wordpress/owen-cms:/wordpress/wp-content/plugins/owen-cms`,
    `--mount=${root}wordpress/test/mu:/wordpress/wp-content/mu-plugins`,
    `--mount=${root}wordpress/test:/owen-test`,
    `--mount=${root}src/assets:/owen-assets`,
    '--define', 'WP_ENVIRONMENT_TYPE', 'local',
    `--blueprint=${root}wordpress/test/blueprint.json`,
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));

const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push(`ok   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`);
  }
};
const api = (path, { user, ...init } = {}) =>
  fetch(`${site}/wp-json${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: `Basic ${Buffer.from(`${user.user}:${user.password}`).toString('base64')}` } : {}),
    },
  });

try {
  for (let i = 0; ; i++) {
    if (i > 240) throw new Error(`WordPress did not start:\n${log.slice(-2000)}`);
    try {
      if ((await fetch(`${site}/wp-content/uploads/owen-test.json`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  const test = await (await fetch(`${site}/wp-content/uploads/owen-test.json`)).json();
  const content = async () => (await api('/owen/v1/content')).json();

  const first = await content();
  mkdirSync(`${root}tests/fixtures/wp`, { recursive: true });
  writeFileSync(`${root}tests/fixtures/wp/content.json`, JSON.stringify(first, null, 2) + '\n');

  await check('published cushions only, in grid order, with their fields', async () => {
    assert.deepEqual(first.cushions.map((c) => c.slug), ['swirl', 'bramble']);
    const bramble = first.cushions[1];
    assert.equal(bramble.name, 'Bramble');
    assert.equal(bramble.price, 425);
    assert.equal(bramble.breed, 'Herdwick');
    assert.equal(bramble.sold, false);
    assert.deepEqual(bramble.cutouts.map((p) => p.alt), ['Chequered cushion, front', 'Chequered cushion, back']);
    assert.match(bramble.cutouts[0].url, /^http.*01-1.*\.webp$/);
    assert.ok(bramble.cutouts[0].width > 0 && bramble.cutouts[0].modified);
    assert.equal(bramble.shoot.length, 1);
  });
  await check('password-protected cushions are left out', async () => {
    assert.ok(!first.cushions.some((c) => c.slug === 'locked'));
  });
  await check('someone who can only write posts cannot add or edit cushions', async () => {
    const edit = await api(`/wp/v2/cushion/${test.cushions[0]}`, { method: 'POST', user: test.writer, body: JSON.stringify({ meta: { owen_price: 1 } }) });
    assert.ok([401, 403].includes(edit.status), `edit: status ${edit.status}`);
    const add = await api('/wp/v2/cushion', { method: 'POST', user: test.writer, body: JSON.stringify({ title: 'Mine', status: 'publish' }) });
    assert.ok([401, 403].includes(add.status), `add: status ${add.status}`);
  });
  await check('pages come as rendered text with their photos', async () => {
    const story = first.pages.find((p) => p.slug === 'story');
    assert.match(story.content, /<p[^>]*>Two <a href="https:\/\/example.com">link<\/a>.<\/p>/);
    assert.doesNotMatch(story.content, /<script/);
    assert.equal(story.photos.length, 4);
    assert.match(first.pages.find((p) => p.slug === 'terms').content, /<h2[^>]*>Returns<\/h2>/);
    assert.deepEqual(first.pages.map((p) => p.slug).sort(), ['contact', 'privacy', 'shop', 'story', 'terms']);
  });
  await check('the slideshow keeps its order', async () => {
    assert.deepEqual(first.slides.map((p) => p.alt), ['Shoot photo doorway', 'Shoot photo 6842']);
  });
  await check('nobody can mark a cushion sold without signing in', async () => {
    assert.equal((await api('/owen/v1/sold', { method: 'POST', body: JSON.stringify({ slugs: ['bramble'] }) })).status, 401);
  });
  await check('the shop user can mark cushions sold', async () => {
    const response = await api('/owen/v1/sold', { method: 'POST', user: test.shop, body: JSON.stringify({ slugs: ['bramble', 'nope'] }) });
    const text = await response.text();
    assert.equal(response.status, 200, text);
    assert.deepEqual(JSON.parse(text), { sold: ['bramble'], missing: ['nope'] });
    assert.equal((await content()).cushions.find((c) => c.slug === 'bramble').sold, true);
  });
  await check('the shop user can change nothing else', async () => {
    const response = await api(`/wp/v2/cushion/${test.cushions[0]}`, { method: 'POST', user: test.shop, body: JSON.stringify({ meta: { owen_price: 1 } }) });
    assert.ok([401, 403].includes(response.status), `status ${response.status}`);
  });
  await check('marking sold does not ask for a rebuild (the shop asks itself)', async () => {
    const state = await (await api('/owen-test/v1/state')).json();
    assert.equal(state.scheduled, 0);
  });
  await check('a published cushion keeps its address', async () => {
    const response = await api(`/wp/v2/cushion/${test.cushions[0]}`, { method: 'POST', user: test.admin, body: JSON.stringify({ slug: 'renamed' }) });
    const text = await response.text();
    assert.equal(response.status, 200, text);
    assert.equal(JSON.parse(text).slug, 'bramble');
  });
  await check('several saves ask GitHub for one rebuild, a couple of minutes later', async () => {
    for (const story of ['One', 'Two', 'Three'])
      await api(`/wp/v2/cushion/${test.cushions[1]}`, { method: 'POST', user: test.admin, body: JSON.stringify({ meta: { owen_story: story } }) });
    assert.equal((await (await api('/owen-test/v1/state')).json()).scheduled, 1);
    await api('/owen-test/v1/run-rebuild', { method: 'POST' });
    const { requests } = await (await api('/owen-test/v1/state')).json();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://api.github.com/repos/example/ow-en/actions/workflows/deploy-cloudflare.yml/dispatches');
    assert.deepEqual(JSON.parse(requests[0].body), { ref: 'main', inputs: { reason: 'wordpress' } });
  });
  await check('photo fields keep only images, and prices stay positive', async () => {
    const response = await api(`/wp/v2/cushion/${test.cushions[1]}`, {
      method: 'POST', user: test.admin,
      body: JSON.stringify({ meta: { owen_shoot: [test.pdf, 999999, test.image], owen_price: -5 } }),
    });
    const text = await response.text();
    assert.equal(response.status, 200, text);
    const meta = JSON.parse(text).meta;
    assert.deepEqual(meta.owen_shoot, [test.image]);
    assert.equal(meta.owen_price, 0);
  });
  await check('a cushion that would break the site stays a draft, saying why', async () => {
    const fields = { owen_story: 'S', owen_price: 100, owen_breed: 'B', owen_size: 'Z', owen_cutouts: [test.image] };
    const make = async (meta) => {
      const response = await api('/wp/v2/cushion', { method: 'POST', user: test.admin, body: JSON.stringify({ title: 'New', status: 'publish', meta }) });
      const { id } = JSON.parse(await response.text());
      // Read it back: WordPress's own reply is built from the post as it was before the check ran.
      return JSON.parse(await (await api(`/wp/v2/cushion/${id}?context=edit`, { user: test.admin })).text());
    };
    const ok = await make(fields);
    assert.equal(ok.status, 'publish', JSON.stringify(ok.owen_problems));
    for (const [label, meta] of [['no description', { owen_cutouts: [test.noAltImage] }], ['no price', { owen_price: 0 }], ['no photos', { owen_cutouts: [] }]]) {
      const made = await make({ ...fields, ...meta });
      assert.equal(made.status, 'draft', `${label}: ${JSON.stringify(made.owen_problems ?? made)}`);
      assert.ok(made.owen_problems.length, label);
    }
    const content = await (await api('/owen/v1/content')).json();
    assert.equal(content.cushions.filter((c) => c.name === 'New').length, 1);
  });
} finally {
  if (!process.argv.includes('--serve')) server.kill();
}
console.log(results.join('\n'));
if (process.argv.includes('--serve')) {
  console.log(`WordPress running at ${site} (Ctrl-C to stop)`);
  await new Promise(() => {});
}
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
