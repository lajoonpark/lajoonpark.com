/* The figure once it's out of the building: flat, still made of characters, and walking over the letters of a name as if they were one more staircase. */
import { fontOf, PAINTED, TYPED } from "../lib/type";
import { FIGURE } from "./figures";
import { type Body, bodyAt, createClimb, type Joint, lapAt, type Walk } from "./gait";

/** The name's own measurements, in widths of its ink: a tall letter, a small one, how far the j hangs below the line, and the size of its font. The style sheet has the same ones. */
export const WORD = { capital: 0.1777, small: 0.1355, hangs: 0.0473, font: 1 / 4.5025 };
/** One metre, in widths of the word. */
export const METRE = 0.088;
/** The part of the page that the figure can be in, around the name. It's as wide as that and twice `ASIDE`, and goes from its small letters up. */
const ASIDE = 0.035, ABOVE = 0.185, BELOW = 0.004;
export const FRAME = { left: -ASIDE, width: 1 + 2 * ASIDE, height: ABOVE + WORD.capital - WORD.small + BELOW, foot: WORD.small - BELOW };

/** How far apart steps are, and the least and the most, in metres. The most is what it takes from the L to the a, and from one word to the other. How much of a foot stands on something, and how much higher or lower that may be than its middle.
    And how close it gets to something that's higher than this. */
const STRIDE = 0.62, SHORTEST = 0.32, LONGEST = 1.02, SOLE = 0.075, SLOPE = 0.085, WALL = 0.17, KNEE = 0.17;
/** How far down or up one step may go. The foot of the L is lower than that, so it steps over it. */
const DROP = 0.75;

export interface Step { x: number; y: number }

/** Where feet go, in metres from the start of the word and up from the line it stands on. `tops` is how high the ink is in each column, in widths of the word.
    There's one more step at each end that nobody ever takes. */
export function footing(tops: ArrayLike<number>): Step[] {
  const n = tops.length, column = (metres: number) => Math.round(metres * METRE * n), sole = column(SOLE), wall = column(WALL);
  /** How high someone stands there, if they can. Letters are round, so that's often on a slope. */
  const ground = (i: number) => {
    const here = tops[i];
    if (!here) return;
    for (let k = -wall; k <= wall; k++) {
      const above = ((tops[i + k] ?? 0) - here) / METRE;
      if (above > KNEE || (Math.abs(k) <= sole && Math.abs(above) > SLOPE)) return;
    }
    return here;
  };
  const good = Array.from({ length: n }, (_, i) => ground(i)), first = good.findIndex(Boolean), last = good.findLastIndex(Boolean);
  // It gets up on the last letter first, and only then stands at its end.
  let up = last;
  while (good[up - 1]) up--;
  // The most even way there of all: for every column, how uneven the best way to it is, and which one came before.
  const cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
  for (let i = first; good[i] && i - first <= column(SHORTEST); i++) cost[i] = 0;
  for (let i = first; i <= up; i++) if (good[i]) for (let k = Math.max(first, i - column(LONGEST)); k <= i - column(SHORTEST); k++) {
    if (!good[k] || Math.abs(good[i]! - good[k]!) / METRE > DROP) continue;
    const uneven = cost[k]! + ((i - k) / column(STRIDE) - 1) ** 2;
    if (uneven < cost[i]!) { cost[i] = uneven; from[i] = k; }
  }
  const way = [last];
  for (let i = up; i >= 0; i = from[i]!) way.unshift(i);
  const steps = way.map((i): Step => ({ x: i / n / METRE, y: good[i]! / METRE }));
  const [a, z] = [steps[0]!, steps.at(-1)!];
  return [{ ...a, x: a.x - STRIDE }, ...steps, { ...z, x: z.x + STRIDE }];
}

/** How high the ink is in each column of the word. */
function topsOf(word: string): Float32Array {
  const size = 400, wide = Math.round(size / WORD.font), high = Math.ceil(wide * WORD.capital) + 8, canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high }), context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.font = fontOf(PAINTED, size);
  context.fillText(word, context.measureText(word).actualBoundingBoxLeft, high - 8);
  const { data } = context.getImageData(0, 0, wide, high);
  return Float32Array.from({ length: wide }, (_, x) => {
    for (let y = 0; y < high - 8; y++) if (data[(y * wide + x) * 4 + 3]! > 127) return (high - 8 - y) / wide;
    return 0;
  });
}

/** From, to, and how thick at each end, seen from the side. */
type Part = [Joint, Joint, number, number];
const BODY: Part[] = [["neck", "crown", 0.1, 0.118], ["hips", "chest", 0.12, 0.145], ["chest", "neck", 0.125, 0.05]];
const limbs = (s: "L" | "R"): Part[] => [
  [`shoulder${s}`, `elbow${s}`, 0.056, 0.048], [`elbow${s}`, `hand${s}`, 0.045, 0.04], [`hip${s}`, `knee${s}`, 0.092, 0.064], [`knee${s}`, `ankle${s}`, 0.06, 0.044], [`ankle${s}`, `toe${s}`, 0.042, 0.036],
];
/** You see its right side. Its left arm and leg are behind it. */
const NEAR: Part[] = [...BODY, ...limbs("R")], FAR: Part[] = limbs("L");
/** One character, in metres, and how much of it is ink. */
const CELL = { w: 0.05, h: 0.063 }, FONT = 0.081;
/** Its colour on paper, and how far along the name it is at the start, from 0 to 1. */
const INK = "#0f0f0f", STARTS = 0.12;
/** How much of its colour whatever is behind it has. */
const BEHIND = 0.5;
/** It's typed in from the feet up on its first letter, and deleted from the head down on its last. How many steps that takes. */
const TYPING = 1.3;

/** Whether a point is in any of the parts. */
function covers(parts: Part[], { joints }: Body, x: number, y: number) {
  return parts.some(([from, to, thick, thickEnd]) => {
    const a = joints[from], b = joints[to], dx = b.x - a.x, dy = b.y - a.y, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t) < thick + (thickEnd - thick) * t;
  });
}
const chance = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

export type Walkers = ReturnType<typeof createWalkers>;

/** `canvas` lies over the word, where FRAME says. */
export function createWalkers(canvas: HTMLCanvasElement, word: string) {
  const context = canvas.getContext("2d")!;
  let walk: Walk | undefined;
  return {
    /** `width` is how wide the canvas is on the page, in pixels. */
    draw(clock: number, width: number, ratio = Math.min(2, devicePixelRatio)) {
      walk ??= createClimb(footing(topsOf(word)), STARTS);
      const w = Math.round(width * ratio), metre = (w / FRAME.width) * METRE, h = Math.round((w / FRAME.width) * FRAME.height);
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      else context.clearRect(0, 0, w, h);
      Object.assign(context, { font: fontOf(TYPED, metre * FONT), textAlign: "center", textBaseline: "middle" });
      const left = (-FRAME.left / METRE), foot = FRAME.foot / METRE;

      const body = bodyAt(walk, clock), { hips } = body.joints, { gone, left: rest } = lapAt(walk, clock), { chars } = FIGURE;
      const typed = Math.min(1, gone / TYPING, rest / TYPING), low = hips.y - 1, rows = 32, columns = 15;
      context.fillStyle = INK;
      // The characters move along with the body, so the ones in the middle of it hold still.
      for (let row = 0; row < rows * typed; row++) for (let column = -columns; column <= columns; column++) {
        const x = hips.x + column * CELL.w, y = low + (row + 0.5) * CELL.h, near = covers(NEAR, body, x, y);
        if (!near && !covers(FAR, body, x, y)) continue;
        const own = chance(column, row), tick = Math.floor(clock * (0.5 + own * 1.5) + own * 50);
        context.globalAlpha = near ? 1 : BEHIND;
        context.fillText(chars[Math.floor(chance(tick * 7.3, own * 977) * chars.length)]!, (x + left) * metre, h - (y - foot) * metre);
      }
      context.globalAlpha = 1;
    },
  };
}
