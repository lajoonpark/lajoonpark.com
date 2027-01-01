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
const ANKLE = 0.07, HIPS = 0.98;
const STRIDE = 0.62, HALF_WIDTH = 0.085;
/** How far behind the ankle the heel is, and how far ahead the ball of the foot and the toes are. */
const HEEL = 0.06, BALL = 0.1, TOE = 0.15;
/** For how much of a step, before and after the middle of it, both feet are down. */
const BOTH = 0.1;
/** A foot lands on its heel with the toes up this far, and leaves from its ball with the heel up this far, in radians. */
const LANDS = 0.32, LEAVES = 0.68;
/** How far a foot comes off the ground between two steps, and how much more where it goes up or down. */
const LIFT = 0.045, LIFT_MORE = 0.2;
/** A step as long as this has all of the swing and the roll in it. A shorter one has less. */
const FULL = 0.6;
/** How far the hips turn with the legs, and the shoulders against them, in metres at each side. */
const HIPS_TURN = 0.035, SHOULDERS_TURN = 0.04;
const UPPER_ARM = 0.275, FOREARM = 0.25;

/** One footprint. `middle` is the ground under the body, and `side` is 1 for the right foot. */
interface Print { foot: Vector3; middle: Vector3; heading: number; side: 1 | -1 }

/** A row of footprints, and how many of them are taken in a second. With a `lap`, it goes that many steps and starts again from the beginning, somewhere out of sight.
    `times` is when it's over each of its steps, for someone who takes longer over some than others. */
export interface Walk { toHall: Matrix4; prints: Print[]; start: number; pace: number; lap?: number; sheer?: boolean; times?: number[] }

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
  const prints = plant(feet.map(({ x, y }) => ({ middle: new Vector3(x, y, 0), heading: Math.PI / 2 }))), lap = prints.length - 3, times = [0];
  // A high step takes longer, up or down.
  for (let i = 1; i <= lap; i++) times.push(times[i - 1]! + 1 + SLOWER * Math.abs(feet[i + 1]!.y - feet[i]!.y));
  return { toHall: new Matrix4(), prints, start: start * times[lap]!, pace: 1.6, lap, sheer: true, times };
}
/** How much longer a step takes for every metre that it goes up or down. */
const SLOWER = 1.1;
/** How far on someone who goes over and over is: how many steps since they started, and how many are left. */
export function lapAt({ start, pace, lap = 1, times }: Walk, clock: number) {
  let gone = mod(start + clock * pace, times ? times[lap]! : lap);
  if (times) {
    // From one step to the next, without a jolt where one takes longer.
    const i = Math.min(lap - 1, times.findLastIndex((t) => t <= gone)), long = times[i + 1]! - times[i]!, t = (gone - times[i]!) / long;
    const speed = (k: number) => (k <= 0 || k >= lap ? 1 : 2 / (times[k + 1]! - times[k - 1]!)) * long;
    gone = i + (t ** 3 - 2 * t * t + t) * speed(i) + t * t * (3 - 2 * t) + (t ** 3 - t * t) * speed(i + 1);
  }
  return { gone, left: lap - gone };
}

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

/** How far a foot has rolled, in radians, `t` steps after it was right under the body: toes up when it lands, flat, then the heel comes up. */
function rollAt(t: number, lands: number, leaves: number): number {
  const landed = -0.5 - BOTH, left = 0.5 + BOTH;
  if (t < left && t > landed) return lands * (1 - smooth((t - landed) / 0.22)) - leaves * smooth((t - 0.16) / (left - 0.16)) ** 1.4;
  // In the air, from how it left to how it lands.
  const air = (t - left) / (1 - 2 * BOTH);
  return -leaves + leaves * smooth(air / 0.55) + lands * smooth((air - 0.5) / 0.45);
}
/** From 0 to 1, for a foot in the air. It's already on its way when it leaves, and nearly still when it lands. */
const through = (s: number) => 0.55 * (s ** 3 - 2 * s * s + s) + s * s * (3 - 2 * s) + 0.25 * (s ** 3 - s * s);

/** `swing` is how much the arms swing, and `crouch` how far the hips are lower than usual, in metres. The knees bend to match.
    `slip` is how many steps the ground has gone by without a step being taken, and `rest` is 1 for someone who stands still, with their feet side by side. */
export interface Manner { swing?: number; crouch?: number; slip?: number; rest?: number }

export function bodyAt(walk: Walk, clock: number, { swing = 1, crouch = 0, slip = 0, rest = 0 }: Manner = {}): Body {
  const { toHall, prints, start, pace, lap, sheer } = walk, last = prints.length - 1, at = lap ? 1 + lapAt(walk, clock).gone : Math.min(last - 0.5, Math.max(0.5, start + clock * pace)), cycle = at - slip, i = Math.round(cycle), part = cycle - i;
  /** The footprint for one step. Once some have been skipped, it can be between two of the real ones, and then it stays clear of the edges there. */
  const print = (k: number): Print => {
    const real = (n: number) => prints[Math.min(last, Math.max(0, n))]!, on = k + slip, low = Math.floor(on + 1e-6), between = on - low;
    const a = real(low), b = real(low + 1), side = (mod(k, 2) ? 1 : -1) as 1 | -1;
    if (between < 1e-5 && a.side === side) return a;
    const middle = a.middle.clone().lerp(b.middle, between), heading = a.heading + (b.heading - a.heading) * between;
    middle.y += Math.abs(b.middle.y - a.middle.y) * 0.25 * Math.min(1, 5 * Math.min(between, 1 - between));
    return { middle, heading, side, foot: middle.clone().addScaledVector(rightOf(forward(heading)), side * HALF_WIDTH) };
  };
  const before = print(i - 1), under = print(i), after = print(i + 1), next = print(i + 2), earlier = print(i - 2);

  // The body glides through its last, present and next footprints.
  const ground = new Vector3();
  let heading = 0;
  for (const [{ middle, heading: h }, w] of [[before, 0.5 * (0.5 - part) ** 2], [under, 0.75 - part ** 2], [after, 0.5 * (0.5 + part) ** 2]] as const) {
    ground.addScaledVector(middle, w);
    heading += h * w;
  }
  // On sheer ground it stands up straight on every print, and goes up or down in between.
  if (sheer) ground.y = under.middle.y + ((part < 0 ? before : after).middle.y - under.middle.y) * smooth(Math.abs(part));
  const front = forward(heading), right = rightOf(front);
  const long = (a: Print, b: Print) => Math.min(1, Math.hypot(b.middle.x - a.middle.x, b.middle.z - a.middle.z) / FULL) * (1 - rest);

  /** Where a foot is that stands on a print, `t` steps after that was right under the body. It rolls from its heel to its ball. */
  const standing = (on: Print, t: number, from: Print, to: Print) => {
    // Up or down a step, it lands flatter.
    const way = forward(on.heading), level = Math.max(0, 1 - Math.abs(on.middle.y - from.middle.y) / 0.25), roll = rollAt(t, LANDS * level * long(from, on), LEAVES * long(on, to));
    const pivot = roll > 0 ? -HEEL : BALL, [c, s] = [Math.cos(roll), Math.sin(roll)];
    // The ankle goes round whichever end of the foot is down.
    return { ankle: on.foot.clone().addScaledVector(way, pivot - pivot * c - ANKLE * s).addScaledVector(UP, ANKLE * c - pivot * s), sole: on.foot, planted: true, way, roll };
  };

  // One foot stands. For most of a step the other swings past it, and around the middle of two steps both are down.
  const s = (part + 0.5 - BOTH) / (1 - 2 * BOTH), stand = standing(under, part, before, after);
  let other: typeof stand;
  if (s <= 0) other = standing(before, part + 1, earlier, under);
  else if (s >= 1) other = standing(after, part - 1, under, next);
  else {
    const a = standing(before, 0.5 + BOTH - 1e-9, earlier, under), b = standing(after, -0.5 - BOTH + 1e-9, under, next), moved = through(s), ankle = a.ankle.clone().lerp(b.ankle, moved);
    const [y0, y1, y2] = [before.foot.y, under.foot.y, after.foot.y], rises = Math.abs(y2 - y0);
    // Over sheer ground it goes up before it's over an edge, and only goes down once it's past one.
    if (sheer) {
      const flat = a.ankle.y - y0 + (b.ankle.y - y2 - a.ankle.y + y0) * moved, up = (from: number, to: number) => smooth((moved - from) / (to - from));
      ankle.y = flat + y0 + (y1 - y0) * (y1 > y0 ? up(0, 0.3) : up(0.17, 0.55)) + (y2 - y1) * (y2 > y1 ? up(0.35, 0.8) : up(0.68, 1));
    }
    ankle.y += Math.sin(Math.PI * s) * (LIFT * Math.max(long(before, under), long(under, after)) + (sheer ? 0 : rises * LIFT_MORE)) * (1 - rest);
    if (rest) ankle.y += (ground.y + ANKLE - ankle.y) * rest;
    const roll = rollAt(part + 1, LANDS * Math.max(0, 1 - Math.abs(y2 - y1) / 0.25) * long(under, after), LEAVES * long(before, under));
    other = { ankle, sole: ankle.clone().addScaledVector(UP, -ANKLE), planted: rest > 0.999, way: forward(before.heading + (after.heading - before.heading) * moved), roll };
  }
  const [left, rightFoot] = under.side > 0 ? [other, stand] : [stand, other];

  // The hips turn with the legs, and the shoulders and arms against them.
  const legs = Math.sin(Math.PI * part) * under.side * (part < 0 ? long(before, under) : long(under, after)), arm = legs * swing;
  const hipAt = (side: number) => right.clone().multiplyScalar(side * HALF_WIDTH).addScaledVector(front, -side * legs * HIPS_TURN);
  const highest = (ankle: Vector3, side: number) => {
    const hip = hipAt(side).add(ground);
    return ankle.y + Math.sqrt(Math.max(0, REACH * REACH - (hip.x - ankle.x) ** 2 - (hip.z - ankle.z) ** 2)) + 0.02;
  };
  const hips = ground.clone().setY(softMin(ground.y + HIPS, softMin(highest(left.ankle, -1), highest(rightFoot.ankle, 1))) - crouch);
  const place = (up: number, ahead: number, aside = 0) => hips.clone().addScaledVector(UP, up).addScaledVector(front, ahead).addScaledVector(right, aside);

  /** An arm hangs from the shoulder and swings from there. The elbow bends more on the way forward. */
  const armOf = (side: number) => {
    const ahead = arm * side, upper = 0.38 * ahead - 0.04, lower = upper + 0.24 + 0.2 * ahead * swing, shoulder = place(0.47, 0.02 + ahead * SHOULDERS_TURN, side * 0.2);
    const elbow = shoulder.clone().addScaledVector(UP, -UPPER_ARM * Math.cos(upper)).addScaledVector(front, UPPER_ARM * Math.sin(upper)).addScaledVector(right, side * 0.035);
    return { shoulder, elbow, hand: elbow.clone().addScaledVector(UP, -FOREARM * Math.cos(lower)).addScaledVector(front, FOREARM * Math.sin(lower)).addScaledVector(right, side * -0.015) };
  };
  const legOf = (side: number, { ankle, way, roll }: typeof stand) => {
    const hip = hipAt(side).add(hips).addScaledVector(UP, -0.02), tip = roll - 0.2;
    return { hip, ankle, knee: kneeOf(hip, ankle, front), toe: ankle.clone().addScaledVector(way, TOE * Math.cos(tip)).addScaledVector(UP, TOE * Math.sin(tip)) };
  };
  const [aL, aR, lL, lR] = [armOf(-1), armOf(1), legOf(-1, left), legOf(1, rightFoot)];
  const joints: Record<Joint, Vector3> = {
    hips, chest: place(0.44, 0.03), neck: place(0.57, 0.04), crown: place(0.8, 0.06),
    shoulderL: aL.shoulder, elbowL: aL.elbow, handL: aL.hand, shoulderR: aR.shoulder, elbowR: aR.elbow, handR: aR.hand,
    hipL: lL.hip, kneeL: lL.knee, ankleL: lL.ankle, toeL: lL.toe, hipR: lR.hip, kneeR: lR.knee, ankleR: lR.ankle, toeR: lR.toe,
  };

  const foot = ({ sole, planted }: typeof stand): Foot => ({ at: sole.clone().applyMatrix4(toHall), planted });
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
