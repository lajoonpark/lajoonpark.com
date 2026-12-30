export type Vec3 = [number, number, number];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 before `a`, 1 after `b`, easing in and out between them. */
export function ramp(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** A value that eases from key to key. */
export function keyed(keys: readonly (readonly [at: number, value: number])[], x: number): number {
  const next = keys.findIndex(([at]) => x < at);
  if (next === 0) return keys[0][1];
  if (next < 0) return keys[keys.length - 1][1];
  const [a, from] = keys[next - 1], [b, to] = keys[next];
  return lerp(from, to, ramp(a, b, x));
}

/** A smooth curve through its keys that never turns back between them. */
export function steady(keys: readonly (readonly [at: number, value: number])[]): (at: number) => number {
  const last = keys.length - 1;
  const rate = keys.slice(1).map(([at, value], i) => (value - keys[i][1]) / (at - keys[i][0]));
  const slope = keys.map(([at], i) => {
    if (i === 0 || i === last) return rate[i === 0 ? 0 : last - 1];
    const a = rate[i - 1], b = rate[i];
    if (a * b <= 0) return 0;
    const before = at - keys[i - 1][0], after = keys[i + 1][0] - at;
    return (3 * (before + after)) / ((2 * after + before) / a + (after + 2 * before) / b);
  });
  return (at) => {
    at = clamp(at, keys[0][0], keys[last][0]);
    let i = 0;
    while (i < last - 1 && at > keys[i + 1][0]) i++;
    const [from, a] = keys[i], [to, b] = keys[i + 1], h = to - from, t = (at - from) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * slope[i] + (3 * t2 - 2 * t3) * b + (t3 - t2) * h * slope[i + 1];
  };
}

/** Random numbers from 0 to 1 that come out the same every time for the same seed. */
export function random(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
