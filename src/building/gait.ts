/* How the figure walks. Each foot stays exactly where it lands, and the legs are worked out to reach it.
   Everything follows from the clock alone, so any moment can be drawn without playing up to it. */
import { Matrix4, Vector3 } from "three";
import { RUN } from "./kit";
import type { Twist } from "./types";

type Limb = "shoulder" | "elbow" | "hand" | "hip" | "knee" | "ankle" | "toe";
export type Joint = "hips" | "chest" | "neck" | "crown" | `${Limb}${"L" | "R"}`;

/** Hip to ankle, in metres. The hips never rise past what the lower foot can reach. */
export const LEG = 0.9;
const REACH = LEG - 0.004;
/** The ankle's height above the sole, and the hips' height above the ground. */
const ANKLE = 0.07, HIPS = 0.95;
const STRIDE = 0.62, HALF_WIDTH = 0.085;

/** One footprint. `middle` is the ground under the body, and `side` is 1 for the right foot. */
interface Print { foot: Vector3; middle: Vector3; heading: number; side: 1 | -1 }

/** A row of footprints, and how many of them are taken in a second. With a `lap`, it goes that many steps and starts again from the beginning, somewhere out of sight. */
export interface Walk { toHall: Matrix4; prints: Print[]; start: number; pace: number; lap?: number; sheer?: boolean }

export interface Foot { at: Vector3; planted: boolean }
export interface Body {
  /** Left, then right. */
  feet: [Foot, Foot];
  joints: Record<Joint, Vector3>;
  up: Vector3;
  right: Vector3;
  /** The ground under the body. */
  ground: Vector3;
}

const UP = new Vector3(0, 1, 0);
const forward = (heading: number) => new Vector3(Math.sin(heading), 0, Math.cos(heading));
const rightOf = (f: Vector3) => new Vector3(-f.z, 0, f.x);
const mod = (i: number, n: number) => ((i % n) + n) % n;

/** Where a foot goes: the ground under the body, which way it faces, and how far along the way that is. */
export interface Step { middle: Vector3; heading: number; gone: number }

/** Where the feet go along a line of points: one step for so many `treads`, each `run` deep, and `stride` metres on the flat. */
export function steps(points: readonly Vector3[], { stride = STRIDE, run = RUN, treads = 1 } = {}): Step[] {
  const out: Step[] = [];
  let before = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!, b = points[i + 1]!, rise = b.y - a.y, length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.01) continue;
    const heading = Math.atan2(b.x - a.x, b.z - a.z), stairs = Math.abs(rise) > 0.2, count = Math.max(1, Math.round(length / (stairs ? run * treads : stride)));
    // The middle of the tread it lands on: the last of those it climbs, or the first of those it goes down.
    const on = !stairs ? 0.5 : rise > 0 ? 1 - 0.5 / treads : 0.5 / treads;
    for (let k = 0; k < count; k++) {
      const middle = a.clone().lerp(b, (k + on) / count);
      if (stairs) middle.y = a.y + (rise * (rise > 0 ? k + 1 : k)) / count;
      out.push({ middle, heading, gone: before + (length * (k + on)) / count });
    }
    before += length;
  }
  return out;
}

/** Puts a left or right foot down at each step. */
export function plant(all: Pick<Step, "middle" | "heading">[]): Print[] {
  // Always turn the short way, so headings can be blended.
  let heading = all[0]!.heading;
  return all.map(({ middle, heading: to }, i): Print => {
    const side = i % 2 ? 1 : -1;
    heading += mod(to - heading + Math.PI, Math.PI * 2) - Math.PI;
    return { middle, heading, side, foot: middle.clone().addScaledVector(rightOf(forward(heading)), side * HALF_WIDTH) };
  });
}

/** One way over ground that's nothing like a stair, over and over: along x, with a foot on each of these points. It starts at the second and ends at the last but one. */
export function createClimb(feet: { x: number; y: number }[], start: number): Walk {
  const prints = plant(feet.map(({ x, y }) => ({ middle: new Vector3(x, y, 0), heading: Math.PI / 2 }))), lap = prints.length - 3;
  return { toHall: new Matrix4(), prints, start: start * lap, pace: 1.6, lap, sheer: true };
}
/** How far on someone who goes over and over is: how many steps since they started, and how many are left. */
export function lapAt({ start, pace, lap = 1 }: Walk, clock: number) {
  const gone = mod(start + clock * pace, lap);
  return { gone, left: lap - gone };
}

/** Where the ground can be sheer, a foot goes up in the first part of a step and down in the last, each this much of it. In between, it's over the edge. */
const OVER = 0.3;
const smooth = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** The lower of two heights, rounded off where they meet. Never above either. */
const softMin = (a: number, b: number, k = 0.03) => Math.min(a, b) - (Math.max(k - Math.abs(a - b), 0) / k) ** 2 * k * 0.25;

/** Two bones of equal length from hip to ankle, bending towards `front`. */
function kneeOf(hip: Vector3, ankle: Vector3, front: Vector3): Vector3 {
  const down = ankle.clone().sub(hip), length = down.length();
  down.divideScalar(length);
  const bend = front.clone().addScaledVector(down, -front.dot(down)).normalize();
  return hip.clone().addScaledVector(down, length / 2).addScaledVector(bend, Math.sqrt(Math.max(0, (LEG * LEG - length * length) / 4)));
}

/** `swing` is how much the arms swing, and `crouch` how far the hips are lower than usual, in metres. The knees bend to match. */
export function bodyAt({ toHall, prints, start, pace, lap, sheer }: Walk, clock: number, swing = 1, crouch = 0): Body {
  const gone = start + clock * pace, last = prints.length - 1, at = lap ? 1 + mod(gone, lap) : Math.min(last - 0.5, Math.max(0.5, gone)), i = Math.round(at), part = at - i;
  const print = (k: number) => prints[Math.min(last, Math.max(0, k))]!, headingOf = (k: number) => print(k).heading;

  // The body glides through its last, present and next footprints.
  const weights = [0.5 * (0.5 - part) ** 2, 0.75 - part ** 2, 0.5 * (0.5 + part) ** 2] as const;
  const ground = new Vector3();
  let heading = 0;
  weights.forEach((w, k) => {
    ground.addScaledVector(print(i + k - 1).middle, w);
    heading += headingOf(i + k - 1) * w;
  });
  const front = forward(heading), right = rightOf(front);

  // One foot is planted. The other swings past it, from the print before to the print after.
  const planted = print(i), from = print(i - 1), to = print(i + 1), s = part + 0.5, eased = s * s * (3 - 2 * s);
  const moving = from.foot.clone().lerp(to.foot, eased);
  if (sheer) {
    const top = Math.max(from.foot.y, planted.foot.y, to.foot.y);
    moving.y = top - (top - from.foot.y) * smooth(1 - eased / OVER) - (top - to.foot.y) * smooth(1 - (1 - eased) / OVER);
  }
  moving.y += Math.sin(Math.PI * s) * (0.07 + Math.abs(to.foot.y - from.foot.y) * 0.35);
  const swingHeading = headingOf(i - 1) + (headingOf(i + 1) - headingOf(i - 1)) * eased;
  const stand = { sole: planted.foot, planted: true, front: forward(headingOf(i)) }, lift = { sole: moving, planted: false, front: forward(swingHeading) };
  const [left, rightFoot] = planted.side > 0 ? [lift, stand] : [stand, lift];
  const ankleL = left.sole.clone().addScaledVector(UP, ANKLE), ankleR = rightFoot.sole.clone().addScaledVector(UP, ANKLE);

  const highest = (ankle: Vector3, side: number) => {
    const x = ground.x + right.x * side * HALF_WIDTH - ankle.x, z = ground.z + right.z * side * HALF_WIDTH - ankle.z;
    return ankle.y + Math.sqrt(Math.max(0, REACH * REACH - x * x - z * z)) + 0.02;
  };
  const hips = ground.clone().setY(softMin(ground.y + HIPS, softMin(highest(ankleL, -1), highest(ankleR, 1))) - crouch);
  const place = (up: number, ahead: number, aside = 0) => hips.clone().addScaledVector(UP, up).addScaledVector(front, ahead).addScaledVector(right, aside);

  // Arms swing against the legs.
  const arm = Math.sin(Math.PI * part) * planted.side * swing;
  const hipL = place(-0.02, 0, -HALF_WIDTH), hipR = place(-0.02, 0, HALF_WIDTH);
  const joints: Record<Joint, Vector3> = {
    hips, chest: place(0.44, 0.035), neck: place(0.57, 0.045), crown: place(0.8, 0.07),
    shoulderL: place(0.47, 0.02, -0.2), elbowL: place(0.2, 0.02 - arm * 0.1, -0.235), handL: place(-0.03, 0.1 - arm * 0.2, -0.22),
    shoulderR: place(0.47, 0.02, 0.2), elbowR: place(0.2, 0.02 + arm * 0.1, 0.235), handR: place(-0.03, 0.1 + arm * 0.2, 0.22),
    hipL, kneeL: kneeOf(hipL, ankleL, front), ankleL, toeL: ankleL.clone().addScaledVector(left.front, 0.15).addScaledVector(UP, -0.03),
    hipR, kneeR: kneeOf(hipR, ankleR, front), ankleR, toeR: ankleR.clone().addScaledVector(rightFoot.front, 0.15).addScaledVector(UP, -0.03),
  };

  const foot = ({ sole, planted: down }: typeof stand): Foot => ({ at: sole.clone().applyMatrix4(toHall), planted: down });
  const feet: [Foot, Foot] = [foot(left), foot(rightFoot)];
  for (const joint of Object.values(joints)) joint.applyMatrix4(toHall);
  return { feet, joints, up: UP.clone().transformDirection(toHall), right: right.transformDirection(toHall), ground: ground.applyMatrix4(toHall) };
}

/** The same body in a place with other coordinates. */
export function carry({ feet, joints, up, right, ground }: Body, m: Matrix4): Body {
  const point = (v: Vector3) => v.clone().applyMatrix4(m), way = (v: Vector3) => v.clone().transformDirection(m);
  return { feet: feet.map(({ at, planted }) => ({ at: point(at), planted })) as [Foot, Foot], joints: Object.fromEntries(Object.entries(joints).map(([name, at]) => [name, point(at)])) as Body["joints"], up: way(up), right: way(right), ground: point(ground) };
}

const AXIS = new Vector3(0, 0, 1);
/** Turns a body with the passage it's walking through. Every point turns by how far in it is, so a planted foot stays where it is. */
export function twist(body: Body, { from, middle, deep, turn, frames }: Twist): Body {
  if (body.ground.z > from) return body;
  // Halfway into a frame, down is exactly that frame's own.
  const angle = ({ z }: Vector3) => turn * Math.min(frames - 1, Math.max(0, (from - z) / deep - 0.5));
  const { feet, joints, up, right, ground } = body, whole = angle(ground);
  for (const direction of [up, right]) direction.applyAxisAngle(AXIS, whole);
  for (const point of [...Object.values(joints), ...feet.map((foot) => foot.at), ground]) {
    point.y -= middle;
    point.applyAxisAngle(AXIS, angle(point)).y += middle;
  }
  return body;
}
