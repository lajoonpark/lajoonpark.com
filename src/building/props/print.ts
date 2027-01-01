/* What's on the airmail letters: a striped border, a stamp, and lines in a hand that nobody can read. */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from "three";
import type { Rest } from "../pause";

/** Two across and two down. The last one is the letter that became the boat. */
const TILE = { w: 1024, h: 704 }, RED = "#c4473d", BLUE = "#3d5ea8", INK = "#2b2e3a";
export const PRINTS = 3;
/** The part of the picture that a print is in, with a little left off so that no other one shows at its edges. */
export const tileOf = (i: number): [number, number, number, number] => [(i % 2) / 2 + 0.001, Math.floor(i / 2) / 2 + 0.001, 0.498, 0.498];

export async function drawPrints(rest: Rest): Promise<CanvasTexture> {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d")!, { w, h } = TILE;
  let seed = 41;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  canvas.width = w * 2;
  canvas.height = h * 2;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.lineCap = context.lineJoin = "round";

  /** Slanted stripes along a bar: red, nothing, blue, nothing. */
  function stripes(x: number, y: number, long: number, thick: number, down: boolean) {
    const each = 44;
    context.save();
    context.beginPath();
    context.rect(x, y, down ? thick : long, down ? long : thick);
    context.clip();
    for (let k = -2; k * each < long + thick; k++) {
      const from = k * each;
      context.fillStyle = k & 1 ? BLUE : RED;
      context.beginPath();
      for (const [along, across] of [[from, 0], [from + each * 0.56, 0], [from + each * 0.56 - thick * 0.6, thick], [from - thick * 0.6, thick]] as const) context.lineTo(x + (down ? across : along), y + (down ? along : across));
      context.fill();
    }
    context.restore();
  }
  /** One line of handwriting: words of loops that lean to the right. */
  function scrawl(x: number, y: number, long: number, size: number) {
    context.strokeStyle = INK;
    context.lineWidth = size * 0.085;
    for (let at = x; at < x + long;) {
      const word = Math.min(x + long - at, size * (1.4 + chance() * 3.4));
      context.beginPath();
      context.moveTo(at, y);
      for (let end = at + word; at < end;) {
        const wide = size * (0.24 + chance() * 0.2), tall = size * (chance() < 0.24 ? 0.95 : 0.4 + chance() * 0.12) * (chance() < 0.12 ? -0.8 : 1);
        context.bezierCurveTo(at + wide * 0.9, y - tall * 0.5, at + wide * 1.15, y - tall, at + wide * 0.75, y - tall);
        context.bezierCurveTo(at + wide * 0.3, y - tall, at + wide * 0.4, y + size * 0.04, at + wide, y + (chance() - 0.5) * size * 0.06);
        at += wide;
      }
      context.stroke();
      at += size * 0.42;
    }
  }

  for (let i = 0; i <= PRINTS; i++) {
    context.setTransform(1, 0, 0, 1, (i % 2) * w, Math.floor(i / 2) * h);
    const edge = 34;
    if (i === PRINTS) {
      // Folded, only its lower edge still shows, along the hull.
      stripes(0, h - 46, w, 46, false);
      for (let line = 0; line < 8; line++) scrawl(60 + chance() * 20, 90 + line * 70, line === 7 ? 420 : 820 + chance() * 60, 46);
      await rest();
      continue;
    }
    for (const y of [0, h - edge]) stripes(0, y, w, edge, false);
    for (const x of [0, w - edge]) stripes(x, 0, h, edge, true);
    if (i < 2) {
      // The front of an envelope, with a stamp and its postmark.
      const [x, y] = [w - 220, 78];
      context.fillStyle = i ? BLUE : RED;
      context.fillRect(x, y, 128, 156);
      context.fillStyle = "#fff";
      for (let k = 0; k < 9; k++) for (const side of [0, 128]) { context.beginPath(); context.arc(x + side, y + 6 + k * 18, 5, 0, 7); context.fill(); }
      for (let k = 0; k < 8; k++) for (const side of [0, 156]) { context.beginPath(); context.arc(x + 1 + k * 18, y + side, 5, 0, 7); context.fill(); }
      context.globalAlpha = 0.85;
      context.beginPath();
      context.arc(x + 64, y + 78, 34, 0, 7);
      context.fill();
      context.globalAlpha = 0.7;
      context.strokeStyle = INK;
      context.lineWidth = 5;
      for (const r of [62, 46]) { context.beginPath(); context.arc(x - 30, y + 92, r, 0, 7); context.stroke(); }
      for (let k = 0; k < 4; k++) { context.beginPath(); for (let u = 0; u <= 20; u++) context.lineTo(x - 270 + u * 9, y + 58 + k * 22 + Math.sin(u * 0.9) * 6); context.stroke(); }
      context.globalAlpha = 1;
      for (let line = 0; line < 4; line++) scrawl(300 + line * 14, 350 + line * 78, (line === 3 ? 260 : 380) + chance() * 90, 54);
      scrawl(84, 100, 210, 30);
      scrawl(84, 142, 170, 30);
    } else for (let line = 0; line < 10; line++) scrawl(92, 112 + line * 54, line === 9 ? 330 : 780 + chance() * 60, 38);
    await rest();
  }
  const map = new CanvasTexture(canvas);
  return Object.assign(map, { flipY: false, colorSpace: NoColorSpace, anisotropy: 8, minFilter: LinearMipmapLinearFilter });
}
