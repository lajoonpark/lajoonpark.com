import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bodyAt, createClimb, lapAt } from "../../src/building/gait";
import { footing, METRE, WORD } from "../../src/building/walkers";

/** The top of the ink in each of the name's 1528 columns, measured in Chromium: how many columns in a row, and how many columns' width it's up. */
const RUNS: [number, number][] = JSON.parse(readFileSync(new URL("../fixtures/name-tops.json", import.meta.url), "utf8"));
const COLUMNS = 1528, tops = Float32Array.from(RUNS.flatMap(([long, top]) => Array.from({ length: long }, () => top / COLUMNS)));
/** How high the ink is there, in metres. */
const topAt = (x: number) => (tops[Math.round(x * METRE * COLUMNS)] ?? 0) / METRE;

describe("the way over the letters", () => {
  const feet = footing(tops), real = feet.slice(1, -1);

  it("puts every foot on a letter, at the height it has there, never over a gap or down a steep side", () => {
    expect(real.length).toBeGreaterThan(17);
    for (const { x, y } of real) {
      expect(topAt(x)).toBeCloseTo(y, 5);
      for (const reach of [-0.06, 0.06]) expect(Math.abs(topAt(x + reach) - y), `at ${x}`).toBeLessThan(0.1);
    }
  });

  it("goes from the first letter to the last, in steps that legs can take", () => {
    expect(real[0]!.x).toBeLessThan(0.6);
    expect(real.at(-1)!.x).toBeGreaterThan(1 / METRE - 0.6);
    feet.slice(1).forEach(({ x, y }, i) => {
      expect(x - feet[i]!.x).toBeGreaterThan(0.25);
      expect(x - feet[i]!.x).toBeLessThan(1.05);
      expect(Math.abs(y - feet[i]!.y)).toBeLessThan(0.8);
    });
  });

  it("ends with both feet on top of the last letter", () => {
    for (const { x, y } of real.slice(-2)) expect([y, topAt(x)]).toEqual([expect.closeTo(WORD.small / METRE, 1), expect.closeTo(y, 5)]);
  });

  it("climbs onto the j, the P and the k, and never walks into the side of one", () => {
    expect(real.filter(({ y }, i) => i && y > real[i - 1]!.y + 0.4)).toHaveLength(3);
    for (const { x, y } of real) for (const reach of [-0.14, 0.14]) expect(topAt(x + reach) - y, `at ${x}`).toBeLessThan(0.2);
  });
});

it("whoever climbs over them always has a foot on them, and both legs in one piece", () => {
  const walk = createClimb(footing(tops), 0);
  for (let clock = 0; clock < 20; clock += 1 / 60) {
    const { joints, feet } = bodyAt(walk, clock);
    expect(feet.some(({ planted }) => planted)).toBe(true);
    for (const side of ["L", "R"] as const) {
      expect(joints[`hip${side}`].distanceTo(joints[`knee${side}`])).toBeCloseTo(0.45, 1);
      expect(joints[`knee${side}`].distanceTo(joints[`ankle${side}`])).toBeCloseTo(0.45, 1);
    }
  }
});

it("a foot goes up before it goes over the edge of a tall letter, and over the edge before it goes down", () => {
  const walk = createClimb(footing(tops), 0);
  for (let clock = 0; clock < walk.times!.at(-1)! / walk.pace; clock += 1 / 60) for (const { at } of bodyAt(walk, clock).feet)
    if (at.x > 0.1 && at.x < 1 / METRE - 0.1) expect(topAt(at.x) - at.y, `${at.x.toFixed(2)} at ${clock.toFixed(2)}`).toBeLessThan(0.06);
});

it("everyone goes round for ever, and is as far from the end as from the start in between", () => {
  const walk = createClimb(footing(tops), 0.5), { gone, left } = lapAt(walk, 0);
  expect(Math.abs(gone - left)).toBeLessThan(1);
  const later = lapAt(walk, walk.times!.at(-1)! / walk.pace);
  expect(later.gone).toBeCloseTo(gone);
});
