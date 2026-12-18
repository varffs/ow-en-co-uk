import { expect, test } from 'vitest';
import { placePhotos } from '../src/lib/story';

const shape = (parts: ReturnType<typeof placePhotos>) =>
  parts.map((p) => (p.kind === 'text' ? 'text' : `photos(${p.photos.length})`));

test('four photos go in pairs after paragraphs one and three', () => {
  expect(shape(placePhotos(['a', 'b', 'c', 'd'], [1, 2, 3, 4]))).toEqual([
    'text', 'photos(2)', 'text', 'text', 'photos(2)', 'text',
  ]);
});
test('with one paragraph the second pair follows it', () => {
  expect(shape(placePhotos(['a'], [1, 2, 3, 4]))).toEqual(['text', 'photos(2)', 'photos(2)']);
});
test('with no photos the text stands alone', () => {
  expect(shape(placePhotos(['a', 'b', 'c'], []))).toEqual(['text', 'text', 'text']);
});
test('the photos keep their order', () => {
  const parts = placePhotos(['a', 'b', 'c'], [1, 2, 3, 4]).filter((p) => p.kind === 'photos');
  expect(parts.map((p) => p.photos)).toEqual([[1, 2], [3, 4]]);
});
