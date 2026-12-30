// How the world bends. Two things happen, and neither is about speed:
// new land wells up between you and the figure, and the land ahead curls and twists like a sheet of paper.
import type { IUniform } from 'three';
import { clamp, lerp, ramp, type Vec3 } from './math.ts';

/** Metres ahead of you that never bend, so there's always something level to stand on. */
export const FLAT = 7;
const PETAL = 34, SIDES = 0.1; // it curls most along the trail, like a petal: how wide that is, and how much is left far to the sides
const BEHIND = 0.7; // how much further it goes on curling behind the figure, as a share of the way to it
const NEAR = 9, PATCH = 7; // where the land starts to give, and how much of it around the figure stays in one piece

export interface Fold {
  /** Where you are along z, and how far ahead the figure is. */
  eyeZ: number;
  figure: number;
  /** How far round the land has curled where the figure is, in radians, and how far it's rolled to the side. */
  curl: number;
  twist: number;
  /** The same for the land that rises behind the figure, once it's done curling. */
  tower: number;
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

/** Where you get to along a curve, `long` metres of it at `each` radians a metre: out, and up. */
const arc = (long: number, each: number) =>
  Math.abs(long * each) < 1e-3 ? [long, (long * long * each) / 2] : [Math.sin(long * each) / each, (1 - Math.cos(long * each)) / each];

/** Where something really is once the world is folded. */
export function fold([x, y, z]: Vec3, { eyeZ, figure, curl, twist, tower }: Fold): Vec3 {
  const along = eyeZ - z - FLAT, way = figure - FLAT;
  if (along <= 0 || !(curl || twist || tower)) return [x, y, z];
  const roll = twist * ramp(0, way, along), c = Math.cos(roll), s = Math.sin(roll);
  const across = x * c - y * s, up = x * s + y * c;
  const petal = lerp(SIDES, 1, Math.exp(-((x / PETAL) ** 2)));
  // One curve as far as the figure, a tighter one behind it, then straight on.
  const first = Math.min(along, way), second = clamp(along - way, 0, way * BEHIND), rest = along - first - second;
  const each = (petal * curl) / way, then = (petal * (tower - curl)) / (way * BEHIND);
  const mid = first * each, turn = mid + second * then;
  const [out, rise] = arc(first, each), [on, over] = arc(second, then);
  const far = out + on * Math.cos(mid) - over * Math.sin(mid) + rest * Math.cos(turn);
  const high = rise + on * Math.sin(mid) + over * Math.cos(mid) + rest * Math.sin(turn);
  return [across, high + up * Math.cos(turn), eyeZ - FLAT - far + up * Math.sin(turn)];
}

export const warp = {
  uEyeZ: { value: 0 }, uFigure: { value: 100 }, uCurl: { value: 0 }, uTwist: { value: 0 }, uTower: { value: 0 }, uMore: { value: 0 }, uFresh: { value: 0 },
  uCalm: { value: 0 },
} satisfies Record<string, IUniform<number>>;

export function setWarp(world: Fold) {
  warp.uEyeZ.value = world.eyeZ;
  warp.uFigure.value = world.figure;
  warp.uCurl.value = world.curl;
  warp.uTower.value = world.tower;
  warp.uTwist.value = world.twist;
  warp.uMore.value = world.more;
  warp.uFresh.value = world.fresh;
  warp.uCalm.value = world.calm;
}

/** The same, for the graphics chip. Everything that stands on the snow goes through `fold`. */
export const WARP = /* glsl */ `
  uniform float uEyeZ, uFigure, uCurl, uTwist, uTower, uMore, uFresh, uCalm;
  float rollAt(float along) { return uTwist * smoothstep(0., uFigure - ${FLAT}., along); }
  vec2 arc(float along, float each) {
    float turn = along * each;
    return abs(turn) < 1e-3 ? vec2(along, along * turn * .5) : vec2(sin(turn), 1. - cos(turn)) / each;
  }
  vec3 fold(vec3 at) {
    float along = uEyeZ - at.z - ${FLAT}., way = uFigure - ${FLAT}.;
    if (along <= 0.) return at;
    float roll = rollAt(along), c = cos(roll), s = sin(roll), petal = mix(${SIDES}, 1., exp(-pow(at.x / ${PETAL}., 2.)));
    vec2 q = vec2(at.x * c - at.y * s, at.x * s + at.y * c);
    float first = min(along, way), second = clamp(along - way, 0., way * ${BEHIND}), each = petal * uCurl / way, then = petal * (uTower - uCurl) / (way * ${BEHIND});
    float mid = first * each, turn = mid + second * then;
    vec2 to = arc(first, each) + mat2(cos(mid), sin(mid), -sin(mid), cos(mid)) * arc(second, then) + (along - first - second) * vec2(cos(turn), sin(turn));
    return vec3(q.x, to.y + q.y * cos(turn), uEyeZ - ${FLAT}. - to.x + q.y * sin(turn));
  }`;

/** Which land is where: the old land's z, how much longer it's been pulled there, and how much of it is new. */
export const LAND = /* glsl */ `
  vec3 landAt(float z) { // needs WARP
    float end = max(uFigure - ${PATCH}., ${NEAR + 1}.) - ${NEAR}., t = clamp((uEyeZ - z - ${NEAR}.) / end, 0., 1.);
    float share = t * t * (3. - 2. * t);
    return vec3(z + uMore * share, 1. - uMore * 6. * t * (1. - t) / end, uFresh * (1. - share));
  }`;
