// The figure's skeleton, and how it holds itself. Pure numbers: how it's drawn is figure.ts's business.
import { ramp, type Vec3 } from '../math.ts';

/** Where each bone starts when the figure stands facing +z with its arms down, in metres, and what it hangs from. */
const JOINTS = {
  hips: { at: [0, 0.98, 0], from: null },
  spine: { at: [0, 1.1, -0.005], from: 'hips' },
  chest: { at: [0, 1.28, -0.015], from: 'spine' },
  neck: { at: [0, 1.565, -0.025], from: 'chest' },
  head: { at: [0, 1.675, -0.005], from: 'neck' },
  leftUpperArm: { at: [0.13, 1.45, -0.022], from: 'chest' },
  leftForeArm: { at: [0.166, 1.15, -0.03], from: 'leftUpperArm' },
  leftHand: { at: [0.115, 0.92, 0.026], from: 'leftForeArm' },
  rightUpperArm: { at: [-0.13, 1.45, -0.022], from: 'chest' },
  rightForeArm: { at: [-0.166, 1.15, -0.03], from: 'rightUpperArm' },
  rightHand: { at: [-0.115, 0.92, 0.026], from: 'rightForeArm' },
  leftThigh: { at: [0.08, 0.95, 0], from: 'hips' },
  leftShin: { at: [0.084, 0.52, 0.004], from: 'leftThigh' },
  leftFoot: { at: [0.085, 0.085, -0.016], from: 'leftShin' },
  rightThigh: { at: [-0.08, 0.95, 0], from: 'hips' },
  rightShin: { at: [-0.084, 0.52, 0.004], from: 'rightThigh' },
  rightFoot: { at: [-0.085, 0.085, -0.016], from: 'rightShin' },
} as const;

export type Bone = keyof typeof JOINTS;
export const BONES = Object.keys(JOINTS) as Bone[];
export const SKELETON: Record<Bone, { at: Vec3; from: Bone | null }> = JOINTS as never;

const TAU = Math.PI * 2;

/**
 * How far each bone is turned, in radians, x then y then z.
 * `phase` goes from 0 to 1 over two steps. `walk` is 1 walking and 0 standing. `turn` goes from 0 to 1 as it turns around.
 */
export function poseAt(phase: number, walk: number, turn: number): Record<Bone, Vec3> {
  const swing = Math.sin(phase * TAU), lift = Math.cos(phase * TAU);
  const turning = Math.sin(Math.PI * turn); // strongest halfway round
  const shuffle = turning * Math.sin(turn * Math.PI * 4); // two small steps to get there

  const leg = (way: 1 | -1) => {
    const s = swing * way, l = lift * way; // way: the other leg is half a round behind
    const step = Math.max(0, shuffle * way);
    return {
      thigh: [walk * (-0.03 - 0.25 * s) - 0.14 * step, 0, 0.012 * way * (1 - walk)] as Vec3,
      shin: [walk * (0.06 + 0.42 * Math.max(0, l) ** 1.4 + 0.05 * Math.max(0, s)) + 0.3 * step, 0, 0] as Vec3,
      foot: [walk * (-0.02 - 0.02 * s - 0.2 * Math.max(0, l)) - 0.08 * step, 0, 0] as Vec3,
    };
  };
  const arm = (way: 1 | -1) => {
    const s = swing * way;
    return {
      upper: [walk * 0.05 * s, 0, 0] as Vec3, // folded away under the cloth,
      fore: [-walk * (0.03 - 0.03 * s), 0, 0] as Vec3,
    };
  };
  const left = leg(1), right = leg(-1), leftArm = arm(1), rightArm = arm(-1);

  const pose: Record<Bone, Vec3> = {
    hips: [walk * 0.02, walk * 0.05 * swing, walk * 0.022 * lift],
    spine: [walk * 0.02, walk * -0.03 * swing, walk * -0.014 * lift],
    chest: [walk * 0.01, walk * -0.05 * swing + turning * 0.12, walk * -0.006 * lift],
    neck: [walk * 0.02, walk * 0.02 * swing + turning * 0.2, 0],
    head: [walk * 0.03 + 0.09 * ramp(0.6, 1, turn), walk * 0.01 * swing + turning * 0.32, 0], // looks before it turns
    leftUpperArm: leftArm.upper,
    leftForeArm: leftArm.fore,
    leftHand: [0, 0, 0],
    rightUpperArm: rightArm.upper,
    rightForeArm: rightArm.fore,
    rightHand: [0, 0, 0],
    leftThigh: left.thigh,
    leftShin: left.shin,
    leftFoot: left.foot,
    rightThigh: right.thigh,
    rightShin: right.shin,
    rightFoot: right.foot,
  };
  for (const angles of Object.values(pose)) angles.forEach((v, i) => (angles[i] = v + 0)); // -0 is 0
  return pose;
}
