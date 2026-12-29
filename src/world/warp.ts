// The stretch: how the world pulls away so you never reach the figure.
// The ground at your feet always goes by at the speed you scroll. Only what's ahead gets longer.
import type { IUniform } from 'three';
import { ramp } from './math.ts';

const NEAR = 10, EASE = 5; // metres
const FAR = 230, WIDE = 75, UP = 24, DOWN = 5; // how the horizon bends: up at the sides and down in the middle

// `reach` is leadScale: where the figure walks closer, everything between you and it is closer too.

/** How far ahead something is drawn, when it's really `d` metres ahead. */
export function stretched(d: number, pull: number, reach = 1): number {
  const e = d - NEAR * reach;
  return e <= 0 ? d : d + (pull * e * e) / (e + EASE * reach);
}

/** The other way round. */
export function unstretched(shown: number, pull: number, reach = 1): number {
  const s = shown - NEAR * reach, k = 1 + pull, ease = EASE * reach;
  return s <= 0 ? shown : NEAR * reach + (s - ease + Math.sqrt((s - ease) ** 2 + 4 * k * ease * s)) / (2 * k);
}

/** How much higher the ground is `shown` metres ahead, when the horizon bends like cloth pulled towards the figure. */
export function bentAt(x: number, shown: number, bend: number, reach = 1): number {
  const across = 1 - Math.exp(-((x / (WIDE * reach)) ** 2));
  return bend * reach * ramp(NEAR * reach, FAR * reach, shown) * ((UP + DOWN) * across - DOWN) + 0;
}

export const warp = {
  uEyeZ: { value: 0 }, uPull: { value: 0 }, uBend: { value: 0 }, uReach: { value: 1 },
} satisfies Record<string, IUniform<number>>;

/** The same, for the graphics chip. Everything that stands on the snow goes through `warp`. */
export const WARP = /* glsl */ `
  uniform float uEyeZ, uPull, uBend, uReach;
  float bentAt(float x, float shown) {
    float across = 1. - exp(-pow(x / (${WIDE}. * uReach), 2.));
    return uBend * uReach * smoothstep(${NEAR}. * uReach, ${FAR}. * uReach, shown) * (${UP + DOWN}. * across - ${DOWN}.);
  }
  vec3 warp(vec3 world) {
    float d = uEyeZ - world.z, e = max(d - ${NEAR}. * uReach, 0.), shown = d + uPull * e * e / (e + ${EASE}. * uReach);
    return vec3(world.x, world.y + bentAt(world.x, shown), uEyeZ - shown);
  }`;
