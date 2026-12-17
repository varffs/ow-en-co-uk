import sharp from 'sharp';

/**
 * High-quality webp no larger than `max` pixels on its long edge.
 * @param {string | Buffer} input
 * @param {number} max
 */
export const webSized = (input, max) =>
  sharp(input)
    .autoOrient()
    .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 100 });
