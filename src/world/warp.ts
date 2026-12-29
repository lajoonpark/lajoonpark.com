// How the world bends. Two things happen, and neither is about speed:
// new land wells up between you and the figure, and the land ahead curls and twists like a sheet of paper.
import type { IUniform } from 'three';
import { lerp, ramp, type Vec3 } from './math.ts';

/** Metres ahead of you that never bend, so there's always something level to stand on. */
export const FLAT = 7;
const PETAL = 46, SIDES = 0.1; // it curls most along the trail, like a petal: how wide that is, and how much is left far to the sides
const MOST = 1.75, ON = 2.4; // it goes on curling for this much further than the figure, but never much past upright, or it would come right round and hit you
const NEAR = 9, PATCH = 7; // where the land starts to give, and how much of it around the figure stays in one piece

export interface Fold {
  /** Where you are along z, and how far ahead the figure is. */
  eyeZ: number;
  figure: number;
  /** How far round the land has curled where the figure is, in radians, and how far it's rolled to the side. */
  curl: number;
  twist: number;
  /** Metres of land added between you and the figure, and how much of that looks like new land instead of old land pulled longer. */
  more: number;
  fresh: number;
  /** 0 to 1: how flat the land lies where the flight ends. */
  calm: number;
}

/** How much the land `d` metres ahead belongs to the figure: 0 where you are, 1 where it is. */
const share = (d: number, figure: number) => ramp(NEAR, Math.max(figure - PATCH, NEAR + 1), d);

/** Which land is at `z`: the land by the figure was carried there, and the land between was pulled longer. */
export const landAt = (z: number, world: Fold) => z + world.more * share(world.eyeZ - z, world.figure);

/** The same for anything the land has a lot of, such as heights: old land, fading into new. */
export function mixLand(z: number, world: Fold, what: (z: number) => number): number {
  const old = what(landAt(z, world)), much = world.fresh * (1 - share(world.eyeZ - z, world.figure));
  return much ? lerp(old, what(z), much) : old;
}

/** Where something really is once the world is folded. */
export function fold([x, y, z]: Vec3, { eyeZ, figure, curl, twist }: Fold): Vec3 {
  const along = eyeZ - z - FLAT;
  if (along <= 0 || !(curl || twist)) return [x, y, z];
  const roll = twist * ramp(0, figure - FLAT, along), c = Math.cos(roll), s = Math.sin(roll);
  const across = x * c - y * s, up = x * s + y * c;
  const petal = lerp(SIDES, 1, Math.exp(-((x / PETAL) ** 2)));
  const each = (petal * curl) / (figure - FLAT), bent = Math.min(along, (figure - FLAT) * Math.min(ON, Math.max(1.1, MOST / Math.max(petal * curl, 1e-6)))), rest = along - bent; // radians a metre
  const turn = bent * each, barely = Math.abs(turn) < 1e-3, ahead = Math.cos(turn), over = Math.sin(turn);
  const out = (barely ? bent : over / each) + rest * ahead, rise = (barely ? (bent * turn) / 2 : (1 - ahead) / each) + rest * over;
  return [across, rise + up * ahead, eyeZ - FLAT - out + up * over];
}

export const warp = {
  uEyeZ: { value: 0 }, uFigure: { value: 100 }, uCurl: { value: 0 }, uTwist: { value: 0 }, uMore: { value: 0 }, uFresh: { value: 0 },
  uCalm: { value: 0 },
} satisfies Record<string, IUniform<number>>;

export function setWarp(world: Fold) {
  warp.uEyeZ.value = world.eyeZ;
  warp.uFigure.value = world.figure;
  warp.uCurl.value = world.curl / (world.figure - FLAT);
  warp.uTwist.value = world.twist;
  warp.uMore.value = world.more;
  warp.uFresh.value = world.fresh;
  warp.uCalm.value = world.calm;
}

/** The same, for the graphics chip. Everything that stands on the snow goes through `fold`. */
export const WARP = /* glsl */ `
  uniform float uEyeZ, uFigure, uCurl, uTwist, uMore, uFresh, uCalm;
  float rollAt(float along) { return uTwist * smoothstep(0., uFigure - ${FLAT}., along); }
  vec3 fold(vec3 at) {
    float along = uEyeZ - at.z - ${FLAT}.;
    if (along <= 0.) return at;
    float roll = rollAt(along), c = cos(roll), s = sin(roll);
    float each = uCurl * mix(${SIDES}, 1., exp(-pow(at.x / ${PETAL}., 2.)));
    float bent = min(along, min((uFigure - ${FLAT}.) * ${ON}, max((uFigure - ${FLAT}.) * 1.1, ${MOST} / max(each, 1e-6)))), rest = along - bent, turn = bent * each, ahead = cos(turn), over = sin(turn);
    vec2 q = vec2(at.x * c - at.y * s, at.x * s + at.y * c);
    bool barely = abs(turn) < 1e-3;
    float away = (barely ? bent : over / each) + rest * ahead, rise = (barely ? bent * turn * .5 : (1. - ahead) / each) + rest * over;
    return vec3(q.x, rise + q.y * ahead, uEyeZ - ${FLAT}. - away + q.y * over);
  }`;

/** Which land is where: the old land's z, how much longer it's been pulled there, and how much of it is new. */
export const LAND = /* glsl */ `
  vec3 landAt(float z) { // needs WARP
    float end = max(uFigure - ${PATCH}., ${NEAR + 1}.) - ${NEAR}., t = clamp((uEyeZ - z - ${NEAR}.) / end, 0., 1.);
    float share = t * t * (3. - 2. * t);
    return vec3(z + uMore * share, 1. - uMore * 6. * t * (1. - t) / end, uFresh * (1. - share));
  }`;
