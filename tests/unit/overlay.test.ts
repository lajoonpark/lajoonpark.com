import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { aim, fieldOfView, poseAt } from "../../src/building/camera";
import { frame, spotsIn } from "../../src/building/overlay";
import { SCENES } from "../../src/building/scenes";
import { sienna } from "../../src/building/scenes/sienna";
import type { SceneDef } from "../../src/building/types";
import { measure } from "./measure";

function boxes(def: SceneDef, progress: number, [width, height]: readonly [number, number]) {
  const camera = new PerspectiveCamera(fieldOfView(width / height), width / height, 0.05, 200);
  aim(camera, poseAt(def, progress, 0));
  camera.updateProjectionMatrix();
  return new Map(spotsIn(def, width / height, measure).map((spot) => [spot.link, frame(spot, progress, camera, width, height)]));
}

describe.each([[1440, 900], [2560, 1080], [1100, 1000], [1000, 700], [1200, 1200]] as const)("links over the building, in a window of %i x %i", (...window) => {
  const [, height] = window;

  it("both of Sienna's can be pressed where the headline lines up, and not from further on", () => {
    const at = sienna.headline!.at, all = boxes(sienna, at, window), later = boxes(sienna, at + 0.16, window);
    for (const link of ["sienna", "sienna-code"] as const) {
      const box = all.get(link)!;
      expect(box.width, link).toBeGreaterThan(60);
      expect(box.top + box.height, link).toBeLessThan(height * 0.97);
      expect(later.get(link), link).toBeUndefined();
    }
  });
});

it("a window that's too tall for them has none, and they're on the last page", () => expect([...boxes(sienna, sienna.headline!.at, [900, 1200])]).toEqual([]));

it("nothing behind you can be pressed", () => {
  const camera = new PerspectiveCamera(52, 1.6, 0.05, 200);
  const pose = poseAt(sienna, 0.38, 0), [spot] = spotsIn(sienna, 1.6, measure), { eye, look } = pose;
  aim(camera, pose);
  expect(frame(spot!, 0.38, camera, 1440, 900)).toBeDefined();
  aim(camera, { ...pose, look: [2 * eye[0] - look[0], 2 * eye[1] - look[1], 2 * eye[2] - look[2]] });
  expect(frame(spot!, 0.38, camera, 1440, 900)).toBeUndefined();
});

it("each link is in only one place", () => {
  const all = SCENES.flatMap((def) => spotsIn(def, 1.6, measure).map(({ link }) => link));
  expect(all.sort()).toEqual([...new Set(all)].sort());
});

it("only what can be opened today is a link", () => {
  expect(SCENES.flatMap((def) => spotsIn(def, 1.6, measure).map(({ link }) => link))).toEqual(["sienna", "sienna-code"]);
});
