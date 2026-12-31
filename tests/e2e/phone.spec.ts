import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => !isMobile, "for phones");

test("a touch screen never asks for the 3D code", async ({ page }) => {
  const asked: { url: string; size: number }[] = [];
  page.on("response", async (r) => asked.push({ url: r.url(), size: (await r.body().catch(() => Buffer.of())).length }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(asked.filter(({ url }) => /(hall|sienna|collateral|solan|door)-(light|dir|air)/.test(url))).toEqual([]);
  expect(asked.filter(({ url }) => /\.js/.test(url)).reduce((sum, { size }) => sum + size, 0)).toBeLessThan(4000);
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  for (const control of ["[data-pause]", "[data-sound]"]) await expect(page.locator(control).filter({ visible: true })).toHaveCount(0);
});

test("every scene is there as a tall picture, one right under another, and they load as you reach them", async ({ page }) => {
  const asked = new Set<string>();
  page.on("request", (r) => { if (/-portrait/.test(r.url())) asked.add(r.url()); });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(asked.size).toBeLessThan(5);
  const pictures = page.locator("[data-scene] img");
  await expect(pictures).toHaveCount(5);
  let bottom = 0;
  for (const [i, picture] of (await pictures.all()).entries()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBeGreaterThan(600);
    const box = await picture.evaluate((e) => { const { left, top, width, height } = e.getBoundingClientRect(); return { left, top: top + scrollY, width, height, whole: innerWidth }; });
    expect(box.left).toBe(0);
    expect(box.width).toBe(box.whole);
    if (i) expect(Math.abs(box.top - bottom)).toBeLessThan(1);
    bottom = box.top + box.height;
  }
  expect(asked.size).toBe(5);
});

test("the last page follows the pictures, with the figure on the name and everything under it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Skip to the projects" }).click();
  const walker = page.locator(".word img");
  await expect(walker).toBeInViewport({ ratio: 0.9 });
  await expect.poll(() => walker.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBeGreaterThan(600);
  for (const name of ["Sienna", "Collateral", "Solan"]) await expect(page.locator(".last").getByRole("heading", { name, exact: true })).toBeVisible();
  for (const link of await page.locator(".last a").all()) {
    await link.scrollIntoViewIfNeeded();
    await link.click({ trial: true });
  }
});
