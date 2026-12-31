import { type PerspectiveCamera, Vector3 } from "three";
import { distanceFrom } from "./scroll";
import type { P3, SceneDef, Stop } from "./types";

/** `up` is the camera's up, and `roll` is in quarter turns. */
export interface Pose { eye: P3; look: P3; up: P3; roll: number }

/** Up and down, in degrees. Nearly square windows see more, or the hall would feel like a corridor.
    Taller ones see as far to the sides as a square one, but never so far that everything bends. */
export function fieldOfView(aspect: number) {
  if (aspect >= 1) return aspect > 1.2 ? 52 : 66;
  return Math.min(90, (Math.atan(Math.tan((66 * Math.PI) / 360) / aspect) * 360) / Math.PI);
}

/** Puts a camera where a pose says. */
export function aim(camera: PerspectiveCamera, { eye, look, up }: Pose) {
  camera.position.set(...eye);
  camera.scale.setScalar(1);
  camera.up.set(...up);
  camera.lookAt(...look);
  camera.updateMatrixWorld();
}

/** A smooth curve through the points that never swings past them. `ends` is how steep it is at the first and the last. */
export function curve(xs: number[], ys: number[], x: number, ends: readonly [number, number] = [0, 0]): number {
  const last = xs.length - 1;
  if (x <= xs[0]!) return ys[0]!;
  if (x >= xs[last]!) return ys[last]!;
  let i = 0;
  while (x > xs[i + 1]!) i++;
  const slope = (k: number) => {
    if (k <= 0 || k >= last) return ends[k <= 0 ? 0 : 1];
    if ((ys[k + 1]! - ys[k]!) * (ys[k]! - ys[k - 1]!) <= 0) return 0;
    return (ys[k + 1]! - ys[k - 1]!) / (xs[k + 1]! - xs[k - 1]!);
  };
  const h = xs[i + 1]! - xs[i]!, t = (x - xs[i]!) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i]! + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * ys[i + 1]! + (t3 - t2) * h * slope(i + 1);
}

/** The way up after some quarter turns. */
const upAt = (roll: number): P3 => [-Math.sin((roll * Math.PI) / 2), Math.cos((roll * Math.PI) / 2), 0];

type Path = Pick<SceneDef, "stops" | "pace">;

/** Which way, and how fast, the camera goes at one end of its path. That's straight ahead, in metres a scene. */
function speedAt({ eye, look }: Stop, pace = 0): P3 {
  const way = look.map((v, i) => v - eye[i]!), long = Math.hypot(...way);
  return way.map((v) => (v / long) * pace) as unknown as P3;
}

/** Where the camera is and what it looks at, `progress` of the way through the scene. */
export function pathAt({ stops, pace }: Path, progress: number): Omit<Pose, "up"> & { up: P3 } {
  const xs = stops.map((s) => s.at), along = (pick: (s: Stop) => number, ends?: readonly [number, number]) => curve(xs, stops.map(pick), progress, ends);
  // Whatever you look at moves along with you at both ends, so nothing turns there.
  const enters = speedAt(stops[0]!, pace?.in), leaves = speedAt(stops.at(-1)!, pace?.out);
  const point = (pick: (s: Stop) => P3, moves = true) => [0, 1, 2].map((i) => along((s) => pick(s)[i]!, moves ? [enters[i]!, leaves[i]!] : undefined)) as unknown as P3;
  const roll = along((s) => s.roll);
  return { eye: point((s) => s.eye), look: point((s) => s.look), roll, up: stops.some((s) => s.up) ? point((s) => s.up ?? upAt(s.roll), false) : upAt(roll) };
}

/** The path, plus a slow sway of a few centimetres that stops where the headline lines up, and in front of a page. */
export function poseAt(scene: SceneDef, progress: number, clock: number): Pose {
  const { eye, look, roll, up } = pathAt(scene, progress), long = Math.hypot(...up), sway = 0.03 * (scene.headline ? distanceFrom(progress, scene.headline.at) : 1) * (scene.way.kind === "page" ? distanceFrom(progress, 1, 0.2) : 1);
  // Sideways and up as you see it, so it goes on just the same in the next scene, whichever way up that is.
  const above = new Vector3(...up).divideScalar(long), ahead = new Vector3(...look).sub(new Vector3(...eye)).normalize(), side = ahead.clone().cross(above).normalize();
  const by = side.clone().multiplyScalar(Math.sin(clock * 0.31) * sway).addScaledVector(side.cross(ahead), Math.sin(clock * 0.43) * sway);
  const moved = ([x, y, z]: P3): P3 => [x + by.x, y + by.y, z + by.z];
  return { eye: moved(eye), look: moved(look), up: above.toArray() as P3, roll };
}
