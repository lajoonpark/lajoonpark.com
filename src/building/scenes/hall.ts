import { WORDS } from "../../lib/words";
import { PASSAGE, passageEnd, RUN } from "../kit";
import type { SceneDef } from "../types";

const FAR = -44;
/** Where the flight up to the opening starts, and where the passage behind that ends. */
const FOOT = FAR + 32 * RUN, END = FAR - PASSAGE.deep + 0.01;

/** The first scene. The headline is painted across the stairs, and only lines up from where you start. */
export const hall: SceneDef = {
  id: "hall",
  size: { near: 8, far: FAR },
  air: { nx: 36, ny: 36, nz: 144, min: [-9, -9, -62], max: [9, 9, 10] },

  build({ crossing, doorstep, gallery, lamp, opening }) {
    crossing(0, -5, 1, { n1: 20, n2: 26, n3: 10 });
    gallery(0, -7, -1, 14, 3.4, 5);
    doorstep(0, -25, 1, 14);
    crossing(0, -26, -1, { n1: 18, n2: 24, n3: 12 });

    crossing(1, -23, -1, { n1: 20, n2: 26, n3: 10 });
    gallery(1, -25, 1, 13, 3.4, 5);
    doorstep(1, 0, 1, 13);
    doorstep(1, -6, -1, 12);

    crossing(2, -9, 1, { n1: 22, n2: 22, n3: 10, w: 2 });
    gallery(2, -22, -1, 14, 3.4, 5);
    doorstep(2, -1, -1, 14);
    doorstep(2, -30, 1, 14);
    crossing(2, 3, -1, { n1: 12, n2: 16, n3: 8, w: 1.9 });

    crossing(3, -22, -1, { n1: 18, n2: 26, n3: 10, w: 2 });
    crossing(3, -8, 1, { n1: 12, n2: 20, n3: 9, w: 1.9 });
    doorstep(3, 2, -1, 14);
    doorstep(3, -31, 1, 14);
    gallery(3, -8, -1, 9, 3.2, 3);

    lamp(0, -2.2, -2, 0);
    lamp(0, 2.4, -10.5, 1);
    lamp(0, 0, -20, 0);
    lamp(0, -3, -31, 1);
    lamp(1, 1, -8, 1);
    lamp(1, -3.5, -21, 0);
    lamp(1, 2, -32, 1);
    lamp(2, -4, -6, 1, 0.9);
    lamp(2, 3.4, -18, 1);
    lamp(2, 0, -27, 0);
    lamp(3, -1, -13, 1);
    lamp(3, 3, -26, 0);
    lamp(3, -4, -36, 1);

    // One flight up to the light at the end is for the figure, and the other makes it look the same whichever way is up.
    opening([1, 3]);
  },

  // Up from the floor, a quarter turn in mid-air, low along what is now the floor, then down the lit passage and out of its end.
  stops: [
    { at: 0, eye: [-1.3, -6.35, 5.6], look: [0.6, -3.6, -16], roll: 0 },
    { at: 0.103, eye: [-1.1, -6.0, 3.4], look: [0.5, -3.3, -18], roll: 0 },
    { at: 0.24, eye: [0.2, -1.6, -3.4], look: [1.6, -0.9, -22], roll: 0.22 },
    { at: 0.351, eye: [2.6, 0.2, -9.4], look: [1.8, 0.4, -26], roll: 0.72 },
    { at: 0.42, eye: [3.8, 2.6, -13.2], look: [1.9, 0.6, -30], roll: 1 },
    { at: 0.489, eye: [3.6, 3.2, -18.2], look: [1.8, 0.2, -36], roll: 1 },
    { at: 0.557, eye: [3.6, 0.6, -23.6], look: [1.6, -0.6, -42], roll: 1 },
    { at: 0.634, eye: [5.2, -1.3, -29], look: [0.6, -0.8, -48], roll: 1 },
    { at: 0.703, eye: [4.8, -3.4, -34.2], look: [0.2, -0.2, -54], roll: 1 },
    { at: 0.771, eye: [1.4, -1.1, -40], look: [0, 0, -60], roll: 1 },
    { at: 0.85, eye: [0.1, -0.1, -47], look: [0, 0, -67], roll: 1 },
    { at: 1, eye: [0, 0, -59.99], look: [0, 0, -80], roll: 1 },
  ],
  pace: { out: 70 },
  way: passageEnd(FAR),

  headline: { lines: WORDS.hall, at: 0, widest: 0.86, tallest: 0.72, middle: 0.47 },
  damp: 1,
  // It walks on a wall, which is the floor by the time you get to it.
  route: { g: 1, pts: [[0, 0, -11], [0, 0, FOOT], [0, -0.04, FOOT], [0, 5.4, FAR], [0, 5.4, END]], marks: [[0, 0], [0.42, 0.52], [0.557, 0.93], [0.6, 2], [0.715, 3], [0.9, 4]] },
  views: [0, 0.771],
};
