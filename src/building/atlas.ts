/* Gives every face its own patch of the light map, and turns the faces into triangles. */
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector3 } from "three";
import type { Building, Chart } from "./types";

/** `cast` is the row where the statues begin. */
export interface Atlas { width: number; height: number; cast?: number }

const WIDTH = 4096, BORDER = 2;

/** Every triangle of a statue has four light samples in a square: one for each corner, and one that keeps what's between them even. No others are ever read for it. */
export const facetAt = (triangle: number, { width, cast = 0 }: Atlas) => ({ x: (triangle * 2) % width, y: cast + Math.floor((triangle * 2) / width) * 2 });

/** Sets each face's place in the light map: tallest first, in rows. The statues come after them. */
export function packAtlas({ charts, facets }: Building): Atlas {
  for (const c of charts) {
    c.nw = Math.max(2, Math.ceil(c.w / c.texel) + 1);
    c.nh = Math.max(2, Math.ceil(c.h / c.texel) + 1);
  }
  const rows: { x: number; y: number; h: number }[] = [];
  let height = 0;
  for (const c of [...charts].sort((a, b) => b.nh - a.nh || b.nw - a.nw)) {
    const w = c.nw + BORDER * 2, h = c.nh + BORDER * 2;
    let row = rows.find((r) => r.h >= h && r.x + w <= WIDTH);
    if (!row) {
      row = { x: 0, y: height, h };
      height += h;
      rows.push(row);
    }
    c.px = row.x + BORDER;
    c.py = row.y + BORDER;
    row.x += w;
  }
  if (!facets) return { width: WIDTH, height: Math.ceil(height / 256) * 256 };
  const cast = Math.ceil(height / 2) * 2, rowsOfFacets = Math.ceil((facets.normals.length / 3) * 2 / WIDTH);
  return { width: WIDTH, height: Math.ceil((cast + rowsOfFacets * 2) / 256) * 256, cast };
}

export function toGeometry({ charts, facets }: Building, atlas: Atlas): BufferGeometry {
  const position: number[] = [], normal: number[] = [], along: number[] = [], uv: number[] = [];
  const surf: number[] = [], mat: number[] = [], edge: number[] = [], index: number[] = [];
  const corner = (c: Chart, p: { x: number; y: number }) => c.o.clone().addScaledVector(c.U, p.x).addScaledVector(c.V, p.y);

  for (const c of charts) {
    const n = c.U.clone().cross(c.V).normalize(), points = [c.poly, ...c.cuts].flat(), first = mat.length;
    const corners = points.map((p) => corner(c, p));
    points.forEach((p, i) => {
      position.push(...corners[i]!.toArray());
      normal.push(...n.toArray());
      along.push(...c.U.toArray());
      uv.push((c.px + 0.5 + (p.x / c.w) * (c.nw - 1)) / atlas.width, (c.py + 0.5 + (p.y / c.h) * (c.nh - 1)) / atlas.height);
      surf.push(p.x, p.y, c.w, c.h);
      mat.push(c.mat);
      edge.push(c.round);
    });
    for (const [a, b, d] of ShapeUtils.triangulateShape(c.poly, c.cuts) as [number, number, number][]) {
      // triangulateShape may hand back a triangle the wrong way round.
      const facing = new Vector3().subVectors(corners[b]!, corners[a]!).cross(new Vector3().subVectors(corners[d]!, corners[a]!)).dot(n);
      index.push(first + a, first + (facing < 0 ? d : b), first + (facing < 0 ? b : d));
    }
  }

  const geometry = new BufferGeometry(), first = mat.length, more = facets ? facets.corners.length / 3 : 0;
  /** What the faces have, and then the same for every corner of the statues. */
  const whole = (values: number[], size: number, of?: (corner: number, to: Float32Array, at: number) => void) => {
    const all = new Float32Array((first + more) * size);
    all.set(values);
    for (let i = 0; i < more; i++) of?.(i, all, (first + i) * size);
    return new Float32BufferAttribute(all, size);
  };
  if (facets) {
    const { corners, normals } = facets;
    geometry.setAttribute("position", whole(position, 3, (i, to, at) => { for (let k = 0; k < 3; k++) to[at + k] = corners[i * 3 + k]!; }));
    geometry.setAttribute("normal", whole(normal, 3, (i, to, at) => { for (let k = 0; k < 3; k++) to[at + k] = normals[Math.floor(i / 3) * 3 + k]!; }));
    // Level, so the boards they were cast in line up all over them.
    geometry.setAttribute("along", whole(along, 3, (i, to, at) => {
      const n = Math.floor(i / 3) * 3, x = normals[n]!, z = normals[n + 2]!, long = Math.hypot(x, z);
      to[at] = long > 1e-3 ? z / long : 1;
      to[at + 2] = long > 1e-3 ? -x / long : 0;
    }));
    geometry.setAttribute("uv", whole(uv, 2, (i, to, at) => {
      const { x, y } = facetAt(Math.floor(i / 3), atlas);
      to[at] = (x + 0.5 + Number(i % 3 === 1)) / atlas.width;
      to[at + 1] = (y + 0.5 + Number(i % 3 === 2)) / atlas.height;
    }));
    geometry.setAttribute("surf", whole(surf, 4, (_, to, at) => to.fill(9, at, at + 4)));
    geometry.setAttribute("mat", whole(mat, 1));
    geometry.setAttribute("edge", whole(edge, 1));
    const all = new Uint32Array(index.length + more);
    all.set(index);
    for (let i = 0; i < more; i++) all[index.length + i] = first + i;
    return geometry.setIndex(new BufferAttribute(all, 1));
  }
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["along", along, 3], ["uv", uv, 2], ["surf", surf, 4], ["mat", mat, 1], ["edge", edge, 1]] as const)
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  return geometry.setIndex(index);
}

/** Changes when anything the light depends on changes, so old light files can't be used by mistake. */
export function lightKey({ charts, tubes, facets }: Building): string {
  let hash = 0x811c9dc5;
  const add = (n: number) => {
    hash = Math.imul(hash ^ (n & 0xffff), 0x01000193);
    hash = Math.imul(hash ^ (n >>> 16), 0x01000193);
  };
  const metres = (...values: number[]) => values.forEach((v) => add(Math.round(v * 1000)));
  for (const c of charts) {
    metres(...c.o.toArray(), ...c.U.toArray(), ...c.V.toArray(), c.texel, ...[c.poly, ...c.cuts].flat().flatMap((p) => [p.x, p.y]));
    add(c.mat);
  }
  for (const t of tubes) {
    metres(...t.a.toArray(), ...t.b.toArray(), t.power);
    if (t.color) metres(...t.color);
  }
  // Every seventh number is enough to notice a statue that has moved.
  if (facets) for (let i = 0; i < facets.corners.length; i += 7) metres(facets.corners[i]!);
  return (hash >>> 0).toString(16).padStart(8, "0");
}
