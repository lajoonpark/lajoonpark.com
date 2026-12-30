// The whole flight as numbers: what everything should be doing at any place `p`.
// `p` is how far down the page you are, in screens. Nothing here knows about 3D or time,
// so any place can be jumped to, scrolled back to, or tested on its own.
import { clamp, keyed, ramp } from './math.ts';

export const STEPS = [
  ['open', 2],
  ['projects', 15],
  ['stop', 1],
  ['words', 3],
  ['landing', 2],
  ['reveal', 1.5],
  ['question', 1],
  ['offer', 1],
  ['break', 1.5],
  ['ending', 1],
] as const;

export const LENGTH = 29;
export const STOP = 17; // where the figure stops walking

/** Where in a project its name reads straight, in screens from the project's start. */
export const READ = 1.2;
export const projectStart = (k: number) => 2 + 3 * k;

const CHANGE = 2.6; // where one project's name makes way for the next, out of sight

// The world bends once per project, each time further than the last. [starts, peaks, gone], in screens from the project's start.
// curl is how far round the land has come where the figure is, and twist is how far it's rolled over, both in radians.
// tower is how far round the land behind it goes. A little past upright is plenty: any more and it would come right over and hit you.
const STRETCHES = [
  { when: [1.45, 2.4, 3.35], curl: 0.2, tower: 0.45, twist: 0, widen: 3, strain: 0.6 },
  { when: [1.45, 2.45, 3.35], curl: 0.4, tower: 0.95, twist: -0.16, widen: 5, strain: 0.68 },
  { when: [1.4, 2.45, 3.4], curl: 0.6, tower: 1.35, twist: 0.45, widen: 7, strain: 0.77 },
  { when: [1.4, 2.45, 3.4], curl: 0.8, tower: 1.6, twist: -0.42, widen: 10, strain: 0.88 },
  { when: [1.35, 2.25, 2.97], curl: 1, tower: 1.75, twist: 0.35, widen: 16, strain: 1 }, // then it goes slack
] as const;
// While it bends, the land between you and the figure is pulled out until it's a whole piece longer. Only then does new snow settle on it.
// [starts to give, all the way out, settled]
const PULLS = [[1.7, 2.65, 3.2], [1.7, 2.65, 3.2], [1.7, 2.65, 3.2], [1.65, 2.65, 3.2], [1.5, 2.3, 2.97]] as const;
const LAST = 0.6; // the last piece never finishes
export const GROWN = 4 + LAST;
const SLACK = [2.3, 2.97] as const; // and the last time, most of it goes again

// The seal behind it all is there a little earlier: [starts to write, written, starts to go, gone]. On the snow it's wider every time, in metres.
const SEALS = [[1.25, 2.05, 2.6, 3.2], [1.25, 2.05, 2.6, 3.2], [1.25, 2.05, 2.6, 3.2], [1.25, 2.05, 2.6, 3.2], [1.25, 1.95, 2.3, 2.95]] as const;
const REACHES = [25, 30, 34, 37, 40] as const;
const TAUT = [0.55, 0.65, 0.76, 0.88, 1] as const; // how far out of shape it's pulled there

const LINES = [[18, 19], [19, 20], [20, 21], [24.5, 25.5], [25.5, 26], [26, LENGTH + 1]] as const;
const APPEAR = 0.15;

const IDLE = [[16.9, 1], [17.05, 0], [17.4, 0], [18.2, 0.4]] as const; // the world holds its breath when it stops
const WIND = [[16.8, 1], [17.25, 0.06], [17.5, 0.06], [18.6, 0.75], [21.4, 0.75], [22.6, 0.4], [24.5, 0.6]] as const; // and so does the wind

export interface Moment {
  p: number;
  /** 0 to 4: whose name and object are set up. */
  project: number;
  /** 0 to 1: how far they've come up. */
  rise: number;
  /** How far round the land has curled where the figure is, in radians, and how far it's rolled to the side. */
  curl: number;
  twist: number;
  /** How far round the land behind it goes. */
  tower: number;
  /** Which stretch pulled the land last, how many pieces longer it all is by now, and how far new snow has settled over the last of them. */
  pull: number;
  grown: number;
  fresh: number;
  /** 0 to 1: how much the world has let go, at the very end. */
  slack: number;
  /** Degrees added to the view. */
  widen: number;
  /** 0 to 1: how unreal it all looks. */
  strain: number;
  /** 0 to 1: how bright the seal is, and how many of its rings are written. */
  seal: number;
  written: number;
  /** Metres from the figure to its edge on the snow. */
  reach: number;
  /** 0 to 1: how far out of shape it's been pulled there. */
  taut: number;
  /** 1 walking, 0 standing. */
  walk: number;
  /** 0 facing away, 1 facing you. */
  turn: number;
  /** How much sway and drifting snow there is. */
  idle: number;
  /** How hard the wind blows. */
  wind: number;
  /** How far each of the figure's lines is there, 0 to 1. */
  lines: number[];
  /** Stars in its shadow. */
  shadowStars: number;
  /** Its body, from black to space. */
  body: number;
  crack: number;
  fall: number;
  space: number;
  ending: number;
}

export function momentAt(place: number): Moment {
  const p = clamp(place, 0, LENGTH);
  const project = clamp(Math.floor((p - 2 + (3 - CHANGE)) / 3), 0, 4);

  let curl = 0, tower = 0, twist = 0, widen = 0, strain = 0, pull = 0, grown = 0, fresh = 0, seal = 0, written = 0, reach: number = REACHES[0], taut = 0;
  STRETCHES.forEach((stretch, k) => {
    const [starts, peaks, gone] = stretch.when, t = p - projectStart(k);
    const strength = ramp(starts, peaks, t) * (1 - ramp(peaks, gone, t));
    curl += stretch.curl * strength;
    tower += stretch.tower * strength;
    twist += stretch.twist * strength;
    widen += stretch.widen * strength;
    strain += stretch.strain * strength;
    const [gives, out, settled] = PULLS[k];
    grown += (k < 4 ? 1 : LAST) * ramp(gives, out, t);
    if (t > gives) [pull, fresh] = [k, ramp(out, settled, t)];
    const [writes, whole, goes, dark] = SEALS[k];
    seal += ramp(writes, writes + 0.4, t) * (1 - ramp(goes, dark, t));
    if (t > writes) [written, reach, taut] = [k + ramp(writes, whole, t), REACHES[k], TAUT[k] * ramp(gives, out, t)];
  });

  return {
    p,
    project,
    rise: ramp(0.35, 1.15, p - projectStart(project)),
    curl,
    tower,
    twist,
    pull,
    grown,
    fresh,
    slack: ramp(14 + SLACK[0], 14 + SLACK[1], p),
    widen,
    strain,
    seal,
    written,
    reach,
    taut,
    walk: 1 - ramp(STOP, STOP + 0.1, p),
    turn: ramp(17.35, 17.95, p),
    idle: keyed(IDLE, p),
    wind: keyed(WIND, p) + 0.5 * strain,
    lines: LINES.map(([from, to]) => ramp(from, from + APPEAR, p) * (1 - ramp(to - APPEAR, to, p))),
    shadowStars: ramp(21.6, 22.4, p),
    body: ramp(22.2, 22.8, p),
    crack: ramp(26.5, 27, p),
    fall: ramp(27, 28.4, p),
    space: ramp(27.2, 27.8, p),
    ending: ramp(27.6, 28.4, p),
  };
}
