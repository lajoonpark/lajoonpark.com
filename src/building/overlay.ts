/* The page's own links, laid exactly over what's painted in the building. */
import { type PerspectiveCamera, Vector3 } from "three";
import { fontOf, PAINTED } from "../lib/type";
import { poseAt } from "./camera";
import type { LinkId, P3, SceneDef, Spot } from "./types";

/** How far from the headline's spot its links can still be pressed. The words have broken apart by then. */
const REACH = 0.06;
/** How far a painted capital rises above its foot, as a share of the text's size. */
const CAPITAL = PAINTED.capital;

/** Every link in a scene. `widthOf` gives a text's width in ems. */
export function spotsIn(def: SceneDef, widthOf: (text: string) => number): Spot[] {
  const { headline } = def;
  if (!headline?.names) return [];
  const { eye, look } = poseAt(def, headline.at, 0), right = new Vector3(...look).sub(new Vector3(...eye)).cross(new Vector3(0, 1, 0)).normalize();
  return headline.names.flatMap(({ text, at: [x, y, z], tall, link }): Spot[] => {
    if (!link) return [];
    const half = (widthOf(text) * tall) / 2;
    const corner = (side: number, up: number): P3 => [x + right.x * half * side, y + up * tall * CAPITAL, z + right.z * half * side];
    return [{ link, corners: [corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1)], from: headline.at - REACH, to: headline.at + REACH }];
  });
}

type Pixel = [number, number];
/** The part of a shape that's in the window. What hangs out of it can be much wider than what you see. */
function inside(shape: Pixel[], window: Pixel): Pixel[] {
  for (const axis of [0, 1] as const) for (const [edge, side] of [[0, 1], [window[axis], -1]] as const) {
    const far = (p: Pixel) => (p[axis] - edge) * side;
    shape = shape.flatMap((p, i) => {
      const q = shape[(i + 1) % shape.length]!, a = far(p), b = far(q), cross = (): Pixel => { const t = a / (a - b); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
      return a >= 0 ? (b >= 0 ? [p] : [p, cross()]) : b >= 0 ? [cross()] : [];
    });
  }
  return shape;
}

const point = new Vector3();

/** The window's rectangle around a spot, in pixels, or nothing when it can't be pressed from here. */
export function frame(spot: Pick<Spot, "corners" | "from" | "to">, progress: number, camera: PerspectiveCamera, width: number, height: number) {
  if (progress < spot.from || progress > spot.to) return;
  const seen: Pixel[] = [];
  for (let i = 0; i < spot.corners.length; i += 4) {
    const shape: Pixel[] = [];
    for (const corner of spot.corners.slice(i, i + 4)) {
      point.set(...corner).applyMatrix4(camera.matrixWorldInverse);
      if (point.z > -camera.near) return;
      point.applyMatrix4(camera.projectionMatrix);
      shape.push([(point.x / 2 + 0.5) * width, (0.5 - point.y / 2) * height]);
    }
    seen.push(...inside(shape, [width, height]));
  }
  if (!seen.length) return;
  const xs = seen.map(([x]) => x), ys = seen.map(([, y]) => y), left = Math.min(...xs), top = Math.min(...ys);
  const box = { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
  return box.width > 8 && box.height > 8 ? box : undefined;
}

/** Lays a link over a rectangle of the window. */
export function moveOver(link: HTMLElement, box: NonNullable<ReturnType<typeof frame>>) {
  for (const [side, value] of Object.entries(box)) link.style.setProperty(`--${side}`, `${value.toFixed(1)}px`);
}

export function createOverlay(stage: HTMLElement, scenes: SceneDef[]) {
  const context = document.createElement("canvas").getContext("2d")!, links = new Map<LinkId, HTMLElement>();
  for (const link of document.querySelectorAll<HTMLElement>("[data-spot]")) links.set(link.dataset.spot as LinkId, link);
  const widthOf = (text: string) => {
    context.font = fontOf(PAINTED, 100);
    return context.measureText(text).width / 100;
  };
  let all: Spot[][] | undefined, before = "";

  return {
    /** Puts the links of the scene on screen where they are now, and the others out of the way. */
    place(scene: number, progress: number, camera: PerspectiveCamera) {
      all ??= scenes.map((def) => spotsIn(def, widthOf));
      const now = new Map(all[scene]!.map((spot) => [spot.link, frame(spot, progress, camera, stage.clientWidth, stage.clientHeight)]));
      const key = [...now].map(([id, box]) => id + (box ? Object.values(box).map((v) => v.toFixed(1)).join() : "")).join();
      if (key === before) return;
      before = key;
      for (const [id, link] of links) {
        const box = now.get(id);
        link.toggleAttribute("data-here", !!box);
        if (box) moveOver(link, box);
      }
    },

    /** The place where a link can be pressed. */
    placeOf(link: string | undefined): number | undefined {
      for (const [i, def] of scenes.entries()) {
        const spot = spotsIn(def, widthOf).find((s) => s.link === link);
        if (spot) return i + Math.min(1, (spot.from + spot.to) / 2);
      }
    },
  };
}
