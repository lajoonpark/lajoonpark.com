/* Where the building ends: an ordinary page, which you first see far away in the last opening, upside down. */
import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { brightness, contrast, goTo, listenForErrors, openHall, scrollToPlace, still, waitForHall } from "./building";

test.skip(({ isMobile }) => !!isMobile, "phones have it as an ordinary page after the last picture");

const END = 5;
const word = (page: Page) => page.locator(".word");
/** Goes to the end, and waits until the page there is exactly the window. */
async function toEnd(page: Page) {
  await scrollToPlace(page, END);
  await expect(page.locator(".last")).toHaveCSS("transform", "none", { timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("data-there", "");
}
/** Where the word starts and ends in the window. */
const lying = (page: Page) => page.evaluate(() => {
  const mark = (at: "start" | "end") => { const e = document.createElement("i"); e.style.cssText = `position:absolute;${at === "start" ? "left:0" : "right:0"};bottom:0;width:0;height:0`; document.querySelector(".word")!.append(e); const { x, y } = e.getBoundingClientRect(); e.remove(); return { x, y }; };
  const a = mark("start"), b = mark("end");
  return { width: Math.hypot(b.x - a.x, b.y - a.y), turned: Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) };
});
/** The part of the window above the word, where the figure is. */
const above = async (page: Page) => {
  const { x, y, width } = (await word(page).boundingBox())!;
  return page.screenshot({ clip: { x, y: y - 70, width, height: 60 } });
};

test("you see the page far away through the last opening, and it turns upright and fills the window as you come closer", async ({ page }) => {
  test.slow();
  const errors = listenForErrors(page);
  await openHall(page);
  const seen: { width: number; turned: number }[] = [];
  for (const place of [4.75, 4.85, 4.93, 4.98, END]) {
    await still(page, place, 30);
    await expect(page.locator("html")).toHaveAttribute("data-page", "");
    seen.push(await lying(page));
    expect((await brightness(page)).mean, `${place}`).toBeGreaterThan(20);
    // It's the page itself that you see, through a hole in the canvas.
    const box = (await word(page).boundingBox())!, left = Math.ceil(Math.max(0, box.x)), top = Math.ceil(Math.max(0, box.y));
    const area = { left, top, width: Math.floor(Math.min(1280, box.x + box.width)) - left, height: Math.floor(Math.min(720, box.y + box.height)) - top };
    const light = async () => { const part = await sharp(await page.screenshot({ scale: "css" })).extract(area).greyscale().raw().toBuffer(); return part.reduce((sum, v) => sum + v, 0) / part.length; };
    const blank = () => page.locator(".word").evaluate((e) => { e.style.visibility = "hidden"; });
    // Safari shows what's under the canvas a moment later than what's on it.
    await page.waitForTimeout(300);
    const before = await light();
    await blank();
    await expect.poll(light, { message: `${place}` }).toBeGreaterThan(before + 10);
    await page.locator(".word").evaluate((e) => { e.style.visibility = ""; });
  }
  expect(Math.abs(seen[0]!.turned)).toBeGreaterThan(90);
  expect(seen.at(-1)!.turned).toBe(0);
  for (const [i, { width }] of seen.slice(1).entries()) expect(width).toBeGreaterThan(seen[i]!.width);
  expect(errors).toEqual([]);
});

test("nothing jumps when the building hands over to the page", async ({ page }) => {
  await openHall(page);
  let before: Buffer | undefined;
  const change: number[] = [];
  for (let step = -8; step <= 0; step++) {
    await still(page, END + step * 0.001, 30);
    const now = await sharp(await page.screenshot()).greyscale().raw().toBuffer();
    if (before) change.push(now.reduce((sum, v, i) => sum + Math.abs(v - before![i]!), 0) / now.length);
    before = now;
  }
  const usual = [...change].sort((a, b) => a - b)[change.length >> 1]!;
  expect(Math.max(...change), `${change.map((v) => v.toFixed(2))}`).toBeLessThan(usual * 1.5 + 0.5);
});

test("at the end it's an ordinary page: every link is under the pointer, the words can be read, and the building's own are gone", async ({ page }) => {
  test.slow();
  const errors = listenForErrors(page);
  await openHall(page);
  const links = page.locator(".last a");
  await toEnd(page);
  await expect(links).toHaveText(["Sienna", "Code", "hello@lajoonpark.com", "github.com/lajoonpark"]);
  for (const link of await links.all()) {
    await link.click({ trial: true });
    const box = (await link.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1280);
    expect(box.y + box.height).toBeLessThanOrEqual(720);
    expect(await contrast(page, box, 0.04)).toBeGreaterThan(10);
  }
  // Everything is in the window at once, and the name is nearly as wide as that.
  for (const text of ["Collateral", "Solan", "Coming to the App Store", "Unofficial, not affiliated with YouTube or Google."]) await expect(page.locator(".last").getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
  for (const mine of [".bar", ".corner"]) await expect(page.locator(mine)).toBeHidden();
  expect((await word(page).boundingBox())!.width).toBeGreaterThan(1280 * 0.7);
  // Going back, the building is there again.
  await goTo(page, 4.5);
  for (const mine of [".bar", ".corner"]) await expect(page.locator(mine)).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-there", "");
  expect(await page.evaluate(() => (document.elementFromPoint(640, 400) as HTMLElement).closest(".last"))).toBeNull();
  expect(errors).toEqual([]);
});

test("the figure walks over the name until you pause it, and both Pause buttons agree", async ({ page }) => {
  await openHall(page);
  await toEnd(page);
  const first = await above(page);
  const { data } = await sharp(first).greyscale().raw().toBuffer({ resolveWithObject: true });
  expect(data.filter((v) => v < 90).length).toBeGreaterThan(80);
  await page.waitForTimeout(400);
  expect((await above(page)).equals(first)).toBe(false);
  await page.locator(".last [data-pause]").click();
  await expect(page.locator("[data-pause]")).toHaveText(["Play motion", "Play motion"]);
  await page.waitForTimeout(200);
  const stopped = await above(page);
  await page.waitForTimeout(500);
  expect((await above(page)).equals(stopped)).toBe(true);
});

test("once the page covers the building, the building is no longer drawn", async ({ page }) => {
  await page.addInitScript(() => {
    const { drawElements, drawElementsInstanced, drawArrays } = WebGL2RenderingContext.prototype, count = Object.assign(window, { drawn: 0 });
    WebGL2RenderingContext.prototype.drawElements = function (...a) { count.drawn++; drawElements.apply(this, a); };
    WebGL2RenderingContext.prototype.drawElementsInstanced = function (...a) { count.drawn++; drawElementsInstanced.apply(this, a); };
    WebGL2RenderingContext.prototype.drawArrays = function (...a) { count.drawn++; drawArrays.apply(this, a); };
  });
  await openHall(page);
  const drawn = async () => {
    const count = () => page.evaluate(() => (window as unknown as { drawn: number }).drawn), before = await count();
    await page.waitForTimeout(500);
    return (await count()) - before;
  };
  expect(await drawn()).toBeGreaterThan(50);
  await toEnd(page);
  // Loading another room draws it once, out of sight.
  await expect.poll(drawn, { timeout: 10_000 }).toBe(0);
  await goTo(page, 4.9);
  expect(await drawn()).toBeGreaterThan(50);
});

test("the keyboard brings the page to you, with a ring around the link", async ({ page, browserName }) => {
  await openHall(page);
  await page.locator("[data-spot=sienna-code]").focus();
  // Browsers only show a ring for a link that was reached with the keyboard.
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  const first = page.locator(".last").getByRole("link", { name: "Sienna", exact: true });
  await expect(first).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-there", "", { timeout: 20_000 });
  expect(await first.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("solid");
});

test("with less motion, the page is simply there, and the figure stands still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHall(page);
  await toEnd(page);
  await expect(page.locator(".last [data-pause]")).toBeHidden();
  await page.waitForTimeout(500);
  const { frames } = await page.evaluate(() => window.building!.state());
  await page.waitForTimeout(500);
  expect((await page.evaluate(() => window.building!.state())).frames).toBe(frames);
});

test("a reload at the end comes back to the page, and so does a window of another size", async ({ page }) => {
  await openHall(page);
  await toEnd(page);
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect.poll(() => word(page).evaluate((e) => Math.round(e.getBoundingClientRect().right + document.querySelector(".last")!.getBoundingClientRect().left))).toBeLessThan(1000);
  await expect(page.locator(".last")).toHaveCSS("transform", "none");
  await page.reload();
  await waitForHall(page);
  await expect(page.locator(".last")).toHaveCSS("transform", "none", { timeout: 20_000 });
  await expect(page.locator("html")).toHaveAttribute("data-there", "");
});

test("the link that's always on screen goes to the projects, from any room", async ({ page }) => {
  await openHall(page);
  for (const place of [0, 2.6]) {
    await goTo(page, place);
    await page.getByRole("link", { name: "Skip to the projects" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-there", "", { timeout: 20_000 });
    await expect(page.locator(".last")).toHaveCSS("transform", "none", { timeout: 20_000 });
  }
});
