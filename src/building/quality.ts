import type { Settings } from "./renderer";

/** From full quality down. Resolution goes first because it's the hardest to notice. */
export const LEVELS: Settings[] = [
  { scale: 1, hazeSteps: 36, mirror: true },
  { scale: 0.82, hazeSteps: 36, mirror: true },
  { scale: 0.67, hazeSteps: 36, mirror: true },
  { scale: 0.67, hazeSteps: 18, mirror: true },
  { scale: 0.55, hazeSteps: 18, mirror: false },
];

/** A frame longer than this is slow. 60 frames a second is 16.7 ms each, and 50 is 20 ms. */
const SLOW = 22;
/** How much time to look at before deciding. */
const WINDOW = 1000;

/** How much shorter frames must get before a step down counts as a help. */
const HELPED = 0.9;
/** How many steps to try before deciding that the graphics chip isn't what's slow. */
const TRIES = 2;
/** How long frames don't count for after the window changes size. */
const REST = 500;

/** Watches how long frames take. When most of a second was slow, it goes down a level, and stays there if that helped.
    If it didn't, something else sets the pace, such as Low Power Mode, and it goes back up. */
export function createGovernor() {
  let level = 0, total = 0, frames: number[] = [], rest = 0;
  /** The last level that made a difference, how long its frames took, and how slow is too slow. */
  let best = 0, before = 0, limit = SLOW;

  function decide(middle: number) {
    if (level === best) {
      if (middle <= limit || level === LEVELS.length - 1) return;
      before = middle;
      level++;
    } else if (middle < before * HELPED) {
      best = level;
      decide(middle);
    } else if (level - best < TRIES && level < LEVELS.length - 1) level++;
    else {
      level = best;
      // Only worth another try if it gets slower still.
      limit = before / HELPED;
    }
  }

  return {
    /** Takes one frame's length, and gives back the level to draw at. */
    feed(ms: number): number {
      if (rest > 0) { rest -= ms; return level; }
      frames.push(ms);
      total += ms;
      if (total >= WINDOW) {
        // The middle frame, so one long hiccup doesn't count.
        decide(frames.sort((a, b) => a - b)[frames.length >> 1]!);
        total = 0;
        frames = [];
      }
      return level;
    },
    /** Every size the window passes through takes extra work, so those frames say nothing. */
    rest() {
      rest = REST;
      total = 0;
      frames = [];
    },
  };
}
