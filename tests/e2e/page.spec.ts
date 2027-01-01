import { expect, test } from "@playwright/test";
import { layOut } from "../../src/building/headline";
import { SCENES } from "../../src/building/scenes";
import { measure } from "../unit/measure";

/** How much of a picture's width its words take up. */
function wordsWidth({ headline }: (typeof SCENES)[number], shape: number) {
  if (!headline) return 0;
  return Math.max(...layOut(headline, shape, measure).map(({ x, width }) => Math.max(Math.abs(x / shape - 0.5), Math.abs((x + width) / shape - 0.5)) * 2));
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("every room's picture and words are there", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lajoon Park");
    await expect(page.locator("[data-scene=hall] img")).toBeInViewport();
    const pictures = page.locator("[data-scene] img");
    await expect(pictures).toHaveCount(5);
    for (const alt of await pictures.evaluateAll((all) => all.map((i) => i.getAttribute("alt")!))) expect(alt.length).toBeGreaterThan(40);
    // In this order for someone who listens to the page: the rooms, then the last page.
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Sienna", "Collateral", "Solan", "Projects"]);
    await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Sienna", "Collateral", "Solan"]);
    if (isMobile) await expect(page.getByRole("link", { name: "Skip to the projects" })).toBeInViewport();
  });

  test("the last page has the three projects, and its links go where they say", async ({ page }) => {
    await page.goto("/");
    const last = page.locator(".last");
    for (const text of ["YouTube Music, inside a hand-painted 3D record shop.", "Unofficial, not affiliated with YouTube or Google.", "Chess where the board is a city and the pieces are giant robots.", "Email on your iPhone, as letters over a painted sea.", "Coming to the App Store"]) await expect(last.getByText(text, { exact: true })).toBeVisible();
    const links = await page.locator("a[data-spot], .last a").evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute("href")]));
    expect(links).toEqual([
      ["sienna.lajoonpark.com", "https://sienna.lajoonpark.com"], ["github.com/lajoonpark/Sienna", "https://github.com/lajoonpark/Sienna"],
      ["sienna.lajoonpark.com", "https://sienna.lajoonpark.com"], ["github.com/lajoonpark/Sienna", "https://github.com/lajoonpark/Sienna"],
      ["hello@lajoonpark.com", "mailto:hello@lajoonpark.com"], ["github.com/lajoonpark", "https://github.com/lajoonpark"],
    ]);
  });

  test("the top bar is only the name and the way to the projects", async ({ page }) => {
    await page.goto("/");
    const links = page.locator("header a");
    await expect(links).toHaveText(["Lajoon Park", "Skip to the projects"]);
    await links.nth(1).click();
    await expect(page.locator(".last")).toBeInViewport({ ratio: 0.5 });
  });

  test("search engines and posts that link here get this site's own words and picture", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Lajoon Park");
    await expect(page.locator("meta[name=robots]")).toHaveCount(0);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "https://lajoonpark.com/");
    await expect(page.locator("meta[name=description]")).toHaveAttribute("content", /Sienna, Collateral and Solan/);
    await expect(page.locator("meta[property='og:image']")).toHaveAttribute("content", "https://lajoonpark.com/preview.jpg");
    for (const file of ["/preview.jpg", "/favicon.svg"]) expect((await request.get(file)).status()).toBe(200);
  });
});

test("the picture loads", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => page.locator("[data-scene=hall] img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(600);
});

for (const scene of SCENES) test(`the ${scene.id} picture suits every window shape: no word is cut off, and it's close to the live view`, async ({ page, isMobile }) => {
  test.skip(isMobile, "phones show the whole picture");
  for (const [width, height] of [[2560, 1080], [2100, 1000], [1920, 960], [1440, 790], [1440, 900], [1300, 960], [1100, 1000], [900, 960]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const image = page.locator(`[data-scene=${scene.id}] img`);
    await image.evaluate((i: HTMLImageElement) => { i.loading = "eager"; });
    await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeTruthy();
    const shape = await image.evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight), window = width / height;
    // A picture wider than the window loses its sides.
    expect(wordsWidth(scene, shape) * Math.max(1, shape / window), `${width}x${height}`).toBeLessThan(0.98);
    // And a narrower one is enlarged.
    expect(window / shape, `${width}x${height}`).toBeLessThan(1.25);
  }
});

test("on a wide screen the last page waits at the bottom", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have no building to scroll through");
  await page.goto("/");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  // Two rooms of 7 screens, three of 8, and the page itself.
  expect(await page.evaluate(() => document.documentElement.scrollHeight / innerHeight)).toBeCloseTo(39, 1);
});

test("the page never scrolls sideways", async ({ page }) => {
  await page.goto("/");
  for (const width of [390, 899, 900, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const end of [0, 1]) {
      await page.evaluate((e) => scrollTo(0, e * document.documentElement.scrollHeight), end);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
