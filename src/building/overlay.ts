/* The page's own links, laid exactly over what's painted in the building. */
import { PerspectiveCamera, Vector3 } from "three";
import { aim, fieldOfView, poseAt } from "./camera";
import { createMeasure, layOut, type Measure } from "./headline";
import type { LinkId, P3, SceneDef, Spot } from "./types";

/** How far from the headline's spot its links can still be pressed. The words have broken apart by then. */
const REACH = 0.06;
/** How far what you can press reaches above and below a line, in ems of its text. */
const ABOVE = 1.1, BELOW = 0.45;

/** Every link in a scene, where it's painted in a window of this shape. */
export function spotsIn({ headline, ...def }: SceneDef, aspect: number, measure: Measure): Spot[] {
  if (!headline) return [];
  const camera = new PerspectiveCamera(fieldOfView(aspect), aspect), corner = new Vector3(), { at, wall = 0 } = headline;
  aim(camera, poseAt({ headline, ...def }, at, 0));
  /** What's on the wall at a point of the window. */
  const cast = (x: number, y: number): P3 => {
    corner.set((x / aspect) * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position);
    return corner.multiplyScalar((wall - camera.position.z) / corner.z).add(camera.position).toArray();
  };
  return layOut(headline, aspect, measure).flatMap(({ link, x, y, size, width }): Spot[] => {
    if (!link) return [];
    const top = y - size * ABOVE, bottom = y + size * BELOW;
    return [{ link, corners: [cast(x, bottom), cast(x + width, bottom), cast(x + width, top), cast(x, top)], from: at - REACH, to: at + REACH }];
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
  const measure = createMeasure(), links = new Map<LinkId, HTMLElement>();
  for (const link of document.querySelectorAll<HTMLElement>("[data-spot]")) links.set(link.dataset.spot as LinkId, link);
  let all: Spot[][] = [], shape = 0, before = "";

  return {
    /** Puts the links of the scene on screen where they are now, and the others out of the way. */
    place(scene: number, progress: number, camera: PerspectiveCamera) {
      if (shape !== camera.aspect) all = scenes.map((def) => spotsIn(def, (shape = camera.aspect), measure));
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
      const i = scenes.findIndex(({ headline }) => headline?.text?.flat().some((block) => block.link && block.link === link));
      return i < 0 ? undefined : i + scenes[i]!.headline!.at;
    },
  };
}
