/** The next photo that has loaded, wrapping round. Stays on `current` if there is no other. */
export function nextReady(current: number, ready: boolean[]): number {
  for (let step = 1; step <= ready.length; step++) {
    const i = (current + step) % ready.length;
    if (ready[i]) return i;
  }
  return current;
}
