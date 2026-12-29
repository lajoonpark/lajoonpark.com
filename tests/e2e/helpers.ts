import { expect, type Page } from '@playwright/test';

/** Open the site with its tools on, and wait until there's a picture. */
export async function open(page: Page) {
  await page.goto('/?inspect');
  await expect.poll(() => page.evaluate(() => window.flight?.state().ready ?? false), { timeout: 20_000 }).toBe(true);
}

/** Freeze the flight at this place, and give back what's on the screen. */
export async function picture(page: Page, p: number, time = 0) {
  await page.evaluate(([p, time]) => window.flight!.show(p, time), [p, time]);
  return page.locator('#world').screenshot();
}

/** Scroll there the way a person would end up there. */
export async function scrollTo(page: Page, p: number) {
  await page.evaluate((p) => window.scrollTo(0, p * document.querySelector('#world')!.clientHeight), p);
}

export const place = (page: Page) => page.evaluate(() => window.flight!.state().p);
