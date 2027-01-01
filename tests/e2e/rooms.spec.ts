import { expect, type Page, test } from "@playwright/test";
import { fitHeadline } from "../../src/building/headline";
import { SCENES } from "../../src/building/scenes";
import { PAINTED } from "../../src/lib/type";
import { brightness, contrast, goTo, listenForErrors, openHall, still, tint, widthsOf } from "./building";

test.skip(({ isMobile }) => !!isMobile, "phones don't get the 3D building");

const match = (page: Page) => page.evaluate(() => window.building!.headlineMatch());

for (const [name, at] of [["sienna", 1.38], ["collateral", 2.36], ["solan", 3.38]] as const)
  test(`the ${name} headline lines up in every window shape, can be read, and breaks apart before and after`, async ({ page }) => {
    const errors = listenForErrors(page);
    await openHall(page);
    for (const [width, height] of [[1440, 900], [2560, 1080], [1200, 1200], [1250, 1000]] as const) {
      const shape = `${width}x${height}`;
      await page.setViewportSize({ width, height });
      await still(page, at, 8);
      expect(await match(page), shape).toBeGreaterThan(0.95);
      const { mean, white } = await brightness(page);
      expect(mean, shape).toBeGreaterThan(10);
      expect(white, shape).toBeLessThan(0.05);
      for (const [away, whole] of [[-0.1, 0.6], [0.16, 0.5]] as const) {
        await still(page, at + away, 8);
        expect(await match(page), `${shape}, ${away} away`).toBeLessThan(whole);
      }
    }
    expect(errors).toEqual([]);
  });

test("the concrete stays grey, and every project brings its own colour of light", async ({ page }) => {
  await openHall(page);
  const seen: Record<string, Awaited<ReturnType<typeof tint>>> = {};
  for (const [name, at] of [["hall", 0.3], ["sienna", 1.38], ["collateral", 2.3], ["solan", 3.38], ["door", 4.4]] as const) {
    await still(page, at, 8);
    seen[name] = await tint(page);
  }
  for (const grey of ["hall", "door"]) expect(Math.abs(seen[grey]!.warm), grey).toBeLessThan(6);
  expect(seen.sienna!.warm).toBeGreaterThan(15);
  expect(seen.solan!.warm).toBeLessThan(-8);
  expect(Math.min(seen.collateral!.red, seen.collateral!.cyan)).toBeGreaterThan(0.004);
});

test("the figure is ahead of you all the way, and as bright as anything", async ({ page }) => {
  test.slow();
  await openHall(page);
  for (const at of [0.2, 0.5, 0.9, 1.15, 1.5, 1.9, 2.3, 2.7, 3.1, 3.5, 3.9, 4.2, 4.45, 4.62]) {
    await still(page, at, 8);
    const { x, y, ahead } = await page.evaluate(() => window.building!.figure()), { width, height } = page.viewportSize()!;
    expect(ahead, `${at}`).toBe(true);
    const size = 170, clip = { x: Math.min(width - size, Math.max(0, x * width - size / 2)), y: Math.min(height - size, Math.max(0, y * height - size / 2)), width: size, height: size };
    expect(await contrast(page, clip, 0.02), `${at}`).toBeGreaterThan(3);
  }
});

test("every headline can be read, line by line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openHall(page);
  const low: string[] = [];
  for (const [i, { id, headline }] of SCENES.entries()) {
    if (!headline) continue;
    await still(page, i + headline.at, 8);
    const widths = await widthsOf(page, headline.lines, PAINTED.tighter), { size, baselines } = fitHeadline(widths, 1.6, headline), tall = size * PAINTED.capital * 900;
    for (const [n, line] of headline.lines.entries()) {
      const width = widths[n]! * size * 900, box = { x: 720 - width / 2, y: baselines[n]! * 900 - tall, width, height: tall }, found = await contrast(page, box);
      if (found < 4.5) low.push(`${id}, "${line}": ${found.toFixed(1)}`);
    }
  }
  expect(low).toEqual([]);
});

test("both of Sienna's painted links can be pressed, and there really is something there", async ({ page }) => {
  await openHall(page);
  await goTo(page, 1.38);
  for (const [spot, href] of [["sienna", "https://sienna.lajoonpark.com/"], ["sienna-code", "https://github.com/lajoonpark/Sienna"]] as const) {
    const link = page.locator(`[data-spot=${spot}][data-here]`);
    await expect(link).toBeInViewport();
    const box = (await link.boundingBox())!;
    expect(await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!)!.closest("a") as HTMLAnchorElement | null)?.href, [box.x + box.width / 2, box.y + box.height / 2])).toBe(href);
    expect(await contrast(page, box), spot).toBeGreaterThan(2);
  }
  await goTo(page, 2);
  await expect(page.locator("[data-spot][data-here]")).toHaveCount(0);
});

/** Counts what the page plays, and lets a test hide the tab the way a browser does: with no more frames until it's back. */
const listen = (page: Page) => page.addInitScript(() => {
  const mine = window as unknown as { contexts: AudioContext[]; halls: number; started: number; hide(hidden: boolean): void };
  Object.assign(mine, { contexts: [], halls: 0, started: 0 });
  window.AudioContext = class extends AudioContext { constructor() { super(); mine.contexts.push(this); } };
  const convolver = BaseAudioContext.prototype.createConvolver, start = AudioBufferSourceNode.prototype.start;
  BaseAudioContext.prototype.createConvolver = function () { mine.halls++; return convolver.call(this); };
  AudioBufferSourceNode.prototype.start = function (...args) { mine.started++; start.apply(this, args); };
  const frame = window.requestAnimationFrame.bind(window), waiting: FrameRequestCallback[] = [];
  window.requestAnimationFrame = (f) => frame((now) => (document.hidden ? waiting.push(f) : f(now)));
  mine.hide = (hidden) => {
    Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    if (!hidden) waiting.splice(0).forEach((f) => window.requestAnimationFrame(f));
  };
});
type Heard = { contexts: AudioContext[]; halls: number; started: number; hide(hidden: boolean): void };

test("sound stops in a hidden tab and comes back with it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the other test browsers have nothing to play sound on");
  await listen(page);
  await openHall(page);
  await page.locator(".corner").getByRole("button", { name: "Sound" }).click();
  const playing = () => page.evaluate(() => (window as unknown as Heard).contexts.map((c) => c.state));
  await expect.poll(playing).toEqual(["running"]);
  await page.evaluate(() => (window as unknown as Heard).hide(true));
  await expect.poll(playing).toEqual(["suspended"]);
  await page.evaluate(() => (window as unknown as Heard).hide(false));
  await expect.poll(playing).toEqual(["running"]);
});

test("footsteps are heard while there's sound, and none are saved up while there isn't", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the other test browsers have nothing to play sound on");
  await listen(page);
  await openHall(page);
  const started = () => page.evaluate(() => (window as unknown as Heard).started);
  await page.locator(".corner").getByRole("button", { name: "Sound" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Mute" })).toBeVisible();
  await expect.poll(started).toBeGreaterThan(0);
  // The figure only walks while you scroll.
  const before = await started();
  await goTo(page, 0.6);
  expect(await started()).toBeGreaterThan(before + 3);
  await page.locator(".corner").getByRole("button", { name: "Mute" }).click();
  await page.waitForTimeout(200);
  const muted = await started();
  await goTo(page, 0.2);
  expect(await started()).toBe(muted);
});

test("pressing Sound again and again while it loads makes one building's worth of it, and a failed load says so", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the other test browsers have nothing to play sound on");
  await listen(page);
  let broken = false;
  await page.route(/_astro\/sound\./, async (route) => {
    await new Promise((done) => setTimeout(done, 500));
    await (broken ? route.abort() : route.continue());
  });
  await openHall(page);
  const button = page.locator(".corner [data-sound]");
  for (let i = 0; i < 5; i++) await button.click();
  await expect(button).toHaveText("Mute");
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => (window as unknown as Heard).halls)).toBe(1);

  broken = true;
  await page.reload();
  await openHall(page);
  await button.click();
  await expect(button).toHaveText("Mute");
  await expect(button).toHaveText("Sound");
});

test("sound waits to be asked for, can be heard, and stops when it's muted", async ({ page, browserName }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (/sound/.test(r.url())) asked.push(r.url()); });
  await openHall(page);
  await page.waitForTimeout(1000);
  expect(asked).toEqual([]);
  await page.locator(".corner").getByRole("button", { name: "Sound" }).click();
  await expect(page.locator(".corner").getByRole("button", { name: "Mute" })).toBeVisible();
  const loudness = () => page.evaluate(() => window.building!.loudness());
  test.skip(browserName !== "chromium", "the other test browsers have nothing to play sound on");
  await loudness();
  await expect.poll(loudness, { timeout: 8000 }).toBeGreaterThan(0.003);
  await page.evaluate(() => scrollTo(0, 3 * innerHeight));
  await expect.poll(loudness, { timeout: 4000, intervals: [50] }).toBeGreaterThan(0.02);
  await page.locator(".corner").getByRole("button", { name: "Mute" }).click();
  await expect.poll(loudness, { timeout: 4000 }).toBeLessThan(0.0005);
});
