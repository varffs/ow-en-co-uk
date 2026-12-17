// Figma layer names include the typos "Frist" and "FIrst".
const ANGLES = { first: 1, frist: 1, second: 2, third: 3, fourth: 4 };

/** "14.Frist 1.png" or "14-1.png" -> { number: 14, angle: 1 }; anything else -> null */
export function parsePhotoName(file) {
  const tidy = file.match(/^(\d+)-(\d)\.\w+$/);
  if (tidy) return { number: Number(tidy[1]), angle: Number(tidy[2]) };
  const layer = file.match(/^(\d+)\.([a-z]+)/i);
  const angle = layer && ANGLES[layer[2].toLowerCase()];
  return angle ? { number: Number(layer[1]), angle } : null;
}

const PRICES = [40000, 45000, 42000, 39500, 43500, 41000, 38500, 44000, 40500, 46000, 39000, 42500, 41500];

/**
 * Adds cushions and photos found on disk. Details already in the file are kept.
 * @param {any[]} existing
 * @param {string[]} files
 * @returns {{ slug: string, images: { file: string, alt: string }[] }[]}
 */
export function syncProducts(existing, files) {
  const photos = new Map();
  for (const file of [...files].sort()) {
    const photo = parsePhotoName(file);
    if (!photo) continue;
    const { number } = photo;
    photos.set(number, [...(photos.get(number) ?? []), file]);
  }
  const bySlug = new Map(existing.map((p) => [p.slug, p]));
  for (const [number, names] of photos) {
    const slug = `cushion-${number}`;
    const product = bySlug.get(slug) ?? {
      slug,
      name: `Cushion ${number}`,
      story: 'Something to be said about this item. At least we can have some info about them.',
      price: PRICES[(number - 1) % PRICES.length],
      breed: 'To confirm',
      size: 'To confirm',
      images: [],
      status: 'available',
      placeholder: true,
    };
    const known = product.images.map((i) => i.file);
    const added = names
      .filter((file) => !known.includes(file))
      .map((file) => {
        const { angle } = parsePhotoName(file);
        return { file, alt: `${product.name}, ${angle === 1 ? 'front' : `view ${angle}`}` };
      });
    bySlug.set(slug, { ...product, images: [...product.images, ...added] });
  }
  const order = (p) => Number(p.slug.match(/^cushion-(\d+)$/)?.[1] ?? Infinity);
  return [...bySlug.values()].sort((a, b) => order(a) - order(b) || 0);
}
