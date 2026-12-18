import { expect, test } from 'vitest';
import { galleryRows, pairUp } from '../src/lib/gallery';

const names = (rows: { n: string }[][]) => rows.map((row) => row.map((p) => p.n).join('+'));
const square = (n: string) => ({ n, width: 10, height: 10 });
const tall = (n: string) => ({ n, width: 8, height: 10 });
const wide = (n: string) => ({ n, width: 14, height: 10 });

test('front and back sit side by side', () => {
  expect(names(galleryRows([square('front'), square('back')]))).toEqual(['front+back']);
});
test('a landscape photo gets a row to itself', () => {
  expect(names(galleryRows([square('a'), square('b'), wide('w')]))).toEqual(['a+b', 'w']);
});
test('a landscape photo does not leave a gap beside an odd one out', () => {
  expect(names(galleryRows([square('a'), square('b'), square('c'), wide('w'), tall('t')]))).toEqual(['a+b', 'c+t', 'w']);
});
test('a leftover photo stands alone', () => {
  expect(names(galleryRows([square('a'), square('b'), tall('t')]))).toEqual(['a+b', 't']);
});

const photos = ['a', 'b', 'c', 'd'].map(square);
const enlarged = (...which: string[]) => (p: { n: string }) => which.includes(p.n);
test('enlarging the first photo moves the rest along, in order', () => {
  expect(names(pairUp(photos, enlarged('a')))).toEqual(['a', 'b+c', 'd']);
});
test('enlarging the second photo leaves the first on its own before it', () => {
  expect(names(pairUp(photos, enlarged('b')))).toEqual(['a', 'b', 'c+d']);
});
test('enlarging nothing pairs as before', () => {
  expect(names(pairUp(photos, enlarged()))).toEqual(['a+b', 'c+d']);
});
