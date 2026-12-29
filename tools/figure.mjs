// Sculpts the figure and writes src/world/figure/body.bin: `npm run figure`.
// The body is a sum of smooth shapes that melt into each other. It's cut into triangles, thinned out,
// and hung on the skeleton in pose.ts. Nothing here comes from anyone else's model.
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { writeBody } from '../src/world/figure/body.ts';
import { BONES, SKELETON } from '../src/world/figure/pose.ts';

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

/* ---------- the body, left half. x is mirrored. It faces +z, and it's 1.9 m tall ---------- */
function torso(x, y, z) {
  let d = egg(x, y, z, 0, 1.345, -0.012, 0.143, 0.225, 0.105); // ribs
  d = melt(d, egg(x, y, z, 0.07, 1.405, 0.034, 0.085, 0.075, 0.062), 0.07); // chest
  d = melt(d, egg(x, y, z, 0.085, 1.42, -0.06, 0.09, 0.1, 0.055), 0.07); // shoulder blades
  d = melt(d, limb(x, y, z, 0, 1.495, -0.03, 0.148, 1.503, -0.026, 0.063, 0.05), 0.07); // shoulders
  d = melt(d, limb(x, y, z, 0, 1.6, -0.035, 0.13, 1.525, -0.032, 0.042, 0.028), 0.05); // neck into shoulders
  d = melt(d, egg(x, y, z, 0, 1.13, -0.004, 0.122, 0.17, 0.09), 0.09); // waist
  d = melt(d, egg(x, y, z, 0, 0.995, -0.006, 0.152, 0.105, 0.102), 0.08); // hips
  d = melt(d, egg(x, y, z, 0.072, 0.95, -0.052, 0.08, 0.088, 0.066), 0.05);
  return melt(d, limb(x, y, z, 0, 1.53, -0.034, 0, 1.68, -0.008, 0.06, 0.053), 0.05); // neck
}
function head(x, y, z) {
  let d = egg(x, y, z, 0, 1.798, -0.012, 0.0755, 0.102, 0.096);
  d = melt(d, egg(x, y, z, 0, 1.748, 0.024, 0.061, 0.088, 0.062), 0.05); // face
  d = melt(d, egg(x, y, z, 0, 1.702, 0.028, 0.045, 0.042, 0.05), 0.045); // jaw
  d = melt(d, egg(x, y, z, 0, 1.678, 0.06, 0.017, 0.014, 0.018), 0.04); // chin
  d = melt(d, egg(x, y, z, 0.036, 1.748, 0.05, 0.02, 0.018, 0.022), 0.04); // cheeks
  d = melt(d, limb(x, y, z, 0, 1.794, 0.07, 0.042, 1.788, 0.056, 0.012, 0.009), 0.035); // brow
  d = carve(d, egg(x, y, z, 0.031, 1.765, 0.104, 0.023, 0.014, 0.017), 0.035); // where eyes would be
  d = melt(d, limb(x, y, z, 0, 1.785, 0.079, 0, 1.742, 0.094, 0.007, 0.0105), 0.024); // nose
  return melt(d, egg(x, y, z, 0, 1.709, 0.076, 0.018, 0.012, 0.01), 0.03); // a mouth that never opened
}
function arm(x, y, z) {
  x += 0.008;
  let d = egg(x, y, z, 0.184, 1.48, -0.022, 0.049, 0.078, 0.052); // shoulder
  d = melt(d, limb(x, y, z, 0.19, 1.47, -0.022, 0.236, 1.18, -0.032, 0.039, 0.034), 0.05);
  d = melt(d, egg(x, y, z, 0.21, 1.355, -0.014, 0.031, 0.1, 0.038), 0.05); // upper arm
  d = melt(d, limb(x, y, z, 0.234, 1.22, -0.033, 0.271, 0.95, -0.001, 0.034, 0.0215), 0.04);
  d = melt(d, egg(x, y, z, 0.243, 1.125, -0.022, 0.031, 0.1, 0.034), 0.05); // forearm
  let h = egg(x, y, z, 0.279, 0.888, 0.007, 0.0165, 0.05, 0.037); // hand
  const fingers = [[0.034, 0.775, 0.0088], [0.0145, 0.757, 0.0092], [-0.005, 0.763, 0.0088], [-0.0225, 0.786, 0.0078]];
  for (const [at, tip, r] of fingers) h = melt(h, limb(x, y, z, 0.282, 0.86, at * 0.9 + 0.004, 0.274, tip, at + 0.014, r, r * 0.82), 0.011);
  h = melt(h, limb(x, y, z, 0.274, 0.905, 0.03, 0.262, 0.838, 0.062, 0.0125, 0.0085), 0.02); // thumb
  return melt(d, h, 0.02);
}
function leg(x, y, z) {
  let d = limb(x, y, z, 0.09, 0.9, 0, 0.1, 0.5, 0.006, 0.079, 0.046); // thigh
  d = melt(d, egg(x, y, z, 0.098, 0.76, 0.02, 0.06, 0.2, 0.062), 0.06);
  d = melt(d, egg(x, y, z, 0.1, 0.525, 0.012, 0.04, 0.075, 0.043), 0.05); // knee
  d = melt(d, limb(x, y, z, 0.1, 0.52, 0.004, 0.1, 0.11, -0.014, 0.047, 0.028), 0.05); // shin
  d = melt(d, egg(x, y, z, 0.104, 0.375, -0.022, 0.041, 0.14, 0.043), 0.06); // calf
  let f = limb(x, y, z, 0.1, 0.12, -0.014, 0.1, 0.05, -0.018, 0.029, 0.033); // ankle
  f = melt(f, egg(x, y, z, 0.1, 0.034, -0.042, 0.03, 0.038, 0.034), 0.03); // heel
  f = melt(f, limb(x, y, z, 0.1, 0.05, -0.005, 0.107, 0.022, 0.14, 0.036, 0.022), 0.03);
  f = melt(f, egg(x, y, z, 0.108, 0.018, 0.155, 0.041, 0.02, 0.05), 0.03); // toes
  return Math.max(melt(d, f, 0.02), -y); // flat underneath
}
const parts = (x, y, z) => {
  const soft = Math.hypot(x, 0.016) - 0.004; // so the two halves of the chest and face meet without a crease
  return [torso(soft, y, z), head(soft, y, z), arm(x, y, z), leg(x, y, z)];
};
function body(x, y, z) {
  const [t, h, a, l] = parts(Math.abs(x), y, z);
  return melt(melt(melt(t, h, 0.03), a, 0.045), l, 0.05);
}

/* ---------- cut into triangles, one point per cell the surface passes through ---------- */
const low = [-0.36, -0.03, -0.16], n = [0.72, 1.97, 0.4].map((size) => Math.ceil(size / CELL));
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
const END = { head: [0, 1.88, 0], leftHand: [0.275, 0.76, 0.02], leftFoot: [0.107, 0.02, 0.16], hips: [0, 0.9, 0] };
const PARTS = [
  ['hips', 'spine', 'chest', 'neck'], ['neck', 'head'], ['chest', 'leftUpperArm', 'leftForeArm', 'leftHand'],
  ['hips', 'leftThigh', 'leftShin', 'leftFoot'],
];
const child = (bone) => BONES.find((b) => SKELETON[b].from === bone && !/Thigh|Arm/.test(b.replace('ForeArm', ''))) ?? bone;
const far = (p, a, b) => {
  const d = b.map((v, c) => v - a[c]), q = p.map((v, c) => v - a[c]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const h = l ? Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l)) : 0;
  return Math.hypot(...q.map((v, c) => v - d[c] * h));
};
let hold = Array.from({ length: count }, (_, i) => {
  const p = position.slice(i * 3, i * 3 + 3), left = p[0] >= 0, q = [Math.abs(p[0]), p[1], p[2]];
  const near = parts(...q), part = near.indexOf(Math.min(...near)), row = new Float32Array(BONES.length);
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
  facing(...position.slice(i * 3, i * 3 + 3)).forEach((v, c) => (normal[i * 4 + c] = Math.round(v * 127)));
});

const lowest = position.reduce((m, v, i) => (i % 3 === 1 ? Math.min(m, v) : m), 9);
const highest = position.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), 0);
const file = writeBody({ position: Float32Array.from(position), normal, bones, weights, index });
writeFileSync(new URL('../src/world/figure/body.bin', import.meta.url), file);
console.log(`${count} points, ${index.length / 3} triangles, ${Math.round(file.length / 1000)} KB, ${lowest.toFixed(3)} to ${highest.toFixed(3)} m, off by ${error.toFixed(5)}`);
