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
const STRETCHES = [
  { when: [2.05, 2.9, 3.6], pull: 0.15, widen: 2, bend: 0 },
  { when: [2.05, 2.9, 3.6], pull: 0.5, widen: 5, bend: 0 },
  { when: [2.05, 2.9, 3.6], pull: 1.1, widen: 8, bend: 0 },
  { when: [2.05, 2.9, 3.6], pull: 1.8, widen: 11, bend: 0.5 },
  { when: [1.6, 2.4, 2.9], pull: 2.7, widen: 14, bend: 1 }, // takes the last name's letters with it, then goes slack
] as const;

const LINES = [[18, 19], [19, 20], [20, 21], [24.5, 25.5], [25.5, 26], [26, LENGTH + 1]] as const;
const APPEAR = 0.15;

const IDLE = [[16.9, 1], [17.05, 0], [21, 0], [21.4, 0.35], [24.2, 0.35], [24.5, 0], [25.5, 0], [25.8, 0.35]] as const;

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

  let pull = 0, widen = 0, bend = 0;
  STRETCHES.forEach((stretch, k) => {
    const [starts, peaks, gone] = stretch.when, t = p - projectStart(k);
    const strength = ramp(starts, peaks, t) * (1 - ramp(peaks, gone, t));
    pull += stretch.pull * strength;
    widen += stretch.widen * strength;
    bend += stretch.bend * strength;
  });

  return {
    p,
    project,
    rise: ramp(0.35, 1.15, p - projectStart(project)),
    pull,
    widen,
    bend,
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
