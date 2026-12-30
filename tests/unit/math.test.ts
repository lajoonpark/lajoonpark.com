import { expect, test } from 'vitest';
import { keyed, random, steady } from '../../src/world/math.ts';

test('keyed eases between its keys and holds at the ends', () => {
  const keys: [number, number][] = [[1, 0], [2, 10]];
  expect(keyed(keys, 0)).toBe(0);
  expect(keyed(keys, 1.5)).toBe(5);
  expect(keyed(keys, 1.1)).toBeLessThan(1);
  expect(keyed(keys, 9)).toBe(10);
});

test('random repeats for the same seed', () => {
  const a = random(3), b = random(3), first = [a(), a(), a()];
  expect([b(), b(), b()]).toEqual(first);
  for (const v of first) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
});

test('steady goes through its keys and never turns back between them', () => {
  const keys: [number, number][] = [[0, 0], [1, 10], [1.1, 10.1], [3, 11], [4, 40]];
  const at = steady(keys);
  for (const [x, y] of keys) expect(at(x)).toBeCloseTo(y, 9);
  for (let x = 0; x < 4; x += 0.01) expect(at(x + 0.01)).toBeGreaterThanOrEqual(at(x));
  expect(at(-1)).toBe(0);
  expect(at(9)).toBe(40);
});
