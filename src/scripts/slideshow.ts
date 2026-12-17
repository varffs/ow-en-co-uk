import { nextReady } from '../lib/slides';

const HOLD = 5000;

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

  load(0).then(async () => {
    advance();
    if (still && current === 0) return;
    const rest = slides.slice(1).map((_, i) =>
      load(i + 1).then(() => {
        if (current === -1) advance();
      }),
    );
    if (abort.signal.aborted) return;
    run();
    document.addEventListener('visibilitychange', run, { signal: abort.signal });
    await Promise.all(rest);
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
