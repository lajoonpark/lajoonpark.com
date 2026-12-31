import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { bodyAt, plant, steps, type Walk } from "../../src/building/gait";
import { createFootsteps, createSteps, heard, landed } from "../../src/building/sound";

/** Straight along x from there, 1.8 steps a second. */
const walkFrom = (x: number, z = 0, long = 40): Walk => ({ toHall: new Matrix4(), prints: plant(steps([new Vector3(x, 0, z), new Vector3(x + long, 0, z)])), start: 0, pace: 1.8 });
const EAR = { at: new Vector3(0, 1.6, 0), right: new Vector3(1, 0, 0) };

describe("footsteps", () => {
  it("are heard once for every foot that comes down, and at the rate the figure walks", () => {
    const walk = walkFrom(0);
    let before = bodyAt(walk, 0), steps = 0;
    for (let clock = 1 / 60; clock < 10; clock += 1 / 60) {
      const now = bodyAt(walk, clock);
      steps += landed(before, now).length;
      before = now;
    }
    expect(Math.abs(steps - 10 * walk.pace)).toBeLessThan(2);
  });

  it("are heard when the same list of bodies is filled in again every frame", () => {
    const walk = walkFrom(0), bodies = [bodyAt(walk, 0)], steps = createSteps();
    let heard = 0;
    for (let clock = 1 / 60; clock < 10; clock += 1 / 60) {
      bodies[0] = bodyAt(walk, clock);
      heard += steps(bodies)[0]!.length;
    }
    expect(Math.abs(heard - 10 * walk.pace)).toBeLessThan(2);
  });

  it("aren't heard while nobody moves", () => {
    const body = bodyAt(walkFrom(0), 2);
    expect(landed(body, body)).toEqual([]);
    expect(landed(undefined, body)).toEqual([]);
  });
});

describe("many of them at once", () => {
  /** Everything that's heard in 8 seconds, with six of them walking past at different distances. */
  function listen(distances: number[]) {
    const walks = distances.map((z, i) => ({ ...walkFrom(-4 - i, -z), start: i / 6 })), footsteps = createFootsteps(), all: { time: number; loud: number }[] = [];
    for (let time = 0; time < 8; time += 1 / 60) for (const { loud } of footsteps(walks.map((w) => bodyAt(w, time)), EAR, time)) all.push({ time, loud });
    return all;
  }

  it("sound like one pair of feet, never like a gallop", () => {
    const all = listen([2, 2.5, 3, 4, 5, 6]), gaps = all.slice(1).map(({ time }, i) => time - all[i]!.time);
    expect(all.length / 8).toBeGreaterThan(0.8);
    expect(all.length / 8).toBeLessThan(2);
    expect(Math.min(...gaps)).toBeGreaterThan(0.4);
  });

  it("can't be heard from the other end of the hall", () => expect(listen([18, 20, 22, 24, 26, 28])).toEqual([]));
});

describe("where a sound comes from", () => {
  it("is quieter further away, and never louder than right beside you", () => {
    const at = (z: number) => heard(new Vector3(0, 0, z), EAR).loud;
    expect(at(-1)).toBeLessThanOrEqual(1);
    expect(at(-3)).toBeLessThan(at(-1));
    expect(at(-12)).toBeLessThan(at(-3) / 3);
  });

  it("is on the side it's on", () => {
    expect(heard(new Vector3(4, 0, -4), EAR).side).toBeGreaterThan(0.4);
    expect(heard(new Vector3(-4, 0, -4), EAR).side).toBeLessThan(-0.4);
    expect(heard(new Vector3(0, 0, -4), EAR).side).toBeCloseTo(0);
  });
});
