// Click a photo in a cushion's gallery to give it a row of its own at the gallery's full width,
// with the other photos flowing on around it in order; click again to shrink it.
import { pairUp } from '../lib/gallery';

const DURATION = 350;

/** Regroups the gallery's photos into rows: enlarged and landscape photos alone, the rest in pairs. */
function relayout(gallery: Element) {
  const rows = [...gallery.querySelectorAll<HTMLElement>(':scope > .row')];
  const template = rows[0];
  if (!template) return;
  const buttons = rows.flatMap((row) => [...row.querySelectorAll<HTMLElement>(':scope > [data-enlarge]')]);
  const ratio = (button: HTMLElement) => {
    const img = button.querySelector('img')!;
    return Number(img.getAttribute('width')) / Number(img.getAttribute('height'));
  };
  const alone = (button: HTMLElement) => button.getAttribute('aria-pressed') === 'true' || ratio(button) > 1;
  const focused = document.activeElement;

  const groups = pairUp(buttons, alone);
  let previous: HTMLElement | undefined;
  groups.forEach((group, i) => {
    const row = rows[i] ?? (template.cloneNode(false) as HTMLElement);
    if (!row.isConnected) previous!.insertAdjacentElement('afterend', row);
    const single = group.length === 1;
    row.classList.toggle('full', single && alone(group[0]!));
    row.classList.toggle('half', single && !alone(group[0]!));
    row.style.setProperty('--columns', single ? '1fr' : group.map((b) => `${ratio(b)}fr`).join(' '));
    row.replaceChildren(...group);
    previous = row;
  });
  rows.slice(groups.length).forEach((row) => row.remove());
  // Moving a button out and back in loses keyboard focus.
  if (focused instanceof HTMLElement && focused !== document.activeElement) focused.focus({ preventScroll: true });
}

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-enlarge]');
  const gallery = button?.closest('.gallery');
  const img = button?.querySelector('img');
  if (!button || !gallery || !img) return;

  // The photos, and whatever follows the gallery (the second Add to basket button).
  const after = [...(gallery.parentElement?.querySelectorAll<HTMLElement>(':scope > .gallery ~ *') ?? [])];
  const parts = [...gallery.querySelectorAll<HTMLElement>('.row img'), ...after];
  const before = parts.map((el) => el.getBoundingClientRect());

  const enlarge = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(enlarge));
  relayout(gallery);
  // Asks for a sharper file; the one on screen stays until it arrives. Never asks for a smaller one back.
  if (enlarge) img.sizes = button.dataset.enlarge!;
  button.scrollIntoView({ block: 'nearest', behavior: 'instant' });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Everything starts from where it was and glides to where it now belongs.
  parts.forEach((el, i) => {
    const from = before[i]!;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height || (from.x === to.x && from.y === to.y && from.width === to.width)) return;
    const shift = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})`;
    el.animate(
      [
        { transformOrigin: '0 0', transform: shift },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: DURATION, easing: 'ease-in-out' },
    );
  });
});
