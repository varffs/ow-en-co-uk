import { expect, test } from 'vitest';
import { themeForPath } from '../src/lib/theme';

test.each([
  ['/ow-en-co-uk/items/', 'brown'],
  ['/ow-en-co-uk/items', 'brown'],
  ['/ow-en-co-uk/items/cushion-1/', 'cream'],
  ['/ow-en-co-uk/', 'cream'],
  ['/ow-en-co-uk/story/', 'cream'],
])('%s is %s', (path, theme) => {
  expect(themeForPath(path)).toBe(theme);
});
