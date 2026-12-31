/* A scene's words as flat text, the size of the window. The room projects them onto its walls. */
import { PerspectiveCamera, Vector3 } from "three";
import { fontOf, PAINTED } from "../lib/type";
import { aim, fieldOfView, poseAt } from "./camera";
import type { SceneDef } from "./types";

type Headline = NonNullable<SceneDef["headline"]>;

/** Wide enough to stay sharp on the walls you pass closely. */
export const PAINT_WIDTH = 2560;

const { leading: LEADING, capital: CAPITAL, tighter: TIGHTER } = PAINTED;
/** How far the dark around a name spreads, in ems. */
const SOFT = 0.7;

/** What you see from the headline's spot, in a window of that shape. */
function spot(def: SceneDef, aspect: number) {
  const camera = new PerspectiveCamera(fieldOfView(aspect), aspect);
  aim(camera, poseAt(def, def.headline!.at, 0));
  return camera;
}

/** Takes line widths in ems. Gives back the text size and each line's baseline, as shares of the window's height. */
export function fitHeadline(widths: number[], aspect: number, { widest, tallest, middle }: Pick<Headline, "widest" | "tallest" | "middle">): { size: number; baselines: number[] } {
  if (!widths.length) return { size: 0, baselines: [] };
  const last = widths.length - 1;
  // In a window that's taller than it is wide, the words get more of its width, or they'd be tiny.
  const share = aspect < 1 ? Math.min(0.9, widest / aspect) : widest;
  const size = Math.min((share * aspect) / Math.max(...widths), tallest / (last * LEADING + 1));
  return { size, baselines: widths.map((_, i) => middle + (i - last / 2) * size * LEADING + (size * CAPITAL) / 2) };
}

/** Where each name is in the window, seen from the headline's spot: the middle of its baseline, and its size.
    All are shares of the window's height, `x` from the left and `y` from the top. */
export function placeNames(def: SceneDef, aspect: number): { text: string; x: number; y: number; size: number }[] {
  if (!def.headline?.names) return [];
  const camera = spot(def, aspect);
  return def.headline.names.map(({ text, at, tall }) => {
    const foot = new Vector3(...at).project(camera), head = new Vector3(at[0], at[1] + tall, at[2]).project(camera);
    return { text, x: (foot.x / 2 + 0.5) * aspect, y: 0.5 - foot.y / 2, size: (head.y - foot.y) / 2 };
  });
}

export const HEADLINE_FONT = fontOf(PAINTED, 100);

/** Red is paint. Green is where the concrete behind it is darkened. */
export function drawHeadline(def: SceneDef, headline: Headline, aspect: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d")!, { lines } = headline;
  canvas.width = PAINT_WIDTH;
  canvas.height = Math.round(PAINT_WIDTH / aspect);
  const setFont = (px: number) => {
    context.font = fontOf(PAINTED, px);
    context.letterSpacing = `${-px * TIGHTER}px`;
  };
  setFont(100);
  const { size, baselines } = fitHeadline(lines.map((line) => context.measureText(line).width / 100), aspect, headline);

  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#f00";
  context.textAlign = "center";
  setFont(size * canvas.height);
  lines.forEach((line, i) => context.fillText(line, canvas.width / 2, baselines[i]! * canvas.height));

  // The wall around the small ones is darkened, or they'd wash out in the light.
  context.letterSpacing = "0px";
  context.shadowColor = "#0f0";
  context.globalCompositeOperation = "lighter";
  for (const { text, x, y, size: tall } of placeNames(def, aspect)) {
    const px = tall * canvas.height;
    context.font = fontOf(PAINTED, px);
    context.shadowBlur = context.shadowOffsetX = 0;
    context.fillText(text, x * canvas.height, y * canvas.height);
    // Only the shadow lands on the canvas. The letters that throw it are far off to the left.
    context.shadowBlur = px * SOFT;
    context.shadowOffsetX = canvas.width * 2;
    for (let i = 0; i < 3; i++) context.fillText(text, x * canvas.height - canvas.width * 2, y * canvas.height);
  }
  return canvas;
}
