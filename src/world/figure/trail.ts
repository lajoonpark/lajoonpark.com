import { ramp } from '../math.ts';

/** Where across the snow the figure walks. Nobody walks in a perfectly straight line. Where it stops, it stands in the middle. */
export function trailAt(z: number): number {
  return ramp(-530, -470, z) * (0.45 * Math.sin(z * 0.043 + 0.4) + 0.2 * Math.sin(z * 0.117 + 2));
}

// The same, for the graphics chip.
export const TRAIL = /* glsl */ `
  float trailAt(float z) {
    return smoothstep(-530., -470., z) * (.45 * sin(z * .043 + .4) + .2 * sin(z * .117 + 2.));
  }`;
