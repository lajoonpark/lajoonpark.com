// Where things land on the screen, worked out without drawing anything.
import { clamp, type Vec3 } from './math.ts';

export type Screen = { width: number; height: number };

export interface View {
  eye: Vec3;
  aim: Vec3;
  /** How far it leans, in radians. Positive leans right. */
  bank: number;
  /** From the top of the screen to the bottom, in degrees. */
  fov: number;
}

export const FIGURE_HEIGHT = 1.9; // metres

const BASE_FOV = 36;
export const half = (fov: number) => Math.tan((fov * Math.PI) / 360);

/** Tall screens see more from top to bottom, so there's still something to see from side to side. */
export function fovFor({ width, height }: Screen): number {
  const aspect = width / height;
  if (aspect > 1.3) return BASE_FOV;
  return (Math.atan(half(BASE_FOV) * Math.min(1.75, 1.3 / aspect)) * 360) / Math.PI;
}

/** How much closer everything meant to be looked at comes when the view widens. */
export const closer = (screen: Screen) => half(BASE_FOV) / half(fovFor(screen));

/** How much closer the figure walks on narrow or short windows, so it never gets too small to find. */
export const leadScale = (screen: Screen) => closer(screen) * clamp(screen.height / 900, 0.62, 1);

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Where a point lands: x and y from 0 to 1 from the top left, and how many metres ahead it is. */
export function spotOf(point: Vec3, view: View, screen: Screen): { x: number; y: number; ahead: number } {
  const forward = unit(sub(view.aim, view.eye));
  const right = unit(cross(forward, [0, 1, 0])), up = cross(right, forward);
  const to = sub(point, view.eye), ahead = dot(to, forward);
  const c = Math.cos(view.bank), s = Math.sin(view.bank);
  const x = dot(to, right) * c - dot(to, up) * s, y = dot(to, right) * s + dot(to, up) * c;
  const tall = half(view.fov) * ahead;
  return { x: 0.5 + x / (tall * (screen.width / screen.height)) / 2, y: 0.5 - y / tall / 2, ahead };
}
