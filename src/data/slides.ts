import type { ImageMetadata } from 'astro';
import doorway from '../assets/photos/doorway.webp';
import stack from '../assets/photos/stack.webp';
import washingLine from '../assets/photos/washing-line.webp';

/** Home page slideshow, in order. To add one, import the photo and add a line. */
export const slides: { image: ImageMetadata; alt: string }[] = [
  { image: stack, alt: 'Five sheepskin cushions stacked on a wooden chest in a cottage' },
  { image: washingLine, alt: 'A patched sheepskin pegged on a washing line between white sheets' },
  { image: doorway, alt: 'Sheepskin cushions piled in a cottage doorway above a log store' },
];
