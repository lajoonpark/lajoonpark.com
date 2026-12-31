/* The end of the building: an ordinary page, lying in the last opening. It isn't drawn there. The canvas has a hole where the opening is,
   and the real page is under it, turned and scaled the way it would be if it were really in there. When you arrive, it's simply the page. */
import { Matrix4, type PerspectiveCamera, Vector3 } from "three";
import { WORDS } from "../lib/words";
import { fieldOfView, type Pose } from "./camera";
import type { SceneDef, Way } from "./types";
import { createWalkers } from "./walkers";
import { distanceTo, windowOf } from "./ways";

/** How much of the opening the longer side of a window fills. Then you no longer see its edges when you stand in front of it. */
const FILLS = 0.985;
/** From where on every shape of window goes its own distance. */
const SLOWS = 0.7;
/** The building's own words and sounds fade between these two. From the last on, the page can be used. */
const LEAVES = 0.88, THERE = 0.96;
/** Closer to its place than this, in pixels, the page is put right there. Then its letters are as sharp as on any other page. */
const NEAR = 0.3;

const ease = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

/** How far in front of it a page fits the window exactly. */
export const restOf = ({ w }: Way, aspect: number) => (w * FILLS * Math.min(1, 1 / aspect)) / 2 / Math.tan((fieldOfView(aspect) * Math.PI) / 360);

/** How much of you is still in the building, from 0 to 1. */
export const insideAt = ({ way }: SceneDef, progress: number) => (way.kind === "page" ? 1 - ease(LEAVES, THERE, progress) : 1);

/** Every shape of window stops at its own distance from the page. Before that, all of them take the same path. */
export function settle({ way, stops }: SceneDef, pose: Pose, progress: number, aspect: number): Pose {
  if (way.kind !== "page") return pose;
  const back = (restOf(way, aspect) - distanceTo(way, stops.at(-1)!.eye)) * ease(SLOWS, 1, progress), away = new Vector3().setFromMatrixColumn(way.m, 2).multiplyScalar(back);
  const moved = ([x, y, z]: Pose["eye"]) => [x + away.x, y + away.y, z + away.z] as const;
  return { ...pose, eye: moved(pose.eye), look: moved(pose.look) };
}

/** From a pixel of the page to where that is in the window, the way CSS wants it. */
export function lyingAt({ m, w }: Way, camera: PerspectiveCamera, width: number, height: number): number[] {
  const pixel = (w * FILLS) / Math.max(width, height);
  const page = m.clone().multiply(new Matrix4().makeScale(pixel, -pixel, 1)).multiply(new Matrix4().makeTranslation(-width / 2, -height / 2, 0));
  const all = new Matrix4().makeScale(width / 2, -height / 2, 1).multiply(new Matrix4().makeTranslation(1, -1, 0)).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(page).elements;
  // It's flat, so only its last number says how far away anything is.
  return all.map((v, i) => (i % 4 === 2 || (i > 7 && i < 12) ? Number(i === 10) : v / all[15]!));
}

export function createPage(page: HTMLElement) {
  const root = document.documentElement, canvas = page.querySelector("canvas")!, walkers = createWalkers(canvas, WORDS.name), controls = page.querySelector<HTMLElement>("[data-controls]")!;
  let before = "", drawn = "";
  const put = (transform: string) => { if (transform !== before) page.style.transform = before = transform; };
  controls.inert = true;

  return {
    /** Puts the page where the opening is, seen from here. Gives back whether that's exactly the window, so there's nothing else left to see. */
    update(def: SceneDef, progress: number, clock: number, camera: PerspectiveCamera, width: number, height: number): boolean {
      const { way } = def, seen = way.kind === "page" && !!windowOf(way, camera), there = seen && progress >= THERE;
      root.toggleAttribute("data-page", seen);
      if (there !== root.hasAttribute("data-there")) controls.inert = !root.toggleAttribute("data-there");
      root.style.setProperty("--inside", insideAt(def, progress).toFixed(3));
      if (!seen) return false;
      const on = lyingAt(way, camera, width, height), arrived = [[0, 0], [width, 0], [width, height], [0, height]].every(([x, y]) => {
        const far = on[3]! * x! + on[7]! * y! + on[15]!;
        return Math.hypot((on[0]! * x! + on[4]! * y! + on[12]!) / far - x!, (on[1]! * x! + on[5]! * y! + on[13]!) / far - y!) < NEAR;
      });
      put(arrived ? "none" : `matrix3d(${on.map((v) => v.toPrecision(9)).join()})`);
      const now = `${clock} ${canvas.clientWidth} ${devicePixelRatio}`;
      if (now !== drawn) walkers.draw(clock, canvas.clientWidth);
      drawn = now;
      return arrived;
    },
  };
}
