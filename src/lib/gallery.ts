const isWide = (p: { width: number; height: number }) => p.width > p.height;

/**
 * Lays photos out two to a row, in order. Landscape photos follow, each with a
 * row to itself, so they never leave a gap beside an odd photo out.
 */
export function galleryRows<T extends { width: number; height: number }>(photos: T[]): T[][] {
  return pairUp([...photos.filter((p) => !isWide(p)), ...photos.filter(isWide)], isWide);
}

/**
 * Pairs photos in the order given; any photo `alone` picks gets a row to itself.
 * Used again in the browser when a photo is enlarged, so the rest flow on after it.
 */
export function pairUp<T>(photos: T[], alone: (photo: T) => boolean): T[][] {
  const rows: T[][] = [];
  let open: T[] | undefined;
  for (const photo of photos) {
    if (alone(photo)) {
      rows.push([photo]);
      open = undefined;
    } else if (open) {
      open.push(photo);
      open = undefined;
    } else {
      rows.push((open = [photo]));
    }
  }
  return rows;
}
