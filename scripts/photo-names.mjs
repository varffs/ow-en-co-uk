// Figma layer names include the typos "Frist" and "FIrst".
const ANGLES = { first: 1, frist: 1, second: 2, third: 3, fourth: 4 };

/** "14.Frist 1.png" or "14-1.png" -> { number: 14, angle: 1 }; anything else -> null */
export function parsePhotoName(file) {
  const tidy = file.match(/^(\d+)-(\d)\.\w+$/);
  if (tidy) return { number: Number(tidy[1]), angle: Number(tidy[2]) };
  const layer = file.match(/^(\d+)\.([a-z]+)/i);
  const angle = layer && ANGLES[layer[2].toLowerCase()];
  return angle ? { number: Number(layer[1]), angle } : null;
}
