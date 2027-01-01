import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { aim, fieldOfView, poseAt } from "../../src/building/camera";
import { createLeader } from "../../src/building/leader";
import { SCENES } from "../../src/building/scenes";
import { type Travel, travel } from "../../src/building/scroll";

const last = SCENES.length - 1, STEP = 0.005;
/** The figure as it is at one place of the scroll, in the coordinates of the scene that you're in. */
function seen(leader: ReturnType<typeof createLeader>, place: number, clock = 0, dt = 0) {
  leader.step(place, clock, dt);
  const scene = Math.min(last, Math.floor(place));
  return { ...leader.seenFrom(scene), scene, pose: poseAt(SCENES[scene]!, place - scene, 0) };
}
const places = Array.from({ length: Math.round((last + 0.9) / STEP) }, (_, i) => i * STEP);

describe("the figure", () => {
  const leader = createLeader(SCENES);

  it.each([1.2, 1.6, 2.2])("is ahead of you and in the window the whole way, when that's %f times as wide as it is tall", (aspect) => {
    const camera = new PerspectiveCamera(fieldOfView(aspect), aspect, 0.08, 120), missing: string[] = [];
    for (const place of places) {
      const { body, pose } = seen(leader, place);
      aim(camera, pose);
      const { x, y, z } = body.joints.chest.clone().project(camera), far = body.joints.chest.distanceTo(new Vector3(...pose.eye));
      if (z > 1 || Math.abs(x) > 0.97 || Math.abs(y) > 0.97 || far < 3.5 || far > 45) missing.push(`${place.toFixed(3)}: ${x.toFixed(2)}, ${y.toFixed(2)}, ${far.toFixed(1)} m`);
    }
    expect(missing).toEqual([]);
  });

  it("goes on from one scene into the next without a jump, on foot or by boat", () => {
    let before = seen(leader, 0).body.ground.applyMatrix4(leader.from[0]!);
    for (const place of places.slice(1)) {
      const { body, scene } = seen(leader, place), at = body.ground.clone().applyMatrix4(leader.from[scene]!);
      expect(at.distanceTo(before), `at ${place.toFixed(3)}`).toBeLessThan(1.6);
      before = at;
    }
  });

  it("only ever goes forwards", () => {
    let before = -1;
    for (const place of places) {
      const { which, step } = leader.target(place), now = which * 1e4 + step;
      expect(now, `at ${place.toFixed(3)}`).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });

  it("stands in the boat while that sails, and nowhere else", () => {
    const sailing = places.filter((place) => leader.target(place).sailing);
    expect([sailing[0], sailing.at(-1)]).toEqual([expect.closeTo(3.2, 1), expect.closeTo(4.37, 1)]);
    for (const place of sailing) {
      const { body, boat } = seen(leader, place, 7), on = body.ground.clone().applyMatrix4(boat!.clone().invert());
      expect(Math.abs(on.x)).toBeLessThan(0.3);
      expect(on.y).toBeCloseTo(0.95, 1);
      expect(on.z).toBeCloseTo(2.1, 0);
    }
  });

  it("always has one foot where it is, and catches up with you step by step", () => {
    const walker = createLeader(SCENES);
    let place = 0.45, clock = 0, before = seen(walker, place).body.feet;
    for (let i = 0; i < 420; i++) {
      const { feet } = seen(walker, (place += i < 240 ? 0.00015 : 0), (clock += 1 / 60), 1 / 60).body;
      expect(feet.filter(({ planted }) => planted).length).toBeGreaterThan(0);
      feet.forEach((foot, k) => { if (foot.planted && before[k]!.planted) expect(foot.at.distanceTo(before[k]!.at)).toBeLessThan(0.002); });
      before = feet;
    }
    // Once you stop, so does it, with its feet side by side.
    const [a, b] = before;
    expect(a.planted && b.planted).toBe(true);
    expect(a.at.distanceTo(b.at)).toBeLessThan(0.35);
  });

  it.each([0.04, 0.1, 0.25])("never runs, when you scroll %f of a scene a second", (pace) => {
    const walker = createLeader(SCENES);
    let view: Travel = { at: 1, speed: 0, light: 1 }, goal = 1, landed = 0, clock = 0, before = seen(walker, 1).body.feet;
    for (; clock < 6; clock += 1 / 60) {
      goal += pace / 60;
      view = travel(view, { goal, scene: Math.floor(goal), to: goal, has: () => true }, 1 / 60);
      const { feet } = seen(walker, view.at, clock, 1 / 60).body;
      landed += feet.filter(({ planted }, k) => planted && !before[k]!.planted).length;
      before = feet;
    }
    expect(landed / clock).toBeGreaterThan(1);
    expect(landed / clock).toBeLessThan(2.3);
  });
});
