/* How the scenes hang together. Each has its own room and its own coordinates, and an opening at its end where the next one shows.
   You go through it, and nothing changes: from then on it's the next room that's drawn, from the same spot. */
import { Matrix4, type PerspectiveCamera, Vector3, Vector4 } from "three";
import { type Pose, poseAt } from "./camera";
import type { P3, SceneDef, Way } from "./types";

/** `into` turns places in one room into places in the next, and `roll` is how many quarter turns that adds.
    `mouth` is the plane of the opening between them, in the next room, facing the way you go. */
export interface Join { into: Matrix4; roll: number; mouth: Vector4 }

/** This close to an opening, in metres, it's all you see. */
export const CLOSE = 0.4;

/** Where a camera would be with this pose. */
function standing({ eye, look, up }: Pose) {
  const at = new Vector3(...eye);
  return new Matrix4().lookAt(at, new Vector3(...look), new Vector3(...up)).setPosition(at);
}

/** The end of one path and the start of the next are the same spot. */
export function joinOf(from: SceneDef, to: SceneDef): Join {
  const [end, start] = [poseAt(from, 1, 0), poseAt(to, 0, 0)], into = standing(start).multiply(standing(end).invert()), { m } = from.way!;
  const facing = new Vector3().setFromMatrixColumn(m, 2).negate().transformDirection(into), at = new Vector3().setFromMatrixPosition(m).applyMatrix4(into);
  return { into, roll: start.roll - end.roll, mouth: new Vector4(...facing, -facing.dot(at)) };
}

/** The same view, in the next room's coordinates. */
export function across({ eye, look, up, roll }: Pose, { into, roll: more }: Omit<Join, "mouth">): Pose {
  const moved = (p: P3) => new Vector3(...p).applyMatrix4(into).toArray() as P3;
  return { eye: moved(eye), look: moved(look), up: new Vector3(...up).transformDirection(into).toArray() as P3, roll: roll + more };
}

/** How far in front of an opening something is. */
export const distanceTo = ({ m }: Way, eye: P3) => new Vector3(...eye).sub(new Vector3().setFromMatrixPosition(m)).dot(new Vector3().setFromMatrixColumn(m, 2));

/** How much of the next scene shows through, from 0 to 1. */
export const openTo = ({ opens }: Way, progress: number) => (opens ? Math.min(1, Math.max(0, (progress - opens[0]) / (opens[1] - opens[0]))) : 1);

/** The part of the window that an opening is in, from the bottom left, or nothing when it isn't in the window. */
export function windowOf({ m, w, h }: Way, camera: PerspectiveCamera) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector3((x! * w) / 2, (y! * h) / 2, 0).applyMatrix4(m).applyMatrix4(camera.matrixWorldInverse));
  const behind = corners.filter(({ z }) => z > -camera.near * 2).length;
  if (behind === 4 && corners.every(({ z }) => z > 0)) return;
  // With a corner beside or behind you, there's no telling where its edges are.
  if (behind) return { x: 0, y: 0, w: 1, h: 1 };
  const seen = corners.map((corner) => corner.applyMatrix4(camera.projectionMatrix)), edge = (v: number) => Math.min(1, Math.max(0, v / 2 + 0.5));
  const xs = seen.map(({ x }) => edge(x)), ys = seen.map(({ y }) => edge(y)), x = Math.min(...xs), y = Math.min(...ys), box = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  return box.w > 0 && box.h > 0 ? box : undefined;
}
