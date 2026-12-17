import { nextReady } from '../lib/slides';

/** How long the logo has the screen to itself before the first photo, loading time included. */
const LOGO_ALONE = 1250;
/** From one photo to the next, including the fade. */
const HOLD = 4000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let firstPage = true;
/** Milliseconds since the logo appeared: at first paint on a first visit, or just now when coming from another page. */
function logoShownFor() {
  if (!firstPage) return 0;
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return paint ? performance.now() - paint.startTime : 0;
}

function start(stage: HTMLElement) {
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
    if (i === current || i < 0) return;
    slides[current]?.classList.remove('is-active');
    slides[i]?.classList.add('is-active');
    stage.classList.add('has-photo');
    stage.classList.toggle('is-wide', slides[i]?.classList.contains('wide'));
    current = i;
  };
  const advance = () => show(nextReady(current, ready));

  let timer: ReturnType<typeof setInterval> | undefined;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const abort = new AbortController();

  const run = () => {
    clearInterval(timer);
    if (!still && !document.hidden) timer = setInterval(advance, HOLD);
  };

  Promise.all([load(0), wait(LOGO_ALONE - logoShownFor())]).then(async () => {
    if (abort.signal.aborted) return;
    advance();
    if (still && current === 0) return;
    run();
    document.addEventListener('visibilitychange', run, { signal: abort.signal });
    // One at a time, so the next photo due is never competing with later ones.
    for (let i = 1; i < slides.length && !abort.signal.aborted; i++) {
      const loaded = load(i).then(() => {
        if (current === -1) advance();
      });
      await Promise.race([loaded, wait(HOLD)]);
    }
  });

  document.addEventListener(
    'astro:before-swap',
    () => {
      clearInterval(timer);
      abort.abort();
    },
    { once: true },
  );
}

document.addEventListener('astro:page-load', () => {
  const stage = document.querySelector<HTMLElement>('.stage');
  // page-load can fire twice for one page if the visitor arrived before the last one finished loading.
  if (!stage || 'started' in stage.dataset) return;
  stage.dataset.started = '';
  start(stage);
});
document.addEventListener('astro:after-swap', () => (firstPage = false));
