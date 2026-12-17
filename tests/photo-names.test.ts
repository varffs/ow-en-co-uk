import sharp from 'sharp';
import { expect, test } from 'vitest';
import { parsePhotoName, syncProducts } from '../scripts/photo-names.mjs';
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

const real = {
  slug: 'cushion-1', name: 'Bramble', story: 's', price: 50000, breed: 'Herdwick', size: '40cm x 40cm',
  images: [{ file: '01-1.webp', alt: 'Front' }], status: 'sold', placeholder: false,
};

test('importing adds new cushions and new photos without touching real details', () => {
  const out = syncProducts([real], ['02-1.webp', '01-2.webp', '01-1.webp']);
  expect(out.map((p) => p.slug)).toEqual(['cushion-1', 'cushion-2']);
  expect(out[0]).toMatchObject({ name: 'Bramble', price: 50000, status: 'sold' });
  expect(out[0]!.images.map((i) => i.file)).toEqual(['01-1.webp', '01-2.webp']);
  expect(out[0]!.images[0]!.alt).toBe('Front');
  expect(out[1]).toMatchObject({ name: 'Cushion 2', breed: 'To confirm', placeholder: true, status: 'available' });
});

test('photo order chosen by hand is kept, with new photos added after', () => {
  const images = [{ file: '01-2.webp', alt: 'Back' }, { file: '01-1.webp', alt: 'Front' }];
  const [out] = syncProducts([{ ...real, images }], ['01-1.webp', '01-2.webp', '01-3.webp']);
  expect(out!.images.map((i) => i.file)).toEqual(['01-2.webp', '01-1.webp', '01-3.webp']);
});

test('photos with other names are ignored', () => {
  expect(syncProducts([real], ['01-1.webp', 'detail.webp'])).toHaveLength(1);
});

test('sideways camera photos are turned the right way up', async () => {
  const camera = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#888' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const { info } = await webSized(camera, 2800).toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([40, 60]);
});
