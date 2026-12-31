import { brotliCompressSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { SCENES } from "../../src/building/scenes";
import { WORDS } from "../../src/lib/words";
import { brightness, listenForErrors, scrollToPlace as goTo } from "./building";

test.skip(({ isMobile }) => !!isMobile, "phones don't get the 3D hall");

/** What Sienna's room is made of. */
const SIENNA_FILES = /sienna-(light|dir|air)/;
const live = (page: Page) => page.waitForFunction(() => document.documentElement.hasAttribute("data-live"), null, { timeout: 20_000 });
const state = (page: Page) => page.evaluate(() => window.building!.state());
/** Which scenes are loaded, from their numbers. */
const only = (...scenes: number[]) => Array.from({ length: SCENES.length }, (_, i) => scenes.includes(i));
/** Waits until the camera has got there. */
const arrive = (page: Page, place: number) => expect.poll(async () => Math.abs((await state(page)).place - place), { timeout: 15_000 }).toBeLessThan(0.005);
const picture = (page: Page) => page.screenshot({ clip: { x: 0, y: 100, width: 1280, height: 520 } });

async function open(page: Page) {
  await page.goto("/?debug");
  await live(page);
  await page.waitForFunction(() => window.building);
}

test("the hall fades in over the picture, and everything loaded before that is under 2 MB", async ({ page }) => {
  const sizes: Promise<number>[] = [];
  page.on("response", (r) => sizes.push(r.body().then((b) => (/html|css|javascript|json|svg/.test(r.headers()["content-type"] ?? "") ? brotliCompressSync(b).length : b.length), () => 0)));
  await page.goto("/");
  await live(page);
  const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
  expect(total).toBeGreaterThan(300_000);
  expect(total).toBeLessThan(2_000_000);
  await expect(page.locator("[data-stage] canvas")).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-stage] canvas")).toHaveAttribute("aria-hidden", "true");
});

test("only the alphabet the site uses is fetched", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", (r) => { if (/woff2/.test(r.url())) fonts.push(r.url().split("/").pop()!.split(".")[0]!); });
  await page.goto("/");
  await live(page);
  expect([...new Set(fonts)].sort()).toEqual(["big-shoulders-display-latin-wght-normal", "jetbrains-mono-latin-wght-normal"]);
});

test("the picture shows within 2.5 s on an ordinary connection", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can slow the network down and report this");
  // Chrome doesn't count a picture that fills the window as the largest paint, so this one is marked to be timed.
  await page.route("/", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace("<img ", '<img elementtiming="still" ') });
  });
  const network = await page.context().newCDPSession(page);
  await network.send("Network.enable");
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 1_250_000, uploadThroughput: 1_250_000 });
  await page.goto("/");
  const shown = await page.evaluate(() => new Promise<number>((done) => {
    new PerformanceObserver((list) => done(list.getEntries()[0]!.startTime)).observe({ type: "element", buffered: true });
  }));
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThan(2500);
  await live(page);
  console.log(`picture after ${Math.round(shown)} ms, live after ${await page.evaluate(() => Math.round(performance.now()))} ms`);
});

test("scrolling feels heavy", async ({ page }) => {
  await open(page);
  const shares = await page.evaluate(async () => {
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    scrollTo(0, innerHeight * 1.5);
    await wait(200);
    const early = window.building!.state();
    await wait(1600);
    const late = window.building!.state();
    return { early: early.place / early.goal, late: late.place / late.goal };
  });
  expect(shares.early).toBeLessThan(0.3);
  expect(shares.late).toBeGreaterThan(0.88);
});

for (const place of [0.5, 1.6])
  test(`a reload at ${place} starts there, and shows no other scene on the way`, async ({ page }) => {
    await page.addInitScript(() => {
      const seen: number[] = ((window as unknown as { seen: number[] }).seen = []);
      requestAnimationFrame(function look() {
        if (window.building) seen.push(window.building.state().place);
        requestAnimationFrame(look);
      });
    });
    await open(page);
    await goTo(page, place);
    await arrive(page, place);
    await page.reload();
    await live(page);
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
    expect(seen.length).toBeGreaterThan(3);
    for (const at of seen) expect(Math.abs(at - place)).toBeLessThan(0.02);
  });

test("the second scene loads after the hall is live, never before, and weighs at most 1.7 MB", async ({ page }) => {
  const sizes: Promise<number>[] = [];
  page.on("response", (r) => { if (SIENNA_FILES.test(r.url())) sizes.push(r.body().then((b) => b.length)); });
  await page.addInitScript(() => new MutationObserver((_, watch) => {
    if (!document.documentElement.hasAttribute("data-live")) return;
    watch.disconnect();
    performance.mark("live");
  }).observe(document, { attributes: true, subtree: true }));
  await open(page);
  await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(0, 1));
  const { live: started, asked } = await page.evaluate(() => ({
    live: performance.getEntriesByName("live")[0]!.startTime,
    asked: performance.getEntriesByType("resource").filter((r) => /sienna-(light|dir|air)/.test(r.name)).map((r) => r.startTime),
  }));
  expect(asked).toHaveLength(3);
  expect(Math.min(...asked)).toBeGreaterThan(started + 500);
  expect((await Promise.all(sizes)).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1_700_000);
});

test("scrolling into the second scene before it's here waits in front of the dark, then carries on by itself", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route(SIENNA_FILES, async (route) => { await held; await route.continue(); });
  await open(page);
  await goTo(page, 1.2);
  await arrive(page, 0.99);
  expect((await state(page)).ready).toEqual(only(0));
  expect((await brightness(page)).mean).toBeLessThan(4);
  release();
  await arrive(page, 1.2);
  expect((await state(page)).scene).toBe(1);
});

test("jumping to the bottom goes through the dark, not through every scene on the way", async ({ page }) => {
  const asked = new Set<string>();
  page.on("request", (r) => { const scene = /(\w+)-(light|dir|air)[.-]/.exec(r.url())?.[1]; if (scene) asked.add(scene); });
  await open(page);
  await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(0, 1));
  await goTo(page, 5);
  const seen = await page.evaluate(async () => {
    const all: { place: number; light: number }[] = [];
    for (let i = 0; i < 1200 && Math.abs(window.building!.state().place - 5) > 0.005; i++) {
      all.push(window.building!.state());
      await new Promise((done) => requestAnimationFrame(done));
    }
    return all.map(({ place, light }) => ({ place, light }));
  });
  await arrive(page, 5);
  // The only places you ever see are the start of the hall and the end of the last scene.
  expect(seen.filter(({ place, light }) => place > 0.4 && place < 4.8 && light > 0)).toEqual([]);
  await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(3, 4));
  expect([...asked].sort()).toEqual(["door", "hall", "sienna", "solan"]);
});

test("every scene can be reached, and only the ones around you are kept", async ({ page }) => {
  // Walking through all of them takes about 20 seconds.
  test.slow();
  const errors = listenForErrors(page);
  await open(page);
  for (let i = 1; i < SCENES.length; i++) {
    // Not close to a headline, which would pull the camera a little further.
    await goTo(page, i + 0.6);
    await arrive(page, i + 0.6);
    expect((await state(page)).scene).toBe(i);
    expect((await brightness(page)).mean, `scene ${i}`).toBeGreaterThan(8);
    await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(i - 1, i, i + 1));
  }
  expect(errors).toEqual([]);
});

test("resizing inside the second scene keeps your place, and both headlines still line up", async ({ page }) => {
  await open(page);
  await goTo(page, 1.38);
  await arrive(page, 1.38);
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.waitForTimeout(400);
  expect(Math.abs((await state(page)).goal - 1.38)).toBeLessThan(0.01);
  const match = (place: number) => page.evaluate(async (p) => { await window.building!.still(p, 30); return window.building!.headlineMatch(); }, place);
  expect(await match(1.38)).toBeGreaterThan(0.95);
  expect(await match(0)).toBeGreaterThan(0.9);
});

test("resizing while the hall is still loading doesn't upset the rest of the page", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route(/hall-(light|dir|air)/, async (route) => { await held; await route.continue(); });
  await page.setViewportSize({ width: 1280, height: 900 });
  const asked = page.waitForRequest(/hall-light/);
  await page.goto("/?debug");
  await asked;
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.waitForTimeout(200);
  release();
  await live(page);
  await page.waitForFunction(() => window.building);
  for (const place of [1.38, 2]) {
    await goTo(page, place);
    await expect.poll(async () => (await state(page)).goal).toBeCloseTo(place, 2);
  }
});

test("making the window narrow and wide again brings you back to where you were", async ({ page }) => {
  await open(page);
  await goTo(page, 0.5);
  await arrive(page, 0.5);
  await page.setViewportSize({ width: 860, height: 720 });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(300);
  expect((await state(page)).goal).toBeCloseTo(0.5, 2);
  await arrive(page, 0.5);
  for (const place of [0, 1.38, 2]) {
    await goTo(page, place);
    await expect.poll(async () => (await state(page)).goal).toBeCloseTo(place, 2);
  }
});

test("dragging the window's edge doesn't lower the quality", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 120; i++) await page.setViewportSize({ width: 1280 + (i % 60) * 4, height: 720 });
  await page.waitForTimeout(1500);
  expect((await state(page)).level).toBe(0);
});

test.describe("smoothness", () => {
  // Another program can steal a frame, so this may try again.
  test.describe.configure({ retries: 2 });

  test("no frame takes longer than 60 ms while the second scene loads, or as you arrive in it", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "one browser is enough to catch our own long tasks");
    await open(page);
    await page.evaluate(() => {
      const w = window as unknown as { slowest: number }, spots = { last: performance.now() };
      w.slowest = 0;
      requestAnimationFrame(function look(now) {
        w.slowest = Math.max(w.slowest, now - spots.last);
        spots.last = now;
        requestAnimationFrame(look);
      });
    });
    const slowest = () => page.evaluate(() => { const w = window as unknown as { slowest: number }, was = w.slowest; w.slowest = 0; return was; });
    await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(0, 1));
    const loading = await slowest();
    await goTo(page, 1.3);
    await arrive(page, 1.3);
    const arriving = await slowest();
    console.log(`slowest frame: ${Math.round(loading)} ms while loading, ${Math.round(arriving)} ms on the way in`);
    expect(loading).toBeLessThan(60);
    expect(arriving).toBeLessThan(60);
  });
});

test("Pause motion stops everything until you press Play motion", async ({ page }) => {
  await open(page);
  // Once the next scene is here, its light comes up in the passage at the end of this one.
  await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(0, 1));
  await page.locator(".corner").getByRole("button", { name: "Pause motion" }).click();
  const play = page.locator(".corner").getByRole("button", { name: "Play motion" });
  await expect(play).toBeVisible();
  await page.waitForTimeout(700);
  const first = await picture(page);
  await page.waitForTimeout(500);
  expect((await picture(page)).equals(first)).toBe(true);
  await play.click();
  await page.waitForTimeout(500);
  expect((await picture(page)).equals(first)).toBe(false);
});

test("with less motion, there are only a few views, each reached through the dark, and nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await expect.poll(async () => (await state(page)).ready, { timeout: 15_000 }).toEqual(only(0, 1));
  await expect(page.locator("[data-pause]:visible")).toHaveCount(0);
  const first = await picture(page);
  await page.waitForTimeout(500);
  expect((await picture(page)).equals(first)).toBe(true);

  const views = SCENES.flatMap((scene, i) => scene.views.map((at) => i + at));
  let before = 0;
  for (const view of views) {
    // Just past the middle between two views, so it's the closest one.
    await goTo(page, Math.min(5, (before + view) / 2 + 0.004));
    const cuts = await page.evaluate(async (to) => {
      const cuts: number[] = [];
      let was = window.building!.state();
      for (let i = 0; i < 900; i++) {
        await new Promise((done) => requestAnimationFrame(done));
        const now = window.building!.state();
        // How light it is at the moment the view changes.
        if (now.place !== was.place) cuts.push(Math.min(was.light, now.light));
        was = now;
        if (now.place === to && now.light === 1) return cuts;
      }
      return [`stuck at ${was.place}`];
    }, view);
    expect(cuts, `to ${view}`).toEqual(view ? [0] : []);
    before = view;
  }
});

test("less motion can be turned on and off while you're looking, and you stay where you are", async ({ page }) => {
  await open(page);
  await goTo(page, 3.38);
  await arrive(page, 3.38);
  const length = await screens(page);
  // More than once, because a browser can lose the news of a change, depending on when in a frame it comes.
  for (let round = 0; round < 6; round++) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-calm", "");
    await expect.poll(async () => (await state(page)).place).toBe(3.38);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(() => screens(page)).toBe(length);
  }
  await arrive(page, 3.38);
});

test("one visitor downloads less than 8 MB in all, from the first scene to the last", async ({ page }) => {
  test.setTimeout(120_000);
  const sizes: Promise<number>[] = [];
  page.on("response", (r) => sizes.push(r.body().then((b) => (/html|css|javascript|json|svg/.test(r.headers()["content-type"] ?? "") ? brotliCompressSync(b).length : b.length), () => 0)));
  await open(page);
  for (let i = 0; i < SCENES.length; i++) {
    await goTo(page, i + 0.4);
    await expect.poll(async () => (await state(page)).ready[i], { timeout: 20_000 }).toBe(true);
  }
  await page.waitForLoadState("networkidle");
  const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
  console.log(`${(total / 1e6).toFixed(2)} MB in all`);
  expect(total).toBeGreaterThan(2_000_000);
  expect(total).toBeLessThan(8_000_000);
});

/** Sienna's picture, but not the files its room is made of. */
const SIENNA_PICTURE = /sienna-(wide|normal|tall|square)/;
const screens = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight / innerHeight);
/** The short page without 3D, at Sienna. */
async function expectSiennaPicture(page: Page) {
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await expect(page.locator("[data-pause]:visible")).toHaveCount(0);
  expect(await screens(page)).toBeCloseTo(6, 1);
  const image = page.locator("[data-scene=sienna] img");
  await expect(image).toBeInViewport({ ratio: 0.9 });
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(600);
}

test("without WebGL, every picture shows, one screen each", async ({ page }) => {
  const errors = listenForErrors(page), asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-scene=hall] img")).toBeInViewport();
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await expect(page.locator("[data-pause]:visible")).toHaveCount(0);
  expect(asked.filter((u) => /hall-(light|dir|air)/.test(u))).toEqual([]);
  // There's nothing to scroll through, so the page is short.
  expect(await screens(page)).toBeCloseTo(6, 1);
  await page.evaluate(() => scrollTo(0, innerHeight));
  await expectSiennaPicture(page);
  await expect(page.locator("[data-scene=hall] img")).not.toBeInViewport();
  await expect(page.locator(".last")).not.toBeInViewport();
  await page.evaluate(() => scrollTo(0, 5 * innerHeight));
  await expect(page.locator(".last")).toBeInViewport({ ratio: 0.9 });
  expect(errors).toEqual([]);
});

test("if the graphics chip drops the page, the picture comes back", async ({ page }) => {
  const errors = listenForErrors(page);
  await open(page);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await expect(page.locator("[data-scene=hall] img")).toBeInViewport();
  await expect(page.locator("[data-pause]:visible")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.hasAttribute("data-live"))).toBe(false);
  await page.waitForTimeout(300);
  expect(errors.filter((e) => !/context (was )?lost/i.test(e))).toEqual([]);
});

test("if it happens inside Sienna's room, you stay there", async ({ page }) => {
  await open(page);
  await goTo(page, 1.6);
  await arrive(page, 1.6);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expectSiennaPicture(page);
  // The building no longer decides where the page is.
  await page.evaluate(() => scrollTo(0, 0));
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("with less motion too, the page is short again, whatever you change after that", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await expect.poll(() => screens(page)).toBeCloseTo(6, 1);
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.waitForTimeout(300);
    expect(await screens(page)).toBeCloseTo(6, 1);
  }
});

test("the graphics chip's memory is given back when the pictures take over", async ({ page }) => {
  await open(page);
  await page.route(/solan-(light|dir|air)/, (route) => route.abort());
  const lost = await page.evaluateHandle(() => {
    const gl = document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!.getContext("webgl2")!;
    return () => gl.isContextLost();
  });
  await goTo(page, 3.4);
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0, { timeout: 15_000 });
  expect(await lost.evaluate((f) => f())).toBe(true);
});

test("after the pictures take over, the keyboard goes through the page like any other", async ({ page, browserName }) => {
  await open(page);
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 5 * innerHeight));
  await page.locator(".last a").first().focus();
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (let i = 0; i < 2; i++) await page.keyboard.press(tab);
  await page.waitForTimeout(300);
  expect(Math.abs((await page.evaluate(() => scrollY / innerHeight)) - 5)).toBeLessThan(0.6);
});

test("giving up twice doesn't move you a second time", async ({ page }) => {
  await open(page);
  await goTo(page, 1.6);
  await page.evaluate(() => { (window as unknown as { old: Element }).old = document.querySelector<HTMLCanvasElement>("[data-stage] canvas")!; });
  const lose = () => page.evaluate(() => (window as unknown as { old: Element }).old.dispatchEvent(new Event("webglcontextlost")));
  await lose();
  await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
  await page.evaluate(() => scrollTo(0, 2 * innerHeight));
  const at = await page.evaluate(() => scrollY);
  await lose();
  expect(await page.evaluate(() => scrollY)).toBe(at);
});

test("if Sienna's files fail twice, their picture shows at the place you'd reached", async ({ page }) => {
  const tries: Record<string, number> = {};
  await page.route(SIENNA_FILES, async (route) => {
    const url = route.request().url();
    tries[url] = (tries[url] ?? 0) + 1;
    await route.abort();
  });
  await open(page);
  await goTo(page, 1.3);
  await expectSiennaPicture(page);
  expect(Object.values(tries)).toEqual([2, 2, 2]);
});

test("if Sienna's room fails while you're in the hall, the hall carries on, and it's tried again when you get there", async ({ page }) => {
  let down = true, failures = 0;
  await page.route(SIENNA_FILES, async (route) => {
    if (down) failures++;
    await (down ? route.abort() : route.continue());
  });
  await open(page);
  await goTo(page, 0.5);
  await expect.poll(() => failures, { timeout: 10_000 }).toBe(6);
  await page.waitForTimeout(300);
  await expect(page.locator("[data-stage] canvas")).toHaveCount(1);
  await arrive(page, 0.5);
  down = false;
  await goTo(page, 1.38);
  await arrive(page, 1.38);
  expect((await state(page)).ready[1]).toBe(true);
});

test("a file that fails once is fetched again", async ({ page }) => {
  const failed = new Set<string>();
  await page.route(SIENNA_FILES, async (route) => {
    const url = route.request().url(), again = failed.has(url);
    failed.add(url);
    await (again ? route.continue() : route.abort());
  });
  await open(page);
  await goTo(page, 1.38);
  await arrive(page, 1.38);
  expect(failed.size).toBe(3);
  expect((await state(page)).ready[1]).toBe(true);
});

test("with 3D running, Sienna's picture is never downloaded", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (SIENNA_PICTURE.test(r.url())) asked.push(r.url()); });
  await open(page);
  // Until the canvas has faded in, the picture is still what's behind it.
  await expect(page.locator("[data-scene=sienna] img")).toHaveCSS("display", "none");
  for (const place of [0.95, 1.38, 2]) {
    await goTo(page, place);
    await arrive(page, place);
  }
  expect(asked).toEqual([]);
});

test("the page stays where you put it when the picture goes", async ({ page }) => {
  await open(page);
  // Straight away, while the canvas is still fading in. Here the words after the picture are inside the window.
  await goTo(page, 1.03);
  const image = page.locator("[data-scene=sienna] img"), at = await page.evaluate(() => scrollY);
  await expect(image).toBeHidden();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(at);
});

test("a small window gets no 3D until it's made wide enough", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.setViewportSize({ width: 860, height: 700 });
  await page.goto("/?debug");
  await page.waitForLoadState("networkidle");
  expect(asked.filter((u) => /hall-(light|dir|air)|three|main\./.test(u))).toEqual([]);

  await page.setViewportSize({ width: 1280, height: 720 });
  await live(page);
  await page.waitForFunction(() => window.building);

  // Made small again, it stops drawing.
  await page.setViewportSize({ width: 860, height: 700 });
  await expect(page.locator("[data-stage] canvas")).toBeHidden();
  await expect(page.locator("[data-pause]:visible")).toHaveCount(0);
  await page.waitForTimeout(200);
  const { frames } = await state(page);
  await page.waitForTimeout(500);
  expect((await state(page)).frames).toBe(frames);
});

test("made narrow at the end, the page ends with its links, and nothing invisible lies over it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await goTo(page, 5);
  await expect(page.locator("html")).toHaveAttribute("data-there", "", { timeout: 15_000 });
  await page.setViewportSize({ width: 860, height: 720 });
  await expect(page.locator("html")).not.toHaveAttribute("data-live", "");
  const floating = () => page.evaluate(() => [...document.querySelectorAll(".journey a")].filter((e) => getComputedStyle(e).position === "fixed" && e.getBoundingClientRect().width > 2).map((e) => e.textContent));
  expect(await floating()).toEqual([]);
  // The page may still be finding its place again in the new size.
  await expect(async () => {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    for (const name of ["hello@lajoonpark.com", "github.com/lajoonpark"]) await expect(page.locator(".end").getByRole("link", { name, exact: true })).toBeInViewport({ timeout: 300 });
  }).toPass({ timeout: 10_000 });
  // And back.
  await page.setViewportSize({ width: 1280, height: 720 });
  await live(page);
  await expect(page.locator("html")).toHaveAttribute("data-calm", "");
});

test("while the building runs, each scene is still described to people who can't see it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the same page in each");
  await open(page);
  await page.waitForTimeout(800);
  for (const scene of ["hall", "sienna", "collateral", "solan", "door"] as const) {
    const description = WORDS[`${scene}Picture`], heard = await page.locator(`[data-scene=${scene}]`).ariaSnapshot();
    expect(heard.split(description).length - 1, scene).toBe(1);
  }
});

test("going back and forth leaves nothing behind on the graphics chip", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "it's the same code in each");
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const alive = new Set<unknown>(), { createBuffer, deleteBuffer } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.createBuffer = function () { const b = createBuffer.call(this); alive.add(b); return b; };
    WebGL2RenderingContext.prototype.deleteBuffer = function (b) { alive.delete(b); deleteBuffer.call(this, b); };
    Object.assign(window, { alive });
  });
  await open(page);
  const trip = async () => {
    for (const place of [2.6, 4.6, 0.2]) {
      await goTo(page, place);
      await arrive(page, place);
      const i = Math.floor(place);
      await expect.poll(async () => (await state(page)).ready, { timeout: 20_000 }).toEqual(only(...[i - 1, i, i + 1].filter((n) => n >= 0 && n < SCENES.length)));
    }
    return page.evaluate(() => (window as unknown as { alive: Set<unknown> }).alive.size);
  };
  const first = await trip();
  expect(await trip()).toBe(first);
});

test("a hidden tab draws nothing and loses nothing", async ({ page }) => {
  await open(page);
  await goTo(page, 0.5);
  await page.waitForTimeout(600);
  const hide = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { value: h, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await hide(true);
  await page.waitForTimeout(100);
  const before = await state(page);
  await page.waitForTimeout(1500);
  const after = await state(page);
  expect(after.frames).toBe(before.frames);
  await hide(false);
  await page.waitForFunction((n) => window.building!.state().frames > n, before.frames);
  expect((await state(page)).place - before.place).toBeLessThan(0.05);
});

test("?fps shows the frame rate and the quality", async ({ page }) => {
  await page.goto("/?fps");
  await live(page);
  await expect(page.locator("[data-fps]")).toHaveText(/^\d+ frames a second, quality [1-5] of 5$/);
});
