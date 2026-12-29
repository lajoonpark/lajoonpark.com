import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { viewAt } from '../../src/world/camera.ts';
import { figureAt, foldAt } from '../../src/world/figure/chase.ts';
import { spotOf } from '../../src/world/framing.ts';
import { fold } from '../../src/world/warp.ts';
import { open, picture, place, scrollTo } from './helpers.ts';

test('the 3D starts and nothing goes wrong', async ({ page }) => {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  page.on('console', (m) => {
    // Firefox mentions how Three.js sets up pictures with smaller copies of themselves. It does no harm.
    if (['error', 'warning'].includes(m.type()) && !m.text().includes('incurring lazy initialization')) wrong.push(m.text());
  });
  await open(page);
  for (const p of [2, 5, 9, 13, 17, 21, 25, 29]) await picture(page, p);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'full');
  await expect(page.locator('#world')).toBeVisible();
  expect((await page.locator('#page').boundingBox())!.height).toBeLessThanOrEqual(1); // its words are there, but not over the picture
  expect(wrong).toEqual([]);
});

test('scrolling flies you there', async ({ page }) => {
  await open(page);
  await scrollTo(page, 2);
  await expect.poll(() => place(page)).toBeCloseTo(2, 1);
});

test('reloading halfway starts halfway', async ({ page }) => {
  await open(page);
  await scrollTo(page, 12);
  await expect.poll(() => place(page)).toBeCloseTo(12, 1);
  await page.waitForTimeout(700); // Safari takes a moment to write down where you are
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.flight?.state().ready && window.flight.state().p)).toBeCloseTo(12, 0);
});

test('the same place gives the same picture, whichever way you got there', async ({ page }) => {
  await open(page);
  const first = await picture(page, 9);
  const other = await picture(page, 20);
  expect(other.equals(first)).toBe(false);
  expect((await picture(page, 9)).equals(first)).toBe(true);
});

test('the land bends up into the sky with the figure on it', async ({ page }) => {
  await open(page);
  // How much colour there is, where a calm world is close to white, and how black it is where the figure's middle should be.
  const look = async (p: number) => {
    const shot = await picture(page, p), screen = await page.evaluate(() => {
      const { clientWidth: width, clientHeight: height } = document.querySelector('#world')!;
      return { width, height };
    });
    const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let colour = 0, count = 0;
    for (let y = 0; y < info.height; y += 3)
      for (let x = 0; x < info.width; x += 3) {
        const i = (y * info.width + x) * 3, dot = [data[i], data[i + 1], data[i + 2]];
        colour += Math.max(...dot) - Math.min(...dot);
        count++;
      }
    const world = foldAt(p, screen), { spot, tall } = figureAt(p, screen, world);
    const { x, y } = spotOf(fold([spot[0], spot[1] + 1.1 * tall, spot[2]], world), viewAt(p, screen), screen);
    const i = (Math.round(y * info.height) * info.width + Math.round(x * info.width)) * 3;
    return { colour: colour / count, middle: Math.max(data[i], data[i + 1], data[i + 2]), y };
  };
  const calm = await look(14.5), first = await look(4.4), last = await look(16.2);
  for (const { colour } of [calm, first]) expect(last.colour).toBeGreaterThan(colour + 1);
  expect(last.y).toBeLessThan(calm.y - 0.1);
  for (const { middle } of [calm, first, last]) expect(middle).toBeLessThan(0x18);
});

test('the hint goes away once you start', async ({ page }) => {
  await open(page);
  await expect(page.locator('#hint')).toBeVisible();
  await scrollTo(page, 1);
  await expect(page.locator('#hint')).toBeHidden();
});

test('people who asked for less motion get the plain page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'plain');
  await expect(page.locator('#page')).toBeVisible();
});

test('the name reads on white and on black', async ({ page }) => {
  await open(page);
  const name = async () => {
    const raw = await sharp(await page.locator('h1').screenshot()).greyscale().raw().toBuffer();
    return { darkest: Math.min(...raw), lightest: Math.max(...raw) };
  };
  const onWhite = await name();
  expect(onWhite.lightest).toBeGreaterThan(0xe0);
  expect(onWhite.darkest).toBeLessThan(0x70);
  await page.locator('#world').evaluate((world) => (world.style.filter = 'brightness(0)'));
  const onBlack = await name();
  expect(onBlack.darkest).toBeLessThan(0x20);
  expect(onBlack.lightest).toBeGreaterThan(0x90);
});
