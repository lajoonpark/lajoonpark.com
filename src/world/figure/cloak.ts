// The cloak: a sheet of cloth that closes at its throat, lies over its shoulders and arms, and opens on the way down.
// It's worked out strand by strand from the wind and the time and nothing else, so any moment can be drawn on its own.
// Every strand keeps its length, whatever the wind does with it, and none of them goes through the body.
import { lerp, ramp, steady } from '../math.ts';

export const ACROSS = 144, DOWN = 42; // strands from one edge to the other, and points down each of them
/** The points that lie on its neck and shoulders. The rest is free. */
export const HELD = 12;
const THROAT = 3.12, OPEN = 2.92; // how far round it goes from the middle of its back, in radians: nearly all the way at the throat, and less over its chest

// Over its shoulders, from under the wrap at its neck: [height, half as wide, half as deep, how far back its middle is]
const OVER = [[1.575, 0.074, 0.07, -0.028], [1.552, 0.094, 0.084, -0.028], [1.532, 0.122, 0.1, -0.027], [1.507, 0.155, 0.114, -0.026], [1.471, 0.185, 0.126, -0.025], [1.42, 0.207, 0.135, -0.023], [1.365, 0.219, 0.141, -0.022], [1.31, 0.226, 0.145, -0.021]] as const;
const SHOULDERS = Array.from({ length: HELD + 1 }, (_, i) => [0, 1, 2, 3].map((c) => steady(OVER.map((row, n) => [n / (OVER.length - 1), row[c]]))(i / HELD)));

// The room its body needs under the cloak: [height, half as wide, half as deep, how far back its middle is]
const ROOM = [[0, 0.302, 0.258, -0.056], [0.3, 0.262, 0.215, -0.04], [0.6, 0.232, 0.177, -0.027], [0.9, 0.221, 0.153, -0.017], [1.2, 0.224, 0.143, -0.019], [1.31, 0.222, 0.141, -0.021]] as const;
const around = [1, 2, 3].map((c) => steady(ROOM.map((row) => [row[0], row[c]])));

export interface Breeze {
  /** Which way the wind blows, to its left and to its front, and how hard: 1 is a good breeze. */
  blow: readonly [number, number];
  /** 0 to 1: how little the cloth weighs. */
  lift: number;
  /** 1 walking, 0 standing. */
  walk: number;
}

/** The room its body needs at a height: half as wide, half as deep, and where its middle is, to its left and to its front. The robe inside leans with the wind and trails when it walks. */
export function roomAt(y: number, { blow: [bx, bz], walk }: Breeze): [number, number, number, number] {
  const [wide, deep, back] = around.map((at) => at(y)), free = (1 - ramp(0.1, 1.15, y)) ** 1.6, more = 0.07 * free * Math.hypot(bx, bz);
  return [wide + more, deep + more, 0.15 * free * bx, back + 0.15 * free * bz - 0.075 * free * walk];
}

const SOFT = 0.1; // it leaves the body gradually, not at a corner
const ROWS = 48, TOP = ROOM[ROOM.length - 1][0], room = new Float32Array((ROWS + 2) * 4); // the same for one picture, because it's looked up thousands of times

/** Where every point is, strand by strand, in metres, with the figure standing at 0 and facing +z. */
export function drape(into: Float32Array, breeze: Breeze, time: number): Float32Array {
  const { blow: [bx, bz], lift } = breeze, hard = Math.hypot(bx, bz), wx = hard ? bx / hard : 1, wz = hard ? bz / hard : 0;
  const gust = 1 + 0.16 * Math.sin(time * 0.9 + 0.6) + 0.1 * Math.sin(time * 1.7 + 2);
  for (let i = 0; i < ROWS + 2; i++) room.set(roomAt((i / ROWS) * TOP, breeze), i * 4);
  for (let j = 0; j < ACROSS; j++) {
    const across = (j / (ACROSS - 1)) * 2 - 1, round = across * OPEN, ox = Math.sin(round), oz = -Math.cos(round);
    const lee = ox * wx + oz * wz; // 1 on the side the wind blows to, -1 on the side it comes from, where it presses the cloth against the body
    const heavy = ramp(0, 0.9, -Math.sin(round / 2) * wx); // the half that hangs on that side stays there
    const free = (0.18 + 0.82 * ramp(-0.75, 0.55, lee)) * (1 - 0.72 * heavy * Math.min(hard * 2, 1)), front = ramp(1.2, OPEN, Math.abs(round));
    const long = 1.2 + 0.1 * Math.cos(round) - 0.45 * (1 - Math.sqrt(1 - Math.max((Math.abs(across) - 0.6) / 0.42, 0) ** 2)) + 0.6 * Math.min(hard, 1.2) * ramp(-0.3, 1.1, lee) ** 2 * (1 - heavy);
    const step = long / (DOWN - 1 - HELD);
    // Deep folds, no two the same.
    const fold = Math.sin(round * 7 + 0.6 + 0.6 * Math.sin(round * 2 + 1)), fine = Math.sin(round * 15 + 2 * Math.sin(round * 1.3));
    const ridge = 0.5 + 0.38 * fold + 0.12 * fine;
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < DOWN; i++) {
      if (i <= HELD) {
        const [high, wide, deep, back] = SHOULDERS[i], pleat = 1 + 0.09 * (i / HELD) * ridge, at = across * lerp(THROAT, OPEN, (i / HELD) ** 1.5);
        [x, y, z] = [Math.sin(at) * wide * pleat, high - 0.035 * front * (1 - i / HELD), back - Math.cos(at) * deep * pleat];
      } else {
        const s = (i - HELD) / (DOWN - 1 - HELD), loose = ramp(0, 0.5, s);
        const push = hard * gust * free * (0.35 + 0.75 * loose), swell = Math.min(hard, 1.5) * free * loose;
        // Two waves run down the cloth, a slow one that swings it from side to side and a quicker one that lifts it.
        const swing = swell * 0.6 * Math.sin(s * 5.2 - time * 2.6 - lee * 0.7 + round * 0.25), rise = swell * 0.62 * Math.sin(s * 6.4 - time * 3.1 - lee * 0.9 + round * 0.4 + 1);
        const flare = 0.02 + 0.05 * (1 - loose) + 0.11 * fold * loose * (1 - 0.6 * Math.min(hard, 1)) + 0.02 * fine;
        const idle = 0.03 * loose * Math.sin(time * 0.8 + round * 2 + s * 3), part = Math.sign(round) * front * 0.16;
        const fill = swell * 0.3 * (oz * wx - ox * wz); // the wind holds it open, like a sail
        const dx = wx * push - wz * (swing + fill) + ox * flare + idle + part, dz = wz * push + wx * (swing + fill) + oz * flare, dy = -1 + rise + lift * free * loose * 1.05;
        let l = step / Math.hypot(dx, dy, dz), gx = dx * l, gy = dy * l, gz = dz * l;
        // Where the body is in the way, it lies on it, and its folds stand clear of it.
        for (let again = 0; again < 3; again++) {
          const row = Math.min(Math.max((y + gy) / TOP, 0), 1) * ROWS, r = (row | 0) * 4, f = row - (row | 0);
          const wide = lerp(room[r], room[r + 4], f), deep = lerp(room[r + 1], room[r + 5], f), cx = lerp(room[r + 2], room[r + 6], f), cz = lerp(room[r + 3], room[r + 7], f);
          const u = (x + gx - cx) / wide, v = (z + gz - cz) / deep, k = Math.hypot(u, v), clear = 1.02 + 0.13 * ridge * ramp(0, 0.7, s);
          if (k >= clear + SOFT) break;
          const out = (clear + Math.max(k - clear + SOFT, 0) ** 2 / (4 * SOFT)) / k;
          gx = cx + u * out * wide - x;
          gz = cz + v * out * deep - z;
          if (again === 2) break;
          l = step / Math.hypot(gx, gy, gz);
          gx *= l;
          gy *= l;
          gz *= l;
        }
        x += gx;
        y += gy;
        z += gz;
        // It lies on the snow when it reaches it.
        const low = 0.03 + 0.012 * fold;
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
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1, n = (j * DOWN + i) * 3;
      into[n] = x / l;
      into[n + 1] = y / l;
      into[n + 2] = z / l;
    }
  return into;
}
