import type { Measure } from "../../src/building/headline";
import { TYPED } from "../../src/lib/type";

/** Where the ink of every name starts and ends in Big Shoulders Display 800, in ems. Measured in Chromium. */
const INK: Record<string, readonly [number, number]> = { LAJOON: [0.0432, 2.6276], PARK: [0.0432, 1.7507], SIENNA: [0.0283, 2.4836], COLLATERAL: [0.0377, 4.0784], SOLAN: [0.0283, 2.1846] };

/** What the browser would say, for tests that run without one. */
export const measure: Measure = (text, alphabet) => {
  if (alphabet === TYPED) return { left: 0, width: text.length * 0.6 };
  const ink = INK[text];
  if (!ink) throw new Error(`Measure "${text}" too`);
  return { left: ink[0], width: ink[1] - ink[0] };
};
