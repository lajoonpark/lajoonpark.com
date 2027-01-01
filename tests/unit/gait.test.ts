import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { packAtlas, toGeometry } from "../../src/building/atlas";
import { type Body, bodyAt, LEG, plant, steps, twist, type Walk } from "../../src/building/gait";
import { build } from "../../src/building/kit";
import { createLeader, SIZE } from "../../src/building/leader";
import { BOAT } from "../../src/building/props/letters";
import { SCENES } from "../../src/building/scenes";
import { door } from "../../src/building/scenes/door";
import { stepTime } from "../../src/building/scroll";

const FRAME = 1 / 60;
/** A walk with everything in it: flat ground, a turn, and stairs up and down. */
const walk: Walk = {
  toHall: new Matrix4(), start: 0, pace: 1.6,
  prints: plant(steps([[0, 0, 0], [6, 0, 0], [6, 0, 5], [6, 1.7, 7.9], [6, 1.7, 12], [6, 0, 14.9], [2, 0, 18]].map((p) => new Vector3(...p)))),
};
const long = walk.prints.length / walk.pace;

it("a planted foot doesn't slide", () => {
  let checked = 0;
  for (let clock = 0; clock < long; clock += FRAME) {
    const now = bodyAt(walk, clock).feet, next = bodyAt(walk, clock + FRAME).feet;
    for (const side of [0, 1] as const) {
      if (!now[side].planted || !next[side].planted) continue;
      expect(now[side].at.distanceTo(next[side].at)).toBeLessThan(0.001);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(1000);
});

it("legs never stretch, each stays on its own side, and bodies keep their shape", () => {
  for (let clock = 0; clock < long; clock += FRAME) {
    const { joints: j, right, feet } = bodyAt(walk, clock);
    for (const s of ["L", "R"] as const) {
      expect(j[`ankle${s}`].distanceTo(j[`hip${s}`])).toBeLessThanOrEqual(LEG);
      expect(j[`hip${s}`].distanceTo(j[`knee${s}`])).toBeCloseTo(LEG / 2, 3);
      expect(j[`knee${s}`].distanceTo(j[`ankle${s}`])).toBeCloseTo(LEG / 2, 3);
    }
    expect(j.hips.distanceTo(j.crown)).toBeGreaterThan(0.75);
    expect(feet.some(({ planted }) => planted)).toBe(true);
    expect(j.hipR.clone().sub(j.hipL).dot(right)).toBeGreaterThan(0.1);
  }
});

it("walks like a person: both feet are down between steps, a foot lands on its heel and leaves from its toes, and the leg it stands on is nearly straight", () => {
  const flat: Walk = { toHall: new Matrix4(), start: 4, pace: 1, prints: plant(steps([new Vector3(), new Vector3(0, 0, 20)], { stride: 0.95 })) };
  let both = 0, all = 0;
  for (let clock = 0; clock < 4; clock += 0.01, all++) if (bodyAt(flat, clock).feet.every(({ planted }) => planted)) both++;
  expect(both / all).toBeGreaterThan(0.12);
  expect(both / all).toBeLessThan(0.3);
  // Step 4 is a left foot. It's right under the body now, and it landed half a step ago.
  const tip = (clock: number) => { const { toeL, ankleL } = bodyAt(flat, clock).joints; return toeL.y - ankleL.y; };
  expect(tip(-0.58)).toBeGreaterThan(0);
  expect(tip(0.58)).toBeLessThan(-0.08);
  const { hipL, kneeL, ankleL } = bodyAt(flat, 0).joints;
  expect(kneeL.clone().sub(hipL).angleTo(ankleL.clone().sub(kneeL))).toBeLessThan(0.45);
});

it("bends its knees as people do: a little as it lands, nearly straight as it stands, and most of all as the leg swings", () => {
  const flat: Walk = { toHall: new Matrix4(), start: 6, pace: 1, prints: plant(steps([new Vector3(), new Vector3(0, 0, 20)], { stride: 0.78 })) };
  // Every 2% of two steps, from when the left foot lands. Step 6 is a left foot.
  const bends = Array.from({ length: 50 }, (_, i) => { const { hipL, kneeL, ankleL } = bodyAt(flat, i / 25 - 0.6).joints; return (kneeL.clone().sub(hipL).angleTo(ankleL.clone().sub(kneeL)) * 180) / Math.PI; });
  const most = (from: number, to: number) => Math.max(...bends.slice(from / 2, to / 2));
  expect(bends[0]).toBeLessThan(25);
  expect(most(0, 26)).toBeLessThan(33);
  expect(most(30, 42)).toBeLessThan(20);
  expect(most(64, 84)).toBeGreaterThan(54);
  expect(most(64, 84)).toBeLessThan(70);
  // Nothing snaps.
  bends.forEach((bend, i) => expect(Math.abs(bend - bends[(i + 1) % 50]!), `at ${i * 2}%`).toBeLessThan(11));
});

it("walks its whole way without a jump", () => {
  let far = 0, where = "", last = bodyAt(walk, 0);
  for (let clock = FRAME; clock < long; clock += FRAME) {
    const next = bodyAt(walk, clock);
    for (const [name, at] of Object.entries(next.joints)) {
      const moved = at.distanceTo(last.joints[name as keyof typeof last.joints]);
      if (moved > far) [far, where] = [moved, `${name} at ${clock.toFixed(2)} s`];
    }
    last = next;
  }
  expect(far, where).toBeLessThan(0.12);
});

it("a long pause doesn't make anyone leap", () => {
  // The clock is all that moves them, and this is how far it may go in one frame.
  expect(stepTime(FRAME)).toBe(FRAME);
  expect(stepTime(600)).toBe(stepTime(0.05));
  expect(stepTime(-1)).toBe(0);
});

/** The figure in every moment that it walks through one scene, in that scene's coordinates. */
function* through(scene: number): Generator<{ place: number; body: Body; boat: Matrix4 | undefined }> {
  const leader = createLeader(SCENES);
  for (let progress = -0.08; progress < 0.99; progress += 0.0007) {
    const place = scene + progress;
    if (place < 0 || leader.target(place).sailing) continue;
    leader.step(place, 0, 0);
    yield { place, ...leader.seenFrom(scene) };
  }
}

/** Whether a foot is on the boat's deck, which gets narrower towards the stern. */
const aboard = (foot: Vector3, boat: Matrix4) => {
  const { x, y, z } = foot.clone().applyMatrix4(boat.clone().invert()), rim = BOAT.flat().reduce((wide, [w]) => Math.max(wide, w), 0), end = BOAT.flat().reduce((long, [, , l]) => Math.max(long, l), 0);
  return Math.abs(x) < rim * (1 - Math.abs(z) / end) + 0.1 && Math.abs(y - 0.95) < 0.15;
};

describe.each(SCENES.map((scene, i) => [scene.id, scene, i] as const))("in the %s", (_, scene, index) => {
  it("feet land on something, and the figure doesn't walk through a wall or bump its head", () => {
    const building = build(scene), shape = new Mesh(toGeometry(building, packAtlas(building)), new MeshBasicMaterial({ side: DoubleSide }));
    const seen = new Set<string>(), ray = new Raycaster(), wrong: string[] = [], { near, far } = scene.size;
    shape.updateMatrixWorld();
    for (const { place, boat, body: { feet, up, joints } } of through(index)) {
      // The last passage has its own tests, and beyond the openings it's in another room.
      if (scene.twist && joints.hips.z < scene.twist.from + 0.6) continue;
      if (joints.hips.z > near - 0.6 || joints.hips.z < far + 0.6) continue;
      for (const { at: foot, planted } of feet) {
        const key = foot.toArray().map((v) => v.toFixed(2)).join(" ");
        if (!planted || seen.has(key)) continue;
        seen.add(key);
        ray.set(foot.clone().addScaledVector(up, 0.3), up.clone().negate());
        const hit = ray.intersectObject(shape)[0], gap = hit ? hit.distance - 0.3 : Infinity;
        if (Math.abs(gap) > 0.06 && !(boat && aboard(foot, boat))) wrong.push(`foot at ${place.toFixed(3)}, ${key}: ${gap.toFixed(3)}`);
        const tall = joints.crown.clone().sub(joints.hips).dot(up);
        ray.set(joints.hips, up);
        ray.far = tall + 0.1;
        if (ray.intersectObject(shape).length) wrong.push(`head at ${place.toFixed(3)}, ${key}`);
        ray.far = Infinity;
      }
    }
    expect(wrong).toEqual([]);
    expect(seen.size).toBeGreaterThan(8);
  });
});

describe("in the last passage, which turns as it goes", () => {
  const { from, middle, deep, turn, frames, half } = door.twist!;
  const inside = [...through(SCENES.length - 1)].filter(({ body }) => body.ground.z < from - deep && body.ground.z > from - deep * (frames - 1)).map(({ place, body }) => ({ place, body: twist(body, door.twist!) }));

  it("feet stay on the floor of the frame they're in", () => {
    let seen = 0;
    for (const { body } of inside) for (const { at, planted } of body.feet) {
      if (!planted) continue;
      seen++;
      const angle = Math.floor((from - at.z) / deep) * turn, height = half - at.x * Math.sin(angle) + (at.y - middle) * Math.cos(angle);
      expect(Math.abs(height), at.toArray().map((v) => v.toFixed(2)).join()).toBeLessThan(0.07 * SIZE);
    }
    expect(seen).toBeGreaterThan(100);
  });

  it("the figure goes in the right way up, and leans over with the passage", () => {
    const ups = inside.map(({ body }) => [body.ground.z, body.up.y] as const);
    expect(ups.filter(([z]) => z > from - deep * 1.6).every(([, y]) => y > 0.9)).toBe(true);
    expect(Math.min(...ups.map(([, y]) => y))).toBeLessThan(-0.9);
  });
});
