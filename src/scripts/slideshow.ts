import { nextReady } from '../lib/slides';

// Each photo: fades in over the logo, plain; the light logo fades in on top of it;
// the two fade out together, back to the logo; then straight on to the next photo.
// Timings in milliseconds. This file is the one place they are set: the fades in index.astro read
// --photo-fade and --mark-fade, written onto the stage below.

/** How long the logo has the screen to itself before the first photo, loading time included. */
const LOGO_ALONE = 1250;
/** From the photo starting to fade in until the light logo starts to appear. */
const PHOTO = 3000;
/** The light logo fading in. The photo starts to fade out as soon as it is in. */
const MARKED = 1000;
/** A photo fading in, and the photo and light logo fading out together. The next photo follows at once. */
const FADE_OUT = 1300;
/** One whole turn, used to pace loading. */
const HOLD = PHOTO + MARKED + FADE_OUT;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let firstPage = true;
/** Milliseconds since the logo appeared: at first paint on a first visit, or just now when coming from another page. */
function logoShownFor() {
  if (!firstPage) return 0;
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return paint ? performance.now() - paint.startTime : 0;
}

function start(stage: HTMLElement) {
  stage.style.setProperty('--photo-fade', `${FADE_OUT}ms`);
  stage.style.setProperty('--mark-fade', `${MARKED}ms`);
  const slides = [...stage.querySelectorAll<HTMLElement>('.slide')];
  const ready = slides.map(() => false);
  let current = -1;

  const load = async (i: number) => {
    const img = slides[i]?.querySelector('img');
    if (!img) return;
    img.loading = 'eager';
    try {
      await img.decode();
      ready[i] = true;
    } catch {
      // A photo that fails to load is left out of the rotation.
    }
  };

  const show = (i: number) => {
    slides[i]?.classList.add('is-active');
    stage.classList.add('has-photo');
    stage.classList.toggle('is-wide', slides[i]?.classList.contains('wide'));
    current = i;
  };

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const abort = new AbortController();
  /** Waits, then waits on while the tab is hidden; false once the visitor has left the page. */
  const pause = async (ms: number) => {
    await wait(ms);
    while (document.hidden && !abort.signal.aborted) await wait(250);
    return !abort.signal.aborted;
  };

  const cycle = async () => {
    for (;;) {
      const next = nextReady(current, ready);
      if (next < 0 || !ready[next]) {
        if (!(await pause(250))) return;
        continue;
      }
      show(next);
      if (still || !(await pause(PHOTO))) return;
      const slide = slides[next]!;
      slide.classList.add('is-marked');
      if (!(await pause(MARKED))) return;
      slide.classList.remove('is-active');
      stage.classList.remove('has-photo', 'is-wide');
      if (!(await pause(FADE_OUT))) return;
      slide.classList.remove('is-marked');
    }
  };

  Promise.all([load(0), wait(LOGO_ALONE - logoShownFor())]).then(async () => {
    if (abort.signal.aborted) return;
    cycle();
    if (still) return;
    // One at a time, so the next photo due is never competing with later ones.
    for (let i = 1; i < slides.length && !abort.signal.aborted; i++) {
      await Promise.race([load(i), wait(HOLD)]);
    }
  });

  document.addEventListener('astro:before-swap', () => abort.abort(), { once: true });
}

document.addEventListener('astro:page-load', () => {
  const stage = document.querySelector<HTMLElement>('.stage');
  // page-load can fire twice for one page if the visitor arrived before the last one finished loading.
  if (!stage || 'started' in stage.dataset) return;
  stage.dataset.started = '';
  start(stage);
});
document.addEventListener('astro:after-swap', () => (firstPage = false));
