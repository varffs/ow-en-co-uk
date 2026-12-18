import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import type { Loader } from 'astro/loaders';
import { allPhotos, mapContent, type WpContent, type WpPhoto } from './wp-map';

/**
 * Content from WordPress (the owen-cms plugin), read once per build. Photos are downloaded next to a copy of
 * the content in `dir`, so Astro's image() resolves them like local files and optimises them as before.
 * A photo already downloaded (same id, same last change) is not fetched again.
 */
export function wordpress(url: string, dir = 'src/assets/wp') {
  let loaded: Promise<ReturnType<typeof mapContent>> | undefined;
  const contentFile = `${dir}/content.json`;
  const fileFor = (p: WpPhoto) => `${p.id}-${p.modified}${extname(new URL(p.url).pathname).toLowerCase() || '.jpg'}`;

  async function load() {
    const response = await fetch(new URL('/wp-json/owen/v1/content', url), { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`WordPress content: ${response.status} ${response.statusText} from ${url}`);
    const content = (await response.json()) as WpContent;
    const mapped = mapContent(content, (p) => `./${fileFor(p)}`);
    await mkdir(dir, { recursive: true });
    const photos = allPhotos(content).filter((p) => !existsSync(`${dir}/${fileFor(p)}`));
    for (let i = 0; i < photos.length; i += 4) {
      await Promise.all(
        photos.slice(i, i + 4).map(async (p) => {
          const file = await fetch(p.url, { signal: AbortSignal.timeout(120_000) });
          if (!file.ok) throw new Error(`WordPress photo ${p.url}: ${file.status}`);
          await writeFile(`${dir}/${fileFor(p)}`, Buffer.from(await file.arrayBuffer()));
        }),
      );
    }
    await writeFile(contentFile, JSON.stringify(mapped, null, 2));
    return mapped;
  }

  const collection = (name: string, pick: (m: ReturnType<typeof mapContent>) => { id: string; data: Record<string, unknown> }[]): Loader => ({
    name: `wordpress-${name}`,
    async load({ store, parseData, logger }) {
      loaded ??= load();
      const entries = pick(await loaded);
      store.clear();
      for (const { id, data } of entries) store.set({ id, data: await parseData({ id, data, filePath: resolve(contentFile) }), filePath: contentFile });
      logger.info(`${entries.length} ${name} from WordPress`);
    },
  });

  return {
    products: collection('products', (m) => m.products.map((p) => ({ id: p.slug, data: p }))),
    pages: collection('pages', (m) => m.pages.map((p) => ({ id: p.id, data: p }))),
    slides: collection('slides', (m) => m.slides.map((s) => ({ id: s.id, data: s }))),
  };
}
