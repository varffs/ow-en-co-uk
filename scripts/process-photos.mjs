// Turns full-size exports in raw/ (git-ignored) into web-sized photos. Cushion files can
// keep their Figma names, such as "14.First 1.png". Cushion details live in WordPress
// (or src/content/local/products.json when building without it).
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { parsePhotoName } from './photo-names.mjs';
import { webSized } from './web-sized.mjs';

async function convert(from, to, max) {
  const { width, height, size } = await webSized(from, max).toFile(to);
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
  await convert(`raw/cushions/${file}`, `src/assets/products/${name}`, 2500);
}
