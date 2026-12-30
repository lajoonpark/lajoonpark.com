import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readBody } from '../../src/world/figure/body.ts';
import { BONES } from '../../src/world/figure/pose.ts';

const file = readFileSync('src/world/figure/body.bin');
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);

test('the body is small enough to send', () => expect(file.byteLength).toBeLessThan(300_000));

test('it stands on the ground, as tall as everything else thinks it is', () => {
  let low = Infinity, high = -Infinity;
  for (let i = 1; i < body.position.length; i += 3) {
    low = Math.min(low, body.position[i]);
    high = Math.max(high, body.position[i]);
  }
  expect(low).toBeCloseTo(0, 2);
  expect(high).toBeCloseTo(1.9, 2);
});

test('every point hangs on real bones, and its weights add up', () => {
  for (let i = 0; i < body.bones.length; i += 4) {
    expect(Math.max(...body.bones.subarray(i, i + 4))).toBeLessThan(BONES.length);
    expect(body.weights.subarray(i, i + 4).reduce((n, w) => n + w, 0)).toBe(255);
  }
});

test('it has no holes', () => {
  const edges = new Map<string, number>();
  for (let i = 0; i < body.index.length; i += 3)
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const from = body.index[i + a], to = body.index[i + b];
      edges.set(`${from}-${to}`, (edges.get(`${from}-${to}`) ?? 0) + 1);
    }
  for (const edge of edges.keys()) {
    const [from, to] = edge.split('-');
    expect(edges.has(`${to}-${from}`)).toBe(true);
  }
});
