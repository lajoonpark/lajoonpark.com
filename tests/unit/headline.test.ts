import { describe, expect, it } from "vitest";
import { fitHeadline, placeNames } from "../../src/building/headline";
import { SCENES } from "../../src/building/scenes";
import { collateral } from "../../src/building/scenes/collateral";
import { hall } from "../../src/building/scenes/hall";
import { sienna } from "../../src/building/scenes/sienna";
import { solan } from "../../src/building/scenes/solan";

/** How wide everything that's painted is in Big Shoulders Display 900, in ems. Measured in Chromium. */
const WIDE: Record<string, number> = {
  Lajoon: 2.574, Park: 1.748, Sienna: 2.647, Collateral: 3.736, Solan: 2.144,
  "YouTube Music, inside a": 9.322, "hand-painted 3D record shop.": 11.803, "Unofficial, not affiliated with YouTube or Google.": 19.03,
  "sienna.lajoonpark.com": 8.981, "github.com/lajoonpark/Sienna": 12.149,
  "Chess where the board is a city": 12.386, "and the pieces are giant robots.": 12.568,
  "Email on your iPhone, as letters": 12.386, "over a painted sea.": 7.495, "Coming to the App Store": 9.565,
};
const widthOf = (text: string) => { expect(WIDE, "measure this one too").toHaveProperty([text]); return WIDE[text]!; };
/** How far capitals reach above a line, and tails below it, in ems. */
const ABOVE = 0.8, BELOW = 0.21;
const PAINTED = SCENES.filter(({ headline }) => headline?.names);

describe("the hall's headline", () => {
  const lines = hall.headline!.lines.map(widthOf);
  it.each([1, 1.6, 16 / 9, 2.37])("fits a window %f times as wide as it is tall", (aspect) => {
    const { size, baselines } = fitHeadline(lines, aspect, hall.headline!);
    expect((size * lines[0]!) / aspect).toBeLessThanOrEqual(0.8601);
    const top = baselines[0]! - size * ABOVE, bottom = baselines[1]! + size * BELOW;
    expect(top).toBeGreaterThan(0.06);
    expect(bottom).toBeLessThan(0.94);
  });

  it("still fits when a wider font stands in", () => {
    expect((fitHeadline([5, 3.4], 1.6, hall.headline!).size * 5) / 1.6).toBeLessThanOrEqual(0.8601);
  });

  it("has no small lines under it", () => expect(placeNames(hall, 1.6)).toEqual([]));
});

it("every project has its own room, with its name on the wall", () => expect(PAINTED).toEqual([sienna, collateral, solan]));

describe.each(PAINTED.flatMap((scene) => [1.25, 1.6, 16 / 9, 2.37].map((aspect) => [scene.id, aspect, scene] as const)))("the words in the %s, in a window %f times as wide as it is tall", (_, aspect, scene) => {
  const headline = scene.headline!, { size, baselines } = fitHeadline(headline.lines.map(widthOf), aspect, headline);
  const boxes = placeNames(scene, aspect).map(({ text, x, y, size: tall }) => ({ text, left: x - (widthOf(text) * tall) / 2, right: x + (widthOf(text) * tall) / 2, top: y - tall * ABOVE, bottom: y + tall * BELOW }));

  it("are all in the window, and the small ones are below the name", () => {
    expect(baselines[0]! - size * ABOVE).toBeGreaterThan(0.01);
    for (const { text, left, right, top, bottom } of boxes) {
      expect(left, text).toBeGreaterThan(0.01);
      expect(right, text).toBeLessThan(aspect - 0.01);
      expect(top, text).toBeGreaterThan(baselines.at(-1)!);
      expect(bottom, text).toBeLessThan(0.95);
    }
  });

  it("don't touch each other", () => {
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.right < b.left || b.right < a.left || a.bottom < b.top + 0.006 || b.bottom < a.top + 0.006, `${a.text} / ${b.text}`).toBe(true)));
  });
});

it("a window that's taller than it is wide has bigger words, as long as they fit", () => {
  const share = (aspect: number, widest: number) => (fitHeadline([5], aspect, { widest, tallest: 9, middle: 0.3 }).size * 5) / aspect;
  expect(share(1, 0.42)).toBeCloseTo(0.42);
  expect(share(0.75, 0.42)).toBeCloseTo(0.56);
  expect(share(0.75, 0.86)).toBeCloseTo(0.9);
});
