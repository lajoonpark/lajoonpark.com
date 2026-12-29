import { expect, test } from 'vitest';
import { Glide } from '../../src/world/glide.ts';

const run = (glide: Glide, want: number, seconds: number, fps: number) => {
  let most = -Infinity;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    glide.step(want, 1 / fps);
    most = Math.max(most, glide.p);
  }
  return most;
};

test('settles where you scrolled to, without overshooting', () => {
  const glide = new Glide(0);
  expect(run(glide, 1, 4, 60)).toBeLessThanOrEqual(1.001);
  expect(glide.p).toBeCloseTo(1, 3);
});

test('gives the same path at 60 and 120 frames a second', () => {
  const a = new Glide(0), b = new Glide(0);
  run(a, 1, 1, 60);
  run(b, 1, 1, 120);
  expect(Math.abs(a.p - b.p)).toBeLessThan(0.01);
});

test('a frame that took far too long does no harm', () => {
  const glide = new Glide(0);
  glide.step(2, 5);
  expect(glide.p).toBeGreaterThan(0);
  expect(glide.p).toBeLessThanOrEqual(2.001);
});

test('a big jump cuts instead of racing', () => {
  const glide = new Glide(0);
  expect(glide.step(29, 1 / 60)).toEqual({ cut: true });
  expect(glide.p).toBe(29);
  expect(glide.speed).toBe(0);
});

test('an ordinary flick does not cut', () => {
  expect(new Glide(5).step(7.5, 1 / 60).cut).toBe(false);
});
