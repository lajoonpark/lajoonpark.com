// The figure and the world around it, at any place in the flight.
import { siteAt, viewAt } from '../camera.ts';
import { momentAt } from '../flight.ts';
import type { Screen } from '../framing.ts';
import { heightIn } from '../ground.ts';
import type { Vec3 } from '../math.ts';
import { landAt, type Fold } from '../warp.ts';
import { addedAt, SPACING, strolledTo, tallness } from './stroll.ts';
import { trailAt } from './trail.ts';

const GIVES = 8; // metres before a project's place, where the land after it starts to give

/** How the world is bent. */
export function foldAt(p: number, screen: Screen): Fold {
  const { curl, twist, tower, pull, fresh, slack: calm } = momentAt(p), eyeZ = viewAt(p, screen).eye[2];
  const world = { eyeZ, figure: eyeZ - strolledTo(p, screen), curl, twist, tower, from: siteAt(pull).z + GIVES, calm };
  // Once new snow has settled, it's land like any other.
  return fresh === 1 ? { ...world, more: 0, fresh: 0 } : { ...world, more: addedAt(p, screen) - SPACING * pull, fresh };
}

/** Where its feet are before the world is folded, which way it faces, and how much taller than life it is. */
export function figureAt(p: number, screen: Screen, world = foldAt(p, screen)): { spot: Vec3; facing: number; tall: number } {
  const z = strolledTo(p, screen), x = trailAt(landAt(z, world), z);
  return { spot: [x, heightIn(x, z, world), z], facing: momentAt(p).turn * Math.PI, tall: tallness(p, screen) };
}
