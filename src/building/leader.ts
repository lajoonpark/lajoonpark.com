/* The figure who walks ahead of you. How far it has come follows from the scroll alone: every scene says where on its way the figure is at each moment.
   All those ways are laid end to end here, in one room without walls, so its steps go on from one scene into the next.
   Where there's only water between two of them, it sails. */
import { Matrix4, Vector3 } from "three";
import { curve } from "./camera";
import { type Body, bodyAt, carry, plant, type Step, steps, type Walk } from "./gait";
import { gravity, RUN } from "./kit";
import type { SceneDef } from "./types";
import { joinOf } from "./ways";

/** How much larger than life it is. */
export const SIZE = 1.25;
/** How long its steps are on the flat, and how many treads it takes at a time, in its own measure. */
const STRIDE = { stride: 0.78, run: RUN / SIZE, treads: 2 };
/** How quickly it catches up with where it should be, and how slow it must be going to come to rest, in steps a second. */
const CATCHES_UP = 7, RESTS = 0.2;
/** How it walks at any speed, as people do: slowly, its steps are shorter, not only fewer. It takes this many a second on a walk of its usual steps, and never more or fewer than these.
    When you scroll faster than it can walk, its steps get no longer than this, and the ground goes by under its feet. */
const USUAL = 1.75, FEWEST = 1.1, MOST = 2, LONGEST = 1.12;
/** How quickly it changes its pace, and where a foot in the air is going. */
const ADAPTS = 5, AIMS = 14;
/** How long before the body is over it a foot comes down, and how far from the body it can stay where it is, both in steps. */
const DOWN = 0.6, REACHES = 0.75;
/** How far the boat moves with the water: up and down in metres, and from side to side in radians. */
const HEAVE = 0.07, ROLL = 0.035;

/** Part of its way that it goes on foot: all its footprints, and the moments at which it's so many metres along. */
interface Walked { walk: Walk; gone: number[]; at: number[]; metres: number[] }
interface Sailed { at: number[]; x: number[]; y: number[]; z: number[]; turn: number[] }

const smooth = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
const headingOf = (m: Matrix4) => { const [x, , z] = new Vector3().setFromMatrixColumn(m, 2).negate().toArray(); return Math.atan2(-x!, -z!); };

export function createLeader(scenes: SceneDef[]) {
  /* From each scene's own coordinates to those of the one room. The first scene's floor is the floor there. */
  const from = [gravity(scenes[0]!.route.g).invert()];
  scenes.slice(1).forEach((to, i) => from.push(from[i]!.clone().multiply(joinOf(scenes[i]!, to).into.invert())));
  const into = from.map((m) => m.clone().invert());

  /* The boat's way comes first, because the figure starts to walk again wherever that ends. */
  const boat: Sailed = { at: [], x: [], y: [], z: [], turn: [] };
  scenes.forEach((scene, i) => {
    for (const { at, x, z, turn } of scene.boat ?? []) {
      const m = from[i]!.clone().multiply(gravity(scene.route.g)).multiply(new Matrix4().makeRotationY(turn).setPosition(x, 0, z)), place = new Vector3().setFromMatrixPosition(m), before = boat.turn.at(-1);
      let way = headingOf(m);
      if (before !== undefined) way = before + Math.atan2(Math.sin(way - before), Math.cos(way - before));
      boat.at.push(i + at);
      boat.x.push(place.x);
      boat.y.push(place.y);
      boat.z.push(place.z);
      boat.turn.push(way);
    }
  });
  /** Where the boat lies, with `loose` as how much the water moves it. */
  const boatAt = (place: number, clock = 0, loose = 0) => {
    const at = (values: number[]) => curve(boat.at, values, place);
    return new Matrix4().makeRotationY(at(boat.turn)).multiply(new Matrix4().makeRotationZ(Math.sin(clock * 0.9) * ROLL * loose)).multiply(new Matrix4().makeRotationX(Math.sin(clock * 0.7 + 1) * ROLL * 0.7 * loose))
      .setPosition(at(boat.x), at(boat.y) + Math.sin(clock * 1.1) * HEAVE * loose, at(boat.z));
  };

  /* Scenes whose ways join are one walk. */
  const groups: { points: Vector3[]; at: number[]; marks_: number[] }[] = [];
  scenes.forEach(({ route: { g, pts, marks } }, i) => {
    const m = from[i]!.clone().multiply(gravity(g)), here = pts.map((p) => new Vector3(...p).applyMatrix4(m)), last = groups.at(-1);
    if (last && last.points.at(-1)!.distanceTo(here[0]!) < 0.05) {
      const first = last.points.length - 1;
      last.points.push(...here.slice(1));
      // It's in both scenes at once around the opening, and both say where. The one it's coming into knows best.
      while (last.at.at(-1)! >= i + marks[0]![0]) { last.at.pop(); last.marks_.pop(); }
      last.at.push(...marks.map(([at]) => i + at));
      last.marks_.push(...marks.map(([, point]) => first + point));
    } else groups.push({ points: here, at: marks.map(([at]) => i + at), marks_: marks.map(([, point]) => point) });
  });

  const walks: Walked[] = [];
  /** Between which two moments it sails, and how it stands on the boat, as seen from the boat. */
  let sails = [Infinity, Infinity] as const, standing: Body | undefined;
  for (const { points, at, marks_ } of groups) {
    let first: Pick<Step, "middle" | "heading"> | undefined;
    if (walks.length) {
      // It gets off where the boat has brought it.
      const { walk: { prints } } = walks.at(-1)!, end = prints.at(-1)!, board = walks.at(-1)!.at.at(-1)!, land = at[0]!;
      sails = [board, land];
      const dock = boatAt(board).invert(), moved = boatAt(land).multiply(dock), way = new Vector3(Math.sin(end.heading), 0, Math.cos(end.heading)).transformDirection(moved);
      first = { middle: end.middle.clone().multiplyScalar(SIZE).applyMatrix4(moved), heading: Math.atan2(way.x, way.z) };
      points[0] = first.middle.clone();
    }
    const own = points.map((p) => p.clone().divideScalar(SIZE)), all = steps(own, STRIDE), end = { middle: own.at(-1)!, heading: all.at(-1)!.heading }, start = first ? { middle: own[0]!, heading: first.heading } : { middle: own[0]!, heading: all[0]!.heading };
    const long = [0];
    own.slice(1).forEach((p, i) => long.push(long[i]! + Math.hypot(p.x - own[i]!.x, p.z - own[i]!.z)));
    // It stands with its feet together at both ends.
    const walk: Walk = { toHall: new Matrix4().makeScale(SIZE, SIZE, SIZE), prints: plant([start, start, ...all, end, end]), start: 0, pace: 1 };
    walks.push({
      walk, gone: [-0.4, 0, ...all.map(({ gone }) => gone), long.at(-1)!, long.at(-1)! + 0.4], at,
      metres: marks_.map((point) => { const i = Math.min(own.length - 2, Math.floor(point)); return long[i]! + (long[i + 1]! - long[i]!) * (point - i); }),
    });
  }
  if (walks.length > 1) standing = carry(bodyAt(walks[0]!.walk, Infinity), boatAt(sails[0]).invert());

  /** Which walk it's on, and how many steps into it. */
  function target(place: number) {
    const which = walks.length > 1 && place > (sails[0] + sails[1]) / 2 ? 1 : 0, { gone, at, metres } = walks[which]!, last = gone.length - 1.5;
    if (place <= at[0]!) return { which, step: 0.5 + Math.max(0, stepAt(gone, metres[0]!) - 0.5) };
    return { which, step: Math.min(last, Math.max(0.5, stepAt(gone, curve(at, metres, place)))) };
  }
  function stepAt(gone: number[], metres: number) {
    let i = 0;
    while (i < gone.length - 2 && gone[i + 1]! <= metres) i++;
    return i + Math.min(1, Math.max(0, (metres - gone[i]!) / Math.max(1e-6, gone[i + 1]! - gone[i]!)));
  }
  const sailing = (place: number) => place > sails[0] && place < sails[1];
  /** It lies still at both ends, so nobody has to jump. */
  const looseAt = (place: number) => (standing ? smooth((place - sails[0]) / 0.04) * smooth((sails[1] - place) / 0.04) : 0);

  let now: { which: number; step: number } | undefined, before = 0, swing = 1, rest = 0, pace = 0, cycle = 0, lands: number[] = [], body: Body, boatNow: Matrix4 | undefined;

  return {
    scenes, from, into,
    /** Where it wants to be: on which walk, how many steps into that, and whether it's on the water. */
    target: (place: number) => ({ ...target(place), sailing: sailing(place) }),
    boatAt,
    /** Moves it on by `dt` seconds. With none, it's exactly where it should be at that moment, in the middle of a step. */
    step(place: number, clock: number, dt: number) {
      const to = target(place);
      if (!now || !dt || now.which !== to.which || Math.abs(now.step - to.step) > 12) {
        now = to;
        swing = 1;
        rest = pace = 0;
        cycle = to.step;
        lands = [];
        for (let k = Math.round(cycle) - 3; k <= cycle + 4; k++) lands[k] = k;
      } else {
        const { prints } = walks[to.which]!.walk, was = now.step, speed = Math.abs(to.step - before) / dt, stops = speed < RESTS, usual = dt * ADAPTS;
        // On stairs it only ever stands on a tread.
        const stepped = (q: number) => Math.abs((prints[Math.floor(q) + 1]?.middle.y ?? 0) - (prints[Math.floor(q)]?.middle.y ?? 0)) > 0.1, wish = stops && stepped(to.step) ? Math.round(to.step) : to.step;
        now.step += (wish - now.step) * (1 - Math.exp(-dt * CATCHES_UP));
        pace += ((now.step - was) / dt - pace) * (1 - Math.exp(-usual * 2));
        const way = Math.sign(pace) || 1, fast = Math.abs(pace), often = Math.min(MOST, Math.max(FEWEST, USUAL * Math.sqrt(fast / USUAL))), long = Math.min(LONGEST, fast / often);
        // Once you stop, it takes its last step, and puts that foot down next to the other.
        const left = Math.ceil(cycle * way - 0.02) * way - cycle;
        cycle += stops && fast < FEWEST * 0.5 ? Math.sign(left) * Math.min(Math.abs(left), FEWEST * dt) : way * often * dt;
        const slides = now.step - was - way * long * often * dt, i = Math.round(cycle);
        for (let k = i - 3; k <= i + 3; k++) {
          const goal = now.step + (k - cycle) * long, aim = stepped(goal) ? Math.round(goal) : goal;
          const spot = (lands[k] ??= aim) + (fast > MOST * LONGEST ? slides : 0), off = now.step - spot;
          // A foot in the air, or one that's yet to leave, can still go somewhere else. One on the ground stays, unless it's so far off that the leg can't follow.
          lands[k] = (k - cycle) * way > DOWN ? spot + (aim - spot) * (1 - Math.exp(-dt * AIMS)) : spot + Math.sign(off) * Math.max(0, Math.abs(off) - REACHES) * (1 - Math.exp(-dt * AIMS));
        }
        for (const k of Object.keys(lands)) if (Math.abs(Number(k) - i) > 4) delete lands[Number(k)];
        swing += (Math.min(1, speed / 1.2) - swing) * (1 - Math.exp(-dt * 3));
        rest += ((stops && Math.abs(left) < 0.02 ? 1 : 0) - rest) * (1 - Math.exp(-dt * 6));
      }
      before = to.step;
      boatNow = boat.at.length ? boatAt(place, clock, looseAt(place)) : undefined;
      body = sailing(place) ? carry(standing!, boatNow!) : bodyAt(walks[now.which]!.walk, now.step, { swing, rest, cycle, on: (k) => lands[k] ?? now!.step + k - cycle, crouch: rest * 0.003 * (1 + Math.sin(clock * 1.6)) });
    },
    /** The figure and its boat as they are now, in a scene's own coordinates. */
    seenFrom: (scene: number) => ({ body: carry(body, into[scene]!), boat: boatNow && into[scene]!.clone().multiply(boatNow) }),
  };
}
export type Leader = ReturnType<typeof createLeader>;
