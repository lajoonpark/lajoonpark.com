// The page's own words, on top of the world.
import type { Moment } from './flight.ts';
import { ramp } from './math.ts';

const hint = document.querySelector<HTMLElement>('#hint')!;

export function updatePage({ p }: Moment) {
  const there = 1 - ramp(0.08, 0.4, p);
  hint.style.opacity = String(there);
  hint.style.visibility = there ? 'visible' : 'hidden';
}
