import { expect, test } from 'vitest';
import { nextReady } from '../src/lib/slides';

test('starts with the first loaded photo', () => {
  expect(nextReady(-1, [false, true, true])).toBe(1);
});
test('skips photos that have not loaded, and wraps round', () => {
  expect(nextReady(2, [true, false, true])).toBe(0);
  expect(nextReady(0, [true, false, true])).toBe(2);
});
test('stays put when nothing else is ready', () => {
  expect(nextReady(0, [true, false, false])).toBe(0);
  expect(nextReady(-1, [false, false])).toBe(-1);
});
