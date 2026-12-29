import { expect, test } from 'vitest';
import { home, viewAt } from '../../src/world/camera.ts';
import { momentAt, projectStart } from '../../src/world/flight.ts';
import { figureAt, walkedTo } from '../../src/world/figure/chase.ts';
import { FIGURE_HEIGHT, leadScale, spotOf } from '../../src/world/framing.ts';
import { heightAt } from '../../src/world/ground.ts';
import { lerp } from '../../src/world/math.ts';
import { bentAt, stretched, unstretched } from '../../src/world/warp.ts';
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
      const reach = leadScale(screen);
      const { eye } = viewAt(p, screen), { spot } = figureAt(p, screen), knee = spot[1] + 0.45, { pull, bend } = momentAt(p);
      for (const t of range(0.05, 0.95, 0.05)) {
        const x = eye[0] + (spot[0] - eye[0]) * t, shown = (eye[2] - spot[2]) * t;
        const snow = heightAt(x, eye[2] - unstretched(shown, pull, reach)) + bentAt(x, shown, bend, reach);
        expect(eye[1] + (knee - eye[1]) * t, `${screen.width}×${screen.height} at ${p}`).toBeGreaterThan(snow);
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

const size = (p: number, screen = SIZES[0]) => {
  const view = viewAt(p, screen), { spot } = figureAt(p, screen);
  return spotOf(spot, view, screen).y - spotOf([spot[0], spot[1] + FIGURE_HEIGHT, spot[2]], view, screen).y;
};

test('you gain on it, then lose it', () => {
  for (const k of [0, 1, 2, 3]) {
    expect(size(projectStart(k) + 2.1)).toBeGreaterThan(0.03);
    expect(size(projectStart(k) + 3)).toBeLessThan(0.024);
  }
  expect(size(0)).toBeCloseTo(0.02, 3);
  expect(size(16.4)).toBeLessThan(0.024);
  expect(size(17)).toBeCloseTo(0.06, 2);
});

test('the world does not move in jerks', () => {
  for (const p of range(0, 21, 0.01)) expect(Math.abs(size(p + 0.01) - size(p)), `at ${p}`).toBeLessThan(0.0025);
});

test('from the third stretch on, the snow ahead pulls away from you even as you fly at it', () => {
  // The furthest a footprint most of the way to the figure slips back, in metres, at any point in each stretch.
  const slip = [0, 1, 2, 3, 4].map((k) => {
    const [from, to] = k < 4 ? [2.05, 2.85] : [1.6, 2.35];
    return Math.max(
      ...range(projectStart(k) + from, projectStart(k) + to, 0.05).map((p) => {
        const away = (at: number, z: number) => stretched(viewAt(at, SIZES[0]).eye[2] - z, momentAt(at).pull);
        const print = lerp(viewAt(p, SIZES[0]).eye[2], walkedTo(p, SIZES[0]), 0.7);
        return away(p + 0.05, print) - away(p, print);
      }),
    );
  });
  expect(slip[2]).toBeGreaterThan(0);
  expect(slip[3]).toBeGreaterThan(slip[2]);
  expect(slip[4]).toBeGreaterThan(slip[3]);
});
