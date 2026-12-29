import { expect, test } from 'vitest';
import { home, siteAt, viewAt, SPACING } from '../../src/world/camera.ts';
import { momentAt, projectStart, READ } from '../../src/world/flight.ts';
import { spotOf } from '../../src/world/framing.ts';
import { heightAt } from '../../src/world/ground.ts';
import { LAPTOP, range, SIZES } from './helpers.ts';

const FIVE = [0, 1, 2, 3, 4];

test('sites are evenly spaced and swap sides', () => {
  expect(FIVE.map((k) => siteAt(k).z)).toEqual([0, -120, -240, -360, -480]);
  expect(FIVE.map((k) => siteAt(k).side)).toEqual([1, -1, 1, -1, 1]);
});

test('it opens at eye level with a low horizon', () => {
  for (const screen of SIZES) {
    const { eye } = viewAt(0, screen);
    expect(eye).toEqual([0, 2.4, 154]);
    const { y } = spotOf([0, 0, eye[2] - 5000], viewAt(0, screen), screen);
    expect(y).toBeGreaterThan(0.62);
    expect(y).toBeLessThan(0.7);
  }
});

test('level wherever words are read', () => {
  for (const k of FIVE) expect(Math.abs(viewAt(projectStart(k) + READ, LAPTOP).bank)).toBeLessThan(0.002);
  for (const p of range(17.9, 21, 0.1)) expect(Math.abs(viewAt(p, LAPTOP).bank)).toBeLessThan(0.002);
});

test('it leans into its turns, never past 18°', () => {
  const most = Math.max(...range(0, 21, 0.02).map((p) => Math.abs(viewAt(p, LAPTOP).bank)));
  expect(most).toBeGreaterThan(0.1);
  expect(most).toBeLessThan(0.32);
});

test('never under the snow', () => {
  for (const screen of SIZES)
    for (const p of range(0, 21, 0.02)) {
      const [x, y, z] = viewAt(p, screen).eye;
      expect(y, `at ${p}`).toBeGreaterThan(heightAt(x, z) + 1);
    }
});

test('it only ever flies forwards', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.98, 0.02))
      expect(viewAt(p + 0.02, screen).eye[2]).toBeLessThanOrEqual(viewAt(p, screen).eye[2] + 1e-6);
});

test('nothing in the view jumps', () => {
  for (const p of range(0, 20.99, 0.01)) {
    const a = viewAt(p, LAPTOP), b = viewAt(p + 0.01, LAPTOP);
    const moved = Math.hypot(...a.eye.map((v, i) => v - b.eye[i]));
    expect(moved, `at ${p}`).toBeLessThan(1.6);
    expect(Math.abs(a.bank - b.bank), `at ${p}`).toBeLessThan(0.03);
  }
});

test('the ground repeats, and lies flat where the flight opens and ends', () => {
  expect(heightAt(9, -130)).toBeCloseTo(heightAt(9, -130 - SPACING), 6);
  for (const x of range(-60, 60, 7)) for (const z of range(62, 200, 9)) expect(Math.abs(heightAt(x, z))).toBeLessThan(0.15);
  for (const screen of SIZES) {
    const [hx, , hz] = home(screen);
    for (const x of range(-12, 12, 3)) for (const z of range(-6, 12, 3)) expect(Math.abs(heightAt(hx + x, hz + z))).toBeLessThan(0.15);
  }
});

const tilt = (p: number, screen = LAPTOP) => {
  const { eye, aim } = viewAt(p, screen);
  return Math.atan2(aim[1] - eye[1], Math.hypot(aim[0] - eye[0], aim[2] - eye[2]));
};

test('it lands and holds', () => {
  for (const screen of SIZES) {
    const { eye } = viewAt(22.3, screen);
    for (const p of range(22.3, 24.5, 0.05))
      expect(Math.hypot(...viewAt(p, screen).eye.map((v, i) => v - eye[i])), `at ${p}`).toBeLessThan(0.01);
  }
});

test('it looks down, then up', () => {
  expect(tilt(22.6)).toBeLessThan(-0.6);
  expect(tilt(24.5)).toBeGreaterThan(-0.02);
  for (const p of range(23, 24.4, 0.05)) expect(tilt(p + 0.05)).toBeGreaterThan(tilt(p));
});

test('its feet are in the picture when it lands, and its face when you look up', () => {
  for (const screen of SIZES) {
    const at = home(screen);
    const feet = spotOf(at, viewAt(22.6, screen), screen), face = spotOf([at[0], 1.72, at[2]], viewAt(24.5, screen), screen);
    for (const { x, y } of [feet, face]) {
      expect(x).toBeGreaterThan(0.1);
      expect(x).toBeLessThan(0.9);
      expect(y).toBeGreaterThan(0.1);
      expect(y).toBeLessThan(0.9);
    }
  }
});

test('it turns to space while you are looking down', () => {
  for (const screen of SIZES)
    for (const p of range(22.2, 22.8, 0.02)) {
      const { body } = momentAt(p), [x, , z] = home(screen);
      if (body > 0 && body < 1) expect(spotOf([x, 1.35, z], viewAt(p, screen), screen).y, `at ${p}`).toBeLessThan(0);
    }
});

test('the landing is one smooth glide', () => {
  for (const screen of SIZES)
    for (const p of range(20.8, 28.99, 0.01)) {
      const a = viewAt(p, screen), b = viewAt(p + 0.01, screen);
      expect(Math.hypot(...a.eye.map((v, i) => v - b.eye[i])), `at ${p}`).toBeLessThan(1);
      expect(Math.abs(tilt(p + 0.01, screen) - tilt(p, screen)), `at ${p}`).toBeLessThan(0.035);
      expect(a.eye[1]).toBeGreaterThan(1);
    }
});

test('it never loses sight of the figure on the way in', () => {
  for (const screen of SIZES)
    for (const p of range(18, 25.5, 0.05)) {
      const at = home(screen), view = viewAt(p, screen);
      const seen = [0, 0.4, 1, 1.6].some((up) => {
        const { x, y } = spotOf([at[0], up, at[2]], view, screen);
        return x > 0.05 && x < 0.95 && y > 0 && y < 1;
      });
      expect(seen, `at ${p}`).toBe(true);
    }
});
