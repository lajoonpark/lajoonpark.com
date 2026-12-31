import { Matrix4 } from "three";
import { PROJECTS } from "../../lib/words";
import { at, gravity, HALF, PASSAGE, passageEnd } from "../kit";
import { MAT, type P3, type SceneDef } from "../types";

const NEAR = 42, FAR = -42, WIDE = 34, HIGH = 35;
/** One square of the board, how much wider its slabs are than that, so that their corners touch, and how high they are over the water. */
const SQUARE = 7, OVER = 0.5, SLAB = 0.45;
/** The middle of a file or a rank, from 0 to 7. */
const mid = (i: number) => (i - 3.5) * SQUARE;
/** The figure crosses the board as a bishop does, over the white squares in the middle. */
const BISHOP = Array.from({ length: 8 }, (_, k): [number, number] => [k % 2 ? 4 : 3, 7 - k]);
const LAST = FAR - PASSAGE.deep + 0.01, CYAN: P3 = [0.16, 0.86, 0.84], RED: P3 = [1, 0.13, 0.07], COLD: P3 = [0.7, 0.84, 1];
/** Who still stands where: file, then rank. */
const PIECES: [string, number, number][] = [
  ["light-rook", 0, 7], ["light-knight", 1, 5], ["light-queen", 0, 4], ["light-king", 0, 3], ["light-bishop", 0, 2], ["light-rook", 0, 0], ["light-pawn", 1, 7], ["light-pawn", 2, 4], ["light-pawn", 1, 2], ["light-pawn", 2, 1],
  ["dark-rook", 7, 7], ["dark-knight", 6, 6], ["dark-bishop", 7, 5], ["dark-queen", 7, 4], ["dark-king", 7, 2], ["dark-rook", 7, 0], ["dark-pawn", 6, 4], ["dark-pawn", 5, 3], ["dark-pawn", 6, 1],
];
const { name, lines } = PROJECTS.collateral;
/** The same number every time for the same square. */
const chance = (i: number, j: number, k: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };

/** The city hangs from the ceiling as well: over which column of the board, how far down the room, and how high over the water it ends. The name is painted across all of it. */
const HANGING = [[2, -3, 17.4], [5, 3.4, 16.4], [4, -12, 19.6], [1, -16, 19.4], [3, -21, 21.6], [6, -23, 20.6]] as const;

/** A chessboard as a drowned city. The white squares are concrete, the black ones are water, and it rains. */
export const collateral: SceneDef = {
  id: "collateral",
  mist: 0.4,
  size: { near: NEAR, far: FAR, bare: true },
  air: { nx: 48, ny: 28, nz: 72, min: [-WIDE - 1, -9, LAST - 1], max: [WIDE + 1, HIGH - HALF + 1, NEAR + 1] },
  water: { up: [0, 1, 0], level: -HALF, shine: 0.05, deep: 1, rain: true },

  build({ box, glimmer, plate, shell, statue, tunnel }) {
    const m = gravity(0), { half } = PASSAGE;
    shell(WIDE, HIGH, 0.1);
    plate(m, [0, 0, 0], [1, 0, 0], [0, 0, -1], [[-WIDE, -NEAR], [WIDE, -NEAR], [WIDE, -FAR], [-WIDE, -FAR]], MAT.floor, { texel: 0.25, round: false });

    // The board. Its white squares carry the city, which is highest at the sides and gives way to the pieces and the figure.
    const taken = new Set([...BISHOP, ...PIECES.map(([, i, j]) => [i, j] as const)].map(String)), top = MAT.step;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = mid(i), z = mid(j), white = (i + j) % 2 === 0, w = (SQUARE + OVER) / 2;
      if (white) box(m, x - w, x + w, 0, SLAB, z - w, z + w, MAT.wall, { top, texel: 0.05, skip: "B" });
      if (taken.has(String([i, j]))) continue;
      // Between them, in the middle of the board, there's only water.
      if (!white && i > 1 && i < 6) continue;
      const floor = white ? SLAB : 0, side = Math.abs(i - 3.5) / 3.5, tall = (white ? 1.2 : 0.7) + (j > 4 ? 1.6 : 4.2) * side * chance(i, j, 1) + (i > 1 && i < 6 && Math.abs(i - 3.5) < 1 ? 0 : 1.4 * chance(i, j, 9));
      // One block with a lower one against it, sometimes with a third on top.
      const a = 1.7 + chance(i, j, 2) * 1.1, b = 1.5 + chance(i, j, 3) * 1.2, s = chance(i, j, 4) < 0.5 ? -1 : 1, t = chance(i, j, 5) < 0.5 ? -1 : 1;
      box(m, x - a, x + a, floor, floor + tall, z - b, z + b, MAT.wall, { top, texel: 0.06, skip: "B" });
      const c = x + s * (a + 0.35), d = z + t * 0.5;
      box(m, c - 0.7, c + 0.7, floor, floor + tall * 0.45, d - 1.3, d + 1.3, MAT.wall, { top, texel: 0.06, skip: "B" });
      if (chance(i, j, 6) < 0.55) box(m, x - a * 0.55, x + a * 0.45, floor + tall, floor + tall * 1.35, z - b * 0.5, z + b * 0.55, MAT.wall, { top, texel: 0.06, skip: "B" });
    }
    // The way in and the way out are on the same level as the board.
    for (const [z0, z1] of [[mid(7) + 3, NEAR], [FAR, mid(0) - 3]] as const) box(m, -half, half, 0, SLAB, z0, z1, MAT.wall, { top, texel: 0.05, skip: "BFK" });
    box(m, mid(3) - 1.4, half, 0, SLAB - 0.004, mid(7) + 2, mid(7) + 5.2, MAT.wall, { top, texel: 0.05, skip: "B" });
    box(m, -half, mid(4) + 1.4, 0, SLAB - 0.004, mid(0) - 5.2, mid(0) - 2, MAT.wall, { top, texel: 0.05, skip: "B" });

    // The wall at the end is a board too, and so is the ceiling. Every other square stands out of it.
    const lip = SLAB + 2 * half;
    plate(m, [0, 0, FAR], [1, 0, 0], [0, 1, 0], [[-WIDE, 0], [-half, 0], [-half, lip], [half, lip], [half, 0], [WIDE, 0], [WIDE, HIGH], [-WIDE, HIGH]], MAT.wall, { texel: 0.09, round: false });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0 && !((i === 3 || i === 4) && j === 0)) box(m, mid(i) - SQUARE / 2, mid(i) + SQUARE / 2, j * SQUARE, (j + 1) * SQUARE, FAR, FAR + 1.6, MAT.wall, { texel: 0.08, skip: "K" });
    for (let i = 0; i < 9; i++) box(m, (i - 4) * SQUARE - 0.4, (i - 4) * SQUARE + 0.4, HIGH - 2.6, HIGH, FAR, NEAR, MAT.wall, { texel: 0.12, skip: "TFK" });
    for (let j = 0; j < 12; j++) box(m, -WIDE, WIDE, HIGH - 2.2, HIGH, FAR + (j + 0.5) * SQUARE - 0.4, FAR + (j + 0.5) * SQUARE + 0.4, MAT.wall, { texel: 0.12, skip: "TRL" });
    for (const s of [-1, 1]) for (let j = 0; j < 6; j++) box(m, Math.min(s * WIDE, s * (WIDE - 2)), Math.max(s * WIDE, s * (WIDE - 2)), 0, HIGH, FAR + 7 + j * 14 - 1.2, FAR + 7 + j * 14 + 1.2, MAT.wall, { texel: 0.1, skip: s > 0 ? "TBR" : "TBL" });
    for (const [i, z, low] of HANGING) {
      const s = i % 2 ? 1 : -1;
      box(m, mid(i) - 3.6, mid(i) + 3.6, low, HIGH, z - 2.6, z + 2.6, MAT.wall, { texel: 0.12, skip: "T" });
      box(m, mid(i) + s * 1.7 - 2.6, mid(i) + s * 1.7 + 2.6, low + 3.2, HIGH, z + 2.6, z + 4.4, MAT.wall, { texel: 0.12, skip: "TK" });
      box(m, mid(i) - s * 1.4 - 1.5, mid(i) - s * 1.4 + 1.5, low - 1.7, low, z - 1.5, z + 1.7, MAT.wall, { texel: 0.12, skip: "T" });
    }
    tunnel(SLAB + half - HALF, 0.35, COLD);

    for (const [shape, i, j] of PIECES) {
      const light = shape.startsWith("light"), size = (SQUARE / 100) * 1.36;
      statue(shape, m.clone().multiply(new Matrix4().makeRotationY(light ? Math.PI / 2 : -Math.PI / 2).setPosition(mid(i) + (light ? -1.2 : 1.2), -0.25, mid(j))).multiply(new Matrix4().makeScale(size, size, size)));
    }

    // One side of the room is cyan and the other is red. Only a little cold light comes down from the ceiling.
    for (const [s, color, power] of [[-1, CYAN, 1], [1, RED, 1.25]] as const) for (let k = 0; k < 4; k++) {
      glimmer(at(m, s * 30.8, 5 + (k % 2) * 9, mid(1) + k * 14, 1), 7, 1.5 * power, color);
      glimmer(at(m, s * 15.8, 1.3, mid(0) + 5 + k * 14, 1), 5, 4 * power, color);
      // Paler from the middle, so that what stands there is still concrete.
      glimmer(at(m, s * 11, 15, mid(0) + 12 + k * 13, 1), 4, 3.2, s < 0 ? [0.5, 0.92, 0.95] : [1, 0.5, 0.42]);
    }
    for (let k = 0; k < 4; k++) for (const x of [-7, 7]) glimmer(at(m, x * 1.5, HIGH - 1.4, -31.5 + k * 21), 5, 3.2, COLD);
    glimmer(at(m, 0, 17, FAR + 13), 14, 2.4, COLD);
    // From over your head as you come out, so that whoever looks your way has a face.
    for (const s of [-1, 1]) glimmer(at(m, s * 7, 19, NEAR - 5), 9, 3, COLD);
  },

  // Out of the passage, up to where you see both sides, and then down the middle of the board after the figure.
  stops: [
    { at: 0, eye: [0, SLAB + PASSAGE.half - HALF, NEAR], look: [0, SLAB + PASSAGE.half - HALF, NEAR - 20], roll: 0 },
    { at: 0.17, eye: [0.2, -3.2, 34.5], look: [0, -3.4, 0], roll: 0 },
    { at: 0.36, eye: [0, 1.6, 31], look: [0, -1.4, -20], roll: 0 },
    { at: 0.48, eye: [-0.8, 0.4, 22], look: [0.6, -2.2, -26], roll: 0 },
    { at: 0.62, eye: [-1.6, -2.4, 3.5], look: [1.2, -2.6, -36], roll: 0 },
    { at: 0.76, eye: [0.8, -3.6, -17], look: [0, -4.4, -50], roll: 0 },
    { at: 0.88, eye: [0.2, -4.8, -38], look: [0, -4.95, -62], roll: 0 },
    { at: 1, eye: [0, SLAB + PASSAGE.half - HALF, LAST], look: [0, SLAB + PASSAGE.half - HALF, LAST - 20], roll: 0 },
  ],
  pace: { in: 70, out: 70 },
  way: passageEnd(FAR, SLAB + PASSAGE.half - HALF),

  headline: { lines: [name], at: 0.36, widest: 0.56, tallest: 0.24, middle: 0.17, glow: 1.6, names: [{ text: lines[0], at: [0.4, 2.4, FAR + 1.6], tall: 2.15 }, { text: lines[1], at: [0.4, 0.2, FAR + 1.6], tall: 2.15 }] },
  route: {
    g: 0,
    pts: [[0, SLAB, NEAR], [0, SLAB, mid(7) + 4.5], ...BISHOP.map(([i, j]): P3 => [mid(i) * 0.8, SLAB, mid(j)]), [0, SLAB, mid(0) - 5], [0, SLAB, LAST]],
    marks: [[-0.1, 0], [0.17, 2.4], [0.36, 4.6], [0.48, 5.8], [0.62, 7.6], [0.76, 10], [0.9, 11]],
  },
  views: [0.36, 0.62],
};
