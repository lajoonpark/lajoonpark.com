/** Where the camera is along its path, from 0 to 1, and how fast it's going each second. */
export interface Drift { at: number; speed: number }

/** Lower is heavier. 2.5 is the slider at 1.2: settled about 1.6 seconds after you stop. */
const STIFFNESS = 2.5;
/** So a jump to the bottom of the page is a long glide, not a blur. */
const FASTEST = 0.5;
const LONGEST_STEP = 0.05;

/** How much time to move on by. After a pause, such as a hidden tab, everything carries on instead of leaping. */
export const stepTime = (passed: number) => Math.min(LONGEST_STEP, Math.max(0, passed));

/** Moves the camera towards `goal` as if it had weight. The page itself scrolls normally. */
export function follow({ at, speed }: Drift, goal: number, dt: number, fastest = FASTEST): Drift {
  const step = stepTime(dt) / 4;
  for (let i = 0; i < 4; i++) {
    speed += (STIFFNESS * STIFFNESS * (goal - at) - 2 * STIFFNESS * speed) * step;
    speed = Math.min(fastest, Math.max(-fastest, speed));
    at += speed * step;
  }
  return { at, speed };
}

/** 0 at a headline's spot, rising to 1 where its pull ends. */
export function distanceFrom(progress: number, spot: number, reach = 0.06): number {
  const u = Math.min(1, Math.abs(progress - spot) / reach);
  return u * u * (3 - 2 * u);
}

/** Near a headline, the camera heads for the spot where the words line up. */
export function pull(goal: number, spots: number[], reach = 0.06): number {
  const spot = spots.find((s) => Math.abs(goal - s) < reach);
  return spot === undefined ? goal : spot + (goal - spot) * distanceFrom(goal, spot, reach);
}

/** For people who want less motion: which view is showing, and how much light there is. */
export interface Cut { at: number; light: number }

/** Changes view in the dark: 0.2 seconds to black, then 0.2 seconds back. */
export function cut({ at, light }: Cut, wanted: number, dt: number): Cut {
  if (at === wanted) return { at, light: Math.min(1, light + dt / 0.2) };
  const left = light - dt / 0.2;
  return left > 1e-6 ? { at, light: left } : { at: wanted, light: 0 };
}

/** Where the camera is, how fast it's going, and how much light there is. */
export interface Travel extends Drift { light: number }
/** `goal` is where you've scrolled to, and `scene` the one it's in. `to` is where the camera heads when that isn't far. `has` says whether a scene can be drawn. */
interface Way { goal: number; scene: number; to: number; has(scene: number): boolean }

/** A jump longer than this many scenes goes dark and cuts, instead of flying through everything on the way. Scrolling hardly ever gets that far ahead. */
export const LEAP = 2.5;
/** Further behind than this many scenes, the camera goes faster than usual to keep up, and up to this many times as fast. */
const BEHIND = 0.7, HURRY = 2;
/** Seconds to go dark, and how far before the place the camera starts again. */
const DARKEN = 0.35, RUN_UP = 0.14;

/** Moves the camera on by `dt` seconds: heavily when it isn't far, and through the dark when it is, or when a scene on the way isn't there. */
export function travel({ at, speed, light }: Travel, { goal, scene, to, has }: Way, dt: number): Travel {
  const far = goal - at, step = stepTime(dt) / DARKEN;
  if (Math.abs(far) <= LEAP) {
    const next = follow({ at, speed }, to, dt, FASTEST * Math.min(HURRY, Math.max(1, Math.abs(far) / BEHIND)));
    if (has(Math.floor(next.at))) return { ...next, light: Math.min(1, light + step) };
  }
  if (light === 0) return has(scene) ? { at: Math.min(scene + 0.999, Math.max(scene, goal - Math.sign(far) * RUN_UP)), speed: 0, light } : { at, speed: 0, light };
  const next = follow({ at, speed }, goal, dt);
  return { ...(has(Math.floor(next.at)) ? next : { at, speed: 0 }), light: Math.max(0, light - step) };
}
