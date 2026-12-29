// Where the figure is. It only ever walks forwards, and you never quite catch it.
import { flownTo, HOME_Z, STOP, viewAt } from '../camera.ts';
import { momentAt } from '../flight.ts';
import { leadScale, type Screen } from '../framing.ts';
import { heightAt } from '../ground.ts';
import { lerp, steady, type Vec3 } from '../math.ts';
import { bentAt, stretched } from '../warp.ts';
import { trailAt } from './trail.ts';

/** How far it has walked at each place in the flight, on a wide screen. Always at the same pace: it isn't running from you. */
export const WALK = steady([[0, 90], [2, 8], [5, -109], [8, -226], [11, -343], [14, -460], [16, -530], [17, HOME_Z]]);

/** Where along z it has walked to. On small windows it walks closer to you. */
export function walkedTo(p: number, screen: Screen): number {
  const stopped = Math.min(p, STOP);
  return lerp(flownTo(stopped, screen), WALK(stopped), leadScale(screen));
}

/** Where it's drawn: further away than it's walked, whenever the world stretches. */
export function figureAt(p: number, screen: Screen): { spot: Vec3; facing: number } {
  const { turn, pull, bend } = momentAt(p);
  const z = walkedTo(p, screen), x = trailAt(z), eyeZ = viewAt(p, screen).eye[2];
  const reach = leadScale(screen), shown = stretched(eyeZ - z, pull, reach);
  return { spot: [x, heightAt(x, z) + bentAt(x, shown, bend, reach), eyeZ - shown], facing: turn * Math.PI };
}
