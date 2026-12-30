import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { viewAt } from '../../src/world/camera.ts';
import { home } from '../../src/world/figure/stroll.ts';
import { spotOf } from '../../src/world/framing.ts';
import type { Vec3 } from '../../src/world/math.ts';
import { open, picture } from './helpers.ts';

/** The dots in a square around where a point (from the figure's feet) lands on the screen. */
async function dotsAround(page: Page, shot: Buffer, p: number, from: Vec3, size: number) {
  const screen = await page.evaluate(() => {
    const { clientWidth: width, clientHeight: height } = document.querySelector('#world')!;
    return { width, height };
  });
  const at = home(screen), { x, y } = spotOf([at[0] + from[0], from[1], at[2] + from[2]], viewAt(p, screen), screen);
  const image = sharp(shot), { width, height } = await image.metadata();
  const side = Math.round(size * height), left = Math.round(x * width - side / 2), top = Math.round(y * height - side / 2);
  const raw = await image.extract({ left, top, width: side, height: side }).removeAlpha().raw().toBuffer();
  return Array.from({ length: raw.length / 3 }, (_, i) => Math.max(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]));
}

test('there are stars in its shadow', async ({ page }) => {
  await open(page);
  // Right in the middle of its shadow, clear of the snow either side of it.
  const dots = (await dotsAround(page, await picture(page, 22.6), 22.6, [0.32, 0, 0.9], 0.08)).sort((a, b) => a - b);
  expect(dots[Math.floor(dots.length * 0.95)]).toBeLessThan(0x60); // deep space, nearly all of it
  expect(dots[dots.length - 1]).toBeGreaterThan(0x90); // and stars
});

test('its body is a window: the stars stay put when it moves', async ({ page }) => {
  await open(page);
  const chest = (shot: Buffer, across = 0) => dotsAround(page, shot, 24.4, [across, 1.2, 0.1], 0.12), step = 0.05;
  const still = await chest(await picture(page, 24.4));
  await page.evaluate((step) => window.flight!.nudge(step), step);
  const shot = await picture(page, 24.4), moved = await chest(shot), along = await chest(shot, step);
  // Its folds move with it, and they catch the light, so nothing is quite the same. But it's a lot closer to what was there than to what the stars would show if they'd come along.
  const off = (other: number[]) => other.map((v, i) => Math.abs(v - moved[i])).sort((a, b) => a - b)[Math.floor(other.length * 0.9)];
  expect(Math.max(...still) - Math.min(...still)).toBeGreaterThan(60); // there's something in there to compare
  expect(off(still)).toBeLessThan(off(along) * 0.6);
});
