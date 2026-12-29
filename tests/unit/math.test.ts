import { expect, test } from 'vitest';
import { keyed, path, random } from '../../src/world/math.ts';

test('keyed eases between its keys and holds at the ends', () => {
  const keys: [number, number][] = [[1, 0], [2, 10]];
  expect(keyed(keys, 0)).toBe(0);
  expect(keyed(keys, 1.5)).toBe(5);
  expect(keyed(keys, 1.1)).toBeLessThan(1);
  expect(keyed(keys, 9)).toBe(10);
});

test('path goes through its keys without kinks', () => {
  const at = path([[0, 0, 0, 0], [1, 4, 1, 0], [3, 2, 5, 9], [4, 0, 0, 0]]);
  expect(at(1)).toEqual([4, 1, 0]);
  expect(at(-5)).toEqual([0, 0, 0]);
  expect(at(9)).toEqual([0, 0, 0]);
  const e = 1e-4, before = (at(1)[0] - at(1 - e)[0]) / e, after = (at(1 + e)[0] - at(1)[0]) / e;
  expect(before).toBeCloseTo(after, 1);
});

test('random repeats for the same seed', () => {
  const a = random(3), b = random(3), first = [a(), a(), a()];
  expect([b(), b(), b()]).toEqual(first);
  for (const v of first) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
});
