/* How the light files are stored. The tool that works out the light and the site that shows it both read this. */

/** Each file stores (light / max) ^ (1 / 3), so dark corners keep their detail. */
export const LIGHT_MAX = 10, AIR_MAX = 6, CURVE = 3;

/** The colour of a tube, and of the light at the end of a passage. */
export const TUBE_COLOR = [0.93, 1, 0.95] as const, GLOW_COLOR = [1, 0.93, 0.8] as const;
