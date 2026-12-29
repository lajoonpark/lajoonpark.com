// The bird: where it is and what it's looking at, at any place in the flight.
import { home, SPACING, STOP_Z, strolledTo, tallness } from './figure/stroll.ts';
import { LENGTH, momentAt, projectStart, READ, STOP } from './flight.ts';
import { closer, FIGURE_HEIGHT, fovFor, half, leadScale, type Screen, type View } from './framing.ts';
import { clamp, keyed, lerp, path, ramp, steady, type Vec3 } from './math.ts';
import { fold } from './warp.ts';

const FEET = 0.75; // how far in front of its feet you look when you land

export const siteAt = (k: number) => ({ x: 0, z: 0 - SPACING * k, side: k % 2 ? -1 : 1 }) as const;

// [when, x, y, z] from each site, in screens from the project's start. x swaps sides at every other site.
const PASS = [
  [0, 0, 5, 85],
  [0.15, -2, 5.2, 79.5],
  [0.55, -6, 3.4, 62],
  [READ, 0, 13.5, 36],
  [READ + 0.15, 0, 13.1, 34],
  [1.95, 4.5, 4.4, 11],
  [2.4, 1.5, 3.2, 1], // then it hangs there, nearly still, while the world bends
] as const;

// Where the horizon sits, from -1 at the bottom of the screen to 1 at the top. It's the same on every screen.
const HORIZON_STOP = -0.4325; // while it speaks
const HORIZON_END = -0.5; // a quarter of the way up, with sky above it for words
const HORIZON_PASS = [[0, 0.02], [0.55, -0.02], [READ - 0.05, 0.75], [READ + 0.1, 0.72], [2.2, 0.05], [2.4, -0.1]] as const;
const HORIZON = [
  [0, -0.323],
  ...[0, 1, 2, 3, 4].flatMap((k) => HORIZON_PASS.map(([t, h]) => [projectStart(k) + t, h] as const)),
  [STOP, -0.2],
  [18, HORIZON_STOP],
] as const;

// From the stop to its feet you close in the way things approach in a dream: always by the same share of what's left.
// [when, how much of the way]
const APPROACH = [[STOP, 0], [18, 0.16], [19, 0.31], [20, 0.46], [21, 0.63], [22, 0.88], [22.7, 1]] as const;
const LANDED = 2.5; // metres from it

const FOLLOW = 0.78, EASE = 0.4; // how much of the way it looks up after the figure, and how early and late, in screens. The rest is how far the figure climbs the picture

type Course = { eyeAt: (p: number) => Vec3; tiltAt: (p: number) => number };
const courses = new Map<string, Course>();

function courseFor(screen: Screen): Course {
  const scale = leadScale(screen), near = closer(screen), key = `${scale.toFixed(4)} ${near.toFixed(4)}`;
  const known = courses.get(key);
  if (known) return known;
  const homeZ = home(screen)[2], gap = STOP_Z - homeZ, landed = LANDED * near;

  const out = [
    [0, 0, 2.4, 121],
    ...[0, 1, 2, 3, 4].flatMap((k) => {
      const { z, side } = siteAt(k);
      return PASS.map(([t, x, y, dz]) => [projectStart(k) + t, x * side, y, z + dz] as const);
    }),
    [STOP, 0, 2.6, STOP_Z],
    [18, 0, 2.2, 0], [19.5, 0, 1.6, 0], [21, 0, 1.3, 0], [22.6, 0, 1.6, 0], [24.4, 0, 1.6, 0], [25.6, 0, 1.3, 0], [27, 0, 1.25, 0], [29, 0, 1.4, 0],
  ] as const;
  const across = path(out);
  const forwards = steady([
    ...out.filter(([at]) => at <= STOP).map(([at, , , z]) => [at, z] as const),
    ...APPROACH.slice(1).map(([at, share]) => [at, homeZ + Math.exp(lerp(Math.log(gap), Math.log(landed), share))] as const),
    [23.4, homeZ + 2.3 * near],
  ]);
  // Then it backs away, slowly, for the rest of the flight.
  const back = steady([[23.4, 2.3], [24.5, 2.7], [25.5, 5], [26.5, 8.4], [27.5, 10.2], [29, 11.6]].map(([at, z]) => [at, homeZ + z * near]));
  const flown = (p: number) => (p < 23.4 ? forwards(p) : back(p));
  const height = (p: number) => across(p)[1];

  // On the way in it keeps its eye on the figure: its chest, then the snow at its feet, then its face.
  const watched = (p: number) => {
    const down = ramp(20.6, 22.6, p) * (1 - ramp(22.7, 24.8, p)), up = lerp(p < 22.8 ? 1.05 : 1.68, 0, down);
    return Math.atan2(up - height(p), flown(p) - homeZ - FEET * near * down);
  };
  const horizon = (at: number, fov: number) => -Math.atan(at * half(fov));

  // When the land curls up it takes the figure with it. The bird knows that's coming, so it looks up early and slowly.
  const lift = (p: number) => {
    const { curl, twist } = momentAt(p);
    if (!curl) return 0;
    const eyeZ = flown(p), z = strolledTo(p, screen), middle = (FIGURE_HEIGHT / 2) * tallness(p, screen);
    const [, y, foldedZ] = fold([0, middle, z], { eyeZ, figure: eyeZ - z, curl, twist, more: 0, fresh: 0, calm: 0 });
    return Math.atan2(y - height(p), eyeZ - foldedZ) - Math.atan2(middle - height(p), eyeZ - z);
  };
  const lifts = Array.from({ length: 201 }, (_, i) => lift(i / 10));
  const lifted = steady(lifts.map((_, i) => {
    let sum = 0, whole = 0;
    lifts.forEach((v, j) => {
      const share = Math.exp(-(((i - j) / 10 / EASE) ** 2));
      sum += v * share;
      whole += share;
    });
    return [i / 10, sum / whole] as const;
  }));

  const made: Course = {
    eyeAt: (p) => [across(p)[0], height(p), flown(p)],
    tiltAt(p) {
      const fov = fovFor(screen);
      if (p < 19.4) return horizon(keyed(HORIZON, p), fov) + FOLLOW * lifted(p);
      return p < 23
        ? lerp(horizon(HORIZON_STOP, fov), watched(p), ramp(19.4, 21.8, p))
        : lerp(watched(p), horizon(HORIZON_END, fov), ramp(24.3, 25.8, p));
    },
  };
  courses.set(key, made);
  return made;
}

/** How much it leans: a little into the turn, and never where there are words to read. */
function bankAt(p: number, eyeAt: (p: number) => Vec3): number {
  const e = 0.25;
  const turning = (eyeAt(p + e)[0] + eyeAt(p - e)[0] - 2 * eyeAt(p)[0]) / (e * e);
  let free = ramp(0, 1, p) * (1 - ramp(STOP - 0.2, STOP + 0.7, p));
  for (let k = 0; k < 5; k++) {
    const t = p - projectStart(k) - READ;
    free *= 1 - ramp(-0.6, -0.25, t) * (1 - ramp(0.35, 0.8, t));
  }
  return clamp(turning * 0.0028, -0.16, 0.16) * free;
}

// Every place is a blend of the places around it, so nothing in the course can start or stop suddenly.
const AROUND = [-3, -2, -1, 0, 1, 2, 3].map((i) => ({ off: i * 0.09, share: Math.exp(-((i / 1.7) ** 2)) }));
const WHOLE = AROUND.reduce((sum, { share }) => sum + share, 0);

export function viewAt(p: number, screen: Screen): View {
  const { eyeAt, tiltAt } = courseFor(screen), eye: Vec3 = [0, 0, 0];
  let up = 0, aside = 0, bank = 0, fov = 0;
  for (const { off, share } of AROUND) {
    const at = clamp(p + off, Math.min(p, 0), LENGTH), w = share / WHOLE;
    eyeAt(at).forEach((v, i) => (eye[i] += v * w));
    up += tiltAt(at) * w;
    aside += 0.22 * ramp(20.6, 22.5, at) * (1 - ramp(22.8, 24.8, at)) * w; // its shadow falls to the right
    bank += bankAt(at, eyeAt) * w;
    fov += (fovFor(screen) + momentAt(at).widen * leadScale(screen)) * w;
  }
  const across = Math.atan2(-eye[0], 90 * leadScale(screen)) + aside * clamp(screen.width / screen.height, 0.6, 1); // roughly towards the figure
  const aim: Vec3 = [
    eye[0] + Math.sin(across) * Math.cos(up) * 20,
    eye[1] + Math.sin(up) * 20,
    eye[2] - Math.cos(across) * Math.cos(up) * 20,
  ];
  return { eye, aim, bank, fov };
}
