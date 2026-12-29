import { expect, test } from 'vitest';
import { home, viewAt } from '../../src/world/camera.ts';
import { figureAt, walkedTo } from '../../src/world/figure/chase.ts';
import { FIGURE_HEIGHT, spotOf } from '../../src/world/framing.ts';
import { heightAt } from '../../src/world/ground.ts';
import { range, SIZES } from './helpers.ts';

test('you can always find the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 21, 0.05)) {
      const at = `${screen.width}×${screen.height} at ${p}`;
      const view = viewAt(p, screen), { spot } = figureAt(p, screen);
      const foot = spotOf(spot, view, screen);
      const head = spotOf([spot[0], spot[1] + FIGURE_HEIGHT, spot[2]], view, screen);
      expect(foot.ahead, at).toBeGreaterThan(0);
      for (const s of [foot, head]) {
        expect(s.x, at).toBeGreaterThan(0.03);
        expect(s.x, at).toBeLessThan(0.97);
        expect(s.y, at).toBeGreaterThan(0.03);
        expect(s.y, at).toBeLessThan(0.97);
      }
      expect((foot.y - head.y) * screen.height, at).toBeGreaterThan(13);
    }
});

test('no snow ever stands between you and the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 21, 0.1)) {
      const { eye } = viewAt(p, screen), { spot } = figureAt(p, screen), knee = spot[1] + 0.45;
      for (const t of range(0.05, 0.95, 0.05)) {
        const x = eye[0] + (spot[0] - eye[0]) * t, z = eye[2] + (spot[2] - eye[2]) * t;
        expect(eye[1] + (knee - eye[1]) * t, `${screen.width}×${screen.height} at ${p}`).toBeGreaterThan(heightAt(x, z));
      }
    }
});

test('it only ever walks forwards', () => {
  for (const screen of SIZES)
    for (const p of range(0, 16.98, 0.02))
      expect(walkedTo(p + 0.02, screen)).toBeLessThanOrEqual(walkedTo(p, screen) + 1e-6);
});

test('from the stop on, it stands at home', () => {
  for (const screen of SIZES)
    for (const p of [17, 18, 21, 25, 29]) {
      const { spot } = figureAt(p, screen), at = home(screen);
      expect(spot[0]).toBeCloseTo(0, 6);
      expect(spot[2]).toBeCloseTo(at[2], 6);
    }
});

test('it turns from facing away to facing you, through its side', () => {
  expect(figureAt(17.3, SIZES[0]).facing).toBe(0);
  expect(figureAt(17.65, SIZES[0]).facing).toBeCloseTo(Math.PI / 2, 1);
  expect(figureAt(18, SIZES[0]).facing).toBeCloseTo(Math.PI, 6);
});
