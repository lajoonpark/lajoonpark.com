/* A scene's words as flat text, the size of the window. The room projects them onto its walls. */
import { type Alphabet, fontOf, PAINTED, TYPED } from "../lib/type";
import type { LinkId, SceneDef } from "./types";

type Headline = NonNullable<SceneDef["headline"]>;

/** Wide enough to stay sharp on the walls you pass closely. */
export const PAINT_WIDTH = 2560;

/** Windows narrower than this only have the first block of text, and that's bigger. Everything else is on the page at the end. */
const TALL = 0.85;
/** How big the small text is, as a share of the window's height, in a wide window and in a tall one. */
const SMALL = 0.02, SMALL_IN_TALL = 0.026;
/** How far the first line of text is under the name, and how far apart two blocks are, one under another and side by side, in ems of the small text. */
const BELOW = 2, APART = 0.6, GAP = 2;

/** Where a text's ink starts, and how wide it is, in ems. */
export interface Ink { left: number; width: number }
export type Measure = (text: string, alphabet: Alphabet) => Ink;
/** One line: where it starts on its baseline, and its size, as shares of the window's height. `x` is from the left and `y` from the top. */
export interface Line { text: string; x: number; y: number; size: number; width: number; alphabet: Alphabet; link?: LinkId }

/** Takes line widths in ems. Gives back the text size and each line's baseline, as shares of the window's height. */
export function fitHeadline(widths: number[], aspect: number, { widest, tallest, middle }: Pick<Headline, "widest" | "tallest" | "middle">): { size: number; baselines: number[] } {
  const last = widths.length - 1, { leading, capital } = PAINTED;
  // In a window that's taller than it is wide, the words get more of its width, or they'd be tiny.
  const share = aspect < 1 ? Math.min(0.9, widest / aspect) : widest;
  const size = Math.min((share * aspect) / Math.max(...widths), tallest / (last * leading + 1));
  return { size, baselines: widths.map((_, i) => middle + (i - last / 2) * size * leading + (size * capital) / 2) };
}

/** Everything that's painted in a scene. The name is in the middle of the window. All other text hangs from its left edge, in two columns if they fit:
    the second one ends where the name does. */
export function layOut({ lines, text = [], clears = 0, ...fits }: Headline, aspect: number, measure: Measure): Line[] {
  const tall = aspect < TALL, names = lines.map((line) => line.toUpperCase()), inks = names.map((name) => measure(name, PAINTED)), widths = inks.map(({ width }) => width);
  const { size, baselines } = fitHeadline(widths, aspect, fits), wide = Math.max(...widths) * size, left = (aspect - wide) / 2;
  const all: Line[] = names.map((name, i) => ({ text: name, x: left - inks[i]!.left * size, y: baselines[i]!, size, width: widths[i]! * size, alphabet: PAINTED }));
  if (!text.length) return all;

  const rows = tall ? [text[0]!.slice(0, 1)] : text, widthOf = (line: string) => measure(line, TYPED).width;
  const columns = [0, 1].map((i) => Math.max(0, ...rows.flatMap((row) => row[i]?.lines.map(widthOf) ?? [])));
  const small = Math.min(tall ? SMALL_IN_TALL : SMALL, wide / (columns[1] ? columns[0]! + GAP + columns[1]! : columns[0]!)), starts = [left, left + wide - columns[1]! * small];
  let y = baselines.at(-1)! + small * (BELOW + (tall ? clears : 0));
  for (const row of rows) {
    row.forEach(({ lines, link }, column) => lines.forEach((line, i) => all.push({ text: line, x: starts[column]!, y: y + i * small * TYPED.leading, size: small, width: widthOf(line) * small, alphabet: TYPED, link })));
    y += (Math.max(...row.map(({ lines }) => lines.length)) * TYPED.leading + APART) * small;
  }
  return all;
}

/** Measures with the browser's own fonts. */
export function createMeasure(): Measure {
  const context = document.createElement("canvas").getContext("2d")!;
  return (text, alphabet) => {
    context.font = fontOf(alphabet, 100);
    const { width, actualBoundingBoxLeft: before, actualBoundingBoxRight: after } = context.measureText(text);
    // Every typed letter is as wide as any other, so there the letters line up and not their ink.
    return alphabet === TYPED ? { left: 0, width: width / 100 } : { left: -before / 100, width: (before + after) / 100 };
  };
}

export const FONTS = [PAINTED, TYPED].map((alphabet) => fontOf(alphabet, 100));

/** Red is paint. */
export function drawHeadline(headline: Headline, aspect: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d")!;
  canvas.width = PAINT_WIDTH;
  canvas.height = Math.round(PAINT_WIDTH / aspect);
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#f00";
  for (const { text, x, y, size, alphabet } of layOut(headline, aspect, createMeasure())) {
    context.font = fontOf(alphabet, size * canvas.height);
    context.fillText(text, x * canvas.height, y * canvas.height);
  }
  return canvas;
}
