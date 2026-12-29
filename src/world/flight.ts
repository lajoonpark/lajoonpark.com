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

/** Where in a project its name reads straight, in screens from the project's start. */
export const READ = 1.2;
export const projectStart = (k: number) => 2 + 3 * k;

const CHANGE = 2.6; // where one project's name makes way for the next, out of sight

// One stretch per project, each stronger than the last. [starts, peaks, gone], in screens from the project's start.
// Most of it is the view opening wide while you fly in: everything ahead shrinks away together, and the snow beside you races by.
const STRETCHES = [
  { when: [1.65, 2.55, 3.4], pull: 0.1, widen: 13, bend: 0, strain: 0.4 },
  { when: [1.65, 2.6, 3.45], pull: 0.2, widen: 21, bend: 0, strain: 0.55 },
  { when: [1.65, 2.65, 3.5], pull: 0.3, widen: 28, bend: 0, strain: 0.7 },
  { when: [1.65, 2.7, 3.55], pull: 0.355, widen: 33, bend: 0.5, strain: 0.85 },
  { when: [1.5, 2.35, 2.95], pull: 0.5, widen: 41, bend: 1, strain: 1 }, // takes the last name's letters with it, then goes slack
] as const;

const LINES = [[18, 19], [19, 20], [20, 21], [24.5, 25.5], [25.5, 26], [26, LENGTH + 1]] as const;
const APPEAR = 0.15;

const IDLE = [[16.9, 1], [17.05, 0], [17.4, 0], [18.2, 0.4]] as const; // the world holds its breath when it stops

export interface Moment {
  p: number;
  /** 0 to 4: whose name and object are set up. */
  project: number;
  /** 0 to 1: how far they've come up. */
  rise: number;
  /** How much longer the ground ahead is: 1 means twice as long. */
  pull: number;
  /** 0 to 1: how far the horizon bends. */
  bend: number;
  /** Degrees added to the view. */
  widen: number;
  /** 0 to 1: how hard the picture itself is being pulled. */
  strain: number;
  /** 1 walking, 0 standing. */
  walk: number;
  /** 0 facing away, 1 facing you. */
  turn: number;
  /** How much sway and drifting snow there is. */
  idle: number;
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

  let pull = 0, widen = 0, bend = 0, strain = 0;
  STRETCHES.forEach((stretch, k) => {
    const [starts, peaks, gone] = stretch.when, t = p - projectStart(k);
    const strength = ramp(starts, peaks, t) * (1 - ramp(peaks, gone, t));
    pull += stretch.pull * strength;
    widen += stretch.widen * strength;
    bend += stretch.bend * strength;
    strain += stretch.strain * strength;
  });

  return {
    p,
    project,
    rise: ramp(0.35, 1.15, p - projectStart(project)),
    pull,
    widen,
    bend,
    strain,
    walk: 1 - ramp(17, 17.1, p),
    turn: ramp(17.35, 17.95, p),
    idle: keyed(IDLE, p),
    lines: LINES.map(([from, to]) => ramp(from, from + APPEAR, p) * (1 - ramp(to - APPEAR, to, p))),
    shadowStars: ramp(21.6, 22.4, p),
    body: ramp(22.2, 22.8, p),
    crack: ramp(26.5, 27, p),
    fall: ramp(27, 28.4, p),
    space: ramp(27.2, 27.8, p),
    ending: ramp(27.6, 28.4, p),
  };
}
