// The figure and the world around it, at any place in the flight.
import { viewAt } from '../camera.ts';
import { momentAt } from '../flight.ts';
import type { Screen } from '../framing.ts';
import { heightIn } from '../ground.ts';
import type { Vec3 } from '../math.ts';
import { landAt, type Fold } from '../warp.ts';
import { addedAt, SPACING, strolledTo, tallness } from './stroll.ts';
import { trailAt } from './trail.ts';

/** How the world is bent. */
export function foldAt(p: number, screen: Screen): Fold {
  const { curl, twist, tower, grown, fresh, slack: calm } = momentAt(p), eyeZ = viewAt(p, screen).eye[2];
  const whole = Math.min(4, Math.floor(grown)); // pieces that have finished growing look just like the rest
  return { eyeZ, figure: eyeZ - strolledTo(p, screen), curl, twist, tower, more: addedAt(p, screen) - SPACING * whole, fresh, calm };
}

/** Where its feet are before the world is folded, which way it faces, and how much taller than life it is. */
export function figureAt(p: number, screen: Screen, world = foldAt(p, screen)): { spot: Vec3; facing: number; tall: number } {
  const z = strolledTo(p, screen), x = trailAt(landAt(z, world), z);
  return { spot: [x, heightIn(x, z, world), z], facing: momentAt(p).turn * Math.PI, tall: tallness(p, screen) };
}
