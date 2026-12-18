import sharp from 'sharp';
import { expect, test } from 'vitest';
import { parsePhotoName } from '../scripts/photo-names.mjs';
import { webSized } from '../scripts/web-sized.mjs';

test.each([
  ['1.First 1.png', { number: 1, angle: 1 }],
  ['14.Frist 1.png', { number: 14, angle: 1 }],
  ['29.FIrst 1.png', { number: 29, angle: 1 }],
  ['9.Third 1.png', { number: 9, angle: 3 }],
  ['22.Fourth 1.png', { number: 22, angle: 4 }],
  ['08-2.png', { number: 8, angle: 2 }],
  ['IMG_7620 1.png', null],
])('%s', (file, expected) => {
  expect(parsePhotoName(file)).toEqual(expected);
});

test('sideways camera photos are turned the right way up', async () => {
  const camera = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#888' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const { info } = await webSized(camera, 2800).toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([40, 60]);
});
