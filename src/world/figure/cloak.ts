// The cloak: a sheet of cloth hung round its shoulders, open at the front. It's worked out strand by strand from the wind and the time
// and nothing else, so any moment can be drawn on its own. Every strand keeps its length, whatever the wind does with it.
import { ramp } from '../math.ts';

export const ACROSS = 48, DOWN = 34; // strands from one edge to the other, and points down each of them
/** The points that lie on its neck and shoulders. The rest is free. */
export const HELD = 5;
const OPEN = 2.35; // how far round it goes from the middle of its back, in radians

// Over its collar and shoulders: [height, half as wide, half as deep, how far back its middle is]
const SHOULDERS = [[1.648, 0.1, 0.094, -0.028], [1.585, 0.094, 0.086, -0.026], [1.525, 0.13, 0.102, -0.026], [1.462, 0.172, 0.119, -0.026], [1.4, 0.196, 0.131, -0.024], [1.345, 0.206, 0.139, -0.024]] as const;

export interface Breeze {
  /** Which way the wind blows, to its left and to its front, and how hard: 1 is a good breeze. */
  blow: readonly [number, number];
  /** 0 to 1: how little the cloth weighs. */
  lift: number;
}

/** Where every point is, strand by strand, in metres, with the figure standing at 0 and facing +z. */
export function drape(into: Float32Array, { blow: [bx, bz], lift }: Breeze, time: number): Float32Array {
  const hard = Math.hypot(bx, bz), wx = hard ? bx / hard : 1, wz = hard ? bz / hard : 0;
  for (let j = 0; j < ACROSS; j++) {
    const across = j / (ACROSS - 1), round = (across * 2 - 1) * OPEN, ox = Math.sin(round), oz = -Math.cos(round);
    const lee = ox * wx + oz * wz; // 1 on the side the wind blows to, -1 on the side it comes from, where it presses the cloth against the body
    const free = 0.18 + 0.82 * ramp(-0.75, 0.55, lee), edge = Math.abs(across * 2 - 1) ** 5;
    const long = 1.22 + 0.12 * Math.cos(round) - 0.2 * edge + 0.6 * Math.min(hard, 1.2) * ramp(-0.3, 1.1, lee) ** 2;
    const step = long / (DOWN - 1 - HELD), gust = 1 + 0.16 * Math.sin(time * 0.9 + 0.6) + 0.1 * Math.sin(time * 1.7 + 2);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < DOWN; i++) {
      if (i <= HELD) {
        const [high, wide, deep, back] = SHOULDERS[i], front = (1 + Math.cos(round - Math.PI)) / 2;
        const pleat = 1 + 0.03 * (i / HELD) * Math.sin(round * 9 + 0.6);
        [x, y, z] = [ox * wide * pleat, high - 0.05 * front * (1 - i / HELD), back + oz * deep * pleat];
      } else {
        const s = (i - HELD) / (DOWN - 1 - HELD), loose = ramp(0, 0.5, s);
        const push = hard * gust * free * (0.35 + 0.75 * loose), swell = Math.min(hard, 1.5) * free * loose;
        // Two waves run down the cloth, a slow one that swings it from side to side and a quicker one that lifts it.
        const swing = swell * 0.6 * Math.sin(s * 5.2 - time * 2.6 + round * 0.9), rise = swell * 0.62 * Math.sin(s * 6.4 - time * 3.1 + round * 1.5 + 1);
        const flare = 0.06 + 0.1 * (1 - loose) + 0.1 * Math.sin(round * 9 + 0.6) * loose * (1 - 0.6 * Math.min(hard, 1));
        const idle = 0.03 * loose * Math.sin(time * 0.8 + round * 2 + s * 3);
        const dx = wx * push - wz * swing + ox * flare + idle, dz = wz * push + wx * swing + oz * flare, dy = -1 + rise + lift * free * loose * 1.05;
        const l = step / Math.hypot(dx, dy, dz);
        x += dx * l;
        y += dy * l;
        z += dz * l;
        // It lies on the snow when it reaches it.
        const low = 0.03 + 0.012 * Math.sin(round * 9);
        if (y < low) y = low;
      }
      const n = (j * DOWN + i) * 3;
      into[n] = x;
      into[n + 1] = y;
      into[n + 2] = z;
    }
  }
  return into;
}

/** The corners of its triangles, and it's the same on both sides. */
export function weave(): Uint16Array {
  const faces: number[] = [];
  for (let j = 1; j < ACROSS; j++)
    for (let i = 1; i < DOWN; i++) {
      const a = (j - 1) * DOWN + i - 1, b = a + DOWN;
      faces.push(a, b, a + 1, b, b + 1, a + 1);
    }
  return Uint16Array.from(faces);
}

/** Which way the cloth faces at every point: away from the body. */
export function facings(at: Float32Array, into: Float32Array): Float32Array {
  for (let j = 0; j < ACROSS; j++)
    for (let i = 0; i < DOWN; i++) {
      const a = (Math.max(j - 1, 0) * DOWN + i) * 3, b = (Math.min(j + 1, ACROSS - 1) * DOWN + i) * 3;
      const c = (j * DOWN + Math.max(i - 1, 0)) * 3, d = (j * DOWN + Math.min(i + 1, DOWN - 1)) * 3;
      const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2];
      const vx = at[d] - at[c], vy = at[d + 1] - at[c + 1], vz = at[d + 2] - at[c + 2];
      const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = Math.hypot(x, y, z) || 1, n = (j * DOWN + i) * 3;
      into[n] = x / l;
      into[n + 1] = y / l;
      into[n + 2] = z / l;
    }
  return into;
}
