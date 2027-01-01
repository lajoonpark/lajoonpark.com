import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { pathAt, poseAt } from "../../src/building/camera";
import { hall } from "../../src/building/scenes/hall";
import type { P3, SceneDef } from "../../src/building/types";

const apart = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("the camera", () => {
  it("passes through every stop, give or take its sway", () => {
    for (const stop of hall.stops) {
      const pose = poseAt(hall, stop.at, 0);
      expect(apart(pose.eye, stop.eye)).toBeLessThan(0.05);
      expect(apart(pose.look, stop.look)).toBeLessThan(1e-9);
    }
  });

  it("stands perfectly still where the headline lines up", () => {
    expect(poseAt(hall, 0, 3)).toEqual(poseAt(hall, 0, 9));
    expect(poseAt(hall, 0, 3).eye).toEqual(hall.stops[0]!.eye);
  });

  it("sways a few centimetres everywhere else", () => {
    const places = Array.from({ length: 60 }, (_, t) => poseAt(hall, 0.5, t).eye);
    const furthest = Math.max(...places.map((p) => apart(p, places[0]!)));
    expect(furthest).toBeGreaterThan(0.02);
    expect(furthest).toBeLessThan(0.1);
  });

  it("turns a quarter turn, so a wall becomes the floor", () => {
    expect(poseAt(hall, 0, 0).up).toEqual([-0, 1, 0]);
    const [x, y, z] = poseAt(hall, 0.7, 0).up;
    expect(x).toBeCloseTo(-1);
    expect(y).toBeCloseTo(0);
    expect(z).toBe(0);
  });

  it("sways sideways and up as you see it, whichever way up you are", () => {
    const { eye, look, up } = poseAt(hall, 0.6, 5), still = pathAt(hall, 0.6), moved = new Vector3(...eye).sub(new Vector3(...still.eye)), ahead = new Vector3(...look).sub(new Vector3(...eye)).normalize();
    expect(moved.length()).toBeGreaterThan(0.01);
    expect(Math.abs(moved.dot(ahead))).toBeLessThan(1e-9);
    expect(new Vector3(...look).sub(new Vector3(...still.look)).distanceTo(moved)).toBeLessThan(1e-9);
    expect(up[0]).toBeCloseTo(-1);
  });
});

describe("scenes that aren't like the others", () => {
  const plain: SceneDef = { ...hall, headline: undefined, stops: [{ at: 0, eye: [0, 0, 0], look: [0, 9, 0], roll: 0, up: [0, 0, 1] }, { at: 1, eye: [0, 0, 0], look: [0, 0, -9], roll: 0 }] };

  it("can start with another way up, and tip over from there", () => {
    expect(poseAt(plain, 0, 0).up).toEqual([0, 0, 1]);
    const [x, y, z] = poseAt(plain, 0.5, 0).up;
    expect([x, y, z]).toEqual([0, expect.closeTo(Math.SQRT1_2), expect.closeTo(Math.SQRT1_2)]);
    expect(poseAt(plain, 1, 0).up).toEqual([expect.closeTo(0), 1, 0]);
  });

  it("sways all the way through without a headline", () => expect(poseAt(plain, 0, 3).eye).not.toEqual(poseAt(plain, 0, 9).eye));
});
