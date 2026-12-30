import { expect, test } from 'vitest';
import { BONES, poseAt } from '../../src/world/figure/pose.ts';
import { range } from './helpers.ts';

test('seventeen bones, each with somewhere to be', () => {
  expect(BONES).toHaveLength(17);
  expect(Object.keys(poseAt(0, 1, 0)).sort()).toEqual([...BONES].sort());
});

test('standing still is standing still', () => {
  expect(poseAt(0.3, 0, 1)).toEqual(poseAt(0.8, 0, 1));
  expect(poseAt(0.3, 0, 0)).toEqual(poseAt(0.8, 0, 0));
});

test('arms swing against the legs', () => {
  for (const phase of [0.25, 0.75]) {
    const pose = poseAt(phase, 1, 0);
    expect(Math.sign(pose.leftThigh[0])).toBe(-Math.sign(pose.leftUpperArm[0]));
    expect(Math.sign(pose.leftThigh[0])).toBe(-Math.sign(pose.rightThigh[0]));
  }
});

test('one step is the other, half a round later', () => {
  const a = poseAt(0.1, 1, 0), b = poseAt(0.6, 1, 0);
  expect(a.leftThigh[0]).toBeCloseTo(b.rightThigh[0], 6);
  expect(a.leftShin[0]).toBeCloseTo(b.rightShin[0], 6);
});

test('knees and elbows only bend the way they can', () => {
  for (const phase of range(0, 1, 0.02)) {
    const pose = poseAt(phase, 1, 0);
    for (const side of ['left', 'right'] as const) {
      expect(pose[`${side}Shin`][0]).toBeGreaterThanOrEqual(0);
      expect(pose[`${side}ForeArm`][0]).toBeLessThanOrEqual(0);
    }
  }
});
