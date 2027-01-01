import { describe, expect, it } from "vitest";
import { fitHeadline, layOut } from "../../src/building/headline";
import { SCENES } from "../../src/building/scenes";
import { collateral } from "../../src/building/scenes/collateral";
import { hall } from "../../src/building/scenes/hall";
import { sienna } from "../../src/building/scenes/sienna";
import { solan } from "../../src/building/scenes/solan";
import { PAINTED, TYPED } from "../../src/lib/type";
import { measure } from "./measure";

const ROOMS = SCENES.filter(({ headline }) => headline?.text);

describe("the hall's headline", () => {
  it.each([0.75, 1, 1.6, 16 / 9, 2.37])("fits a window %f times as wide as it is tall, and both lines start at the same place", (aspect) => {
    const [first, second] = layOut(hall.headline!, aspect, measure);
    expect(first!.width / aspect).toBeLessThanOrEqual(0.9001);
    expect(first!.y - first!.size * PAINTED.capital).toBeGreaterThan(0.06);
    expect(second!.y).toBeLessThan(0.94);
    const starts = [first!, second!].map(({ text, x, size }) => x + measure(text, PAINTED).left * size);
    expect(starts[0]).toBeCloseTo(starts[1]!);
    expect(starts[0]! + first!.width / 2).toBeCloseTo(aspect / 2);
  });

  it("still fits when a wider font stands in", () => expect((fitHeadline([5, 3.4], 1.6, hall.headline!).size * 5) / 1.6).toBeLessThanOrEqual(0.8601));
});

it("every project has its own room, with its name on the wall", () => expect(ROOMS).toEqual([sienna, collateral, solan]));

describe.each(ROOMS.flatMap((scene) => [0.75, 1, 1.25, 1.6, 16 / 9, 2.37].map((aspect) => [scene.id, aspect, scene] as const)))("the words in the %s, in a window %f times as wide as it is tall", (_, aspect, { headline }) => {
  const [name, ...text] = layOut(headline!, aspect, measure), left = name!.x + measure(name!.text, PAINTED).left * name!.size;
  const boxes = text.map(({ text, x, y, size, width }) => ({ text, left: x, right: x + width, top: y - size * TYPED.capital, bottom: y + size * 0.22 }));

  it("has the name in capitals, painted, and everything else typed in one size", () => {
    expect(name!.text).toBe(headline!.lines[0]!.toUpperCase());
    expect(name!.alphabet).toBe(PAINTED);
    expect(new Set(text.map(({ alphabet, size }) => `${alphabet.family} ${size}`)).size).toBe(1);
    expect(text[0]!.size).toBeGreaterThan(0.0145);
  });

  it("are all in the window, below the name and no wider than it", () => {
    expect(name!.y - name!.size * PAINTED.capital).toBeGreaterThan(0.03);
    expect(boxes[0]!.left).toBeCloseTo(left);
    for (const box of boxes) {
      expect(box.left, box.text).toBeGreaterThan(left - 1e-6);
      expect(box.right, box.text).toBeLessThan(left + name!.width + 1e-6);
      expect(box.top, box.text).toBeGreaterThan(name!.y + 0.01);
      expect(box.bottom, box.text).toBeLessThan(0.42);
    }
  });

  it("don't touch each other", () => {
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.right + 0.01 < b.left || b.right + 0.01 < a.left || a.bottom < b.top || b.bottom < a.top, `${a.text} / ${b.text}`).toBe(true)));
  });
});

it("a window that's taller than it is wide has bigger words, as long as they fit, and only the description", () => {
  const share = (aspect: number, widest: number) => (fitHeadline([5], aspect, { widest, tallest: 9, middle: 0.3 }).size * 5) / aspect;
  expect(share(1, 0.42)).toBeCloseTo(0.42);
  expect(share(0.75, 0.42)).toBeCloseTo(0.56);
  expect(share(0.75, 0.86)).toBeCloseTo(0.9);
  expect(layOut(sienna.headline!, 0.75, measure).slice(1).map(({ text }) => text)).toEqual(sienna.headline!.text![0]![0]!.lines);
});
