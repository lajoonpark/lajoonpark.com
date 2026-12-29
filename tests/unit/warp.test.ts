import { expect, test } from 'vitest';
import { bentAt, stretched, unstretched } from '../../src/world/warp.ts';
import { range } from './helpers.ts';

test('the ground under you never stretches', () => {
  for (const d of [-5, 0, 5, 10]) expect(stretched(d, 2.2)).toBe(d);
});

test('it starts without a crease', () => {
  expect((stretched(10.01, 2.2) - 10) / 0.01).toBeCloseTo(1, 1);
});

test('far away it is 1 + pull times longer', () => {
  expect(stretched(5000, 1.4) / 5000).toBeCloseTo(2.4, 1);
});

test('there and back', () => {
  for (const d of [3, 12, 20, 80, 300])
    for (const k of [0, 0.45, 2.2])
      for (const reach of [1, 0.45]) expect(unstretched(stretched(d, k, reach), k, reach)).toBeCloseTo(d, 6);
});

test('further is always further', () => {
  for (const k of [0, 0.15, 2.2])
    for (const d of range(0, 200, 1)) expect(stretched(d + 1, k)).toBeGreaterThan(stretched(d, k));
});

test('the horizon bends like cloth pulled towards the figure', () => {
  expect(bentAt(30, 90, 0)).toBe(0);
  for (const x of [-60, 0, 60]) expect(bentAt(x, 10, 1)).toBe(0); // not under you
  expect(bentAt(80, 150, 1)).toBeGreaterThan(5); // up at the sides
  expect(bentAt(0, 300, 1)).toBeLessThanOrEqual(0); // down in the middle
  expect(bentAt(-80, 150, 1)).toBeCloseTo(bentAt(80, 150, 1), 6);
});
