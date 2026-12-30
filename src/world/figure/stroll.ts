// Where the figure is along the trail. It's in no hurry, ever: it strolls, and the world makes the distance.
import { GROWN, momentAt, STOP } from '../flight.ts';
import { leadScale, type Screen } from '../framing.ts';
import { lerp, type Vec3 } from '../math.ts';

/** Metres between one project and the next. The flight heads towards -z, and the land repeats every time. */
export const SPACING = 90;
/** Where the bird is when the figure stops, and how far ahead the figure is then, on a wide screen. */
export const STOP_Z = -4 * SPACING - 9.5;
const GAP = 49;

const START = -22, PACE = 1.5; // metres, and metres for every screen you scroll
const STEP = 1.5; // the footprints repeat this often, so land can only be added or lost in pieces this long

const strolled = (p: number) => START - PACE * Math.min(p, STOP);

/** How much land there is by the end that wasn't there at the start. */
const addedBy = (screen: Screen) => STEP * Math.round((strolled(STOP) - STOP_Z + GAP * leadScale(screen)) / STEP);

/** How much there is by now. */
export function addedAt(p: number, screen: Screen): number {
  const { grown, slack } = momentAt(p);
  return SPACING * grown + slack * (addedBy(screen) - GROWN * SPACING);
}

/** Where along z it is, once the land under it has been carried away with it. */
export const strolledTo = (p: number, screen: Screen) => strolled(p) - addedAt(p, screen);

/** How much taller than life it is. Far away it has to be easy to find, on small windows most of all. It's itself again by the stop. */
export const tallness = (p: number, screen: Screen) => lerp(1.2 * leadScale(screen) ** -0.75, 1, momentAt(p).slack);

/** Where it stands from the stop to the end. */
export const home = (screen: Screen): Vec3 => [0, 0, strolled(STOP) - addedBy(screen)];
