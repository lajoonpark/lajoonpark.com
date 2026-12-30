import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readBody } from '../../src/world/figure/body.ts';
import { ACROSS, DOWN, drape, facings, HELD, roomAt, weave } from '../../src/world/figure/cloak.ts';
import type { Vec3 } from '../../src/world/math.ts';
import { range } from './helpers.ts';

const cloth = (blow: [number, number], time: number, lift = 0, walk = 0) => {
  const at = drape(new Float32Array(ACROSS * DOWN * 3), { blow, lift, walk }, time);
  return (across: number, down: number) => [...at.subarray((across * DOWN + down) * 3, (across * DOWN + down) * 3 + 3)] as Vec3;
};
const apart = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]));
const strands = range(0, ACROSS - 1, 1), hem = (at: ReturnType<typeof cloth>) => strands.map((j) => at(j, DOWN - 1));

test('its outside is lit as its outside', () => {
  const at = drape(new Float32Array(ACROSS * DOWN * 3), { blow: [0, 0], lift: 0, walk: 0 }, 0), ways = facings(at, new Float32Array(at.length)), faces = weave();
  const get = (from: Float32Array, n: number) => [...from.subarray(n * 3, n * 3 + 3)] as Vec3;
  for (const j of strands) {
    const n = j * DOWN + HELD + 5, [x, , z] = get(at, n), [wx, , wz] = get(ways, n);
    expect((x * wx + z * wz) / Math.hypot(x, z), `strand ${j}`).toBeGreaterThan(0.3); // away from its body
  }
  let tucked = 0; // a deep fold can hang over a little
  for (let i = 0; i < faces.length; i += 3) { // and the triangles agree about which side that is
    const [a, b, c] = [0, 1, 2].map((k) => get(at, faces[i + k])), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const way = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], n = get(ways, faces[i]);
    if (way[0] * n[0] + way[1] * n[1] + way[2] * n[2] < 0) tucked += 3;
  }
  expect(tucked / faces.length).toBeLessThan(0.02);
});

test('it streams out in the wind, and hangs when there is none', () => {
  for (const time of range(0, 12, 0.7)) {
    expect(Math.max(...hem(cloth([1, 0.3], time)).map(([x]) => x)), `at ${time} s`).toBeGreaterThan(0.6);
    expect(Math.max(...hem(cloth([0, 0], time)).map(([x, , z]) => Math.hypot(x, z)))).toBeLessThan(0.5);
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

// 1 on the skin of the room its body needs, less inside it.
const outside = ([x, y, z]: Vec3, blow: [number, number], walk: number) => {
  const [wide, deep, cx, cz] = roomAt(y, { blow, lift: 0, walk });
  return Math.hypot((x - cx) / wide, (z - cz) / deep);
};

test('there is room for its whole body under the cloak', () => {
  const file = readFileSync('src/world/figure/body.bin'), { position } = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  for (let i = 0; i < position.length; i += 3) {
    const at = [...position.subarray(i, i + 3)] as Vec3;
    if (at[1] > 0.06 && at[1] < 1.36) expect(outside(at, [0, 0], 0), `at ${at.map((v) => v.toFixed(2))}`).toBeLessThan(0.97);
  }
});

test('it lies over its body, never through it, whichever way the wind blows', () => {
  for (const hard of [0, 0.4, 1, 1.5]) for (const way of range(0, 6, 0.75)) for (const walk of [0, 1]) for (const time of [0, 1.7, 4]) {
    const blow: [number, number] = [hard * Math.cos(way), hard * Math.sin(way)], at = cloth(blow, time, 0, walk);
    for (const j of strands) for (const i of range(HELD, DOWN - 1, 1)) if (at(j, i)[1] > 0.06) expect(outside(at(j, i), blow, walk), `strand ${j}, ${i} down, wind ${blow}`).toBeGreaterThan(0.98);
  }
});

test('it closes at the throat and opens on the way down', () => {
  const at = cloth([0, 0], 0), gap = (i: number) => apart(at(0, i), at(ACROSS - 1, i));
  expect(gap(0)).toBeLessThan(0.05);
  expect(gap(DOWN - 1)).toBeGreaterThan(0.25);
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
