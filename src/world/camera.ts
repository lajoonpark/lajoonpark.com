// The bird: where it is and what it's looking at, at any place in the flight.
import { momentAt, projectStart, READ } from './flight.ts';
import { fovFor, half, leadScale, type Screen, type View } from './framing.ts';
import { clamp, keyed, path, ramp, steady, type Vec3 } from './math.ts';

/** Metres between one project and the next. The flight heads towards -z. */
export const SPACING = 120;
/** How far ahead the figure is when it stops, on a wide screen. */
export const GAP = 49;

const STOP = 17; // where it stops walking
const STOP_Z = -516; // where the bird is then

export const siteAt = (k: number) => ({ x: 0, z: 0 - SPACING * k, side: k % 2 ? -1 : 1 }) as const;

/** Where the figure stands from the stop to the end. */
export const home = (screen: Screen): Vec3 => [0, 0, STOP_Z - GAP * leadScale(screen)];

// [when, x, y, z] from each site, in screens from the project's start. x swaps sides at every other site.
const PASS = [
  [0, 0, 5, 99],
  [0.15, -2, 5.2, 93],
  [0.55, -6, 3.2, 64],
  [READ, 0, 13.5, 36],
  [READ + 0.15, 0, 13.1, 34.5],
  [2, 5, 4.2, 7],
  [2.4, 2.5, 3.2, -5], // slower from here to the end: the world's holding you back
] as const;

// Where the horizon sits, from -1 at the bottom of the screen to 1 at the top. It's the same on every screen.
const HORIZON_PASS = [[0, 0.02], [0.55, -0.02], [READ - 0.05, 0.75], [READ + 0.15, 0.75], [2, 0.1], [2.4, 0.02]] as const;

const eyes = new Map<string, (p: number) => Vec3>();

function eyePath(screen: Screen) {
  const scale = leadScale(screen), key = scale.toFixed(4);
  const known = eyes.get(key);
  if (known) return known;
  const homeZ = home(screen)[2], gap = GAP * scale;
  const keys = [
    [0, 0, 2.4, 154],
    ...[0, 1, 2, 3, 4].flatMap((k) => {
      const { z, side } = siteAt(k);
      return PASS.map(([t, x, y, dz]) => [projectStart(k) + t, x * side, y, z + dz] as const);
    }),
    [STOP, 0, 2.6, STOP_Z],
    [18, 0, 2.2, homeZ + gap * 0.985],
    [21, 0, 2.2, homeZ + gap * 0.95],
  ] as const;
  const swing = path(keys), forwards = steady(keys.map(([at, , , z]) => [at, z]));
  const made = (p: number): Vec3 => {
    const [x, y] = swing(p);
    return [x, y, forwards(p)];
  };
  eyes.set(key, made);
  return made;
}

const HORIZON = [
  [0, -0.323],
  ...[0, 1, 2, 3, 4].flatMap((k) => HORIZON_PASS.map(([t, h]) => [projectStart(k) + t, h] as const)),
  [STOP, -0.2],
  [18, -0.4325],
] as const;

/** How much it leans: into the turn, and never where there are words to read. */
function bankAt(p: number, eyeAt: (p: number) => Vec3): number {
  const e = 0.15;
  const turning = (eyeAt(p + e)[0] + eyeAt(p - e)[0] - 2 * eyeAt(p)[0]) / (e * e);
  let free = ramp(0, 1, p) * (1 - ramp(STOP, STOP + 0.9, p));
  for (let k = 0; k < 5; k++) {
    const t = p - projectStart(k) - READ;
    free *= 1 - ramp(-0.3, -0.02, t) * (1 - ramp(0.15, 0.45, t));
  }
  return clamp(turning * 0.0035, -0.31, 0.31) * free;
}

export function viewAt(p: number, screen: Screen): View {
  const eyeAt = eyePath(screen), eye = eyeAt(p);
  const fov = fovFor(screen) + momentAt(p).widen; // the horizon stays put while everything else rushes away from it
  const down = Math.atan(keyed(HORIZON, p) * half(fov));
  const across = Math.atan2(-eye[0], 90 * leadScale(screen)); // roughly towards the figure
  const aim: Vec3 = [
    eye[0] + Math.sin(across) * Math.cos(down) * 20,
    eye[1] - Math.sin(down) * 20,
    eye[2] - Math.cos(across) * Math.cos(down) * 20,
  ];
  return { eye, aim, bank: bankAt(p, eyeAt), fov };
}
