import { Vector3 } from "three";
import { expect, it } from "vitest";
import { createBoat } from "../../src/building/boat";
import { HALF } from "../../src/building/kit";
import { SCENES } from "../../src/building/scenes";
import { joinOf } from "../../src/building/ways";

const boat = createBoat(SCENES), SOLAN = 3, DOOR = 4;
const spot = (scene: number, place: number, clock = 0) => new Vector3().setFromMatrixPosition(boat(scene, place, clock)!);

it("only the last two rooms have the boat", () => expect(SCENES.map((_, i) => !!boat(i, i, 0))).toEqual([false, false, false, true, true]));

it("starts and ends where its rooms say, on the water", () => {
  for (const [scene, { at, x, z }] of [[SOLAN, SCENES[SOLAN]!.boat![0]!], [DOOR, SCENES[DOOR]!.boat!.at(-1)!]] as const) {
    const now = spot(scene, scene + at);
    expect(now.x).toBeCloseTo(x);
    expect(now.z).toBeCloseTo(z);
    expect(Math.abs(now.y + HALF)).toBeLessThan(0.08);
  }
});

it("sails from one room into the next without a jump, and is in the same place seen from either", () => {
  const { into } = joinOf(SCENES[SOLAN]!, SCENES[DOOR]!);
  let before = spot(SOLAN, SOLAN);
  for (let place = SOLAN; place < DOOR + 1; place += 0.005) {
    const now = spot(SOLAN, place);
    expect(now.distanceTo(before), place.toFixed(3)).toBeLessThan(0.9);
    expect(now.clone().applyMatrix4(into).distanceTo(spot(DOOR, place)), place.toFixed(3)).toBeLessThan(1e-6);
    before = now;
  }
});

it("moves with the water when you stand still, but only a little", () => {
  const still = spot(SOLAN, 3.4);
  for (let clock = 1; clock < 30; clock++) expect(spot(SOLAN, 3.4, clock).distanceTo(still)).toBeLessThan(0.15);
  expect(spot(SOLAN, 3.4, 1).distanceTo(still)).toBeGreaterThan(0.01);
});
