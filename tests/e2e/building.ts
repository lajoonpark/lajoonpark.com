import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import type {} from "../../src/building/main";
import type { Measure } from "../../src/building/headline";
import type { SceneDef } from "../../src/building/types";
import { fontOf, PAINTED, TYPED } from "../../src/lib/type";

/** Opens the page and waits until the hall is drawing. */
export async function openHall(page: Page, address = "/?debug") {
  await page.goto(address);
  await waitForHall(page);
}

/** The same after a reload. */
export async function waitForHall(page: Page) {
  await page.waitForFunction(() => window.building && document.documentElement.hasAttribute("data-live"), null, { timeout: 20_000 });
  // Without this, a quick screenshot still shows some of the picture underneath.
  await page.addStyleTag({ content: "[data-stage] canvas { transition: none !important }" });
}

/** Stops everything and draws one exact moment. 1.52 is the second scene at .52. */
export const still = (page: Page, place: number, clock = 0) =>
  page.evaluate(([p, c]) => window.building!.still(p!, c!), [place, clock]);

/** Firefox's own notices: about how it makes smaller textures, how the test tool runs code, and a feature it lacks.
    And one from WebKit: it fetches the preloaded font a second time from Astro's preview server, but not from an ordinary one. */
const HARMLESS = /mipmap|microtasks on this page was reordered|KHR_parallel_shader_compile|preloaded using link preload but not used/i;

/** Collects anything the page complains about. */
export function listenForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !HARMLESS.test(m.text())) errors.push(m.text());
  });
  return errors;
}

/** How bright the middle of the picture is, or any other part of it, from 0 to 255, and how much of it is pure white. */
export async function brightness(page: Page, clip?: { x: number; y: number; width: number; height: number }) {
  const { width, height } = page.viewportSize()!;
  const shot = await page.screenshot({ clip: clip ?? { x: 0, y: height * 0.12, width, height: height * 0.76 } });
  const { data } = await sharp(shot).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0, white = 0;
  for (const v of data) { sum += v; if (v >= 254) white++; }
  expect(data.length).toBeGreaterThan(0);
  return { mean: sum / data.length, white: white / data.length };
}

/** The colour of a part of the picture: how much redder than blue it is on average, and how much of it is clearly red and clearly cyan. */
export async function tint(page: Page, from = 0.12) {
  const { width, height } = page.viewportSize()!;
  const { data } = await sharp(await page.screenshot({ clip: { x: 0, y: height * from, width, height: height * (0.88 - from) } })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let warm = 0, red = 0, cyan = 0;
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    warm += r - b;
    if (r > 60 && r > 1.6 * Math.max(g, b)) red++;
    if (b > 60 && g > 50 && Math.min(g, b) > 1.35 * r) cyan++;
  }
  const all = data.length / 3;
  return { warm: warm / all, red: red / all, cyan: cyan / all };
}

/** The brightest quarter of the pixels in a box against the darkest quarter, as WCAG measures contrast.
    Thin letters cover less than that, so `share` can be smaller. */
export async function contrast(page: Page, clip: { x: number; y: number; width: number; height: number }, share = 0.25) {
  const { data } = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const light = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), all: number[] = [];
  for (let i = 0; i < data.length; i += 3) all.push(0.2126 * light(data[i]!) + 0.7152 * light(data[i + 1]!) + 0.0722 * light(data[i + 2]!));
  all.sort((a, b) => a - b);
  const mean = (part: number[]) => part.reduce((a, b) => a + b, 0) / part.length, quarter = Math.floor(all.length * share);
  return (mean(all.slice(-quarter)) + 0.05) / (mean(all.slice(0, quarter)) + 0.05);
}

/** The same measurements the building makes, in this browser's own fonts, but only for these lines. */
export const measureIn = async (page: Page, { lines, text = [] }: NonNullable<SceneDef["headline"]>): Promise<Measure> => {
  const wanted = [...lines.map((line) => [line.toUpperCase(), fontOf(PAINTED, 100)]), ...text.flat().flatMap((block) => block.lines.map((line) => [line, fontOf(TYPED, 100)]))] as [string, string][];
  const found = await page.evaluate(async (all) => {
    const context = document.createElement("canvas").getContext("2d")!;
    return Promise.all(all.map(async ([line, font]) => {
      await document.fonts.load(font, "A");
      context.font = font;
      const { width, actualBoundingBoxLeft: before, actualBoundingBoxRight: after } = context.measureText(line);
      return { width, before, after };
    }));
  }, wanted);
  return (line, alphabet) => {
    const { width, before, after } = found[wanted.findIndex(([w]) => w === line)]!;
    return alphabet === TYPED ? { left: 0, width: width / 100 } : { left: -before / 100, width: (before + after) / 100 };
  };
};

/** Scrolls the page to a place. */
export const scrollToPlace = (page: Page, place: number) =>
  page.evaluate((p) => {
    const sections = document.querySelectorAll<HTMLElement>("[data-scene]"), i = Math.min(sections.length - 1, Math.floor(p)), section = sections[i]!;
    scrollTo(0, section.getBoundingClientRect().top + scrollY + (p - i) * section.offsetHeight);
  }, place);

/** Scrolls there and waits for the camera. */
export async function goTo(page: Page, place: number) {
  await scrollToPlace(page, place);
  await expect.poll(() => page.evaluate((p) => Math.abs(window.building!.state().place - p), place), { timeout: 20_000 }).toBeLessThan(0.005);
}
