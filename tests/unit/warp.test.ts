import { expect, test } from 'vitest';
import { fold, FLAT, landAt, type Fold } from '../../src/world/warp.ts';
import type { Vec3 } from '../../src/world/math.ts';
import { range } from './helpers.ts';

const flat: Fold = { eyeZ: 0, figure: 100, curl: 0, twist: 0, tower: 0, from: -9, more: 0, fresh: 0, calm: 0 };
const curled = { ...flat, curl: 1.2, tower: 1.2 }, twisted = { ...flat, twist: 0.5 }, both = { ...flat, curl: 1.2, twist: 0.5, tower: 1.7 };
const apart = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]));

test('a flat world is left alone', () => {
  for (const at of [[0, 0, -50], [30, 2, -200], [-4, 1, 10]] as Vec3[]) expect(apart(fold(at, flat), at)).toBeLessThan(1e-9);
});

test('the land under you never folds', () => {
  for (const world of [curled, twisted, both]) for (const d of [-20, 0, FLAT]) expect(apart(fold([3, 0, -d], world), [3, 0, -d])).toBeLessThan(1e-9);
});

test('it folds without a crease', () => {
  for (const d of range(1, 200, 0.5)) {
    const step = (from: number) => apart(fold([0, 0, -from], both), fold([0, 0, -from - 0.5], both));
    expect(Math.abs(step(d) - step(d - 0.5))).toBeLessThan(0.02);
  }
});

test('folding bends the land and never pulls it longer', () => {
  for (const d of range(0, 200, 1)) expect(apart(fold([0, 0, -d], curled), fold([0, 0, -d - 1], curled))).toBeCloseTo(1, 2);
});

test('the figure ends up standing at the angle asked for', () => {
  const feet = fold([0, 0, -100], curled), head = fold([0, 1, -100], curled);
  expect(Math.atan2(head[2] - feet[2], head[1] - feet[1])).toBeCloseTo(1.2, 5); // leaning back towards you, because the land rises
  expect(feet[1]).toBeGreaterThan(30);
  const [x, y] = fold([0, 1, -100], twisted);
  expect(Math.atan2(-x, y)).toBeCloseTo(0.5, 5);
});

test('the land behind the figure goes on rising, as far as asked and no further', () => {
  const steep = { ...flat, curl: 0.6, tower: 1.7 };
  for (const d of [170, 200, 400]) {
    const [, y, z] = fold([0, 0, -d], steep), [, higher, back] = fold([0, 0, -d - 1], steep);
    expect(Math.atan2(higher - y, z - back)).toBeCloseTo(1.7, 3);
  }
});

test('the land around you stays, and the land around the figure goes with it', () => {
  const world = { ...flat, more: 40 };
  for (const d of [-10, 0, 9]) expect(landAt(-d, world)).toBeCloseTo(-d, 6);
  for (const d of [94, 100, 150]) expect(landAt(-d, world)).toBeCloseTo(-d + 40, 6);
});
