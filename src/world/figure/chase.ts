// Where the figure is. It only ever walks forwards, and you never quite catch it.
import { GAP, viewAt } from '../camera.ts';
import { momentAt } from '../flight.ts';
import { leadScale, type Screen } from '../framing.ts';
import { heightAt } from '../ground.ts';
import { lerp, steady, type Vec3 } from '../math.ts';
import { bentAt, stretched } from '../warp.ts';
import { trailAt } from './trail.ts';

/** How far it has walked at each place in the flight, on a wide screen. */
export const WALK = steady([
  [0, 8], [2, -40],
  [2.55, -50], [3.2, -72], [4.1, -74.5], [4.9, -136], [5.1, -147],
  [5.55, -168], [6.2, -188], [7.1, -188.5], [7.9, -230], [8.1, -239],
  [8.55, -286], [9.2, -302], [10.1, -302.5], [10.9, -327], [11.1, -335],
  [11.55, -402], [12.2, -416], [13.1, -416.5], [13.9, -432], [14.1, -441],
  [14.55, -510], [15.2, -524], [15.5, -524.5], [16.4, -529],
  [17, -516 - GAP],
]);

/** Where along z it has walked to. On small windows it walks closer to you. */
export function walkedTo(p: number, screen: Screen): number {
  const stopped = Math.min(p, 17);
  return lerp(viewAt(stopped, screen).eye[2], WALK(stopped), leadScale(screen));
}

/** Where it's drawn: further away than it's walked, whenever the world stretches. */
export function figureAt(p: number, screen: Screen): { spot: Vec3; facing: number } {
  const { turn, pull, bend } = momentAt(p);
  const z = walkedTo(p, screen), x = trailAt(z), eyeZ = viewAt(p, screen).eye[2];
  const reach = leadScale(screen), shown = stretched(eyeZ - z, pull, reach);
  return { spot: [x, heightAt(x, z) + bentAt(x, shown, bend, reach), eyeZ - shown], facing: turn * Math.PI };
}
