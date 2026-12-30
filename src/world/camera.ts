// The bird: where it is and what it's looking at, at any place in the flight.
import { home, SPACING, STOP_Z, strolledTo, tallness } from './figure/stroll.ts';
import { LENGTH, momentAt, projectStart, READ, STOP } from './flight.ts';
import { closer, FIGURE_HEIGHT, fovFor, half, leadScale, type Screen, type View } from './framing.ts';
import { clamp, lerp, ramp, steady, type Vec3 } from './math.ts';
import { fold } from './warp.ts';

const FEET = 0.75; // how far in front of its feet you look when you land

export const siteAt = (k: number) => ({ x: 0, z: 0 - SPACING * k, side: k % 2 ? -1 : 1 }) as const;

// The bird rides two long waves, and nothing else moves it until the stop. Keys placed one by one always end in nodding.
// Once a project it rises to look over the name, then sinks behind the figure. Once every two it drifts from one side to the other.
const LAP = projectStart(1) - projectStart(0), FIRST = projectStart(0) + READ;
const wave = (p: number) => Math.cos((2 * Math.PI * (clamp(p, FIRST - LAP / 2, FIRST + 4.5 * LAP) - FIRST)) / LAP); // 1 where a name reads, -1 halfway between
const weave = (p: number) => Math.sin((Math.PI * (p - FIRST)) / LAP); // 0 where a name reads

const HIGH = [3.3, 8.4] as const; // metres up, at its lowest and highest
const WIDE = 5, LEAN = 0.06; // metres to the side, and how far it leans into the turn, in radians
const AHEAD = 36; // how far before the name it reads from
const LINGER = 5.5, EARLY = 1.75; // it's slowest while the world bends, and makes up for it over the name

const OPENING = { z: 127, high: 2.4, horizon: -0.323 };

// Where the horizon sits, from -1 at the bottom of the screen to 1 at the top. It's the same on every screen.
const HORIZON = [-0.04, 0.36] as const; // as it sinks behind the figure, and as it looks over a name
const HORIZON_STOP = -0.4325; // while it speaks
const HORIZON_END = -0.5; // a quarter of the way up, with sky above it for words

// From the stop to its feet you close in the way things approach in a dream: always by the same share of what's left.
// [when, how much of the way]
const APPROACH = [[16, -0.13], [STOP, 0], [18, 0.14], [19, 0.3], [20, 0.46], [21, 0.63], [22, 0.88], [22.7, 1]] as const;
const LANDED = 2.5; // metres from it

const FOLLOW = 0.5, EASE = 0.65; // how much of the way it looks up after the figure, and how early and late, in screens. The rest is how far the figure climbs the picture

type Course = { eyeAt: (p: number) => Vec3; tiltAt: (p: number) => number; bankAt: (p: number) => number };
const courses = new Map<string, Course>();

function courseFor(screen: Screen): Course {
  const scale = leadScale(screen), near = closer(screen), key = `${scale.toFixed(4)} ${near.toFixed(4)}`;
  const known = courses.get(key);
  if (known) return known;
  const homeZ = home(screen)[2], gap = STOP_Z - homeZ, landed = LANDED * near;

  // How far it is into the flight, and how far into the stop.
  const begun = (p: number) => ramp(0, 2.4, p), stopping = (p: number) => ramp(15.9, 18, p);

  const flight = (p: number) => {
    const slow = (at: number) => LINGER * Math.sin((2 * Math.PI * (at - FIRST + EARLY)) / LAP);
    const even = (at: number) => AHEAD - (SPACING / LAP) * (at - FIRST);
    return lerp(even(p) + OPENING.z - even(0), even(p) + slow(p) - slow(FIRST), begun(p));
  };
  const share = steady(APPROACH);
  const landing = (p: number) => homeZ + Math.exp(lerp(Math.log(gap), Math.log(landed), share(p)));
  const settle = steady([[22.7, landed], [23.4, 2.3 * near]]);
  const forwards = (p: number) => (p < 22.7 ? lerp(flight(p), landing(p), ramp(16.2, 17.6, p)) : homeZ + settle(p));
  // Then it backs away, slowly, for the rest of the flight.
  const back = steady([[23.4, 2.3], [24.5, 2.7], [25.5, 5], [26.5, 8.4], [27.5, 10.2], [29, 11.6]].map(([at, z]) => [at, homeZ + z * near]));
  const flown = (p: number) => (p < 23.4 ? forwards(p) : back(p));
  const low = steady([[16, 2.8], [18, 2.2], [19.5, 1.6], [21, 1.3], [22.6, 1.6], [24.4, 1.6], [25.6, 1.3], [27, 1.25], [29, 1.4]]);
  const height = (p: number) => lerp(lerp(OPENING.high, lerp(...HIGH, 0.5 + wave(p) / 2), begun(p)), low(p), stopping(p));
  const aside = (p: number) => WIDE * weave(p) * begun(p) * (1 - stopping(p));

  // On the way in it keeps its eye on the figure: its chest, then the snow at its feet, then its face.
  const watched = (p: number) => {
    const down = ramp(20.4, 22.7, p) * (1 - ramp(22.5, 25, p)), up = lerp(lerp(1.05, 1.68, ramp(21.5, 24, p)), 0, down);
    return Math.atan2(up - height(p), flown(p) - homeZ - FEET * near * down);
  };
  const horizon = (at: number, fov: number) => -Math.atan(at * half(fov));

  // When the land curls up it takes the figure with it. The bird knows that's coming, so it looks up early and slowly.
  const lift = (p: number) => {
    const { curl, twist, tower } = momentAt(p);
    if (!curl) return 0;
    const eyeZ = flown(p), z = strolledTo(p, screen), middle = (FIGURE_HEIGHT / 2) * tallness(p, screen);
    const [, y, foldedZ] = fold([0, middle, z], { eyeZ, figure: eyeZ - z, curl, twist, tower, from: 0, more: 0, fresh: 0, calm: 0 });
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
    eyeAt: (p) => [aside(p), height(p), flown(p)],
    bankAt: (p) => (-LEAN / WIDE) * aside(p),
    tiltAt(p) {
      const fov = fovFor(screen);
      if (p < 19.2) {
        const at = lerp(lerp(OPENING.horizon, lerp(...HORIZON, 0.5 + wave(p) / 2), begun(p)), HORIZON_STOP, stopping(p));
        return horizon(at, fov) + FOLLOW * lifted(p);
      }
      return p < 23
        ? lerp(horizon(HORIZON_STOP, fov), watched(p), ramp(19.2, 22, p))
        : lerp(watched(p), horizon(HORIZON_END, fov), ramp(24.3, 25.8, p));
    },
  };
  courses.set(key, made);
  return made;
}

// Every place is a blend of the places around it, so nothing in the course can start or stop suddenly.
const AROUND = [-3, -2, -1, 0, 1, 2, 3].map((i) => ({ off: i * 0.09, share: Math.exp(-((i / 1.7) ** 2)) }));
const WHOLE = AROUND.reduce((sum, { share }) => sum + share, 0);

export function viewAt(p: number, screen: Screen): View {
  const { eyeAt, tiltAt, bankAt } = courseFor(screen), eye: Vec3 = [0, 0, 0];
  let up = 0, aside = 0, bank = 0, fov = 0;
  for (const { off, share } of AROUND) {
    const at = clamp(p + off, Math.min(p, 0), LENGTH), w = share / WHOLE;
    eyeAt(at).forEach((v, i) => (eye[i] += v * w));
    up += tiltAt(at) * w;
    aside += 0.22 * ramp(20.6, 22.5, at) * (1 - ramp(22.8, 24.8, at)) * w; // its shadow falls to the right
    bank += bankAt(at) * w;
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
