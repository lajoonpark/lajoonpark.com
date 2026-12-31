import { Matrix4 } from "three";
import { PROJECTS } from "../../lib/words";
import { at, circle, gravity, HALF, PASSAGE, passageEnd } from "../kit";
import { MAT, type P3, type SceneDef } from "../types";

const NEAR = 38, FAR = -26, WIDE = 22, HIGH = 23;
/** The pool that's a record: how wide, how far down its water is, and how wide the label in the middle is. */
const POOL = 15, LOW = 0.55, LABEL = 4.6;
/** The tonearm is a bridge. It turns on a drum, bends once, and ends in a head that rests on the first groove. */
const ARM = 1.05, PIVOT: P3 = [10.2, ARM, 17.6], BEND: P3 = [5.6, ARM, -8], HEAD: P3 = [1.5, ARM - 0.12, -13];
const FROM_PIVOT = Math.atan2(BEND[0] - PIVOT[0], PIVOT[2] - BEND[2]);
const BULB: P3 = [1, 0.64, 0.33], LAST = FAR - PASSAGE.deep + 0.01;
const { name, lines, note, links } = PROJECTS.sienna;

/** A black pool that's a giant record, under string lights. The figure crosses it on the tonearm. */
export const sienna: SceneDef = {
  id: "sienna",
  mist: 0.38,
  size: { near: NEAR, far: FAR, bare: true },
  air: { nx: 48, ny: 24, nz: 84, min: [-WIDE - 1, -9.5, LAST - 1], max: [WIDE + 1, HIGH - HALF + 1, NEAR + 1] },
  water: { up: [0, 1, 0], level: -HALF - LOW, shine: 0.16, deep: 1, grooves: { x: 0, z: 0, from: LABEL + 0.7, to: POOL - 0.35 } },

  build({ beam, box, drum, flight, garland, glimmer, plate, rail, shell, tunnel }) {
    const m = gravity(0), flat = { texel: 0.07, round: false };
    shell(WIDE, HIGH, 0.08);
    // The floor with the pool cut out of it, the pool's sides, and its water.
    plate(m, [0, 0, 0], [1, 0, 0], [0, 0, -1], [[-WIDE, -NEAR], [WIDE, -NEAR], [WIDE, -FAR], [-WIDE, -FAR]], MAT.wall, { ...flat, cuts: [circle(POOL, 96)] });
    drum(at(m, 0, -LOW, 0), POOL, LOW, MAT.step, { sides: 96, sunk: true });
    plate(m, [0, -LOW, 0], [1, 0, 0], [0, 0, -1], circle(POOL, 96), MAT.floor, { texel: 0.12, round: false });
    // A low kerb round the pool, and the label with the spindle.
    drum(at(m, 0, -LOW, 0), LABEL, LOW + 0.1, MAT.wall, { sides: 72 });
    drum(at(m, 0, 0.1, 0), LABEL * 0.36, 0.09, MAT.step, { sides: 48 });
    drum(at(m, 0, 0.19, 0), 0.42, 1.25, MAT.step, { sides: 28 });

    // The far wall, and the passage out of it.
    const { half } = PASSAGE;
    plate(m, [0, 0, FAR], [1, 0, 0], [0, 1, 0], [[-WIDE, 0], [-half, 0], [-half, 2 * half], [half, 2 * half], [half, 0], [WIDE, 0], [WIDE, HIGH], [-WIDE, HIGH]], MAT.wall, { texel: 0.07, round: false });
    tunnel(half - HALF, 0.5, [1, 0.72, 0.42]);
    // Deep piers all round, joined by beams under the ceiling.
    for (const x of [-20.6, -17.6, 17.6, 20.6]) {
      box(m, x - 0.9, x + 0.9, 0, HIGH, FAR, FAR + 2.4, MAT.wall, { texel: 0.06, skip: "TBK" });
      box(m, x - 0.45, x + 0.45, HIGH - 1.7, HIGH, FAR + 2.4, NEAR, MAT.wall, { texel: 0.09, skip: "TFK" });
    }
    for (const s of [-1, 1]) for (let z = FAR + 8; z < NEAR; z += 8) box(m, Math.min(s * WIDE, s * (WIDE - 2.4)), Math.max(s * WIDE, s * (WIDE - 2.4)), 0, HIGH - 1.7, z - 0.9, z + 0.9, MAT.wall, { texel: 0.07, skip: s > 0 ? "TBR" : "TBL" });

    // The tonearm, from its steps to its head, and the plate you lift it by, which reaches the other side.
    const turned = (p: P3, angle: number) => m.clone().multiply(new Matrix4().makeRotationY(-angle).setPosition(p[0], 0, p[2]));
    drum(at(m, PIVOT[0], 0, PIVOT[2]), 2.5, ARM - 0.12, MAT.wall, { sides: 56 });
    drum(at(m, PIVOT[0], ARM - 0.12, PIVOT[2]), 1.75, 0.12, MAT.step, { sides: 48 });
    flight(at(m, PIVOT[0], 0, PIVOT[2] + 2.25 + 6 * 0.29, 1), 6, 1.9, { solid: true });
    // Its counterweight, over the corner behind it.
    const back = turned(PIVOT, FROM_PIVOT);
    box(back, 1.75, 5.4, ARM - 0.2, ARM + 0.35, 0.3, 1.1, MAT.wall, { texel: 0.05 });
    box(back, 3.4, 5, ARM - 0.75, ARM + 0.95, -0.25, 1.65, MAT.wall, { texel: 0.05 });
    beam(m, PIVOT, [BEND[0] + (BEND[0] - PIVOT[0]) * 0.02, ARM, BEND[2] - 0.5], 1.5, 0.5, MAT.wall, { top: MAT.step, texel: 0.04 });
    beam(m, BEND, HEAD, 1.5, 0.5, MAT.wall, { top: MAT.step, texel: 0.04 });
    const head = turned(HEAD, Math.atan2(HEAD[0] - BEND[0], BEND[2] - HEAD[2]));
    box(head, -1.35, 1.35, 0.1, ARM - 0.1, -1.5, 2.1, MAT.wall, { top: MAT.step, texel: 0.04 });
    box(head, -0.35, 0.35, -LOW, 0.1, -1, -0.3, MAT.wall, { texel: 0.04, skip: "TB" });
    beam(m, [HEAD[0] - 0.7, ARM - 0.1, HEAD[2] - 0.9], [0, 0.02, -POOL - 1.4], 1.3, 0.2, MAT.wall, { top: MAT.step, texel: 0.04 });
    for (const s of [-1, 1]) {
      const by = [Math.cos(FROM_PIVOT) * 0.66 * s, Math.sin(FROM_PIVOT) * 0.66 * s] as const, along = (t: number): P3 => [PIVOT[0] + (BEND[0] - PIVOT[0]) * t + by[0], ARM, PIVOT[2] + (BEND[2] - PIVOT[2]) * t + by[1]];
      if (s > 0) rail(m, along(0.09), along(0.95), 1.9);
    }

    // String lights, from pier to pier.
    const inner = WIDE - 2.45;
    garland(m, [-inner, 19.6, 18], [inner, 18.8, 10], 2.8, 12, 9, BULB);
    garland(m, [-inner, 18.6, 10], [inner, 19.6, 18], 2.4, 12, 9, BULB);
    garland(m, [-inner, 19.4, 2], [inner, 18.6, -6], 3, 12, 9, BULB);
    garland(m, [-inner, 18.4, -14], [inner, 19.4, 2], 3, 12, 9, BULB);
    garland(m, [-inner, 19.2, -14], [inner, 18.4, -14], 3.4, 12, 6, BULB);
    // A warmer glow on the label.
    glimmer(at(m, 0, 9, 0), 2, 10, [1, 0.22, 0.06]);
  },

  // Out of the passage and up, until you see all of the record. Then down along the arm and after the figure.
  stops: [
    { at: 0, eye: [0, half(0), NEAR], look: [0, half(0), NEAR - 20], roll: 0 },
    { at: 0.17, eye: [-2.4, -2.6, 31.4], look: [6.4, -5.6, 10], roll: 0 },
    { at: 0.38, eye: [-6, 6, 29], look: [1, -2.8, -4], roll: 0 },
    { at: 0.5, eye: [-4.6, 4.6, 21], look: [1.6, -4, -9], roll: 0 },
    { at: 0.64, eye: [0.6, -1.2, 5], look: [2.6, -5.6, -18], roll: 0 },
    { at: 0.77, eye: [2, -4.4, -11.5], look: [0, -5.6, -32], roll: 0 },
    { at: 0.87, eye: [0.2, -5.2, -25], look: [0, -5.4, -46], roll: 0 },
    { at: 1, eye: [0, half(0), LAST], look: [0, half(0), LAST - 20], roll: 0 },
  ],
  pace: { in: 70, out: 70 },
  way: passageEnd(FAR, PASSAGE.half - HALF),

  headline: {
    lines: [name], at: 0.38, widest: 0.52, tallest: 0.26, middle: 0.155, glow: 2.6,
    names: [
      { text: lines[0], at: [0, 1.7, FAR], tall: 1.9 },
      { text: lines[1], at: [0, -0.2, FAR], tall: 1.9 },
      { text: note, at: [0, -1.9, FAR], tall: 1.1 },
      { text: links[0], at: [-8.8, -4.6, FAR], tall: 1.2, link: "sienna" },
      { text: links[1], at: [10.4, -4.6, FAR], tall: 1.2, link: "sienna-code" },
    ],
  },
  route: {
    g: 0,
    pts: [[0, 0, NEAR], [0, 0, 32], [PIVOT[0], 0, PIVOT[2] + 5], [PIVOT[0], 0, PIVOT[2] + 2.25 + 6 * 0.29], [PIVOT[0], 6 * 0.17, PIVOT[2] + 2.25], PIVOT, BEND, HEAD, [HEAD[0] - 0.7, ARM - 0.1, HEAD[2] - 0.9], [0, 0, -POOL - 1.5], [0, 0, LAST]],
    marks: [[-0.1, 0], [0.06, 1.2], [0.12, 2.2], [0.17, 4], [0.23, 5.02], [0.38, 5.45], [0.5, 5.75], [0.64, 6.9], [0.77, 9], [0.89, 10]],
  },
  views: [0.38, 0.77],
};

/** The middle of a passage whose floor is `up` above the room's. */
function half(up: number) { return up + PASSAGE.half - HALF; }
