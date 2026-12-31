/* How the letters move: round the moon, in one long stream that comes from behind you.
   Everything follows from the scroll and the clock, so any moment can be drawn without playing up to it. */
import { Euler, type Matrix4, Quaternion, Vector3 } from "three";
import { HALF } from "../kit";
import { MOON } from "../scenes/solan";

export const LETTERS = 120;
/** How close to the water they come, in metres, and how far the stream reaches from the wall into the room. */
const LOWEST = 1.5, REACH = 44, CLOSEST = 2.4;

/** The same number every time for the same letter. */
export const chance = (i: number, n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Never below `least`, without a corner. */
const above = (v: number, least: number, soft = 1.4) => least + (v - least + Math.sqrt((v - least) ** 2 + soft * soft)) / 2;

const at = new Vector3(), turn = new Quaternion(), lean = new Euler(), size = new Vector3(1, 1, 1);

/** Where a letter is now. Most of them are close to the moon, and the rest trail off into the room. */
export function letterAt(i: number, clock: number, progress: number, to: Matrix4): Matrix4 {
  const part = (i + 0.5) / LETTERS, back = part ** 2.2, wide = 8.6 + back * 1.6 + (chance(i, 1) - 0.5) * 2.2;
  // The ones that are further in go round faster.
  const angle = part * 21 + chance(i, 2) * 0.7 - clock * (0.075 - 0.03 * back) - progress * 1.7;
  // They make way for the boat.
  const parted = Math.min(1, Math.max(0, (progress - 0.4) / 0.35)), clear = 5.4 * parted * parted * (3 - 2 * parted);
  // And in front of the words over the moon there are never any.
  const words = 12.5 * Math.min(1, back / 0.05) * Math.min(1, Math.max(0, Math.sin(angle) * 2.5 + 0.2)) * (1 - parted);
  const round = Math.cos(angle) * wide, x = Math.sign(round) * above(Math.abs(round), clear * Math.min(1, Math.max(0, 1.6 - Math.sin(angle) * 1.6)) + words, 0.6), y = MOON.up + 0.6 + Math.sin(angle) * wide * 0.8 + Math.sin(clock * 0.4 + i) * 0.2;
  at.set(x, above(y, LOWEST) - HALF, MOON.end + 3.6 + CLOSEST + back * REACH + (chance(i, 3) - 0.5) * 3);
  lean.set((chance(i, 4) - 0.5) * 1.3 + Math.sin(clock * 0.33 + i) * 0.22, (chance(i, 5) - 0.5) * 1.5 + Math.cos(clock * 0.27 + i * 2) * 0.25, (chance(i, 6) - 0.5) * 1.2 + Math.sin(clock * 0.21 + i * 3) * 0.15);
  return to.compose(at, turn.setFromEuler(lean), size);
}
