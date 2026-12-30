import { expect, test } from 'vitest';
import { fovFor, leadScale, spotOf, type View } from '../../src/world/framing.ts';
import { LAPTOP } from './helpers.ts';

test('the view widens on tall screens', () => {
  expect(fovFor(LAPTOP)).toBe(36);
  expect(fovFor({ width: 390, height: 844 })).toBeCloseTo(59.2, 0);
});

test('the figure walks closer on small windows', () => {
  expect(leadScale(LAPTOP)).toBe(1);
  expect(leadScale({ width: 390, height: 844 })).toBeCloseTo(0.57, 1);
  expect(leadScale({ width: 1280, height: 600 })).toBeCloseTo(0.67, 1);
});

const ahead: View = { eye: [0, 2, 10], aim: [0, 2, 0], bank: 0, fov: 36 };

test('a point straight ahead lands in the middle', () => {
  const spot = spotOf([0, 2, -30], ahead, LAPTOP);
  expect(spot.x).toBeCloseTo(0.5);
  expect(spot.y).toBeCloseTo(0.5);
  expect(spot.ahead).toBeCloseTo(40);
});

test('right is right, and up is up', () => {
  const edge = 10 * Math.tan((18 * Math.PI) / 180);
  expect(spotOf([0, 2 + edge, 0], ahead, LAPTOP).y).toBeCloseTo(0);
  expect(spotOf([edge * 1.6, 2, 0], ahead, LAPTOP).x).toBeCloseTo(1);
  expect(spotOf([0, 2, 20], ahead, LAPTOP).ahead).toBeLessThan(0);
});

test('leaning right tips the world the other way', () => {
  const spot = spotOf([3, 2, 0], { ...ahead, bank: 0.2 }, LAPTOP);
  expect(spot.x).toBeGreaterThan(0.5);
  expect(spot.y).toBeLessThan(0.5); // what's on the right comes up
});
