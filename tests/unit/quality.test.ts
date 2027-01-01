import { expect, it } from "vitest";
import { createGovernor, LEVELS } from "../../src/building/quality";

/** Feeds frames of `ms` for `seconds`, and gives back the level at the end. */
function run(governor: ReturnType<typeof createGovernor>, ms: number, seconds: number) {
  let level = 0;
  for (let t = 0; t < seconds * 1000; t += ms) level = governor.feed(ms);
  return level;
}

it("stays at full quality at 60 frames a second", () => expect(run(createGovernor(), 1000 / 60, 60)).toBe(0));

it("ignores one long hiccup of 200 ms", () => {
  const governor = createGovernor();
  run(governor, 1000 / 60, 0.7);
  governor.feed(200);
  expect(run(governor, 1000 / 60, 5)).toBe(0);
});

/** A computer whose frames take `work` ms at full resolution. It can only show one at each of the screen's 60 beats a second. */
function computer(governor: ReturnType<typeof createGovernor>, work: number, seconds: number, beat = 1000 / 60) {
  const seen = [0];
  let level = 0;
  for (let t = 0; t < seconds * 1000;) {
    const { scale, hazeSteps, mirror } = LEVELS[level]!, ms = Math.ceil((work * scale * scale * (0.6 + hazeSteps / 120 + (mirror ? 0.1 : 0))) / beat - 1e-6) * beat;
    t += ms;
    level = governor.feed(ms);
    if (level !== seen.at(-1)) seen.push(level);
  }
  return seen;
}

it("steps down after a second of slow frames, and stays there once that helped", () => {
  const governor = createGovernor();
  expect(run(governor, 30, 0.9)).toBe(0);
  expect(run(governor, 30, 0.3)).toBe(1);
  expect(run(governor, 1000 / 60, 60)).toBe(1);
});

it("goes down only as far as a slow graphics chip needs", () => {
  expect(computer(createGovernor(), 24, 60)).toEqual([0, 1]);
  // One step isn't enough to reach the next beat here, so nothing seems to change until the second.
  expect(computer(createGovernor(), 32, 60)).toEqual([0, 1, 2]);
  expect(computer(createGovernor(), 200, 60).at(-1)).toBe(LEVELS.length - 1);
});

it("goes back to full quality when something else holds the browser at 30 frames a second, such as Low Power Mode", () => {
  const governor = createGovernor();
  expect(computer(governor, 8, 60, 1000 / 30)).toEqual([0, 1, 2, 0]);
  // If it gets slower than that, it's worth another try.
  expect(run(governor, 60, 1.2)).toBe(1);
});

it("doesn't count frames while the window is being resized, or for half a second after", () => {
  const governor = createGovernor();
  for (let t = 0; t < 5000; t += 40) { governor.rest(); expect(governor.feed(40)).toBe(0); }
  expect(run(governor, 40, 0.4)).toBe(0);
  expect(run(governor, 1000 / 60, 10)).toBe(0);
});

it("lowers resolution first, then haze, then reflections", () =>
  expect(LEVELS).toEqual([
    { scale: 1, hazeSteps: 36, mirror: true }, { scale: 0.82, hazeSteps: 36, mirror: true }, { scale: 0.67, hazeSteps: 36, mirror: true },
    { scale: 0.67, hazeSteps: 18, mirror: true }, { scale: 0.55, hazeSteps: 18, mirror: false },
  ]));
