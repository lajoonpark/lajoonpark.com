import { expect, test } from '@playwright/test';
import sharp from 'sharp';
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
