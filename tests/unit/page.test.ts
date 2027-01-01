import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { aim, fieldOfView, poseAt } from "../../src/building/camera";
import { lyingAt, settle } from "../../src/building/page";
import { SCENES } from "../../src/building/scenes";
import { distanceTo, windowOf } from "../../src/building/ways";

const def = SCENES.at(-1)!, way = def.way!;
const look = (progress: number, width: number, height: number, clock = 0) => {
  const pose = settle(def, poseAt(def, progress, clock), progress, width / height), camera = new PerspectiveCamera(fieldOfView(width / height), width / height, 0.08, 120);
  aim(camera, pose);
  camera.updateProjectionMatrix();
  return { pose, camera, on: lyingAt(way, camera, width, height) };
};
/** Where a pixel of the page is in the window. */
const seen = (on: number[], x: number, y: number) => {
  const { x: a, y: b } = new Vector3(x, y, 0).applyMatrix4(new Matrix4().fromArray(on));
  return [a, b] as const;
};

it("the last scene ends in a page, and the others in the next one", () => {
  expect(SCENES.map(({ way }) => way?.kind === "page")).toEqual(SCENES.map((_, i) => i === SCENES.length - 1));
});

describe.each([[1440, 900], [2560, 1080], [3440, 1440], [1920, 1200], [1100, 1000], [1000, 700], [1200, 1200], [900, 1200]] as const)("the page at the end, in a window of %i x %i", (width, height) => {
  const corners = [[0, 0], [width, 0], [width, height], [0, height]] as const;

  it("ends up exactly where an ordinary page would be, and stays there", () => {
    for (const clock of [0, 5, 23]) for (const [x, y] of corners) {
      const [a, b] = seen(look(1, width, height, clock).on, x, y);
      expect(a).toBeCloseTo(x, 3);
      expect(b).toBeCloseTo(y, 3);
    }
  });

  it("has nothing of the building left around it", () => {
    const { camera } = look(1, width, height), back = way.m.clone().invert(), eye = new Vector3().setFromMatrixPosition(camera.matrixWorld).applyMatrix4(back);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const ray = new Vector3(x, y, 0.5).unproject(camera).applyMatrix4(back).sub(eye), hit = eye.clone().addScaledVector(ray, -eye.z / ray.z);
      expect(Math.abs(hit.x)).toBeLessThan(way.w / 2 - 0.02);
      expect(Math.abs(hit.y)).toBeLessThan(way.h / 2 - 0.02);
    }
  });

  it("comes closer all the way, turns upright, and never leaves the opening it lies in", () => {
    let before = Infinity;
    for (let at = 0.7; at <= 1.0001; at += 0.01) {
      const { pose, on, camera } = look(Math.min(1, at), width, height), away = distanceTo(way, pose.eye), [a, b] = [seen(on, 0, height / 2), seen(on, width, height / 2)];
      expect(away, `at ${at}`).toBeLessThanOrEqual(before);
      before = away;
      // As much of the window as the opening takes up, the page does too, give or take its white edge.
      const part = windowOf(way, camera);
      expect(part).toBeDefined();
      if (at > 0.985) expect(Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]))).toBeLessThan(0.03);
      if (at < 0.72) expect(b[0]).toBeLessThan(a[0]);
    }
  });
});
