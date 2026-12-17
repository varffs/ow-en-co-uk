// Click a photo in a cushion's gallery to fill the gallery's width; click again to shrink it.
const DURATION = 350;

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-enlarge]');
  const gallery = button?.closest('article');
  const img = button?.querySelector('img');
  if (!button || !gallery || !img) return;

  const parts = [...gallery.querySelectorAll<HTMLElement>('.row img, .row ~ .after')];
  const before = parts.map((el) => el.getBoundingClientRect());

  const enlarge = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(enlarge));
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
