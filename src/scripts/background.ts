import { themeForPath } from '../lib/theme';

// Fades between pages. When the colour scheme changes, the background passes
// through --checkpoint on its way. Timings are in milliseconds.
const TEXT_OUT = 200;
const TO_CHECKPOINT = 250;
const TO_NEW_COLOUR = 450;
const TEXT_IN = 250;

type Prop = 'opacity' | 'color' | 'backgroundColor';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const running = new WeakMap<Element, Animation>();
/** Fades <main> as one, unless the page marks separate parts (see .cutout in global.css). */
const contents = () =>
  document.querySelectorAll<HTMLElement>('[data-fade], main:not(:has([data-fade])), footer');

/** Animates from wherever the element is now, replacing any fade in progress. */
function fade(el: Element | null, prop: Prop, to: string, duration: number, from?: string) {
  if (!el) return;
  const start = from ?? getComputedStyle(el)[prop];
  const animation = el.animate([{ [prop]: start }, { [prop]: to }], { duration, easing: 'ease-in-out', fill: 'forwards' });
  running.get(el)?.cancel();
  running.set(el, animation);
  return animation.finished.catch(() => {});
}

/** As fade(), then hands control back to the stylesheet. */
function settle(el: Element | null, prop: Prop, to: string, duration: number, from?: string) {
  fade(el, prop, to, duration, from);
  const animation = el && running.get(el);
  animation?.finished.then(() => animation.cancel()).catch(() => {});
}

let menuColour = '';

document.addEventListener('astro:before-preparation', (event) => {
  if (still()) return;
  const textGone = [...contents()].map((el) => fade(el, 'opacity', '0', TEXT_OUT));
  let background: Promise<unknown> | undefined;
  if (themeForPath(event.from.pathname) !== themeForPath(event.to.pathname)) {
    const checkpoint = getComputedStyle(document.documentElement).getPropertyValue('--checkpoint').trim();
    background = fade(document.querySelector('#backdrop'), 'backgroundColor', checkpoint, TO_CHECKPOINT);
  }
  const load = event.loader;
  event.loader = async () => {
    await Promise.all([load(), background, ...textGone]);
  };
});

document.addEventListener('astro:before-swap', () => {
  const menu = document.querySelector('header nav');
  if (menu) menuColour = getComputedStyle(menu).color;
});

document.addEventListener('astro:after-swap', () => {
  if (still()) return;
  const newColour = getComputedStyle(document.documentElement).backgroundColor;
  settle(document.querySelector('#backdrop'), 'backgroundColor', newColour, TO_NEW_COLOUR);
  const menu = document.querySelector('header nav');
  if (menu) settle(menu, 'color', getComputedStyle(menu).color, TO_NEW_COLOUR, menuColour);
  contents().forEach((el) => settle(el, 'opacity', '1', TEXT_IN, '0'));
});
