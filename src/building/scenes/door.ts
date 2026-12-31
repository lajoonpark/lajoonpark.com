import { Matrix4 } from "three";
import { at, gravity, HALF } from "../kit";
import { MAT, type SceneDef, type Twist } from "../types";
import { ABOVE } from "./solan";

/** You come in over the water, through the round opening of the room before. */
const NEAR = 26;
/** The way out: a square passage in the far wall. */
export const DOOR: Twist = { from: -36, middle: -3.9, half: 3.6, deep: 1.3, frames: 19, turn: Math.PI / 18 };
/** Where that ends, and about how far in front of it you stop. */
const END = DOOR.from - DOOR.deep * DOOR.frames + 0.01, REST = 4;
/** How high the bridge to it is over the water, and where that starts. */
const SILL = HALF + DOOR.middle - DOOR.half, START = -10.5, LAST = DOOR.from - DOOR.deep * DOOR.frames - 1;

/** The boat ties up at a bridge, and the figure walks on into a passage that turns as it goes. You go in after it, and it turns you too. */
export const door: SceneDef = {
  id: "door",
  size: { near: NEAR, far: DOOR.from },
  air: { nx: 32, ny: 32, nz: 104, min: [-9, -9, -63], max: [9, 9, 28] },
  water: { up: [0, 1, 0], level: -HALF, shine: 0.3, deep: 1, waves: 0.05 },
  twist: DOOR,

  build({ box, crossing, doorstep, flight, gallery, glimmer, lamp, spiral }) {
    const m = gravity(0);
    box(m, -1.25, 1.25, SILL - 0.3, SILL, DOOR.from, START, MAT.wall, { top: MAT.step, skip: "K" });
    // It stands on piers in the water, and at its side there's a taller one to tie a boat to.
    for (let z = START - 1.2; z > DOOR.from; z -= 5) box(m, -0.8, 0.8, 0, SILL - 0.3, z - 0.4, z + 0.4, MAT.wall, { skip: "TB" });
    box(m, 1.4, 1.9, 0, 1.5, START - 8.85, START - 8.35, MAT.wall, { top: MAT.step, skip: "B" });

    spiral(DOOR, 4, 0.08);
    // What's at the end of it is as bright as a screen.
    for (const y of [-2.4, 0, 2.4]) glimmer(new Matrix4().makeTranslation(0, DOOR.middle + y, END + 0.4), 5, 0.8);

    // Everything else hangs on the walls and the ceiling.
    crossing(2, -23, 1, { n1: 8, n2: 22, n3: 6 });
    gallery(1, -19, 1, 12, 3.2, 4);
    gallery(3, -19, -1, 12, 3.2, 4);
    doorstep(0, -16, 1, 13);
    doorstep(0, -27.5, 1, 13);
    doorstep(0, -22, -1, 13);
    // Two stairs that lie on the side walls and end at the door's own wall.
    for (const [g, x] of [[1, 0.6], [3, -2.4]] as const) {
      const up = flight(at(gravity(g), x, 0, -25, 1), 16, 2.2, { solid: true, rails: "+-" }), end = -25 - up.length;
      box(gravity(g), x - 1.1, x + 1.1, 0, up.height, DOOR.from, end, MAT.wall, { top: MAT.step, skip: "BFK" });
    }
    for (const [g, x] of [[1, -0.4], [3, 2.2]] as const) {
      lamp(g, x, -33.6, 0, 1);
      lamp(g, g === 1 ? 3 : -3, -18, 1, 1);
    }
    // The part you come in through.
    crossing(2, 12, -1, { n1: 14, n2: 24, n3: 8 });
    gallery(1, 14, 1, 15, 3.2, 5);
    gallery(3, 6, -1, 13, 3.2, 4);
    doorstep(0, 9, 1, 13);
    doorstep(0, 20, -1, 13);
    doorstep(0, -4, -1, 13);
    crossing(3, 24, 1, { n1: 14, n2: 22, n3: 8 });
    lamp(0, 2.6, 4, 1, 1);
    lamp(0, -2.4, -6, 1, 1);
    lamp(0, 0, 17, 0, 0.9);
    lamp(1, 1.5, 19, 1, 1);
    lamp(3, -1.5, 9, 1, 1);
    for (const [x, z] of [[-4, -19], [4, -19], [0, -32]] as const) lamp(0, x, z, x ? 1 : 0, 1);
  },

  // In over the water, past the boat, and into the passage. Half a turn later, you stand in front of what's at its end.
  stops: [
    { at: 0, eye: [0, ABOVE - HALF, NEAR], look: [0, ABOVE - HALF, NEAR - 20], roll: 0 },
    { at: 0.17, eye: [-0.6, -4.7, 14.5], look: [0, -4.2, -16], roll: 0 },
    { at: 0.36, eye: [-1, -4, 2.5], look: [0, -4.4, -30], roll: 0 },
    { at: 0.52, eye: [-0.3, -3.8, -10], look: [0, -3.8, -38], roll: 0 },
    { at: 0.65, eye: [0, -3.9, -23.5], look: [0, -3.9, -46], roll: 0 },
    { at: 0.77, eye: [0, -3.9, -38], look: [0, -3.9, -58], roll: 0.4 },
    { at: 1, eye: [0, DOOR.middle, END + REST], look: [0, DOOR.middle, END - 16], roll: 2 },
  ],
  pace: { in: 70 },
  // The last frame has turned half round, and so has what lies in it.
  way: { m: new Matrix4().makeRotationZ(Math.PI).setPosition(0, DOOR.middle, END), w: 2 * DOOR.half, h: 2 * DOOR.half, kind: "page" },

  boat: [{ at: 0.08, x: 0.6, z: 7, turn: -0.13 }, { at: 0.2, x: 2.3, z: -3, turn: -0.09 }, { at: 0.36, x: 2.6, z: -14.5, turn: 0 }],
  route: { g: 0, pts: [[2.6, 0.95, -12.4], [1.35, 0.95, -12.9], [1.35, SILL, -12.9], [0, SILL, -16], [0, SILL, DOOR.from], [0, SILL, LAST]], marks: [[0.37, 0], [0.46, 2.6], [0.52, 3.2], [0.65, 3.98], [0.77, 4.45], [0.94, 5]] },
  views: [0.36, 0.65, 1],
};
