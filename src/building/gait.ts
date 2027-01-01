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
/** The ankle's height above the sole, and the hips' height above the ground over a standing leg, and at rest. */
const ANKLE = 0.07, HIPS = 0.974, AT_REST = 0.982;
/** How far apart the hip joints are, and the lines that the feet land on, from the middle. People put their feet down almost in front of each other. */
const STRIDE = 0.62, HALF_WIDTH = 0.085, HALF_TRACK = 0.045, TOES_OUT = 0.1;
/** How far behind the ankle the heel is, and how far ahead the ball of the foot and the toes are. */
const HEEL = 0.06, BALL = 0.1, TOE = 0.15;
/** For how much of a step, before and after the middle of it, both feet are down. */
const BOTH = 0.1;
/** How far a foot comes off the ground between two steps, and how much more where it goes up or down. And how much of its way it makes early on. */
const LIFT = 0.05, LIFT_MORE = 0.2, EARLY = 0.25;
/** A step as long as this has all of the swing and the roll in it. A shorter one has less. */
const FULL = 0.62;
/** What the body does in every step, in metres. It's a little ahead of its feet. Its weight goes over to the standing leg, and the hip on the other side drops.
    The hips turn with the legs, and the shoulders against them. */
const AHEAD = 0.09, SWAYS = 0.03, DROPS = 0.014, HIPS_TURN = 0.045, SHOULDERS_TURN = 0.045, SHOULDERS_TILT = 0.012;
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
    return { middle, heading, side, foot: middle.clone().addScaledVector(rightOf(forward(heading)), side * HALF_TRACK) };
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

/** How a foot tips while people walk, in degrees with the toes up, and when: in steps since it was right under the body. It lands on its heel, lies flat, and leaves from its toes. */
const TIPS: [number, number][] = [[-0.6, 20], [-0.5, 9], [-0.4, 1], [-0.1, 0], [0.1, 0], [0.25, -5], [0.4, -20], [0.5, -37], [0.6, -55], [0.7, -60], [0.85, -38], [1.05, -6], [1.2, 12], [1.32, 20], [1.4, 20], [1.5, 9]];
function tipAt(t: number): number {
  const i = Math.min(TIPS.length - 3, Math.max(1, TIPS.findLastIndex(([at]) => at <= t))), [a, b, c, d] = [TIPS[i - 1]!, TIPS[i]!, TIPS[i + 1]!, TIPS[i + 2]!];
  if (t <= TIPS[1]![0]) return TIPS[0]![1] + ((t - TIPS[0]![0]) / 0.1) * (TIPS[1]![1] - TIPS[0]![1]);
  const long = c[0] - b[0], u = (t - b[0]) / long, from = ((c[1] - a[1]) / (c[0] - a[0])) * long, to = ((d[1] - b[1]) / (d[0] - b[0])) * long;
  return (u ** 3 - 2 * u * u + u) * from + (1 - u * u * (3 - 2 * u)) * b[1] + u * u * (3 - 2 * u) * c[1] + (u ** 3 - u * u) * to;
}

/** `swing` is how much the arms swing, and `crouch` how far the hips are lower than usual, in metres. The knees bend to match. `rest` is 1 for someone who stands still, with their feet side by side.
    Someone whose legs don't keep time with their way has a `cycle`, how many steps the legs have taken, and `on`, which footprint each of those steps lands on. It can be between two. */
export interface Manner { swing?: number; crouch?: number; rest?: number; cycle?: number; on?: (step: number) => number }

/** How far along its footprints someone is at a time. */
const along = (walk: Walk, clock: number) => (walk.lap ? 1 + lapAt(walk, clock).gone : Math.min(walk.prints.length - 1.5, Math.max(0.5, walk.start + clock * walk.pace)));

export function bodyAt(walk: Walk, clock: number, { swing = 1, crouch = 0, rest = 0, cycle: legsAt, on = (step) => step }: Manner = {}): Body {
  const { toHall, prints, sheer } = walk, last = prints.length - 1, at = along(walk, clock), cycle = legsAt ?? at, i = Math.round(cycle), part = cycle - i;
  const real = (n: number) => prints[Math.min(last, Math.max(0, n))]!;
  /** Where a step lands. Between two footprints, it stays clear of any edge there. */
  const print = (step: number): Print => {
    const spot = on(step), low = Math.floor(spot + 1e-6), between = Math.max(0, spot - low), a = real(low), b = real(low + 1), side = mod(step, 2) ? 1 : -1;
    const middle = a.middle.clone().lerp(b.middle, between), heading = a.heading + (b.heading - a.heading) * between;
    middle.y += Math.abs(b.middle.y - a.middle.y) * 0.25 * Math.min(1, 5 * Math.min(between, 1 - between));
    return { middle, heading, side, foot: middle.clone().addScaledVector(rightOf(forward(heading)), side * HALF_TRACK) };
  };
  const before = print(i - 1), under = print(i), after = print(i + 1);

  // The body glides along its way, whatever its feet do.
  const ground = new Vector3(), near = Math.round(at), off = at - near;
  let heading = 0;
  for (const [{ middle, heading: h }, w] of [[real(near - 1), 0.5 * (0.5 - off) ** 2], [real(near), 0.75 - off ** 2], [real(near + 1), 0.5 * (0.5 + off) ** 2]] as const) {
    ground.addScaledVector(middle, w);
    heading += h * w;
  }
  // On sheer ground it stands up straight on every print, and goes up or down in between.
  if (sheer) ground.y = real(near).middle.y + (real(near + Math.sign(off)).middle.y - real(near).middle.y) * smooth(Math.abs(off));
  const front = forward(heading), right = rightOf(front);
  const long = (a: Print, b: Print) => Math.min(1, Math.hypot(b.middle.x - a.middle.x, b.middle.z - a.middle.z) / FULL) * (1 - rest);
  ground.addScaledVector(front, AHEAD * long(before, after));
  const came = long(before, under), goes = long(under, after), stride = came + (goes - came) * smooth(part + 0.5);

  /** Where a foot is that stands on a print, `t` steps after that was right under the body. It rolls from its heel to its toes. */
  const standing = (where: Print, t: number, lands: number, leaves: number) => {
    const way = forward(where.heading - where.side * TOES_OUT), tip = tipAt(t), roll = (tip * (tip > 0 ? lands : leaves) * Math.PI) / 180;
    const pivot = roll > 0 ? -HEEL : BALL, [c, s] = [Math.cos(roll), Math.sin(roll)];
    // The ankle goes round whichever end of the foot is down.
    return { ankle: where.foot.clone().addScaledVector(way, pivot - pivot * c - ANKLE * s).addScaledVector(UP, ANKLE * c - pivot * s), sole: where.foot, planted: true, way, roll };
  };
  // Up or down a step, it lands flatter.
  const level = (a: Print, b: Print) => Math.max(0, 1 - Math.abs(b.middle.y - a.middle.y) / 0.25);

  // One foot stands. For most of a step the other swings past it, and around the middle of two steps both are down.
  const air = 1 - 2 * BOTH, s = (part + 0.5 - BOTH) / air, stand = standing(under, part, came * level(before, under), goes);
  let other: typeof stand;
  if (s <= 0) other = standing(before, part + 1, came, came);
  else if (s >= 1) other = standing(after, part - 1, goes * level(under, after), goes);
  else {
    // It goes on as fast as it left, and arrives as fast as it will move on the ground, so nothing jerks.
    const lands = goes * level(under, after), up = 0.5 + BOTH, tiny = 0.02, a = standing(before, up, came, came).ankle, b = standing(after, -up, lands, goes).ankle;
    const leaving = a.clone().sub(standing(before, up - tiny, came, came).ankle).multiplyScalar(air / tiny), landing = standing(after, tiny - up, lands, goes).ankle.sub(b).multiplyScalar(air / tiny);
    // A leg swings forward quickly and then reaches.
    const u = s + EARLY * s * (1 - s), moved = u * u * (3 - 2 * u), ankle = a.clone().multiplyScalar(1 - moved).addScaledVector(b, moved).addScaledVector(leaving, (u ** 3 - 2 * u * u + u) / (1 + EARLY)).addScaledVector(landing, (u ** 3 - u * u) / (1 - EARLY));
    const [y0, y1, y2] = [before.foot.y, under.foot.y, after.foot.y];
    // Over sheer ground it goes up before it's over an edge, and only goes down once it's past one.
    if (sheer) {
      const far = Math.hypot(b.x - a.x, b.z - a.z) || 1, gone = Math.hypot(ankle.x - a.x, ankle.z - a.z) / far, rise = (from: number, to: number) => smooth((gone - from) / (to - from));
      ankle.y += -y0 - (y2 - y0) * moved + y0 + (y1 - y0) * (y1 > y0 ? rise(0, 0.3) : rise(0.17, 0.55)) + (y2 - y1) * (y2 > y1 ? rise(0.35, 0.8) : rise(0.68, 1));
    }
    ankle.y += (6.75 * s * (1 - s) ** 2 * LIFT * Math.max(came, goes) + Math.sin(Math.PI * s) ** 2 * (sheer ? 0.03 : Math.abs(y2 - y0) * LIFT_MORE)) * (1 - rest);
    ankle.y += (ground.y + ANKLE - ankle.y) * rest;
    const tip = tipAt(part + 1);
    other = { ankle, sole: ankle.clone().addScaledVector(UP, -ANKLE), planted: rest > 0.999, way: forward(before.heading + (after.heading - before.heading) * moved - before.side * TOES_OUT), roll: (tip * (tip > 0 ? lands : came) * Math.PI) / 180 };
  }
  const [left, rightFoot] = under.side > 0 ? [other, stand] : [stand, other];

  /* The body. All of it goes in waves, once for every two steps, or once a step for what both legs do. Each part comes a little after the one below it, and no two steps are quite the same. */
  const wave = (late: number) => -Math.sin(Math.PI * (cycle - late)), over = (late: number) => -Math.cos(Math.PI * (cycle - late)), own = 1 + 0.07 * Math.sin(cycle * 0.83) + 0.05 * Math.sin(cycle * 0.37 + 2);
  const turned = wave(0.04) * HIPS_TURN * stride, sway = over(0.06) * SWAYS * stride, drop = over(-0.16) * DROPS * stride;
  const hipAt = (side: number) => right.clone().multiplyScalar(side * HALF_WIDTH + sway).addScaledVector(front, -side * turned).addScaledVector(UP, side * drop - 0.02);
  const highest = (ankle: Vector3, side: number) => {
    const hip = hipAt(side), x = ground.x + hip.x - ankle.x, z = ground.z + hip.z - ankle.z;
    return ankle.y + Math.sqrt(Math.max(0, REACH * REACH - x * x - z * z)) - hip.y;
  };
  // Over the standing leg it's as high as that's long. Between two steps it's as low as the leg in front needs to reach the ground, and longer steps need more.
  const step = (Math.hypot(under.middle.x - before.middle.x, under.middle.z - before.middle.z) * (0.5 - part) + Math.hypot(after.middle.x - under.middle.x, after.middle.z - under.middle.z) * (0.5 + part)) * (1 - rest);
  const reach = Math.max(0, (0.5 + BOTH) * step - AHEAD - HIPS_TURN), low = Math.min(HIPS, Math.sqrt(Math.max(0.3, REACH * REACH - reach * reach)) + 0.104), high = HIPS + (AT_REST - HIPS) * (1 - stride);
  const bob = high - ((high - low) / 1.81) * (1 - Math.cos(2 * Math.PI * cycle)) * (sheer ? 0.6 : 1);
  const hips = ground.clone().setY(softMin(ground.y + bob, softMin(highest(left.ankle, -1), highest(rightFoot.ankle, 1)), 0.02) - crouch);
  /** A point of the body: how high above the hips, how far ahead, and how far to the right of the middle. */
  const place = (up: number, ahead: number, aside = 0) => hips.clone().addScaledVector(UP, up).addScaledVector(front, ahead).addScaledVector(right, aside);
  const lean = 0.012 * stride * Math.cos(2 * Math.PI * (cycle - 0.55)), twisted = wave(0.14) * SHOULDERS_TURN * stride * own, tilt = -over(0.04) * SHOULDERS_TILT * stride;
  const chest = place(0.44, 0.02 + 0.02 * stride + lean, sway * 0.8), neck = place(0.57, 0.02 + 0.03 * stride + lean * 1.2, sway * 0.6);

  /** An arm hangs from the shoulder and swings from there. The forearm comes after it, and bends more on the way forward. */
  const armOf = (side: number) => {
    const ahead = (late: number) => wave(late) * side * stride * swing * own, upper = 0.36 * ahead(0.1) - 0.05, lower = upper + 0.2 + 0.17 * stride * swing * (1 + ahead(0.24));
    const shoulder = place(0.475 + side * tilt, 0.01 + 0.02 * stride + lean + side * twisted, side * 0.19 + sway * 0.75);
    const elbow = shoulder.clone().addScaledVector(UP, -UPPER_ARM * Math.cos(upper)).addScaledVector(front, UPPER_ARM * Math.sin(upper)).addScaledVector(right, side * 0.04);
    return { shoulder, elbow, hand: elbow.clone().addScaledVector(UP, -FOREARM * Math.cos(lower)).addScaledVector(front, FOREARM * Math.sin(lower)).addScaledVector(right, side * (-0.02 - 0.03 * Math.max(0, ahead(0.24)))) };
  };
  const legOf = (side: number, { ankle, way, roll }: typeof stand) => {
    const hip = hipAt(side).add(hips), tip = roll - 0.2;
    return { hip, ankle, knee: kneeOf(hip, ankle, front.clone().lerp(way, 0.5)), toe: ankle.clone().addScaledVector(way, TOE * Math.cos(tip)).addScaledVector(UP, TOE * Math.sin(tip)) };
  };
  const [aL, aR, lL, lR] = [armOf(-1), armOf(1), legOf(-1, left), legOf(1, rightFoot)];
  // The head holds still over all of it.
  const crown = place(0.8, 0.04 + 0.03 * stride + lean * 0.5, sway * 0.5);
  hips.addScaledVector(right, sway);
  const joints: Record<Joint, Vector3> = {
    hips, chest, neck, crown,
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
