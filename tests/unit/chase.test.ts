import { expect, test } from 'vitest';
import { home, viewAt } from '../../src/world/camera.ts';
import { momentAt, projectStart } from '../../src/world/flight.ts';
import { figureAt, walkedTo } from '../../src/world/figure/chase.ts';
import { FIGURE_HEIGHT, leadScale, spotOf } from '../../src/world/framing.ts';
import { heightAt } from '../../src/world/ground.ts';
import { bentAt, unstretched } from '../../src/world/warp.ts';
import { range, SIZES } from './helpers.ts';

test('you can always find the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.5, 0.05)) {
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
      expect((foot.y - head.y) * screen.height, at).toBeGreaterThan(screen.height < 700 ? 9 : 12);
    }
});

test('no snow ever stands between you and the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.5, 0.1)) {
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
  for (const k of [0, 1, 2, 3, 4]) {
    const near = Math.max(...range(projectStart(k) + 1, projectStart(k) + 1.8, 0.05).map((p) => size(p)));
    const far = Math.min(...range(projectStart(k) + 2, projectStart(k) + 3, 0.05).map((p) => size(p)));
    expect(near / far, `stretch ${k}`).toBeGreaterThan([1.3, 1.6, 2, 2.4, 2.8][k]);
  }
  expect(size(0)).toBeCloseTo(0.02, 2);
  expect(size(17)).toBeCloseTo(0.06, 2);
});

test('it never hurries: only the world changes', () => {
  // How far it really walks for every screen of scrolling. It must be the same during a stretch as before it.
  const pace = range(0, 16.5, 0.1).map((p) => (walkedTo(p, SIZES[0]) - walkedTo(p + 0.1, SIZES[0])) / 0.1);
  expect(Math.max(...pace) / Math.min(...pace)).toBeLessThan(1.25);
});

test('in a stretch you fly at it, and it gets no nearer', () => {
  for (const k of [0, 1, 2, 3, 4]) {
    const from = projectStart(k) + 1.8, to = projectStart(k) + 2.3;
    expect(viewAt(from, SIZES[0]).eye[2] - viewAt(to, SIZES[0]).eye[2]).toBeGreaterThan(12);
    expect(size(to)).toBeLessThan(size(from));
  }
});

test('the world does not move in jerks', () => {
  for (const p of range(0, 18, 0.01)) expect(Math.abs(size(p + 0.01) - size(p)), `at ${p}`).toBeLessThan(0.0025);
});
