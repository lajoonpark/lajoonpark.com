import { expect, test } from '@playwright/test';
import { projects } from '../../src/data/projects.ts';
import { site } from '../../src/data/site.ts';

test.use({ javaScriptEnabled: false });

test('everything is readable without 3D', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lajoon Park');
  await expect(page.locator('article[data-project]')).toHaveCount(5);
  for (const { id, line, link, status } of projects) {
    const article = page.locator(`article[data-project=${id}]`);
    await expect(article.getByText(line)).toBeVisible();
    if (link) await expect(article.getByRole('link', { name: link.label })).toHaveAttribute('href', link.href);
    else await expect(article.getByText(status!)).toBeVisible();
  }
  await expect(page.getByRole('link', { name: site.email })).toHaveAttribute('href', `mailto:${site.email}`);
  await expect(page.getByRole('link', { name: 'How it was made' })).toHaveAttribute('href', site.sourceRepo);
  await expect(page.getByText('not affiliated with YouTube or Google')).toBeVisible();
  await expect(page.getByText('Not made by T3.')).toBeVisible();
});

test('the skip link goes to the projects', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Skip to the projects' }).click();
  await expect(page.locator('article[data-project=suitcase]')).toBeInViewport();
});

test('nothing sticks out sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const main = await page.locator('main').boundingBox();
  expect(main!.x).toBeGreaterThanOrEqual(0);
  expect(main!.x + main!.width).toBeLessThanOrEqual(320);
});
