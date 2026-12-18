export type Placed<B, P> = { kind: 'text'; block: B } | { kind: 'photos'; photos: P[] };

/**
 * Story's fixed layout: photos go in rows of `perRow`, each row after the paragraph numbered in `after`
 * (counting from 1). Rows with no paragraph left to follow go after the last one.
 */
export function placePhotos<B, P>(blocks: B[], photos: P[], after = [1, 3], perRow = 2): Placed<B, P>[] {
  const rows: P[][] = [];
  for (let i = 0; i < photos.length; i += perRow) rows.push(photos.slice(i, i + perRow));
  const out: Placed<B, P>[] = [];
  blocks.forEach((block, i) => {
    out.push({ kind: 'text', block });
    const row = after.indexOf(i + 1);
    if (row !== -1 && rows[row]) out.push({ kind: 'photos', photos: rows[row] });
  });
  rows.forEach((row, i) => {
    if ((after[i] ?? Infinity) > blocks.length) out.push({ kind: 'photos', photos: row });
  });
  return out;
}
