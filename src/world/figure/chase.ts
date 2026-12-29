// Where the figure is. It only ever walks forwards, and you never quite catch it.
import { GAP, viewAt } from '../camera.ts';
import { momentAt } from '../flight.ts';
import { leadScale, type Screen } from '../framing.ts';
import { heightAt } from '../ground.ts';
import { lerp, steady, type Vec3 } from '../math.ts';
import { trailAt } from './trail.ts';

/** How far it has walked at each place in the flight, on a wide screen. */
export const WALK = steady([
  [0, 8], [2, -49], [3.2, -72], [4.1, -84], [5, -148], [6.2, -184], [7.1, -195], [8, -248], [9.2, -296], [10.1, -308],
  [11, -348], [12.2, -408], [13.1, -420], [14, -452], [15.2, -510], [15.5, -511], [16.4, -535], [17, -516 - GAP],
]);

/** Where along z it has walked to. On small windows it walks closer to you. */
export function walkedTo(p: number, screen: Screen): number {
  const stopped = Math.min(p, 17);
  return lerp(viewAt(stopped, screen).eye[2], WALK(stopped), leadScale(screen));
}

export function figureAt(p: number, screen: Screen): { spot: Vec3; facing: number } {
  const z = walkedTo(p, screen), x = trailAt(z);
  return { spot: [x, heightAt(x, z), z], facing: momentAt(p).turn * Math.PI };
}
