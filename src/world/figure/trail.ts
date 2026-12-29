import { ramp } from '../math.ts';

const ONCE = Math.PI / 45; // once round every SPACING, like everything about the land

/**
 * Where across the snow the figure walks. Nobody walks in a perfectly straight line. Where it stops, it stands in the middle.
 * `land` is which bit of land it's on, and `z` is where that is now.
 */
export function trailAt(land: number, z: number): number {
  return ramp(-383, -340, z) * (0.45 * Math.sin(land * ONCE + 0.4) + 0.2 * Math.sin(land * ONCE * 2 + 2));
}

// The same, for the graphics chip.
export const TRAIL = /* glsl */ `
  float trailAt(float land, float z) {
    return smoothstep(-383., -340., z) * (.45 * sin(land * ${ONCE.toFixed(7)} + .4) + .2 * sin(land * ${(ONCE * 2).toFixed(7)} + 2.));
  }`;
