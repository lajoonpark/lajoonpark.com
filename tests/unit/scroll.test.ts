import { describe, expect, it } from "vitest";
import { type Cut, cut, type Drift, follow, pull, type Travel, travel } from "../../src/building/scroll";

const REST: Drift = { at: 0, speed: 0 };

/** Every position the camera passes through on its way to `goal`. */
function run(goal: number, seconds: number, fps: number) {
  const places = [0];
  let d = REST;
  for (let i = 0; i < seconds * fps; i++) places.push((d = follow(d, goal, 1 / fps)).at);
  return places;
}

describe("the camera's weight", () => {
  it.each([30, 60, 120])("is 90%% of the way after about 1.6 s at %i frames a second", (fps) => {
    const seconds = run(0.1, 4, fps).findIndex((at) => at >= 0.09) / fps;
    expect(seconds).toBeGreaterThan(1.5);
    expect(seconds).toBeLessThan(1.65);
  });

  it("never overshoots", () => {
    expect(Math.max(...run(0.1, 10, 60))).toBeLessThanOrEqual(0.1);
    expect(Math.max(...run(1, 10, 60))).toBeLessThanOrEqual(1);
  });

  it("limits a jump from top to bottom to half the path a second", () => {
    const places = run(1, 10, 60);
    const fastest = Math.max(...places.slice(1).map((at, i) => (at - places[i]!) * 60));
    expect(fastest).toBeGreaterThan(0.45);
    expect(fastest).toBeLessThanOrEqual(0.5001);
    expect(places.at(-1)).toBeCloseTo(1, 3);
  });

  it("treats a ten-minute gap as one short step", () => {
    const moving = { at: 0.2, speed: 0.1 };
    expect(follow(moving, 0.6, 600)).toEqual(follow(moving, 0.6, 0.05));
  });
});

describe("the pull of a headline", () => {
  it("holds still at the headline and lets go at the edge", () => {
    expect(pull(0.3, [0.3])).toBe(0.3);
    expect(Math.abs(pull(0.31, [0.3]) - 0.3)).toBeLessThan(0.002);
    expect(pull(0.36, [0.3])).toBeCloseTo(0.36);
    expect(pull(0.5, [0.3])).toBe(0.5);
  });

  it("never goes backwards as you scroll forwards", () => {
    let before = -1;
    for (let i = 0; i <= 1000; i++) {
      const now = pull(i / 1000, [0, 0.3, 0.8]);
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });
});

describe("the cut between views, for people who want less motion", () => {
  it("goes to black, changes view there, and comes back, in 0.4 s", () => {
    let c: Cut = { at: 0, light: 1 };
    const seen: Cut[] = [];
    for (let t = 0; t < 0.4 - 1e-9; t += 0.01) seen.push((c = cut(c, 0.9, 0.01)));
    expect(new Set(seen.map((s) => s.at))).toEqual(new Set([0, 0.9]));
    const change = seen.findIndex((s) => s.at === 0.9);
    expect(seen[change]!.light).toBeCloseTo(0, 5);
    expect(change * 0.01).toBeCloseTo(0.2, 1);
    expect(c).toEqual({ at: 0.9, light: 1 });
  });

  it("stays put when the view is already right", () => expect(cut({ at: 0.9, light: 1 }, 0.9, 0.01)).toEqual({ at: 0.9, light: 1 }));
});

describe("a long jump", () => {
  /** Follows a jump from 0.2 to `goal` and writes down every frame. */
  function jump(goal: number, readyAfter = 0) {
    const frames: Travel[] = [];
    let now: Travel = { at: 0.2, speed: 0, light: 1 };
    for (let i = 0; i < 600; i++) {
      const has = (scene: number) => scene === 0 || i >= readyAfter;
      frames.push((now = travel(now, { goal, scene: Math.floor(goal), to: goal, has }, 1 / 60)));
    }
    return frames;
  }

  it("goes dark, cuts to just before the place, and glides the rest of the way in the light", () => {
    const frames = jump(5.4), cut = frames.findIndex((f, i) => i > 0 && Math.abs(f.at - frames[i - 1]!.at) > 0.5);
    expect(frames[cut - 1]!.light).toBeLessThan(0.05);
    expect(frames[cut]!.light).toBeLessThan(0.05);
    expect(cut / 60).toBeLessThan(0.5);
    expect(frames[cut]!.at).toBeGreaterThan(5.2);
    expect(frames[cut]!.at).toBeLessThan(5.4);
    expect(frames.at(-1)!.at).toBeCloseTo(5.4);
    expect(frames.at(-1)!.light).toBe(1);
    // Only one cut.
    expect(frames.filter((f, i) => i > 0 && Math.abs(f.at - frames[i - 1]!.at) > 0.5)).toHaveLength(1);
  });

  it("waits in the dark until the place is there", () => {
    const frames = jump(5.4, 200);
    expect(frames[150]!.light).toBe(0);
    expect(frames[150]!.at).toBeLessThan(1);
    expect(frames.at(-1)!.at).toBeCloseTo(5.4);
  });

  it("works backwards, and starts inside the scene you asked for", () => {
    let now: Travel = { at: 6.4, speed: 0, light: 1 };
    const seen = new Set<number>();
    for (let i = 0; i < 600; i++) { now = travel(now, { goal: 2, scene: 2, to: 2, has: () => true }, 1 / 60); seen.add(Math.floor(now.at)); }
    expect([...seen]).toEqual([6, 2]);
    expect(now.at).toBeCloseTo(2);
  });

  it("isn't used for anything a flick or two of the wheel can do: that's flown, however many scenes it crosses", () => {
    let now: Travel = { at: 0.2, speed: 0, light: 1 }, fastest = 0;
    for (let i = 0; i < 600; i++) {
      const next = travel(now, { goal: 2.6, scene: 2, to: 2.6, has: () => true }, 1 / 60);
      expect(next.light).toBe(1);
      fastest = Math.max(fastest, (next.at - now.at) * 60);
      now = next;
    }
    expect(now.at).toBeCloseTo(2.6);
    // Behind by that much it hurries, but never so much that it's a blur.
    expect(fastest).toBeGreaterThan(0.8);
    expect(fastest).toBeLessThan(1.1);
  });

  it("doesn't hurry when it's nearly there", () => {
    let now: Travel = { at: 1, speed: 0, light: 1 };
    for (let i = 0; i < 300; i++) {
      const next = travel(now, { goal: 1.5, scene: 1, to: 1.5, has: () => true }, 1 / 60);
      expect((next.at - now.at) * 60).toBeLessThan(0.51);
      now = next;
    }
  });

  it("comes back to light if you change your mind on the way out", () => {
    let now: Travel = { at: 0.2, speed: 0, light: 1 };
    for (let i = 0; i < 10; i++) now = travel(now, { goal: 5, scene: 5, to: 5, has: () => true }, 1 / 60);
    expect(now.light).toBeLessThan(0.8);
    for (let i = 0; i < 60; i++) now = travel(now, { goal: 0.3, scene: 0, to: 0.3, has: () => true }, 1 / 60);
    expect(now.light).toBe(1);
    expect(now.at).toBeLessThan(1);
  });

  it("never draws a scene that isn't there", () => {
    let now: Travel = { at: 0.95, speed: 0.4, light: 1 };
    for (let i = 0; i < 60; i++) {
      now = travel(now, { goal: 4, scene: 4, to: 4, has: (scene) => scene === 0 }, 1 / 60);
      expect(now.at).toBeLessThan(1);
    }
  });

  it("goes through the dark when there's a scene on the way that isn't there, however short the way", () => {
    let now: Travel = { at: 0.95, speed: 0.3, light: 1 };
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      now = travel(now, { goal: 2.1, scene: 2, to: 2.1, has: (scene) => scene !== 1 }, 1 / 60);
      seen.add(Math.floor(now.at));
    }
    expect([...seen]).toEqual([0, 2]);
    expect(now.at).toBeCloseTo(2.1);
    expect(now.light).toBe(1);
  });
});
