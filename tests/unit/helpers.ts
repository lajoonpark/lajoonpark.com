import type { Screen } from '../../src/world/framing.ts';

export function range(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
}

/** A laptop, a phone both ways round, and windows that are very short, very wide and very small. */
export const SIZES: Screen[] = [
  [1440, 900], [390, 844], [844, 390], [1280, 600], [3440, 1440], [320, 568],
].map(([width, height]) => ({ width, height }));
export const LAPTOP = SIZES[0];
