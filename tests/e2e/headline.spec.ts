import { expect, type Page, test } from "@playwright/test";
import { openHall, still } from "./building";

test.skip(({ isMobile }) => !!isMobile, "phones don't get the 3D hall");

/** How much of the flat headline is covered by paint, seen from one point of the scroll. */
async function matchAt(page: Page, progress: number) {
  await still(page, progress);
  return page.evaluate(() => window.building!.headlineMatch());
}

test("the headline lines up from the start in every window shape, and breaks apart after", async ({ page }) => {
  await openHall(page);
  for (const [width, height] of [[1440, 900], [1600, 900], [2560, 1080], [1000, 960]] as const) {
    await page.setViewportSize({ width, height });
    expect(await matchAt(page, 0), `${width}x${height}`).toBeGreaterThan(0.9);
    expect(await matchAt(page, 0.3), `${width}x${height}`).toBeLessThan(0.6);
  }
});

test("without its font, the hall still starts and the headline still lines up", async ({ page }) => {
  await page.route(/\.woff2/, (route) => route.abort());
  const started = Date.now();
  await openHall(page);
  expect(Date.now() - started).toBeLessThan(5000);
  expect(await matchAt(page, 0)).toBeGreaterThan(0.9);
});

test("paint never lands on the back of a staircase", async ({ page }) => {
  await openHall(page);
  // From here you look up at the underside of a flight whose steps are painted.
  await still(page, 0.634);
  expect(await page.evaluate(() => window.building!.paintOnBacks())).toBe(0);
});

test("paint is solid on surfaces the headline only skims", async ({ page }) => {
  await openHall(page);
  // The same flight. The headline spot sees its side almost edge-on.
  // Letters leave a few dozen real nicks here. When the paint speckles, there are thousands.
  await still(page, 0.634);
  expect(await page.evaluate(() => window.building!.pinholes())).toBeLessThan(200);
});
