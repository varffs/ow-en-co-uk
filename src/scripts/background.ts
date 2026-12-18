import { themeForPath, type Theme } from '../lib/theme';

// Fades between pages. When the colour scheme changes, the background passes
// through --checkpoint on its way. Timings are in milliseconds.
const BACKGROUND = 1400;
/** How far through the background fade the checkpoint colour falls (0 to 1). */
const CHECKPOINT_AT = 0.4;
const TEXT_OUT = 400;
const TEXT_IN = 500;

type Prop = 'opacity' | 'color';

const root = document.documentElement;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const token = (name: string) => getComputedStyle(root).getPropertyValue(`--${name}`).trim();
/** Fades <main> as one, unless the page marks separate parts (see .cutout in global.css). */
const contents = () => document.querySelectorAll<HTMLElement>('[data-fade], main:not(:has([data-fade]))');

// The background is one unbroken animation on <html>, the only element that stays
// put while Astro swaps the page. It starts on click and runs on through the swap.
let background: { animation: Animation; theme: Theme } | undefined;

/** Hands the colour back to the stylesheet once the fade is over and the new page is in. */
function releaseBackground() {
  if (background?.animation.playState !== 'finished' || root.dataset.theme !== background.theme) return;
  background.animation.cancel();
  background = undefined;
}

/** Returns how long to wait before the new page may appear. */
function fadeBackground(theme: Theme): number {
  const current = background?.theme ?? root.dataset.theme;
  if (theme === current) return 0;
  const from = { backgroundColor: getComputedStyle(root).backgroundColor };
  const to = { backgroundColor: token(theme) };
  // Turning back part-way goes straight there, not through the checkpoint again.
  const via = background ? [] : [{ backgroundColor: token('checkpoint'), offset: CHECKPOINT_AT }];
  const animation = root.animate([from, ...via, to], { duration: BACKGROUND, easing: 'ease-in-out', fill: 'forwards' });
  background?.animation.cancel();
  background = { animation, theme };
  animation.finished.then(releaseBackground).catch(() => {});
  return BACKGROUND * CHECKPOINT_AT;
}

const running = new WeakMap<Element, Animation>();

/** Animates from wherever the element is now, replacing any fade in progress. */
function fade(el: Element, prop: Prop, to: string, duration: number, from?: string) {
  const start = from ?? getComputedStyle(el)[prop];
  const animation = el.animate([{ [prop]: start }, { [prop]: to }], { duration, easing: 'ease-in-out', fill: 'forwards' });
  running.get(el)?.cancel();
  running.set(el, animation);
  return animation.finished.catch(() => {});
}

/** As fade(), then hands control back to the stylesheet. */
function settle(el: Element, prop: Prop, to: string, duration: number, from?: string) {
  fade(el, prop, to, duration, from);
  const animation = running.get(el);
  animation?.finished.then(() => animation.cancel()).catch(() => {});
}

/** The menu, basket and footer stay on screen between pages and change colour with the background. */
const CHROME = ['header nav', 'header [data-basket-link]', 'footer'];
let chromeColours: (string | undefined)[] = [];
const chrome = () => CHROME.map((selector) => document.querySelector<HTMLElement>(selector));

document.addEventListener('astro:before-preparation', (event) => {
  if (still()) return;
  const textGone = [...contents()].map((el) => fade(el, 'opacity', '0', TEXT_OUT));
  const pause = wait(fadeBackground(themeForPath(event.to.pathname)));
  const load = event.loader;
  event.loader = async () => {
    await Promise.all([load(), pause, ...textGone]);
  };
});

document.addEventListener('astro:before-swap', () => {
  chromeColours = chrome().map((el) => el && getComputedStyle(el).color);
});

document.addEventListener('astro:after-swap', () => {
  releaseBackground();
  if (still()) return;
  chrome().forEach((el, i) => {
    const from = chromeColours[i];
    if (el && from) settle(el, 'color', getComputedStyle(el).color, BACKGROUND * (1 - CHECKPOINT_AT), from);
  });
  contents().forEach((el) => settle(el, 'opacity', '1', TEXT_IN, '0'));
});
