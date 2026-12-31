import { Matrix4 } from "three";
import { PROJECTS } from "../../lib/words";
import { at, circle, gravity, HALF, PASSAGE } from "../kit";
import { MAT, type P3, type SceneDef } from "../types";

const NEAR = 40, FAR = -36, WIDE = 16, HIGH = 25;
/** How high the quay is over the water, and where it ends. */
const QUAY = 1, EDGE = 18.5;
/** The round opening: how high its middle is over the water, how wide it is at each step into the wall, and how deep each step goes. */
export const MOON = { up: 5, r: 7.4, end: FAR - 3.6 };
const STEPS = [[12.2, FAR], [9.8, FAR - 1.2], [MOON.r, FAR - 2.4]] as const;
/** How high you are over the water as you go through it. The next room goes on from there. */
export const ABOVE = 2.9;
const NIGHT: P3 = [0.5, 0.68, 1], EYE = QUAY + PASSAGE.half - HALF;
const { name, lines, note } = PROJECTS.solan;

/** A dark sea under a moon, which is a round opening in the wall. The figure sails out through it in a paper boat. */
export const solan: SceneDef = {
  id: "solan",
  mist: 0.8,
  size: { near: NEAR, far: FAR, bare: true },
  air: { nx: 32, ny: 28, nz: 88, min: [-WIDE - 1, -9, MOON.end - 1], max: [WIDE + 1, HIGH - HALF + 1, NEAR + 1] },
  water: { up: [0, 1, 0], level: -HALF, shine: 0.05, deep: 1, waves: 0.09 },

  build({ box, drum, glimmer, plate, shell }) {
    const m = gravity(0);
    shell(WIDE, HIGH, 0.08);
    plate(m, [0, 0, 0], [1, 0, 0], [0, 0, -1], [[-WIDE, -NEAR], [WIDE, -NEAR], [WIDE, -MOON.end], [-WIDE, -MOON.end]], MAT.floor, { texel: 0.2, round: false });
    box(m, -4.4, 2.7, 0, QUAY, EDGE, NEAR, MAT.wall, { top: MAT.step, skip: "BF", texel: 0.05 });

    // The wall steps back round the moon, one ring behind another. The water comes up to the same height in all of them.
    const arc = (r: number) => circle(r, 96, 0, MOON.up);
    STEPS.forEach(([r, z], i) => {
      const before = STEPS[i - 1]?.[0], outline: [number, number][] = before ? arc(before) : [[-WIDE, MOON.up - 13], [WIDE, MOON.up - 13], [WIDE, HIGH], [-WIDE, HIGH]];
      plate(m, [0, 0, z], [1, 0, 0], [0, 1, 0], outline, MAT.wall, { cuts: [arc(r)], texel: 0.06, round: false });
      const next = STEPS[i + 1]?.[1] ?? MOON.end;
      drum(m.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, MOON.up, next)), r, z - next, MAT.step, { sides: 96, sunk: true, texel: 0.05 });
    });

    // Deep piers down both sides, closer and closer to the moon.
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
      const z = NEAR - 5 - k * 12, out = 3;
      box(m, Math.min(s * WIDE, s * (WIDE - out)), Math.max(s * WIDE, s * (WIDE - out)), 0, HIGH, z - 1.1, z + 1.1, MAT.wall, { texel: 0.07, skip: s > 0 ? "TBR" : "TBL" });
    }
    for (let k = 0; k < 6; k++) box(m, -WIDE + 3, WIDE - 3, HIGH - 2.6, HIGH, NEAR - 5 - k * 12 - 1.1, NEAR - 5 - k * 12 + 1.1, MAT.wall, { texel: 0.09, skip: "TRL" });

    // All the light is the moon's. It comes in through the opening, from a little above.
    for (const [x, y, power] of [[0, 8.5, 26], [-2.6, 6, 16], [2.6, 6, 16]] as const) glimmer(at(m, x, y, MOON.end - 1.4), 4, power, NIGHT);
    glimmer(at(m, 0, 17, FAR + 9), 12, 2.6, NIGHT);
    glimmer(at(m, -6, 21, 12), 8, 3, NIGHT);
    glimmer(at(m, 0, 5.4, NEAR - 0.8), 3, 1.6, NIGHT);
  },

  // Out over the water behind the boat, and through the moon.
  stops: [
    { at: 0, eye: [0, EYE, NEAR], look: [0, EYE, NEAR - 20], roll: 0 },
    { at: 0.16, eye: [-1.6, -3.9, 31.5], look: [2.6, -4, 8], roll: 0 },
    { at: 0.38, eye: [-3.2, -2.8, 26.4], look: [1.6, 0, -20], roll: 0 },
    { at: 0.5, eye: [-2.6, -3.4, 21], look: [0.8, -0.8, -26], roll: 0 },
    { at: 0.68, eye: [-0.8, -4.6, 3], look: [0, -3.4, -44], roll: 0 },
    { at: 0.85, eye: [0, ABOVE - HALF, -20], look: [0, ABOVE - HALF, -46], roll: 0 },
    { at: 1, eye: [0, ABOVE - HALF, MOON.end + 0.01], look: [0, ABOVE - HALF, MOON.end - 20], roll: 0 },
  ],
  pace: { in: 70, out: 70 },
  way: { m: new Matrix4().makeTranslation(0, MOON.up - HALF, MOON.end + 0.01), w: 2 * MOON.r, h: 2 * MOON.r, kind: "moon", opens: [0.54, 0.86] },

  headline: { lines: [name], at: 0.38, widest: 0.42, tallest: 0.24, middle: 0.17, glow: 1.4, names: [{ text: lines[0], at: [0, 9.8, FAR], tall: 1.6 }, { text: lines[1], at: [0, 8.2, FAR], tall: 1.6 }, { text: note, at: [0, 6.8, FAR], tall: 1.15 }] },
  route: {
    g: 0,
    pts: [[0, QUAY, NEAR], [0.4, QUAY, 30], [2.2, QUAY, 22.9], [4, 0.95, 22.1]],
    marks: [[-0.1, 0], [0, 1], [0.1, 2], [0.18, 3]],
  },
  boat: [{ at: 0.18, x: 4, z: 20, turn: 0 }, { at: 0.38, x: 4, z: 12, turn: 0.16 }, { at: 0.5, x: 2.4, z: 5, turn: 0.16 }, { at: 0.68, x: 0.5, z: -12, turn: 0.04 }, { at: 0.85, x: 0, z: -32, turn: 0 }],
  views: [0.38, 0.85],
};
