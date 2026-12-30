import { expect, test } from 'vitest';
import { ACROSS, DOWN, drape, HELD } from '../../src/world/figure/cloak.ts';
import type { Vec3 } from '../../src/world/math.ts';
import { range } from './helpers.ts';

const cloth = (blow: [number, number], time: number, lift = 0) => {
  const at = drape(new Float32Array(ACROSS * DOWN * 3), { blow, lift }, time);
  return (across: number, down: number) => [...at.subarray((across * DOWN + down) * 3, (across * DOWN + down) * 3 + 3)] as Vec3;
};
const apart = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]));
const strands = range(0, ACROSS - 1, 1), hem = (at: ReturnType<typeof cloth>) => strands.map((j) => at(j, DOWN - 1));

test('it streams out in the wind, and hangs when there is none', () => {
  for (const time of range(0, 12, 0.7)) {
    expect(Math.max(...hem(cloth([1, 0.3], time)).map(([x]) => x)), `at ${time} s`).toBeGreaterThan(0.6);
    expect(Math.max(...hem(cloth([0, 0], time)).map(([x, , z]) => Math.hypot(x, z)))).toBeLessThan(0.45);
  }
});

test('it blows whichever way the wind does', () => {
  const middle = (at: ReturnType<typeof cloth>, c: 0 | 2) => hem(at).reduce((sum, p) => sum + p[c], 0) / ACROSS;
  expect(middle(cloth([1, 0], 2), 0)).toBeGreaterThan(0.2);
  expect(middle(cloth([-1, 0], 2), 0)).toBeLessThan(-0.2);
  expect(middle(cloth([0, -1], 2), 2)).toBeLessThan(middle(cloth([0, 0], 2), 2) - 0.2);
});

test('it stays on its shoulders, whatever the wind does', () => {
  const calm = cloth([0, 0], 0), storm = cloth([1.8, 0.6], 5, 1);
  for (const j of strands) for (const i of range(0, HELD, 1)) expect(apart(calm(j, i), storm(j, i))).toBeLessThan(1e-6);
});

test("it's cloth, not rubber", () => {
  const calm = cloth([0, 0], 0);
  for (const time of range(0, 9, 1.3)) {
    const at = cloth([1.2, 0.4], time);
    for (const j of strands) for (const i of range(HELD, DOWN - 2, 1)) {
      const long = apart(at(j, i), at(j, i + 1));
      expect(long).toBeLessThan(0.09);
      expect(long).toBeLessThan(apart(calm(j, i), calm(j, i + 1)) * 1.6 + 0.01);
    }
    // and strands side by side stay side by side
    for (const j of strands.slice(1)) for (const i of range(0, DOWN - 1, 1)) expect(apart(at(j, i), at(j - 1, i)), `strand ${j}, ${i} down`).toBeLessThan(0.17);
  }
});

test('it never goes under the snow', () => {
  for (const [blow, lift] of [[[0, 0], 0], [[1, 0.3], 0], [[1.8, 0], 1]] as [[number, number], number][])
    for (const time of range(0, 9, 0.9)) for (const [, y] of hem(cloth(blow, time, lift))) expect(y).toBeGreaterThan(0.01);
});

test('it moves without jerks, as it turns and as the wind comes and goes', () => {
  const step = 1 / 60;
  for (const t of range(0, 6, step)) {
    const wind = (s: number): [number, number] => [Math.cos(s * 0.8) * (0.6 + 0.6 * Math.sin(s)), Math.sin(s * 0.8)];
    const a = cloth(wind(t), t), b = cloth(wind(t + step), t + step);
    for (const j of strands) expect(apart(a(j, DOWN - 1), b(j, DOWN - 1)), `strand ${j} at ${t.toFixed(2)}`).toBeLessThan(0.08); // 5 m a second
  }
});
