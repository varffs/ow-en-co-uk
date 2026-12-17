// Turns full-size exports in raw/ (git-ignored) into web-sized photos, and adds any
// new cushions to products.json. Cushion files can keep their Figma names, such as
// "14.First 1.png". Details already in products.json are left alone.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { parsePhotoName, syncProducts } from './photo-names.mjs';

const DATA = 'src/data/products.json';

async function convert(from, to, max) {
  const { width, height, size } = await sharp(from)
    .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(to);
  console.log(`${to} ${width}x${height} ${Math.round(size / 1024)}KB`);
}

const photosIn = async (dir) => {
  await mkdir(dir, { recursive: true });
  return (await readdir(dir)).filter((f) => /\.(png|jpe?g)$/i.test(f));
};

await mkdir('src/assets/photos', { recursive: true });
await mkdir('src/assets/products', { recursive: true });

for (const file of await photosIn('raw/photos')) {
  await convert(`raw/photos/${file}`, `src/assets/photos/${path.parse(file).name}.webp`, 2800);
}

for (const file of await photosIn('raw/cushions')) {
  const photo = parsePhotoName(file);
  if (!photo) {
    console.warn(`Skipped ${file}: name should look like "14.First" or "14-1"`);
    continue;
  }
  const name = `${String(photo.number).padStart(2, '0')}-${photo.angle}.webp`;
  await convert(`raw/cushions/${file}`, `src/assets/products/${name}`, 1640);
}

const existing = JSON.parse(await readFile(DATA, 'utf8').catch(() => '[]'));
const files = (await readdir('src/assets/products')).filter((f) => f.endsWith('.webp'));
await writeFile(DATA, `${JSON.stringify(syncProducts(existing, files), null, 2)}\n`);
