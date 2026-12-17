import type { ImageMetadata } from 'astro';
import cliff from '../assets/photos/7619.webp';
import sky from '../assets/photos/7350.webp';
import meadow from '../assets/photos/6299.webp';
import hug from '../assets/photos/6414.webp';
import bolster from '../assets/photos/6442.webp';
import backgammon from '../assets/photos/6565.webp';
import doorway from '../assets/photos/doorway.webp';
import stack from '../assets/photos/stack.webp';
import washingLine from '../assets/photos/washing-line.webp';

/** Home page slideshow, in order. Numbered files keep the photographer's numbers. */
export const slides: { image: ImageMetadata; alt: string }[] = [
  { image: stack, alt: 'Five sheepskin cushions stacked on a wooden chest in a cottage' },
  { image: cliff, alt: 'Two people carrying a very long dark sheepskin bolster along a clifftop' },
  { image: bolster, alt: 'A person holding a striped bolster in front of a green cloth in a meadow' },
  { image: meadow, alt: 'Four people crossing a meadow, each carrying a cushion' },
  { image: washingLine, alt: 'A patched sheepskin pegged on a washing line between white sheets' },
  { image: backgammon, alt: 'Friends lying among sheepskins, playing backgammon and reading the paper' },
  { image: doorway, alt: 'Sheepskin cushions piled in a cottage doorway above a log store' },
  { image: hug, alt: 'A person in a blue jacket hugging a large cushion against the sky' },
  { image: sky, alt: 'Two hands holding a cream cushion up against the sea and sky' },
];
