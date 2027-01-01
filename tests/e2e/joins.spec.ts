/* From one scene into the next: it's one building and one long way through it, with nothing black in between. */
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { SCENES } from "../../src/building/scenes";
import { brightness, listenForErrors, openHall, scrollToPlace, still } from "./building";

test.beforeEach(({ isMobile }) => test.skip(isMobile, "phones don't get the 3D building"));

test("you see the next scene before you're in it, and nothing jumps when you get there", async ({ page }) => {
  test.slow();
  const errors = listenForErrors(page);
  await openHall(page);
  const picture = async () => sharp(await page.screenshot()).greyscale().raw().toBuffer();
  for (let join = 1; join < SCENES.length; join++) {
    const name = `${SCENES[join - 1]!.id} to ${SCENES[join]!.id}`, change = [];
    let before: Buffer | undefined;
    // The room you're in stops being drawn between the second and the sixth of these, and the next one takes over at the end.
    for (let step = -9; step <= 1; step++) {
      await still(page, join + step * 0.001, 30);
      const now = await picture();
      if (before) change.push(now.reduce((sum, v, i) => sum + Math.abs(v - before![i]!), 0) / now.length);
      before = now;
    }
    const usual = [...change].sort((a, b) => a - b)[change.length >> 1]!;
    expect(Math.max(...change), `${name}: ${change.map((v) => v.toFixed(2))}`).toBeLessThan(usual * 1.2 + 0.2);
    for (const away of [-0.06, -0.02, 0, 0.03]) {
      await still(page, join + away, 30);
      expect((await brightness(page)).mean, `${name}, ${away} away`).toBeGreaterThan(5);
    }
  }
  expect(errors).toEqual([]);
});

test("the light never goes out while you scroll from the top of the page to the bottom and back, however fast", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = listenForErrors(page);
  await openHall(page);
  await expect.poll(() => page.evaluate(() => window.building!.state().ready[1]), { timeout: 15_000 }).toBe(true);
  await page.evaluate(() => {
    const seen = ((window as unknown as { seen: { place: number; light: number }[] }).seen = []) as { place: number; light: number }[];
    requestAnimationFrame(function look() { const { place, light } = window.building!.state(); seen.push({ place, light }); requestAnimationFrame(look); });
  });
  // Further each time than anyone would, and before the camera has caught up. Only at the very end does it get there.
  for (const place of [1, 2.4, 3.9, 4.9, 5, 4.5, 3, 1.5, 0.5, 0]) {
    await scrollToPlace(page, place);
    await expect.poll(() => page.evaluate((p) => Math.abs(window.building!.state().place - p), place), { timeout: 30_000 }).toBeLessThan(place === 5 ? 0.01 : 0.8);
  }
  const seen = await page.evaluate(() => (window as unknown as { seen: { place: number; light: number }[] }).seen);
  expect(Math.min(...seen.map((s) => s.light))).toBe(1);
  expect(Math.max(...seen.map((s) => s.place))).toBeGreaterThan(4.98);
  expect(Math.max(...seen.slice(1).map((s, i) => Math.abs(s.place - seen[i]!.place)))).toBeLessThan(0.06);
  expect(errors).toEqual([]);
});
