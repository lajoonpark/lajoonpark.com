import { describe, expect, it } from "vitest";
import { holdAt, nearestView, nextOn, type Part, placeOf, sceneAt, scrollFor } from "../../src/building/journey";
import { SCENES } from "../../src/building/scenes";

/** The page at 900 px tall: 600vh, then 700vh. After that comes the page at the end, whose top can't be scrolled past. */
const PARTS: Part[] = [{ top: 0, height: 5400 }, { top: 5400, height: 6300 }];
const BOTTOM = 5400 + 6300;

describe("where you are on the page", () => {
  it("runs from 0 at the top to 2 at the very bottom, without a jump between scenes", () => {
    const at = (y: number) => placeOf(y, PARTS);
    expect([at(0), at(2700), at(5400), at(8550), at(BOTTOM)]).toEqual([0, 0.5, 1, 1.5, 2]);
    let before = -1;
    for (let y = 0; y <= BOTTOM; y += 10) {
      expect(at(y)).toBeGreaterThan(before);
      expect(at(y) - Math.max(0, before)).toBeLessThan(0.002);
      before = at(y);
    }
  });

  it("stays between 0 and 2 when the browser scrolls past an end", () => {
    expect(placeOf(-80, PARTS)).toBe(0);
    expect(placeOf(BOTTOM + 80, PARTS)).toBe(2);
  });

  it("can be turned back into a page position", () => {
    for (const place of [0, 0.3, 1, 1.52, 2]) expect(placeOf(scrollFor(place, PARTS), PARTS)).toBeCloseTo(place, 6);
  });

  it("belongs to one scene", () => {
    expect(sceneAt(0, 2)).toEqual({ scene: 0, progress: 0 });
    expect(sceneAt(0.75, 2)).toEqual({ scene: 0, progress: 0.75 });
    expect(sceneAt(1.25, 2)).toEqual({ scene: 1, progress: 0.25 });
    expect(sceneAt(2, 2)).toEqual({ scene: 1, progress: 1 });
  });
});

describe("waiting for a scene to load", () => {
  it("waits right in front of the opening while the second scene isn't ready", () => {
    expect(holdAt(1.4, [true, false])).toBe(0.99);
    expect(holdAt(2, [true, false])).toBe(0.99);
  });

  it("waits at the first opening on the way with nothing behind it, even when the place itself is ready", () => {
    expect(holdAt(3.4, [true, true, false, true], 0.5)).toBe(1.99);
    expect(holdAt(3.4, [true, true, true, true], 0.5)).toBe(3.4);
    expect(holdAt(0.4, [true, false, true, true], 3.5)).toBe(2.001);
    expect(holdAt(2.2, [true, false, true, true], 2.9)).toBe(2.2);
  });

  it("loads the next room on the way first, or the one you jumped to", () => {
    expect([nextOn(0.5, 0.9), nextOn(0.5, 1.4), nextOn(0.5, 2.4), nextOn(3.5, 1.4)]).toEqual([0, 1, 1, 2]);
    expect([nextOn(0.5, 7.4), nextOn(7.5, 0.4)]).toEqual([7, 0]);
  });

  it("doesn't get in the way otherwise", () => {
    expect(holdAt(0.4, [true, false])).toBe(0.4);
    expect(holdAt(1.4, [true, true])).toBe(1.4);
  });

  it("waits at the start of the second scene while the first isn't ready", () => expect(holdAt(0.4, [false, true])).toBeCloseTo(1.001));
});

it("with less motion, you're always at one of a few views, in order, with some in every scene", () => {
  const seen = new Set<number>();
  for (let place = 0; place <= SCENES.length; place += 0.01) seen.add(nearestView(place, SCENES));
  const views = SCENES.flatMap((scene, i) => scene.views.map((at) => i + at));
  expect([...seen]).toEqual(views);
  expect(views.slice(0, 4)).toEqual([0, 0.771, 1.38, 1.77]);
  expect(new Set(views.map((v) => Math.min(SCENES.length - 1, Math.floor(v)))).size).toBe(SCENES.length);
});

it("with less motion, a view whose scene isn't ready is never chosen", () => {
  expect(nearestView(1.7, SCENES, [true, false])).toBe(0.771);
  expect(nearestView(0, SCENES, [false, true])).toBe(1.38);
});
