/**
 * Lays photos out two to a row, in order. Landscape photos follow, each with a
 * row to itself, so they never leave a gap beside an odd photo out.
 */
export function galleryRows<T extends { width: number; height: number }>(photos: T[]): T[][] {
  const isWide = (p: T) => p.width > p.height;
  const rows: T[][] = [];
  for (const photo of photos.filter((p) => !isWide(p))) {
    const last = rows.at(-1);
    if (last?.length === 1) last.push(photo);
    else rows.push([photo]);
  }
  return [...rows, ...photos.filter(isWide).map((p) => [p])];
}
