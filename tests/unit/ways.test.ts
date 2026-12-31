import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { aim, fieldOfView, type Pose, poseAt } from "../../src/building/camera";
import { SCENES } from "../../src/building/scenes";
import type { P3 } from "../../src/building/types";
import { across, CLOSE, distanceTo, joinOf, openTo, windowOf } from "../../src/building/ways";

const JOINS = SCENES.slice(0, -1).map((from, i) => ({ name: `${from.id} to ${SCENES[i + 1]!.id}`, from, to: SCENES[i + 1]! }));

const camera = (pose: Pose, aspect = 1.6) => {
  const made = new PerspectiveCamera(fieldOfView(aspect), aspect, 0.08, 120);
  aim(made, pose);
  made.updateProjectionMatrix();
  return made;
};
const placeOf = (m: Matrix4) => { const at = new Vector3(), turn = new Quaternion(); m.decompose(at, turn, new Vector3()); return { at, turn }; };

describe.each(JOINS)("from $name", ({ from, to }) => {
  const join = joinOf(from, to), { way } = from;

  it("you see the same thing the moment before and the moment after", () => {
    const before = placeOf(camera(across(poseAt(from, 1, 7), join)).matrixWorld), after = placeOf(camera(poseAt(to, 0, 7)).matrixWorld);
    expect(before.at.distanceTo(after.at)).toBeLessThan(1e-6);
    expect(before.turn.angleTo(after.turn)).toBeLessThan(1e-5);
  });

  it("nothing jolts: you come out as fast as you went in, and the same way", () => {
    const step = 1e-4, going = (a: Matrix4, b: Matrix4) => { const [p, q] = [placeOf(a), placeOf(b)]; return { speed: q.at.clone().sub(p.at).divideScalar(step), spin: p.turn.angleTo(q.turn) / step }; };
    const before = going(camera(across(poseAt(from, 1 - step, 0), join)).matrixWorld, camera(across(poseAt(from, 1, 0), join)).matrixWorld);
    const after = going(camera(poseAt(to, 0, 0)).matrixWorld, camera(poseAt(to, step, 0)).matrixWorld);
    expect(before.speed.length()).toBeGreaterThan(30);
    expect(before.speed.distanceTo(after.speed)).toBeLessThan(1.5);
    expect(Math.abs(before.spin - after.spin)).toBeLessThan(0.6);
  });

  it("the way out is straight ahead, and you're in it at the very end", () => {
    let last = Infinity;
    for (let at = 0.94; at <= 1.0001; at += 0.005) {
      const away = distanceTo(way, poseAt(from, Math.min(1, at), 0).eye);
      expect(away, `at ${at}`).toBeLessThan(last);
      last = away;
    }
    expect(Math.abs(last)).toBeLessThan(0.02);
  });

  it("when you're close enough to stop drawing this room, the opening fills every shape of window", () => {
    let at = 1;
    while (distanceTo(way, poseAt(from, at, 0).eye) < CLOSE) at -= 1e-4;
    const back = way.m.clone().invert();
    for (const aspect of [0.5, 0.75, 1, 1.21, 1.78, 2.4, 3.6]) {
      const eye = camera(poseAt(from, at, 0), aspect), from_ = new Vector3().setFromMatrixPosition(eye.matrixWorld).applyMatrix4(back);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]] as const) {
        const ray = new Vector3(x, y, 0.5).unproject(eye).applyMatrix4(back).sub(from_), hit = from_.clone().addScaledVector(ray, -from_.z / ray.z);
        expect(ray.z).toBeLessThan(0);
        expect(Math.abs(hit.x), `${aspect}: ${x}, ${y}`).toBeLessThan(way.w / 2);
        expect(Math.abs(hit.y), `${aspect}: ${x}, ${y}`).toBeLessThan(way.h / 2);
      }
    }
    expect(openTo(way, at)).toBe(1);
  });
});

describe("the part of the window that an opening takes up", () => {
  const way = { m: new Matrix4().makeTranslation(0, 0, -10), w: 4, h: 2, kind: "open" } as const, pose = (eye: P3, look: P3): Pose => ({ eye, look, up: [0, 1, 0], roll: 0 });

  it("is smaller from further away", () => {
    const near = windowOf(way, camera(pose([0, 0, -4], [0, 0, -10])))!, far = windowOf(way, camera(pose([0, 0, 10], [0, 0, -10])))!;
    expect(near.w).toBeGreaterThan(far.w * 2);
    expect(near.x + near.w / 2).toBeCloseTo(0.5);
    expect(far.y + far.h / 2).toBeCloseTo(0.5);
  });

  it("is nothing when it's behind you, or off to the side", () => {
    expect(windowOf(way, camera(pose([0, 0, -12], [0, 0, -20])))).toBeUndefined();
    expect(windowOf(way, camera(pose([0, 0, 0], [40, 0, -10])))).toBeUndefined();
  });

  it("is everything when you're nearly in it", () => {
    expect(windowOf(way, camera(pose([0, 0, -9.95], [0, 0, -20])))).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});

it("a moon gives way bit by bit, and an ordinary opening is always open", () => {
  const m = new Matrix4();
  expect(openTo({ m, w: 1, h: 1, kind: "open" }, 0)).toBe(1);
  const moon = { m, w: 1, h: 1, kind: "moon", opens: [0.8, 0.9] } as const;
  expect([0, 0.8, 0.9, 1].map((at) => openTo(moon, at))).toEqual([0, 0, 1, 1]);
  expect(openTo(moon, 0.85)).toBeCloseTo(0.5);
});
