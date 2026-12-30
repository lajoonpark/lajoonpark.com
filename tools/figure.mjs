// Sculpts the figure and writes src/world/figure/body.bin: `npm run figure`.
// The body is a sum of smooth shapes that melt into each other. It's cut into triangles, thinned out,
// and hung on the skeleton in pose.ts. Nothing here comes from anyone else's model.
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { writeBody } from '../src/world/figure/body.ts';
import { BONES, SKELETON } from '../src/world/figure/pose.ts';
import { ramp, steady } from '../src/world/math.ts';

const CELL = Number(process.env.CELL ?? 0.007), POINTS = 8800;

/* ---------- shapes: how far a point is from their surface, negative inside ---------- */
const melt = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const carve = (a, b, k) => -melt(-a, b, k); // take b out of a
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz;
  const k = Math.hypot(X, Y, Z), g = Math.hypot(X / rx, Y / ry, Z / rz);
  return g ? (k * (k - 1)) / g : -Math.min(rx, ry, rz);
};
// From a to b, thick at both ends by its own amount. `flat` squashes it from front to back.
const limb = (x, y, z, ax, ay, az, bx, by, bz, ra, rb, flat = 1) => {
  const px = x - ax, py = y - ay, pz = (z - az) / flat, dx = bx - ax, dy = by - ay, dz = (bz - az) / flat;
  const h = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return (Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h)) * Math.min(1, flat);
};

/* ---------- the figure: someone tall in a long plain robe. It faces +z, and it's 1.9 m tall ---------- */
// The robe from the neck to the hem: [height, half its width, half its depth, how far back its middle is].
const ROBE = [
  [0.0, 0.272, 0.232, -0.056], [0.07, 0.265, 0.224, -0.053], [0.3, 0.234, 0.184, -0.039], [0.6, 0.204, 0.149, -0.024], [0.9, 0.183, 0.124, -0.014],
  [1.1, 0.174, 0.111, -0.012], [1.28, 0.168, 0.105, -0.015], [1.4, 0.154, 0.097, -0.02], [1.48, 0.12, 0.082, -0.025],
  [1.55, 0.082, 0.068, -0.028], [1.61, 0.064, 0.06, -0.024], [1.68, 0.06, 0.057, -0.018], [1.76, 0.05, 0.05, -0.014],
];
const HEM = 0.026;
const profile = [1, 2, 3].map((c) => steady(ROBE.map((row) => [row[0], row[c]])));
// Long folds that start at the waist and open out towards the hem. [where round it, how wide, how deep]
const FOLDS = [[0.35, 0.2, 0.9], [1.15, 0.24, 1], [1.95, 0.17, 0.7], [2.75, 0.26, 1.05], [3.7, 0.22, 0.9], [4.45, 0.19, 0.75], [5.35, 0.27, 1.05]];
function robe(x, y, z) {
  const at = Math.min(1.76, Math.max(0, y)), [w, d, back] = profile.map((f) => f(at));
  const X = x / w, Z = (z - back) / d, round = Math.atan2(Z, X) + 0.16 * (1 - at), open = 1 - ramp(0.1, 1.12, at);
  let fold = 0;
  for (const [where, wide, deep] of FOLDS) {
    const off = Math.atan2(Math.sin(round - where), Math.cos(round - where));
    fold += deep * Math.exp(-((off / wide) ** 2));
  }
  const side = (Math.hypot(X, Z) - 1 - open * 0.115 * (fold - 0.45)) * Math.min(w, d) * 0.86;
  return Math.max(-melt(-side, y - HEM - 0.012 * open * fold, 0.03), y - 1.76); // a soft edge at the hem
}
function head(x, y, z) {
  let d = egg(x, y, z, 0, 1.797, -0.012, 0.08, 0.101, 0.095);
  d = melt(d, egg(x, y, z, 0, 1.746, 0.016, 0.064, 0.078, 0.062), 0.06); // face
  d = melt(d, egg(x, y, z, 0, 1.7, 0.03, 0.04, 0.03, 0.038), 0.06); // chin
  d = carve(d, egg(x, y, z, 0.03, 1.764, 0.1, 0.026, 0.014, 0.018), 0.06); // where eyes would be
  return melt(d, limb(x, y, z, 0, 1.785, 0.07, 0, 1.742, 0.083, 0.007, 0.008), 0.034); // the line of a nose
}
// Its arms are under the cloth. All you see is that they're there.
function arm(x, y, z) {
  const d = limb(x, y, z, 0.128, 1.42, -0.022, 0.146, 1.15, -0.026, 0.05, 0.034);
  return melt(d, limb(x, y, z, 0.146, 1.15, -0.026, 0.1, 0.92, 0.02, 0.034, 0.016), 0.08);
}
// A soft wide wrap of cloth round its neck, slumped to the front. The cloak starts somewhere under it.
function wrap(x, y, z) {
  const Z = z + 0.022, round = Math.atan2(x, Z), low = ((1 + Math.cos(round - 0.25)) / 2) ** 2; // lower in front, and not quite in the middle
  const roll = (wide, deep, high, drop, thick, tall) => {
    const r = (Math.hypot(x / wide, (Z - 0.012 * low) / deep) - 1) * Math.min(wide, deep), h = y - high + drop * low;
    return (Math.hypot((r + h * 0.5) / thick, h / tall) - 1) * thick * 0.75 + 0.0035 * Math.sin(round * 5 + h * 60) * Math.sin(round * 2 + 1);
  };
  const outer = roll(0.108, 0.102, 1.556 + 0.006 * Math.sin(round * 2 + 1), 0.075, 0.028, 0.034);
  const inner = roll(0.082, 0.082, 1.61 + 0.008 * Math.sin(round * 2 - 0.8), 0.05, 0.022, 0.036);
  return melt(outer, inner, 0.022);
}
function leg(x, y, z) {
  let f = limb(x, y, z, 0.085, 0.3, -0.01, 0.085, 0.06, -0.02, 0.036, 0.034);
  f = melt(f, egg(x, y, z, 0.085, 0.034, -0.04, 0.032, 0.038, 0.038), 0.03); // heel
  f = melt(f, limb(x, y, z, 0.085, 0.045, 0, 0.09, 0.028, 0.135, 0.04, 0.03), 0.04);
  return Math.max(f, -y); // flat underneath
}
const parts = (x, y, z) => {
  const side = Math.abs(x);
  return [robe(x, y, z), head(Math.hypot(side, 0.016) - 0.004, y, z), arm(side, y, z), leg(side, y, z), wrap(x, y, z)];
};
function body(x, y, z) {
  const [r, h, a, l, w] = parts(x, y, z);
  return Math.min(melt(melt(melt(r, h, 0.045), a, 0.08), w, 0.008), l);
}

/* ---------- cut into triangles, one point per cell the surface passes through ---------- */
const low = [-0.36, -0.03, -0.35], n = [0.72, 1.97, 0.68].map((size) => Math.ceil(size / CELL));
const at = (i, j, k) => i + n[0] * (j + n[1] * k);
const field = new Float32Array(n[0] * n[1] * n[2]);
for (let k = 0; k < n[2]; k++)
  for (let j = 0; j < n[1]; j++)
    for (let i = 0; i < n[0]; i++) field[at(i, j, k)] = body(low[0] + i * CELL, low[1] + j * CELL, low[2] + k * CELL);

const EDGES = [];
for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) EDGES.push([a, a | bit]);
const corner = (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
const point = new Int32Array(field.length).fill(-1), spots = [], faces = [];
for (let k = 0; k < n[2] - 1; k++)
  for (let j = 0; j < n[1] - 1; j++)
    for (let i = 0; i < n[0] - 1; i++) {
      const sum = [0, 0, 0];
      let count = 0;
      for (const [a, b] of EDGES) {
        const A = corner(a), B = corner(b);
        const da = field[at(i + A[0], j + A[1], k + A[2])], db = field[at(i + B[0], j + B[1], k + B[2])];
        if (da < 0 === db < 0) continue;
        const t = da / (da - db);
        for (let c = 0; c < 3; c++) sum[c] += A[c] + (B[c] - A[c]) * t;
        count++;
      }
      if (!count) continue;
      point[at(i, j, k)] = spots.length / 3;
      spots.push(...[i, j, k].map((v, c) => low[c] + (v + sum[c] / count) * CELL));
    }
const quad = (a, b, c, d, out) => (out ? faces.push(a, b, c, a, c, d) : faces.push(a, c, b, a, d, c));
for (let k = 1; k < n[2] - 1; k++)
  for (let j = 1; j < n[1] - 1; j++)
    for (let i = 1; i < n[0] - 1; i++) {
      const inside = field[at(i, j, k)] < 0, p = (a, b, c) => point[at(i - a, j - b, k - c)];
      if (inside !== field[at(i + 1, j, k)] < 0) quad(p(0, 1, 1), p(0, 0, 1), p(0, 0, 0), p(0, 1, 0), inside);
      if (inside !== field[at(i, j + 1, k)] < 0) quad(p(1, 0, 1), p(1, 0, 0), p(0, 0, 0), p(0, 0, 1), inside);
      if (inside !== field[at(i, j, k + 1)] < 0) quad(p(1, 1, 0), p(0, 1, 0), p(0, 0, 0), p(1, 0, 0), inside);
    }

/* ---------- which way the surface faces, straight from the shapes ---------- */
function facing(x, y, z) {
  const e = 0.0008;
  const g = [
    body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e),
  ];
  const l = Math.hypot(...g) || 1;
  return g.map((v) => v / l);
}
// Settle every point exactly onto the surface first.
for (let i = 0; i < spots.length; i += 3)
  for (let r = 0; r < 3; r++) {
    const [x, y, z] = spots.slice(i, i + 3), d = body(x, y, z), g = facing(x, y, z);
    for (let c = 0; c < 3; c++) spots[i + c] -= g[c] * d * 0.9;
  }

/* ---------- thin it out ---------- */
await MeshoptSimplifier.ready;
const all = Float32Array.from(spots), ways = new Float32Array(all.length);
for (let i = 0; i < all.length; i += 3) ways.set(facing(...all.subarray(i, i + 3)), i);
const [thin, error] = MeshoptSimplifier.simplifyWithAttributes(
  Uint32Array.from(faces), all, 3, ways, 3, [0.3, 0.3, 0.3], null, POINTS * 6, 0.02, [],
);
const kept = new Map(), position = [];
const index = Uint16Array.from(thin, (v) => {
  if (!kept.has(v)) {
    kept.set(v, kept.size);
    position.push(...all.subarray(v * 3, v * 3 + 3));
  }
  return kept.get(v);
});
const count = kept.size;

/* ---------- hang it on the bones ---------- */
const END = { head: [0, 1.88, 0], leftHand: [0.1, 0.88, 0.04], leftFoot: [0.09, 0.02, 0.14], hips: [0, 0.9, 0] };
const PARTS = [
  ['hips', 'spine', 'chest', 'neck'], ['neck', 'head'], ['chest', 'leftUpperArm', 'leftForeArm', 'leftHand'],
  ['leftShin', 'leftFoot'], ['chest', 'neck'],
];
const child = (bone) => BONES.find((b) => SKELETON[b].from === bone && !/Thigh|Arm/.test(b.replace('ForeArm', ''))) ?? bone;
const far = (p, a, b) => {
  const d = b.map((v, c) => v - a[c]), q = p.map((v, c) => v - a[c]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const h = l ? Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l)) : 0;
  return Math.hypot(...q.map((v, c) => v - d[c] * h));
};
const give = (row, bone, much) => (row[BONES.indexOf(bone)] += much);
let hold = Array.from({ length: count }, (_, i) => {
  const p = position.slice(i * 3, i * 3 + 3), left = p[0] >= 0, q = [Math.abs(p[0]), p[1], p[2]];
  const near = parts(...p), part = near.indexOf(Math.min(...near)), row = new Float32Array(BONES.length);
  if (part === 0 && p[1] < 1.02) { // below the waist the robe is only nudged along by the legs inside it
    const nudged = 0.55 * (1 - ramp(0.35, 1.02, p[1])), over = ramp(-0.2, 0.2, p[0]);
    give(row, 'hips', 1 - nudged);
    give(row, 'leftThigh', nudged * over);
    give(row, 'rightThigh', nudged * (1 - over));
    return row;
  }
  for (const bone of PARTS[part]) {
    const end = END[bone] ?? SKELETON[child(bone)].at;
    const d = far(q, [...SKELETON[bone].at], [...end]);
    row[BONES.indexOf(left ? bone : bone.replace('left', 'right'))] = 1 / (d ** 4 + 1e-7);
  }
  const total = row.reduce((a, b) => a + b);
  return row.map((v) => v / total);
});
const beside = Array.from({ length: count }, () => new Set());
for (let i = 0; i < index.length; i += 3)
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    beside[index[i + a]].add(index[i + b]);
    beside[index[i + b]].add(index[i + a]);
  }
for (let round = 0; round < 10; round++)
  hold = hold.map((row, i) => {
    const mean = new Float32Array(row.length);
    for (const j of beside[i]) hold[j].forEach((v, b) => (mean[b] += v / beside[i].size));
    return row.map((v, b) => v * 0.4 + mean[b] * 0.6);
  });
const bones = new Uint8Array(count * 4), weights = new Uint8Array(count * 4), normal = new Int8Array(count * 4);
hold.forEach((row, i) => {
  const most = [...row].map((v, b) => [v, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), total = most.reduce((s, [v]) => s + v, 0);
  let left = 255;
  most.forEach(([v, b], c) => {
    const w = c === 3 ? left : Math.min(left, Math.round((v / total) * 255));
    bones[i * 4 + c] = b;
    weights[i * 4 + c] = w;
    left -= w;
  });
  const p = position.slice(i * 3, i * 3 + 3), near = parts(...p);
  facing(...p).forEach((v, c) => (normal[i * 4 + c] = Math.round(v * 127)));
  normal[i * 4 + 3] = near[3] <= Math.min(...near) + 1e-4 ? 0 : 127; // a foot, or cloth
});

const lowest = position.reduce((m, v, i) => (i % 3 === 1 ? Math.min(m, v) : m), 9);
const highest = position.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), 0);
const file = writeBody({ position: Float32Array.from(position), normal, bones, weights, index });
writeFileSync(new URL('../src/world/figure/body.bin', import.meta.url), file);
console.log(`${count} points, ${index.length / 3} triangles, ${Math.round(file.length / 1000)} KB, ${lowest.toFixed(3)} to ${highest.toFixed(3)} m, off by ${error.toFixed(5)}`);
