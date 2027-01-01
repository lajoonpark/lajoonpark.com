/* Turns a position on the page into a place in the building. 1.52 is just past halfway through the second scene. */
import { LEAP } from "./scroll";
import type { SceneDef } from "./types";

/** One scene's section of the page, in pixels. */
export interface Part { top: number; height: number }

/** From 0 at the top of the page to the number of scenes at the very bottom, where the page at the end begins. */
export function placeOf(scrollY: number, parts: Part[]): number {
  let i = 0;
  while (i < parts.length - 1 && scrollY >= parts[i + 1]!.top) i++;
  return i + Math.min(1, Math.max(0, (scrollY - parts[i]!.top) / parts[i]!.height));
}

/** The page position of a place. */
export function scrollFor(place: number, parts: Part[]): number {
  const { scene, progress } = sceneAt(place, parts.length);
  return parts[scene]!.top + progress * parts[scene]!.height;
}

export function sceneAt(place: number, count: number): { scene: number; progress: number } {
  const scene = Math.min(count - 1, Math.max(0, Math.floor(place)));
  return { scene, progress: place - scene };
}

/** How far you can go towards a place. Until the next scene on the way is ready, you wait in front of its opening, where it's still dark. */
export function holdAt(place: number, ready: boolean[], from = place): number {
  const { scene: goal } = sceneAt(place, ready.length), before = ready.lastIndexOf(true, sceneAt(from, ready.length).scene);
  let here = before >= 0 ? before : ready.indexOf(true);
  while (here !== goal) {
    const next = here + Math.sign(goal - here);
    if (!ready[next]) return next > here ? here + 0.99 : here + 0.001;
    here = next;
  }
  return place;
}

/** The scene to load first on the way to a place: the next one, or the one you jumped to when that's too far to go through everything. */
export function nextOn(at: number, goal: number): number {
  const [here, there] = [Math.floor(at), Math.floor(goal)];
  return Math.abs(goal - at) > LEAP ? there : here + Math.sign(there - here);
}

/** For people who want less motion: the closest of the few places worth standing. */
export function nearestView(place: number, scenes: SceneDef[], ready = scenes.map(() => true)): number {
  const views = scenes.flatMap((scene, i) => (ready[i] ? scene.views.map((at) => i + at) : []));
  return views.reduce((a, b) => (Math.abs(b - place) < Math.abs(a - place) ? b : a));
}
