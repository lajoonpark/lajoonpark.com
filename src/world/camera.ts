// The bird: where it is and what it's looking at, at any place in the flight.
import { momentAt, projectStart, READ } from './flight.ts';
import { closer, fovFor, half, leadScale, type Screen, type View } from './framing.ts';
import { clamp, keyed, lerp, path, ramp, steady, type Vec3 } from './math.ts';

/** Metres between one project and the next. The flight heads towards -z. */
export const SPACING = 120;
/** How far ahead the figure is when it stops, on a wide screen. */
export const GAP = 49;

const FEET = 0.75; // how far in front of its feet you look when you land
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
const HORIZON_STOP = -0.4325; // while it speaks
const HORIZON_END = -0.5; // a quarter of the way up, with sky above it for words
const HORIZON_PASS = [[0, 0.02], [0.55, -0.02], [READ - 0.05, 0.75], [READ + 0.15, 0.75], [2, 0.1], [2.4, 0.02]] as const;

type Course = { eyeAt: (p: number) => Vec3; tiltAt: (p: number) => number };
const courses = new Map<string, Course>();

const LANDING = 21; // from here on it's about the figure

function courseFor(screen: Screen): Course {
  const scale = leadScale(screen), near = closer(screen), key = `${scale.toFixed(4)} ${near.toFixed(4)}`;
  const known = courses.get(key);
  if (known) return known;
  const homeZ = home(screen)[2], gap = GAP * scale;

  const out = [
    [0, 0, 2.4, 154],
    ...[0, 1, 2, 3, 4].flatMap((k) => {
      const { z, side } = siteAt(k);
      return PASS.map(([t, x, y, dz]) => [projectStart(k) + t, x * side, y, z + dz] as const);
    }),
    [STOP, 0, 2.6, STOP_Z],
    [18, 0, 2.2, homeZ + gap * 0.985],
    [LANDING, 0, 2.2, homeZ + gap * 0.95],
  ] as const;
  const swing = path(out), forwards = steady(out.map(([at, , , z]) => [at, z]));

  // It skims in, comes down in front of the figure, looks at its feet, looks up, and backs away. [when, height, from the figure]
  const land = [
    [18, 2.2, gap * 0.985],
    [LANDING, 2.2, gap * 0.95],
    [21.6, 1.2, gap * 0.42],
    [22.3, 1.62, 2.3 * near],
    [24.5, 1.62, 2.3 * near],
    [25.5, 1.3, 6 * near],
    [26.5, 1.2, 9 * near],
    [28.4, 1.4, 11 * near],
    [29, 1.4, 11 * near],
  ] as const;
  const height = steady(land.map(([at, y]) => [at, y])), away = steady(land.map(([at, , z]) => [at, z]));
  // While it lands it keeps its eye on the figure: its chest, then the snow at its feet, then its face.
  const watched = (at: number) => {
    const up = at < 22.6 ? 1 - ramp(21.2, 22.25, at) : 1.7 * ramp(23, 24.5, at);
    const out = at < 22.6 ? ramp(21.2, 22.25, at) : 1 - ramp(23, 24.5, at);
    return Math.atan2(up - height(at), away(at) - FEET * near * out);
  };
  const horizon = (at: number) => -Math.atan(at * half(fovFor(screen)));
  const tilt = (at: number) =>
    at < 23
      ? lerp(horizon(HORIZON_STOP), watched(at), ramp(LANDING, 21.7, at))
      : lerp(watched(at), horizon(HORIZON_END), ramp(24.5, 25.5, at));

  const made: Course = {
    eyeAt(p) {
      if (p > LANDING) return [0, height(p), homeZ + away(p)];
      const [x, y] = swing(p);
      return [x, y, forwards(p)];
    },
    tiltAt: (p) => (p > LANDING ? tilt(p) : -Math.atan(keyed(HORIZON, p) * half(fovFor(screen) + momentAt(p).widen))),
  };
  courses.set(key, made);
  return made;
}

const HORIZON = [
  [0, -0.323],
  ...[0, 1, 2, 3, 4].flatMap((k) => HORIZON_PASS.map(([t, h]) => [projectStart(k) + t, h] as const)),
  [STOP, -0.2],
  [18, HORIZON_STOP],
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
  const { eyeAt, tiltAt } = courseFor(screen), eye = eyeAt(p), up = tiltAt(p);
  const aside = 0.22 * clamp(screen.width / screen.height, 0.6, 1) * ramp(LANDING, 22.3, p) * (1 - ramp(23, 24.3, p)); // its shadow falls to the right
  const across = Math.atan2(-eye[0], 90 * leadScale(screen)) + aside; // roughly towards the figure
  const aim: Vec3 = [
    eye[0] + Math.sin(across) * Math.cos(up) * 20,
    eye[1] + Math.sin(up) * 20,
    eye[2] - Math.cos(across) * Math.cos(up) * 20,
  ];
  return { eye, aim, bank: bankAt(p, eyeAt), fov: fovFor(screen) + momentAt(p).widen };
}
