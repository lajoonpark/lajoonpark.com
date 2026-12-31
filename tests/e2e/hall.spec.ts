import { expect, test } from "@playwright/test";
import { brightness, listenForErrors, openHall, still, tint } from "./building";

test("the hall is drawn all the way through, and out into the next room", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones don't get the 3D hall");
  const errors = listenForErrors(page);
  await openHall(page);
  for (const at of [0, 0.21, 0.43, 0.64]) {
    await still(page, at);
    const { mean, white } = await brightness(page);
    expect(mean, `at ${at}`).toBeGreaterThan(12);
    expect(mean, `at ${at}`).toBeLessThan(120);
    expect(white, `at ${at}`).toBeLessThan(0.04);
  }
  // Through the opening, you see the warm light of the next room, and then you're there.
  const grey = await still(page, 0.3).then(() => tint(page));
  for (const at of [0.97, 1]) {
    await still(page, at, 30);
    expect((await tint(page, 0.3)).warm, `at ${at}`).toBeGreaterThan(grey.warm + 8);
  }
  expect(errors).toEqual([]);
});
